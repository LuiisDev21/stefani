package storage

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// AboutSource is the material gathered from the sources for a track, as the
// about service serialized it, with the moment it was fetched.
type AboutSource struct {
	Payload   []byte
	FetchedAt time.Time
}

// SaveAboutSource stores or replaces the material resolved for a track.
func (d *DB) SaveAboutSource(ctx context.Context, trackID string, payload []byte, at time.Time) error {
	_, err := d.sql.ExecContext(ctx, `
		INSERT INTO track_about_sources (track_id, payload, fetched_at)
		VALUES (?, ?, ?)
		ON CONFLICT(track_id) DO UPDATE SET
			payload = excluded.payload,
			fetched_at = excluded.fetched_at`,
		trackID, string(payload), at.UnixMilli())
	if err != nil {
		return fmt.Errorf("save about source: %w", err)
	}
	return nil
}

// AboutSource returns the cached material for a track, if there is one.
func (d *DB) AboutSource(ctx context.Context, trackID string) (AboutSource, bool, error) {
	var payload string
	var at int64
	err := d.sql.QueryRowContext(ctx,
		`SELECT payload, fetched_at FROM track_about_sources WHERE track_id = ?`, trackID).
		Scan(&payload, &at)
	if errors.Is(err, sql.ErrNoRows) {
		return AboutSource{}, false, nil
	}
	if err != nil {
		return AboutSource{}, false, fmt.Errorf("read about source: %w", err)
	}
	return AboutSource{Payload: []byte(payload), FetchedAt: time.UnixMilli(at).UTC()}, true, nil
}

// AboutSummary is the AI-written summary cached for a track. Sections and facts
// arrive as JSON: this package does not know their shape, the about service
// owns it.
type AboutSummary struct {
	Summary     string
	Sections    []byte
	Facts       []byte
	Model       string
	GeneratedAt time.Time
}

// SaveAboutSummary stores or replaces the generated summary for a track.
func (d *DB) SaveAboutSummary(ctx context.Context, trackID string, s AboutSummary) error {
	_, err := d.sql.ExecContext(ctx, `
		INSERT INTO track_about (track_id, summary, sections, facts, model, generated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(track_id) DO UPDATE SET
			summary = excluded.summary,
			sections = excluded.sections,
			facts = excluded.facts,
			model = excluded.model,
			generated_at = excluded.generated_at`,
		trackID, s.Summary, string(s.Sections), string(s.Facts), s.Model, s.GeneratedAt.UnixMilli())
	if err != nil {
		return fmt.Errorf("save about summary: %w", err)
	}
	return nil
}

// AboutSummary returns the cached summary for a track, if there is one.
func (d *DB) AboutSummary(ctx context.Context, trackID string) (AboutSummary, bool, error) {
	var summary, sections, facts, model string
	var at int64
	err := d.sql.QueryRowContext(ctx,
		`SELECT summary, sections, facts, model, generated_at FROM track_about WHERE track_id = ?`, trackID).
		Scan(&summary, &sections, &facts, &model, &at)
	if errors.Is(err, sql.ErrNoRows) {
		return AboutSummary{}, false, nil
	}
	if err != nil {
		return AboutSummary{}, false, fmt.Errorf("read about summary: %w", err)
	}
	return AboutSummary{
		Summary:     summary,
		Sections:    []byte(sections),
		Facts:       []byte(facts),
		Model:       model,
		GeneratedAt: time.UnixMilli(at).UTC(),
	}, true, nil
}
