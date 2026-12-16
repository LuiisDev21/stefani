package about

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/LuiisDev21/stefani/internal/domain"
)

const (
	bodyPerSection = 650
	bodyBudget     = 2600
)

// bodyWords selects the article sections that usually carry the story: how the
// song was written, what it is about, how it was received. Charts and
// references tables are ignored because their plain text is noise.
var bodyWords = []string{
	"composic", "composition", "composit", "writing", "escritura", "autoria", "authorship",
	"background", "antecedente", "lyrics", "letra", "mean", "significad",
	"origen", "origin", "inspiraci", "history", "histori",
	"recording", "grabaci", "production", "producci", "reception", "recepci",
	"critic", "legacy", "legado", "cover", "versi", "award", "premio",
	"release", "lanzamiento",
}

var artistWords = []string{
	"cantante", "singer", "grupo", "band", "musico", "musician", "rapero", "rapper",
	"compositor", "songwriter", "duo", "guitarist", "guitarrista", "productor",
	"dj", "vocalista", "vocalist", "bailarin", "dancer", "actor",
}

// Resolve gathers what the real sources say about a track. It tries the song's
// own article first, in Spanish and then in English; if there is none it falls
// back to the album and, last, to the artist. Only a matching article counts:
// if nothing scores, the material comes back with no Primary.Kind and the
// caller caches that too, so the next open does not hit the network again.
func (s *Service) resolve(ctx context.Context, track domain.Track) (Material, error) {
	material := Material{TrackID: track.ID, Version: materialVersion}
	title := cleanTitle(track.Title)
	artist := primaryArtist(track.Artist)
	album := strings.TrimSpace(track.Album)

	primary, found, wikiErr := s.findPrimary(ctx, title, artist, album)
	if found {
		material.Primary = primary
		if extra := s.richerArticle(ctx, primary, title, artist, album); extra != nil {
			material.Extra = []Article{*extra}
		}
	}

	// The artist block and its photo are useful even when the song has no
	// article of its own, so resolve it independently of the primary.
	if artist != "" && (!found || primary.Kind != "artist") {
		if article, ok := s.findArtistPage(ctx, artist, primary.Lang); ok {
			material.Artist = &article
		}
	}

	// Songfacts carries the meaning and trivia that Wikipedia often lacks. It
	// is also a valid primary when there is no Wikipedia article at all.
	if s.songfacts != nil {
		if songfacts, ok := s.songfacts.Facts(ctx, title, artist); ok {
			if !found {
				material.Primary = songfacts
				found = true
			} else {
				material.Extra = append(material.Extra, songfacts)
			}
		}
	}
	if !found {
		if wikiErr != nil {
			return Material{}, wikiErr
		}
		return material, nil
	}

	sources := []Source{sourceOf(material.Primary)}
	if material.Artist != nil {
		if other := sourceOf(*material.Artist); other.ID != sources[0].ID {
			sources = append(sources, other)
		}
	}
	for _, extra := range material.Extra {
		if other := sourceOf(extra); !hasSource(sources, other.ID) {
			sources = append(sources, other)
		}
	}
	if material.Primary.QID != "" {
		if facts, err := s.wd.Facts(ctx, material.Primary.QID); err == nil && len(facts) > 0 {
			material.Facts = limitFacts(facts, 6)
			sources = append(sources, Source{
				ID:      "wikidata",
				Title:   "Wikidata",
				URL:     "https://www.wikidata.org/wiki/" + material.Primary.QID,
				License: "CC0",
			})
		}
	}

	// Gallery: freely licensed Commons photos of the artist, with the Wikipedia
	// lead image as a fallback when Commons returns nothing.
	if s.photos != nil {
		query := artist
		if query == "" {
			query = material.Primary.Title
		}
		if photos, err := s.photos.Search(ctx, query, 4); err == nil {
			material.Photos = photos
		}
	}
	if len(material.Photos) == 0 && material.Artist != nil && material.Artist.Image != "" {
		material.Photos = []Photo{{
			URL:     material.Artist.Image,
			Page:    material.Artist.URL,
			Title:   material.Artist.Title,
			License: "Wikimedia",
		}}
	}
	material.Sources = sources
	return material, nil
}

func sourceOf(a Article) Source {
	if a.SourceID == "songfacts" {
		return Source{
			ID:      "songfacts",
			Title:   "Songfacts",
			URL:     a.URL,
			License: "© Songfacts",
		}
	}
	return Source{
		ID:      a.SourceID,
		Title:   "Wikipedia (" + a.Lang + ")",
		URL:     a.URL,
		License: "CC BY-SA 4.0",
	}
}

