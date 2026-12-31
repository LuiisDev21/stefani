package app

import (
	"context"
	"testing"

	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

func TestPlayShelfItemDoesNotStoreTheCardKindAsArtist(t *testing.T) {
	env := newTestEnv(t)
	ctx := context.Background()
	const videoID = "Oq79WOe2I_s"
	saved, err := env.db.SaveTrack(ctx, domain.Track{
		Provider:   domain.ProviderYTMusic,
		ProviderID: videoID,
		Title:      "te quiero tanto",
		Artist:     "Kevin Kaarl",
		Album:      "Te Quiero Tanto",
		DurationMs: 325000,
		ArtworkURL: "https://img/cover",
	})
	if err != nil {
		t.Fatal(err)
	}

	for _, bad := range []string{"Canción", "", "Canción • Kevin Kaarl"} {
		got, err := env.app.PlayShelfItem(videoID, "te quiero tanto", bad, "")
		if err != nil {
			t.Fatalf("PlayShelfItem(%q): %v", bad, err)
		}
		if got.ID != saved {
			t.Fatalf("id = %q, want %q", got.ID, saved)
		}
		if got.Artist != "Kevin Kaarl" {
			t.Fatalf("artist for %q = %q, want Kevin Kaarl", bad, got.Artist)
		}
		if got.Album != "Te Quiero Tanto" || got.DurationMs != 325000 || got.ArtworkURL != "https://img/cover" {
			t.Fatalf("metadata was lost: %+v", got)
		}
	}
}

func TestPlayShelfItemRespectsPlayableGate(t *testing.T) {
	env := newTestEnv(t)
	dto, err := env.app.PlayShelfItem("dQw4w9WgXcQ", "Song", "Artist", "")
	if err != nil {
		t.Fatalf("PlayShelfItem: %v", err)
	}
	if dto.Playable || dto.AudioURL != "" {
		t.Fatalf("online-disabled shelf item must not be playable: %+v", dto)
	}
}

func TestPlayShelfItemPlayableWhenOnlineAvailable(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	env := newTestEnvWith(t, cfg, fakeStreamer(t))
	dto, err := env.app.PlayShelfItem("dQw4w9WgXcQ", "Song", "Artist", "")
	if err != nil {
		t.Fatalf("PlayShelfItem: %v", err)
	}
	if !dto.Playable || dto.AudioURL != "/media/"+dto.ID {
		t.Fatalf("online shelf item should be playable: %+v", dto)
	}
}

func TestOpenCollectionRespectsPlayableGate(t *testing.T) {
	env := newTestEnv(t)
	env.app.collectionLoader = func(_ context.Context, id string) (ytaccount.Collection, error) {
		return ytaccount.Collection{
			ID: id,
			Tracks: []domain.Track{{
				Provider:   domain.ProviderYTMusic,
				ProviderID: "dQw4w9WgXcQ",
				Title:      "Song",
			}},
		}, nil
	}
	col, err := env.app.OpenCollection("VLPL123")
	if err != nil {
		t.Fatalf("OpenCollection: %v", err)
	}
	if len(col.Tracks) != 1 {
		t.Fatalf("tracks = %d, want 1", len(col.Tracks))
	}
	if col.Tracks[0].Playable || col.Tracks[0].AudioURL != "" {
		t.Fatalf("online-disabled collection track must not be playable: %+v", col.Tracks[0])
	}
}

func TestOpenCollectionPlayableWhenOnlineAvailable(t *testing.T) {
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	env := newTestEnvWith(t, cfg, fakeStreamer(t))
	env.app.collectionLoader = func(_ context.Context, id string) (ytaccount.Collection, error) {
		return ytaccount.Collection{
			ID: id,
			Tracks: []domain.Track{{
				Provider:   domain.ProviderYTMusic,
				ProviderID: "dQw4w9WgXcQ",
				Title:      "Song",
			}},
		}, nil
	}
	col, err := env.app.OpenCollection("VLPL123")
	if err != nil {
		t.Fatalf("OpenCollection: %v", err)
	}
	if len(col.Tracks) != 1 {
		t.Fatalf("tracks = %d, want 1", len(col.Tracks))
	}
	if !col.Tracks[0].Playable || col.Tracks[0].AudioURL != "/media/"+col.Tracks[0].ID {
		t.Fatalf("online collection track should be playable: %+v", col.Tracks[0])
	}
}

func TestCleanShelfArtist(t *testing.T) {
	cases := map[string]string{
		"Canción":               "",
		"Canción • Kevin Kaarl": "Kevin Kaarl",
		"Álbum • Daft Punk":     "Daft Punk",
		"Lady Gaga":             "Lady Gaga",
	}
	for in, want := range cases {
		if got := cleanShelfArtist(in); got != want {
			t.Errorf("cleanShelfArtist(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestPlaceholderArtistDetectsOnlyGenericCardKinds(t *testing.T) {
	for _, value := range []string{"Canción", "canción", "Canción • Kevin Kaarl", "Álbum • Daft Punk"} {
		if !placeholderArtist(value) {
			t.Errorf("placeholderArtist(%q) = false, want true", value)
		}
	}
	for _, value := range []string{"Kevin Kaarl", "Lady Gaga", "Canserbero"} {
		if placeholderArtist(value) {
			t.Errorf("placeholderArtist(%q) = true, want false", value)
		}
	}
}
