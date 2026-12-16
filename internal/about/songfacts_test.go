package about

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const songfactsFixture = `<!doctype html><html><body>
<h4>Songfacts®:</h4>
<ul class="songfacts-results">
<li><div class="inner">The song is about feeling <b>different</b> from everyone else.<br><br>Thom Yorke wrote it in 1987.</div></li>
<li><div class="inner">It was released in September 1992 and later reached #7 in the UK.</div></li>
</ul>
<ul class="more"><li><div class="inner">Not part of the facts list.</div></li></ul>
</body></html>`

func songfactsServer(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/facts/radiohead/creep", "/facts/some-artist/weird-song":
			io.WriteString(w, songfactsFixture)
		case "/search/songs/weird-song":
			io.WriteString(w, `<a href="/facts/some-artist/weird-song">Weird Song</a><a href="/facts/another/weird-song">Other</a>`)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestSongfactsParseFactsAndStripMarkup(t *testing.T) {
	srv := songfactsServer(t)
	sf := NewSongfacts(srv.Client(), "STEFANI/test")
	sf.base = srv.URL
	sf.gate = nil

	article, ok := sf.Facts(context.Background(), "Creep", "Radiohead")
	if !ok {
		t.Fatal("Facts returned false for the fixture page")
	}
	if article.SourceID != "songfacts" || article.Kind != "song" {
		t.Fatalf("article = %+v", article)
	}
	if !strings.Contains(article.Extract, "feeling different from everyone else") {
		t.Fatalf("extract = %q", article.Extract)
	}
	if strings.Contains(article.Extract, "<") || strings.Contains(article.Extract, "Not part of") {
		t.Fatalf("extract kept markup or facts outside the list: %q", article.Extract)
	}
	if !strings.HasSuffix(article.URL, "/facts/radiohead/creep") {
		t.Fatalf("URL = %q", article.URL)
	}
}

func TestSongfactsFallsBackToSearchResult(t *testing.T) {
	srv := songfactsServer(t)
	sf := NewSongfacts(srv.Client(), "STEFANI/test")
	sf.base = srv.URL
	sf.gate = nil

	article, ok := sf.Facts(context.Background(), "Weird Song", "Some Artist")
	if !ok {
		t.Fatal("Facts returned false for a search-only result")
	}
	if !strings.Contains(article.Extract, "Thom Yorke wrote it in 1987") {
		t.Fatalf("extract = %q", article.Extract)
	}
}

func TestSongfactsMissingReturnsFalse(t *testing.T) {
	srv := songfactsServer(t)
	sf := NewSongfacts(srv.Client(), "STEFANI/test")
	sf.base = srv.URL
	sf.gate = nil
	if _, ok := sf.Facts(context.Background(), "Nope", "Nobody"); ok {
		t.Fatal("Facts returned true for a missing page")
	}
}

func TestSongfactsWithoutArtistUsesDirectSlug(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/facts/creep" {
			http.NotFound(w, r)
			return
		}
		io.WriteString(w, songfactsFixture)
	}))
	defer srv.Close()
	sf := NewSongfacts(srv.Client(), "STEFANI/test")
	sf.base = srv.URL
	sf.gate = nil
	if _, ok := sf.Facts(context.Background(), "Creep", ""); !ok {
		t.Fatal("direct slug without artist did not parse")
	}
}
