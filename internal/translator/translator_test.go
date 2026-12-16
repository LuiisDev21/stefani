package translator

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

// testServer stubs Unison, gtx and the dict-chrome-ex fallback. gtxStatus
// lets a test force a rate limit on gtx.
type testServer struct {
	srv        *httptest.Server
	unisonHits int32
	gtxHits    int32
	dictHits   int32
	lastGTXQ   string
}

func newTestServer(t *testing.T, unisonRows []map[string]any, gtxStatus int) *testServer {
	t.Helper()
	ts := &testServer{}
	mux := http.NewServeMux()
	mux.HandleFunc("/unison", func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&ts.unisonHits, 1)
		var body struct {
			Lines []string `json:"lines"`
			To    string   `json:"to"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if len(unisonRows) > 0 {
			_ = json.NewEncoder(w).Encode(map[string]any{"lines": unisonRows})
			return
		}
		rows := make([]map[string]any, len(body.Lines))
		for i := range rows {
			rows[i] = map[string]any{"translation": "", "needsTranslation": true}
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"lines": rows})
	})
	mux.HandleFunc("/gtx", func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&ts.gtxHits, 1)
		_ = r.ParseForm()
		ts.lastGTXQ = r.PostForm.Get("q")
		if gtxStatus != 0 && gtxStatus != http.StatusOK {
			http.Error(w, "rate limited", gtxStatus)
			return
		}
		lines := strings.Split(ts.lastGTXQ, batchSeparator)
		segments := make([]any, 0, len(lines))
		for _, l := range lines {
			segments = append(segments, []any{"[" + l + "]", l, nil})
		}
		_ = json.NewEncoder(w).Encode([]any{segments, nil, "en"})
	})
	mux.HandleFunc("/dict", func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&ts.dictHits, 1)
		_ = r.ParseForm()
		if got := r.PostForm.Get("client"); got != "dict-chrome-ex" {
			t.Errorf("dict client = %q", got)
		}
		lines := strings.Split(r.PostForm.Get("q"), batchSeparator)
		segments := make([]any, 0, len(lines))
		for _, l := range lines {
			segments = append(segments, []any{"[" + l + "]", l, nil})
		}
		_ = json.NewEncoder(w).Encode([]any{segments, nil, "en"})
	})
	ts.srv = httptest.NewServer(mux)
	t.Cleanup(ts.srv.Close)
	return ts
}

func (ts *testServer) client() *Client {
	return New(ts.srv.Client()).WithEndpoints(ts.srv.URL+"/unison", ts.srv.URL+"/gtx", ts.srv.URL+"/dict")
}

func TestTranslateUsesUnisonThenGoogleForWhatIsMissing(t *testing.T) {
	ts := newTestServer(t, []map[string]any{
		{"translation": "Hola", "needsTranslation": true},
		{"translation": "", "needsTranslation": true},
	}, 0)
	got, err := ts.client().Translate(context.Background(), []string{"Hello", "Bye", "Hello", "  "}, "en", "es")
	if err != nil {
		t.Fatalf("Translate: %v", err)
	}
	want := []string{"Hola", "[Bye]", "Hola", ""}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("line %d = %q, want %q (all: %q)", i, got[i], want[i], got)
		}
	}
	if atomic.LoadInt32(&ts.unisonHits) != 1 || atomic.LoadInt32(&ts.gtxHits) != 1 {
		t.Fatalf("hits: unison=%d gtx=%d", ts.unisonHits, ts.gtxHits)
	}
	if ts.lastGTXQ != "Bye" {
		t.Fatalf("gtx asked for %q, want only the missing unique line", ts.lastGTXQ)
	}
}

func TestTranslateFallsBackToTheChromeClientWhenGTXRateLimits(t *testing.T) {
	ts := newTestServer(t, nil, http.StatusTooManyRequests)
	got, err := ts.client().Translate(context.Background(), []string{"Hello"}, "en", "es")
	if err != nil {
		t.Fatalf("Translate: %v", err)
	}
	if got[0] != "[Hello]" {
		t.Fatalf("got = %q", got[0])
	}
	if atomic.LoadInt32(&ts.gtxHits) != 1 || atomic.LoadInt32(&ts.dictHits) != 1 {
		t.Fatalf("hits: gtx=%d dict=%d", ts.gtxHits, ts.dictHits)
	}
}

func TestTranslateFailsWhenGoogleCannotSplitTheBatch(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `[[["one run-on string","a",null]],null,"en"]`)
	}))
	defer srv.Close()
	c := New(srv.Client()).WithEndpoints("", srv.URL, "")
	got, err := c.Translate(context.Background(), []string{"One", "Two"}, "en", "es")
	if err == nil {
		t.Fatalf("err = nil, got = %q; a batch that cannot be split must not be trusted", got)
	}
}

func TestTranslateSkipsEmptyInput(t *testing.T) {
	ts := newTestServer(t, nil, 0)
	got, err := ts.client().Translate(context.Background(), []string{"", "  "}, "en", "es")
	if err != nil || len(got) != 2 || got[0] != "" || got[1] != "" {
		t.Fatalf("got = %q, err = %v", got, err)
	}
	if atomic.LoadInt32(&ts.unisonHits) != 0 || atomic.LoadInt32(&ts.gtxHits) != 0 {
		t.Fatalf("no line should reach the network: unison=%d gtx=%d", ts.unisonHits, ts.gtxHits)
	}
}
