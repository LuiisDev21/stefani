package music

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// YTMusic is an experimental catalog client for YouTube Music.
//
// Scope, deliberately: it reads public search metadata through InnerTube, the
// same endpoint the web client uses. It does not extract audio streams, does
// not touch DRM, does not use cookies or an account, and does not claim that a
// result can be played inside STEFANI. Playback of these entries stays in the
// official player, opened by the user.
type YTMusic struct {
	http    *http.Client
	baseURL string
	webURL  string
	browse  string

	mu            sync.Mutex
	apiKey        string
	clientVersion string
}

// NewYTMusic builds the client with a bounded HTTP timeout.
func NewYTMusic(timeout time.Duration) *YTMusic {
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	return &YTMusic{
		http:    &http.Client{Timeout: timeout},
		baseURL: "https://music.youtube.com/youtubei/v1/search",
		webURL:  "https://music.youtube.com/",
	}
}

// WithBaseURL overrides the endpoints, for tests against a fake server.
func (y *YTMusic) WithBaseURL(searchURL, webURL string) *YTMusic {
	y.baseURL = searchURL
	y.webURL = webURL
	return y
}

func (y *YTMusic) Name() string { return "YouTube Music (experimental)" }

var (
	apiKeyRe        = regexp.MustCompile(`"INNERTUBE_API_KEY":"([^"]+)"`)
	clientVersionRe = regexp.MustCompile(`"INNERTUBE_CLIENT_VERSION":"([^"]+)"`)
)

// credentials fetches and caches the public web client configuration. The key
// rotates, so it is never hard-coded: a failed request refreshes it once.
func (y *YTMusic) credentials(ctx context.Context) (apiKey, version string, err error) {
	y.mu.Lock()
	defer y.mu.Unlock()
	if y.apiKey != "" {
		return y.apiKey, y.clientVersion, nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, y.webURL, nil)
	if err != nil {
		return "", "", fmt.Errorf("build credential request: %w", err)
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")
	resp, err := y.http.Do(req)
	if err != nil {
		return "", "", fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", "", fmt.Errorf("%w: music.youtube.com answered %d", ErrUnavailable, resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return "", "", fmt.Errorf("%w: read page: %v", ErrUnavailable, err)
	}
	key := apiKeyRe.FindSubmatch(body)
	if key == nil {
		return "", "", fmt.Errorf("%w: InnerTube key not found in page", ErrUnavailable)
	}
	version = "1.20250101.01.00"
	if m := clientVersionRe.FindSubmatch(body); m != nil {
		version = string(m[1])
	}
	y.apiKey = string(key[1])
	y.clientVersion = version
	return y.apiKey, y.clientVersion, nil
}

func (y *YTMusic) invalidateCredentials() {
	y.mu.Lock()
	y.apiKey = ""
	y.mu.Unlock()
}

const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
	"(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

// Search returns metadata hits. Errors are wrapped with ErrUnavailable when the
// upstream contract breaks, so the caller can degrade instead of crashing.
func (y *YTMusic) Search(ctx context.Context, query string, limit int) ([]domain.SearchResult, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, nil
	}
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	results, err := y.searchOnce(ctx, query)
	if err != nil && errors.Is(err, errStaleCredentials) {
		y.invalidateCredentials()
		results, err = y.searchOnce(ctx, query)
	}
	if err != nil {
		return nil, err
	}
	if len(results) > limit {
		results = results[:limit]
	}
	return results, nil
}

var errStaleCredentials = errors.New("stale innertube credentials")

// BrowseDocument reads one public browse page as raw JSON. It uses the same
// anonymous WEB_REMIX credentials as Search and never sends cookies.
func (y *YTMusic) BrowseDocument(ctx context.Context, browseID string) (any, error) {
	browseID = strings.TrimSpace(browseID)
	if browseID == "" {
		return nil, fmt.Errorf("empty browse id")
	}
	browse := y.browse
	if browse == "" {
		base := strings.TrimSuffix(strings.TrimSuffix(y.baseURL, "/"), "/search")
		browse = base + "/browse"
	}
	return y.document(ctx, browse, map[string]any{"browseId": browseID})
}

// SearchDocument reads a general search response as raw JSON. An empty params
// string asks for the general tab instead of the Songs filter.
func (y *YTMusic) SearchDocument(ctx context.Context, query, params string) (any, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, fmt.Errorf("empty search query")
	}
	payload := map[string]any{"query": query}
	if strings.TrimSpace(params) != "" {
		payload["params"] = params
	}
	return y.document(ctx, y.baseURL, payload)
}

func (y *YTMusic) document(ctx context.Context, endpoint string, payload map[string]any) (any, error) {
	for attempt := 0; attempt < 2; attempt++ {
		doc, err := y.documentOnce(ctx, endpoint, payload)
		if err != nil && errors.Is(err, errStaleCredentials) && attempt == 0 {
			y.invalidateCredentials()
			continue
		}
		return doc, err
	}
	return nil, fmt.Errorf("%w: no se pudo refrescar la sesión anónima", ErrUnavailable)
}

