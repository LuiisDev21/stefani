package ytaccount

import (
	"context"

	"github.com/LuiisDev21/stefani/internal/catalog"
)

// Home reads the personalised rows YouTube Music builds for the account.
func (c *Client) Home(ctx context.Context) ([]Shelf, error) {
	var out []Shelf
	seen := map[string]bool{}
	var firstErr error
	for _, browseID := range []string{"FEmusic_home", "FEmusic_new_releases"} {
		res, err := c.call(ctx, "browse", map[string]any{"browseId": browseID})
		if err != nil {
			if firstErr == nil {
				firstErr = err
			}
			continue
		}
		for _, shelf := range catalog.ParseHome(res) {
			if seen[shelf.Title] {
				continue
			}
			seen[shelf.Title] = true
			out = append(out, shelf)
		}
	}
	if len(out) == 0 && firstErr != nil {
		return nil, firstErr
	}
	return out, nil
}

// Thin wrappers kept for the existing account parser tests.
func shelfArtist(subtitle string) string  { return catalog.ShelfArtist(subtitle) }
func shelfDisplay(subtitle string) string { return catalog.ShelfDisplay(subtitle) }
func twoRowItem(row map[string]any) (ShelfItem, bool) {
	return catalog.TwoRowItem(row)
}
