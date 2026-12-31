package storage

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

const downloadInsertColumns = `track_id, batch_id, status, progress_bytes, total_bytes,
	file_path, format, size_bytes, artwork_path, error, attempts,
	created_at, updated_at, completed_at`

const downloadColumns = `track_id, COALESCE(batch_id, ''), status, progress_bytes, total_bytes,
	file_path, format, size_bytes, artwork_path, error, attempts,
	created_at, updated_at, completed_at`

func nullableString(value string) any {
	if value == "" {
		return nil
	}
	return value
}

// SaveDownloadBatch inserts a batch row, ignoring duplicate ids.
func (d *DB) SaveDownloadBatch(ctx context.Context, b domain.DownloadBatch) error {
	if b.ID == "" {
		return fmt.Errorf("download batch needs an id")
	}
	if b.CreatedAt.IsZero() {
		b.CreatedAt = time.Now().UTC()
	}
	_, err := d.sql.ExecContext(ctx, `
		INSERT INTO download_batches (id, title, kind, created_at)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(id) DO NOTHING`,
		b.ID, b.Title, b.Kind, b.CreatedAt.UnixMilli())
	if err != nil {
		return fmt.Errorf("save download batch: %w", err)
	}
	return nil
}

// DownloadBatch loads one batch.
func (d *DB) DownloadBatch(ctx context.Context, id string) (domain.DownloadBatch, error) {
	var b domain.DownloadBatch
	var created int64
	err := d.sql.QueryRowContext(ctx,
		`SELECT id, title, kind, created_at FROM download_batches WHERE id = ?`, id).
		Scan(&b.ID, &b.Title, &b.Kind, &created)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.DownloadBatch{}, ErrNotFound
	}
	if err != nil {
		return domain.DownloadBatch{}, fmt.Errorf("load download batch: %w", err)
	}
	b.CreatedAt = msToTime(created)
	return b, nil
}

// SaveDownload inserts or updates one download record.
func (d *DB) SaveDownload(ctx context.Context, rec domain.Download) error {
	if rec.TrackID == "" {
		return fmt.Errorf("download needs a track id")
	}
	if rec.Status == "" {
		rec.Status = domain.DownloadQueued
	}
	now := time.Now().UTC()
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = now
	}
	if rec.UpdatedAt.IsZero() {
		rec.UpdatedAt = now
	}
	var completed int64
	if !rec.CompletedAt.IsZero() {
		completed = rec.CompletedAt.UnixMilli()
	}
	_, err := d.sql.ExecContext(ctx, `
		INSERT INTO downloads (`+downloadInsertColumns+`)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(track_id) DO UPDATE SET
			batch_id = excluded.batch_id,
			status = excluded.status,
			progress_bytes = excluded.progress_bytes,
			total_bytes = excluded.total_bytes,
			file_path = excluded.file_path,
			format = excluded.format,
			size_bytes = excluded.size_bytes,
			artwork_path = excluded.artwork_path,
			error = excluded.error,
			attempts = excluded.attempts,
			updated_at = excluded.updated_at,
			completed_at = excluded.completed_at`,
		rec.TrackID, nullableString(rec.BatchID), string(rec.Status), rec.ProgressBytes, rec.TotalBytes,
		rec.FilePath, rec.Format, rec.SizeBytes, rec.ArtworkPath, rec.Error, rec.Attempts,
		rec.CreatedAt.UnixMilli(), rec.UpdatedAt.UnixMilli(), completed)
	if err != nil {
		return fmt.Errorf("save download: %w", err)
	}
	return nil
}

func scanDownload(row interface{ Scan(...any) error }) (domain.Download, error) {
	var rec domain.Download
	var status string
	var created, updated, completed int64
	err := row.Scan(&rec.TrackID, &rec.BatchID, &status, &rec.ProgressBytes, &rec.TotalBytes,
		&rec.FilePath, &rec.Format, &rec.SizeBytes, &rec.ArtworkPath, &rec.Error,
		&rec.Attempts, &created, &updated, &completed)
	if err != nil {
		return domain.Download{}, err
	}
	rec.Status = domain.DownloadStatus(status)
	rec.CreatedAt = msToTime(created)
	rec.UpdatedAt = msToTime(updated)
	rec.CompletedAt = msToTime(completed)
	return rec, nil
}

// Download loads one download record.
func (d *DB) Download(ctx context.Context, trackID string) (domain.Download, error) {
	row := d.sql.QueryRowContext(ctx,
		`SELECT `+downloadColumns+` FROM downloads WHERE track_id = ?`, trackID)
	rec, err := scanDownload(row)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Download{}, ErrNotFound
	}
	if err != nil {
		return domain.Download{}, fmt.Errorf("load download: %w", err)
	}
	return rec, nil
}

// Downloads returns every download record, oldest first.
func (d *DB) Downloads(ctx context.Context) ([]domain.Download, error) {
	rows, err := d.sql.QueryContext(ctx,
		`SELECT `+downloadColumns+` FROM downloads ORDER BY created_at ASC, track_id ASC`)
	if err != nil {
		return nil, fmt.Errorf("list downloads: %w", err)
	}
	defer rows.Close()
	var out []domain.Download
	for rows.Next() {
		rec, err := scanDownload(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, rec)
	}
	return out, rows.Err()
}

