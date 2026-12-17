package about

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/ai"
	"github.com/LuiisDev21/stefani/internal/brand"
	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/storage"
)

const (
	// ttl is how long the sources and the summary are trusted. Wikipedia
	// articles do not change by the hour; a month keeps the panel instant
	// without turning stale.
	ttl = 30 * 24 * time.Hour

	msgNoAI = "Configura un proveedor de IA en Ajustes para leer un resumen en español. " +
		"Mientras tanto se muestra el texto de la fuente."
	msgNoSources = "No encontré fuentes verificadas para esta canción."
	msgNetwork   = "No se pudo consultar la fuente. Revisa la conexión e inténtalo de nuevo."
	msgAIFailed  = "No se pudo generar el resumen con IA. Se muestra el texto de la fuente."
)

// ConfigFunc returns the current AI configuration and key, like the phonetics
// service. An error means there is no usable provider.
type ConfigFunc func() (config.LLM, string, error)

// Logger is the logging surface.
type Logger interface {
	Info(msg string, args ...any)
	Warn(msg string, args ...any)
}

// Chatter is the one AI call this package needs; *ai.Client satisfies it.
type Chatter interface {
	ChatJSON(ctx context.Context, cfg ai.Config, system, user string) ([]byte, error)
}

// Service builds the About panel for a track.
type Service struct {
	db        *storage.DB
	wiki      *Wikipedia
	wd        *Wikidata
	photos    *Commons
	songfacts *Songfacts
	client    Chatter
	llm       ConfigFunc
	log       Logger
	now       func() time.Time
}

// NewService wires the service with the public Wikipedia, Wikidata, Wikimedia
// Commons and Songfacts hosts.
func NewService(db *storage.DB, client *ai.Client, llm ConfigFunc, log Logger) *Service {
	agent := brand.Name + "/" + brand.Version + " (+https://github.com/LuiisDev21/stefani)"
	httpClient := &http.Client{Timeout: 15 * time.Second}
	return &Service{
		db:        db,
		wiki:      NewWikipedia(httpClient, agent),
		wd:        NewWikidata(httpClient, agent),
		photos:    NewCommons(httpClient, agent),
		songfacts: NewSongfacts(httpClient, agent),
		client:    client,
		llm:       llm,
		log:       log,
		now:       time.Now,
	}
}

func (s *Service) clock() time.Time {
	if s.now != nil {
		return s.now()
	}
	return time.Now()
}

// Track returns what the panel needs for a track: the sources' material, the
// AI summary when there is a provider, and the flags the UI reads to explain
// why a part is missing. It reports predictable states as fields, never as an
// error: an offline machine is a notice, not a crash.
func (s *Service) Track(ctx context.Context, track domain.Track, refresh bool) Result {
	now := s.clock()
	res := Result{SearchURL: searchURL(track)}
	material, notice, _ := s.materialFor(ctx, track, refresh, false, now)
	if notice != "" {
		res.Notice = notice
		return res
	}
	applyMaterial(&res, material)
	if material.Primary.Kind == "" {
		res.Notice = msgNoSources
		return res
	}

	if material.Primary.Kind != "song" {
		return res
	}

	llm, key, ok := s.provider()
	if !ok {
		res.NeedsSetup = true
		res.Notice = msgNoAI
		return res
	}
	if !refresh {
		if gen, at, ok := s.cachedGeneration(ctx, track.ID, llm.Model, now, material.FetchedAt); ok {
			applyGeneration(&res, gen, at)
			return res
		}
	}

	gen, err := s.generate(ctx, track, material, llm, key)
	if err != nil {
		if s.log != nil {
			s.log.Warn("about: no se pudo generar el resumen", "track", track.ID, "err", err)
		}
		res.Notice = msgAIFailed
		return res
	}
	s.saveGeneration(ctx, track.ID, gen, llm.Model, now)
	applyGeneration(&res, gen, now.UnixMilli())
	return res
}

// Source returns the same panel without calling the model: the sources'
// material and, if there is one fresh, the cached summary. The panel paints
// this as soon as it arrives so the reader is not left in front of a spinner
// while the AI writes, and only then asks Track for the blocks. A result with
// Available true, Generated false, no notice and no NeedsSetup is the signal
// that a summary is still pending.
func (s *Service) Source(ctx context.Context, track domain.Track, refresh bool) Result {
	now := s.clock()
	res := Result{SearchURL: searchURL(track)}
	material, notice, stale := s.materialFor(ctx, track, refresh, true, now)
	res.Stale = stale
	res.DetailsPending = material.Partial
	if notice != "" {
		res.Notice = notice
		return res
	}
	applyMaterial(&res, material)
	if material.Primary.Kind == "" {
		res.Notice = msgNoSources
		return res
	}
	if material.Primary.Kind != "song" {
		return res
	}

	llm, _, ok := s.provider()
	if !ok {
		res.NeedsSetup = true
		res.Notice = msgNoAI
		return res
	}
	if !refresh {
		if gen, at, ok := s.cachedGeneration(ctx, track.ID, llm.Model, now, material.FetchedAt); ok {
			applyGeneration(&res, gen, at)
		}
	}
	return res
}

