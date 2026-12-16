package about

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

// Songfacts reads the public meaning-and-trivia facts page for a song. Its
// prose is summarised and always linked back to the original entry; the app
// never stores or displays the page verbatim beyond the short source excerpt.
type Songfacts struct {
	http  *http.Client
	agent string
	base  string
	gate  *gate
}

func NewSongfacts(client *http.Client, agent string) *Songfacts {
	return &Songfacts{
		http:  client,
		agent: agent,
		base:  "https://www.songfacts.com",
		gate:  &gate{gap: 500 * time.Millisecond},
	}
}

var (
	songfactItemRE = regexp.MustCompile(`(?s)<div class="inner">(.*?)</div>`)
	songfactLinkRE = regexp.MustCompile(`href="(/facts/[^"#?]+)"`)
)

func songfactSlug(value string) string {
	value = strings.ToLower(strings.TrimSpace(accentReplacer.Replace(value)))
	var b strings.Builder
	lastDash := false
	for _, r := range value {
		switch {
		case (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9'):
			b.WriteRune(r)
			lastDash = false
		case r == '\'' || r == '’':
			// Songfacts drops apostrophes: "She's" → "shes".
		default:
			if !lastDash && b.Len() > 0 {
				b.WriteByte('-')
				lastDash = true
			}
		}
	}
	return strings.Trim(b.String(), "-")
}

// Facts finds the Songfacts entry for title by artist and returns its facts
// joined as an article-like source. A missing page is (zero, false), never an
// error the caller has to treat as a failed lookup.
func (s *Songfacts) Facts(ctx context.Context, title, artist string) (Article, bool) {
	title = strings.TrimSpace(title)
	artist = strings.TrimSpace(artist)
	if s == nil || title == "" {
		return Article{}, false
	}
	clean := cleanTitle(title)
	titleSlug := songfactSlug(clean)
	if titleSlug == "" {
		titleSlug = songfactSlug(title)
	}
	var candidates []string
	if artist != "" {
		candidates = append(candidates, s.base+"/facts/"+songfactSlug(artist)+"/"+titleSlug)
	}
	candidates = append(candidates, s.base+"/facts/"+titleSlug)

	for _, candidate := range candidates {
		facts, finalURL, ok := s.fetchFacts(ctx, candidate)
		if ok {
			return s.article(title, finalURL, facts), true
		}
	}
	if artist == "" {
		return Article{}, false
	}
	searchURL := s.base + "/search/songs/" + url.PathEscape(titleSlug)
	body, err := s.fetch(ctx, searchURL)
	if err != nil {
		return Article{}, false
	}
	artistSlug := songfactSlug(artist)
	seen := map[string]bool{}
	tried := 0
	for _, match := range songfactLinkRE.FindAllStringSubmatch(string(body), -1) {
		href := match[1]
		if seen[href] || tried >= 2 {
			continue
		}
		seen[href] = true
		parts := strings.Split(strings.Trim(href, "/"), "/")
		if len(parts) != 3 || parts[0] != "facts" || parts[1] != artistSlug {
			continue
		}
		tried++
		facts, finalURL, ok := s.fetchFacts(ctx, s.base+href)
		if ok {
			return s.article(title, finalURL, facts), true
		}
	}
	return Article{}, false
}

func (s *Songfacts) article(title, sourceURL string, facts []string) Article {
	return Article{
		SourceID:    "songfacts",
		Kind:        "song",
		Title:       title,
		Description: "Significado y datos curiosos de la canción según Songfacts",
		Extract:     strings.Join(facts, " "),
		URL:         sourceURL,
		Lang:        "en",
	}
}

func (s *Songfacts) fetchFacts(ctx context.Context, pageURL string) ([]string, string, bool) {
	body, err := s.fetch(ctx, pageURL)
	if err != nil {
		return nil, "", false
	}
	marker := strings.Index(string(body), `class="songfacts-results"`)
	if marker < 0 {
		return nil, "", false
	}
	end := strings.Index(string(body[marker:]), "</ul>")
	if end < 0 {
		return nil, "", false
	}
	section := string(body[marker : marker+end])
	matches := songfactItemRE.FindAllStringSubmatch(section, -1)
	facts := make([]string, 0, len(matches))
	total := 0
	for _, match := range matches {
		text := plainText(match[1])
		if text == "" {
			continue
		}
		if r := []rune(text); len(r) > 700 {
			text = string(r[:700])
		}
		if total+utf8.RuneCountInString(text) > 3200 {
			break
		}
		facts = append(facts, text)
		total += utf8.RuneCountInString(text)
		if len(facts) == 6 {
			break
		}
	}
	if len(facts) == 0 {
		return nil, "", false
	}
	return facts, pageURL, true
}

func (s *Songfacts) fetch(ctx context.Context, endpoint string) ([]byte, error) {
	if s == nil {
		return nil, fmt.Errorf("songfacts client is nil")
	}
	if s.gate != nil {
		if err := s.gate.wait(ctx); err != nil {
			return nil, err
		}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", s.agent)
	req.Header.Set("Accept", "text/html,application/xhtml+xml")
	res, err := s.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("songfacts HTTP %d", res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(res.Body, 2<<20))
}
