package music

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// RadioProvider is implemented by catalogs that can answer a song's radio
// (similar songs for when the queue ends).
type RadioProvider interface {
	Radio(ctx context.Context, videoID string, limit int) ([]domain.Track, error)
}

// Radio returns similar songs to keep a queue going, fetched from YouTube
// Music's song radio (the RDAMVM playlist of the seed video).
func (s *Service) Radio(ctx context.Context, seed domain.Track, limit int) ([]domain.Track, error) {
	if s.yt == nil || !s.ytOn() {
		return nil, ErrUnavailable
	}
	if seed.Provider != domain.ProviderYTMusic || strings.TrimSpace(seed.ProviderID) == "" ||
		strings.HasPrefix(seed.ProviderID, "na:") {
		return nil, ErrUnavailable
	}
	radio, ok := s.yt.(RadioProvider)
	if !ok {
		return nil, ErrUnavailable
	}
	tracks, err := radio.Radio(ctx, seed.ProviderID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Track, 0, len(tracks))
	for _, track := range tracks {
		if track.ProviderID == seed.ProviderID {
			continue
		}
		out = append(out, track)
	}
	return out, nil
}

// Radio asks InnerTube's next endpoint for the song's radio. The response is
// a playlistPanelRenderer; its rows arrive directly and in continuation pages.
func (y *YTMusic) Radio(ctx context.Context, videoID string, limit int) ([]domain.Track, error) {
	videoID = strings.TrimSpace(videoID)
	if videoID == "" {
		return nil, fmt.Errorf("empty video id")
	}
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	tracks, err := y.radioOnce(ctx, videoID, limit)
	if err != nil && err == errStaleCredentials {
		y.invalidateCredentials()
		tracks, err = y.radioOnce(ctx, videoID, limit)
	}
	if err != nil {
		return nil, err
	}
	return tracks, nil
}

func (y *YTMusic) radioOnce(ctx context.Context, videoID string, limit int) ([]domain.Track, error) {
	doc, err := y.watchNext(ctx, map[string]any{
		"playlistId":                    "RDAMVM" + videoID,
		"params":                        "wAEB8gECeAE%3D",
		"enablePersistentPlaylistPanel": true,
		"isAudioOnly":                   true,
		"tunerSettingValue":             "AUTOMIX_SETTING_NORMAL",
	})
	if err != nil {
		return nil, err
	}
	return parseRadioDocument(doc, limit), nil
}

func (y *YTMusic) watchNext(ctx context.Context, payload map[string]any) (any, error) {
	apiKey, version, err := y.credentials(ctx)
	if err != nil {
		return nil, err
	}
	base := strings.TrimSuffix(y.baseURL, "/search")
	if base == y.baseURL {
		base = strings.TrimSuffix(strings.TrimSuffix(y.baseURL, "/"), "/search")
	}
	nextURL := base + "/next?key=" + apiKey + "&prettyPrint=false"
	payload["context"] = map[string]any{"client": map[string]any{"clientName": "WEB_REMIX", "clientVersion": version, "hl": "en", "gl": "US"}}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("encode radio: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, nextURL, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build radio request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Origin", "https://music.youtube.com")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")
	resp, err := y.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden ||
		resp.StatusCode == http.StatusBadRequest {
		return nil, errStaleCredentials
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%w: radio answered %d", ErrUnavailable, resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, fmt.Errorf("%w: read radio response: %v", ErrUnavailable, err)
	}
	var doc any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%w: radio response is not JSON: %v", ErrUnavailable, err)
	}
	return doc, nil
}

type radioEntry struct {
	track domain.Track
	video bool
}

// addRadioWrapper resolves the pair InnerTube puts around Premium radio rows:
// the primary renderer can be the music video while its counterpart is the
// official song. Prefer the song so a radio never plays the video by accident,
// and keep the wrapper order while walking maps (Go randomizes map iteration).
func addRadioWrapper(wrapper map[string]any, rows *[]radioEntry, seen map[string]bool, limit int) {
	candidates := make([]map[string]any, 0, 2)
	if primary, ok := wrapper["primaryRenderer"].(map[string]any); ok {
		if renderer, ok := primary["playlistPanelVideoRenderer"].(map[string]any); ok {
			candidates = append(candidates, renderer)
		}
	}
	if counterparts, ok := wrapper["counterpart"].([]any); ok {
		for _, item := range counterparts {
			entry, ok := item.(map[string]any)
			if !ok {
				continue
			}
			renderer, ok := entry["counterpartRenderer"].(map[string]any)
			if !ok {
				continue
			}
			if video, ok := renderer["playlistPanelVideoRenderer"].(map[string]any); ok {
				candidates = append(candidates, video)
			}
		}
	}
	if len(candidates) == 0 {
		return
	}
	chosen := candidates[0]
	for _, candidate := range candidates {
		if !rendererIsVideo(candidate) {
			chosen = candidate
			break
		}
	}
	track, ok := radioTrackFromRenderer(chosen)
	if !ok || seen[track.ProviderID] || len(*rows) >= limit*2 {
		return
	}
	seen[track.ProviderID] = true
	*rows = append(*rows, radioEntry{track: track, video: rendererIsVideo(chosen)})
}

