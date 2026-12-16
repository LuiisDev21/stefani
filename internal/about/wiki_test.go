package about

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func wikiServer(t *testing.T, handler http.HandlerFunc) *Wikipedia {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	wiki := NewWikipedia(srv.Client(), "STEFANI/test")
	wiki.base = func(lang string) string { return srv.URL + "/" + lang }
	wiki.gate = nil
	return wiki
}

func TestSearchDropsTheHighlightMarkup(t *testing.T) {
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `{"query":{"search":[{"title":"Angels (canción de Robbie Williams)","snippet":"«<span class=\"searchmatch\">Angels</span>» es una &quot;power ballad&quot;"}]}}`)
	})
	hits, err := wiki.Search(context.Background(), "es", "Angels Robbie Williams", 5)
	if err != nil {
		t.Fatalf("Search: %v", err)
	}
	if len(hits) != 1 {
		t.Fatalf("hits = %d, want 1", len(hits))
	}
	if hits[0].Title != "Angels (canción de Robbie Williams)" {
		t.Fatalf("title = %q", hits[0].Title)
	}
	if hits[0].Snippet != `«Angels» es una "power ballad"` {
		t.Fatalf("snippet = %q", hits[0].Snippet)
	}
}

func TestSearchSendsTheAgentAndTheLanguageHost(t *testing.T) {
	var gotAgent, gotPath, gotQuery string
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		gotAgent = r.Header.Get("User-Agent")
		gotPath = r.URL.Path
		gotQuery = r.URL.Query().Get("srsearch")
		io.WriteString(w, `{"query":{"search":[]}}`)
	})
	if _, err := wiki.Search(context.Background(), "en", "Queen Bohemian", 3); err != nil {
		t.Fatalf("Search: %v", err)
	}
	if gotAgent != "STEFANI/test" {
		t.Fatalf("User-Agent = %q, want the agent the constructor was given", gotAgent)
	}
	if gotPath != "/en/w/api.php" {
		t.Fatalf("path = %q, want the English host", gotPath)
	}
	if gotQuery != "Queen Bohemian" {
		t.Fatalf("srsearch = %q", gotQuery)
	}
}

func TestSummaryReadsTheLeadTheItemAndTheURL(t *testing.T) {
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.URL.Path, "/api/rest_v1/page/summary/") {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		io.WriteString(w, `{"type":"standard","title":"Angels (canción de Robbie Williams)","description":"canción de Robbie Williams","extract":"«Angels» es una power ballad.","wikibase_item":"Q769491","content_urls":{"desktop":{"page":"https://es.wikipedia.org/wiki/Angels_(canci%C3%B3n_de_Robbie_Williams)"}}}`)
	})
	sum, err := wiki.Summary(context.Background(), "es", "Angels (canción de Robbie Williams)")
	if err != nil {
		t.Fatalf("Summary: %v", err)
	}
	if sum.Title != "Angels (canción de Robbie Williams)" || sum.Description != "canción de Robbie Williams" {
		t.Fatalf("summary = %+v", sum)
	}
	if sum.QID != "Q769491" || sum.Lang != "es" || sum.Type != "standard" {
		t.Fatalf("summary = %+v", sum)
	}
	if sum.URL == "" || !strings.Contains(sum.URL, "es.wikipedia.org") {
		t.Fatalf("URL = %q", sum.URL)
	}
}

func TestSummaryOfAMissingPageIsNotFound(t *testing.T) {
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		http.NotFound(w, r)
	})
	_, err := wiki.Summary(context.Background(), "es", "No existe")
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

func TestSectionsAreSplitByHeading(t *testing.T) {
	extract := "Intro.\n\n== Historia ==\nPrimera parte.\nCon dos lineas.\n\n=== Composición ===\nSegunda parte.\n\n== Referencias ==\nUna lista.\n"
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"query": map[string]any{"pages": []map[string]any{{"title": "X", "extract": extract}}},
		})
	})
	sections, err := wiki.Sections(context.Background(), "es", "X")
	if err != nil {
		t.Fatalf("Sections: %v", err)
	}
	if len(sections) != 3 {
		t.Fatalf("sections = %d, want 3: %+v", len(sections), sections)
	}
	if sections[0].Heading != "Historia" || sections[0].Text != "Primera parte. Con dos lineas." {
		t.Fatalf("first section = %+v", sections[0])
	}
	if sections[1].Heading != "Composición" || sections[2].Heading != "Referencias" {
		t.Fatalf("headings = %q, %q", sections[1].Heading, sections[2].Heading)
	}
}

func TestSectionsOfAMissingPageIsNotFound(t *testing.T) {
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `{"query":{"pages":[{"title":"X","missing":true}]}}`)
	})
	if _, err := wiki.Sections(context.Background(), "es", "X"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

// A 500 must surface as an error so the service can tell "the page is not
// there" from "the network is down".
func TestWikiServerErrorIsAnError(t *testing.T) {
	wiki := wikiServer(t, func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "boom", http.StatusInternalServerError)
	})
	if _, err := wiki.Search(context.Background(), "es", "x", 1); err == nil {
		t.Fatal("Search returned no error on a 500")
	} else if errors.Is(err, ErrNotFound) {
		t.Fatalf("a 500 reported ErrNotFound: %v", err)
	}
}
