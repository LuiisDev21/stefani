// Package ytaccount reads the YouTube Music session that lives in the app's
// WebView2 profile and uses it to read the signed-in account.
//
// The session is the WebView's own: the user signs in once in the login window,
// the profile keeps the cookies, and this package decrypts them with DPAPI to
// sign InnerTube requests. Nothing is copied into SQLite, config files or logs.
package ytaccount

import (
	"bytes"
	"context"
	"crypto/sha1"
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
	"github.com/LuiisDev21/stefani/internal/secret"
)

// Errors the UI can tell apart.
var (
	ErrNotSignedIn = errors.New("no hay una sesión de YouTube Music")
	ErrLocked      = errors.New("el perfil está en uso por la ventana de inicio de sesión")
	ErrUnavailable = errors.New("YouTube Music no respondió")
)

const (
	origin    = "https://music.youtube.com"
	userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
		"(KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0"
)

// Account is what the app shows about the signed-in user.
type Account struct {
	Name      string
	Email     string
	Avatar    string
	Playlists int
}

// Playlist is one entry of the account's library.
type Playlist struct {
	ID       string
	Title    string
	Subtitle string
	Cover    string
}

// Client reads the profile and talks to InnerTube with its cookies.
type Client struct {
	profiles     []string
	http         *http.Client
	origin       string
	webURL       string
	cookies      func() ([]cookie, error)
	sessionStore secret.Store

	mu        sync.Mutex
	version   string
	versionAt time.Time
}

// New points the client at the WebView2 profiles that may hold the session, in
// the order they are read. More than one lets a session written by the separate
// login process keep working after the login moved into the main window.
func New(profiles ...string) *Client {
	c := &Client{
		profiles: profiles,
		http:     &http.Client{Timeout: 30 * time.Second},
		origin:   origin,
		webURL:   origin + "/",
	}
	c.cookies = func() ([]cookie, error) {
		last := error(ErrNotSignedIn)
		var fallback []cookie
		for _, profile := range c.profiles {
			rows, err := readCookies(profile)
			if err == nil && len(rows) > 0 {
				// Prefer a profile that actually carries the session cookie;
				// a logged-out visitor jar must not hide another profile's
				// valid session.
				if findOn(rows, "SAPISID", "youtube.com") != "" {
					return rows, nil
				}
				if fallback == nil {
					fallback = rows
				}
			}
			if err != nil {
				last = err
			}
		}
		if fallback != nil {
			return fallback, nil
		}
		return nil, last
	}
	return c
}

// Available reports whether a profile or an injected session exists at all,
// without touching the DB.
func (c *Client) Available() bool {
	if c.sessionStore != nil {
		_, err := c.sessionStore.Get(sessionKey)
		return err == nil
	}
	for _, profile := range c.profiles {
		if profileExists(profile) {
			return true
		}
	}
	return false
}

var clientVersionRe = regexp.MustCompile(`"INNERTUBE_CLIENT_VERSION":"([^"]+)"`)

// clientVersion must be current: an old value makes InnerTube answer as an
// anonymous client even with valid cookies. The signed-in page does not inline
// ytcfg, so this asks anonymously.
func (c *Client) clientVersion(ctx context.Context) (string, error) {
	c.mu.Lock()
	if c.version != "" && time.Since(c.versionAt) < 6*time.Hour {
		version := c.version
		c.mu.Unlock()
		return version, nil
	}
	c.mu.Unlock()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.webURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")
	res, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 8<<20))
	if err != nil {
		return "", fmt.Errorf("%w: leer la página: %v", ErrUnavailable, err)
	}
	match := clientVersionRe.FindSubmatch(body)
	if match == nil {
		return "", fmt.Errorf("%w: no encontré la versión del cliente", ErrUnavailable)
	}
	version := string(match[1])
	c.mu.Lock()
	c.version = version
	c.versionAt = time.Now()
	c.mu.Unlock()
	return version, nil
}

