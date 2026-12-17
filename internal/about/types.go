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

// Article is one Wikipedia lead (or Songfacts facts page) for the song, album
// or artist.
type Article struct {
	SourceID    string `json:"sourceId"`
	Kind        string `json:"kind"` // song, album or artist
	Title       string `json:"title"`
	Description string `json:"description"`
	Extract     string `json:"extract"`
	Image       string `json:"image,omitempty"`
	URL         string `json:"url"`
	Lang        string `json:"lang"`
	QID         string `json:"qid,omitempty"`
	// Body keeps the useful middle of the article (authorship, meaning,
	// reception...) so the model is not limited to the introduction.
	Body []BodySection `json:"body,omitempty"`
}

// Photo is one freely licensed image shown in the About gallery.
type Photo struct {
	URL     string `json:"url"`
	Page    string `json:"page"`
	Title   string `json:"title"`
	License string `json:"license,omitempty"`
	Author  string `json:"author,omitempty"`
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
	Version   int     `json:"version,omitempty"`
	TrackID   string  `json:"trackId"`
	Partial   bool    `json:"partial,omitempty"`
	FetchedAt int64   `json:"fetchedAt"`
	Primary   Article `json:"primary"`
	// Extra is another language's article for the same song (or the Songfacts
	// entry), added when the primary is thin or to enrich meaning and trivia.
	Extra   []Article `json:"extra,omitempty"`
	Artist  *Article  `json:"artist,omitempty"`
	Photos  []Photo   `json:"photos,omitempty"`
	Facts   []Fact    `json:"facts"`
	Sources []Source  `json:"sources"`
}

// materialVersion invalidates cached material when its shape or sources change,
// so existing tracks get the new photos and the extra source on their next open.
const materialVersion = 2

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
	Subject        string
	Artist         *Article
	Photos         []Photo
	Sources        []Source
	Summary        string
	Sections       []Section
	Facts          []Fact
	Generated      bool
	DetailsPending bool
	Stale          bool
	NeedsSetup     bool
	Notice         string
	UpdatedAt      int64
	SearchURL      string
}
