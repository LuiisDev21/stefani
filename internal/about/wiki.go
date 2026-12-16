package about

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// ErrNotFound is returned when the wiki has no page with that title.
var ErrNotFound = errors.New("page not found")

// gate spaces requests to one host: the Wikimedia and Wikidata policies ask
// for a bounded rate and a descriptive User-Agent, and nothing here is urgent
// enough to ignore them.
type gate struct {
	mu   sync.Mutex
	last time.Time
	gap  time.Duration
}

func (g *gate) wait(ctx context.Context) error {
	if g == nil || g.gap <= 0 {
		return nil
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if !g.last.IsZero() {
		if d := g.gap - time.Since(g.last); d > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(d):
			}
		}
	}
	g.last = time.Now()
	return nil
}

// Wikipedia reads article leads and bodies through the public API.
type Wikipedia struct {
	http  *http.Client
	agent string
	base  func(lang string) string
	gate  *gate
}

// NewWikipedia builds the client. agent must identify the app and a contact:
// the Wikimedia API refuses vague or empty User-Agents.
func NewWikipedia(client *http.Client, agent string) *Wikipedia {
	return &Wikipedia{
		http:  client,
		agent: agent,
		base:  func(lang string) string { return "https://" + lang + ".wikipedia.org" },
		gate:  &gate{gap: 500 * time.Millisecond},
	}
}

// Summary is the lead of one article, as the REST API returns it.
type Summary struct {
	Title       string
	Description string
	Extract     string
	Image       string
	URL         string
	QID         string
	Lang        string
	Type        string
}

// SearchHit is one search result with its snippet already stripped of markup.
type SearchHit struct {
	Title   string
	Snippet string
}

// BodySection is one heading of the article body with its text.
type BodySection struct {
	Heading string `json:"heading"`
	Text    string `json:"text"`
}

var tagRE = regexp.MustCompile(`<[^>]+>`)

// Search returns the page titles that match the query. The API highlights the
// match with <span class="searchmatch">, so the snippet is unescaped and the
// tags dropped before it leaves the client.
func (w *Wikipedia) Search(ctx context.Context, lang, query string, limit int) ([]SearchHit, error) {
	if limit <= 0 {
		limit = 5
	}
	values := url.Values{}
	values.Set("action", "query")
	values.Set("list", "search")
	values.Set("srsearch", query)
	values.Set("srlimit", strconv.Itoa(limit))
	values.Set("format", "json")
	values.Set("formatversion", "2")

	body, err := w.get(ctx, w.base(lang)+"/w/api.php?"+values.Encode())
	if err != nil {
		return nil, err
	}
	var payload struct {
		Query struct {
			Search []struct {
				Title   string `json:"title"`
				Snippet string `json:"snippet"`
			} `json:"search"`
		} `json:"query"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("decode wikipedia search: %w", err)
	}
	hits := make([]SearchHit, 0, len(payload.Query.Search))
	for _, item := range payload.Query.Search {
		hits = append(hits, SearchHit{
			Title:   item.Title,
			Snippet: strings.TrimSpace(html.UnescapeString(tagRE.ReplaceAllString(item.Snippet, ""))),
		})
	}
	return hits, nil
}

// Summary fetches the lead of one article. A 404 is ErrNotFound, never an
// empty summary that the caller could mistake for a real page.
func (w *Wikipedia) Summary(ctx context.Context, lang, title string) (Summary, error) {
	path := strings.ReplaceAll(strings.TrimSpace(title), " ", "_")
	body, err := w.get(ctx, w.base(lang)+"/api/rest_v1/page/summary/"+url.PathEscape(path))
	if err != nil {
		return Summary{}, err
	}
	var payload struct {
		Type        string `json:"type"`
		Title       string `json:"title"`
		Description string `json:"description"`
		Extract     string `json:"extract"`
		Wikibase    string `json:"wikibase_item"`
		Thumbnail   struct {
			Source string `json:"source"`
		} `json:"thumbnail"`
		OriginalImage struct {
			Source string `json:"source"`
		} `json:"originalimage"`
		ContentURLs struct {
			Desktop struct {
				Page string `json:"page"`
			} `json:"desktop"`
		} `json:"content_urls"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return Summary{}, fmt.Errorf("decode wikipedia summary: %w", err)
	}
	page := payload.ContentURLs.Desktop.Page
	if page == "" && payload.Title != "" {
		page = w.base(lang) + "/wiki/" + url.PathEscape(path)
	}
	image := payload.Thumbnail.Source
	if image == "" {
		image = payload.OriginalImage.Source
	}
	return Summary{
		Title:       payload.Title,
		Description: payload.Description,
		Extract:     payload.Extract,
		Image:       image,
		URL:         page,
		QID:         payload.Wikibase,
		Lang:        lang,
		Type:        payload.Type,
	}, nil
}

// Sections returns the article body split by heading. It is what lets the model
// see the authorship or the meaning and not only the introduction.
func (w *Wikipedia) Sections(ctx context.Context, lang, title string) ([]BodySection, error) {
	values := url.Values{}
	values.Set("action", "query")
	values.Set("prop", "extracts")
	values.Set("explaintext", "1")
	values.Set("redirects", "1")
	values.Set("titles", title)
	values.Set("exlimit", "1")
	values.Set("format", "json")
	values.Set("formatversion", "2")

	body, err := w.get(ctx, w.base(lang)+"/w/api.php?"+values.Encode())
	if err != nil {
		return nil, err
	}
	var payload struct {
		Query struct {
			Pages []struct {
				Extract string `json:"extract"`
				Missing bool   `json:"missing"`
			} `json:"pages"`
		} `json:"query"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("decode wikipedia extract: %w", err)
	}
	if len(payload.Query.Pages) == 0 || payload.Query.Pages[0].Missing {
		return nil, ErrNotFound
	}
	return splitSections(payload.Query.Pages[0].Extract), nil
}

var headingRE = regexp.MustCompile(`(?m)^(={2,6})\s*(.*?)\s*=+\s*$`)

// splitSections turns the plain-text extract into heading/text pairs. Only
// level 2 to 6 headings count, which is what the plain extract writes; the
// lead before the first heading is the introduction and the summary endpoint
// already gives it.
func splitSections(extract string) []BodySection {
	matches := headingRE.FindAllStringSubmatchIndex(extract, -1)
	if len(matches) == 0 {
		return nil
	}
	out := make([]BodySection, 0, len(matches))
	for i, match := range matches {
		heading := strings.TrimSpace(extract[match[4]:match[5]])
		start := match[1]
		end := len(extract)
		if i+1 < len(matches) {
			end = matches[i+1][0]
		}
		text := strings.Join(strings.Fields(extract[start:end]), " ")
		if heading == "" || text == "" {
			continue
		}
		out = append(out, BodySection{Heading: heading, Text: text})
	}
	return out
}

// get performs one request with the identifying User-Agent the policies ask
// for, spaced by the gate.
func (w *Wikipedia) get(ctx context.Context, endpoint string) ([]byte, error) {
	if err := w.gate.wait(ctx); err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", w.agent)
	req.Header.Set("Accept", "application/json")
	res, err := w.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusNotFound {
		return nil, ErrNotFound
	}
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("wikipedia HTTP %d", res.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return nil, err
	}
	return body, nil
}
