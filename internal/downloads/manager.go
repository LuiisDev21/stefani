package downloads

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/storage"
)

// Summary is the aggregate view used by the downloads screen.
type Summary struct {
	TotalBytes     int64
	FreeBytes      int64
	ActiveCount    int
	CompletedCount int
	FailedCount    int
	LowSpace       bool
}

// BatchResult is the outcome of queueing a collection or selection.
type BatchResult struct {
	BatchID string
	Title   string
	Queued  int
	Skipped int
	Failed  int
}

type activeJob struct {
	cancel context.CancelFunc
	done   chan struct{}
}

// Manager owns the persistent download queue and the workers that execute it.
type Manager struct {
	deps Deps
	ctx  context.Context
	stop context.CancelFunc
	wg   sync.WaitGroup

	mu         sync.Mutex
	foreground bool
	active     map[string]*activeJob
	wake       chan struct{}
	started    bool
}

// New builds a manager. Call Start to reconcile and launch workers.
func New(deps Deps) *Manager {
	if deps.Log == nil {
		deps.Log = slog.Default()
	}
	if deps.Workers <= 0 {
		deps.Workers = 2
	}
	if deps.Now == nil {
		deps.Now = time.Now
	}
	return &Manager{
		deps:       deps,
		foreground: true,
		active:     make(map[string]*activeJob),
		wake:       make(chan struct{}, 1),
	}
}

// Start reconciles interrupted downloads and launches the workers.
func (m *Manager) Start(parent context.Context) {
	m.mu.Lock()
	if m.started {
		m.mu.Unlock()
		return
	}
	m.started = true
	if parent == nil {
		parent = context.Background()
	}
	m.ctx, m.stop = context.WithCancel(parent)
	workers := m.deps.Workers
	m.mu.Unlock()

	_ = m.deps.DB.ResetDownloadingDownloads(m.ctx)
	m.Reconcile(m.ctx)
	for i := 0; i < workers; i++ {
		m.wg.Add(1)
		go func() {
			defer m.wg.Done()
			m.worker()
		}()
	}
	m.wakeWorkers()
}

// Close stops workers and waits for them. Active rows remain recoverable on
// the next Start because they are reset from downloading to queued.
func (m *Manager) Close() {
	m.mu.Lock()
	if !m.started || m.stop == nil {
		m.mu.Unlock()
		return
	}
	m.stop()
	m.mu.Unlock()
	m.wg.Wait()
}

func (m *Manager) wakeWorkers() {
	select {
	case m.wake <- struct{}{}:
	default:
	}
}

func (m *Manager) isForeground() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.foreground
}

// SetForeground pauses active jobs when the Android app leaves the foreground
// and resumes paused jobs when it returns.
func (m *Manager) SetForeground(foreground bool) {
	m.mu.Lock()
	if m.foreground == foreground {
		m.mu.Unlock()
		if foreground {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			_ = m.deps.DB.ResumePausedDownloads(ctx)
			cancel()
			m.wakeWorkers()
		}
		return
	}
	m.foreground = foreground
	var jobs []*activeJob
	for _, job := range m.active {
		jobs = append(jobs, job)
	}
	m.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if !foreground {
		_ = m.deps.DB.PauseActiveDownloads(ctx)
		for _, job := range jobs {
			job.cancel()
		}
		return
	}
	_ = m.deps.DB.ResumePausedDownloads(ctx)
	m.wakeWorkers()
}

func (m *Manager) emit(event Event) {
	if m.deps.Notify != nil {
		m.deps.Notify(event)
	}
}

func (m *Manager) worker() {
	for {
		if m.ctx.Err() != nil {
			return
		}
		if !m.isForeground() {
			m.wait()
			continue
		}
		rec, err := m.deps.DB.ClaimNextQueued(m.ctx)
		if errors.Is(err, storage.ErrNotFound) {
			m.wait()
			continue
		}
		if err != nil {
			if m.ctx.Err() != nil {
				return
			}
			m.deps.Log.Warn("claim download failed", "error", err)
			m.wait()
			continue
		}
		m.run(m.ctx, rec)
	}
}

func (m *Manager) wait() {
	timer := time.NewTimer(2 * time.Second)
	defer timer.Stop()
	select {
	case <-m.ctx.Done():
	case <-m.wake:
	case <-timer.C:
	}
}

// Reconcile marks completed downloads whose files are missing or truncated as
// missing, clearing the local audio path without touching the rest of the
// library. It runs at startup and before listing downloads.
func (m *Manager) Reconcile(ctx context.Context) {
	m.verifyCompleted(ctx)
}

