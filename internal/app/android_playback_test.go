package app

import (
	"context"
	"net/url"
	"strings"
	"testing"
)

func TestResolvePlaybackURLUsesPlatformMediaEndpointForLocalTracks(t *testing.T) {
	env := newTestEnv(t)
	tracks, err := env.db.AllTracks(context.Background())
	if err != nil {
		t.Fatalf("all tracks: %v", err)
	}
	var localID string
	for _, track := range tracks {
		if track.AudioPath != "" {
			localID = track.ID
			break
		}
	}
	if localID == "" {
		t.Fatal("demo fixture has no local track")
	}

	env.app.mediaURL = func(trackID string) string {
		return "http://127.0.0.1:41234/media/" + trackID + "?token=test"
	}
	got, err := env.app.ResolvePlaybackURL(localID, false, true)
	if err != nil {
		t.Fatalf("ResolvePlaybackURL: %v", err)
	}
	want := "http://127.0.0.1:41234/media/" + localID + "?token=test"
	if got != want {
		t.Fatalf("url = %q, want %q", got, want)
	}

	// processed=false keeps the relative asset URL even when the loopback
	// server exists, so TinyDroid can fall back without audio effects.
	got, err = env.app.ResolvePlaybackURL(localID, false, false)
	if err != nil {
		t.Fatalf("ResolvePlaybackURL fallback: %v", err)
	}
	if want := "/media/" + url.PathEscape(localID); got != want {
		t.Fatalf("fallback url = %q, want %q", got, want)
	}

	env.app.mediaURL = nil
	got, err = env.app.ResolvePlaybackURL(localID, false, true)
	if err != nil {
		t.Fatalf("ResolvePlaybackURL without endpoint: %v", err)
	}
	if want := "/media/" + url.PathEscape(localID); got != want {
		t.Fatalf("desktop url = %q, want %q", got, want)
	}
}

func TestAudioCapabilitiesReportsLoopbackProbe(t *testing.T) {
	env := newTestEnv(t)
	env.app.mediaURL = func(trackID string) string { return "http://127.0.0.1:41234/media/" + trackID + "?token=test" }
	env.app.mediaProbeURL = "http://127.0.0.1:41234/health?token=test"
	caps := env.app.AudioCapabilities()
	if !caps.Processed || caps.ProbeURL != env.app.mediaProbeURL {
		t.Fatalf("caps = %+v", caps)
	}
	env.app.mediaURL = nil
	env.app.mediaProbeURL = ""
	caps = env.app.AudioCapabilities()
	if caps.Processed || caps.Reason == "" {
		t.Fatalf("fallback caps = %+v", caps)
	}
}

func TestResolvePlaybackURLRejectsUnknownTrack(t *testing.T) {
	env := newTestEnv(t)
	if _, err := env.app.ResolvePlaybackURL("ytmusic:missing", false, false); err == nil {
		t.Fatal("ResolvePlaybackURL accepted a missing track")
	}
}

func TestImportPathsSavesSelectedAudioInLibrary(t *testing.T) {
	env := newTestEnv(t)
	tracks, err := env.db.AllTracks(context.Background())
	if err != nil {
		t.Fatalf("all tracks: %v", err)
	}
	var source string
	for _, track := range tracks {
		if track.AudioPath != "" {
			source = track.AudioPath
			break
		}
	}
	if source == "" {
		t.Fatal("demo fixture has no local track")
	}
	result, err := env.app.importPaths([]string{source})
	if err != nil {
		t.Fatalf("importPaths: %v", err)
	}
	if len(result.Imported) != 1 {
		t.Fatalf("imported = %d, want 1", len(result.Imported))
	}
	if !result.Imported[0].InLibrary {
		t.Fatal("imported track is not marked in library")
	}
	library, err := env.app.Library()
	if err != nil {
		t.Fatalf("Library: %v", err)
	}
	found := false
	for _, track := range library {
		if track.ID == result.Imported[0].ID {
			found = true
		}
	}
	if !found {
		t.Fatalf("Library does not contain imported track %q", result.Imported[0].ID)
	}
	if !strings.HasPrefix(result.Imported[0].AudioURL, "/media/") {
		t.Fatalf("local audio URL = %q", result.Imported[0].AudioURL)
	}
}
