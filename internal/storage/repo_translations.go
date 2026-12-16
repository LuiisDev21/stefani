package storage

import (
	"context"
	"fmt"
	"time"
)

// SaveTranslations upserts machine translations by line id. A line's id is
// derived from its text, so a new id is a new text and never inherits an old
// translation. Rows follow the track on delete (ON DELETE CASCADE).
func (d *DB) SaveTranslations(ctx context.Context, trackID, target, source string, texts map[string]string, at time.Time) error {
	if len(texts) == 0 {
		return nil
	}
	tx, err := d.sql.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("save translations: %w", err)
	}
	defer tx.Rollback()
	for lineID, text := range texts {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO line_translations (track_id, line_id, target, text, source, updated_at)
			VALUES (?, ?, ?, ?, ?, ?)
			ON CONFLICT(line_id, target) DO UPDATE SET
				track_id = excluded.track_id,
				text = excluded.text,
				source = excluded.source,
				updated_at = excluded.updated_at`,
			trackID, lineID, target, text, source, at.UnixMilli()); err != nil {
			return fmt.Errorf("save translation %s: %w", lineID, err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("save translations: %w", err)
	}
	return nil
}

// Translations returns the stored machine translations of a track's lines.
func (d *DB) Translations(ctx context.Context, trackID, target string) (map[string]string, error) {
	rows, err := d.sql.QueryContext(ctx,
		`SELECT line_id, text FROM line_translations WHERE track_id = ? AND target = ?`, trackID, target)
	if err != nil {
		return nil, fmt.Errorf("read translations: %w", err)
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var lineID, text string
		if err := rows.Scan(&lineID, &text); err != nil {
			return nil, fmt.Errorf("read translation: %w", err)
		}
		out[lineID] = text
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read translations: %w", err)
	}
	return out, nil
}
