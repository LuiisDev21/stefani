package ytaccount

import (
	"encoding/json"
	"testing"
)

func TestShelfArtistSkipsTheCardKind(t *testing.T) {
	cases := []struct {
		subtitle string
		artist   string
		display  string
	}{
		{"Canción • Kevin Kaarl", "Kevin Kaarl", "Kevin Kaarl"},
		{"Álbum • twenty one pilots", "twenty one pilots", "twenty one pilots"},
		{"Single • Ado", "Ado", "Ado"},
		{"Canserbero • 1\u00a0M de visualizaciones", "Canserbero", "Canserbero"},
		{"Mix • YouTube Music", "YouTube Music", "YouTube Music"},
		{"Lady Gaga", "Lady Gaga", "Lady Gaga"},
		{"", "", ""},
	}
	for _, tc := range cases {
		if got := shelfArtist(tc.subtitle); got != tc.artist {
			t.Errorf("shelfArtist(%q) = %q, want %q", tc.subtitle, got, tc.artist)
		}
		if got := shelfDisplay(tc.subtitle); got != tc.display {
			t.Errorf("shelfDisplay(%q) = %q, want %q", tc.subtitle, got, tc.display)
		}
	}
}

func TestTwoRowItemExposesTheRealArtist(t *testing.T) {
	raw := `{
		"title": {"runs": [{"text": "te quiero tanto"}]},
		"subtitle": {"runs": [{"text": "Canción"}, {"text": " • "}, {"text": "Kevin Kaarl"}]},
		"navigationEndpoint": {"watchEndpoint": {"videoId": "Oq79WOe2I_s"}},
		"thumbnailRenderer": {"musicThumbnailRenderer": {"thumbnail": {"thumbnails": [{"url": "https://img/cover"}]}}}
	}`
	var row map[string]any
	if err := json.Unmarshal([]byte(raw), &row); err != nil {
		t.Fatal(err)
	}
	item, ok := twoRowItem(row)
	if !ok {
		t.Fatal("twoRowItem rejected the song card")
	}
	if item.Artist != "Kevin Kaarl" || item.Subtitle != "Kevin Kaarl" {
		t.Fatalf("item artist=%q subtitle=%q, want Kevin Kaarl", item.Artist, item.Subtitle)
	}
	if !item.ArtworkCard {
		t.Fatal("the song must keep its cover-card presentation")
	}
	if item.VideoID != "Oq79WOe2I_s" {
		t.Fatalf("video = %q", item.VideoID)
	}
}
