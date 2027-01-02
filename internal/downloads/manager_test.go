package downloads

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/music"
	"github.com/LuiisDev21/stefani/internal/storage"
)

type fakeResolver struct {
	url     string
	recover func() string
	calls   atomic.Int32
}

func (f *fakeResolver) Resolve(_ context.Context, track domain.Track) (domain.Track, music.StreamURL, error) {
	f.calls.Add(1)
	return track, music.StreamURL{URL: f.url, VideoID: track.ProviderID}, nil
}

func (f *fakeResolver) Recover(_ context.Context, _ string) (music.StreamURL, error) {
	if f.recover != nil {
		return music.StreamURL{URL: f.recover()}, nil
	}
	return music.StreamURL{URL: f.url}, nil
}

type dlEnv struct {
	db      *storage.DB
	mgr     *Manager
	root    string
	track   domain.Track
	trackID string
}

func newDLEvn(t *testing.T, resolver *fakeResolver, client *http.Client, allowTestHost bool) dlEnv {
	t.Helper()
	dir := t.TempDir()
	db, err := storage.Open(filepath.Join(dir, "test.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	root := filepath.Join(dir, "downloads")
	deps := Deps{
		DB:         db,
		Resolver:   resolver,
		Root:       func() string { return root },
		Workers:    1,
		HTTPClient: client,
	}
	if allowTestHost {
		deps.AllowedStreamHost = func(string) bool { return true }
	}
	mgr := New(deps)
	mgr.Start(context.Background())
	t.Cleanup(mgr.Close)
	track := domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "abcdefghijk", Title: "Song", Artist: "Artist", Album: "Album"}
	id, err := db.SaveTrack(context.Background(), track)
	if err != nil {
		t.Fatalf("save track: %v", err)
	}
	track.ID = id
	return dlEnv{db: db, mgr: mgr, root: root, track: track, trackID: id}
}

func waitForStatus(t *testing.T, db *storage.DB, id string, want domain.DownloadStatus) domain.Download {
	t.Helper()
	deadline := time.Now().Add(8 * time.Second)
	var last error
	for time.Now().Before(deadline) {
		rec, err := db.Download(context.Background(), id)
		if err == nil && rec.Status == want {
			return rec
		}
		last = err
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatalf("download %s did not reach %s (last=%v)", id, want, last)
	return domain.Download{}
}

func TestQueueTrackDownloadsAndReusesCompletedFile(t *testing.T) {
	payload := []byte("fake webm audio bytes")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)

	rec, err := env.mgr.QueueTrack(context.Background(), env.trackID)
	if err != nil {
		t.Fatalf("queue: %v", err)
	}
	if rec.Status != domain.DownloadQueued {
		t.Fatalf("status = %s, want queued", rec.Status)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if done.SizeBytes != int64(len(payload)) {
		t.Fatalf("size = %d, want %d", done.SizeBytes, len(payload))
	}
	if done.Format != "webm" {
		t.Fatalf("format = %q, want webm", done.Format)
	}
	data, err := os.ReadFile(done.FilePath)
	if err != nil || !bytes.Equal(data, payload) {
		t.Fatalf("downloaded file mismatch: %v", err)
	}
	if !IsWithinRoot(env.root, done.FilePath) {
		t.Fatalf("file outside root: %s", done.FilePath)
	}
	tr, err := env.db.Track(context.Background(), env.trackID)
	if err != nil || tr.AudioPath != done.FilePath {
		t.Fatalf("track audio path = %q, want %q", tr.AudioPath, done.FilePath)
	}
	again, err := env.mgr.QueueTrack(context.Background(), env.trackID)
	if err != nil {
		t.Fatalf("queue again: %v", err)
	}
	if again.Status != domain.DownloadCompleted {
		t.Fatalf("second queue status = %s", again.Status)
	}
	if n := len(mustDownloads(t, env.db)); n != 1 {
		t.Fatalf("download rows = %d, want 1", n)
	}
}

func mustDownloads(t *testing.T, db *storage.DB) []domain.Download {
	t.Helper()
	rows, err := db.Downloads(context.Background())
	if err != nil {
		t.Fatalf("list downloads: %v", err)
	}
	return rows
}

func TestCancelRemovesPartialAndRecord(t *testing.T) {
	started := make(chan struct{}, 1)
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		w.Header().Set("Content-Length", "1000000")
		w.WriteHeader(http.StatusOK)
		if f, ok := w.(http.Flusher); ok {
			f.Flush()
		}
		select {
		case started <- struct{}{}:
		default:
		}
		<-r.Context().Done()
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatalf("queue: %v", err)
	}
	waitForStatus(t, env.db, env.trackID, domain.DownloadDownloading)
	if err := env.mgr.Cancel(context.Background(), env.trackID); err != nil {
		t.Fatalf("cancel: %v", err)
	}
	if _, err := env.db.Download(context.Background(), env.trackID); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("download record still present: %v", err)
	}
	part, _ := PartPath(env.root, env.trackID)
	if _, err := os.Stat(part); !os.IsNotExist(err) {
		t.Fatalf("partial file still exists: %v", err)
	}
}