// materialFor returns the cached material for a track, or resolves it when the
// cache is stale, missing or refresh was asked. notice is set only when there
// is nothing to show at all: the lookup failed and no cache exists.
func (s *Service) materialFor(ctx context.Context, track domain.Track, refresh, leadOnly bool, now time.Time) (Material, string, bool) {
	row, hasRow, _ := s.db.AboutSource(ctx, track.ID)
	var cached Material
	valid := hasRow && json.Unmarshal(row.Payload, &cached) == nil && cached.Version > 0
	fresh := valid && now.Sub(row.FetchedAt) < ttl && cached.Version >= materialVersion
	save := func(material Material, at time.Time) {
		if encoded, err := json.Marshal(material); err == nil {
			_ = s.db.SaveAboutSource(ctx, track.ID, encoded, at)
		}
	}
	if !refresh && fresh {
		if !leadOnly && cached.Partial {
			cached = s.enrich(ctx, track, cached)
			save(cached, row.FetchedAt)
		}
		return cached, "", false
	}
	if !refresh && leadOnly && valid {
		return cached, "", true
	}

	found, err := s.resolveLead(ctx, track)
	if err != nil {
		if valid {
			return cached, "", true
		}
		if s.log != nil {
			s.log.Warn("about: no se pudo consultar la fuente", "track", track.ID, "err", err)
		}
		return Material{}, msgNetwork, false
	}
	found.FetchedAt = now.UnixMilli()
	if !leadOnly && found.Partial {
		found = s.enrich(ctx, track, found)
	}
	save(found, now)
	return found, "", false
}

// provider reports the configured provider and key. It is false when the user
// has not set one up, or when the test suite disabled AI on purpose.
func (s *Service) provider() (config.LLM, string, bool) {
	if s.llm == nil {
		return config.LLM{}, "", false
	}
	llm, key, err := s.llm()
	if err != nil || strings.TrimSpace(llm.BaseURL) == "" || key == "" || os.Getenv("STEFANI_DISABLE_AI") == "1" {
		return llm, key, false
	}
	return llm, key, true
}

// cachedGeneration returns the stored summary when it is fresh, was written by
// the current model and is not older than the material it was based on. A
// material refresh (new sources or photos) therefore regenerates once.
func (s *Service) cachedGeneration(ctx context.Context, trackID, model string, now time.Time, minAt int64) (Generation, int64, bool) {
	cached, ok, _ := s.db.AboutSummary(ctx, trackID)
	if !ok || now.Sub(cached.GeneratedAt) >= ttl || cached.Model != model || cached.GeneratedAt.UnixMilli() < minAt {
		return Generation{}, 0, false
	}
	var sections []Section
	var facts []Fact
	if json.Unmarshal(cached.Sections, &sections) != nil || json.Unmarshal(cached.Facts, &facts) != nil {
		return Generation{}, 0, false
	}
	return Generation{Summary: cached.Summary, Sections: sections, Facts: facts}, cached.GeneratedAt.UnixMilli(), true
}

func (s *Service) saveGeneration(ctx context.Context, trackID string, gen Generation, model string, at time.Time) {
	sections, _ := json.Marshal(gen.Sections)
	facts, _ := json.Marshal(gen.Facts)
	_ = s.db.SaveAboutSummary(ctx, trackID, storage.AboutSummary{
		Summary:     gen.Summary,
		Sections:    sections,
		Facts:       facts,
		Model:       model,
		GeneratedAt: at,
	})
}

func (s *Service) generate(ctx context.Context, track domain.Track, material Material, llm config.LLM, key string) (Generation, error) {
	raw, err := s.client.ChatJSON(ctx, chatConfig(llm, key), systemPrompt(), userPrompt(track, material))
	if err != nil {
		return Generation{}, err
	}
	return parseGeneration(raw, knownSourceIDs(material))
}

// applyMaterial copies the source side of a Result: what the panel can show
// without the model.
func applyMaterial(res *Result, material Material) {
	res.Primary = material.Primary
	res.Subject = material.Primary.Kind
	res.Artist = material.Artist
	res.Photos = material.Photos
	res.Sources = material.Sources
	res.Facts = limitFacts(material.Facts, 5)
}

func applyGeneration(res *Result, gen Generation, at int64) {
	res.Summary = gen.Summary
	res.Sections = gen.Sections
	if len(gen.Facts) > 0 {
		res.Facts = limitFacts(gen.Facts, 4)
	}
	res.Generated = true
	res.NeedsSetup = false
	res.Notice = ""
	res.UpdatedAt = at
}

func chatConfig(llm config.LLM, key string) ai.Config {
	return ai.Config{
		Provider:    llm.Provider,
		SessionID:   ai.SessionID(llm.ClientID, "about"),
		BaseURL:     llm.BaseURL,
		Model:       llm.Model,
		APIKey:      key,
		Temperature: llm.Temperature,
		Timeout:     time.Duration(llm.TimeoutSeconds) * time.Second,
		MaxRetries:  llm.MaxRetries,
		JSONMode:    llm.JSONMode,
	}
}
