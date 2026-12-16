package about

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// errInvalid marks a model answer that broke the contract. The caller treats it
// like any other generation failure: the panel falls back to the source text
// instead of showing something invented.
var errInvalid = errors.New("respuesta del modelo inválida")

// sectionTitles fixes the visible label of each kind. The model only chooses the
// kind; keeping the labels here is what makes the panel read the same for every
// song, and it means a bad title can never reach the screen.
var sectionTitles = map[string]string{
	"origin":  "Cómo nació",
	"meaning": "De qué habla",
	"trivia":  "Dato curioso",
	"legacy":  "Su huella",
}

var sectionOrder = []string{"origin", "meaning", "trivia", "legacy"}

const systemPromptText = `Escribes la sección "Acerca de esta canción" de un reproductor de música en español.

Recibes un JSON con los datos del track, artículos de Wikipedia (su introducción y algunos apartados), datos de Songfacts sobre el significado y curiosidades, y hechos de Wikidata. No tienes conocimiento propio: todo lo que escribas tiene que estar en esas fuentes.

Cuando haya una fuente songfacts, úsala para el significado y los datos curiosos, y cita su id songfacts en los bloques que la usen. No atribuyas a Wikipedia lo que venga de Songfacts ni al revés.

Reglas obligatorias:
1. Responde SOLO con un objeto JSON con esta forma:
   {"summary": "...", "sections": [{"kind": "origin", "text": "...", "sources": ["id"]}], "facts": [{"label": "...", "value": "..."}]}
2. "summary" es el gancho: de 2 a 4 frases en español, entre 80 y 500 caracteres.
3. "sections" tiene entre 1 y 4 bloques. Cada "kind" es uno de estos:
   - "origin": cómo nació o se escribió la canción.
   - "meaning": de qué habla, qué ha dicho el artista o la crítica sobre ella.
   - "trivia": un dato curioso concreto.
   - "legacy": premios, versiones de otros artistas, huella cultural.
   Incluye solo los tipos que las fuentes sostengan; no rellenes un bloque con generalidades.
4. Cada "text" tiene entre 150 y 450 caracteres, en español, parafraseando las fuentes. No copies frases largas literalmente.
5. "sources" de cada bloque: al menos un id de las fuentes recibidas. Nunca inventes ids.
6. "facts": hasta 4 pares "label" y "value" con datos concretos que aparezcan en las fuentes (fechas, cifras, posiciones en listas, premios). No los inventes.
7. No agregues fechas, nombres, premios, anécdotas ni citas que no estén en las fuentes. Si las fuentes no lo dicen, no lo escribas.
8. Si las fuentes están en inglés, escribe todo en español.
9. El campo "subject" de la entrada dice de qué trata el artículo principal: "song" (la canción), "album" (el álbum) o "artist" (el artista). Si no es "song", el "summary" debe empezar aclarando que no hay un artículo sobre la canción y que el texto trata del álbum o del artista; escribe solo sobre ese tema y no atribuyas a la canción datos que las fuentes no den.
`

func systemPrompt() string { return systemPromptText }

type promptTrack struct {
	Title  string `json:"title"`
	Artist string `json:"artist"`
	Album  string `json:"album,omitempty"`
}

type promptArticle struct {
	ID          string        `json:"id"`
	Kind        string        `json:"kind"`
	Title       string        `json:"title"`
	Description string        `json:"description,omitempty"`
	Lead        string        `json:"lead"`
	Body        []BodySection `json:"body,omitempty"`
}

type promptInput struct {
	Track    promptTrack     `json:"track"`
	Articles []promptArticle `json:"articles"`
	Facts    []Fact          `json:"facts,omitempty"`
	Subject  string          `json:"subject,omitempty"`
}

func promptArticleFrom(a Article) promptArticle {
	return promptArticle{
		ID:          a.SourceID,
		Kind:        a.Kind,
		Title:       a.Title,
		Description: a.Description,
		Lead:        lead(a.Extract, 2200),
		Body:        a.Body,
	}
}

