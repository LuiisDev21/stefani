package about

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/ai"
	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/storage"
)

var fixedNow = time.UnixMilli(1_760_000_000_000).UTC()

type fakeChatter struct {
	mu         sync.Mutex
	calls      int
	reply      string
	err        error
	lastUser   string
	lastSystem string
}

func (f *fakeChatter) ChatJSON(_ context.Context, _ ai.Config, system, user string) ([]byte, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls++
	f.lastSystem = system
	f.lastUser = user
	if f.err != nil {
		return nil, f.err
	}
	return []byte(f.reply), nil
}

func (f *fakeChatter) Calls() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.calls
}

// site is the fake Wikipedia + Wikidata pair behind one httptest server. Every
// request is counted so the caching tests can assert that a second open stops
// reaching the network.
type site struct {
	mu           sync.Mutex
	searchCalls  int
	summaryCalls int
	extractCalls int
	wdCalls      int
	down         bool
}

type siteCounts struct {
	search, summary, extract, wd int
}

func (s *site) bump(field *int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	(*field)++
}

func (s *site) counts() siteCounts {
	s.mu.Lock()
	defer s.mu.Unlock()
	return siteCounts{s.searchCalls, s.summaryCalls, s.extractCalls, s.wdCalls}
}

func (s *site) setDown(down bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.down = down
}

func (s *site) handler() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		down := s.down
		s.mu.Unlock()
		if down {
			http.Error(w, "down", http.StatusServiceUnavailable)
			return
		}
		path := r.URL.Path
		query := r.URL.Query()

		switch {
		case strings.HasPrefix(path, "/wd/"):
			s.bump(&s.wdCalls)
			if query.Get("props") == "claims" {
				io.WriteString(w, fixtureClaimsJSON)
			} else {
				io.WriteString(w, fixtureLabelsJSON)
			}
		case strings.HasSuffix(path, "/w/api.php"):
			lang := strings.SplitN(strings.TrimPrefix(path, "/"), "/", 2)[0]
			if query.Get("list") == "search" {
				s.bump(&s.searchCalls)
				io.WriteString(w, searchFor(lang, query.Get("srsearch")))
				return
			}
			s.bump(&s.extractCalls)
			io.WriteString(w, extractFor(query.Get("titles")))
		case strings.Contains(path, "/api/rest_v1/page/summary/"):
			lang := strings.SplitN(strings.TrimPrefix(path, "/"), "/", 2)[0]
			raw := path[strings.Index(path, "/page/summary/")+len("/page/summary/"):]
			title, _ := url.PathUnescape(raw)
			title = strings.ReplaceAll(title, "_", " ")
			s.bump(&s.summaryCalls)
			if body, ok := summaryFor(lang, title); ok {
				io.WriteString(w, body)
			} else {
				http.NotFound(w, r)
			}
		default:
			http.NotFound(w, r)
		}
	}
}

// extractFor is the plain-text article body the Sections endpoint returns. The
// thin Spanish fixture has no useful section, which is what sends the service
// looking for the English article.
func extractFor(title string) string {
	heading := "Historia"
	if title == "Thin Song (canción)" {
		heading = "Referencias"
	}
	body := "Lead de la pagina.\n\n== " + heading + " ==\n" +
		strings.Repeat("Texto de historia sobre la cancion. ", 20) +
		"\n\n== Referencias ==\nUna lista.\n"
	encoded, _ := json.Marshal(map[string]any{
		"query": map[string]any{"pages": []map[string]any{{"title": title, "extract": body}}},
	})
	return string(encoded)
}

type env struct {
	svc  *Service
	db   *storage.DB
	site *site
	chat *fakeChatter
}