func (c *Client) call(ctx context.Context, path string, payload map[string]any) (map[string]any, error) {
	jar, err := c.cookies()
	if err != nil {
		return nil, err
	}
	auth, ok := authHeader(jar, c.origin, time.Now())
	if !ok {
		return nil, ErrNotSignedIn
	}
	version, err := c.clientVersion(ctx)
	if err != nil {
		return nil, err
	}

	body, err := json.Marshal(map[string]any{
		"context": map[string]any{
			"client": map[string]any{
				"clientName":    "WEB_REMIX",
				"clientVersion": version,
				"hl":            "es",
				"gl":            "US",
			},
		},
		"payload": payload,
	})
	if err != nil {
		return nil, err
	}
	// Flatten the payload into the envelope.
	var envelope map[string]any
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, err
	}
	delete(envelope, "payload")
	for key, value := range payload {
		envelope[key] = value
	}
	body, err = json.Marshal(envelope)
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.origin+"/youtubei/v1/"+path+"?prettyPrint=false", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Goog-AuthUser", "0")
	req.Header.Set("X-Origin", c.origin)
	req.Header.Set("Cookie", cookieHeader(jar))
	req.Header.Set("Authorization", auth)
	req.Header.Set("User-Agent", userAgent)
	res, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrUnavailable, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 16<<20))
	if err != nil {
		return nil, fmt.Errorf("%w: leer la respuesta: %v", ErrUnavailable, err)
	}
	if res.StatusCode == http.StatusUnauthorized {
		return nil, fmt.Errorf("%w: HTTP 401", ErrRevoked)
	}
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%w: HTTP %d", ErrUnavailable, res.StatusCode)
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("%w: respuesta ilegible", ErrUnavailable)
	}
	return out, nil
}

// HasSessionCookie reports whether the profile carries a first-party YouTube
// SAPISID cookie. The sign-in window writes it only after the Google flow lands
// on YouTube Music; reading it is cheap, so the login watcher polls this before
// asking InnerTube to prove the session.
func (c *Client) HasSessionCookie() bool {
	jar, err := c.cookies()
	if err != nil {
		return false
	}
	return findOn(jar, "SAPISID", "youtube.com") != ""
}

// SignedIn asks InnerTube for the account menu; the name is the proof that the
// cookies are accepted.
func (c *Client) SignedIn(ctx context.Context) (Account, error) {
	res, err := c.call(ctx, "account/account_menu", map[string]any{})
	if err != nil {
		return Account{}, err
	}
	header := dig(res, "actions", 0, "openPopupAction", "popup", "multiPageMenuRenderer", "header", "activeAccountHeaderRenderer")
	name := runsText(dig(header, "accountName"))
	if name == "" {
		return Account{}, ErrNotSignedIn
	}
	email := runsText(dig(header, "email"))
	if email == "" {
		email = runsText(dig(header, "channelHandle"))
	}
	return Account{Name: name, Email: email, Avatar: avatar(header)}, nil
}

// Playlists reads the playlists saved in the account's library.
func (c *Client) Playlists(ctx context.Context) ([]Playlist, error) {
	res, err := c.call(ctx, "browse", map[string]any{"browseId": "FEmusic_liked_playlists"})
	if err != nil {
		return nil, err
	}
	items, _ := dig(res, "contents", "singleColumnBrowseResultsRenderer", "tabs", 0,
		"tabRenderer", "content", "sectionListRenderer", "contents", 0, "gridRenderer", "items").([]any)

	out := make([]Playlist, 0, len(items))
	for _, item := range items {
		row, _ := dig(item, "musicTwoRowItemRenderer").(map[string]any)
		if row == nil {
			continue
		}
		id := strings.TrimPrefix(browseID(row), "VL")
		// LM (liked music) and SE (saved episodes) are auto-generated shelves,
		// not playlists the user can import as a list.
		if id == "" || id == "LM" || id == "SE" {
			continue
		}
		out = append(out, Playlist{
			ID:       id,
			Title:    runsText(row["title"]),
			Subtitle: runsJoin(row["subtitle"]),
			Cover:    thumbnail(row),
		})
	}
	return out, nil
}

// avatar picks the largest picture from the account header.
func avatar(header any) string {
	list, _ := dig(header, "accountPhoto", "thumbnails").([]any)
	if len(list) == 0 {
		return ""
	}
	last, _ := list[len(list)-1].(map[string]any)
	url, _ := last["url"].(string)
	return url
}

// NetscapeCookies renders the profile's cookies as the Netscape cookie file
// yt-dlp reads. It is meant for a short-lived temp file removed right after
// the call.
func (c *Client) NetscapeCookies() (string, bool) {
	jar, err := c.cookies()
	if err != nil || len(jar) == 0 {
		return "", false
	}
	var b strings.Builder
	b.WriteString("# Netscape HTTP Cookie File\n")
	written := 0
	for _, ck := range jar {
		if ck.name == "" || ck.host == "" {
			continue
		}
		sub := "FALSE"
		if strings.HasPrefix(ck.host, ".") {
			sub = "TRUE"
		}
		secure := "FALSE"
		if ck.secure {
			secure = "TRUE"
		}
		path := ck.path
		if path == "" {
			path = "/"
		}
		fmt.Fprintf(&b, "%s\t%s\t%s\t%s\t0\t%s\t%s\n", ck.host, sub, path, secure, ck.name, ck.value)
		written++
	}
	if written == 0 {
		return "", false
	}
	return b.String(), true
}

