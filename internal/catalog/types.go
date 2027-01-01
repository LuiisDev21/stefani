package catalog

import "github.com/LuiisDev21/stefani/internal/domain"

// Collection is an album, a playlist, an artist page or a mix opened from a card.
type Collection struct {
	ID       string         `json:"id"`
	Title    string         `json:"title"`
	Subtitle string         `json:"subtitle"`
	Artist   string         `json:"artist"`
	ArtistID string         `json:"artistId"`
	Cover    string         `json:"cover"`
	Kind     string         `json:"kind"`
	Meta     string         `json:"meta"`
	Tracks   []domain.Track `json:"tracks"`
	Shelves  []Shelf        `json:"shelves"`
}

// Shelf is one row of a collection or the account home feed.
type Shelf struct {
	Title string      `json:"title"`
	Items []ShelfItem `json:"items"`
}

// ShelfItem is one card. VideoID plays a song; ListID opens a playlist.
type ShelfItem struct {
	Title       string `json:"title"`
	Subtitle    string `json:"subtitle"`
	Artist      string `json:"artist"`
	Cover       string `json:"cover"`
	VideoID     string `json:"videoId"`
	ListID      string `json:"listId"`
	ArtistID    string `json:"artistId"`
	ArtworkCard bool   `json:"artworkCard"`
}

// ArtistSearch is one artist candidate found in a general search.
type ArtistSearch struct {
	Name     string `json:"name"`
	ArtistID string `json:"artistId"`
}