// DeleteDownload removes one download record.
func (d *DB) DeleteDownload(ctx context.Context, trackID string) error {
	if _, err := d.sql.ExecContext(ctx, `DELETE FROM downloads WHERE track_id = ?`, trackID); err != nil {
		return fmt.Errorf("delete download: %w", err)
	}
	return nil
}

// UpdateDownloadProgress writes progress bytes and total size.
func (d *DB) UpdateDownloadProgress(ctx context.Context, trackID string, progress, total int64) error {
	if progress < 0 {
		progress = 0
	}
	if total < 0 {
		total = 0
	}
	_, err := d.sql.ExecContext(ctx, `
		UPDATE downloads SET progress_bytes = ?, total_bytes = ?, updated_at = ?
		WHERE track_id = ?`, progress, total, nowMs(), trackID)
	if err != nil {
		return fmt.Errorf("update download progress: %w", err)
	}
	return nil
}

// UpdateDownloadStatus changes a download's status and error message.
func (d *DB) UpdateDownloadStatus(ctx context.Context, trackID string, status domain.DownloadStatus, message string) error {
	_, err := d.sql.ExecContext(ctx, `
		UPDATE downloads SET status = ?, error = ?, updated_at = ?
		WHERE track_id = ?`, string(status), message, nowMs(), trackID)
	if err != nil {
		return fmt.Errorf("update download status: %w", err)
	}
	return nil
}

// ClaimNextQueued atomically moves the oldest queued download to downloading
// and increments its attempt counter.
func (d *DB) ClaimNextQueued(ctx context.Context) (domain.Download, error) {
	tx, err := d.sql.BeginTx(ctx, nil)
	if err != nil {
		return domain.Download{}, fmt.Errorf("begin claim download: %w", err)
	}
	defer tx.Rollback()
	row := tx.QueryRowContext(ctx, `
		SELECT `+downloadColumns+` FROM downloads
		WHERE status = ? ORDER BY created_at ASC, track_id ASC LIMIT 1`,
		string(domain.DownloadQueued))
	rec, err := scanDownload(row)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.Download{}, ErrNotFound
	}
	if err != nil {
		return domain.Download{}, fmt.Errorf("claim download: %w", err)
	}
	now := time.Now().UTC()
	rec.Status = domain.DownloadDownloading
	rec.Attempts++
	rec.UpdatedAt = now
	if _, err := tx.ExecContext(ctx, `
		UPDATE downloads SET status = ?, attempts = ?, updated_at = ?
		WHERE track_id = ?`, string(rec.Status), rec.Attempts, now.UnixMilli(), rec.TrackID); err != nil {
		return domain.Download{}, fmt.Errorf("claim download update: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return domain.Download{}, fmt.Errorf("commit claim download: %w", err)
	}
	return rec, nil
}

// ResetDownloadingDownloads moves interrupted downloads back to the queue.
func (d *DB) ResetDownloadingDownloads(ctx context.Context) error {
	_, err := d.sql.ExecContext(ctx, `
		UPDATE downloads SET status = ?, updated_at = ?
		WHERE status = ?`, string(domain.DownloadQueued), nowMs(), string(domain.DownloadDownloading))
	if err != nil {
		return fmt.Errorf("reset downloading downloads: %w", err)
	}
	return nil
}

// PauseActiveDownloads marks currently downloading rows as paused.
func (d *DB) PauseActiveDownloads(ctx context.Context) error {
	_, err := d.sql.ExecContext(ctx, `
		UPDATE downloads SET status = ?, updated_at = ?
		WHERE status = ?`, string(domain.DownloadPaused), nowMs(), string(domain.DownloadDownloading))
	if err != nil {
		return fmt.Errorf("pause downloads: %w", err)
	}
	return nil
}

// ResumePausedDownloads puts paused downloads back in the queue.
func (d *DB) ResumePausedDownloads(ctx context.Context) error {
	_, err := d.sql.ExecContext(ctx, `
		UPDATE downloads SET status = ?, updated_at = ?
		WHERE status = ?`, string(domain.DownloadQueued), nowMs(), string(domain.DownloadPaused))
	if err != nil {
		return fmt.Errorf("resume downloads: %w", err)
	}
	return nil
}

// MarkDownloadMissing records that a completed file is gone.
func (d *DB) MarkDownloadMissing(ctx context.Context, trackID, message string) error {
	_, err := d.sql.ExecContext(ctx, `
		UPDATE downloads SET status = ?, error = ?, updated_at = ?
		WHERE track_id = ?`, string(domain.DownloadMissing), message, nowMs(), trackID)
	if err != nil {
		return fmt.Errorf("mark download missing: %w", err)
	}
	return nil
}

// SetTrackAudioPath updates the local audio path used by the player.
func (d *DB) SetTrackAudioPath(ctx context.Context, trackID, path string) error {
	_, err := d.sql.ExecContext(ctx, `UPDATE tracks SET audio_path = ? WHERE id = ?`, path, trackID)
	if err != nil {
		return fmt.Errorf("set track audio path: %w", err)
	}
	return nil
}
