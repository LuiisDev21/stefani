package storage

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// TrackOffset returns the manual lyric offset saved for a track, in
// milliseconds. A track with no row was never corrected and reads as zero.
func (d *DB) TrackOffset(ctx context.Context, trackID string) (int64, error) {
	var ms int64
	err := d.sql.QueryRowContext(ctx,
		`SELECT offset_ms FROM track_offsets WHERE track_id = ?`, trackID).Scan(&ms)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("read track offset: %w", err)
	}
	return ms, nil
}

// SetTrackOffset stores the offset. Zero deletes the row: it is the same state
// as never having touched the value, and keeps the table from filling up with
// rows that only say "the default".
func (d *DB) SetTrackOffset(ctx context.Context, trackID string, offsetMs int64) error {
	if offsetMs == 0 {
		_, err := d.sql.ExecContext(ctx, `DELETE FROM track_offsets WHERE track_id = ?`, trackID)
		if err != nil {
			return fmt.Errorf("clear track offset: %w", err)
		}
		return nil
	}
	_, err := d.sql.ExecContext(ctx, `
		INSERT INTO track_offsets (track_id, offset_ms, updated_at)
		VALUES (?, ?, ?)
		ON CONFLICT(track_id) DO UPDATE SET
			offset_ms = excluded.offset_ms,
			updated_at = excluded.updated_at`,
		trackID, offsetMs, nowMs())
	if err != nil {
		return fmt.Errorf("save track offset: %w", err)
	}
	return nil
}
