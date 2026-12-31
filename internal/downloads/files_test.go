package downloads

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestExtensionForMapsAudioTypesAndFallsBackSafely(t *testing.T) {
	cases := map[string]string{
		"audio/mp4":              ".m4a",
		"audio/webm;codecs=opus": ".webm",
		"audio/ogg":              ".ogg",
		"audio/opus":             ".ogg",
		"audio/mpeg":             ".mp3",
		"audio/aac":              ".aac",
		"audio/flac":             ".flac",
		"audio/wav":              ".wav",
		"video/mp4":              ".m4a",
	}
	for contentType, want := range cases {
		if got := ExtensionFor(contentType, "https://example.invalid/audio"); got != want {
			t.Errorf("ExtensionFor(%q) = %q, want %q", contentType, got, want)
		}
	}
	if got := ExtensionFor("", "https://example.invalid/audio?mime=audio%2Fwebm"); got != ".webm" {
		t.Errorf("mime query fallback = %q, want .webm", got)
	}
	if got := ExtensionFor("", "https://example.invalid/audio.opus"); got != ".opus" {
		t.Errorf("path fallback = %q, want .opus", got)
	}
}

func TestSafeExtensionRejectsNonAudio(t *testing.T) {
	if got := SafeExtension("exe"); got != ".m4a" {
		t.Fatalf("SafeExtension(exe) = %q, want .m4a", got)
	}
	if got := SafeExtension(".webm"); got != ".webm" {
		t.Fatalf("SafeExtension(.webm) = %q, want .webm", got)
	}
}

func TestSanitizeNameAndPathConfinement(t *testing.T) {
	for _, raw := range []string{"CON", "NUL.txt", "../evil", `a\b:c`, "  .  ", strings.Repeat("x", 300)} {
		got := SanitizeName(raw)
		if got == "" || strings.ContainsAny(got, `/\\:*?"<>|`) || got == ".." || strings.HasPrefix(got, "..") {
			t.Fatalf("SanitizeName(%q) = %q", raw, got)
		}
	}
	root := t.TempDir()
	track := domain.Track{ID: "ytmusic:abcdefghijk", Title: "../song", Artist: "CON"}
	final, err := FinalPath(root, track, ".webm")
	if err != nil {
		t.Fatal(err)
	}
	if !IsWithinRoot(root, final) || !strings.HasSuffix(final, ".webm") {
		t.Fatalf("final path escaped root: %s", final)
	}
	part, err := PartPath(root, track.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !IsWithinRoot(root, part) || !strings.HasSuffix(part, ".part") {
		t.Fatalf("part path escaped root: %s", part)
	}
	art, err := ArtworkPath(root, track.ID, ".png")
	if err != nil {
		t.Fatal(err)
	}
	if !IsWithinRoot(root, art) || !strings.HasSuffix(art, ".png") {
		t.Fatalf("artwork path escaped root: %s", art)
	}
	if IsWithinRoot(root, filepath.Join(root, "..", "outside.webm")) {
		t.Fatal("traversal path accepted")
	}
}

func TestRemoveIsIdempotentAndEnsureRootRecreates(t *testing.T) {
	root := filepath.Join(t.TempDir(), "downloads")
	if err := EnsureRoot(root); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(root, "file.webm")
	if err := os.WriteFile(file, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := Remove(file); err != nil {
		t.Fatal(err)
	}
	if err := Remove(file); err != nil {
		t.Fatalf("second remove: %v", err)
	}
	if err := os.Remove(root); err != nil {
		t.Fatal(err)
	}
	if err := EnsureRoot(root); err != nil {
		t.Fatalf("EnsureRoot after delete: %v", err)
	}
	if info, err := os.Stat(root); err != nil || !info.IsDir() {
		t.Fatalf("root not recreated: %v", err)
	}
}
