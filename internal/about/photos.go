package about

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Commons searches Wikimedia Commons for freely licensed photos of an artist.
type Commons struct {
	http  *http.Client
	agent string
	base  string
	gate  *gate
}

// NewCommons builds the Commons photo client. The actual base URL and static
// URLs are provided by the caller in tests; production uses commons.wikimedia.org.
func NewCommons(client *http.Client, agent string) *Commons {
	return &Commons{
		http:  client,
		agent: agent,
		base:  "https://commons.wikimedia.org",
		gate:  &gate{gap: 500 * time.Millisecond},
	}
}

var photoBadWords = []string{
	"logo", "icon", "symbol", "flag", "map", "chart", "diagram", "signature",
	"autograph", "wikimedia", "wikipedia", "commons", "barnstar", "edit", "svg",
	"album", "single", "cover", "poster", "banner", "wordmark", "monogram",
}

func photoRejected(title string) bool {
	lower := strings.ToLower(title)
	if !(strings.HasSuffix(lower, ".jpg") || strings.HasSuffix(lower, ".jpeg") ||
		strings.HasSuffix(lower, ".png") || strings.HasSuffix(lower, ".webp")) {
		return true
	}
	for _, word := range photoBadWords {
		if strings.Contains(lower, word) {
			return true
		}
	}
	return false
}

// Search returns up to limit freely licensed bitmap photos matching query,
// with a thumbnail URL, the Commons description page and its licence.
func (c *Commons) Search(ctx context.Context, query string, limit int) ([]Photo, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, nil
	}
	if limit <= 0 {
		limit = 4
	}
	values := url.Values{}
	values.Set("action", "query")
	values.Set("generator", "search")
	values.Set("gsrsearch", query)
	values.Set("gsrnamespace", "6")
	values.Set("gsrlimit", strconv.Itoa(limit*3+3))
	values.Set("prop", "imageinfo")
	values.Set("iiprop", "url|extmetadata")
	values.Set("iiurlwidth", "800")
	values.Set("format", "json")
	values.Set("formatversion", "2")

	body, err := c.get(ctx, c.base+"/w/api.php?"+values.Encode())
	if err != nil {
		return nil, err
	}
	var payload struct {
		Query struct {
			Pages []struct {
				Index     int    `json:"index"`
				Title     string `json:"title"`
				ImageInfo []struct {
					ThumbURL       string `json:"thumburl"`
					URL            string `json:"url"`
					DescriptionURL string `json:"descriptionurl"`
					ExtMetadata    map[string]struct {
						Value any `json:"value"`
					} `json:"extmetadata"`
				} `json:"imageinfo"`
			} `json:"pages"`
		} `json:"query"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, fmt.Errorf("decode commons photos: %w", err)
	}
	sort.SliceStable(payload.Query.Pages, func(i, j int) bool {
		return payload.Query.Pages[i].Index < payload.Query.Pages[j].Index
	})
	out := make([]Photo, 0, limit)
	seen := map[string]bool{}
	for _, page := range payload.Query.Pages {
		if len(page.ImageInfo) == 0 || photoRejected(page.Title) {
			continue
		}
		info := page.ImageInfo[0]
		rawURL := info.ThumbURL
		if rawURL == "" {
			rawURL = info.URL
		}
		if rawURL == "" || seen[rawURL] {
			continue
		}
		seen[rawURL] = true
		photo := Photo{
			URL:   rawURL,
			Page:  info.DescriptionURL,
			Title: strings.TrimSuffix(strings.TrimPrefix(page.Title, "File:"), fileExtension(page.Title)),
		}
		if photo.Page == "" {
			photo.Page = "https://commons.wikimedia.org/wiki/" + url.PathEscape(page.Title)
		}
		photo.License = strings.TrimSpace(metaString(info.ExtMetadata["LicenseShortName"].Value))
		photo.Author = plainText(metaString(info.ExtMetadata["Artist"].Value))
		if photo.Title == "" {
			photo.Title = "Foto del artista"
		}
		out = append(out, photo)
		if len(out) == limit {
			break
		}
	}
	return out, nil
}

func fileExtension(name string) string {
	if i := strings.LastIndex(name, "."); i >= 0 {
		return name[i:]
	}
	return ""
}

// metaString reads Wikimedia extmetadata values, which are usually strings but
// some extension metadata is numeric or structured JSON.
func metaString(value any) string {
	switch v := value.(type) {
	case string:
		return v
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	default:
		return ""
	}
}

func (c *Commons) get(ctx context.Context, endpoint string) ([]byte, error) {
	if c == nil {
		return nil, fmt.Errorf("commons client is nil")
	}
	if c.gate != nil {
		if err := c.gate.wait(ctx); err != nil {
			return nil, err
		}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", c.agent)
	req.Header.Set("Accept", "application/json")
	res, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("commons HTTP %d", res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(res.Body, 4<<20))
}
