package downloads

import (
	"bytes"
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestFetchRefreshesExpiredURL(t *testing.T) {
	payload := []byte("fresh audio bytes")
	var expiredCalls, freshCalls, recoverCalls atomic.Int32
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/expired":
			expiredCalls.Add(1)
			http.Error(w, "expired", http.StatusForbidden)
		case "/fresh":
			freshCalls.Add(1)
			w.Header().Set("Content-Type", "audio/webm")
			http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
		default:
			http.NotFound(w, r)
		}
	}))
	defer ts.Close()
	resolver := &fakeResolver{url: ts.URL + "/expired"}
	resolver.recover = func() string {
		recoverCalls.Add(1)
		return ts.URL + "/fresh"
	}
	env := newDLEvn(t, resolver, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	data, err := os.ReadFile(done.FilePath)
	if err != nil || !bytes.Equal(data, payload) {
		t.Fatalf("downloaded data mismatch: %v %q", err, data)
	}
	if expiredCalls.Load() != 1 || recoverCalls.Load() != 1 || freshCalls.Load() != 1 {
		t.Fatalf("calls expired=%d recover=%d fresh=%d", expiredCalls.Load(), recoverCalls.Load(), freshCalls.Load())
	}
}

func TestFetchUsesBoundedRangeChunks(t *testing.T) {
	payload := bytes.Repeat([]byte("0123456789abcdef"), int((downloadChunkSize*2+123+15)/16))
	payload = payload[:downloadChunkSize*2+123]
	var mu sync.Mutex
	var ranges []string
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		ranges = append(ranges, r.Header.Get("Range"))
		mu.Unlock()
		w.Header().Set("Content-Type", "audio/mp4")
		http.ServeContent(w, r, "song.m4a", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	data, err := os.ReadFile(done.FilePath)
	if err != nil || !bytes.Equal(data, payload) {
		t.Fatalf("chunked download mismatch: %v len=%d want=%d", err, len(data), len(payload))
	}
	mu.Lock()
	got := append([]string(nil), ranges...)
	mu.Unlock()
	if len(got) != 3 {
		t.Fatalf("range requests = %d (%v), want 3", len(got), got)
	}
	for i, r := range got[:2] {
		want := fmt.Sprintf("bytes=%d-%d", int64(i)*downloadChunkSize, int64(i+1)*downloadChunkSize-1)
		if r != want {
			t.Fatalf("range[%d] = %q, want %q", i, r, want)
		}
	}
	if got[2] != fmt.Sprintf("bytes=%d-%d", downloadChunkSize*2, len(payload)-1) {
		t.Fatalf("last range = %q", got[2])
	}
}

func TestFetchRetriesTransientStatusAutomatically(t *testing.T) {
	payload := []byte("retry audio")
	var calls atomic.Int32
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if calls.Add(1) == 1 {
			http.Error(w, "temporary", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "audio/mpeg")
		http.ServeContent(w, r, "song.mp3", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	done := waitForStatus(t, env.db, env.trackID, domain.DownloadCompleted)
	if calls.Load() < 2 {
		t.Fatalf("server calls = %d, want at least 2", calls.Load())
	}
	if done.SizeBytes != int64(len(payload)) {
		t.Fatalf("size = %d, want %d", done.SizeBytes, len(payload))
	}
}

func TestFetchPermanentStatusDoesNotRetry(t *testing.T) {
	var calls atomic.Int32
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		http.NotFound(w, r)
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	failed := waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	if calls.Load() != 1 {
		t.Fatalf("server calls = %d, want 1", calls.Load())
	}
	if !strings.Contains(failed.Error, "respuesta HTTP 404") {
		t.Fatalf("error = %q, want HTTP 404", failed.Error)
	}
}

func TestFetchRejectsRedirectToForeignHost(t *testing.T) {
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "https://evil.example/audio", http.StatusFound)
	}))
	defer ts.Close()
	client := ts.Client()
	client.CheckRedirect = httpClient().CheckRedirect
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, client, true)
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	failed := waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	if !strings.Contains(failed.Error, "host no permitido") {
		t.Fatalf("error = %q, want foreign host rejection", failed.Error)
	}
}

func TestFetchRejectsWhenContentLengthExceedsFreeSpace(t *testing.T) {
	payload := []byte(strings.Repeat("x", 256))
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "audio/webm")
		http.ServeContent(w, r, "song.webm", time.Now(), bytes.NewReader(payload))
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song"}, ts.Client(), true)
	env.mgr.deps.FreeSpace = func(string) (int64, int64, error) { return 10, 1000, nil }
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	failed := waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	if !strings.Contains(failed.Error, "espacio suficiente") {
		t.Fatalf("error = %q, want no-space message", failed.Error)
	}
	part, err := PartPath(env.root, env.trackID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(part); !os.IsNotExist(err) {
		t.Fatalf("partial file was created despite no space: %v", err)
	}
}

func TestSignedURLNotPersistedInErrorOrLogs(t *testing.T) {
	var logBuf bytes.Buffer
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	}))
	defer ts.Close()
	env := newDLEvn(t, &fakeResolver{url: ts.URL + "/song?sig=TOPSECRET&expire=1"}, ts.Client(), true)
	env.mgr.deps.Log = slog.New(slog.NewTextHandler(&logBuf, &slog.HandlerOptions{Level: slog.LevelDebug}))
	if _, err := env.mgr.QueueTrack(context.Background(), env.trackID); err != nil {
		t.Fatal(err)
	}
	failed := waitForStatus(t, env.db, env.trackID, domain.DownloadFailed)
	if strings.Contains(failed.Error, "TOPSECRET") || strings.Contains(logBuf.String(), "TOPSECRET") {
		t.Fatalf("signed URL leaked: error=%q logs=%q", failed.Error, logBuf.String())
	}
}