func (m *Manager) verifyCompleted(ctx context.Context) {
	root := m.deps.Root()
	if strings.TrimSpace(root) == "" {
		return
	}
	records, err := m.deps.DB.Downloads(ctx)
	if err != nil {
		return
	}
	for _, rec := range records {
		if rec.Status != domain.DownloadCompleted {
			continue
		}
		info, err := os.Stat(rec.FilePath)
		missing := err != nil || info.IsDir() || (rec.SizeBytes > 0 && info.Size() != rec.SizeBytes)
		if !missing {
			continue
		}
		_ = m.deps.DB.MarkDownloadMissing(ctx, rec.TrackID, "El archivo descargado ya no está disponible.")
		_ = m.deps.DB.SetTrackAudioPath(ctx, rec.TrackID, "")
		m.emit(Event{TrackID: rec.TrackID})
	}
}

// Get returns one download record.
func (m *Manager) Get(ctx context.Context, trackID string) (domain.Download, error) {
	return m.deps.DB.Download(ctx, trackID)
}

// List returns every download record.
func (m *Manager) List(ctx context.Context) ([]domain.Download, error) {
	return m.deps.DB.Downloads(ctx)
}

func (m *Manager) root() (string, error) {
	if m.deps.Root == nil {
		return "", ErrNoRoot
	}
	root := strings.TrimSpace(m.deps.Root())
	if root == "" {
		return "", ErrNoRoot
	}
	if err := EnsureRoot(root); err != nil {
		return "", err
	}
	return root, nil
}

func (m *Manager) freeSpace(root string) (int64, int64, error) {
	fn := m.deps.FreeSpace
	if fn == nil {
		fn = FreeSpace
	}
	return fn(root)
}

func isLowSpace(free, total int64) bool {
	return free < lowSpaceBytes || (total > 0 && float64(free)/float64(total) < lowSpacePercent)
}

func (m *Manager) ensureSpace(root string) error {
	free, _, err := m.freeSpace(root)
	if err != nil {
		// The transfer checks the concrete Content-Length before writing.
		return nil
	}
	if free <= 0 {
		return ErrNoSpace
	}
	return nil
}

