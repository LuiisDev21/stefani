package storage

import (
	"context"
	"testing"
)

func TestTrackOffsetRoundTrips(t *testing.T) {
	db := newTestDB(t)
	seedTrack(t, db, "t1")
	ctx := context.Background()

	if got, err := db.TrackOffset(ctx, "t1"); err != nil || got != 0 {
		t.Fatalf("TrackOffset on a new track = %d, %v; want 0, nil", got, err)
	}
	if err := db.SetTrackOffset(ctx, "t1", 250); err != nil {
		t.Fatalf("SetTrackOffset: %v", err)
	}
	if got, err := db.TrackOffset(ctx, "t1"); err != nil || got != 250 {
		t.Fatalf("TrackOffset = %d, %v; want 250, nil", got, err)
	}
	// Saving again replaces the value instead of adding a second row.
	if err := db.SetTrackOffset(ctx, "t1", -150); err != nil {
		t.Fatalf("SetTrackOffset again: %v", err)
	}
	if got, _ := db.TrackOffset(ctx, "t1"); got != -150 {
		t.Fatalf("TrackOffset after update = %d, want -150", got)
	}
}

func TestSetTrackOffsetToZeroClearsTheRow(t *testing.T) {
	db := newTestDB(t)
	seedTrack(t, db, "t1")
	ctx := context.Background()

	if err := db.SetTrackOffset(ctx, "t1", 300); err != nil {
		t.Fatalf("SetTrackOffset: %v", err)
	}
	if err := db.SetTrackOffset(ctx, "t1", 0); err != nil {
		t.Fatalf("SetTrackOffset to zero: %v", err)
	}

	var rows int
	if err := db.sql.QueryRow(`SELECT COUNT(*) FROM track_offsets`).Scan(&rows); err != nil {
		t.Fatalf("count: %v", err)
	}
	if rows != 0 {
		t.Fatalf("rows = %d, want 0", rows)
	}
	if got, _ := db.TrackOffset(ctx, "t1"); got != 0 {
		t.Fatalf("TrackOffset after clear = %d, want 0", got)
	}
}

// The offset belongs to the track: deleting it must not leave the value behind
// for an id that can be handed out again.
func TestTrackOffsetGoesWithTheTrack(t *testing.T) {
	db := newTestDB(t)
	seedTrack(t, db, "t1")
	ctx := context.Background()
	if err := db.SetTrackOffset(ctx, "t1", 400); err != nil {
		t.Fatalf("SetTrackOffset: %v", err)
	}

	if _, err := db.sql.Exec(`DELETE FROM tracks WHERE id = 't1'`); err != nil {
		t.Fatalf("delete track: %v", err)
	}
	var rows int
	if err := db.sql.QueryRow(`SELECT COUNT(*) FROM track_offsets`).Scan(&rows); err != nil {
		t.Fatalf("count: %v", err)
	}
	if rows != 0 {
		t.Fatalf("rows = %d after deleting the track, want 0", rows)
	}
}
