package music

import (
	"testing"
)

func wrappedRadioDoc(primary map[string]any, counterpart map[string]any) map[string]any {
	return map[string]any{
		"contents": []any{
			map[string]any{
				"playlistPanelVideoWrapperRenderer": map[string]any{
					"primaryRenderer": map[string]any{
						"playlistPanelVideoRenderer": primary,
					},
					"counterpart": []any{
						map[string]any{
							"counterpartRenderer": map[string]any{
								"playlistPanelVideoRenderer": counterpart,
							},
						},
					},
				},
			},
		},
	}
}

func TestParseRadioDocumentPrefersSongCounterpart(t *testing.T) {
	doc := wrappedRadioDoc(
		radioRow("video1", "Song (Official Video)", "Artist", "Album", true),
		radioRow("song1", "Song", "Artist", "Album", false),
	)
	got := parseRadioDocument(doc, 10)
	if len(got) != 1 || got[0].ProviderID != "song1" {
		t.Fatalf("tracks = %+v, want the song counterpart", got)
	}
}
