package catalog

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/music"
)

func TestParseArtistSearchPrefersExactMatch(t *testing.T) {
	doc := map[string]any{
		"contents": map[string]any{
			"items": []any{
				map[string]any{
					"title": map[string]any{"runs": []any{map[string]any{"text": "Lana"}}},
					"navigationEndpoint": map[string]any{
						"browseEndpoint": map[string]any{
							"browseId": "UCwrong",
							"browseEndpointContextSupportedConfigs": map[string]any{
								"browseEndpointContextMusicConfig": map[string]any{"pageType": "MUSIC_PAGE_TYPE_ARTIST"},
							},
						},
					},
				},
				map[string]any{
					"title": map[string]any{"runs": []any{map[string]any{"text": "Lana Del Rey"}}},
					"navigationEndpoint": map[string]any{
						"browseEndpoint": map[string]any{
							"browseId": "UCright",
							"browseEndpointContextSupportedConfigs": map[string]any{
								"browseEndpointContextMusicConfig": map[string]any{"pageType": "MUSIC_PAGE_TYPE_ARTIST"},
							},
						},
					},
				},
			},
		},
	}
	id, err := ParseArtistSearch(doc, "Lana Del Rey")
	if err != nil || id != "UCright" {
		t.Fatalf("id=%q err=%v, want UCright", id, err)
	}
}

func TestParseCollectionArtistAndDiscography(t *testing.T) {
	page := map[string]any{
		"header": map[string]any{
			"musicImmersiveHeaderRenderer": map[string]any{
				"title": map[string]any{"runs": []any{map[string]any{"text": "Lana Del Rey"}}},
				"thumbnail": map[string]any{"musicThumbnailRenderer": map[string]any{
					"thumbnail": map[string]any{"thumbnails": []any{map[string]any{"url": "https://img/artist.jpg"}}},
				}},
			},
		},
		"contents": []any{map[string]any{
			"musicResponsiveListItemRenderer": map[string]any{
				"playlistItemData": map[string]any{"videoId": "vid1"},
				"flexColumns": []any{
					map[string]any{"musicResponsiveListItemFlexColumnRenderer": map[string]any{"text": map[string]any{"runs": []any{map[string]any{"text": "Video Games"}}}}},
					map[string]any{"musicResponsiveListItemFlexColumnRenderer": map[string]any{"text": map[string]any{"runs": []any{map[string]any{"text": "Lana Del Rey • Born to Die • 4:41"}}}}},
				},
				"thumbnail": map[string]any{"musicThumbnailRenderer": map[string]any{
					"thumbnail": map[string]any{"thumbnails": []any{map[string]any{"url": "https://img/track.jpg"}}},
				}},
			},
		}},
	}
	disc := map[string]any{"contents": map[string]any{"gridRenderer": map[string]any{
		"items": []any{map[string]any{"musicTwoRowItemRenderer": map[string]any{
			"title":    map[string]any{"runs": []any{map[string]any{"text": "Born to Die"}}},
			"subtitle": map[string]any{"runs": []any{map[string]any{"text": "Álbum • 2012"}}},
			"thumbnail": map[string]any{"musicThumbnailRenderer": map[string]any{
				"thumbnail": map[string]any{"thumbnails": []any{map[string]any{"url": "https://img/album.jpg"}}},
			}},
			"navigationEndpoint": map[string]any{"browseEndpoint": map[string]any{"browseId": "MPREalbum"}},
		}}},
	}}}
	col := ParseCollection(page, disc, "UCartist")
	if col.Kind != "artist" || col.Title != "Lana Del Rey" || len(col.Tracks) != 1 {
		t.Fatalf("unexpected collection: %+v", col)
	}
	if len(col.Shelves) == 0 || col.Shelves[0].Title != "Álbumes" {
		t.Fatalf("discography missing: %+v", col.Shelves)
	}
}

func TestClientHomeUsesAnonymousBrowse(t *testing.T) {
	var sawCookie bool
	var browseIDs []string
	item := func(title, videoID string) map[string]any {
		return map[string]any{"musicTwoRowItemRenderer": map[string]any{
			"title":    map[string]any{"runs": []any{map[string]any{"text": title}}},
			"subtitle": map[string]any{"runs": []any{map[string]any{"text": "Artista"}}},
			"thumbnail": map[string]any{"musicThumbnailRenderer": map[string]any{
				"thumbnail": map[string]any{"thumbnails": []any{map[string]any{"url": "https://img/" + videoID + ".jpg"}}},
			}},
			"navigationEndpoint": map[string]any{"watchEndpoint": map[string]any{"videoId": videoID}},
		}}
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Cookie") != "" {
			sawCookie = true
		}
		switch r.URL.Path {
		case "/":
			w.Write([]byte(`<script>ytcfg.set({"INNERTUBE_API_KEY":"key","INNERTUBE_CLIENT_VERSION":"1.2025"});</script>`))
		case "/youtubei/v1/browse":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			browseID, _ := body["browseId"].(string)
			browseIDs = append(browseIDs, browseID)
			if browseID != "FEmusic_home" {
				json.NewEncoder(w).Encode(map[string]any{"contents": []any{}})
				return
			}
			json.NewEncoder(w).Encode(map[string]any{
				"contents": map[string]any{"musicCarouselShelfRenderer": map[string]any{
					"header": map[string]any{"musicCarouselShelfBasicHeaderRenderer": map[string]any{
						"title": map[string]any{"runs": []any{map[string]any{"text": "Mixes públicos"}}},
					}},
					"contents": []any{item("Mix uno", "vid1"), item("Mix dos", "vid2")},
				}},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	yt := music.NewYTMusic(time.Second).WithBaseURL(srv.URL+"/youtubei/v1/search", srv.URL)
	shelves, err := New(yt).Home(context.Background())
	if err != nil {
		t.Fatalf("home: %v", err)
	}
	if len(shelves) != 1 || shelves[0].Title != "Mixes públicos" || len(shelves[0].Items) != 2 {
		t.Fatalf("shelves = %+v", shelves)
	}
	if len(browseIDs) != 2 || browseIDs[0] != "FEmusic_home" || browseIDs[1] != "FEmusic_new_releases" {
		t.Fatalf("browse ids = %v", browseIDs)
	}
	if sawCookie {
		t.Fatal("public home sent a Cookie header")
	}
}

func TestClientCollectionUsesAnonymousBrowse(t *testing.T) {
	var sawCookie bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Cookie") != "" {
			sawCookie = true
		}
		switch r.URL.Path {
		case "/":
			w.Write([]byte(`<script>ytcfg.set({"INNERTUBE_API_KEY":"key","INNERTUBE_CLIENT_VERSION":"1.2025"});</script>`))
		case "/youtubei/v1/browse":
			json.NewEncoder(w).Encode(map[string]any{
				"header": map[string]any{"musicResponsiveHeaderRenderer": map[string]any{
					"title": map[string]any{"runs": []any{map[string]any{"text": "Album"}}},
				}},
				"contents": []any{},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	yt := music.NewYTMusic(time.Second).WithBaseURL(srv.URL+"/youtubei/v1/search", srv.URL)
	client := New(yt)
	col, err := client.Collection(context.Background(), "MPREalbum")
	if err != nil {
		t.Fatalf("collection: %v", err)
	}
	if col.Title != "Album" || col.Kind != "album" {
		t.Fatalf("collection = %+v", col)
	}
	if sawCookie {
		t.Fatal("public catalog sent a Cookie header")
	}
}