func (y *YTMusic) documentOnce(ctx context.Context, endpoint string, payload map[string]any) (any, error) {
	apiKey, version, err := y.credentials(ctx)
	if err != nil {
		return nil, err
	}
	envelope := map[string]any{
		"context": map[string]any{
			"client": map[string]any{
				"clientName":    "WEB_REMIX",
				"clientVersion": version,
				"hl":            "es",
				"gl":            "US",
			},
			"user": map[string]any{"lockedSafetyMode": false},
		},
	}
	for _, key := range []string{"browseId", "query", "params"} {
		if value, ok := payload[key]; ok && value != nil && value != "" {
			envelope[key] = value
		}
	}
	body, err := json.Marshal(envelope)
	if err != nil {
		return nil, fmt.Errorf("encode catalog request: %w", err)
	}
	separator := "?"
	if strings.Contains(endpoint, "?") {
		separator = "&"
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost,
		endpoint+separator+"key="+apiKey+"&prettyPrint=false", bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build catalog request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Origin", "https://music.youtube.com")
	req.Header.Set("Accept-Language", "es-ES,es;q=0.9,en;q=0.8")
	resp, err := y.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden ||
		resp.StatusCode == http.StatusBadRequest {
		return nil, fmt.Errorf("%w: status %d", errStaleCredentials, resp.StatusCode)
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%w: catalog answered %d", ErrUnavailable, resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, fmt.Errorf("%w: read catalog response: %v", ErrUnavailable, err)
	}
	var doc any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%w: catalog response is not JSON: %v", ErrUnavailable, err)
	}
	return doc, nil
}

// songsFilter is the InnerTube search parameter for the "Songs" tab. Without
// it the endpoint answers with the general tab: podcasts, interviews and
// reaction videos whose titles have nothing to do with the song being searched.
const songsFilter = "EgWKAQIIAWoKEAkQBRAKEAMQBA=="

func (y *YTMusic) searchOnce(ctx context.Context, query string) ([]domain.SearchResult, error) {
	return y.searchRequest(ctx, query, true)
}

func (y *YTMusic) searchRequest(ctx context.Context, query string, filtered bool) ([]domain.SearchResult, error) {
	apiKey, version, err := y.credentials(ctx)
	if err != nil {
		return nil, err
	}
	payload := map[string]any{
		"context": map[string]any{
			"client": map[string]any{
				"clientName":    "WEB_REMIX",
				"clientVersion": version,
				"hl":            "en",
				"gl":            "US",
			},
			"user": map[string]any{"lockedSafetyMode": false},
		},
		"query": query,
	}
	if filtered {
		payload["params"] = songsFilter
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("encode search: %w", err)
	}
	url := y.baseURL + "?key=" + apiKey + "&prettyPrint=false"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build search request: %w", err)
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
		return nil, fmt.Errorf("%w: status %d", errStaleCredentials, resp.StatusCode)
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%w: search answered %d", ErrUnavailable, resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, fmt.Errorf("%w: read search response: %v", ErrUnavailable, err)
	}

	var doc any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%w: search response is not JSON: %v", ErrUnavailable, err)
	}
	items := collectSongItems(doc)
	if len(items) == 0 && filtered {
		// If YouTube retires the filter value, fall back to the general tab
		// instead of returning "no results".
		return y.searchRequest(ctx, query, false)
	}
	out := make([]domain.SearchResult, 0, len(items))
	seen := make(map[string]bool, len(items))
	for _, item := range items {
		if item.videoID == "" || seen[item.videoID] {
			continue
		}
		// A row with neither artist nor duration is a card, not a song: without
		// metadata it cannot be matched to lyrics or told apart from a cover.
		if item.artist == "" && item.durationMs == 0 {
			continue
		}
		seen[item.videoID] = true
		out = append(out, domain.SearchResult{
			Track: domain.Track{
				Provider:      domain.ProviderYTMusic,
				ProviderID:    item.videoID,
				RecordingKind: item.kind,
				Title:         item.title,
				Artist:        item.artist,
				Album:         item.album,
				DurationMs:    item.durationMs,
				ArtworkURL:    item.artwork,
				ExternalURL:   "https://music.youtube.com/watch?v=" + item.videoID,
			},
			ProviderName: "YouTube Music",
			Playable:     false,
			Note:         "Catalogo de YouTube Music; la reproduccion en linea no esta disponible en este momento",
		})
	}
	return out, nil
}

type songItem struct {
	kind       string
	videoID    string
	title      string
	artist     string
	album      string
	artwork    string
	durationMs int64
}