func newAboutEnv(t *testing.T, reply string, configured bool) *env {
	t.Helper()
	db, err := storage.Open(filepath.Join(t.TempDir(), "about.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { db.Close() })

	s := &site{}
	srv := httptest.NewServer(s.handler())
	t.Cleanup(srv.Close)

	wiki := NewWikipedia(srv.Client(), "STEFANI/test")
	wiki.base = func(lang string) string { return srv.URL + "/" + lang }
	wiki.gate = nil
	wd := NewWikidata(srv.Client(), "STEFANI/test")
	wd.base = srv.URL + "/wd"
	wd.gate = nil

	chat := &fakeChatter{reply: reply}
	llm := func() (config.LLM, string, error) {
		if !configured {
			return config.LLM{}, "", errors.New("sin clave")
		}
		return config.LLM{BaseURL: "https://api.example.test/v1", Model: "test-model", TimeoutSeconds: 30}, "key", nil
	}
	svc := &Service{
		db: db, wiki: wiki, wd: wd, client: chat, llm: llm,
		now: func() time.Time { return fixedNow },
	}
	return &env{svc: svc, db: db, site: s, chat: chat}
}

func (e *env) seed(t *testing.T, title, artist, album string) domain.Track {
	t.Helper()
	id, err := e.db.SaveTrack(context.Background(), domain.Track{
		Provider: domain.ProviderLocal, ProviderID: title, Title: title, Artist: artist, Album: album,
	})
	if err != nil {
		t.Fatalf("seed track: %v", err)
	}
	return domain.Track{ID: id, Title: title, Artist: artist, Album: album}
}

// validAboutReply is a model answer that keeps the contract.
const validAboutReply = `{"summary":"Angels convirtió a Robbie Williams en estrella. Cuarto sencillo de su debut en solitario (1997), fue número 4 en Reino Unido y votada la mejor canción de los últimos 25 años en los Brit Awards.","sections":[{"kind":"origin","text":"Williams y Guy Chambers la escribieron en unos 25 minutos, sentados fuera de una cafetería. Una fuente que veían desde la mesa les dio la chispa del estribillo.","sources":["wiki-es"]},{"kind":"trivia","text":"En 2005 los británicos la votaron como la canción que más querían escuchar en su funeral, el mismo año en que se llevó el Brit Award a la mejor canción de los últimos 25 años.","sources":["wiki-es"]}],"facts":[{"label":"Reino Unido","value":"n.º 4"}]}`

func TestTrackFallsBackToTheSourceTextWithoutAI(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, false)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := env.svc.Track(context.Background(), track, false)

	if !res.NeedsSetup {
		t.Error("NeedsSetup = false without a provider")
	}
	if res.Generated || res.Summary != "" {
		t.Errorf("generated = %v, summary = %q; want no summary without a provider", res.Generated, res.Summary)
	}
	if res.Primary.Kind != "song" {
		t.Fatalf("primary = %+v, want the song article", res.Primary)
	}
	if res.Primary.Extract == "" {
		t.Fatal("the panel has no source text to fall back to")
	}
	if res.Notice == "" {
		t.Fatal("expected a notice explaining the missing provider")
	}
	if env.chat.Calls() != 0 {
		t.Fatalf("chat calls = %d, want 0", env.chat.Calls())
	}
	if res.Artist == nil || res.Artist.Kind != "artist" {
		t.Errorf("artist block = %+v", res.Artist)
	}
	want := []Fact{
		{"Publicada", "1997"},
		{"Género", "pop rock"},
		{"Sello", "Chrysalis"},
		{"Compositor", "Guy Chambers"},
	}
	if len(res.Facts) != len(want) {
		t.Fatalf("facts = %+v, want %+v", res.Facts, want)
	}
	for i := range want {
		if res.Facts[i] != want[i] {
			t.Fatalf("fact %d = %+v, want %+v", i, res.Facts[i], want[i])
		}
	}
	if res.Primary.Body == nil || len(res.Primary.Body) == 0 {
		t.Error("the article body was not picked for the prompt")
	}
	var hasWikipedia, hasWikidata bool
	for _, source := range res.Sources {
		if source.ID == "wiki-es" {
			hasWikipedia = true
			if source.License != "CC BY-SA 4.0" {
				t.Errorf("wikipedia licence = %q", source.License)
			}
		}
		if source.ID == "wikidata" {
			hasWikidata = true
		}
	}
	if !hasWikipedia || !hasWikidata {
		t.Fatalf("sources = %+v, want wikipedia and wikidata", res.Sources)
	}
}

func TestTrackGeneratesFromRealSourcesAndCaches(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := env.svc.Track(context.Background(), track, false)

	if !res.Generated || res.NeedsSetup || res.Notice != "" {
		t.Fatalf("generated = %v, needsSetup = %v, notice = %q", res.Generated, res.NeedsSetup, res.Notice)
	}
	if !strings.HasPrefix(res.Summary, "Angels convirtió") {
		t.Fatalf("summary = %q", res.Summary)
	}
	if len(res.Sections) != 2 || res.Sections[0].Title != "Cómo nació" || res.Sections[1].Title != "Dato curioso" {
		t.Fatalf("sections = %+v", res.Sections)
	}
	if len(res.Facts) != 1 || res.Facts[0].Label != "Reino Unido" {
		t.Fatalf("facts = %+v, want the model's own", res.Facts)
	}
	if res.UpdatedAt != fixedNow.UnixMilli() {
		t.Fatalf("UpdatedAt = %d, want %d", res.UpdatedAt, fixedNow.UnixMilli())
	}
	if env.chat.Calls() != 1 {
		t.Fatalf("chat calls = %d, want 1", env.chat.Calls())
	}
	// The model must have received the source text, not a bare title to guess from.
	if !strings.Contains(env.chat.lastUser, "power ballad") {
		t.Error("the prompt did not carry the article text")
	}
	if strings.Contains(env.chat.lastUser, "api.example") {
		t.Error("the prompt leaked the endpoint")
	}

	beforeSite := env.site.counts()
	beforeCalls := env.chat.Calls()
	second := env.svc.Track(context.Background(), track, false)
	if second.Summary != res.Summary || !second.Generated || len(second.Sections) != len(res.Sections) {
		t.Fatalf("cached answer differs: %+v", second)
	}
	if env.site.counts() != beforeSite {
		t.Fatalf("a cached open reached the network: %+v -> %+v", beforeSite, env.site.counts())
	}
	if env.chat.Calls() != beforeCalls {
		t.Fatalf("a cached open called the model again: %d", env.chat.Calls())
	}
}

func TestTrackRefreshFetchesAndGeneratesAgain(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	env.svc.Track(context.Background(), track, false)
	before := env.site.counts()

	res := env.svc.Track(context.Background(), track, true)
	if !res.Generated {
		t.Fatalf("refresh did not generate: %+v", res)
	}
	if env.chat.Calls() != 2 {
		t.Fatalf("chat calls = %d, want 2", env.chat.Calls())
	}
	if after := env.site.counts(); after.search <= before.search {
		t.Fatalf("refresh did not re-run the lookups: %+v -> %+v", before, after)
	}
}

func TestSongfactsEnrichesAndCanBeTheOnlySource(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, false)
	srv := songfactsServer(t)
	sf := NewSongfacts(srv.Client(), "STEFANI/test")
	sf.base = srv.URL
	sf.gate = nil
	env.svc.songfacts = sf
	photoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, commonsFixture)
	}))
	defer photoSrv.Close()
	photos := NewCommons(photoSrv.Client(), "STEFANI/test")
	photos.base = photoSrv.URL
	photos.gate = nil
	env.svc.photos = photos

	// No Wikipedia article: Songfacts becomes the primary source and the
	// Commons gallery still enriches the panel.
	track := env.seed(t, "Weird Song", "Some Artist", "")
	res := env.svc.Track(context.Background(), track, false)
	if res.Primary.SourceID != "songfacts" || res.Subject != "song" {
		t.Fatalf("primary = %+v, subject = %q", res.Primary, res.Subject)
	}
	if !strings.Contains(res.Primary.Extract, "Thom Yorke wrote it in 1987") {
		t.Fatalf("extract = %q", res.Primary.Extract)
	}
	if len(res.Photos) != 2 || res.Photos[0].Title != "Radiohead live 2025" {
		t.Fatalf("photos = %+v", res.Photos)
	}
	foundSongfacts := false
	for _, source := range res.Sources {
		if source.ID == "songfacts" && source.Title == "Songfacts" && source.License == "© Songfacts" {
			foundSongfacts = true
		}
	}
	if !foundSongfacts {
		t.Fatalf("sources = %+v, want Songfacts", res.Sources)
	}
	if !res.NeedsSetup || res.Notice == "" {
		t.Fatalf("without a provider the panel should explain setup: %+v", res)
	}
}

