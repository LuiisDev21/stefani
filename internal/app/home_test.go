package app

import (
	"testing"

	"github.com/LuiisDev21/stefani/internal/catalog"
	"github.com/LuiisDev21/stefani/internal/config"
)

func TestHomeFeedUsesPublicCatalogWithoutAccount(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	env := newTestEnvWith(t, cfg, fakeStreamer(t))
	env.app.account = nil
	env.app.catalog = &fakePublicCatalog{home: []catalog.Shelf{{
		Title: "Mixes públicos",
		Items: []catalog.ShelfItem{{
			Title: "Mix uno", Subtitle: "Artista", Artist: "Artista",
			Cover: "https://img/1.jpg", VideoID: "vid1",
		}},
	}}}
	shelves, err := env.app.HomeFeed()
	if err != nil {
		t.Fatalf("HomeFeed: %v", err)
	}
	if len(shelves) != 1 || shelves[0].Title != "Mixes públicos" || len(shelves[0].Items) != 1 {
		t.Fatalf("shelves = %+v", shelves)
	}
}

func TestHomeFeedHonorsYouTubeMusicFlag(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = false
	env := newTestEnvWith(t, cfg, fakeStreamer(t))
	env.app.catalog = &fakePublicCatalog{home: []catalog.Shelf{{Title: "Mixes públicos"}}}
	shelves, err := env.app.HomeFeed()
	if err != nil {
		t.Fatalf("HomeFeed: %v", err)
	}
	if len(shelves) != 0 {
		t.Fatalf("shelves = %+v, want empty when YouTube Music is disabled", shelves)
	}
}
