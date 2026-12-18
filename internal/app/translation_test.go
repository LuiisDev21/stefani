package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/translator"
)

const testBatchSeparator = "\n\n;\n\n"

// newTranslationEnv returns an env wired to a stub translator: Unison answers
// nothing and the Google stub wraps every line it receives. When drop is not
// empty, lines containing that text come back empty (a partial answer).
func newTranslationEnv(t *testing.T, drop string) (testEnv, *int32) {
	t.Helper()
	var hits int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&hits, 1)
		switch r.URL.Path {
		case "/unison":
			io.WriteString(w, `{"lines":[]}`)
		case "/gtx":
			_ = r.ParseForm()
			joined := r.PostForm.Get("q")
			lines := strings.Split(joined, testBatchSeparator)
			pieces := make([]string, 0, len(lines))
			for _, line := range lines {
				if drop != "" && strings.Contains(line, drop) {
					pieces = append(pieces, "")
					continue
				}
				pieces = append(pieces, "<< "+line+" >>")
			}
			// Like Google, the separator travels inside the translated text.
			text := strings.Join(pieces, testBatchSeparator)
			_ = json.NewEncoder(w).Encode([]any{
				[]any{[]any{text, joined, nil}},
				nil, "en",
			})
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	env := newTestEnv(t)
	env.app.translations = translator.New(srv.Client()).WithEndpoints(srv.URL+"/unison", srv.URL+"/gtx", "")
	return env, &hits
}

func seedLyricsForTranslation(t *testing.T, env testEnv, providerID string, texts ...string) string {
	t.Helper()
	ctx := context.Background()
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderLocal, ProviderID: providerID, Title: "Tr", Artist: "A"})
	if err != nil {
		t.Fatalf("save track: %v", err)
	}
	lines := make([]domain.Line, 0, len(texts))
	for i, text := range texts {
		lines = append(lines, domain.Line{Index: i, Text: text, StartMs: int64(i) * 1000, EndMs: int64(i+1) * 1000})
	}
	if err := env.db.SaveLyrics(ctx, domain.Lyrics{
		TrackID: id, Provider: "lrclib", Language: "en", Sync: domain.SyncLine, Lines: lines,
	}); err != nil {
		t.Fatalf("save lyrics: %v", err)
	}
	return id
}

func TestTranslateLyricsCachesACompleteAnswer(t *testing.T) {
	env, hits := newTranslationEnv(t, "")
	id := seedLyricsForTranslation(t, env, "tr-1", "Hello there", "Hello there", "Bye")

	first := env.app.TranslateLyrics(id, "", nil)
	if first.Notice != "" {
		t.Fatalf("notice = %q", first.Notice)
	}
	if len(first.Lines) != 3 {
		t.Fatalf("lines = %v, want one entry per stored line", first.Lines)
	}
	for lineID, text := range first.Lines {
		if !strings.HasPrefix(text, "<< ") {
			t.Fatalf("line %s = %q", lineID, text)
		}
	}
	afterFirst := atomic.LoadInt32(hits)
	if afterFirst == 0 {
		t.Fatal("the translator was never called")
	}

	second := env.app.TranslateLyrics(id, "", nil)
	if len(second.Lines) != len(first.Lines) {
		t.Fatalf("second call = %v", second.Lines)
	}
	if got := atomic.LoadInt32(hits); got != afterFirst {
		t.Fatalf("hits = %d after a warm cache, want %d", got, afterFirst)
	}
}

func TestTranslateLyricsSaysWhenThereIsNoLyrics(t *testing.T) {
	env, hits := newTranslationEnv(t, "")
	ctx := context.Background()
	id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderLocal, ProviderID: "tr-2", Title: "Tr"})
	if err != nil {
		t.Fatalf("save track: %v", err)
	}
	got := env.app.TranslateLyrics(id, "", nil)
	if got.Notice != "No hay letra que traducir." {
		t.Fatalf("notice = %q", got.Notice)
	}
	if atomic.LoadInt32(hits) != 0 {
		t.Fatal("a track without lyrics reached the network")
	}
}

func TestTranslateLyricsRetriesAPartialAnswer(t *testing.T) {
	env, hits := newTranslationEnv(t, "Bye")
	id := seedLyricsForTranslation(t, env, "tr-3", "Hello there", "Bye")

	first := env.app.TranslateLyrics(id, "", nil)
	if len(first.Lines) != 1 {
		t.Fatalf("lines = %v, want only the translated one", first.Lines)
	}
	afterFirst := atomic.LoadInt32(hits)

	second := env.app.TranslateLyrics(id, "", nil)
	if len(second.Lines) != 1 {
		t.Fatalf("second lines = %v", second.Lines)
	}
	if got := atomic.LoadInt32(hits); got != afterFirst+2 {
		t.Fatalf("hits = %d, want %d: a partial answer must not be cached", got, afterFirst+2)
	}
}

func TestTranslateLyricsWithoutTranslatorReportsIt(t *testing.T) {
	env := newTestEnv(t)
	env.app.translations = nil
	got := env.app.TranslateLyrics("any", "", nil)
	if got.Notice != "La traducción automática no está disponible." {
		t.Fatalf("notice = %q", got.Notice)
	}
}

func TestTranslateLyricsSkipsSpanishToSpanish(t *testing.T) {
	env, hits := newTranslationEnv(t, "")
	id := seedLyricsForTranslation(t, env, "spanish-1", "Cuando llegue la noche, quiero estar contigo", "Sé que también puedo volver a tus ojos, aunque estemos lejos")
	if answer := env.app.TranslateLyrics(id, "es", nil); len(answer.Lines) != 0 || atomic.LoadInt32(hits) != 0 {
		t.Fatalf("Spanish to Spanish sent a translation request: %+v", answer)
	}
	if answer := env.app.TranslateLyrics(id, "en", nil); len(answer.Lines) != 2 || atomic.LoadInt32(hits) == 0 {
		t.Fatalf("Spanish to English did not send a translation request: %+v", answer)
	}
}
