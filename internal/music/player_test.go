package music

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

// newPlayerFixture builds a Player pointed at fake YouTube hosts and returns
// the request counters: page (visitor data scrapes) and player calls.
func newPlayerFixture(t *testing.T, playerJSON string) (*Player, *int32, *int32) {
	t.Helper()
	var pageCalls, playerCalls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/":
			atomic.AddInt32(&pageCalls, 1)
			io.WriteString(w, `<!doctype html><script>var x={"VISITOR_DATA":"Cgt0ZXN0dmlzaXRvchgB"};</script>`)
		case "/player":
			atomic.AddInt32(&playerCalls, 1)
			if r.Header.Get("X-YouTube-Client-Name") != "101" || r.Header.Get("X-YouTube-Client-Version") != "1.02" {
				t.Errorf("visionOS client headers missing: %q %q", r.Header.Get("X-YouTube-Client-Name"), r.Header.Get("X-YouTube-Client-Version"))
			}
			if r.Header.Get("X-Goog-Visitor-Id") != "Cgt0ZXN0dmlzaXRvchgB" {
				t.Errorf("visitor header = %q", r.Header.Get("X-Goog-Visitor-Id"))
			}
			if got := r.Header.Get("User-Agent"); !strings.Contains(got, "Version/26.0 Safari") {
				t.Errorf("UA = %q", got)
			}
			var body struct {
				Context struct {
					Client map[string]any `json:"client"`
				} `json:"context"`
				VideoID string `json:"videoId"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Errorf("body: %v", err)
			}
			if body.Context.Client["clientName"] != "VISIONOS" || body.VideoID != "dQw4w9WgXcQ" {
				t.Errorf("player body = %+v", body)
			}
			io.WriteString(w, playerJSON)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	p := NewPlayer(srv.Client())
	p.webURL = srv.URL + "/"
	p.playerURL = srv.URL + "/player"
	return p, &pageCalls, &playerCalls
}

func TestPlayerPicksOpusFromTheVisionOSClient(t *testing.T) {
	p, _, _ := newPlayerFixture(t, `{"playabilityStatus":{"status":"OK"},"streamingData":{"adaptiveFormats":[
		{"itag":140,"url":"https://rr1---sn-x.googlevideo.com/videoplayback?expire=1893456000&itag=140"},
		{"itag":251,"url":"https://rr1---sn-x.googlevideo.com/videoplayback?expire=1893456000&itag=251"},
		{"itag":139,"url":"https://rr1---sn-x.googlevideo.com/videoplayback?expire=1893456000&itag=139"}]}}`)

	out, err := p.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if !strings.Contains(out.URL, "itag=251") || out.VideoID != "dQw4w9WgXcQ" {
		t.Fatalf("out = %+v", out)
	}
	if out.ExpiresAt.IsZero() {
		t.Fatal("ExpiresAt not read from expire")
	}
}

func TestPlayerFallsBackToAacWhenOpusIsMissing(t *testing.T) {
	p, _, _ := newPlayerFixture(t, `{"playabilityStatus":{"status":"OK"},"streamingData":{"adaptiveFormats":[
		{"itag":251,"signatureCipher":"s=abc"},
		{"itag":140,"url":"https://rr1---sn-x.googlevideo.com/videoplayback?expire=1893456000&itag=140"}]}}`)
	out, err := p.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if !strings.Contains(out.URL, "itag=140") {
		t.Fatalf("URL = %q, want itag 140 (251 had no url)", out.URL)
	}
}

func TestPlayerRejectsANonGooglevideoURL(t *testing.T) {
	p, _, _ := newPlayerFixture(t, `{"playabilityStatus":{"status":"OK"},"streamingData":{"adaptiveFormats":[
		{"itag":251,"url":"https://evil.example/a?expire=1893456000"}]}}`)
	if _, err := p.Resolve(context.Background(), "dQw4w9WgXcQ"); err == nil {
		t.Fatal("a non-googlevideo URL was accepted")
	}
}

func TestPlayerReportsAnUnplayableVideo(t *testing.T) {
	p, _, _ := newPlayerFixture(t, `{"playabilityStatus":{"status":"LOGIN_REQUIRED","reason":"Sign in to confirm your age"}}`)
	_, err := p.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err == nil || !errors.Is(err, ErrNotPlayable) {
		t.Fatalf("err = %v, want ErrNotPlayable", err)
	}
}

func TestPlayerCachesVisitorData(t *testing.T) {
	p, pageCalls, playerCalls := newPlayerFixture(t, `{"playabilityStatus":{"status":"OK"},"streamingData":{"adaptiveFormats":[
		{"itag":251,"url":"https://rr1---sn-x.googlevideo.com/videoplayback?expire=1893456000&itag=251"}]}}`)
	for i := 0; i < 2; i++ {
		if _, err := p.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
			t.Fatalf("Resolve %d: %v", i, err)
		}
	}
	if got := atomic.LoadInt32(pageCalls); got != 1 {
		t.Fatalf("page scrapes = %d, want 1 (visitor data cached)", got)
	}
	if got := atomic.LoadInt32(playerCalls); got != 2 {
		t.Fatalf("player calls = %d, want 2", got)
	}
}

func TestPlayerRefusesAnInvalidVideoID(t *testing.T) {
	p, pageCalls, _ := newPlayerFixture(t, `{}`)
	if _, err := p.Resolve(context.Background(), "bad id!"); err == nil {
		t.Fatal("invalid id accepted")
	}
	if atomic.LoadInt32(pageCalls) != 0 {
		t.Fatal("an invalid id must not reach the network")
	}
}
