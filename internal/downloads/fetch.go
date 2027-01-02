package downloads

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/music"
)

// downloadChunkSize is the amount requested per Range request. Google's media
// hosts throttle a single long GET (observed around 30 KB/s after the initial
// burst), while short Range requests are served at full speed. Resuming from
// the part file also makes retries and cancellation cheap.
const downloadChunkSize int64 = 1 << 20

type fetchResult struct {
	ContentType string
	Size        int64
	URL         string
}

type retryableError struct{ err error }

func (e retryableError) Error() string { return e.err.Error() }
func (e retryableError) Unwrap() error { return e.err }

// httpClient follows only redirects that remain on Google's media hosts. The
// signed URL itself never leaves memory.
func httpClient() *http.Client {
	return &http.Client{
		Transport: &http.Transport{
			Proxy:                 nil,
			ResponseHeaderTimeout: 20 * time.Second,
			DisableCompression:    true,
			ForceAttemptHTTP2:     true,
			MaxIdleConnsPerHost:   4,
			IdleConnTimeout:       60 * time.Second,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 10 {
				return errors.New("demasiadas redirecciones")
			}
			if !allowedStreamURL(req.URL) {
				return errors.New("redirección a un host no permitido")
			}
			return nil
		},
	}
}

func allowedStreamURL(u *url.URL) bool {
	if u == nil || u.Scheme != "https" || u.User != nil {
		return false
	}
	return music.IsAllowedStreamHost(u.Hostname())
}

func (m *Manager) allowedStreamURL(u *url.URL) bool {
	if u == nil || u.Scheme != "https" || u.User != nil {
		return false
	}
	if m.deps.AllowedStreamHost != nil {
		return m.deps.AllowedStreamHost(u.Hostname())
	}
	return music.IsAllowedStreamHost(u.Hostname())
}

type contentRange struct {
	start int64
	end   int64
	total int64
}

func parseContentRange(value string) (contentRange, bool) {
	value = strings.TrimSpace(value)
	const prefix = "bytes "
	if len(value) <= len(prefix) || !strings.EqualFold(value[:len(prefix)], prefix) {
		return contentRange{}, false
	}
	rest := strings.TrimSpace(value[len(prefix):])
	parts := strings.SplitN(rest, "/", 2)
	if len(parts) != 2 {
		return contentRange{}, false
	}
	span := strings.SplitN(parts[0], "-", 2)
	if len(span) != 2 {
		return contentRange{}, false
	}
	start, err := strconv.ParseInt(span[0], 10, 64)
	if err != nil || start < 0 {
		return contentRange{}, false
	}
	end, err := strconv.ParseInt(span[1], 10, 64)
	if err != nil || end < start {
		return contentRange{}, false
	}
	cr := contentRange{start: start, end: end, total: -1}
	if parts[1] != "*" {
		total, err := strconv.ParseInt(parts[1], 10, 64)
		if err != nil || total <= end {
			return contentRange{}, false
		}
		cr.total = total
	}
	return cr, true
}

func partialSize(partPath string) int64 {
	if info, err := os.Stat(partPath); err == nil && info.Size() > 0 {
		return info.Size()
	}
	return 0
}

// fetchToPart downloads streamURL into partPath in bounded Range chunks,
// resuming with the current part size when an attempt fails. Google's media
// hosts throttle a single long GET; short Range requests avoid that cap and
// keep progress, cancellation and retries responsive.
func (m *Manager) fetchToPart(ctx context.Context, providerID, streamURL, partPath string, onProgress func(written, total int64)) (fetchResult, error) {
	const maxAttempts = 3
	client := m.deps.HTTPClient
	if client == nil {
		client = httpClient()
	}
	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		if err := ctx.Err(); err != nil {
			return fetchResult{}, err
		}
		result, err := m.fetchChunked(ctx, client, providerID, &streamURL, partPath, onProgress)
		if err == nil {
			return result, nil
		}
		if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
			return fetchResult{}, err
		}
		if !isRetryable(err) {
			return fetchResult{}, err
		}
		lastErr = err
		if attempt == maxAttempts {
			return fetchResult{}, lastErr
		}
		if !m.backoff(ctx, attempt) {
			return fetchResult{}, ctx.Err()
		}
	}
	if lastErr == nil {
		lastErr = errors.New("no se pudo descargar el audio")
	}
	return fetchResult{}, lastErr
}

