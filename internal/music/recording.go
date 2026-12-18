package music

import (
	"context"
	"strings"

	"github.com/LuiisDev21/stefani/internal/domain"
)

const songRecording = "MUSIC_VIDEO_TYPE_ATV"
const musicVideoRecording = "MUSIC_VIDEO_TYPE_OMV"

// Recording describes the provider's studio counterpart, or a confirmed video
// with no safe studio match. Unknown metadata never guesses a different song.
type Recording struct {
	Studio domain.Track
	Video  bool
}

type recordingCatalog interface {
	PreferredRecording(context.Context, domain.Track) Recording
}

func (s *Service) PreferredRecording(ctx context.Context, track domain.Track) Recording {
	if s == nil || !s.ytOn() {
		return Recording{}
	}
	if c, ok := s.yt.(recordingCatalog); ok {
		return c.PreferredRecording(ctx, track)
	}
	return Recording{}
}

func (y *YTMusic) PreferredRecording(ctx context.Context, track domain.Track) Recording {
	if !videoIDPattern.MatchString(track.ProviderID) {
		return Recording{}
	}
	payload := map[string]any{"videoId": track.ProviderID, "enablePersistentPlaylistPanel": true}
	doc, err := y.watchNext(ctx, payload)
	if err == errStaleCredentials {
		y.invalidateCredentials()
		doc, err = y.watchNext(ctx, payload)
	}
	if err != nil {
		return Recording{}
	}

	studio, kind, original := findRecording(doc, track.ProviderID)
	if studio.ProviderID != "" {
		return Recording{Studio: studio, Video: true}
	}
	if kind != musicVideoRecording {
		return Recording{Video: kind == "MUSIC_VIDEO_TYPE_UGC"}
	}

	// Search only a confirmed official video and only trust a uniquely
	// identified studio result. Never substitute by title or duration alone.
	title, artist := recordingTitle(original.Title), original.Artist
	if title == "" {
		title = recordingTitle(track.Title)
	}
	if artist == "" {
		artist = track.Artist
	}
	if title == "" || artist == "" {
		return Recording{Video: true}
	}
	hits, err := y.Search(ctx, title+" "+artist, 15)
	if err != nil {
		return Recording{Video: true}
	}
	var candidates []domain.Track
	for _, hit := range hits {
		c := hit.Track
		if (c.RecordingKind != "" && c.RecordingKind != songRecording) || c.ProviderID == track.ProviderID ||
			!videoIDPattern.MatchString(c.ProviderID) || c.DurationMs <= 0 ||
			!strings.EqualFold(strings.TrimSpace(c.Title), title) ||
			!strings.EqualFold(strings.TrimSpace(c.Artist), strings.TrimSpace(artist)) {
			continue
		}
		candidates = append(candidates, c)
	}
	if len(candidates) > 3 {
		return Recording{Video: true}
	}

	// Search sometimes omits the version type. Verify plausible results in
	// parallel. A clip or a different recording must not outrank an album cut.
	type checked struct {
		track     domain.Track
		uncertain bool
	}
	results := make(chan checked, len(candidates))
	for _, c := range candidates {
		go func(c domain.Track) {
			if c.RecordingKind == songRecording {
				results <- checked{track: c}
				return
			}
			doc, err := y.watchNext(ctx, map[string]any{"videoId": c.ProviderID, "enablePersistentPlaylistPanel": true})
			_, kind, meta := findRecording(doc, c.ProviderID)
			if err != nil || kind == "" {
				results <- checked{uncertain: true}
				return
			}
			if kind == songRecording && strings.EqualFold(strings.TrimSpace(meta.Title), title) &&
				strings.EqualFold(strings.TrimSpace(meta.Artist), strings.TrimSpace(artist)) {
				if meta.DurationMs == 0 {
					meta.DurationMs = c.DurationMs
				}
				results <- checked{track: meta}
				return
			}
			results <- checked{}
		}(c)
	}
	var confirmed []domain.Track
	for range candidates {
		result := <-results
		if result.uncertain {
			return Recording{Video: true}
		}
		if result.track.ProviderID != "" {
			confirmed = append(confirmed, result.track)
		}
	}
	if len(confirmed) == 1 {
		return Recording{Studio: confirmed[0], Video: true}
	}
	// If multiple recordings share a name, an exact known album is the only
	// tie breaker. Otherwise leave the original alone.
	var albumMatch domain.Track
	if original.Album != "" || track.Album != "" {
		for _, c := range confirmed {
			if c.Album != "" && (strings.EqualFold(c.Album, original.Album) || strings.EqualFold(c.Album, track.Album)) {
				if albumMatch.ProviderID != "" {
					return Recording{Video: true}
				}
				albumMatch = c
			}
		}
	}
	return Recording{Studio: albumMatch, Video: true}
}

func recordingTitle(title string) string {
	title = strings.TrimSpace(title)
	for _, suffix := range []string{" (official music video)", " (official video)", " [official music video]", " [official video]"} {
		if strings.HasSuffix(strings.ToLower(title), suffix) {
			return strings.TrimSpace(title[:len(title)-len(suffix)])
		}
	}
	return title
}

func findRecording(doc any, id string) (studio domain.Track, kind string, original domain.Track) {
	var walk func(any)
	walk = func(n any) {
		switch v := n.(type) {
		case []any:
			for _, child := range v {
				walk(child)
			}
		case map[string]any:
			if wrapper, ok := v["playlistPanelVideoWrapperRenderer"].(map[string]any); ok {
				primary, _ := wrapper["primaryRenderer"].(map[string]any)
				row, _ := primary["playlistPanelVideoRenderer"].(map[string]any)
				originalRow, _ := radioTrackFromRenderer(row)
				if originalRow.ProviderID != id || recordingKind(row) != musicVideoRecording {
					// In reverse order the requested video can itself be the counterpart.
					for _, other := range counterpartRows(wrapper) {
						candidate, _ := radioTrackFromRenderer(other)
						if candidate.ProviderID == id && recordingKind(other) == musicVideoRecording {
							kind, original = musicVideoRecording, candidate
							if recordingKind(row) == songRecording && videoIDPattern.MatchString(originalRow.ProviderID) {
								studio = originalRow
							}
						}
					}
				} else {
					kind, original = musicVideoRecording, originalRow
					for _, other := range counterpartRows(wrapper) {
						candidate, _ := radioTrackFromRenderer(other)
						if recordingKind(other) == songRecording && candidate.ProviderID != id && videoIDPattern.MatchString(candidate.ProviderID) {
							if studio.ProviderID != "" && studio.ProviderID != candidate.ProviderID {
								studio = domain.Track{}
								break
							}
							studio = candidate
						}
					}
				}
			}
			if row, ok := v["playlistPanelVideoRenderer"].(map[string]any); ok {
				if t, _ := radioTrackFromRenderer(row); t.ProviderID == id && kind == "" {
					kind, original = recordingKind(row), t
				}
			}
			for _, child := range v {
				walk(child)
			}
		}
	}
	walk(doc)
	return
}

func counterpartRows(wrapper map[string]any) []map[string]any {
	entries, _ := wrapper["counterpart"].([]any)
	rows := make([]map[string]any, 0, len(entries))
	for _, entry := range entries {
		item, _ := entry.(map[string]any)
		renderer, _ := item["counterpartRenderer"].(map[string]any)
		if row, ok := renderer["playlistPanelVideoRenderer"].(map[string]any); ok {
			rows = append(rows, row)
		}
	}
	return rows
}
