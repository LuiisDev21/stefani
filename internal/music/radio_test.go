package music

import (
	"testing"
)

func radioDoc(rows ...map[string]any) map[string]any {
	list := make([]any, 0, len(rows))
	for _, row := range rows {
		list = append(list, map[string]any{"playlistPanelVideoRenderer": row})
	}
	return map[string]any{
		"contents": map[string]any{
			"singleColumnMusicWatchNextResultsRenderer": map[string]any{
				"tabbedRenderer": map[string]any{
					"watchNextTabbedResultsRenderer": map[string]any{
						"tabs": []any{
							map[string]any{
								"tabRenderer": map[string]any{
									"content": map[string]any{
										"musicQueueRenderer": map[string]any{
											"content": map[string]any{
												"playlistPanelRenderer": map[string]any{
													"contents": list,
												},
											},
										},
									},
								},
							},
						},
					},
				},
			},
		},
	}
}

func radioRow(id, title, artist, album string, video bool) map[string]any {
	kind := "MUSIC_VIDEO_TYPE_ATV"
	if video {
		kind = "MUSIC_VIDEO_TYPE_OMV"
	}
	return map[string]any{
		"videoId": id,
		"title":   map[string]any{"runs": []any{map[string]any{"text": title}}},
		"longBylineText": map[string]any{"runs": []any{
			map[string]any{"text": artist},
			map[string]any{"text": " • "},
			map[string]any{"text": album},
		}},
		"lengthText": map[string]any{"runs": []any{map[string]any{"text": "3:54"}}},
		"thumbnail":  map[string]any{"thumbnails": []any{map[string]any{"url": "https://example.test/" + id + ".jpg"}}},
		"navigationEndpoint": map[string]any{"watchEndpoint": map[string]any{
			"videoId": id,
			"watchEndpointMusicSupportedConfigs": map[string]any{
				"watchEndpointMusicConfig": map[string]any{"musicVideoType": kind},
			},
		}},
	}
}

func TestParseRadioDocumentKeepsSongsAndSkipsVideos(t *testing.T) {
	doc := radioDoc(
		radioRow("song1", "Song One", "Artist A", "Album A", false),
		radioRow("video1", "Video Two", "Artist B", "Album B", true),
		radioRow("song1", "Duplicate", "Artist A", "Album A", false),
		radioRow("song2", "Song Two", "Artist C", "Album C", false),
	)
	got := parseRadioDocument(doc, 10)
	if len(got) != 2 {
		t.Fatalf("tracks = %d, want 2: %+v", len(got), got)
	}
	if got[0].ProviderID != "song1" || got[0].Title != "Song One" || got[0].Artist != "Artist A" ||
		got[0].Album != "Album A" || got[0].DurationMs != 234_000 ||
		got[0].ArtworkURL != "https://example.test/song1.jpg" {
		t.Fatalf("first track = %+v", got[0])
	}
	if got[1].ProviderID != "song2" {
		t.Fatalf("second track = %+v", got[1])
	}
}

func TestParseRadioDocumentFallsBackToVideosAndHonorsLimit(t *testing.T) {
	doc := radioDoc(
		radioRow("v1", "Video One", "Artist A", "Album A", true),
		radioRow("v2", "Video Two", "Artist B", "Album B", true),
		radioRow("v3", "Video Three", "Artist C", "Album C", true),
	)
	got := parseRadioDocument(doc, 2)
	if len(got) != 2 || got[0].ProviderID != "v1" || got[1].ProviderID != "v2" {
		t.Fatalf("tracks = %+v, want first two videos", got)
	}
}

func TestParseRadioDocumentEmpty(t *testing.T) {
	if got := parseRadioDocument(map[string]any{}, 10); len(got) != 0 {
		t.Fatalf("tracks = %+v, want none", got)
	}
}

func TestFindContinuationToken(t *testing.T) {
	doc := map[string]any{"contents": []any{
		map[string]any{"x": "y"},
		map[string]any{"continuationItemRenderer": map[string]any{
			"continuationEndpoint": map[string]any{
				"continuationCommand": map[string]any{"token": "next-page-token"},
			},
		}},
	}}
	if got := findContinuationToken(doc); got != "next-page-token" {
		t.Fatalf("token = %q", got)
	}
	if got := findContinuationToken(map[string]any{"contents": []any{}}); got != "" {
		t.Fatalf("empty token = %q", got)
	}
}
