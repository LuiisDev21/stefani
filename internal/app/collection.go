package app

import (
	"context"
	"errors"
	"strings"

	"github.com/LuiisDev21/stefani/internal/catalog"
	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/music"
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

// HomeFeed reads the rows the account sees on the YouTube Music home, or the
// public home shelves when there is no active session.
func (a *App) HomeFeed() ([]ShelfDTO, error) {
	if !a.currentConfig().Features.YouTubeMusic {
		return nil, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	var shelves []catalog.Shelf
	var err error
	if a.account != nil && a.account.Available() {
		shelves, err = a.account.Home(ctx)
		if noAccount(err) {
			shelves, err = nil, nil
		}
	}
	// Without a session, or when the account home cannot be read, use the
	// anonymous public home so Inicio never looks empty on a first run.
	if len(shelves) == 0 && a.catalog != nil {
		public, publicErr := a.catalog.Home(ctx)
		if publicErr == nil && len(public) > 0 {
			shelves, err = public, nil
		} else if err == nil {
			err = publicErr
		}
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

// openMix resolves RDAMVM<videoID> (or RD... with a seed) through the
// anonymous radio service. A mix without a seed or without radio is an empty
// public state, never an account error.
func (a *App) openMix(ctx context.Context, rawID string) (ytaccount.Collection, error) {
	if a.music == nil {
		return ytaccount.Collection{}, catalog.ErrUnavailable
	}
	id := strings.TrimPrefix(strings.TrimSpace(rawID), "VL")
	seed := strings.TrimPrefix(id, "RDAMVM")
	if seed == "" || seed == id {
		return ytaccount.Collection{}, catalog.ErrNotFound
	}
	tracks, err := a.music.Radio(ctx, domain.Track{
		Provider:   domain.ProviderYTMusic,
		ProviderID: seed,
	}, 30)
	if err != nil {
		if errors.Is(err, music.ErrUnavailable) {
			return ytaccount.Collection{}, catalog.ErrUnavailable
		}
		return ytaccount.Collection{}, catalog.ErrNotFound
	}
	if len(tracks) == 0 {
		return ytaccount.Collection{}, catalog.ErrNotFound
	}
	return ytaccount.Collection{ID: id, Kind: "mix", Tracks: tracks, Shelves: []catalog.Shelf{}}, nil
}

// OpenCollection reads an album, a playlist or an artist and stores its tracks
// so every row can be streamed straight away.
func (a *App) OpenCollection(id string) (CollectionDTO, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return CollectionDTO{}, errors.New("no hay nada que abrir")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	var col ytaccount.Collection
	var err error
	if a.collectionLoader != nil {
		col, err = a.collectionLoader(ctx, id)
	} else if strings.HasPrefix(id, "RD") {
		col, err = a.openMix(ctx, id)
		if err != nil && a.catalog != nil {
			col, err = a.catalog.Collection(ctx, id)
		}
		if err != nil && a.account != nil && a.account.Available() {
			accountCol, accountErr := a.account.Collection(ctx, id)
			if accountErr == nil && (accountCol.Title != "" || len(accountCol.Tracks) > 0 || len(accountCol.Shelves) > 0) {
				col, err = accountCol, nil
			}
		}
	} else {
		if a.catalog != nil {
			col, err = a.catalog.Collection(ctx, id)
		}
		// Public catalog is authoritative; the account client is only a
		// fallback for private playlists when a session exists.
		if (a.catalog == nil || err != nil || (col.Title == "" && len(col.Tracks) == 0 && len(col.Shelves) == 0)) &&
			a.account != nil && a.account.Available() {
			accountCol, accountErr := a.account.Collection(ctx, id)
			if accountErr == nil && (accountCol.Title != "" || len(accountCol.Tracks) > 0 || len(accountCol.Shelves) > 0) {
				col, err = accountCol, nil
			} else if err == nil {
				err = accountErr
			}
		}
	}
	if err != nil {
		if errors.Is(err, catalog.ErrNotFound) {
			return CollectionDTO{}, errors.New("no se pudo abrir esta colección")
		}
		if errors.Is(err, catalog.ErrUnavailable) {
			return CollectionDTO{}, errors.New("el catálogo público no está disponible")
		}
		if noAccount(err) {
			return CollectionDTO{}, errors.New("no se pudo abrir esta colección")
		}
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
	if name == "" {
		return CollectionDTO{}, errors.New("no hay artista que abrir")
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	var id string
	var err error
	if a.catalog != nil {
		id, err = a.catalog.FindArtist(ctx, name)
	}
	if id == "" && a.account != nil && a.account.Available() {
		id, err = a.account.FindArtist(ctx, name)
	}
	if err != nil || id == "" {
		if errors.Is(err, catalog.ErrNotFound) || err == nil {
			return CollectionDTO{}, errors.New("no encontramos ese artista")
		}
		if errors.Is(err, catalog.ErrUnavailable) {
			return CollectionDTO{}, errors.New("el catálogo público no está disponible")
		}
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
