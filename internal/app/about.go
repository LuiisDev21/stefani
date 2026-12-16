package app

import "github.com/LuiisDev21/stefani/internal/about"

const aboutMissing = "Esta versión no incluye la función Acerca de."

// AboutSourceDTO is one reference the panel links to.
type AboutSourceDTO struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	URL     string `json:"url"`
	License string `json:"license"`
}

// AboutSectionDTO is one conceptual block of the summary.
type AboutSectionDTO struct {
	Kind    string   `json:"kind"`
	Title   string   `json:"title"`
	Text    string   `json:"text"`
	Sources []string `json:"sources"`
}

// AboutFactDTO is one chip of context under the summary.
type AboutFactDTO struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// AboutArtistDTO is the short artist block under the song.
type AboutArtistDTO struct {
	Name    string `json:"name"`
	Extract string `json:"extract"`
	URL     string `json:"url"`
}

// AboutDTO is the "Acerca de esta canción" panel: what the real sources say
// plus the summary the configured provider wrote from them.
type AboutDTO struct {
	TrackID    string            `json:"trackId"`
	Available  bool              `json:"available"`
	Summary    string            `json:"summary"`
	Sections   []AboutSectionDTO `json:"sections"`
	Facts      []AboutFactDTO    `json:"facts"`
	Sources    []AboutSourceDTO  `json:"sources"`
	Excerpt    string            `json:"excerpt"`
	ExcerptURL string            `json:"excerptUrl"`
	Generated  bool              `json:"generated"`
	NeedsSetup bool              `json:"needsSetup"`
	Notice     string            `json:"notice"`
	UpdatedAt  int64             `json:"updatedAt"`
	SearchURL  string            `json:"searchUrl"`
	Artist     *AboutArtistDTO   `json:"artist,omitempty"`
}

// AboutTrack builds the panel for a track: real sources first (Wikipedia,
// Wikidata), then a summary written by the configured provider from them.
// refresh=true ignores both caches. Predictable states (no sources, no
// provider, the source is down) come back as fields, never as an error.
func (a *App) AboutTrack(trackID string, refresh bool) AboutDTO {
	if a.about == nil {
		return AboutDTO{TrackID: trackID, Notice: aboutMissing}
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return AboutDTO{TrackID: trackID, Notice: "No se encontró la canción."}
	}
	return aboutDTO(trackID, a.about.Track(ctx, track, refresh))
}

func aboutDTO(trackID string, res about.Result) AboutDTO {
	out := AboutDTO{
		TrackID:    trackID,
		Available:  res.Primary.Kind != "" || res.Summary != "",
		Summary:    res.Summary,
		Sections:   make([]AboutSectionDTO, 0, len(res.Sections)),
		Facts:      make([]AboutFactDTO, 0, len(res.Facts)),
		Sources:    make([]AboutSourceDTO, 0, len(res.Sources)),
		Excerpt:    res.Primary.Extract,
		ExcerptURL: res.Primary.URL,
		Generated:  res.Generated,
		NeedsSetup: res.NeedsSetup,
		Notice:     res.Notice,
		UpdatedAt:  res.UpdatedAt,
		SearchURL:  res.SearchURL,
	}
	for _, section := range res.Sections {
		sources := make([]string, len(section.Sources))
		copy(sources, section.Sources)
		out.Sections = append(out.Sections, AboutSectionDTO{
			Kind:    section.Kind,
			Title:   section.Title,
			Text:    section.Text,
			Sources: sources,
		})
	}
	for _, fact := range res.Facts {
		out.Facts = append(out.Facts, AboutFactDTO{Label: fact.Label, Value: fact.Value})
	}
	for _, source := range res.Sources {
		out.Sources = append(out.Sources, AboutSourceDTO{
			ID:      source.ID,
			Title:   source.Title,
			URL:     source.URL,
			License: source.License,
		})
	}
	if res.Artist != nil {
		out.Artist = &AboutArtistDTO{Name: res.Artist.Title, Extract: res.Artist.Extract, URL: res.Artist.URL}
	}
	return out
}
