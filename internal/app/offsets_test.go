package app

import (
	"context"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func seedOffsetTrack(t *testing.T, env testEnv, id string) {
	t.Helper()
	if _, err := env.db.SaveTrack(context.Background(), domain.Track{
		ID:         id,
		Provider:   domain.ProviderLocal,
		ProviderID: id,
		Title:      "Track " + id,
		Artist:     "Tester",
	}); err != nil {
		t.Fatalf("seed track: %v", err)
	}
}

func TestTrackOffsetIsZeroUntilSaved(t *testing.T) {
	env := newTestEnv(t)
	seedOffsetTrack(t, env, "offset-zero")

	got, err := env.app.TrackOffset("offset-zero")
	if err != nil {
		t.Fatalf("TrackOffset: %v", err)
	}
	if got != 0 {
		t.Fatalf("TrackOffset = %d, want 0", got)
	}
}

func TestSaveTrackOffsetRoundTripsAndClears(t *testing.T) {
	env := newTestEnv(t)
	seedOffsetTrack(t, env, "offset-save")

	if err := env.app.SaveTrackOffset("offset-save", 450); err != nil {
		t.Fatalf("SaveTrackOffset: %v", err)
	}
	if got, _ := env.app.TrackOffset("offset-save"); got != 450 {
		t.Fatalf("TrackOffset = %d, want 450", got)
	}
	if err := env.app.SaveTrackOffset("offset-save", 0); err != nil {
		t.Fatalf("SaveTrackOffset to zero: %v", err)
	}
	if got, _ := env.app.TrackOffset("offset-save"); got != 0 {
		t.Fatalf("TrackOffset after clear = %d, want 0", got)
	}
}

func TestSaveTrackOffsetClampsToThePanelRange(t *testing.T) {
	env := newTestEnv(t)
	seedOffsetTrack(t, env, "offset-clamp")

	if err := env.app.SaveTrackOffset("offset-clamp", 99999); err != nil {
		t.Fatalf("SaveTrackOffset: %v", err)
	}
	if got, _ := env.app.TrackOffset("offset-clamp"); got != maxTrackOffsetMs {
		t.Fatalf("TrackOffset = %d, want %d", got, maxTrackOffsetMs)
	}
	if err := env.app.SaveTrackOffset("offset-clamp", -99999); err != nil {
		t.Fatalf("SaveTrackOffset: %v", err)
	}
	if got, _ := env.app.TrackOffset("offset-clamp"); got != -maxTrackOffsetMs {
		t.Fatalf("TrackOffset = %d, want %d", got, -maxTrackOffsetMs)
	}
}
