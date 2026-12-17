package app

import (
	"context"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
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
