package app

import (
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/config"
)

func TestResolvePlaybackURLForOnlineTrack(t *testing.T) {
	cfg := config.Default()
	env := newTestEnvWith(t, cfg, fakeStreamer(t))
	id := onlineTrack(t, env)
	env.app.mediaURL = func(trackID string) string {
		return "http://127.0.0.1:41234/media/" + trackID + "?token=test"
	}

	got, err := env.app.ResolvePlaybackURL(id, false, true)
	if err != nil {
		t.Fatalf("processed online URL: %v", err)
	}
	want := "http://127.0.0.1:41234/media/" + id + "?token=test"
	if got != want {
		t.Fatalf("processed online URL = %q, want %q", got, want)
	}

	got, err = env.app.ResolvePlaybackURL(id, true, true)
	if err != nil {
		t.Fatalf("retry processed online URL: %v", err)
	}
	if !strings.HasPrefix(got, want+"&retry=") {
		t.Fatalf("retry processed URL = %q, want prefix %q", got, want+"&retry=")
	}

	got, err = env.app.ResolvePlaybackURL(id, false, false)
	if err != nil {
		t.Fatalf("fallback online URL: %v", err)
	}
	if got != testStreamURL {
		t.Fatalf("fallback online URL = %q, want %q", got, testStreamURL)
	}

	got, err = env.app.ResolvePlaybackURL(id, true, false)
	if err != nil {
		t.Fatalf("refresh fallback online URL: %v", err)
	}
	if got != testStreamURL {
		t.Fatalf("refresh fallback URL = %q, want %q", got, testStreamURL)
	}
}
