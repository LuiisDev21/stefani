package catalog

import (
	"context"
	"errors"
	"strings"

	"github.com/LuiisDev21/stefani/internal/music"
)

// Client reads the public YouTube Music catalogue without cookies or an account.
type Client struct {
	yt *music.YTMusic
}

// New builds a public catalog client over the anonymous InnerTube transport.
func New(yt *music.YTMusic) *Client {
	return &Client{yt: yt}
}

// FindArtist resolves an artist name to its UC browse id using a general search.
func (c *Client) FindArtist(ctx context.Context, name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", ErrNotFound
	}
	if c == nil || c.yt == nil {
		return "", ErrUnavailable
	}
	doc, err := c.yt.SearchDocument(ctx, name, "")
	if err != nil {
		if errors.Is(err, music.ErrUnavailable) {
			return "", ErrUnavailable
		}
		return "", ErrUnavailable
	}
	id, err := ParseArtistSearch(doc, name)
	if err != nil {
		return "", ErrNotFound
	}
	return id, nil
}

// Home reads the public YouTube Music home shelves without cookies. Anonymous
// responses are not personalised, but they still provide charts, new releases
// and public mixes for a first run without an account.
func (c *Client) Home(ctx context.Context) ([]Shelf, error) {
	if c == nil || c.yt == nil {
		return nil, ErrUnavailable
	}
	var out []Shelf
	seen := map[string]bool{}
	var firstErr error
	for _, browseID := range []string{"FEmusic_home", "FEmusic_new_releases"} {
		doc, err := c.yt.BrowseDocument(ctx, browseID)
		if err != nil {
			if firstErr == nil {
				firstErr = err
			}
			continue
		}
		for _, shelf := range ParseHome(doc) {
			if seen[shelf.Title] {
				continue
			}
			seen[shelf.Title] = true
			out = append(out, shelf)
		}
	}
	if len(out) == 0 && firstErr != nil {
		return nil, ErrUnavailable
	}
	return out, nil
}

// Collection reads an artist, album, public playlist or mix page.
func (c *Client) Collection(ctx context.Context, rawID string) (Collection, error) {
	id := strings.TrimSpace(rawID)
	if id == "" {
		return Collection{}, ErrNotFound
	}
	if c == nil || c.yt == nil {
		return Collection{}, ErrUnavailable
	}
	if strings.HasPrefix(id, "RD") {
		return c.mix(ctx, id)
	}
	browse := "VL" + strings.TrimPrefix(id, "VL")
	switch {
	case strings.HasPrefix(id, "UC"):
		browse = id
	case strings.HasPrefix(id, "MPRE"):
		browse = id
	}
	doc, err := c.yt.BrowseDocument(ctx, browse)
	if err != nil {
		return Collection{}, ErrUnavailable
	}
	var disc any
	if strings.HasPrefix(id, "UC") {
		if value, err := c.yt.BrowseDocument(ctx, "MPAD"+id); err == nil {
			disc = value
		}
	}
	out := ParseCollection(doc, disc, id)
	if out.Title == "" && len(out.Tracks) == 0 && len(out.Shelves) == 0 {
		return Collection{}, ErrNotFound
	}
	return out, nil
}

// Mix resolves a radio mix from a RDAMVM<videoId> id.
func (c *Client) mix(ctx context.Context, rawID string) (Collection, error) {
	id := strings.TrimPrefix(strings.TrimSpace(rawID), "VL")
	seed := strings.TrimPrefix(id, "RDAMVM")
	if seed == "" || seed == id {
		return Collection{}, ErrNotFound
	}
	tracks, err := c.yt.Radio(ctx, seed, 30)
	if err != nil {
		return Collection{}, ErrUnavailable
	}
	if len(tracks) == 0 {
		return Collection{}, ErrNotFound
	}
	return Collection{ID: id, Kind: "mix", Tracks: tracks, Shelves: []Shelf{}}, nil
}