func TestTrackWithoutSourcesDoesNotAskTheModel(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Pista inexistente", "Nadie", "")
	res := env.svc.Track(context.Background(), track, false)

	if res.Notice != msgNoSources {
		t.Fatalf("notice = %q, want %q", res.Notice, msgNoSources)
	}
	if res.Generated || res.Primary.Kind != "" {
		t.Fatalf("generated = %v, primary = %+v; there is nothing to write from", res.Generated, res.Primary)
	}
	if res.SearchURL == "" || !strings.Contains(res.SearchURL, "es.wikipedia.org") {
		t.Fatalf("SearchURL = %q", res.SearchURL)
	}
	if env.chat.Calls() != 0 {
		t.Fatalf("chat calls = %d, want 0", env.chat.Calls())
	}

	// The empty answer is cached too: opening the panel again is free.
	before := env.site.counts()
	env.svc.Track(context.Background(), track, false)
	if env.site.counts() != before {
		t.Fatalf("the empty answer was not cached: %+v -> %+v", before, env.site.counts())
	}
}

func TestTrackRejectsASameNamedSongByAnotherArtist(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Angels", "Otra Banda", "")
	res := env.svc.Track(context.Background(), track, false)

	if res.Primary.Kind != "" {
		t.Fatalf("accepted an article by another artist: %+v", res.Primary)
	}
	if res.Notice != msgNoSources {
		t.Fatalf("notice = %q", res.Notice)
	}
	if env.chat.Calls() != 0 {
		t.Fatalf("chat calls = %d, want 0", env.chat.Calls())
	}
}

