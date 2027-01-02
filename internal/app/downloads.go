package app

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/downloads"
	"github.com/LuiisDev21/stefani/internal/media"
	"github.com/LuiisDev21/stefani/internal/music"
	"github.com/LuiisDev21/stefani/internal/storage"
)

type appDownloadResolver struct{ app *App }

func (r *appDownloadResolver) Resolve(ctx context.Context, track domain.Track) (domain.Track, music.StreamURL, error) {
	if r == nil || r.app == nil || r.app.streamer == nil || !r.app.streamable(track) {
		return track, music.StreamURL{}, music.ErrStreamResolve
	}
	return r.app.resolvePlaybackStream(ctx, track)
}

func (r *appDownloadResolver) Recover(ctx context.Context, providerID string) (music.StreamURL, error) {
	if r == nil || r.app == nil || r.app.streamer == nil {
		return music.StreamURL{}, music.ErrYtDlpMissing
	}
	return r.app.streamer.Recover(ctx, providerID)
}

func (a *App) downloadState(trackID string) (bool, string) {
	if a.downloads == nil || a.db == nil || strings.TrimSpace(trackID) == "" {
		return false, ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	rec, err := a.db.Download(ctx, trackID)
	if err != nil {
		return false, ""
	}
	if rec.Status == domain.DownloadCompleted {
		if info, statErr := os.Stat(rec.FilePath); statErr == nil && !info.IsDir() &&
			(rec.SizeBytes <= 0 || info.Size() == rec.SizeBytes) {
			return true, string(rec.Status)
		}
		return false, string(domain.DownloadMissing)
	}
	return false, string(rec.Status)
}

func (a *App) downloadDTO(ctx context.Context, rec domain.Download) DownloadDTO {
	if rec.Status == domain.DownloadCompleted {
		if info, err := os.Stat(rec.FilePath); err != nil || info.IsDir() ||
			(rec.SizeBytes > 0 && info.Size() != rec.SizeBytes) {
			rec.Status = domain.DownloadMissing
			rec.Error = "El archivo descargado ya no está disponible."
		}
	}
	dto := DownloadDTO{
		TrackID:       rec.TrackID,
		Status:        string(rec.Status),
		ProgressBytes: rec.ProgressBytes,
		TotalBytes:    rec.TotalBytes,
		SizeBytes:     rec.SizeBytes,
		Error:         rec.Error,
		BatchID:       rec.BatchID,
		Downloaded:    rec.Status == domain.DownloadCompleted,
		CreatedAt:     rec.CreatedAt.UnixMilli(),
		UpdatedAt:     rec.UpdatedAt.UnixMilli(),
	}
	if !rec.CompletedAt.IsZero() {
		dto.CompletedAt = rec.CompletedAt.UnixMilli()
	}
	if rec.BatchID != "" {
		if batch, err := a.db.DownloadBatch(ctx, rec.BatchID); err == nil {
			dto.BatchTitle = batch.Title
		}
	}
	if track, err := a.db.Track(ctx, rec.TrackID); err == nil {
		dto.Title = track.Title
		dto.Artist = track.Artist
		dto.Album = track.Album
		dto.ArtworkURL = track.ArtworkURL
	}
	if rec.ArtworkPath != "" {
		if _, err := os.Stat(rec.ArtworkPath); err == nil {
			dto.ArtworkURL = "/artwork/" + rec.TrackID
		}
	}
	if dto.Title == "" {
		dto.Title = rec.TrackID
	}
	return dto
}

func downloadError(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, downloads.ErrNotOnline):
		return errors.New("No se puede descargar una pista local.")
	case errors.Is(err, downloads.ErrNoRoot):
		return errors.New("No se puede escribir en la carpeta de descargas.")
	case errors.Is(err, downloads.ErrNoSpace):
		return errors.New("No hay espacio suficiente para guardar la descarga.")
	case errors.Is(err, downloads.ErrNotCancellable):
		return errors.New("Esta descarga no se puede cancelar.")
	case errors.Is(err, downloads.ErrNotRetryable):
		return errors.New("Esta descarga no se puede reintentar.")
	case errors.Is(err, downloads.ErrNotDownloaded), errors.Is(err, storage.ErrNotFound):
		return errors.New("no encontré esa descarga")
	default:
		return err
	}
}

