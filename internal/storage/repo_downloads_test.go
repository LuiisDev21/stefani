package storage

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestDownloadRepositoryLifecycle(t *testing.T) {
	db, err := Open(filepath.Join(t.TempDir(), "downloads.db"))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer db.Close()
	ctx := context.Background()
	version, err := db.SchemaVersion(ctx)
	if err != nil || version != 6 {
		t.Fatalf("schema = %d, err=%v; want 6", version, err)
	}
	trackID, err := db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song"})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	if err := db.SaveDownloadBatch(ctx, domain.DownloadBatch{ID: "b1", Title: "Lista", Kind: "selection", CreatedAt: now}); err != nil {
		t.Fatal(err)
	}
	rec := domain.Download{TrackID: trackID, BatchID: "b1", Status: domain.DownloadQueued, CreatedAt: now, UpdatedAt: now}
	if err := db.SaveDownload(ctx, rec); err != nil {
		t.Fatal(err)
	}
	claimed, err := db.ClaimNextQueued(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if claimed.TrackID != trackID || claimed.Status != domain.DownloadDownloading || claimed.Attempts != 1 {
		t.Fatalf("claimed = %+v", claimed)
	}
	if _, err := db.ClaimNextQueued(ctx); !errors.Is(err, ErrNotFound) {
		t.Fatalf("second claim err = %v, want ErrNotFound", err)
	}
	if err := db.UpdateDownloadProgress(ctx, trackID, 10, 20); err != nil {
		t.Fatal(err)
	}
	if err := db.UpdateDownloadStatus(ctx, trackID, domain.DownloadPaused, ""); err != nil {
		t.Fatal(err)
	}
	if err := db.ResumePausedDownloads(ctx); err != nil {
		t.Fatal(err)
	}
	got, err := db.Download(ctx, trackID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Status != domain.DownloadQueued || got.ProgressBytes != 10 || got.TotalBytes != 20 {
		t.Fatalf("got = %+v", got)
	}
	if err := db.SetTrackAudioPath(ctx, trackID, "/tmp/song.webm"); err != nil {
		t.Fatal(err)
	}
	if err := db.DeleteDownload(ctx, trackID); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Download(ctx, trackID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted download still readable: %v", err)
	}
}

func TestDownloadMigrationDefaults(t *testing.T) {
	db, err := Open(filepath.Join(t.TempDir(), "downloads.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.sql.Exec(`INSERT INTO download_batches (id, title, created_at) VALUES ('b','T',1)`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.sql.Exec(`INSERT INTO downloads (track_id, status, created_at, updated_at) VALUES ('missing-track','queued',1,1)`); err == nil {
		t.Fatal("expected foreign key rejection for unknown track")
	}
}
