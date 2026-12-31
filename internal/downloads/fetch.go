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
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/music"
)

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

// fetchToPart downloads streamURL into partPath, resuming with Range when a
// previous attempt left bytes behind. It retries transient failures and
// refreshes an expired URL through Resolver.Recover.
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
		offset := int64(0)
		if info, err := os.Stat(partPath); err == nil && info.Size() > 0 {
			offset = info.Size()
		}
		parsed, err := url.Parse(streamURL)
		if err != nil || !m.allowedStreamURL(parsed) {
			return fetchResult{}, errors.New("URL de audio no permitida")
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
		if err != nil {
			return fetchResult{}, err
		}
		if offset > 0 {
			req.Header.Set("Range", fmt.Sprintf("bytes=%d-", offset))
		}
		resp, err := client.Do(req)
		if err != nil {
			lastErr = retryableError{err}
			if !m.backoff(ctx, attempt) {
				return fetchResult{}, ctx.Err()
			}
			continue
		}
		if resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusGone {
			resp.Body.Close()
			fresh, recoverErr := m.deps.Resolver.Recover(ctx, providerID)
			if recoverErr != nil {
				lastErr = fmt.Errorf("no se pudo refrescar el audio: %w", recoverErr)
				if !m.backoff(ctx, attempt) {
					return fetchResult{}, ctx.Err()
				}
				continue
			}
			if !m.allowedStreamURL(mustParse(fresh.URL)) {
				return fetchResult{}, errors.New("URL refrescada no permitida")
			}
			streamURL = fresh.URL
			lastErr = fmt.Errorf("el audio caducó y se refrescó")
			continue
		}
		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500 {
			resp.Body.Close()
			lastErr = retryableError{fmt.Errorf("respuesta temporal %d", resp.StatusCode)}
			if !m.backoff(ctx, attempt) {
				return fetchResult{}, ctx.Err()
			}
			continue
		}
		if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
			resp.Body.Close()
			return fetchResult{}, fmt.Errorf("respuesta HTTP %d", resp.StatusCode)
		}
		if resp.StatusCode == http.StatusPartialContent && offset == 0 {
			resp.Body.Close()
			return fetchResult{}, errors.New("respuesta parcial sin archivo previo")
		}
		if resp.ContentLength > 0 {
			if free, _, spaceErr := m.freeSpace(filepath.Dir(partPath)); spaceErr == nil && free < resp.ContentLength {
				resp.Body.Close()
				return fetchResult{}, ErrNoSpace
			}
		}
		flags := os.O_CREATE | os.O_WRONLY
		writeOffset := offset
		if resp.StatusCode == http.StatusPartialContent {
			flags |= os.O_APPEND
		} else {
			flags |= os.O_TRUNC
			writeOffset = 0
		}
		file, err := os.OpenFile(partPath, flags, 0o644)
		if err != nil {
			resp.Body.Close()
			return fetchResult{}, fmt.Errorf("abrir archivo parcial: %w", err)
		}
		total := resp.ContentLength
		if total >= 0 && resp.StatusCode == http.StatusPartialContent {
			total += writeOffset
		}
		written := writeOffset
		lastUpdate := time.Time{}
		buf := make([]byte, 64<<10)
		copyErr := error(nil)
		for {
			if err := ctx.Err(); err != nil {
				copyErr = err
				break
			}
			n, readErr := resp.Body.Read(buf)
			if n > 0 {
				if _, err := file.Write(buf[:n]); err != nil {
					copyErr = fmt.Errorf("escribir archivo parcial: %w", err)
					break
				}
				written += int64(n)
				if onProgress != nil && time.Since(lastUpdate) >= time.Second {
					onProgress(written, total)
					lastUpdate = time.Now()
				}
			}
			if readErr != nil {
				if errors.Is(readErr, io.EOF) {
					break
				}
				copyErr = readErr
				break
			}
		}
		resp.Body.Close()
		if syncErr := file.Sync(); syncErr != nil && copyErr == nil {
			copyErr = syncErr
		}
		if closeErr := file.Close(); closeErr != nil && copyErr == nil {
			copyErr = closeErr
		}
		if copyErr == nil {
			if onProgress != nil {
				onProgress(written, total)
			}
			return fetchResult{ContentType: resp.Header.Get("Content-Type"), Size: written, URL: streamURL}, nil
		}
		lastErr = retryableError{copyErr}
		if errors.Is(copyErr, context.Canceled) || errors.Is(copyErr, context.DeadlineExceeded) {
			return fetchResult{}, copyErr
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