// Downloads returns the download list and storage summary.
func (a *App) Downloads() (DownloadsDTO, error) {
	if a.downloads == nil {
		return DownloadsDTO{Items: []DownloadDTO{}, Folder: a.downloadRoot()}, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	records, err := a.downloads.List(ctx)
	if err != nil {
		return DownloadsDTO{}, err
	}
	active := false
	for _, rec := range records {
		if rec.Status == domain.DownloadQueued || rec.Status == domain.DownloadDownloading || rec.Status == domain.DownloadPaused {
			active = true
			break
		}
	}
	if !active {
		// Reconcile stats every completed file; only do it when the queue is
		// idle so progress events from active downloads stay cheap.
		a.downloads.Reconcile(ctx)
		records, err = a.downloads.List(ctx)
		if err != nil {
			return DownloadsDTO{}, err
		}
	}
	summary, err := a.downloads.Summary(ctx)
	if err != nil {
		return DownloadsDTO{}, err
	}
	out := DownloadsDTO{
		Items:          make([]DownloadDTO, 0, len(records)),
		TotalBytes:     summary.TotalBytes,
		FreeBytes:      summary.FreeBytes,
		ActiveCount:    summary.ActiveCount,
		CompletedCount: summary.CompletedCount,
		FailedCount:    summary.FailedCount,
		LowSpace:       summary.LowSpace,
		Folder:         a.downloadRoot(),
	}
	for _, rec := range records {
		out.Items = append(out.Items, a.downloadDTO(ctx, rec))
	}
	return out, nil
}

// DownloadTrack queues one track for offline download.
func (a *App) DownloadTrack(trackID string) (DownloadDTO, error) {
	if a.downloads == nil {
		return DownloadDTO{}, errors.New("Las descargas no están disponibles en este entorno.")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	rec, err := a.downloads.QueueTrack(ctx, trackID)
	if err != nil {
		return DownloadDTO{}, downloadError(err)
	}
	return a.downloadDTO(ctx, rec), nil
}

// DownloadTracks queues a selection, album or playlist.
func (a *App) DownloadTracks(trackIDs []string, batchTitle string) (DownloadBatchDTO, error) {
	if a.downloads == nil {
		return DownloadBatchDTO{}, errors.New("Las descargas no están disponibles en este entorno.")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	result, err := a.downloads.QueueTracks(ctx, trackIDs, batchTitle)
	if err != nil {
		return DownloadBatchDTO{}, downloadError(err)
	}
	return DownloadBatchDTO{
		BatchID: result.BatchID,
		Title:   result.Title,
		Queued:  result.Queued,
		Skipped: result.Skipped,
		Failed:  result.Failed,
	}, nil
}

// CancelDownload stops an active or queued download.
func (a *App) CancelDownload(trackID string) error {
	if a.downloads == nil {
		return errors.New("Las descargas no están disponibles en este entorno.")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	return downloadError(a.downloads.Cancel(ctx, trackID))
}

// RetryDownload requeues a failed or missing download.
func (a *App) RetryDownload(trackID string) (DownloadDTO, error) {
	if a.downloads == nil {
		return DownloadDTO{}, errors.New("Las descargas no están disponibles en este entorno.")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	rec, err := a.downloads.Retry(ctx, trackID)
	if err != nil {
		return DownloadDTO{}, downloadError(err)
	}
	return a.downloadDTO(ctx, rec), nil
}

// DeleteDownload removes a completed or missing download.
func (a *App) DeleteDownload(trackID string) error {
	if a.downloads == nil {
		return errors.New("Las descargas no están disponibles en este entorno.")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	if _, err := a.downloads.Delete(ctx, trackID); err != nil {
		return downloadError(err)
	}
	return nil
}

// DownloadSettings returns the current and default download folders.
func (a *App) DownloadSettings() (DownloadSettingsDTO, error) {
	folder := a.downloadRoot()
	def := a.defaultDownloadsDir
	return DownloadSettingsDTO{
		Folder:        folder,
		DefaultFolder: def,
		CanChoose:     runtime.GOOS != "android",
	}, nil
}

// SaveDownloadSettings validates and persists a new desktop folder. Existing
// downloads keep their stored file_path; only new jobs use the new folder.
func (a *App) SaveDownloadSettings(folder string) (DownloadSettingsDTO, error) {
	folder = strings.TrimSpace(folder)
	if runtime.GOOS == "android" && folder != "" {
		return DownloadSettingsDTO{}, errors.New("En Android las descargas se guardan en el almacenamiento de la app.")
	}
	cfg := a.currentConfig()
	if folder == "" {
		cfg.Downloads.Folder = ""
	} else {
		clean, err := validateDownloadFolder(folder)
		if err != nil {
			return DownloadSettingsDTO{}, err
		}
		if clean == filepath.Clean(a.defaultDownloadsDir) {
			cfg.Downloads.Folder = ""
		} else {
			cfg.Downloads.Folder = clean
		}
	}
	if err := a.configs.Save(cfg); err != nil {
		return DownloadSettingsDTO{}, err
	}
	a.mu.Lock()
	a.cfg = cfg
	onChange := a.onConfigChange
	a.mu.Unlock()
	if onChange != nil {
		onChange(cfg)
	}
	a.emit("settings:changed")
	return a.DownloadSettings()
}

// PickDownloadFolder opens the native folder picker and saves the choice.
func (a *App) PickDownloadFolder() (DownloadSettingsDTO, error) {
	if runtime.GOOS == "android" {
		return DownloadSettingsDTO{}, errors.New("En Android las descargas se guardan en el almacenamiento de la app.")
	}
	if a.pickDownloadFolder == nil {
		return DownloadSettingsDTO{}, errors.New("No se puede abrir el selector de carpetas en este entorno.")
	}
	folder, err := a.pickDownloadFolder()
	if err != nil {
		return DownloadSettingsDTO{}, err
	}
	if strings.TrimSpace(folder) == "" {
		return a.DownloadSettings()
	}
	return a.SaveDownloadSettings(folder)
}

// SetDownloadsForeground pauses or resumes active downloads when the Android
// app leaves or returns to the foreground.
func (a *App) SetDownloadsForeground(foreground bool) {
	if a.downloads != nil {
		a.downloads.SetForeground(foreground)
	}
}

// notifyDownloadEvent emits the stable downloads:changed payload: a refreshed
// DownloadDTO for track changes, or the deleted id when a row is removed.
func (a *App) notifyDownloadEvent(event downloads.Event) {
	if event.DeletedTrackID != "" {
		a.emit("downloads:changed", map[string]any{"deletedTrackId": event.DeletedTrackID})
		return
	}
	if event.TrackID != "" && a.db != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if rec, err := a.db.Download(ctx, event.TrackID); err == nil {
			payload := map[string]any{"download": a.downloadDTO(ctx, rec)}
			if event.BatchID != "" {
				payload["batchId"] = event.BatchID
			}
			a.emit("downloads:changed", payload)
			return
		}
	}
	a.emit("downloads:changed", event)
}

// ResolveArtwork returns the local cover path of a completed download.
func (a *App) ResolveArtwork(trackID string) (string, error) {
	if a.db == nil {
		return "", media.ErrNoArtwork
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	rec, err := a.db.Download(ctx, trackID)
	if err != nil || rec.ArtworkPath == "" {
		return "", media.ErrNoArtwork
	}
	if info, err := os.Stat(rec.ArtworkPath); err != nil || info.IsDir() {
		return "", media.ErrNoArtwork
	}
	return rec.ArtworkPath, nil
}
