package app

import (
	"context"

	"github.com/LuiisDev21/stefani/internal/about"
	"github.com/LuiisDev21/stefani/internal/domain"
)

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
	Image   string `json:"image"`
	URL     string `json:"url"`
}

// AboutPhotoDTO is one freely licensed photo of the artist's gallery.
type AboutPhotoDTO struct {
	URL     string `json:"url"`
	Page    string `json:"page"`
	Title   string `json:"title"`
	License string `json:"license"`
	Author  string `json:"author"`
}

// AboutDTO is the "Acerca de esta canción" panel: what the real sources say
// plus the summary the configured provider wrote from them.
type AboutDTO struct {
	TrackID string `json:"trackId"`
	// Subject is what the sources describe: song, album or artist. When the
	// song has no article the backend falls back to the album or the artist,
	// and the panel says so instead of pretending it is about the song.
	Subject        string            `json:"subject"`
	Available      bool              `json:"available"`
	Summary        string            `json:"summary"`
	Sections       []AboutSectionDTO `json:"sections"`
	Facts          []AboutFactDTO    `json:"facts"`
	Sources        []AboutSourceDTO  `json:"sources"`
	Excerpt        string            `json:"excerpt"`
	ExcerptURL     string            `json:"excerptUrl"`
	Generated      bool              `json:"generated"`
	DetailsPending bool              `json:"detailsPending"`
	Stale          bool              `json:"stale"`
	NeedsSetup     bool              `json:"needsSetup"`
	Notice         string            `json:"notice"`
	UpdatedAt      int64             `json:"updatedAt"`
	SearchURL      string            `json:"searchUrl"`
	Artist         *AboutArtistDTO   `json:"artist,omitempty"`
	Photos         []AboutPhotoDTO   `json:"photos"`
}

// AboutTrack builds the panel for a track: real sources first (Wikipedia,
// Wikidata), then a summary written by the configured provider from them.
// refresh=true ignores both caches. Predictable states (no sources, no
// provider, the source is down) come back as fields, never as an error.
func (a *App) AboutTrack(trackID string, refresh bool) AboutDTO {
	return a.aboutPanel(trackID, func(ctx context.Context, track domain.Track) about.Result {
		return a.about.Track(ctx, track, refresh)
	})
}

// AboutSource returns the panel without calling the model: the sources'
// material, the excerpt and a cached summary when there is one. The panel
// paints this at once so the reader is not waiting in front of a spinner while
// the AI writes, and then asks AboutTrack for the blocks.
func (a *App) AboutSource(trackID string, refresh bool) AboutDTO {
	return a.aboutPanel(trackID, func(ctx context.Context, track domain.Track) about.Result {
		return a.about.Source(ctx, track, refresh)
	})
}

// aboutPanel loads the track and maps whichever about read was asked for.
func (a *App) aboutPanel(trackID string, read func(ctx context.Context, track domain.Track) about.Result) AboutDTO {
	if a.about == nil {
		return AboutDTO{TrackID: trackID, Notice: aboutMissing}
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return AboutDTO{TrackID: trackID, Notice: "No se encontró la canción."}
	}
	return aboutDTO(trackID, read(ctx, track))
}

func aboutDTO(trackID string, res about.Result) AboutDTO {
	out := AboutDTO{
		TrackID:        trackID,
		Subject:        res.Subject,
		Available:      res.Primary.Kind != "" || res.Summary != "",
		Summary:        res.Summary,
		Sections:       make([]AboutSectionDTO, 0, len(res.Sections)),
		Facts:          make([]AboutFactDTO, 0, len(res.Facts)),
		Sources:        make([]AboutSourceDTO, 0, len(res.Sources)),
		Excerpt:        res.Primary.Extract,
		ExcerptURL:     res.Primary.URL,
		Generated:      res.Generated,
		DetailsPending: res.DetailsPending,
		Stale:          res.Stale,
		NeedsSetup:     res.NeedsSetup,
		Notice:         res.Notice,
		UpdatedAt:      res.UpdatedAt,
		SearchURL:      res.SearchURL,
		Photos:         make([]AboutPhotoDTO, 0, len(res.Photos)),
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
	for _, photo := range res.Photos {
		out.Photos = append(out.Photos, AboutPhotoDTO{
			URL:     photo.URL,
			Page:    photo.Page,
			Title:   photo.Title,
			License: photo.License,
			Author:  photo.Author,
		})
	}
	if res.Artist != nil {
		out.Artist = &AboutArtistDTO{Name: res.Artist.Title, Extract: res.Artist.Extract, Image: res.Artist.Image, URL: res.Artist.URL}
	}
	return out
}
