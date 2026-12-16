// Package translator translates lyric lines with no AI provider: Unison's
// translate endpoint first (one request answers every line), then Google
// Translate's keyless gtx endpoint, with the Chrome dictionary client as the
// fallback when gtx rate-limits. It caches nothing: the caller owns the cache.
package translator

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	unisonEndpoint  = "https://unison.betterlyrics.org/translate"
	googleGTX       = "https://translate.googleapis.com/translate_a/single"
	googleDict      = "https://clients5.google.com/translate_a/single"
	clientGTX       = "gtx"
	clientChrome    = "dict-chrome-ex"
	batchSeparator  = "\n\n;\n\n"
	maxResponseBody = 4 << 20
	userAgent       = "STEFANI/0.1 (desktop lyrics translator; +https://github.com/LuiisDev21/stefani)"
)

type googleEndpoint struct {
	url    string
	client string
}

// Client translates line batches. Zero value is not valid: use New.
type Client struct {
	http       *http.Client
	unison     string
	googleURLs []googleEndpoint
}

// New builds the client with the public endpoints.
func New(httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &Client{
		http:   httpClient,
		unison: unisonEndpoint,
		googleURLs: []googleEndpoint{
			{googleGTX, clientGTX},
			{googleDict, clientChrome},
		},
	}
}

// WithEndpoints points the client at other servers (tests, a mirror). An
// empty value skips that step.
func (c *Client) WithEndpoints(unison, gtx, chrome string) *Client {
	c.unison = unison
	c.googleURLs = c.googleURLs[:0]
	if gtx != "" {
		c.googleURLs = append(c.googleURLs, googleEndpoint{gtx, clientGTX})
	}
	if chrome != "" {
		c.googleURLs = append(c.googleURLs, googleEndpoint{chrome, clientChrome})
	}
	return c
}

// Translate returns one translation per line, in order. Empty and repeated
// lines are asked once. order chooses the providers ("unison", "google",
// "chrome"); empty keeps the default Unison, then gtx, then the Chrome
// dictionary. A line nobody could translate comes back empty; err is set only
// when no line could be translated at all.
func (c *Client) Translate(ctx context.Context, lines []string, from, to string, order ...string) ([]string, error) {
	out := make([]string, len(lines))
	to = strings.TrimSpace(to)
	if to == "" {
		return out, errors.New("translate: falta el idioma de destino")
	}
	unique := make([]string, 0, len(lines))
	at := make(map[string]int, len(lines))
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		if _, ok := at[line]; !ok {
			at[line] = len(unique)
			unique = append(unique, line)
		}
	}
	if len(unique) == 0 {
		return out, nil
	}

	translated := make([]string, len(unique))
	for _, provider := range providerOrder(order) {
		var missing []string
		var missingAt []int
		for i, text := range translated {
			if text == "" {
				missing = append(missing, unique[i])
				missingAt = append(missingAt, i)
			}
		}
		if len(missing) == 0 {
			break
		}
		var got []string
		switch provider {
		case "unison":
			if c.unison == "" {
				continue
			}
			if values, ok := c.askUnison(ctx, missing, from, to); ok {
				got = values
			}
		case "google", "chrome":
			endpoint, ok := c.googleEndpoint(provider)
			if !ok {
				continue
			}
			if values, err := c.askGoogleAt(ctx, endpoint, missing, to); err == nil {
				got = values
			}
		}
		for i, value := range got {
			if i < len(missingAt) && value != "" {
				translated[missingAt[i]] = value
			}
		}
	}
	translatedCount := 0
	for _, text := range translated {
		if text != "" {
			translatedCount++
		}
	}
	for i, line := range lines {
		if idx, ok := at[strings.TrimSpace(line)]; ok {
			out[i] = translated[idx]
		}
	}
	if translatedCount == 0 {
		return out, errors.New("translate: ningún servicio respondió")
	}
	return out, nil
}