// cookieHeader sends only the YouTube/Google cookies, deduplicated by name and
// with the .youtube.com copies first: the .google.com duplicates carry the same
// names and make the server sign with the wrong SAPISID.
func cookieHeader(jar []cookie) string {
	seen := map[string]bool{}
	parts := make([]string, 0, len(jar))
	for _, domain := range []string{"youtube.com", "google.com"} {
		for _, c := range jar {
			host := strings.TrimPrefix(c.host, ".")
			if !strings.HasSuffix(host, domain) || seen[c.name] {
				continue
			}
			seen[c.name] = true
			parts = append(parts, c.name+"="+c.value)
		}
	}
	return strings.Join(parts, "; ")
}

// authHeader builds the SAPISIDHASH authorization as the YouTube web client
// sends it: one hash per first-party SAPISID cookie the session carries.
func authHeader(jar []cookie, origin string, now time.Time) (string, bool) {
	ts := now.Unix()
	schemes := []struct{ scheme, name string }{
		{"SAPISIDHASH", "SAPISID"},
		{"SAPISID1PHASH", "__Secure-1PAPISID"},
		{"SAPISID3PHASH", "__Secure-3PAPISID"},
	}
	parts := make([]string, 0, 3)
	for _, s := range schemes {
		value := findOn(jar, s.name, "youtube.com")
		if value == "" {
			continue
		}
		sum := sha1.Sum([]byte(fmt.Sprintf("%d %s %s", ts, value, origin)))
		parts = append(parts, fmt.Sprintf("%s %d_%x", s.scheme, ts, sum))
	}
	if len(parts) == 0 {
		return "", false
	}
	return strings.Join(parts, " "), true
}

// findOn returns the value of a cookie for a domain, ignoring the leading dot.
func findOn(jar []cookie, name, domain string) string {
	for _, c := range jar {
		host := strings.TrimPrefix(c.host, ".")
		if c.name == name && strings.HasSuffix(host, domain) {
			return c.value
		}
	}
	return ""
}

func browseID(row map[string]any) string {
	if id, ok := dig(row, "navigationEndpoint", "browseEndpoint", "browseId").(string); ok {
		return id
	}
	if id, ok := dig(row, "navigationEndpoint", "watchEndpoint", "playlistId").(string); ok {
		return id
	}
	return ""
}

// thumbnail reads the artwork of a card or of a page header; each keeps the
// image under a different key.
func thumbnail(row map[string]any) string {
	if url := thumbFrom(row, "thumbnailRenderer", "musicThumbnailRenderer", "thumbnail", "thumbnails"); url != "" {
		return url
	}
	return rowThumbnail(row)
}

func dig(value any, path ...any) any {
	cur := value
	for _, step := range path {
		switch key := step.(type) {
		case string:
			m, ok := cur.(map[string]any)
			if !ok {
				return nil
			}
			cur = m[key]
		case int:
			s, ok := cur.([]any)
			if !ok || key >= len(s) {
				return nil
			}
			cur = s[key]
		}
	}
	return cur
}

func runsText(value any) string {
	return runsJoin(value)
}

func runsJoin(value any) string {
	m, ok := value.(map[string]any)
	if !ok {
		return ""
	}
	runs, ok := m["runs"].([]any)
	if !ok {
		return ""
	}
	parts := make([]string, 0, len(runs))
	for _, run := range runs {
		if text, ok := run.(map[string]any)["text"].(string); ok {
			parts = append(parts, text)
		}
	}
	return strings.TrimSpace(strings.Join(parts, ""))
}

const accountPlaylistLimit = 1000

// PlaylistTracks reads a playlist with the signed-in session. Unlike the
// anonymous catalog, this resolves the private lists of the user's library and
// keeps the songs YouTube will not serve, flagged as unavailable. InnerTube
// returns only the first ~100 rows per browse response, so this follows the
// continuation tokens until the playlist ends or the safety cap is reached.
func (c *Client) PlaylistTracks(ctx context.Context, playlistID string) ([]domain.Track, error) {
	id := strings.TrimPrefix(strings.TrimSpace(playlistID), "VL")
	if id == "" {
		return nil, fmt.Errorf("empty playlist id")
	}
	// Albums are browsed by their own id; playlists need the VL prefix.
	browse := "VL" + id
	if strings.HasPrefix(id, "MPRE") {
		browse = id
	}
	res, err := c.call(ctx, "browse", map[string]any{"browseId": browse})
	if err != nil {
		return nil, err
	}
	out := make([]domain.Track, 0, 100)
	out = appendPlaylistRows(out, res)
	seenTokens := map[string]bool{}
	for token := nextPlaylistToken(res); token != "" && len(out) < accountPlaylistLimit; token = nextPlaylistToken(res) {
		if seenTokens[token] {
			break
		}
		seenTokens[token] = true
		res, err = c.call(ctx, "browse", map[string]any{"continuation": token})
		if err != nil {
			// Do not silently return only the first page: the caller would
			// import ~100 tracks and the user would think the rest vanished.
			return nil, fmt.Errorf("playlist continuation: %w", err)
		}
		out = appendPlaylistRows(out, res)
	}
	return out, nil
}

