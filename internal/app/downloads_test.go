package app

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/downloads"
)

func TestDownloadsEmptyAndSettings(t *testing.T) {
	env := newTestEnv(t)
	list, err := env.app.Downloads()
	if err != nil {
		t.Fatal(err)
	}
	if len(list.Items) != 0 {
		t.Fatalf("items = %d", len(list.Items))
	}
	settings, err := env.app.DownloadSettings()
	if err != nil {
		t.Fatal(err)
	}
	if settings.Folder == "" || settings.DefaultFolder == "" || !settings.CanChoose {
		t.Fatalf("settings = %+v", settings)
	}
	newDir := filepath.Join(t.TempDir(), "nueva")
	saved, err := env.app.SaveDownloadSettings(newDir)
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Clean(saved.Folder) != filepath.Clean(newDir) {
		t.Fatalf("folder = %q, want %q", saved.Folder, newDir)
	}
	bad := filepath.Join(t.TempDir(), "archivo")
	if err := os.WriteFile(bad, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := env.app.SaveDownloadSettings(bad); err == nil {
		t.Fatal("expected invalid file path to fail")
	}
	after, _ := env.app.DownloadSettings()
	if after.Folder != saved.Folder {
		t.Fatalf("invalid save changed folder to %q", after.Folder)
	}
}

type captureEmitter struct {
	events []capturedEvent
}

type capturedEvent struct {
	name string
	data []any
}

func (e *captureEmitter) Emit(name string, data ...any) bool {
	e.events = append(e.events, capturedEvent{name: name, data: data})
	return true
}

func TestDownloadsReconcilesDeletedFile(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	root := env.app.downloadRoot()
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(root, "song.webm")
	if err := os.WriteFile(file, []byte("audio"), 0o644); err != nil {
		t.Fatal(err)
	}
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song", AudioPath: file})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: id, Status: domain.DownloadCompleted, FilePath: file, SizeBytes: 5}); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(file); err != nil {
		t.Fatal(err)
	}
	list, err := env.app.Downloads()
	if err != nil {
		t.Fatal(err)
	}
	if len(list.Items) != 1 || list.Items[0].Status != string(domain.DownloadMissing) || list.Items[0].Downloaded {
		t.Fatalf("items = %+v, want missing and not downloaded", list.Items)
	}
	track, err := env.db.Track(ctx, id)
	if err != nil || track.AudioPath != "" {
		t.Fatalf("audio_path = %q, want empty (err=%v)", track.AudioPath, err)
	}
}

func TestNotifyDownloadEventUsesDownloadPayload(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	root := env.app.downloadRoot()
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(root, "song.webm")
	if err := os.WriteFile(file, []byte("audio"), 0o644); err != nil {
		t.Fatal(err)
	}
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song", AudioPath: file})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: id, Status: domain.DownloadCompleted, FilePath: file, SizeBytes: 5}); err != nil {
		t.Fatal(err)
	}
	emitter := &captureEmitter{}
	env.app.emitter = emitter
	env.app.notifyDownloadEvent(downloads.Event{TrackID: id, BatchID: "b1"})
	if len(emitter.events) != 1 || emitter.events[0].name != "downloads:changed" {
		t.Fatalf("events = %+v", emitter.events)
	}
	payload, ok := emitter.events[0].data[0].(map[string]any)
	if !ok {
		t.Fatalf("payload type = %T", emitter.events[0].data[0])
	}
	dto, ok := payload["download"].(DownloadDTO)
	if !ok || dto.TrackID != id || dto.Status != string(domain.DownloadCompleted) || !dto.Downloaded {
		t.Fatalf("download payload = %+v", payload["download"])
	}
	env.app.notifyDownloadEvent(downloads.Event{DeletedTrackID: id})
	if len(emitter.events) != 2 {
		t.Fatalf("deleted event not emitted: %+v", emitter.events)
	}
	deleted, ok := emitter.events[1].data[0].(map[string]any)
	if !ok || deleted["deletedTrackId"] != id {
		t.Fatalf("deleted payload = %+v", emitter.events[1].data)
	}
}

func TestDeleteDownloadAllowsFailedRow(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song"})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: id, Status: domain.DownloadFailed, Error: "sin red"}); err != nil {
		t.Fatal(err)
	}
	if err := env.app.DeleteDownload(id); err != nil {
		t.Fatalf("delete failed row: %v", err)
	}
	if _, err := env.db.Download(ctx, id); err == nil {
		t.Fatal("failed row still present")
	}
}

func TestDownloadTrackReportsNoSpace(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song"})
	if err != nil {
		t.Fatal(err)
	}
	env.app.downloads.Close()
	mgr := downloads.New(downloads.Deps{
		DB:   env.db,
		Root: env.app.downloadRoot,
		FreeSpace: func(string) (int64, int64, error) {
			return 0, 1000, nil
		},
	})
	mgr.Start(ctx)
	t.Cleanup(mgr.Close)
	env.app.downloads = mgr
	if _, err := env.app.DownloadTrack(id); err == nil || !strings.Contains(err.Error(), "No hay espacio suficiente para guardar la descarga.") {
		t.Fatalf("err = %v, want no-space error", err)
	}
}

