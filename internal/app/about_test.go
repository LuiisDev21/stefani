package app

import (
	"encoding/json"
	"testing"

	"github.com/LuiisDev21/stefani/internal/about"
)

func TestAboutTrackOnAMissingTrackReportsItWithoutAnyLookup(t *testing.T) {
	env := newTestEnv(t)
	dto := env.app.AboutTrack("no-existe", false)
	if dto.Notice == "" {
		t.Fatal("expected a notice for a track that is not in the library")
	}
	if dto.Available || dto.Generated {
		t.Fatalf("available = %v, generated = %v; nothing should be claimed", dto.Available, dto.Generated)
	}
	if dto.TrackID != "no-existe" {
		t.Fatalf("TrackID = %q", dto.TrackID)
	}
}

func TestAboutSourceOnAMissingTrackReportsItToo(t *testing.T) {
	env := newTestEnv(t)
	dto := env.app.AboutSource("no-existe", false)
	if dto.Notice == "" || dto.Available || dto.Generated {
		t.Fatalf("dto = %+v, want the same not-found notice as AboutTrack", dto)
	}
}

func TestAboutDTOMapsAResolvedResultIntoFlatFields(t *testing.T) {
	res := about.Result{
		Subject: "song",
		Primary: about.Article{
			Kind:    "song",
			Extract: "«Angels» es una power ballad.",
			URL:     "https://es.wikipedia.org/wiki/Angels_(canci%C3%B3n_de_Robbie_Williams)",
		},
		Artist: &about.Article{Title: "Robbie Williams", Extract: "Cantante británico.", URL: "https://es.wikipedia.org/wiki/Robbie_Williams"},
		Sources: []about.Source{
			{ID: "wiki-es", Title: "Wikipedia (es)", URL: "https://es.wikipedia.org/wiki/Angels", License: "CC BY-SA 4.0"},
		},
		Summary:   "Un resumen.",
		Sections:  []about.Section{{Kind: "origin", Title: "Cómo nació", Text: "Texto.", Sources: []string{"wiki-es"}}},
		Facts:     []about.Fact{{Label: "Publicada", Value: "1997"}},
		Generated: true,
	}

	dto := aboutDTO("t1", res)
	if !dto.Available || !dto.Generated {
		t.Fatalf("available = %v, generated = %v", dto.Available, dto.Generated)
	}
	if dto.Summary != "Un resumen." || dto.Excerpt != "«Angels» es una power ballad." {
		t.Fatalf("dto = %+v", dto)
	}
	if len(dto.Sections) != 1 || dto.Sections[0].Title != "Cómo nació" || dto.Sections[0].Sources[0] != "wiki-es" {
		t.Fatalf("sections = %+v", dto.Sections)
	}
	if len(dto.Facts) != 1 || dto.Facts[0].Value != "1997" {
		t.Fatalf("facts = %+v", dto.Facts)
	}
	if len(dto.Sources) != 1 || dto.Sources[0].License != "CC BY-SA 4.0" {
		t.Fatalf("sources = %+v", dto.Sources)
	}
	if dto.Artist == nil || dto.Artist.Name != "Robbie Williams" {
		t.Fatalf("artist = %+v", dto.Artist)
	}
	if dto.Subject != "song" {
		t.Fatalf("subject = %q, want the primary kind", dto.Subject)
	}
}

// The UI reads .length on every list, so an empty answer must serialize as []
// and never as null.
func TestAboutDTOSerializesEmptyListsAsArrays(t *testing.T) {
	encoded, err := json.Marshal(aboutDTO("t1", about.Result{Notice: "nada"}))
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal(encoded, &payload); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	for _, field := range []string{"sections", "facts", "sources"} {
		value, ok := payload[field]
		if !ok {
			t.Fatalf("%s is missing from the JSON", field)
		}
		if _, isArray := value.([]any); !isArray {
			t.Fatalf("%s = %v, want an array", field, value)
		}
	}
}
