package config

import (
	"path/filepath"
	"strings"
	"testing"
)

func TestDefaultDownloadsFolder(t *testing.T) {
	folder := DefaultDownloadsFolder()
	if folder == "" {
		t.Fatal("expected a desktop downloads folder")
	}
	if filepath.Base(folder) != "STEFANI" || filepath.Base(filepath.Dir(folder)) != "Music" {
		t.Fatalf("unexpected default downloads folder: %s", folder)
	}
}

func TestConfigNormalizesDownloadsFolder(t *testing.T) {
	cfg := Default()
	cfg.Downloads.Folder = "  " + filepath.Join(t.TempDir(), "descargas") + "  "
	cfg.normalize()
	if strings.TrimSpace(cfg.Downloads.Folder) != cfg.Downloads.Folder || cfg.Downloads.Folder == "" {
		t.Fatalf("downloads folder was not trimmed: %q", cfg.Downloads.Folder)
	}
}