func TestDownloadTrackRejectsLocalTrack(t *testing.T) {
	env := newTestEnv(t)
	dir := t.TempDir()
	audio := filepath.Join(dir, "local.mp3")
	if err := os.WriteFile(audio, []byte("mp3"), 0o644); err != nil {
		t.Fatal(err)
	}
	id, err := env.db.SaveTrack(context.Background(), domain.Track{
		Provider: domain.ProviderLocal, ProviderID: "local-1", Title: "Local", AudioPath: audio,
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.app.DownloadTrack(id); err == nil || !strings.Contains(err.Error(), "pista local") {
		t.Fatalf("err = %v, want local-track error", err)
	}
}

func TestDownloadDeletePreservesLocalFilesAndClearsAudioPath(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	root := env.app.downloadRoot()
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(root, "song.webm")
	if err := os.WriteFile(file, []byte("audio"), 0o644); err != nil {
		t.Fatal(err)
	}
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song", AudioPath: file})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: id, Status: domain.DownloadCompleted, FilePath: file, SizeBytes: 5}); err != nil {
		t.Fatal(err)
	}
	if err := env.app.DeleteDownload(id); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(file); !os.IsNotExist(err) {
		t.Fatalf("downloaded file still exists: %v", err)
	}
	tr, err := env.db.Track(ctx, id)
	if err != nil || tr.AudioPath != "" {
		t.Fatalf("audio_path = %q, want empty (err=%v)", tr.AudioPath, err)
	}
}

func TestTrackDTOReportsDownloadedAndArtwork(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	root := env.app.downloadRoot()
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	audio := filepath.Join(root, "song.webm")
	art := filepath.Join(root, "cover.jpg")
	if err := os.WriteFile(audio, []byte("audio"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(art, []byte("cover"), 0o644); err != nil {
		t.Fatal(err)
	}
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song", AudioPath: audio, ArtworkURL: "https://example.invalid/cover.jpg"})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: id, Status: domain.DownloadCompleted, FilePath: audio, ArtworkPath: art, SizeBytes: 5}); err != nil {
		t.Fatal(err)
	}
	dto, err := env.app.Track(id)
	if err != nil {
		t.Fatal(err)
	}
	if !dto.Downloaded || dto.DownloadStatus != "completed" {
		t.Fatalf("download flags = %v/%q", dto.Downloaded, dto.DownloadStatus)
	}
	if !strings.HasPrefix(dto.ArtworkURL, "/artwork/") {
		t.Fatalf("artwork url = %q", dto.ArtworkURL)
	}
	if path, err := env.app.ResolveArtwork(id); err != nil || path != art {
		t.Fatalf("resolve artwork = %q, %v", path, err)
	}
}

func TestDownloadsSkipsReconcileWhileQueueIsActive(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	root := env.app.downloadRoot()
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	missingFile := filepath.Join(root, "missing.webm")
	missingID, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Missing", AudioPath: missingFile})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: missingID, Status: domain.DownloadCompleted, FilePath: missingFile, SizeBytes: 5}); err != nil {
		t.Fatal(err)
	}
	activeID, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "bcdefghijkl", Title: "Active"})
	if err != nil {
		t.Fatal(err)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: activeID, Status: domain.DownloadDownloading}); err != nil {
		t.Fatal(err)
	}
	_, err = env.app.Downloads()
	if err != nil {
		t.Fatal(err)
	}
	stored, err := env.db.Download(ctx, missingID)
	if err != nil {
		t.Fatal(err)
	}
	if stored.Status != domain.DownloadCompleted {
		t.Fatalf("Downloads persisted reconcile while active: status=%s", stored.Status)
	}
	trackBefore, err := env.db.Track(ctx, missingID)
	if err != nil || trackBefore.AudioPath != missingFile {
		t.Fatalf("audio path before idle reconcile = %q (err=%v), want %q", trackBefore.AudioPath, err, missingFile)
	}
	if err := env.db.SaveDownload(ctx, domain.Download{TrackID: activeID, Status: domain.DownloadCompleted}); err != nil {
		t.Fatal(err)
	}
	list, err := env.app.Downloads()
	if err != nil {
		t.Fatal(err)
	}
	foundMissing := false
	for _, item := range list.Items {
		if item.TrackID == missingID {
			foundMissing = true
			if item.Status != string(domain.DownloadMissing) {
				t.Fatalf("idle reconcile status = %q, want missing", item.Status)
			}
		}
	}
	if !foundMissing {
		t.Fatal("missing item not returned by Downloads")
	}
	stored, err = env.db.Download(ctx, missingID)
	if err != nil || stored.Status != domain.DownloadMissing {
		t.Fatalf("idle reconcile DB status = %q (err=%v), want missing", stored.Status, err)
	}
	trackAfter, err := env.db.Track(ctx, missingID)
	if err != nil || trackAfter.AudioPath != "" {
		t.Fatalf("audio path after idle reconcile = %q (err=%v), want empty", trackAfter.AudioPath, err)
	}
}
