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
	"strings"
	"sync"
	"time"
)

// The visionOS InnerTube client. YouTube serves its progressive audio URLs
// without an n-sig cipher or a PO token, which is why it is the fast path
// before yt-dlp. The values mirror yt-dlp's `visionos` client definition; if
// YouTube changes them, the yt-dlp fallback in YtDlp.Resolve still answers.
const (
	visionOSClientName  = "VISIONOS"
	visionOSClientID    = "101"
	visionOSVersion     = "1.02"
	visionOSDeviceMake  = "Apple"
	visionOSDeviceModel = "RealityDevice17,1"
	visionOSOS          = "visionOS"
	visionOSOSVersion   = "26.5.23O471"
	visionOSUA          = "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
	visitorDataTTL      = 24 * time.Hour
)

// ErrNotPlayable means the video answered but cannot be streamed this way
// (age-restricted, Premium-only, unavailable in the region, removed).
var ErrNotPlayable = errors.New("el video no está disponible en este cliente")

var visitorDataRE = regexp.MustCompile(`"VISITOR_DATA":"([^"]+)"`)

type audioFormat struct {
	Itag int    `json:"itag"`
	URL  string `json:"url"`
}

// Player resolves audio stream URLs straight from InnerTube.
type Player struct {
	http      *http.Client
	playerURL string
	webURL    string
	now       func() time.Time

	mu          sync.Mutex
	visitorData string
	visitorAt   time.Time
}

// NewPlayer builds the client. A nil http.Client gets a bounded one.
func NewPlayer(httpClient *http.Client) *Player {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 10 * time.Second}
	}
	return &Player{
		http:      httpClient,
		playerURL: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
		webURL:    "https://www.youtube.com/",
		now:       time.Now,
	}
}

// Resolve returns a googlevideo audio URL for the video.
func (p *Player) Resolve(ctx context.Context, videoID string) (StreamURL, error) {
	videoID = strings.TrimSpace(videoID)
	if !videoIDPattern.MatchString(videoID) {
		return StreamURL{}, fmt.Errorf("%w: identificador invalido", ErrStreamResolve)
	}
	visitor, err := p.visitor(ctx)
	if err != nil {
		return StreamURL{}, err
	}
	body, err := json.Marshal(map[string]any{
		"context": map[string]any{"client": map[string]any{
			"clientName": visionOSClientName, "clientVersion": visionOSVersion,
			"deviceMake": visionOSDeviceMake, "deviceModel": visionOSDeviceModel,
			"userAgent": visionOSUA, "osName": visionOSOS, "osVersion": visionOSOSVersion,
			"hl": "en", "gl": "US", "visitorData": visitor,
		}},
		"videoId": videoID, "contentCheckOk": true, "racyCheckOk": true,
	})
	if err != nil {
		return StreamURL{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.playerURL, bytes.NewReader(body))
	if err != nil {
		return StreamURL{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", visionOSUA)
	req.Header.Set("X-YouTube-Client-Name", visionOSClientID)
	req.Header.Set("X-YouTube-Client-Version", visionOSVersion)
	req.Header.Set("X-Goog-Visitor-Id", visitor)
	req.Header.Set("Origin", "https://www.youtube.com")
	res, err := p.http.Do(req)
	if err != nil {
		return StreamURL{}, fmt.Errorf("%w: %v", ErrStreamResolve, err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return StreamURL{}, fmt.Errorf("%w: InnerTube HTTP %d", ErrStreamResolve, res.StatusCode)
	}
	var payload struct {
		Playability struct {
			Status string `json:"status"`
		} `json:"playabilityStatus"`
		Streaming struct {
			Formats []audioFormat `json:"adaptiveFormats"`
		} `json:"streamingData"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 8<<20)).Decode(&payload); err != nil {
		return StreamURL{}, fmt.Errorf("%w: respuesta ilegible de InnerTube", ErrStreamResolve)
	}
	if payload.Playability.Status != "OK" {
		return StreamURL{}, fmt.Errorf("%w: %s", ErrNotPlayable, payload.Playability.Status)
	}
	raw := pickAudioURL(payload.Streaming.Formats)
	if raw == "" {
		return StreamURL{}, fmt.Errorf("%w: el cliente no devolvió una URL de audio", ErrNotPlayable)
	}
	expiresAt, err := validateStreamURL(raw)
	if err != nil {
		return StreamURL{}, err
	}
	if expiresAt.IsZero() {
		expiresAt = p.now().Add(4 * time.Hour)
	}
	return StreamURL{URL: raw, ExpiresAt: expiresAt, VideoID: videoID}, nil
}

// pickAudioURL chooses the most compatible plain audio format: AAC-LC (140),
// then HE-AAC (139), then Opus (251). Android WebView's HTMLAudioElement cannot
// decode the WebM/Opus stream even though desktop browsers can; AAC in MP4 is
// the safe direct-stream format on every target. A format without a url
// (cipher only) is skipped.
func pickAudioURL(formats []audioFormat) string {
	for _, want := range []int{140, 139, 251} {
		for _, f := range formats {
			if f.Itag == want && strings.HasPrefix(f.URL, "https://") {
				return f.URL
			}
		}
	}
	return ""
}

// visitor returns the visitor data, scraping the YouTube home page when the
// cached value is missing or older than a day.
func (p *Player) visitor(ctx context.Context) (string, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.visitorData != "" && p.now().Sub(p.visitorAt) < visitorDataTTL {
		return p.visitorData, nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.webURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", visionOSUA)
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")
	res, err := p.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("%w: no se pudo leer youtube.com", ErrStreamResolve)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return "", fmt.Errorf("%w: youtube.com HTTP %d", ErrStreamResolve, res.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 2<<20))
	if err != nil {
		return "", fmt.Errorf("%w: leer youtube.com", ErrStreamResolve)
	}
	match := visitorDataRE.FindSubmatch(body)
	if match == nil {
		return "", fmt.Errorf("%w: sin VISITOR_DATA", ErrStreamResolve)
	}
	p.visitorData = string(match[1])
	p.visitorAt = p.now()
	return p.visitorData, nil
}
