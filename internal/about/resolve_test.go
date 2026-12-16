package about

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestFoldAndTitleHelpers(t *testing.T) {
	if got := fold("¡Canción de Robbie Williams!"); got != "cancion de robbie williams" {
		t.Fatalf("fold = %q", got)
	}
	if got := baseTitle("Angels (canción de Robbie Williams)"); got != "Angels" {
		t.Fatalf("baseTitle = %q", got)
	}
	if got := baseTitle("Queen (banda)"); got != "Queen" {
		t.Fatalf("baseTitle = %q", got)
	}
	cases := map[string]string{
		"Angels":                              "Angels",
		"Bohemian Rhapsody (Remastered 2011)": "Bohemian Rhapsody",
		"Song - Radio Edit":                   "Song",
		"Song (Live at Wembley) [Remastered]": "Song",
		"Track feat. Someone":                 "Track",
	}
	for in, want := range cases {
		if got := cleanTitle(in); got != want {
			t.Errorf("cleanTitle(%q) = %q, want %q", in, got, want)
		}
	}
	if got := primaryArtist("Robbie Williams feat. Kylie"); got != "Robbie Williams" {
		t.Errorf("primaryArtist = %q", got)
	}
}

func TestScoreSongNeedsTheTitleAndTheArtist(t *testing.T) {
	lead := "«Angels» es una power ballad escrita por Robbie Williams y Guy Chambers."
	good := Summary{
		Type:        "standard",
		Title:       "Angels (canción de Robbie Williams)",
		Description: "canción de Robbie Williams",
		Extract:     lead,
	}
	if got := scoreSong(good, "Angels", "Robbie Williams"); got < 5 {
		t.Fatalf("matching lead scored %.1f, want at least 5", got)
	}
	// Same title, another artist: the article must not be accepted.
	if got := scoreSong(good, "Angels", "Otra Banda"); got != 4 {
		t.Fatalf("same title / other artist scored %.1f, want 4 (below the threshold)", got)
	}
	disambiguation := good
	disambiguation.Type = "disambiguation"
	if got := scoreSong(disambiguation, "Angels", "Robbie Williams"); got != -1 {
		t.Fatalf("disambiguation scored %.1f, want -1", got)
	}
	empty := good
	empty.Extract = "  "
	if got := scoreSong(empty, "Angels", "Robbie Williams"); got != -1 {
		t.Fatalf("empty lead scored %.1f, want -1", got)
	}
	unrelated := good
	unrelated.Title = "Something else"
	unrelated.Description = ""
	unrelated.Extract = "A different song."
	if got := scoreSong(unrelated, "Angels", "Robbie Williams"); got != -1 {
		t.Fatalf("unrelated article scored %.1f, want -1", got)
	}
}

func TestScoreAlbumRequiresTheWordAlbumAndTheArtist(t *testing.T) {
	album := Summary{
		Type:        "standard",
		Title:       "Life thru a Lens",
		Description: "album de Robbie Williams",
		Extract:     "Life thru a Lens es el álbum de debut en solitario de Robbie Williams.",
	}
	if got := scoreAlbum(album, "Life thru a Lens", "Robbie Williams"); got <= 0 {
		t.Fatalf("score = %.1f, want positive", got)
	}
	if got := scoreAlbum(album, "Life thru a Lens", "Otro Artista"); got > 0 {
		t.Fatalf("album for another artist scored %.1f", got)
	}
	notAlbum := album
	notAlbum.Description = "una canción de Robbie Williams"
	notAlbum.Extract = "Una canción."
	if got := scoreAlbum(notAlbum, "Life thru a Lens", "Robbie Williams"); got > 0 {
		t.Fatalf("a non-album article scored %.1f", got)
	}
}

func TestScoreArtistNeedsTheExactName(t *testing.T) {
	singer := Summary{
		Type:        "standard",
		Title:       "Robbie Williams",
		Description: "cantante y compositor británico",
		Extract:     "Robert Peter Williams es un cantante británico.",
	}
	if got := scoreArtist(singer, "Robbie Williams"); got <= 0 {
		t.Fatalf("artist page scored %.1f, want positive", got)
	}
	other := singer
	other.Description = "película de 2007"
	other.Extract = "Una película dirigida por alguien."
	if got := scoreArtist(other, "Robbie Williams"); got != 0 {
		// baseTitle ignores the qualifier, but the description does not name a
		// singer, so the weak score (0) is what keeps it out.
		t.Fatalf("score = %.1f, want 0", got)
	}
	if got := scoreArtist(singer, "Somebody Else"); got != -1 {
		t.Fatalf("score = %.1f, want -1", got)
	}
}

