package app

import (
	"context"
	"testing"

	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestAutoplayTracksUsesAnonymousRadio(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	cat := &fakeCatalog{radio: []domain.Track{{
		Provider: domain.ProviderYTMusic, ProviderID: "similar-1", Title: "Similar Song",
		Artist: "Artist", DurationMs: 180000,
	}}}
	env := newTestEnvFull(t, cfg, fakeStreamer(t), cat)
	ctx := context.Background()
	seedID, err := env.db.SaveTrack(ctx, domain.Track{
		Provider: domain.ProviderYTMusic, ProviderID: "seed-1", Title: "Seed", Artist: "Artist",
	})
	if err != nil {
		t.Fatalf("save seed: %v", err)
	}
	got, err := env.app.AutoplayTracks(seedID, 5)
	if err != nil {
		t.Fatalf("AutoplayTracks: %v", err)
	}
	if len(got) != 1 || got[0].ProviderID != "similar-1" {
		t.Fatalf("tracks = %+v, want similar-1", got)
	}
	if !got[0].Playable || got[0].AudioURL == "" {
		t.Fatalf("autoplay track should be playable: %+v", got[0])
	}
}

func TestAutoplayTracksUsesLocalHistoryWithoutAccount(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	cat := &fakeCatalog{radio: []domain.Track{{
		Provider: domain.ProviderYTMusic, ProviderID: "history-similar", Title: "History Mix",
		Artist: "Artist", DurationMs: 180000,
	}}}
	env := newTestEnvFull(t, cfg, fakeStreamer(t), cat)
	ctx := context.Background()
	seedID, err := env.db.SaveTrack(ctx, domain.Track{
		Provider: domain.ProviderYTMusic, ProviderID: "history-seed", Title: "History Seed", Artist: "Artist",
	})
	if err != nil {
		t.Fatalf("save seed: %v", err)
	}
	if err := env.db.RecordPlayback(ctx, seedID, 1000); err != nil {
		t.Fatalf("record playback: %v", err)
	}
	got, err := env.app.AutoplayTracks("unknown-track", 5)
	if err != nil {
		t.Fatalf("AutoplayTracks from history: %v", err)
	}
	if len(got) != 1 || got[0].ProviderID != "history-similar" {
		t.Fatalf("tracks = %+v, want history-similar", got)
	}
}

func TestAutoplayTracksWithoutRadioReturnsEmpty(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	env := newTestEnvFull(t, cfg, fakeStreamer(t), &fakeCatalog{})
	ctx := context.Background()
	seedID, err := env.db.SaveTrack(ctx, domain.Track{
		Provider: domain.ProviderYTMusic, ProviderID: "empty-seed", Title: "Seed", Artist: "Artist",
	})
	if err != nil {
		t.Fatalf("save seed: %v", err)
	}
	got, err := env.app.AutoplayTracks(seedID, 5)
	if err != nil {
		t.Fatalf("AutoplayTracks: %v", err)
	}
	if len(got) != 0 {
		t.Fatalf("tracks = %+v, want empty", got)
	}
}

func TestRecentlyPlayedKeepsLocalHistoryWithoutAccount(t *testing.T) {
	env := newTestEnv(t)
	const trackID = "demo:paper-boats"
	if err := env.app.ReportPlayback(trackID, 1500); err != nil {
		t.Fatalf("ReportPlayback: %v", err)
	}
	data, err := env.app.Bootstrap()
	if err != nil {
		t.Fatalf("Bootstrap: %v", err)
	}
	found := false
	for _, track := range data.RecentlyPlayed {
		if track.ID == trackID {
			found = true
			if !track.Playable || track.AudioURL == "" {
				t.Fatalf("local history track should stay playable: %+v", track)
			}
		}
	}
	if !found {
		t.Fatalf("local history missing %s: %+v", trackID, data.RecentlyPlayed)
	}
	if env.app.account != nil {
		t.Fatal("test environment should not have an account")
	}
}
