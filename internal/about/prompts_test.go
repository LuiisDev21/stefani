package about

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestParseGenerationKeepsOnlyWhatTheSourcesSupport(t *testing.T) {
	known := map[string]bool{"wiki-es": true, "wiki-en": true}
	duplicate := strings.Repeat("Esta sección está repetida y es suficientemente larga para pasar el largo mínimo. ", 2)
	raw := fmt.Sprintf(`{
		"summary": "Angels convirtió a Robbie Williams en estrella. Cuarto sencillo de su debut en solitario (1997), fue número 4 en Reino Unido y votada la mejor canción de los últimos 25 años en los Brit Awards.",
		"sections": [
			{"kind": "trivia", "text": "En 2005 los británicos la votaron como la canción que más querían escuchar en su funeral, el mismo año en que se llevó el Brit Award a la mejor canción de los últimos 25 años.", "sources": ["wiki-es", "inventado"]},
			{"kind": "origin", "text": "Williams y Guy Chambers la escribieron en unos 25 minutos, sentados fuera de una cafetería. Una fuente que veían desde la mesa les dio la chispa del estribillo.", "sources": ["wiki-en"]},
			{"kind": "inventada", "text": "Un bloque con un tipo que no existe.", "sources": ["wiki-es"]},
			{"kind": "origin", "text": %q, "sources": ["wiki-es"]}
		],
		"facts": [
			{"label": "Reino Unido", "value": "n.º 4"},
			{"label": "Ivor Novello", "value": "1999"},
			{"label": "Brit Awards", "value": "2005"},
			{"label": "Copias", "value": "1,16 M"},
			{"label": "Sobra", "value": "no se muestra"}
		]
	}`, duplicate)

	gen, err := parseGeneration([]byte(raw), known)
	if err != nil {
		t.Fatalf("parseGeneration: %v", err)
	}
	if len(gen.Sections) != 2 {
		t.Fatalf("sections = %d, want 2 (unknown kind, duplicate and no-source dropped): %+v", len(gen.Sections), gen.Sections)
	}
	if gen.Sections[0].Kind != "origin" || gen.Sections[0].Title != "Cómo nació" {
		t.Fatalf("first section = %+v", gen.Sections[0])
	}
	if gen.Sections[0].Sources[0] != "wiki-en" {
		t.Fatalf("origin sources = %v", gen.Sections[0].Sources)
	}
	if gen.Sections[1].Kind != "trivia" || gen.Sections[1].Title != "Dato curioso" {
		t.Fatalf("second section = %+v", gen.Sections[1])
	}
	for _, id := range gen.Sections[1].Sources {
		if id == "inventado" {
			t.Fatal("an invented source id survived validation")
		}
	}
	if len(gen.Facts) != 4 {
		t.Fatalf("facts = %d, want 4 (the fifth is dropped)", len(gen.Facts))
	}
}

func TestParseGenerationRejectsAnEmptySummary(t *testing.T) {
	for _, raw := range []string{`{"summary":"","sections":[]}`, `{"sections":[]}`, `no es json`} {
		if _, err := parseGeneration([]byte(raw), nil); err == nil {
			t.Fatalf("parseGeneration(%q) returned no error", raw)
		} else if !errors.Is(err, errInvalid) {
			t.Fatalf("parseGeneration(%q) error = %v, want errInvalid", raw, err)
		}
	}
}

func TestParseGenerationDropsASectionWithoutARealSource(t *testing.T) {
	text := strings.Repeat("Una frase que habla de la canción. ", 6)
	raw := fmt.Sprintf(`{"summary":%q,"sections":[{"kind":"meaning","text":%q,"sources":["otro"]}],"facts":[]}`,
		"Un resumen suficientemente largo para pasar la validación del contrato, con más de cuarenta caracteres.",
		text)
	gen, err := parseGeneration([]byte(raw), map[string]bool{"wiki-es": true})
	if err != nil {
		t.Fatalf("parseGeneration: %v", err)
	}
	if len(gen.Sections) != 0 {
		t.Fatalf("sections = %+v, want none", gen.Sections)
	}
	if len(gen.Facts) != 0 {
		t.Fatalf("facts = %+v, want none", gen.Facts)
	}
}

func TestUserPromptCarriesOnlyWhatWasGathered(t *testing.T) {
	track := domain.Track{Title: "Angels", Artist: "Robbie Williams", Album: "Life thru a Lens"}
	material := Material{
		Primary: Article{
			SourceID: "wiki-en",
			Kind:     "song",
			Title:    "Angels (Robbie Williams song)",
			Extract:  "Angels is a song by the English singer Robbie Williams.",
			Body:     []BodySection{{Heading: "Authorship", Text: "They wrote it in 25 minutes."}},
		},
		Sources: []Source{{ID: "wiki-en", Title: "Wikipedia (en)", URL: "https://en.wikipedia.org/wiki/Angels_(Robbie_Williams_song)", License: "CC BY-SA 4.0"}},
	}
	out := userPrompt(track, material)
	var payload map[string]any
	if err := json.Unmarshal([]byte(out), &payload); err != nil {
		t.Fatalf("userPrompt is not JSON: %v", err)
	}
	trackPayload, _ := payload["track"].(map[string]any)
	if trackPayload["title"] != "Angels" || trackPayload["artist"] != "Robbie Williams" {
		t.Fatalf("track = %v", trackPayload)
	}
	articles, _ := payload["articles"].([]any)
	if len(articles) != 1 {
		t.Fatalf("articles = %d, want 1", len(articles))
	}
	first, _ := articles[0].(map[string]any)
	if first["id"] != "wiki-en" || first["lead"] == "" {
		t.Fatalf("article = %v", first)
	}
	if _, ok := first["body"]; !ok {
		t.Fatal("the article body did not reach the prompt")
	}
	if payload["subject"] != "song" {
		t.Fatalf("subject = %v, want the primary kind", payload["subject"])
	}
	// The model only needs ids: sources carry URLs and licences it cannot use.
	if _, ok := payload["sources"]; ok {
		t.Fatal("the prompt should not carry the full source list")
	}
}

func TestSystemPromptFixesTheContract(t *testing.T) {
	prompt := systemPrompt()
	for _, want := range []string{"SOLO", "summary", "sections", "origin", "meaning", "trivia", "legacy", "sources", "español", "subject"} {
		if !strings.Contains(prompt, want) {
			t.Errorf("system prompt is missing %q", want)
		}
	}
}