func TestPickBodyKeepsTheStorySectionsAndTheBudget(t *testing.T) {
	long := strings.Repeat("Texto de la historia. ", 80) // ~1680 runes
	sections := []BodySection{
		{Heading: "Historia", Text: long},
		{Heading: "Posicionamiento en listas", Text: "1. Reino Unido: 4"},
		{Heading: "Referencias", Text: "Una lista larga."},
		{Heading: "Composición", Text: strings.Repeat("Otra cosa. ", 100)},
		{Heading: "Recepción", Text: "Buenas críticas."}, // short: dropped
	}
	picked := pickBody(sections)
	if len(picked) != 2 {
		t.Fatalf("picked = %d sections, want 2: %+v", len(picked), picked)
	}
	if picked[0].Heading != "Historia" || picked[1].Heading != "Composición" {
		t.Fatalf("headings = %q, %q", picked[0].Heading, picked[1].Heading)
	}
	total := 0
	for _, section := range picked {
		n := utf8.RuneCountInString(section.Text)
		if n > bodyPerSection {
			t.Fatalf("section %q has %d runes, over the per-section cap", section.Heading, n)
		}
		total += n
	}
	if total > bodyBudget {
		t.Fatalf("total = %d runes, over the budget %d", total, bodyBudget)
	}
}

func TestPickBodyIgnoresATableOnlyArticle(t *testing.T) {
	picked := pickBody([]BodySection{
		{Heading: "Posicionamiento en listas", Text: "1. Reino Unido: 4"},
		{Heading: "Certificaciones", Text: "Reino Unido: Platino"},
	})
	if len(picked) != 0 {
		t.Fatalf("picked %d sections from a chart dump", len(picked))
	}
}

func TestTimeYear(t *testing.T) {
	cases := map[string]string{
		"+1997-12-01T00:00:00Z": "1997",
		"+1997-00-00T00:00:00Z": "1997",
		"-0500-01-01T00:00:00Z": "",
		"garbage":               "",
		"":                      "",
	}
	for in, want := range cases {
		if got := timeYear(in); got != want {
			t.Errorf("timeYear(%q) = %q, want %q", in, got, want)
		}
	}
}

// The Wikidata client is exercised with its own server: the claims and the
// labels are two requests, and the second one is what turns Q-ids into words.
func TestWikidataTurnsClaimsIntoLocalisedFacts(t *testing.T) {
	srv := newJSONServer(t, func(r map[string]string) string {
		if r["props"] == "claims" {
			return fixtureClaimsJSON
		}
		return fixtureLabelsJSON
	})
	wd := NewWikidata(srv.Client(), "STEFANI/test")
	wd.base = srv.URL
	wd.gate = nil

	facts, err := wd.Facts(context.Background(), "Q769491")
	if err != nil {
		t.Fatalf("Facts: %v", err)
	}
	want := []Fact{
		{"Publicada", "1997"},
		{"Género", "pop rock"},
		{"Sello", "Chrysalis"},
		{"Compositor", "Guy Chambers"},
	}
	if len(facts) != len(want) {
		t.Fatalf("facts = %+v, want %+v", facts, want)
	}
	for i := range want {
		if facts[i] != want[i] {
			t.Fatalf("fact %d = %+v, want %+v", i, facts[i], want[i])
		}
	}
}

func TestWikidataWithoutTheItemIsEmpty(t *testing.T) {
	srv := newJSONServer(t, func(map[string]string) string { return `{"entities":{}}` })
	wd := NewWikidata(srv.Client(), "test")
	wd.base = srv.URL
	wd.gate = nil
	facts, err := wd.Facts(context.Background(), "Q1")
	if err != nil || len(facts) != 0 {
		t.Fatalf("Facts = %v, %v; want empty, nil", facts, err)
	}
}

func TestWikidataHTTPErrorIsAnError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "boom", http.StatusInternalServerError)
	}))
	defer srv.Close()
	wd := NewWikidata(srv.Client(), "test")
	wd.base = srv.URL
	wd.gate = nil
	if _, err := wd.Facts(context.Background(), "Q1"); err == nil || errors.Is(err, ErrNotFound) {
		t.Fatalf("err = %v, want a transport error", err)
	}
}
