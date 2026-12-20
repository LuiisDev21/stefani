package storage

import "context"

func (d *DB) TrackPlaylistIDs(ctx context.Context, trackID string) ([]string, error) {
	rows, err := d.sql.QueryContext(ctx, "SELECT DISTINCT playlist_id FROM playlist_items WHERE track_id=?", trackID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

func (d *DB) RemoveTrackFromPlaylist(ctx context.Context, playlistID, trackID string) error {
	tx, err := d.sql.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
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