// findPrimary walks the fallbacks in order. An error comes back only when no
// request got an answer at all: one language failing while the other says "no
// article" is a lookup that found nothing, not a network failure.
func (s *Service) findPrimary(ctx context.Context, title, artist, album string) (Article, bool, error) {
	answered := 0
	var lastErr error
	check := func(err error) {
		if err == nil {
			answered++
			return
		}
		lastErr = err
	}

	for _, lang := range []string{"es", "en"} {
		article, found, err := s.findSong(ctx, lang, title, artist)
		check(err)
		if found {
			return article, true, nil
		}
	}
	if album != "" {
		for _, lang := range []string{"es", "en"} {
			article, found, err := s.findAlbum(ctx, lang, album, artist)
			check(err)
			if found {
				return article, true, nil
			}
		}
	}
	if artist != "" {
		for _, lang := range []string{"es", "en"} {
			article, found, err := s.findArtist(ctx, lang, artist)
			check(err)
			if found {
				return article, true, nil
			}
		}
	}
	if answered == 0 {
		if lastErr == nil {
			lastErr = errors.New("ninguna fuente respondió")
		}
		return Article{}, false, lastErr
	}
	return Article{}, false, nil
}

// findSong searches one language and scores the candidates whose title could
// be the song's. It fetches at most three leads: the artist has to appear, so a
// same-named song by somebody else never wins.
func (s *Service) findSong(ctx context.Context, lang, title, artist string) (Article, bool, error) {
	if strings.TrimSpace(title) == "" {
		return Article{}, false, nil
	}
	hits, err := s.wiki.Search(ctx, lang, strings.TrimSpace(title+" "+artist), 6)
	if err != nil {
		return Article{}, false, err
	}
	want := fold(title)
	fetched := 0
	bestScore := 0.0
	var best Article
	for _, hit := range hits {
		base := fold(baseTitle(hit.Title))
		if base != want && !(len(want) >= 4 && strings.Contains(base, want)) {
			continue
		}
		if fetched >= 3 {
			break
		}
		fetched++
		sum, err := s.wiki.Summary(ctx, lang, hit.Title)
		if errors.Is(err, ErrNotFound) {
			continue
		}
		if err != nil {
			return Article{}, false, err
		}
		if score := scoreSong(sum, title, artist); score > bestScore {
			bestScore = score
			best = articleFrom(sum, lang, "song")
		}
	}
	threshold := 5.0
	if artist == "" {
		threshold = 4
	}
	if bestScore < threshold {
		return Article{}, false, nil
	}
	best.Body = s.body(ctx, lang, best.Title)
	return best, true, nil
}

func (s *Service) findAlbum(ctx context.Context, lang, album, artist string) (Article, bool, error) {
	hits, err := s.wiki.Search(ctx, lang, strings.TrimSpace(album+" "+artist), 6)
	if err != nil {
		return Article{}, false, err
	}
	want := fold(album)
	fetched := 0
	bestScore := 0.0
	var best Article
	for _, hit := range hits {
		base := fold(baseTitle(hit.Title))
		if base != want && !(len(want) >= 4 && strings.Contains(base, want)) {
			continue
		}
		if fetched >= 2 {
			break
		}
		fetched++
		sum, err := s.wiki.Summary(ctx, lang, hit.Title)
		if errors.Is(err, ErrNotFound) {
			continue
		}
		if err != nil {
			return Article{}, false, err
		}
		if score := scoreAlbum(sum, album, artist); score > bestScore {
			bestScore = score
			best = articleFrom(sum, lang, "album")
		}
	}
	if bestScore <= 0 {
		return Article{}, false, nil
	}
	best.Body = s.body(ctx, lang, best.Title)
	return best, true, nil
}

func (s *Service) findArtist(ctx context.Context, lang, artist string) (Article, bool, error) {
	hits, err := s.wiki.Search(ctx, lang, artist, 5)
	if err != nil {
		return Article{}, false, err
	}
	want := fold(artist)
	fetched := 0
	bestScore := 0.0
	var best Article
	for _, hit := range hits {
		if fold(baseTitle(hit.Title)) != want {
			continue
		}
		if fetched >= 2 {
			break
		}
		fetched++
		sum, err := s.wiki.Summary(ctx, lang, hit.Title)
		if errors.Is(err, ErrNotFound) {
			continue
		}
		if err != nil {
			return Article{}, false, err
		}
		if score := scoreArtist(sum, artist); score > bestScore {
			bestScore = score
			best = articleFrom(sum, lang, "artist")
		}
	}
	if bestScore <= 0 {
		return Article{}, false, nil
	}
	best.Body = s.body(ctx, lang, best.Title)
	return best, true, nil
}

// findArtistPage looks for the artist page to fill the secondary block. It is
// best effort: a miss leaves the block out.
func (s *Service) findArtistPage(ctx context.Context, artist, preferLang string) (Article, bool) {
	langs := []string{preferLang, "es", "en"}
	for _, lang := range langs {
		if article, found, err := s.findArtist(ctx, lang, artist); err == nil && found {
			return article, true
		}
	}
	return Article{}, false
}

// richerArticle looks for the same song in English when the accepted article is
// thin: a lead with no useful sections cannot feed the blocks, and the English
// article usually carries the authorship and the meaning. The primary stays as
// it is (it is what the panel shows without a key); the English one only
// travels to the prompt.
func (s *Service) richerArticle(ctx context.Context, primary Article, title, artist, album string) *Article {
	if primary.Lang == "en" || !thin(primary) {
		return nil
	}
	var candidate Article
	var found bool
	if primary.Kind == "album" && album != "" {
		candidate, found, _ = s.findAlbum(ctx, "en", album, artist)
	} else {
		candidate, found, _ = s.findSong(ctx, "en", title, artist)
	}
	if !found || candidate.Kind != primary.Kind || thin(candidate) {
		return nil
	}
	return &candidate
}