// QueueTrack queues one online track. An existing completed download is
// returned unchanged; an active job is reused; failed/missing jobs are retried.
func (m *Manager) QueueTrack(ctx context.Context, trackID string) (domain.Download, error) {
	trackID = strings.TrimSpace(trackID)
	if trackID == "" {
		return domain.Download{}, storage.ErrNotFound
	}
	track, err := m.deps.DB.Track(ctx, trackID)
	if err != nil {
		return domain.Download{}, err
	}
	if _, err := m.root(); err != nil {
		return domain.Download{}, err
	}
	existing, err := m.deps.DB.Download(ctx, trackID)
	if err == nil {
		switch existing.Status {
		case domain.DownloadCompleted:
			if info, statErr := os.Stat(existing.FilePath); statErr == nil && !info.IsDir() && (existing.SizeBytes == 0 || info.Size() == existing.SizeBytes) {
				return existing, nil
			}
			_ = m.deps.DB.MarkDownloadMissing(ctx, trackID, "El archivo descargado ya no está disponible.")
			_ = m.deps.DB.SetTrackAudioPath(ctx, trackID, "")
			existing.Status = domain.DownloadMissing
		case domain.DownloadQueued, domain.DownloadDownloading, domain.DownloadPaused:
			return existing, nil
		case domain.DownloadFailed, domain.DownloadMissing:
			existing.Status = domain.DownloadQueued
			existing.Error = ""
			existing.UpdatedAt = m.deps.Now().UTC()
			if err := m.deps.DB.SaveDownload(ctx, existing); err != nil {
				return domain.Download{}, err
			}
			m.emit(Event{TrackID: trackID})
			m.wakeWorkers()
			return existing, nil
		}
	} else if !errors.Is(err, storage.ErrNotFound) {
		return domain.Download{}, err
	}
	if track.Provider != domain.ProviderYTMusic || strings.TrimSpace(track.AudioPath) != "" {
		return domain.Download{}, ErrNotOnline
	}
	root, err := m.root()
	if err != nil {
		return domain.Download{}, err
	}
	if err := m.ensureSpace(root); err != nil {
		return domain.Download{}, err
	}
	now := m.deps.Now().UTC()
	batchID := newID("b")
	if err := m.deps.DB.SaveDownloadBatch(ctx, domain.DownloadBatch{
		ID: batchID, Title: track.Title, Kind: "song", CreatedAt: now,
	}); err != nil {
		return domain.Download{}, err
	}
	rec := domain.Download{
		TrackID:   trackID,
		BatchID:   batchID,
		Status:    domain.DownloadQueued,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := m.deps.DB.SaveDownload(ctx, rec); err != nil {
		return domain.Download{}, err
	}
	m.emit(Event{TrackID: trackID, BatchID: batchID})
	m.wakeWorkers()
	return rec, nil
}

// QueueTracks queues a selection, album or playlist, skipping completed and
// active tracks and reporting invalid ones as failed.
func (m *Manager) QueueTracks(ctx context.Context, trackIDs []string, batchTitle string) (BatchResult, error) {
	root, err := m.root()
	if err != nil {
		return BatchResult{}, err
	}
	title := strings.TrimSpace(batchTitle)
	if title == "" {
		title = "Selección"
	}
	seen := make(map[string]bool, len(trackIDs))
	var valid []string
	skipped, failed := 0, 0
	for _, raw := range trackIDs {
		id := strings.TrimSpace(raw)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		track, err := m.deps.DB.Track(ctx, id)
		if err != nil {
			failed++
			continue
		}
		if existing, err := m.deps.DB.Download(ctx, id); err == nil {
			if existing.Status == domain.DownloadCompleted {
				if info, statErr := os.Stat(existing.FilePath); statErr == nil && !info.IsDir() &&
					(existing.SizeBytes <= 0 || info.Size() == existing.SizeBytes) {
					skipped++
					continue
				}
				_ = m.deps.DB.MarkDownloadMissing(ctx, id, "El archivo descargado ya no está disponible.")
				_ = m.deps.DB.SetTrackAudioPath(ctx, id, "")
				track.AudioPath = ""
			}
			if existing.Status == domain.DownloadQueued || existing.Status == domain.DownloadDownloading || existing.Status == domain.DownloadPaused {
				skipped++
				continue
			}
		}
		if track.Provider != domain.ProviderYTMusic || strings.TrimSpace(track.AudioPath) != "" {
			failed++
			continue
		}
		valid = append(valid, id)
	}
	if len(valid) == 0 {
		return BatchResult{Title: title, Skipped: skipped, Failed: failed}, nil
	}
	if err := m.ensureSpace(root); err != nil {
		return BatchResult{}, err
	}
	now := m.deps.Now().UTC()
	batchID := newID("b")
	if err := m.deps.DB.SaveDownloadBatch(ctx, domain.DownloadBatch{
		ID: batchID, Title: title, Kind: "selection", CreatedAt: now,
	}); err != nil {
		return BatchResult{}, err
	}
	queued := 0
	for _, id := range valid {
		existing, err := m.deps.DB.Download(ctx, id)
		rec := domain.Download{TrackID: id, BatchID: batchID, Status: domain.DownloadQueued, CreatedAt: now, UpdatedAt: now}
		if err == nil {
			rec = existing
			rec.BatchID = batchID
			rec.Status = domain.DownloadQueued
			rec.Error = ""
			rec.UpdatedAt = now
		}
		if err := m.deps.DB.SaveDownload(ctx, rec); err != nil {
			failed++
			continue
		}
		queued++
		m.emit(Event{TrackID: id, BatchID: batchID})
	}
	if queued > 0 {
		m.wakeWorkers()
	}
	return BatchResult{BatchID: batchID, Title: title, Queued: queued, Skipped: skipped, Failed: failed}, nil
}

// Cancel stops a queued or active download, removes its partial file and
// deletes its record. A completed download cannot be cancelled.
func (m *Manager) Cancel(ctx context.Context, trackID string) error {
	rec, err := m.deps.DB.Download(ctx, trackID)
	if err != nil {
		return err
	}
	if rec.Status == domain.DownloadCompleted || rec.Status == domain.DownloadMissing {
		return ErrNotCancellable
	}
	m.mu.Lock()
	job := m.active[trackID]
	m.mu.Unlock()
	if job != nil {
		job.cancel()
		select {
		case <-job.done:
		case <-time.After(5 * time.Second):
		}
	}
	if root, rootErr := m.root(); rootErr == nil {
		if part, err := PartPath(root, trackID); err == nil {
			_ = Remove(part)
		}
	}
	if err := m.deps.DB.DeleteDownload(ctx, trackID); err != nil {
		return err
	}
	m.emit(Event{DeletedTrackID: trackID})
	m.wakeWorkers()
	return nil
}

// Retry requeues a failed or missing download.
func (m *Manager) Retry(ctx context.Context, trackID string) (domain.Download, error) {
	rec, err := m.deps.DB.Download(ctx, trackID)
	if err != nil {
		return domain.Download{}, err
	}
	if rec.Status != domain.DownloadFailed && rec.Status != domain.DownloadMissing {
		return domain.Download{}, ErrNotRetryable
	}
	if root, rootErr := m.root(); rootErr == nil {
		if err := m.ensureSpace(root); err != nil {
			return domain.Download{}, err
		}
	}
	rec.Status = domain.DownloadQueued
	rec.Error = ""
	rec.UpdatedAt = m.deps.Now().UTC()
	if err := m.deps.DB.SaveDownload(ctx, rec); err != nil {
		return domain.Download{}, err
	}
	m.emit(Event{TrackID: trackID, BatchID: rec.BatchID})
	m.wakeWorkers()
	return rec, nil
}

// Delete removes a completed or missing download's files and record. It never
// removes imported local files because those are not download records.
func (m *Manager) Delete(ctx context.Context, trackID string) (domain.Download, error) {
	rec, err := m.deps.DB.Download(ctx, trackID)
	if err != nil {
		return domain.Download{}, err
	}
	if rec.Status != domain.DownloadCompleted && rec.Status != domain.DownloadMissing && rec.Status != domain.DownloadFailed {
		return domain.Download{}, ErrNotCancellable
	}
	_ = Remove(rec.FilePath)
	_ = Remove(rec.ArtworkPath)
	if root, err := m.root(); err == nil {
		if part, err := PartPath(root, trackID); err == nil {
			_ = Remove(part)
		}
	}
	if err := m.deps.DB.DeleteDownload(ctx, trackID); err != nil {
		return domain.Download{}, err
	}
	track, err := m.deps.DB.Track(ctx, trackID)
	if err == nil && track.AudioPath != "" && track.AudioPath == rec.FilePath {
		_ = m.deps.DB.SetTrackAudioPath(ctx, trackID, "")
	}
	m.emit(Event{DeletedTrackID: trackID})
	return rec, nil
}

// Summary computes occupied/free space and state counts.
func (m *Manager) Summary(ctx context.Context) (Summary, error) {
	records, err := m.deps.DB.Downloads(ctx)
	if err != nil {
		return Summary{}, err
	}
	var sum Summary
	for _, rec := range records {
		switch rec.Status {
		case domain.DownloadCompleted:
			sum.CompletedCount++
			size := rec.SizeBytes
			if size <= 0 && rec.FilePath != "" {
				if info, err := os.Stat(rec.FilePath); err == nil {
					size = info.Size()
				}
			}
			sum.TotalBytes += size
		case domain.DownloadFailed:
			sum.FailedCount++
		case domain.DownloadQueued, domain.DownloadDownloading, domain.DownloadPaused:
			sum.ActiveCount++
		}
	}
	if root, rootErr := m.root(); rootErr == nil {
		if free, total, spaceErr := m.freeSpace(root); spaceErr == nil {
			sum.FreeBytes = free
			sum.LowSpace = isLowSpace(free, total)
		}
	}
	return sum, nil
}

func (m *Manager) run(parent context.Context, rec domain.Download) {
	ctx, cancel := context.WithCancel(parent)
	job := &activeJob{cancel: cancel, done: make(chan struct{})}
	m.mu.Lock()
	m.active[rec.TrackID] = job
	m.mu.Unlock()
	defer func() {
		cancel()
		m.mu.Lock()
		delete(m.active, rec.TrackID)
		m.mu.Unlock()
		close(job.done)
	}()

	fail := func(err error) {
		if err == nil {
			return
		}
		bg, bgCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer bgCancel()
		if _, getErr := m.deps.DB.Download(bg, rec.TrackID); getErr != nil {
			return
		}
		if errors.Is(err, context.Canceled) {
			if parent.Err() != nil {
				_ = m.deps.DB.UpdateDownloadStatus(bg, rec.TrackID, domain.DownloadQueued, "")
			} else if !m.isForeground() {
				_ = m.deps.DB.UpdateDownloadStatus(bg, rec.TrackID, domain.DownloadPaused, "")
			} else {
				_ = m.deps.DB.UpdateDownloadStatus(bg, rec.TrackID, domain.DownloadQueued, "")
			}
			return
		}
		_ = m.deps.DB.UpdateDownloadStatus(bg, rec.TrackID, domain.DownloadFailed, cleanHTTPError(err))
		m.emit(Event{TrackID: rec.TrackID, BatchID: rec.BatchID})
	}

	track, err := m.deps.DB.Track(ctx, rec.TrackID)
	if err != nil {
		fail(err)
		return
	}
	if track.Provider != domain.ProviderYTMusic || strings.TrimSpace(track.AudioPath) != "" {
		fail(ErrNotOnline)
		return
	}
	resolved, stream, err := m.deps.Resolver.Resolve(ctx, track)
	if err != nil {
		fail(fmt.Errorf("No se pudo obtener el audio de esta canción."))
		return
	}
	root, err := m.root()
	if err != nil {
		fail(err)
		return
	}
	part, err := PartPath(root, track.ID)
	if err != nil {
		fail(err)
		return
	}
	var lastProgressEvent time.Time
	result, err := m.fetchToPart(ctx, resolved.ProviderID, stream.URL, part, func(written, total int64) {
		bg, bgCancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer bgCancel()
		if err := m.deps.DB.UpdateDownloadProgress(bg, rec.TrackID, written, total); err != nil {
			return
		}
		now := m.deps.Now()
		if !lastProgressEvent.IsZero() && now.Sub(lastProgressEvent) < time.Second {
			return
		}
		lastProgressEvent = now
		m.emit(Event{TrackID: rec.TrackID, BatchID: rec.BatchID})
	})
	if err != nil {
		fail(err)
		return
	}
	ext := ExtensionFor(result.ContentType, result.URL)
	final, err := FinalPath(root, resolved, ext)
	if err != nil {
		fail(err)
		return
	}
	if err := os.Rename(part, final); err != nil {
		fail(fmt.Errorf("guardar archivo descargado: %w", err))
		return
	}
	info, err := os.Stat(final)
	if err != nil {
		fail(err)
		return
	}
	now := m.deps.Now().UTC()
	rec.Status = domain.DownloadCompleted
	rec.ProgressBytes = info.Size()
	rec.TotalBytes = info.Size()
	rec.FilePath = final
	rec.Format = strings.TrimPrefix(SafeExtension(ext), ".")
	rec.SizeBytes = info.Size()
	rec.Error = ""
	rec.UpdatedAt = now
	rec.CompletedAt = now
	_ = m.deps.DB.UpdateDownloadProgress(context.Background(), rec.TrackID, rec.ProgressBytes, rec.TotalBytes)
	_ = m.deps.DB.SaveDownload(context.Background(), rec)
	_ = m.deps.DB.SetTrackAudioPath(context.Background(), rec.TrackID, final)

	if artwork := m.saveArtwork(ctx, root, resolved); artwork != "" {
		rec.ArtworkPath = artwork
		_ = m.deps.DB.SaveDownload(context.Background(), rec)
	}
	if m.deps.PrefetchLyrics != nil {
		go func(id string) {
			lyricCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			_ = m.deps.PrefetchLyrics(lyricCtx, id)
		}(rec.TrackID)
	}
	m.emit(Event{TrackID: rec.TrackID, BatchID: rec.BatchID})
}

func (m *Manager) saveArtwork(ctx context.Context, root string, track domain.Track) string {
	raw := strings.TrimSpace(track.ArtworkURL)
	if raw == "" {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || !allowedArtworkHost(u.Hostname()) {
		return ""
	}
	client := &http.Client{Timeout: 15 * time.Second}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return ""
	}
	resp, err := client.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return ""
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, 5<<20))
	if err != nil || len(data) == 0 {
		return ""
	}
	ext := ".jpg"
	ct := strings.ToLower(strings.Split(resp.Header.Get("Content-Type"), ";")[0])
	switch ct {
	case "image/png":
		ext = ".png"
	case "image/webp":
		ext = ".webp"
	}
	target, err := ArtworkPath(root, track.ID, ext)
	if err != nil {
		return ""
	}
	if err := os.WriteFile(target, data, 0o644); err != nil {
		return ""
	}
	return target
}

func allowedArtworkHost(host string) bool {
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	for _, suffix := range []string{"googleusercontent.com", "ggpht.com", "ytimg.com", "youtube.com"} {
		if host == suffix || strings.HasSuffix(host, "."+suffix) {
			return true
		}
	}
	return false
}

func newID(prefix string) string {
	var raw [8]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return fmt.Sprintf("%s_%d", prefix, time.Now().UnixNano())
	}
	return prefix + "_" + hex.EncodeToString(raw[:])
}