func parseRadioDocument(doc any, limit int) []domain.Track {
	type row = radioEntry
	rows := make([]row, 0, limit)
	seen := map[string]bool{}
	var walk func(any)
	walk = func(n any) {
		if len(rows) >= limit*2 {
			return
		}
		switch v := n.(type) {
		case map[string]any:
			if wrapper, ok := v["playlistPanelVideoWrapperRenderer"].(map[string]any); ok {
				addRadioWrapper(wrapper, &rows, seen, limit)
				return
			}
			if renderer, ok := v["playlistPanelVideoRenderer"].(map[string]any); ok {
				if track, ok := radioTrackFromRenderer(renderer); ok && !seen[track.ProviderID] {
					seen[track.ProviderID] = true
					rows = append(rows, row{track: track, video: rendererIsVideo(renderer)})
				}
				return
			}
			for _, child := range v {
				walk(child)
			}
		case []any:
			for _, child := range v {
				walk(child)
			}
		}
	}
	walk(doc)
	hasSong := false
	for _, item := range rows {
		if !item.video {
			hasSong = true
			break
		}
	}
	out := make([]domain.Track, 0, limit)
	for _, item := range rows {
		if hasSong && item.video {
			continue
		}
		out = append(out, item.track)
		if len(out) >= limit {
			break
		}
	}
	return out
}

func radioTrackFromRenderer(renderer map[string]any) (domain.Track, bool) {
	videoID, _ := renderer["videoId"].(string)
	if videoID == "" {
		if endpoint, ok := renderer["navigationEndpoint"].(map[string]any); ok {
			if watch, ok := endpoint["watchEndpoint"].(map[string]any); ok {
				videoID, _ = watch["videoId"].(string)
			}
		}
	}
	title := strings.TrimSpace(runsText(renderer["title"]))
	if videoID == "" || title == "" {
		return domain.Track{}, false
	}
	parts := runsParts(renderer["longBylineText"])
	if len(parts) == 0 {
		parts = runsParts(renderer["shortBylineText"])
	}
	clean := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" && part != "•" {
			clean = append(clean, part)
		}
	}
	artist, album := "", ""
	if len(clean) > 0 {
		artist = clean[0]
	}
	if len(clean) > 1 {
		album = clean[1]
	}
	durationMs := int64(0)
	if clockText := runsText(renderer["lengthText"]); clockText != "" {
		if ms, ok := parseClock(clockText); ok {
			durationMs = ms
		}
	}
	return domain.Track{
		Provider:    domain.ProviderYTMusic,
		ProviderID:  videoID,
		Title:       title,
		Artist:      artist,
		Album:       album,
		DurationMs:  durationMs,
		ArtworkURL:  thumbnailURL(renderer["thumbnail"]),
		ExternalURL: "https://music.youtube.com/watch?v=" + videoID,
	}, true
}

func runsParts(node any) []string {
	payload, ok := node.(map[string]any)
	if !ok {
		return nil
	}
	runs, ok := payload["runs"].([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(runs))
	for _, item := range runs {
		run, ok := item.(map[string]any)
		if !ok {
			continue
		}
		if text, ok := run["text"].(string); ok {
			out = append(out, text)
		}
	}
	return out
}

func thumbnailURL(node any) string {
	payload, ok := node.(map[string]any)
	if !ok {
		return ""
	}
	list, ok := payload["thumbnails"].([]any)
	if !ok {
		return ""
	}
	url := ""
	for _, item := range list {
		if thumb, ok := item.(map[string]any); ok {
			if value, ok := thumb["url"].(string); ok && value != "" {
				url = value
			}
		}
	}
	return url
}

func rendererIsVideo(renderer map[string]any) bool {
	kind := recordingKind(renderer)
	return kind != "" && kind != songRecording
}

func recordingKind(renderer map[string]any) string {
	endpoint, _ := renderer["navigationEndpoint"].(map[string]any)
	watch, _ := endpoint["watchEndpoint"].(map[string]any)
	supported, _ := watch["watchEndpointMusicSupportedConfigs"].(map[string]any)
	config, _ := supported["watchEndpointMusicConfig"].(map[string]any)
	kind, _ := config["musicVideoType"].(string)
	return kind
}
