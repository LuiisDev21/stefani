package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

var placeholderArtistNames = []string{
	"canción", "cancion", "song", "álbum", "album", "ep", "sencillo", "single",
	"mix", "lista", "playlist", "vídeo", "video",
}

func placeholderArtist(artist string) bool {
	value := strings.ToLower(strings.TrimSpace(artist))
	if i := strings.Index(value, " • "); i >= 0 {
		value = strings.TrimSpace(value[:i])
	}
	for _, name := range placeholderArtistNames {
		if value == name {
			return true
		}
	}
	return false
}

// RepairPlaceholderArtists fixes rows written by older versions that stored the
// card kind ("Canción") as the artist when playing a Home shelf card. It runs
// in the background, reads only public oEmbed metadata and touches only rows
// whose artist is such a placeholder.
func (a *App) RepairPlaceholderArtists() {
	if a.db == nil {
		return
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	tracks, err := a.db.AllTracks(ctx)
	if err != nil {
		return
	}
	client := &http.Client{Timeout: 8 * time.Second}
	for _, track := range tracks {
		if track.Provider != domain.ProviderYTMusic || track.ProviderID == "" || !placeholderArtist(track.Artist) {
			continue
		}
		title, author, err := lookupOEmbed(ctx, client, track.ProviderID)
		if err != nil {
			continue
		}
		track.Artist = strings.TrimSpace(strings.TrimSuffix(author, " - Topic"))
		if track.Artist == "" {
			continue
		}
		if track.Title == "" && title != "" {
			track.Title = title
		}
		_, _ = a.db.SaveTrack(ctx, track)
	}
}

func lookupOEmbed(ctx context.Context, client *http.Client, videoID string) (title, author string, err error) {
	endpoint := "https://www.youtube.com/oembed?format=json&url=" + url.QueryEscape("https://www.youtube.com/watch?v="+videoID)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", "", err
	}
	res, err := client.Do(req)
	if err != nil {
		return "", "", err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return "", "", fmt.Errorf("oembed HTTP %d", res.StatusCode)
	}
	var body struct {
		Title      string `json:"title"`
		AuthorName string `json:"author_name"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&body); err != nil {
		return "", "", err
	}
	return strings.TrimSpace(body.Title), strings.TrimSpace(body.AuthorName), nil
}
