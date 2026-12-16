package lyrics

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestParseLyricsfileKeepsWordTimings(t *testing.T) {
	raw := "version: '1.0'\nmetadata:\n  title: Perfect Illusion\n  duration_ms: 182000\nlines:\n" +
		"- text: It wasn't love, it wasn't love\n  start_ms: 30080\n  end_ms: 33000\n  words:\n" +
		"  - text: 'It '\n    start_ms: 30080\n  - text: 'wasn''t'\n    start_ms: 30400\n  - text: love\n    start_ms: 31000\n"
	lines, ok := parseLyricsfile(raw)
	if !ok || len(lines) != 1 {
		t.Fatalf("lines = %+v ok=%v", lines, ok)
	}
	line := lines[0]
	if line.Text != "It wasn't love, it wasn't love" || line.StartMs != 30080 || line.EndMs != 33000 {
		t.Fatalf("line = %+v", line)
	}
	if len(line.Words) != 3 {
		t.Fatalf("words = %+v", line.Words)
	}
	if line.Words[0].Text != "It" || line.Words[0].StartMs != 30080 || line.Words[0].EndMs != 30400 {
		t.Fatalf("first word = %+v", line.Words[0])
	}
	if line.Words[1].Text != "wasn't" || line.Words[1].EndMs != 31000 {
		t.Fatalf("second word = %+v", line.Words[1])
	}
	if line.Words[2].EndMs != 33000 {
		t.Fatalf("last word = %+v", line.Words[2])
	}
}

func TestParseTTMLWords(t *testing.T) {
	raw := `<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="en"><body>
<p begin="38.466" end="40.259"><span begin="38.466" end="38.675">I'm</span> <span begin="38.675" end="38.972">going</span> <span begin="38.972" end="39.164">through</span></p>
</body></tt>`
	lines := parseTTML(raw)
	if len(lines) != 1 {
		t.Fatalf("lines = %+v", lines)
	}
	line := lines[0]
	if line.StartMs != 38466 || line.EndMs != 40259 {
		t.Fatalf("line times = %+v", line)
	}
	if line.Text != "I'm going through" || len(line.Words) != 3 {
		t.Fatalf("line = %+v", line)
	}
	if line.Words[1].Text != "going" || line.Words[1].StartMs != 38675 || line.Words[1].EndMs != 38972 {
		t.Fatalf("word = %+v", line.Words[1])
	}
}

func TestParseQRCWords(t *testing.T) {
	raw := "<QrcInfos><LyricInfo><Lyric_1 LyricContent=\"[ti:Blinding Lights]\n[9380,2695]I've (9380,300)been (9680,250)tryna (9930,220)call (10150,400)\n\"/></LyricInfo></QrcInfos>"
	lines := parseQRC(raw, 200000)
	if len(lines) != 1 {
		t.Fatalf("lines = %+v", lines)
	}
	line := lines[0]
	if line.Text != "I've been tryna call" || line.StartMs != 9380 || line.EndMs != 12075 {
		t.Fatalf("line = %+v", line)
	}
	if len(line.Words) != 4 {
		t.Fatalf("words = %+v", line.Words)
	}
	if line.Words[0].Text != "I've" || line.Words[0].StartMs != 9380 || line.Words[0].EndMs != 9680 {
		t.Fatalf("first word = %+v", line.Words[0])
	}
	if line.Words[3].Text != "call" || line.Words[3].StartMs != 10150 || line.Words[3].EndMs != 10550 {
		t.Fatalf("last word = %+v", line.Words[3])
	}
}

func TestParseYRCWords(t *testing.T) {
	raw := "[23550,120](23550,120,0)Yeah\n[27360,1290](27360,240,0)I've (27600,90,0)been (27690,360,0)tryna (28050,600,0)call\n"
	lines := parseYRC(raw)
	if len(lines) != 2 {
		t.Fatalf("lines = %+v", lines)
	}
	if lines[0].Text != "Yeah" || lines[1].Text != "I've been tryna call" {
		t.Fatalf("texts = %q / %q", lines[0].Text, lines[1].Text)
	}
	if len(lines[1].Words) != 4 || lines[1].Words[0].StartMs != 27360 || lines[1].Words[3].StartMs != 28050 {
		t.Fatalf("words = %+v", lines[1].Words)
	}
}

func TestBuildLRCLIBPrefersLyricsfile(t *testing.T) {
	service := NewService(nil, nil, nil)
	file := "lines:\n- text: hola mundo\n  start_ms: 1000\n  end_ms: 2000\n  words:\n  - text: hola\n    start_ms: 1000\n  - text: mundo\n    start_ms: 1500\n"
	remote := &RemoteLyrics{ID: 7, Lyricsfile: &file}
	doc, err := service.buildLRCLIB(domain.Track{ID: "t1"}, remote)
	if err != nil {
		t.Fatal(err)
	}
	if doc.Sync != domain.SyncWord || !doc.HasWordTimings() {
		t.Fatalf("doc sync=%v hasWords=%v", doc.Sync, doc.HasWordTimings())
	}
	if doc.Source != "lrclib:lyricsfile#7" || len(doc.Lines[0].Words) != 2 {
		t.Fatalf("doc = %+v", doc)
	}
}

func TestResolveSourcesUsesStreamOrder(t *testing.T) {
	ttml := `<tt xmlns="http://www.w3.org/ns/ttml"><body><p begin="1.000" end="2.000"><span begin="1.000" end="1.400">Hel</span><span begin="1.400" end="2.000">lo</span></p></body></tt>`
	results, _ := json.Marshal(map[string]any{"ttml": ttml})
	event, _ := json.Marshal(map[string]any{"provider": "golyrics", "results": map[string]any{"lyrics": string(results)}})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprintf(w, "event: provider\ndata: %s\n\n", event)
	}))
	defer srv.Close()

	client := &SourceClient{http: srv.Client(), streamURL: srv.URL, unisonURL: srv.URL + "/unison", neteaseURL: srv.URL}
	service := NewService(nil, nil, nil).WithSources(client)
	track := domain.Track{ID: "t1", Title: "Hello", Artist: "Adele", ProviderID: "abc", DurationMs: 1000}
	docs := service.resolveSources(context.Background(), track, []string{"unison-syllable", "blyrics-syllable"})
	if len(docs) != 1 || docs[0].sourceID != "blyrics-syllable" || docs[0].provider != "blyrics" {
		t.Fatalf("docs = %+v", docs)
	}
	if len(docs[0].lines) != 1 || docs[0].lines[0].Text != "Hello" || len(docs[0].lines[0].Words) != 2 {
		t.Fatalf("lines = %+v", docs[0].lines)
	}
}

func TestProviderAllowed(t *testing.T) {
	order := []string{"blyrics-syllable", "unison-word", "lrclib-line"}
	if !providerAllowed("blyrics", order) || !providerAllowed("lrclib", order) || providerAllowed("netease", order) {
		t.Fatal("providerAllowed mismatch")
	}
}