func TestTrackFallsBackToTheArtistWhenThereIsNoSongArticle(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, false)
	track := env.seed(t, "Una cancion sin articulo", "Robbie Williams", "")
	res := env.svc.Track(context.Background(), track, false)

	if res.Primary.Kind != "artist" {
		t.Fatalf("primary = %+v, want the artist page as fallback", res.Primary)
	}
	if res.Subject != "artist" {
		t.Fatalf("subject = %q, want artist so the panel can say what the text is about", res.Subject)
	}
	if res.Artist != nil {
		t.Errorf("artist block = %+v; it would repeat the primary", res.Artist)
	}
}

func TestTrackReportsAModelAnswerThatBreaksTheContract(t *testing.T) {
	env := newAboutEnv(t, `{"summary":"demasiado corto"}`, true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := env.svc.Track(context.Background(), track, false)

	if res.Generated {
		t.Fatal("an invalid answer was shown as generated")
	}
	if res.Notice != msgAIFailed {
		t.Fatalf("notice = %q, want %q", res.Notice, msgAIFailed)
	}
	if res.Primary.Extract == "" {
		t.Fatal("the source text should still be there")
	}
	if env.chat.Calls() != 1 {
		t.Fatalf("chat calls = %d, want 1 (no retry loop)", env.chat.Calls())
	}
}

func TestTrackSurvivesEverySourceBeingDown(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	env.site.setDown(true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := env.svc.Track(context.Background(), track, false)

	if res.Notice != msgNetwork {
		t.Fatalf("notice = %q, want %q", res.Notice, msgNetwork)
	}
	if res.Primary.Kind != "" || res.Generated {
		t.Fatalf("primary = %+v, generated = %v; nothing was reachable", res.Primary, res.Generated)
	}
	if env.chat.Calls() != 0 {
		t.Fatalf("chat calls = %d, want 0", env.chat.Calls())
	}
}

func TestTrackKeepsTheCachedMaterialWhenTheRefreshFails(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, false)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	env.svc.Track(context.Background(), track, false)

	env.site.setDown(true)
	res := env.svc.Track(context.Background(), track, true)
	if res.Primary.Extract == "" {
		t.Fatal("a failed refresh threw away the cached material")
	}
	if res.Notice != msgNoAI {
		t.Fatalf("notice = %q, want the missing-provider notice", res.Notice)
	}
}

func TestTrackSkipsTheModelWhenTheSuiteDisablesIt(t *testing.T) {
	t.Setenv("STEFANI_DISABLE_AI", "1")
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := env.svc.Track(context.Background(), track, false)

	if env.chat.Calls() != 0 {
		t.Fatalf("chat calls = %d, want 0 with STEFANI_DISABLE_AI=1", env.chat.Calls())
	}
	if !res.NeedsSetup || res.Generated {
		t.Fatalf("needsSetup = %v, generated = %v", res.NeedsSetup, res.Generated)
	}
}

// A short Spanish article (the common case on es.wikipedia) leaves the model
// nothing to write from, so the service also fetches the English article for
// the prompt. The panel keeps showing the Spanish lead.
func TestTrackBringsTheEnglishArticleWhenTheSpanishOneIsThin(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Thin Song", "The Band", "")
	res := env.svc.Track(context.Background(), track, false)

	if res.Primary.Lang != "es" {
		t.Fatalf("primary lang = %q, want es: the panel speaks Spanish", res.Primary.Lang)
	}
	if len(res.Primary.Body) != 0 {
		t.Fatalf("the thin fixture should carry no body: %+v", res.Primary.Body)
	}
	if !strings.Contains(env.chat.lastUser, "single by The Band") {
		t.Fatal("the English context did not reach the prompt")
	}
	if !strings.Contains(env.chat.lastUser, `"id":"wiki-en"`) {
		t.Fatalf("the English article is missing from the prompt: %s", env.chat.lastUser)
	}
	var credited bool
	for _, source := range res.Sources {
		if source.ID == "wiki-en" {
			credited = true
		}
	}
	if !credited {
		t.Fatalf("sources = %+v, want the English article credited", res.Sources)
	}
}

// Source is what the panel paints first: the material, with no model call. A
// result with Generated false and no notice is the "summary still pending" signal.
func TestSourcePaintsTheMaterialWithoutAskingTheModel(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := env.svc.Source(context.Background(), track, false)

	if res.Primary.Kind != "song" || res.Primary.Extract == "" {
		t.Fatalf("primary = %+v, want the source text", res.Primary)
	}
	if res.Generated || res.Summary != "" {
		t.Fatalf("Source generated a summary: generated=%v summary=%q", res.Generated, res.Summary)
	}
	if res.NeedsSetup || res.Notice != "" {
		t.Fatalf("needsSetup=%v notice=%q; the panel reads no notice as 'still pending'", res.NeedsSetup, res.Notice)
	}
	if env.chat.Calls() != 0 {
		t.Fatalf("Source called the model %d times", env.chat.Calls())
	}
	if len(res.Sources) == 0 || len(res.Facts) != 0 || !res.DetailsPending {
		t.Fatalf("lead should expose its citation but defer details: %+v", res)
	}

	before := env.site.counts()
	if before.extract != 0 || before.wd != 0 {
		t.Fatalf("the lead waited on secondary calls: %+v", before)
	}
	full := env.svc.Track(context.Background(), track, false)
	if !full.Generated || full.DetailsPending || len(full.Facts) == 0 {
		t.Fatalf("Track after Source should finish the details and summary: %+v", full)
	}
	after := env.site.counts()
	if after.wd == 0 || after.extract == 0 {
		t.Fatalf("Track did not fill in the deferred context: %+v", after)
	}
	env.svc.Source(context.Background(), track, false)
	if env.site.counts() != after {
		t.Fatalf("reopening reached the network: %+v -> %+v", after, env.site.counts())
	}
}

func TestSourceReturnsTheCachedSummaryWithoutCallingTheModel(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, true)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	env.svc.Track(context.Background(), track, false) // generates and caches

	res := env.svc.Source(context.Background(), track, false)
	if !res.Generated || res.Summary == "" || len(res.Sections) != 2 {
		t.Fatalf("a cached summary should come back from Source: %+v", res)
	}
	if env.chat.Calls() != 1 {
		t.Fatalf("chat calls = %d, want 1 (Source never generates)", env.chat.Calls())
	}
}