// thin reports whether an article carries too little to write from: no picked
// body and a lead shorter than a paragraph.
func thin(a Article) bool {
	return len(a.Body) == 0 && utf8.RuneCountInString(a.Extract) < 600
}

func hasSource(sources []Source, id string) bool {
	for _, source := range sources {
		if source.ID == id {
			return true
		}
	}
	return false
}

// articleFrom builds the Article and, for the artist or album fallbacks, still
// carries the QID of the lead so Wikidata can add its facts.
func articleFrom(sum Summary, lang, kind string) Article {
	return Article{
		SourceID:    "wiki-" + lang,
		Kind:        kind,
		Title:       sum.Title,
		Description: sum.Description,
		Extract:     sum.Extract,
		Image:       sum.Image,
		URL:         sum.URL,
		Lang:        lang,
		QID:         sum.QID,
	}
}

func (s *Service) body(ctx context.Context, lang, title string) []BodySection {
	sections, err := s.wiki.Sections(ctx, lang, title)
	if err != nil {
		return nil
	}
	return pickBody(sections)
}

func pickBody(sections []BodySection) []BodySection {
	out := make([]BodySection, 0, 4)
	budget := bodyBudget
	for _, section := range sections {
		if !containsAny(fold(section.Heading), bodyWords) {
			continue
		}
		text := lead(section.Text, bodyPerSection)
		if utf8.RuneCountInString(text) < 60 {
			continue
		}
		if budget <= 0 {
			break
		}
		if n := utf8.RuneCountInString(text); n > budget {
			text = lead(text, budget)
		}
		budget -= utf8.RuneCountInString(text)
		out = append(out, BodySection{Heading: section.Heading, Text: text})
		if len(out) == 4 {
			break
		}
	}
	return out
}

// scoreSong rates one Wikipedia lead against the track. Both the title and the
// artist have to agree for it to count as the song.
func scoreSong(s Summary, title, artist string) float64 {
	if s.Type != "" && s.Type != "standard" {
		return -1
	}
	extract := strings.TrimSpace(s.Extract)
	if extract == "" {
		return -1
	}
	want := fold(title)
	base := fold(baseTitle(s.Title))
	var score float64
	switch {
	case base == want:
		score += 4
	case len(want) >= 4 && strings.Contains(base, want):
		score += 2
	default:
		return -1
	}
	if artist != "" {
		if strings.Contains(fold(s.Description+" "+lead(extract, 500)), fold(artist)) {
			score += 2
		}
	}
	if s.Description == "" && artist == "" {
		score -= 1
	}
	return score
}

func scoreAlbum(s Summary, album, artist string) float64 {
	if s.Type != "" && s.Type != "standard" {
		return -1
	}
	extract := strings.TrimSpace(s.Extract)
	if extract == "" {
		return -1
	}
	want := fold(album)
	base := fold(baseTitle(s.Title))
	switch {
	case base == want:
	case len(want) >= 4 && strings.Contains(base, want):
	default:
		return -1
	}
	text := fold(s.Description + " " + lead(extract, 500))
	if artist != "" && !strings.Contains(text, fold(artist)) {
		return -1
	}
	if !strings.Contains(text, "album") {
		return -1
	}
	return 5
}

// scoreArtist only accepts an article whose subject is the artist: the title
// has to be the artist's name. A description naming a singer or a band scores
// higher than one that does not.
func scoreArtist(s Summary, artist string) float64 {
	if s.Type != "" && s.Type != "standard" {
		return -1
	}
	if strings.TrimSpace(s.Extract) == "" {
		return -1
	}
	if fold(baseTitle(s.Title)) != fold(artist) {
		return -1
	}
	if containsAny(fold(s.Description+" "+lead(s.Extract, 200)), artistWords) {
		return 6
	}
	return 0
}

// searchURL is where the empty state sends whoever wants to look by hand.
func searchURL(track domain.Track) string {
	values := url.Values{}
	values.Set("search", strings.TrimSpace(cleanTitle(track.Title)+" "+primaryArtist(track.Artist)))
	return "https://es.wikipedia.org/w/index.php?" + values.Encode()
}

// cleanTitle prepares a track title for a search: "Song (Remastered 2011)" and
// "Song - Radio Edit" both become "Song".
func cleanTitle(title string) string {
	title = qualifierRE.ReplaceAllString(title, " ")
	title = featRE.ReplaceAllString(title, "")
	if i := strings.Index(title, " - "); i > 0 {
		title = title[:i]
	}
	return strings.TrimSpace(title)
}

// baseTitle drops the disambiguator Wikipedia adds to an article name:
// "Angels (canción de Robbie Williams)" becomes "Angels".
func baseTitle(title string) string {
	return strings.TrimSpace(qualifierRE.ReplaceAllString(title, " "))
}

func primaryArtist(artist string) string {
	return strings.TrimSpace(featRE.ReplaceAllString(artist, ""))
}
