package storage

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

// validatePlaylistMembership checks both references within the same transaction
// that changes membership, including no-op removals.
func validatePlaylistMembership(ctx context.Context, tx *sql.Tx, playlistID, trackID string) error {
	if strings.TrimSpace(playlistID) == "" || strings.TrimSpace(trackID) == "" {
		return fmt.Errorf("playlist and track IDs are required")
	}
	var playlistExists, trackExists bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM playlists WHERE id=?),
        EXISTS(SELECT 1 FROM tracks WHERE id=?)`, playlistID, trackID).Scan(&playlistExists, &trackExists); err != nil {
		return err
	}
	if !playlistExists {
		return fmt.Errorf("playlist: %w", ErrNotFound)
	}
	if !trackExists {
		return fmt.Errorf("track: %w", ErrNotFound)
	}
	return nil
}

func (d *DB) TrackPlaylistIDs(ctx context.Context, trackID string) ([]string, error) {
	if strings.TrimSpace(trackID) == "" {
		return nil, fmt.Errorf("track ID is required")
	}
	rows, err := d.sql.QueryContext(ctx, `SELECT DISTINCT pi.playlist_id FROM tracks t
        LEFT JOIN playlist_items pi ON pi.track_id=t.id WHERE t.id=?`, trackID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	found := false
	for rows.Next() {
		found = true
		var id sql.NullString
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		if id.Valid {
			out = append(out, id.String)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if !found {
		return nil, fmt.Errorf("track: %w", ErrNotFound)
	}
	return out, nil
}

func (d *DB) RemoveTrackFromPlaylist(ctx context.Context, playlistID, trackID string) error {
	tx, err := d.sql.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := validatePlaylistMembership(ctx, tx, playlistID, trackID); err != nil {
		return err
	}
	result, err := tx.ExecContext(ctx, "DELETE FROM playlist_items WHERE playlist_id=? AND track_id=?", playlistID, trackID)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return tx.Commit()
	}
	if err := compactPositions(ctx, tx, playlistID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "UPDATE playlists SET updated_at=? WHERE id=?", nowMs(), playlistID); err != nil {
		return err
	}
	return tx.Commit()
}
