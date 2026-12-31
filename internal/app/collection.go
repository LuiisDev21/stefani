package app

import (
	"errors"
	"strings"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

// ShelfItemDTO is one card of a home row.
type ShelfItemDTO struct {
	Title       string `json:"title"`
	Subtitle    string `json:"subtitle"`
	Artist      string `json:"artist"`
	Cover       string `json:"cover"`
	VideoID     string `json:"videoId"`
	ListID      string `json:"listId"`
	ArtistID    string `json:"artistId"`
	ArtworkCard bool   `json:"artworkCard,omitempty"`
}

// ShelfDTO is one row of the home feed.
type ShelfDTO struct {
	Title string         `json:"title"`
	Items []ShelfItemDTO `json:"items"`
}

// CollectionDTO is an album, a playlist or an artist page.
type CollectionDTO struct {
	ID       string     `json:"id"`
	Title    string     `json:"title"`
	Subtitle string     `json:"subtitle"`
	Artist   string     `json:"artist"`
	ArtistID string     `json:"artistId"`
	Cover    string     `json:"cover"`
	Kind     string     `json:"kind"`
	Meta     string     `json:"meta"`
	Tracks   []TrackDTO `json:"tracks"`
	Shelves  []ShelfDTO `json:"shelves"`
}

// noAccount reports whether the error means "there is no session to read". The
// unsupported case belongs here: on a platform without a WebView profile there
// is nothing to read either, and that is not a failure.
func noAccount(err error) bool {
	return errors.Is(err, ytaccount.ErrNotSignedIn) || errors.Is(err, ytaccount.ErrUnsupported)
}

// HomeFeed reads the rows the account sees on the YouTube Music home.
func (a *App) HomeFeed() ([]ShelfDTO, error) {
	if a.account == nil || !a.account.Available() {
		return nil, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	shelves, err := a.account.Home(ctx)
	if noAccount(err) {
		// No account is a normal state, not a failed request: the home shows
		// what is stored locally and nothing else.
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out := make([]ShelfDTO, 0, len(shelves))
	for _, shelf := range shelves {
		dto := ShelfDTO{Title: shelf.Title, Items: make([]ShelfItemDTO, 0, len(shelf.Items))}
		for _, item := range shelf.Items {
			dto.Items = append(dto.Items, ShelfItemDTO{
				Title:       item.Title,
				Subtitle:    item.Subtitle,
				Artist:      item.Artist,
				Cover:       item.Cover,
				VideoID:     item.VideoID,
				ListID:      item.ListID,
				ArtistID:    item.ArtistID,
				ArtworkCard: item.ArtworkCard,
			})
		}
		out = append(out, dto)
	}
	return out, nil
}

// OpenCollection reads an album, a playlist or an artist and stores its tracks
// so every row can be streamed straight away.
func (a *App) OpenCollection(id string) (CollectionDTO, error) {
	id = strings.TrimSpace(id)
	if id == "" || (a.collectionLoader == nil && (a.account == nil || !a.account.Available())) {
		return CollectionDTO{}, errors.New("no hay nada que abrir")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	var col ytaccount.Collection
	var err error
	if a.collectionLoader != nil {
		col, err = a.collectionLoader(ctx, id)
	} else {
		col, err = a.account.Collection(ctx, id)
	}
	if noAccount(err) {
		return CollectionDTO{}, errors.New("no hay una cuenta conectada")
	}
	if err != nil {
		return CollectionDTO{}, err
	}
	dto := CollectionDTO{
		ID:       col.ID,
		Title:    col.Title,
		Subtitle: col.Subtitle,
		Artist:   col.Artist,
		ArtistID: col.ArtistID,
		Cover:    col.Cover,
		Kind:     col.Kind,
		Meta:     col.Meta,
		Tracks:   make([]TrackDTO, 0, len(col.Tracks)),
		Shelves:  make([]ShelfDTO, 0, len(col.Shelves)),
	}
	for _, track := range col.Tracks {
		savedID, err := a.db.SaveTrack(ctx, track)
		if err != nil {
			continue
		}
		track.ID = savedID
		dto.Tracks = append(dto.Tracks, a.withAudioURL(toTrackDTO(track, false, false, a.streamable(track))))
	}
	for _, shelf := range col.Shelves {
		row := ShelfDTO{Title: shelf.Title, Items: make([]ShelfItemDTO, 0, len(shelf.Items))}
		for _, item := range shelf.Items {
			row.Items = append(row.Items, ShelfItemDTO{
				Title:       item.Title,
				Subtitle:    item.Subtitle,
				Artist:      item.Artist,
				Cover:       item.Cover,
				VideoID:     item.VideoID,
				ListID:      item.ListID,
				ArtistID:    item.ArtistID,
				ArtworkCard: item.ArtworkCard,
			})
		}
		dto.Shelves = append(dto.Shelves, row)
	}
	return dto, nil
}

// PlayShelfItem stores one recommendation and returns its track record, so the
// player can stream a song that is not in the library yet.
func (a *App) PlayShelfItem(videoID, title, artist, cover string) (TrackDTO, error) {
	videoID = strings.TrimSpace(videoID)
	if videoID == "" {
		return TrackDTO{}, errors.New("la recomendación no tiene video")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	track := domain.Track{
		Provider:    domain.ProviderYTMusic,
		ProviderID:  videoID,
		Title:       strings.TrimSpace(title),
		Artist:      cleanShelfArtist(artist),
		ArtworkURL:  cover,
		ExternalURL: "https://music.youtube.com/watch?v=" + videoID,
	}
	// A shelf card can arrive with an empty or generic artist. Never replace
	// good stored metadata with it.
	if existing, err := a.db.TrackByProviderID(ctx, domain.ProviderYTMusic, videoID); err == nil {
		if track.Title == "" {
			track.Title = existing.Title
		}
		if track.Artist == "" {
			track.Artist = existing.Artist
		}
		if track.Album == "" {
			track.Album = existing.Album
		}
		if track.DurationMs == 0 {
			track.DurationMs = existing.DurationMs
		}
		if track.ArtworkURL == "" {
			track.ArtworkURL = existing.ArtworkURL
		}
		if track.AudioPath == "" {
			track.AudioPath = existing.AudioPath
		}
	}
	id, err := a.db.SaveTrack(ctx, track)
	if err != nil {
		return TrackDTO{}, err
	}
	track.ID = id
	return a.withAudioURL(toTrackDTO(track, false, false, a.streamable(track))), nil
}

// PlayCollection resolves a collection and plays it from the first song.
func (a *App) PlayCollection(collectionID string) ([]TrackDTO, error) {
	col, err := a.OpenCollection(collectionID)
	if err != nil {
		return nil, err
	}
	return col.Tracks, nil
}

// OpenArtist finds an artist by name and opens its page, which is how a song in
// the player leads to the rest of the catalogue.
func (a *App) OpenArtist(name string) (CollectionDTO, error) {
	name = cleanShelfArtist(name)
	if name == "" || a.account == nil {
		return CollectionDTO{}, errors.New("no hay artista que abrir")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	id, err := a.account.FindArtist(ctx, name)
	if err != nil {
		return CollectionDTO{}, err
	}
	return a.OpenCollection(id)
}

// cleanShelfArtist removes the generic kind labels YouTube puts in shelf
// subtitles ("Canción", "Álbum", "Single"...). An empty result means the card
// did not carry a real artist; callers must not store a placeholder.
func cleanShelfArtist(value string) string {
	value = strings.TrimSpace(value)
	parts := strings.SplitN(value, " • ", 2)
	if len(parts) == 2 && isPlaceholderArtist(parts[0]) {
		value = strings.TrimSpace(parts[1])
	}
	if isPlaceholderArtist(value) {
		return ""
	}
	return value
}

func isPlaceholderArtist(value string) bool {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "canción", "cancion", "song", "álbum", "album", "ep", "sencillo", "single",
		"mix", "lista", "playlist", "vídeo", "video":
		return true
	}
	return false
}
