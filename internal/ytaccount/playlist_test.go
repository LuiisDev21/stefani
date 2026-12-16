package ytaccount

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"testing"
)

// listPage is the shape YouTube Music returns for a playlist: one playable row
// and one row YouTube will not serve (no playlistItemData).
const listPage = `{
  "contents": {
    "singleColumnBrowseResultsRenderer": {
      "tabs": [{
        "tabRenderer": {
          "content": {
            "sectionListRenderer": {
              "contents": [{
                "musicPlaylistShelfRenderer": {
                  "contents": [
                    {
                      "musicResponsiveListItemRenderer": {
                        "playlistItemData": {"videoId": "abc123"},
                        "flexColumns": [
                          {"musicResponsiveListItemFlexColumnRenderer": {"text": {"runs": [{"text": "Wake Me Up"}]}}},
                          {"musicResponsiveListItemFlexColumnRenderer": {"text": {"runs": [
                            {"text": "Avicii"}, {"text": " • "}, {"text": "True"}, {"text": " • "}, {"text": "4:09"}
                          ]}}}
                        ],
                        "thumbnail": {"musicThumbnailRenderer": {"thumbnail": {"thumbnails": [
                          {"url": "https://img/1.jpg", "width": 60}, {"url": "https://img/2.jpg", "width": 226}
                        ]}}}
                      }
                    },
                    {
                      "musicResponsiveListItemRenderer": {
                        "flexColumns": [
                          {"musicResponsiveListItemFlexColumnRenderer": {"text": {"runs": [{"text": "Private Song"}]}}},
                          {"musicResponsiveListItemFlexColumnRenderer": {"text": {"runs": [{"text": "Someone"}]}}}
                        ]
                      }
                    }
                  ]
                }
              }]
            }
          }
        }
      }]
    }
  }
}`

func TestPlaylistTracksKeepsUnavailableRows(t *testing.T) {
	var doc map[string]any
	if err := json.Unmarshal([]byte(listPage), &doc); err != nil {
		t.Fatalf("fixture: %v", err)
	}
	rows := collectPlaylistRows(doc)
	if len(rows) != 2 {
		t.Fatalf("rows = %d, want 2", len(rows))
	}
	first, ok := playlistTrack(rows[0])
	if !ok {
		t.Fatal("first row rejected")
	}
	if first.ProviderID != "abc123" || first.Title != "Wake Me Up" {
		t.Errorf("first = %+v", first)
	}
	if first.Artist != "Avicii" || first.Album != "True" || first.DurationMs != 249000 {
		t.Errorf("first metadata = artist %q album %q duration %d", first.Artist, first.Album, first.DurationMs)
	}
	if first.ExternalURL != "https://music.youtube.com/watch?v=abc123" {
		t.Errorf("external = %q", first.ExternalURL)
	}
	if first.ArtworkURL != "https://img/2.jpg" {
		t.Errorf("artwork = %q", first.ArtworkURL)
	}

	second, ok := playlistTrack(rows[1])
	if !ok {
		t.Fatal("unavailable row rejected")
	}
	if second.ProviderID != "" {
		t.Errorf("unavailable row must have no video id, got %q", second.ProviderID)
	}
	if second.Title != "Private Song" || second.Artist != "Someone" {
		t.Errorf("second = %+v", second)
	}
	if second.ExternalURL != "" {
		t.Errorf("unavailable row must not link out, got %q", second.ExternalURL)
	}
}

func playlistRowJSON(videoID, title, subtitle string) string {
	item := ""
	if videoID != "" {
		item = fmt.Sprintf(`"playlistItemData":{"videoId":%q},`, videoID)
	}
	return fmt.Sprintf(`{
		"musicResponsiveListItemRenderer": {
			%s
			"flexColumns": [
				{"musicResponsiveListItemFlexColumnRenderer": {"text": {"runs": [{"text": %q}]}}},
				{"musicResponsiveListItemFlexColumnRenderer": {"text": {"runs": [{"text": %q}]}}}
			]
		}
	}`, item, title, subtitle)
}

func TestPlaylistTracksFollowsEveryContinuationPage(t *testing.T) {
	var calls int
	client := testClient(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			_, _ = io.WriteString(w, `"INNERTUBE_CLIENT_VERSION":"1.0"`)
			return
		}
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode request: %v", err)
		}
		calls++
		switch {
		case body["browseId"] == "VLPLthings":
			_, _ = fmt.Fprintf(w, `{"contents":{"musicPlaylistShelfRenderer":{"contents":[%s,%s],"continuations":[{"continuationItemRenderer":{"continuationEndpoint":{"continuationCommand":{"token":"page-2"}}}}]}}}`,
				playlistRowJSON("vid11111111", "First Song", "Artist A • Album A • 3:00"),
				playlistRowJSON("", "Private Song", "Artist B • Album B • 4:00"))
		case body["continuation"] == "page-2":
			_, _ = fmt.Fprintf(w, `{"continuationContents":{"musicPlaylistShelfContinuation":{"contents":[%s,%s]}}}`,
				playlistRowJSON("vid33333333", "Third Song", "Artist C • Album C • 2:30"),
				playlistRowJSON("vid11111111", "First Song", "Artist A • Album A • 3:00"))
		default:
			http.Error(w, "unexpected request", http.StatusBadRequest)
		}
	}))

	tracks, err := client.PlaylistTracks(context.Background(), "PLthings")
	if err != nil {
		t.Fatalf("PlaylistTracks: %v", err)
	}
	if calls != 2 {
		t.Fatalf("browse calls = %d, want 2", calls)
	}
	if len(tracks) != 4 {
		t.Fatalf("tracks = %d, want 4 (duplicates belong to the sequence): %+v", len(tracks), tracks)
	}
	if tracks[0].ProviderID != "vid11111111" || tracks[0].Title != "First Song" {
		t.Fatalf("first = %+v", tracks[0])
	}
	if tracks[1].ProviderID != "" || tracks[1].Title != "Private Song" {
		t.Fatalf("unavailable row = %+v", tracks[1])
	}
	if tracks[2].ProviderID != "vid33333333" || tracks[2].Title != "Third Song" || tracks[2].DurationMs != 150000 {
		t.Fatalf("continuation track = %+v", tracks[2])
	}
	if tracks[3].ProviderID != "vid11111111" || tracks[3].Title != "First Song" {
		t.Fatalf("duplicate position = %+v", tracks[3])
	}
}

func TestSplitSubtitle(t *testing.T) {
	cases := []struct {
		in       string
		artist   string
		album    string
		duration int64
	}{
		{"Avicii • True • 4:09", "Avicii", "True", 249000},
		{"Avicii • 1:02:03", "Avicii", "", 3723000},
		{"Avicii", "Avicii", "", 0},
		{"", "", "", 0},
	}
	for _, c := range cases {
		artist, album, duration := splitSubtitle(c.in)
		if artist != c.artist || album != c.album || duration != c.duration {
			t.Errorf("splitSubtitle(%q) = %q, %q, %d", c.in, artist, album, duration)
		}
	}
}