// providerOrder keeps the listener's order, dropping unknown and repeated ids
// and appending the providers they left out. Empty order is the historical
// cascade: Unison, then gtx, then the Chrome dictionary.
func providerOrder(order []string) []string {
	out := make([]string, 0, 3)
	seen := map[string]bool{}
	add := func(id string) {
		switch id {
		case "unison", "google", "chrome":
			if !seen[id] {
				seen[id] = true
				out = append(out, id)
			}
		}
	}
	for _, id := range order {
		add(strings.ToLower(strings.TrimSpace(id)))
	}
	for _, id := range []string{"unison", "google", "chrome"} {
		add(id)
	}
	return out
}

func (c *Client) googleEndpoint(provider string) (googleEndpoint, bool) {
	want := clientGTX
	if provider == "chrome" {
		want = clientChrome
	}
	for _, endpoint := range c.googleURLs {
		if endpoint.client == want {
			return endpoint, true
		}
	}
	return googleEndpoint{}, false
}

func (c *Client) askUnison(ctx context.Context, lines []string, from, to string) ([]string, bool) {
	body, err := json.Marshal(map[string]any{"lines": lines, "to": to, "from": from})
	if err != nil {
		return nil, false
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.unison, bytes.NewReader(body))
	if err != nil {
		return nil, false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", userAgent)
	res, err := c.http.Do(req)
	if err != nil {
		return nil, false
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, false
	}
	var payload struct {
		Lines []struct {
			Translation      string `json:"translation"`
			NeedsTranslation *bool  `json:"needsTranslation"`
		} `json:"lines"`
	}
	if json.NewDecoder(io.LimitReader(res.Body, maxResponseBody)).Decode(&payload) != nil || len(payload.Lines) != len(lines) {
		return nil, false
	}
	out := make([]string, len(lines))
	any := false
	for i, row := range payload.Lines {
		if row.NeedsTranslation != nil && !*row.NeedsTranslation {
			continue
		}
		text := strings.TrimSpace(row.Translation)
		if text == "" || strings.EqualFold(text, lines[i]) {
			continue
		}
		out[i] = text
		any = true
	}
	return out, any
}

func (c *Client) askGoogleAt(ctx context.Context, endpoint googleEndpoint, lines []string, to string) ([]string, error) {
	form := url.Values{}
	form.Set("client", endpoint.client)
	form.Set("sl", "auto")
	form.Set("tl", to)
	form.Set("dt", "t")
	form.Set("q", strings.Join(lines, batchSeparator))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint.url, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", userAgent)
	res, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("translate: HTTP %d", res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxResponseBody))
	if err != nil {
		return nil, err
	}
	return splitTranslation(raw, len(lines))
}

// splitTranslation reads the gtx array ([[["translated","source",...],...],...])
// and cuts it back into one string per requested line. Google keeps the batch
// separator in the text; if it drops it, ';' or newlines are tried, and a
// batch that still cannot be split is an error (never a wrong line shown).
func splitTranslation(raw []byte, want int) ([]string, error) {
	var envelope []json.RawMessage
	if err := json.Unmarshal(raw, &envelope); err != nil || len(envelope) == 0 {
		return nil, fmt.Errorf("translate: respuesta ilegible: %w", err)
	}
	var segments [][]any
	if err := json.Unmarshal(envelope[0], &segments); err != nil {
		return nil, fmt.Errorf("translate: respuesta sin segmentos: %w", err)
	}
	var full strings.Builder
	for _, segment := range segments {
		if len(segment) > 0 {
			if piece, ok := segment[0].(string); ok {
				full.WriteString(piece)
			}
		}
	}
	text := full.String()
	out := strings.Split(text, batchSeparator)
	if len(out) != want {
		alt := strings.Split(text, ";")
		if len(alt) != want {
			var lines []string
			for _, line := range strings.Split(text, "\n") {
				if strings.TrimSpace(line) != "" {
					lines = append(lines, line)
				}
			}
			alt = lines
		}
		if len(alt) != want {
			return nil, fmt.Errorf("translate: esperaba %d líneas, llegaron %d", want, len(out))
		}
		out = alt
	}
	result := make([]string, want)
	for i, piece := range out {
		result[i] = strings.TrimSpace(piece)
	}
	return result, nil
}