func appendPlaylistRows(out []domain.Track, res map[string]any) []domain.Track {
	for _, row := range collectPlaylistRows(res) {
		if len(out) >= accountPlaylistLimit {
			break
		}
		track, ok := playlistTrack(row)
		if !ok {
			continue
		}
		// A playlist is a sequence: the same song can legitimately appear
		// twice, and dropping duplicates would make the imported list shorter
		// than the one YouTube Music shows. SaveTrack dedupes the track row
		// itself; AddToPlaylist keeps every position.
		out = append(out, track)
	}
	return out
}

// nextPlaylistToken finds the continuation token of the next page. InnerTube
// has used continuationCommand in recent browse responses and
// nextContinuationData in older ones; walk the tree so either shape works.
func nextPlaylistToken(node any) string {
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
			if next, ok := v["nextContinuationData"].(map[string]any); ok {
				if value, ok := next["continuation"].(string); ok && value != "" {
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

// collectPlaylistRows walks the response tree instead of binding the exact
// renderer path: YouTube moves sections around and the song rows stay the same.
func collectPlaylistRows(node any) []map[string]any {
	var out []map[string]any
	var walk func(n any)
	walk = func(n any) {
		switch v := n.(type) {
		case map[string]any:
			if row, ok := v["musicResponsiveListItemRenderer"].(map[string]any); ok {
				out = append(out, row)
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

// playlistTrack turns one row into a track. A row without a video id is a song
// YouTube will not serve here (removed, private or blocked in the region); it
// still comes back so the list keeps its shape and the row can be greyed out.
func playlistTrack(row map[string]any) (domain.Track, bool) {
	title := rowText(row, 0)
	if title == "" {
		return domain.Track{}, false
	}
	videoID, _ := dig(row, "playlistItemData", "videoId").(string)
	artist, album, duration := splitSubtitle(rowText(row, 1))
	if duration == 0 {
		// Video rows carry the length in the fixed column, not in the subtitle.
		duration = rowDuration(row)
	}
	track := domain.Track{
		Provider:   domain.ProviderYTMusic,
		ProviderID: videoID,
		Title:      title,
		Artist:     artist,
		Album:      album,
		DurationMs: duration,
		ArtworkURL: rowThumbnail(row),
	}
	if videoID != "" {
		track.ExternalURL = "https://music.youtube.com/watch?v=" + videoID
	}
	return track, true
}

func rowText(row map[string]any, column int) string {
	text, _ := dig(row, "flexColumns", column, "musicResponsiveListItemFlexColumnRenderer", "text").(map[string]any)
	return runsJoin(text)
}

func rowDuration(row map[string]any) int64 {
	text, _ := dig(row, "fixedColumns", 0, "musicResponsiveListItemFixedColumnRenderer", "text").(map[string]any)
	if ms, ok := parseClock(runsJoin(text)); ok {
		return ms
	}
	return 0
}

func rowThumbnail(row map[string]any) string {
	return thumbFrom(row, "thumbnail", "musicThumbnailRenderer", "thumbnail", "thumbnails")
}

// thumbFrom takes the last size, which is the largest the API returns.
func thumbFrom(row map[string]any, path ...any) string {
	list, _ := dig(row, path...).([]any)
	if len(list) == 0 {
		return ""
	}
	last, _ := list[len(list)-1].(map[string]any)
	url, _ := last["url"].(string)
	return url
}

// splitSubtitle reads the "Artist • Album • 3:45" line. The duration is the
// last segment only when it looks like one.
func splitSubtitle(subtitle string) (artist, album string, durationMs int64) {
	parts := strings.Split(subtitle, " • ")
	if len(parts) == 0 {
		return "", "", 0
	}
	if ms, ok := parseClock(parts[len(parts)-1]); ok {
		durationMs = ms
		parts = parts[:len(parts)-1]
	}
	if len(parts) > 0 {
		artist = strings.TrimSpace(parts[0])
	}
	if len(parts) > 1 {
		album = strings.TrimSpace(parts[1])
	}
	return artist, album, durationMs
}

func parseClock(text string) (int64, bool) {
	parts := strings.Split(strings.TrimSpace(text), ":")
	if len(parts) < 2 || len(parts) > 3 {
		return 0, false
	}
	var total int64
	for _, part := range parts {
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 {
			return 0, false
		}
		total = total*60 + int64(n)
	}
	return total * 1000, true
}
