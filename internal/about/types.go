// Package about builds the "Acerca de esta cancion" panel: it looks up real
// sources (Wikipedia, Wikidata) for a track, caches what they say, and lets the
// configured AI provider write a short summary in Spanish from them. The model
// only sees what the sources gave it.
package about

// Source is one reference the summary may cite.
type Source struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	URL     string `json:"url"`
	License string `json:"license"`
}

// Article is one Wikipedia lead: the song's article, the album's or the artist's.
type Article struct {
	SourceID    string `json:"sourceId"`
	Kind        string `json:"kind"` // song, album or artist
	Title       string `json:"title"`
	Description string `json:"description"`
	Extract     string `json:"extract"`
	URL         string `json:"url"`
	Lang        string `json:"lang"`
	QID         string `json:"qid,omitempty"`
	// Body keeps the useful middle of the article (authorship, meaning,
	// reception...) so the model is not limited to the introduction.
	Body []BodySection `json:"body,omitempty"`
}

// Fact is a short pair shown as a chip under the summary.
type Fact struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// Section is one conceptual block of the summary.
type Section struct {
	Kind    string   `json:"kind"` // origin, meaning, trivia or legacy
	Title   string   `json:"title"`
	Text    string   `json:"text"`
	Sources []string `json:"sources"`
}

// Material is everything the sources gave, before the AI writes anything. It is
// what gets cached: an empty Material (no Primary.Kind) means the lookup ran and
// found nothing.
type Material struct {
	TrackID   string  `json:"trackId"`
	FetchedAt int64   `json:"fetchedAt"`
	Primary   Article `json:"primary"`
	// Extra is another language's article for the same song, added when the
	// primary is thin: it only travels to the prompt, never to the panel.
	Extra   []Article `json:"extra,omitempty"`
	Artist  *Article  `json:"artist,omitempty"`
	Facts   []Fact    `json:"facts"`
	Sources []Source  `json:"sources"`
}

// Generation is what the AI wrote from the material.
type Generation struct {
	Summary  string    `json:"summary"`
	Sections []Section `json:"sections"`
	Facts    []Fact    `json:"facts"`
}

// Result is what the panel shows.
type Result struct {
	Primary Article
	// Subject is what the primary article is about: song, album or artist.
	// The panel labels the text when the sources only had an album or artist
	// page, so an artist biography is never passed off as the song's story.
	Subject    string
	Artist     *Article
	Sources    []Source
	Summary    string
	Sections   []Section
	Facts      []Fact
	Generated  bool
	NeedsSetup bool
	Notice     string
	UpdatedAt  int64
	SearchURL  string
}