func TestSourceReportsTheMissingProviderAndTheMissingSources(t *testing.T) {
	noAI := newAboutEnv(t, validAboutReply, false)
	track := noAI.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	res := noAI.svc.Source(context.Background(), track, false)
	if !res.NeedsSetup || res.Notice != msgNoAI || res.Generated {
		t.Fatalf("without provider: needsSetup=%v notice=%q generated=%v", res.NeedsSetup, res.Notice, res.Generated)
	}

	bare := newAboutEnv(t, validAboutReply, true)
	unknown := bare.seed(t, "Pista inexistente", "Nadie", "")
	res = bare.svc.Source(context.Background(), unknown, false)
	if res.Notice != msgNoSources || res.Primary.Kind != "" {
		t.Fatalf("without sources: notice=%q primary=%+v", res.Notice, res.Primary)
	}
	if bare.chat.Calls() != 0 {
		t.Fatalf("chat calls = %d, want 0", bare.chat.Calls())
	}
}

func TestSourceReturnsStaleMaterialWithoutWaitingOnNetwork(t *testing.T) {
	env := newAboutEnv(t, validAboutReply, false)
	track := env.seed(t, "Angels", "Robbie Williams", "Life thru a Lens")
	env.svc.Track(context.Background(), track, false)
	env.svc.now = func() time.Time { return fixedNow.Add(ttl + time.Hour) }
	before := env.site.counts()
	stale := env.svc.Source(context.Background(), track, false)
	if !stale.Stale || stale.Primary.Extract == "" || env.site.counts() != before {
		t.Fatalf("expected stale source without a network request: %+v, calls=%+v", stale, env.site.counts())
	}
	env.svc.Track(context.Background(), track, false)
	if env.site.counts() == before || env.svc.Source(context.Background(), track, false).Stale {
		t.Fatal("the second stage did not refresh the cache")
	}
}