func TestRetryAfterFailure(t *testing.T) {
	var fail atomic.Bool
	fail.Store(true)
	payload := []byte("retry bytes")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if fail.Load() {
			http.Error(w, "temporary", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "audio/mp4")
		http.ServeContent(w, r, "song.m4a", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatalf("queue: %v", err)
	}
	waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	fail.Store(false)
	if _, err := env.mgr.Retry(context.Background(), env.trackID); err != nil {
		t.Fatalf("retry: %v", err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if done.Format != "m4a" {
		t.Fatalf("format = %q, want m4a", done.Format)
	}
}

func TestRangeResumeKeepsExistingBytes(t *testing.T) {
	payload := []byte("0123456789abcdefghijklmnopqrstuvwxyz")
	var rangeSeen atomic.Bool
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.Header.Get("Range"), "bytes=") {
			rangeSeen.Store(true)
		}
		w.Header().Set("Content-Type", "audio/ogg")
		http.ServeContent(w, r, "song.ogg", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	part, err := PartPath(env.root, env.trackID)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(part, payload[:10], 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatalf("queue: %v", err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if !rangeSeen.Load() {
		t.Fatal("server did not receive a Range request")
	}
	data, err := os.ReadFile(done.FilePath)
	if err != nil || !bytes.Equal(data, payload) {
		t.Fatalf("resumed file mismatch: %v data=%q", err, data)
	}
}

func TestQueueRejectsWhenNoSpace(t *testing.T) {
	env := newDLEvn(t, &fakeResolver{url: "https://example.invalid/song"}, http.DefaultClient, false)
	env.mgr.deps.FreeSpace = func(string) (int64, int64, error) {
		return 0, 1000, nil
	}
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); !errors.Is(err, ErrNoSpace) {
		t.Fatalf("queue track error = %v, want ErrNoSpace", err)
	}
	if rows := mustDownloads(t, env.db); len(rows) != 0 {
		t.Fatalf("downloads after no-space queue = %d, want 0", len(rows))
	}
	if _, err := env.mgr.QueueTracks(context.Background(), []string{env.trackID}, "Lista"); !errors.Is(err, ErrNoSpace) {
		t.Fatalf("queue tracks error = %v, want ErrNoSpace", err)
	}
}

func TestSummaryReportsLowSpace(t *testing.T) {
	env := newDLEvn(t, &fakeResolver{}, http.DefaultClient, false)
	env.mgr.deps.FreeSpace = func(string) (int64, int64, error) {
		return 100 << 20, 100 << 30, nil
	}
	sum, err := env.mgr.Summary(context.Background())
	if err != nil {
		t.Fatalf("summary: %v", err)
	}
	if !sum.LowSpace || sum.FreeBytes != 100<<20 {
		t.Fatalf("summary = %+v, want lowSpace=true free=100MiB", sum)
	}
	env.mgr.deps.FreeSpace = func(string) (int64, int64, error) {
		return 10 << 30, 100 << 30, nil
	}
	sum, err = env.mgr.Summary(context.Background())
	if err != nil {
		t.Fatalf("summary: %v", err)
	}
	if sum.LowSpace {
		t.Fatalf("summary = %+v, want lowSpace=false at 10%% free", sum)
	}
}

func TestSetForegroundResumesPausedOnFreshManager(t *testing.T) {
	env := newDLEvn(t, &fakeResolver{url: "https://example.invalid/song"}, http.DefaultClient, false)
	ctx := context.Background()
	if err := env.db.SaveDownload(ctx, domain.Download{
		TrackID: env.trackID, Status: domain.DownloadPaused, ProgressBytes: 10, CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}); err != nil {
		t.Fatal(err)
	}
	env.mgr.SetForeground(true)
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		rec, err := env.db.Download(ctx, env.trackID)
		if err == nil && rec.Status != domain.DownloadPaused {
			return
		}
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatal("paused download stayed paused after SetForeground(true)")
}

func TestRejectsDisallowedHost(t *testing.T) {
	env := newDLEvn(t, &fakeResolver{url: "https://evil.example/audio"}, http.DefaultClient, false)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatalf("queue: %v", err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	if done.Error == "" {
		t.Fatal("expected an error message")
	}
	if _, err := os.Stat(filepath.Join(env.root, "artwork")); !os.IsNotExist(err) && err != nil {
		// artwork folder is optional; only assert no completed file
	}
}

func TestSanitizeNameAndFinalPath(t *testing.T) {
	if got := SanitizeName("AC/DC: <Live>?"); strings.ContainsAny(got, `/\:*?"<>|`) {
		t.Fatalf("unsafe name: %q", got)
	}
	if got := SanitizeName("CON"); got == "CON" {
		t.Fatalf("reserved name not protected: %q", got)
	}
	if got := SanitizeName("../../etc/passwd"); strings.Contains(got, "..") {
		t.Fatalf("traversal kept in name: %q", got)
	}
	root := t.TempDir()
	track := domain.Track{ID: "ytmusic:abcdefghijk", Title: "T", Artist: "A"}
	path, err := FinalPath(root, track, "webm")
	if err != nil {
		t.Fatal(err)
	}
	if !IsWithinRoot(root, path) || !strings.HasSuffix(path, ".webm") {
		t.Fatalf("unexpected path: %s", path)
	}
	if _, err := ArtworkPath(root, track.ID, ".png"); err != nil {
		t.Fatal(err)
	}
}

func TestProgressEmitsEventsDuringDownload(t *testing.T) {
	payload := []byte("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(payload)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload[:16])
		if f, ok := w.(http.Flusher); ok {
			f.Flush()
		}
		time.Sleep(1200 * time.Millisecond)
		_, _ = w.Write(payload[16:])
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	events := make(chan Event, 32)
	env.mgr.deps.Notify = func(event Event) { events <- event }
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(4 * time.Second)
	sawProgress := false
	for time.Now().Before(deadline) && !sawProgress {
		select {
		case event := <-events:
			if event.TrackID != env.trackID {
				continue
			}
			rec, err := env.db.Download(context.Background(), env.trackID)
			if err == nil && rec.Status == domain.DownloadDownloading && rec.ProgressBytes > 0 {
				sawProgress = true
			}
		case <-time.After(50 * time.Millisecond):
		}
	}
	if !sawProgress {
		t.Fatal("no progress event was emitted while downloading")
	}
	waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
}

func TestDeleteFailedRemovesRecord(t *testing.T) {
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	if _, err := env.mgr.Delete(context.Background(), env.trackID); err != nil {
		t.Fatalf("delete failed download: %v", err)
	}
	if _, err := env.db.Download(context.Background(), env.trackID); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("failed download still present: %v", err)
	}
}

func TestReconcileMarksTruncatedCompletedMissing(t *testing.T) {
	payload := []byte("complete audio bytes")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if err := os.Truncate(done.FilePath, 4); err != nil {
		t.Fatal(err)
	}
	env.mgr.Reconcile(context.Background())
	rec, err := env.db.Download(context.Background(), env.trackID)
	if err != nil {
		t.Fatal(err)
	}
	if rec.Status != domain.DownloadMissing || rec.Error == "" {
		t.Fatalf("record = %+v, want missing with error", rec)
	}
	track, err := env.db.Track(context.Background(), env.trackID)
	if err != nil || track.AudioPath != "" {
		t.Fatalf("audio_path = %q, want empty (err=%v)", track.AudioPath, err)
	}
}

func TestQueueTracksRequeuesTruncatedCompleted(t *testing.T) {
	payload := []byte("complete audio bytes")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if err := os.Truncate(done.FilePath, 4); err != nil {
		t.Fatal(err)
	}
	res, err := env.mgr.QueueTracks(context.Background(), []string{env.trackID}, "Lista")
	if err != nil {
		t.Fatal(err)
	}
	if res.Queued != 1 || res.Skipped != 0 {
		t.Fatalf("batch result = %+v, want queued=1 skipped=0", res)
	}
	again := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if again.SizeBytes != int64(len(payload)) {
		t.Fatalf("repaired size = %d, want %d", again.SizeBytes, len(payload))
	}
}

func TestDeleteCompletedWithinFiveSeconds(t *testing.T) {
	payload := []byte("delete audio")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	start := time.Now()
	if _, err := env.mgr.Delete(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	if elapsed := time.Since(start); elapsed > 5*time.Second {
		t.Fatalf("delete took %s, want <=5s", elapsed)
	}
	if _, err := os.Stat(done.FilePath); !os.IsNotExist(err) {
		t.Fatalf("file still exists: %v", err)
	}
}

func TestQueueTracksTenTracksSkipsCompletedAndQueuesRest(t *testing.T) {
	payload := []byte("bulk ten")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/mp4")
		http.ServeContent(w, r, "song.m4a", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	ids := []string{env.trackID}
	for i := 0; i < 9; i++ {
		id, err := env.db.SaveTrack(context.Background(), domain.Track{
			Provider: domain.ProviderYTMusic, ProviderID: fmt.Sprintf("abcdefgh%03d", i), Title: fmt.Sprintf("Song %d", i), Artist: "Artist",
		})
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	res, err := env.mgr.QueueTracks(context.Background(), ids, "Diez canciones")
	if err != nil {
		t.Fatal(err)
	}
	if res.Queued != 9 || res.Skipped != 1 || res.Failed != 0 {
		t.Fatalf("batch result = %+v, want queued=9 skipped=1 failed=0", res)
	}
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		rows, err := env.db.Downloads(context.Background())
		if err == nil && len(rows) == 10 {
			completed := 0
			for _, rec := range rows {
				if rec.Status == domain.DownloadCompleted {
					completed++
				}
			}
			if completed == 10 {
				return
			}
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("ten-track batch did not complete")
}

func TestStableConnectionSuccessRateAtLeast95Percent(t *testing.T) {
	payload := []byte("stable audio")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	ids := make([]string, 0, 20)
	for i := 0; i < 20; i++ {
		id, err := env.db.SaveTrack(context.Background(), domain.Track{
			Provider: domain.ProviderYTMusic, ProviderID: fmt.Sprintf("stable%05d", i), Title: fmt.Sprintf("Stable %d", i), Artist: "Artist",
		})
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	res, err := env.mgr.QueueTracks(context.Background(), ids, "Estables")
	if err != nil {
		t.Fatal(err)
	}
	if res.Queued != 20 {
		t.Fatalf("queued = %d, want 20", res.Queued)
	}
	deadline := time.Now().Add(15 * time.Second)
	for time.Now().Before(deadline) {
		rows, err := env.db.Downloads(context.Background())
		if err == nil && len(rows) == 20 {
			completed := 0
			for _, rec := range rows {
				if rec.Status == domain.DownloadCompleted {
					completed++
				}
			}
			if completed >= 19 {
				return
			}
			if completed+len(rows) < 19 {
				break
			}
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("stable connection success rate below 95%")
}

func TestQueueTracksSkipsExistingAndReportsFailed(t *testing.T) {
	payload := []byte("bulk")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/mp4")
		http.ServeContent(w, r, "song.m4a", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	other := domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "zzzzzzzzzzz", Title: "Other", Artist: "Artist"}
	otherID, err := env.db.SaveTrack(context.Background(), other)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	res, err := env.mgr.QueueTracks(context.Background(), []string{env.trackID, otherID, "ytmusic:missing"}, "Lista")
	if err != nil {
		t.Fatal(err)
	}
	if res.Skipped != 1 || res.Queued != 1 || res.Failed != 1 {
		t.Fatalf("result = %+v", res)
	}
	if res.BatchID == "" {
		t.Fatal("expected batch id")
	}
}

func TestProgressCoalescesWithoutLosingFinalBytes(t *testing.T) {
	payload := []byte("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(payload)))
		w.WriteHeader(http.StatusOK)
		for _, chunk := range [][]byte{payload[:16], payload[16:32], payload[32:48], payload[48:]} {
			_, _ = w.Write(chunk)
			if f, ok := w.(http.Flusher); ok {
				f.Flush()
			}
			time.Sleep(40 * time.Millisecond)
		}
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	frozen := time.Now()
	env.mgr.deps.Now = func() time.Time { return frozen }
	events := make(chan Event, 32)
	env.mgr.deps.Notify = func(event Event) { events <- event }
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if done.ProgressBytes != int64(len(payload)) || done.SizeBytes != int64(len(payload)) {
		t.Fatalf("final progress/size = %d/%d, want %d", done.ProgressBytes, done.SizeBytes, len(payload))
	}
	if got := len(events); got > 3 || got < 2 {
		t.Fatalf("coalesced events = %d, want 2..3 (queued, coalesced progress, completed)", got)
	}
	data, err := os.ReadFile(done.FilePath)
	if err != nil || !bytes.Equal(data, payload) {
		t.Fatalf("downloaded bytes mismatch: %v", err)
	}
}