func (m *Manager) fetchChunked(ctx context.Context, client *http.Client, providerID string, streamURL *string, partPath string, onProgress func(written, total int64)) (fetchResult, error) {
	offset := partialSize(partPath)
	written := offset
	total := int64(-1)
	contentType := ""
	refreshes := 0
	var file *os.File
	lastUpdate := time.Time{}
	buf := make([]byte, 64<<10)

	closeFile := func() error {
		if file == nil {
			return nil
		}
		f := file
		file = nil
		syncErr := f.Sync()
		closeErr := f.Close()
		if syncErr != nil {
			return syncErr
		}
		return closeErr
	}
	defer func() { _ = closeFile() }()

	report := func() {
		if onProgress != nil {
			onProgress(written, total)
		}
	}

	readIntoFile := func(body io.Reader) error {
		for {
			if err := ctx.Err(); err != nil {
				return err
			}
			n, readErr := body.Read(buf)
			if n > 0 {
				if _, err := file.Write(buf[:n]); err != nil {
					return fmt.Errorf("escribir archivo parcial: %w", err)
				}
				written += int64(n)
				if onProgress != nil && time.Since(lastUpdate) >= time.Second {
					report()
					lastUpdate = time.Now()
				}
			}
			if readErr != nil {
				if errors.Is(readErr, io.EOF) {
					return nil
				}
				return readErr
			}
		}
	}

	for {
		if err := ctx.Err(); err != nil {
			_ = closeFile()
			return fetchResult{}, err
		}
		if total >= 0 && offset >= total {
			if err := closeFile(); err != nil {
				return fetchResult{}, retryableError{fmt.Errorf("cerrar archivo parcial: %w", err)}
			}
			report()
			return fetchResult{ContentType: contentType, Size: written, URL: *streamURL}, nil
		}
		parsed, err := url.Parse(*streamURL)
		if err != nil || !m.allowedStreamURL(parsed) {
			_ = closeFile()
			return fetchResult{}, errors.New("URL de audio no permitida")
		}
		rangeStart := offset
		rangeEnd := offset + downloadChunkSize - 1
		if total >= 0 && rangeEnd >= total {
			rangeEnd = total - 1
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
		if err != nil {
			_ = closeFile()
			return fetchResult{}, err
		}
		req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", rangeStart, rangeEnd))
		resp, err := client.Do(req)
		if err != nil {
			_ = closeFile()
			return fetchResult{}, retryableError{err}
		}

		if resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusGone {
			resp.Body.Close()
			if refreshes >= 3 {
				_ = closeFile()
				return fetchResult{}, fmt.Errorf("no se pudo refrescar el audio: demasiados intentos")
			}
			fresh, recoverErr := m.deps.Resolver.Recover(ctx, providerID)
			if recoverErr != nil {
				_ = closeFile()
				return fetchResult{}, retryableError{fmt.Errorf("no se pudo refrescar el audio: %w", recoverErr)}
			}
			if !m.allowedStreamURL(mustParse(fresh.URL)) {
				_ = closeFile()
				return fetchResult{}, errors.New("URL refrescada no permitida")
			}
			*streamURL = fresh.URL
			refreshes++
			continue
		}
		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500 {
			resp.Body.Close()
			_ = closeFile()
			return fetchResult{}, retryableError{fmt.Errorf("respuesta temporal %d", resp.StatusCode)}
		}
		if resp.StatusCode == http.StatusOK {
			// The origin ignored the Range header and sent the whole file.
			if resp.ContentLength > 0 {
				if free, _, spaceErr := m.freeSpace(filepath.Dir(partPath)); spaceErr == nil && free < resp.ContentLength {
					resp.Body.Close()
					_ = closeFile()
					return fetchResult{}, ErrNoSpace
				}
			}
			if err := closeFile(); err != nil {
				resp.Body.Close()
				return fetchResult{}, retryableError{fmt.Errorf("cerrar archivo parcial: %w", err)}
			}
			f, openErr := os.OpenFile(partPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
			if openErr != nil {
				resp.Body.Close()
				return fetchResult{}, fmt.Errorf("abrir archivo parcial: %w", openErr)
			}
			file = f
			written = 0
			offset = 0
			total = resp.ContentLength
			contentType = resp.Header.Get("Content-Type")
			copyErr := readIntoFile(resp.Body)
			resp.Body.Close()
			if copyErr != nil {
				_ = closeFile()
				if errors.Is(copyErr, context.Canceled) || errors.Is(copyErr, context.DeadlineExceeded) {
					return fetchResult{}, copyErr
				}
				return fetchResult{}, retryableError{copyErr}
			}
			if err := closeFile(); err != nil {
				return fetchResult{}, retryableError{fmt.Errorf("cerrar archivo parcial: %w", err)}
			}
			if total < 0 {
				total = written
			}
			report()
			return fetchResult{ContentType: contentType, Size: written, URL: *streamURL}, nil
		}
		if resp.StatusCode != http.StatusPartialContent {
			resp.Body.Close()
			_ = closeFile()
			return fetchResult{}, fmt.Errorf("respuesta HTTP %d", resp.StatusCode)
		}

		cr, ok := parseContentRange(resp.Header.Get("Content-Range"))
		if !ok || cr.start != offset {
			resp.Body.Close()
			_ = closeFile()
			return fetchResult{}, retryableError{errors.New("respuesta parcial inválida")}
		}
		if cr.total >= 0 {
			if total < 0 {
				total = cr.total
			} else if total != cr.total {
				resp.Body.Close()
				_ = closeFile()
				return fetchResult{}, retryableError{errors.New("el tamaño del audio cambió")}
			}
		}
		if total > 0 {
			if free, _, spaceErr := m.freeSpace(filepath.Dir(partPath)); spaceErr == nil && free < total-offset {
				resp.Body.Close()
				_ = closeFile()
				return fetchResult{}, ErrNoSpace
			}
		}
		if file == nil {
			flags := os.O_CREATE | os.O_WRONLY
			if offset == 0 {
				flags |= os.O_TRUNC
			} else {
				flags |= os.O_APPEND
			}
			f, openErr := os.OpenFile(partPath, flags, 0o644)
			if openErr != nil {
				resp.Body.Close()
				return fetchResult{}, fmt.Errorf("abrir archivo parcial: %w", openErr)
			}
			file = f
		}
		if contentType == "" {
			contentType = resp.Header.Get("Content-Type")
		}
		chunkBytes := cr.end - cr.start + 1
		before := written
		copyErr := readIntoFile(io.LimitReader(resp.Body, chunkBytes))
		resp.Body.Close()
		if copyErr != nil {
			_ = closeFile()
			if errors.Is(copyErr, context.Canceled) || errors.Is(copyErr, context.DeadlineExceeded) {
				return fetchResult{}, copyErr
			}
			return fetchResult{}, retryableError{copyErr}
		}
		offset = written
		chunkWritten := offset - before
		if total < 0 {
			if chunkWritten == 0 {
				_ = closeFile()
				return fetchResult{}, retryableError{io.ErrUnexpectedEOF}
			}
			if chunkWritten < chunkBytes {
				if err := closeFile(); err != nil {
					return fetchResult{}, retryableError{fmt.Errorf("cerrar archivo parcial: %w", err)}
				}
				report()
				return fetchResult{ContentType: contentType, Size: written, URL: *streamURL}, nil
			}
		} else if chunkWritten == 0 {
			_ = closeFile()
			return fetchResult{}, retryableError{io.ErrUnexpectedEOF}
		}
	}
}

func mustParse(raw string) *url.URL {
	u, _ := url.Parse(raw)
	return u
}

func (m *Manager) backoff(ctx context.Context, attempt int) bool {
	delay := time.Duration(attempt) * 400 * time.Millisecond
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

func isRetryable(err error) bool {
	var r retryableError
	return errors.As(err, &r)
}

func cleanHTTPError(err error) string {
	if err == nil {
		return ""
	}
	if errors.Is(err, ErrNoSpace) {
		return "No hay espacio suficiente para guardar la descarga."
	}
	msg := strings.TrimSpace(err.Error())
	if strings.Contains(strings.ToLower(msg), "context canceled") {
		return "descarga cancelada"
	}
	if strings.Contains(strings.ToLower(msg), "deadline") {
		return "tiempo de descarga agotado"
	}
	return msg
}