// collectSongItems walks the response tree rather than binding exact structs:
// InnerTube reshapes its renderers regularly, and a walk keeps working across
// those changes.
func collectSongItems(node any) []songItem {
	var out []songItem
	index := map[string]int{}
	var walk func(n any)
	walk = func(n any) {
		switch v := n.(type) {
		case map[string]any:
			if pid, ok := v["playlistItemData"].(map[string]any); ok {
				if videoID, ok := pid["videoId"].(string); ok && videoID != "" {
					if item, ok := parseSongNode(v, videoID); ok {
						// The same video appears twice: as the "top result" card,
						// which carries no metadata, and as a row in the list,
						// which carries artist and duration. Keep the richer one.
						if pos, seen := index[videoID]; seen {
							if itemScore(item) > itemScore(out[pos]) {
								out[pos] = item
							}
						} else {
							index[videoID] = len(out)
							out = append(out, item)
						}
					}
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
	return out
}

func parseSongNode(node map[string]any, videoID string) (songItem, bool) {
	columns, _ := node["flexColumns"].([]any)
	texts := make([]string, 0, len(columns))
	for _, col := range columns {
		texts = append(texts, runsText(col))
	}
	item := songItem{videoID: videoID, kind: recordingKind(node)}
	if len(texts) > 0 {
		item.title = strings.TrimSpace(texts[0])
	}
	if len(texts) > 1 {
		item.artist = cleanSubtitle(texts[1])
	}
	if len(texts) > 2 {
		item.album = cleanSubtitle(texts[2])
	}
	if item.title == "" && len(texts) > 1 {
		item.title = strings.TrimSpace(texts[1])
	}
	if item.title == "" {
		return songItem{}, false
	}
	item.artwork = largestThumbnail(node)
	item.durationMs = durationFromNode(node)
	if item.durationMs == 0 {
		// In the Songs tab the duration travels inside the metadata column
		// ("Rick Astley • Album • 3:34"), not in a fixed column.
		for _, value := range texts {
			if ms := lastClock(value); ms > 0 {
				item.durationMs = ms
				break
			}
		}
	}
	return item, true
}

// itemScore ranks two renderers of the same video: artist and duration are the
// fields the matcher needs, so the row that has them wins.
func itemScore(it songItem) int {
	score := 0
	if it.kind != "" {
		score++
	}
	if it.artist != "" {
		score += 2
	}
	if it.album != "" {
		score++
	}
	if it.durationMs > 0 {
		score += 2
	}
	if it.artwork != "" {
		score++
	}
	return score
}

// lastClock reads the trailing "m:ss" segment of a bullet-separated subtitle.
func lastClock(value string) int64 {
	parts := strings.Split(value, " • ")
	for i := len(parts) - 1; i >= 0; i-- {
		if ms, ok := parseClock(parts[i]); ok {
			return ms
		}
	}
	return 0
}

// runsText concatenates every run of text inside a renderer node.
func runsText(node any) string {
	var b strings.Builder
	var walk func(n any)
	walk = func(n any) {
		switch v := n.(type) {
		case map[string]any:
			if text, ok := v["text"].(string); ok {
				b.WriteString(text)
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
	return b.String()
}

// resultKinds are the labels YouTube puts in the second column of a search
// row. They describe the result, they are not the artist.
var resultKinds = map[string]bool{
	"song": true, "video": true, "episode": true, "single": true,
	"album": true, "playlist": true, "artist": true, "podcast": true,
	"profile": true,
}

func cleanSubtitle(s string) string {
	s = strings.TrimSpace(s)
	// Separators between artist, album and duration arrive as bullets.
	if idx := strings.Index(s, " • "); idx > 0 {
		s = s[:idx]
	}
	s = strings.TrimSpace(s)
	lower := strings.ToLower(s)
	if resultKinds[lower] {
		return ""
	}
	// "267K plays" / "1.2M views" are counters, not an album.
	if strings.HasSuffix(lower, " plays") || strings.HasSuffix(lower, " views") {
		return ""
	}
	return s
}

func largestThumbnail(node any) string {
	var best string
	var bestWidth float64
	var walk func(n any)
	walk = func(n any) {
		switch v := n.(type) {
		case map[string]any:
			if thumbs, ok := v["thumbnails"].([]any); ok {
				for _, t := range thumbs {
					m, ok := t.(map[string]any)
					if !ok {
						continue
					}
					url, _ := m["url"].(string)
					width, _ := m["width"].(float64)
					if url != "" && width >= bestWidth {
						best, bestWidth = url, width
					}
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
	return best
}

func durationFromNode(node any) int64 {
	var out int64
	var walk func(n any)
	walk = func(n any) {
		switch v := n.(type) {
		case map[string]any:
			if txt, ok := v["text"].(string); ok && out == 0 {
				if ms, ok := parseClock(txt); ok {
					out = ms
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
	return out
}

// parseClock converts "3:54" or "1:02:33" into milliseconds.
func parseClock(s string) (int64, bool) {
	s = strings.TrimSpace(s)
	if !strings.Contains(s, ":") || len(s) > 8 {
		return 0, false
	}
	parts := strings.Split(s, ":")
	for _, p := range parts {
		if p == "" {
			return 0, false
		}
		if _, err := strconv.Atoi(p); err != nil {
			return 0, false
		}
	}
	var total int64
	for _, p := range parts {
		n, _ := strconv.Atoi(p)
		total = total*60 + int64(n)
	}
	return total * 1000, true
}
