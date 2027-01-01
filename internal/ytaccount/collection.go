package ytaccount

import (
	"context"
	"errors"
	"strings"

	"github.com/LuiisDev21/stefani/internal/catalog"
)

// Collection reads one page of the catalogue. The authenticated client is used
// for account pages; parsing is shared with the public catalog.
func (c *Client) Collection(ctx context.Context, rawID string) (Collection, error) {
	id := strings.TrimSpace(rawID)
	if id == "" {
		return Collection{}, errors.New("empty collection id")
	}
	browse := "VL" + strings.TrimPrefix(id, "VL")
	switch {
	case strings.HasPrefix(id, "UC"):
		browse = id
	case strings.HasPrefix(id, "MPRE"):
		browse = id
	}
	res, err := c.call(ctx, "browse", map[string]any{"browseId": browse})
	if err != nil {
		return Collection{}, err
	}
	var disc any
	if strings.HasPrefix(id, "UC") {
		if value, err := c.call(ctx, "browse", map[string]any{"browseId": "MPAD" + id}); err == nil {
			disc = value
		}
	}
	return catalog.ParseCollection(res, disc, id), nil
}

// FindArtist resolves an artist name to its page id using the shared parser.
func (c *Client) FindArtist(ctx context.Context, name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", errors.New("empty artist name")
	}
	res, err := c.call(ctx, "search", map[string]any{"query": name})
	if err != nil {
		return "", err
	}
	id, err := catalog.ParseArtistSearch(res, name)
	if errors.Is(err, catalog.ErrNotFound) {
		return "", errors.New("no encontramos ese artista en YouTube Music")
	}
	return id, err
}
