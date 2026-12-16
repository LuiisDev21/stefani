package music

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// browsePages walks InnerTube continuations: one browse answer only carries
// the first ~100 rows of a playlist. The next page token travels in
// continuationItemRenderer, and each page keeps the same row shape.
func (y *YTMusic) browsePages(ctx context.Context, playlistID string, limit int) ([]domain.Track, error) {
	apiKey, version, err := y.credentials(ctx)
	if err != nil {
		return nil, err
	}
	browse := y.browse
	if browse == "" {
		browse = browseURL
	}
	url := browse + "?key=" + apiKey + "&prettyPrint=false"
	out := make([]domain.Track, 0, 100)
	seen := map[string]bool{}
	seenTokens := map[string]bool{}
	token := ""
	for len(out) < limit {
		payload := map[string]any{
			"context": map[string]any{
				"client": map[string]any{
					"clientName":    "WEB_REMIX",
					"clientVersion": version,
					"hl":            "en",
					"gl":            "US",
				},
			},
		}
		if token == "" {
			payload["browseId"] = "VL" + playlistID
		} else {
			payload["continuation"] = token
		}
		doc, err := y.browsePage(ctx, url, payload)
		if err != nil {
			if len(out) > 0 && err != errStaleCredentials {
				break
			}
			return nil, err
		}
		for _, item := range collectSongItems(doc) {
			if item.videoID == "" || seen[item.videoID] {
				continue
			}
			seen[item.videoID] = true
			out = append(out, domain.Track{
				Provider:    domain.ProviderYTMusic,
				ProviderID:  item.videoID,
				Title:       item.title,
				Artist:      item.artist,
				Album:       item.album,
				DurationMs:  item.durationMs,
				ArtworkURL:  item.artwork,
				ExternalURL: "https://music.youtube.com/watch?v=" + item.videoID,
			})
			if len(out) >= limit {
				break
			}
		}
		next := findContinuationToken(doc)
		if next == "" || seenTokens[next] {
			break
		}
		seenTokens[next] = true
		token = next
	}
	return out, nil
}

func (y *YTMusic) browsePage(ctx context.Context, url string, payload map[string]any) (any, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("encode browse: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build browse request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Origin", "https://music.youtube.com")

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
		return nil, fmt.Errorf("%w: browse answered %d", ErrUnavailable, resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, fmt.Errorf("%w: read browse response: %v", ErrUnavailable, err)
	}
	var doc any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%w: browse response is not JSON: %v", ErrUnavailable, err)
	}
	return doc, nil
}

// findContinuationToken looks for the next-page command anywhere in a browse
// response: pages carry it in continuationItemRenderer or in the shelf footer.
func findContinuationToken(node any) string {
	var token string
	var walk func(any)
	walk = func(n any) {
		if token != "" {
			return
		}
		switch v := n.(type) {
		case map[string]any:
			if command, ok := v["continuationCommand"].(map[string]any); ok {
				if value, ok := command["token"].(string); ok && value != "" {
					token = value
					return
				}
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
	walk(node)
	return token
}
