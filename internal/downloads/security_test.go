package downloads

import (
	"net/url"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestStreamURLValidationRejectsUnsafeTargets(t *testing.T) {
	cases := []string{
		"http://googlevideo.com/audio",
		"https://evil.example/audio",
		"https://user:pass@googlevideo.com/audio",
		"https://googlevideo.com.evil.test/audio",
		"file:///etc/passwd",
	}
	for _, raw := range cases {
		u, err := url.Parse(raw)
		if err == nil && allowedStreamURL(u) {
			t.Errorf("allowedStreamURL(%q) = true, want false", raw)
		}
	}
	for _, raw := range []string{"https://rr1.googlevideo.com/videoplayback", "https://googlevideo.com/audio"} {
		u, err := url.Parse(raw)
		if err != nil || !allowedStreamURL(u) {
			t.Errorf("allowedStreamURL(%q) = false, want true", raw)
		}
	}
}

func TestPathConfinementAndReservedNames(t *testing.T) {
	root := t.TempDir()
	inside := filepath.Join(root, "song.webm")
	if !IsWithinRoot(root, inside) {
		t.Fatal("inside path rejected")
	}
	if IsWithinRoot(root, filepath.Join(root, "..", "outside.webm")) {
		t.Fatal("path traversal accepted")
	}
	for _, raw := range []string{"CON", "NUL.txt", "../evil", `a\b:c`} {
		name := SanitizeName(raw)
		if strings.ContainsAny(name, `/\:*?"<>|`) || name == ".." || strings.HasPrefix(name, "..") {
			t.Fatalf("unsafe sanitized name for %q: %q", raw, name)
		}
	}
	track := domain.Track{ID: "ytmusic:abcdefghijk", Title: "../song", Artist: "CON"}
	path, err := FinalPath(root, track, ".webm")
	if err != nil {
		t.Fatal(err)
	}
	if !IsWithinRoot(root, path) {
		t.Fatalf("final path escaped root: %s", path)
	}
}

func TestArtworkHostAllowlist(t *testing.T) {
	for _, host := range []string{"lh3.googleusercontent.com", "i.ytimg.com", "yt3.ggpht.com"} {
		if !allowedArtworkHost(host) {
			t.Errorf("host %q rejected", host)
		}
	}
	for _, host := range []string{"evil.example", "googleusercontent.com.evil.test", "127.0.0.1"} {
		if allowedArtworkHost(host) {
			t.Errorf("host %q accepted", host)
		}
	}
}