// userPrompt serializes only what the sources returned: the model gets one
// lead per article (and its useful sections) and the Wikidata chips. No prior
// knowledge, no artist trivia from the model's own memory.
func userPrompt(track domain.Track, material Material) string {
	articles := []promptArticle{promptArticleFrom(material.Primary)}
	seen := map[string]bool{material.Primary.SourceID: true}
	add := func(article Article) {
		if article.SourceID == "" || seen[article.SourceID] {
			return
		}
		seen[article.SourceID] = true
		articles = append(articles, promptArticleFrom(article))
	}
	for _, extra := range material.Extra {
		add(extra)
	}
	if material.Artist != nil {
		add(*material.Artist)
	}
	payload := promptInput{
		Track:    promptTrack{Title: track.Title, Artist: track.Artist, Album: track.Album},
		Articles: articles,
		Facts:    material.Facts,
		Subject:  material.Primary.Kind,
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return "{}"
	}
	return string(encoded)
}

type rawSection struct {
	Kind    string   `json:"kind"`
	Text    string   `json:"text"`
	Sources []string `json:"sources"`
}

type rawGeneration struct {
	Summary  string       `json:"summary"`
	Sections []rawSection `json:"sections"`
	Facts    []Fact       `json:"facts"`
}

// parseGeneration validates the model answer. Everything that cannot be tied
// to a real source is dropped; only a missing summary fails the whole answer.
func parseGeneration(raw []byte, known map[string]bool) (Generation, error) {
	var in rawGeneration
	if err := json.Unmarshal(raw, &in); err != nil {
		return Generation{}, fmt.Errorf("%w: %v", errInvalid, err)
	}
	summary := strings.Join(strings.Fields(in.Summary), " ")
	if n := utf8.RuneCountInString(summary); n < 40 || n > 700 {
		return Generation{}, fmt.Errorf("%w: resumen de %d caracteres", errInvalid, n)
	}
	return Generation{
		Summary:  summary,
		Sections: cleanSections(in.Sections, known),
		Facts:    cleanFacts(in.Facts),
	}, nil
}

// cleanSections keeps at most one block per known kind, in the canonical order,
// and drops any block whose sources are not on the allow-list.
func cleanSections(in []rawSection, known map[string]bool) []Section {
	byKind := map[string]Section{}
	for _, item := range in {
		kind := strings.ToLower(strings.TrimSpace(item.Kind))
		title, ok := sectionTitles[kind]
		if !ok {
			continue
		}
		if _, duplicate := byKind[kind]; duplicate {
			continue
		}
		text := strings.Join(strings.Fields(item.Text), " ")
		if n := utf8.RuneCountInString(text); n < 80 || n > 520 {
			continue
		}
		sources := make([]string, 0, len(item.Sources))
		for _, id := range uniqueStrings(item.Sources) {
			if known[id] {
				sources = append(sources, id)
			}
		}
		if len(sources) == 0 {
			continue // a block without a real source is dropped, not shown
		}
		byKind[kind] = Section{Kind: kind, Title: title, Text: text, Sources: sources}
	}
	out := make([]Section, 0, len(sectionOrder))
	for _, kind := range sectionOrder {
		if section, ok := byKind[kind]; ok {
			out = append(out, section)
		}
	}
	return out
}

func cleanFacts(in []Fact) []Fact {
	var out []Fact
	for _, fact := range in {
		label := strings.Join(strings.Fields(fact.Label), " ")
		value := strings.Join(strings.Fields(fact.Value), " ")
		if label == "" || value == "" {
			continue
		}
		if utf8.RuneCountInString(label) > 40 || utf8.RuneCountInString(value) > 90 {
			continue
		}
		out = append(out, Fact{Label: label, Value: value})
		if len(out) == 4 {
			break
		}
	}
	return out
}

// knownSourceIDs is the allow-list handed to parseGeneration.
func knownSourceIDs(material Material) map[string]bool {
	known := make(map[string]bool, len(material.Sources))
	for _, source := range material.Sources {
		known[source.ID] = true
	}
	return known
}
