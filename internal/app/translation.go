package app

import (
	"context"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

const defaultTranslationTarget = "es"

// translationTargets are the languages the lyrics settings offer. Anything
// else falls back to Spanish, so the UI can never persist a typo as target.
var translationTargets = map[string]bool{
	"es": true, "en": true, "fr": true, "pt": true,
	"it": true, "de": true, "zh": true, "ja": true,
}

func normalizeTranslationTarget(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	if translationTargets[value] {
		return value
	}
	return defaultTranslationTarget
}

// TranslationDTO is the machine translation of a track's lyric lines, keyed
// by line id. It needs no AI provider.
type TranslationDTO struct {
	TrackID string            `json:"trackId"`
	Target  string            `json:"target"`
	Lines   map[string]string `json:"lines"`
	Source  string            `json:"source"`
	Notice  string            `json:"notice"`
}

// TranslateLyrics translates the stored lyric lines of a track with no AI
// provider: the cached rows first, then the chosen providers (Unison, Google
// Translate, Google Dictionary) in the order the listener set for whatever is
// missing. Only a complete answer is written to line_translations, so a
// partial one is retried on the next open.
func (a *App) TranslateLyrics(trackID, target string, providers []string) TranslationDTO {
	target = normalizeTranslationTarget(target)
	out := TranslationDTO{
		TrackID: trackID,
		Target:  target,
		Lines:   map[string]string{},
		Source:  "machine",
	}
	if a.translations == nil {
		out.Notice = "La traducción automática no está disponible."
		return out
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	lyrics, err := a.db.Lyrics(ctx, trackID)
	if err != nil || len(lyrics.Lines) == 0 {
		out.Notice = "No hay letra que traducir."
		return out
	}
	language := lyricSourceLanguage(lyrics)
	if language == "es" && target == "es" {
		return out
	}
	cached, _ := a.db.Translations(ctx, trackID, target)
	ids, texts := pendingLyricLines(lyrics.Lines, cached)
	if len(ids) > 0 {
		a.translatePending(ctx, &out, trackID, language, target, providers, ids, texts, cached)
	}
	for _, line := range lyrics.Lines {
		if text := cached[line.ID]; text != "" {
			out.Lines[line.ID] = text
		}
	}
	return out
}

// translatePending asks the translator for the missing lines and writes a
// complete answer to the cache. A partial answer is still painted.
func (a *App) translatePending(ctx context.Context, out *TranslationDTO, trackID, language, target string, providers, ids, texts []string, cached map[string]string) {
	translated, err := a.translations.Translate(ctx, texts, language, target, providers...)
	if err != nil {
		a.log.Warn("machine translation failed", "track", trackID, "error", err)
		out.Notice = "No se pudo traducir la letra."
		return
	}
	fresh, complete := freshTranslations(ids, translated)
	if complete {
		if err := a.db.SaveTranslations(ctx, trackID, target, "machine", fresh, time.Now()); err != nil {
			a.log.Warn("could not save translations", "track", trackID, "error", err)
		}
	}
	for id, text := range fresh {
		cached[id] = text
	}
}

// pendingLyricLines returns the lines of a document that still have no
// machine translation, skipping empty texts and repeated line ids.
func pendingLyricLines(lines []domain.Line, cached map[string]string) (ids, texts []string) {
	seen := map[string]bool{}
	for _, line := range lines {
		text := strings.TrimSpace(line.Text)
		if text == "" || cached[line.ID] != "" || seen[line.ID] {
			continue
		}
		seen[line.ID] = true
		ids = append(ids, line.ID)
		texts = append(texts, text)
	}
	return ids, texts
}

// freshTranslations maps the answer back to line ids. complete is false when
// any requested line came back empty: a partial answer is shown but not saved.
func freshTranslations(ids, translated []string) (map[string]string, bool) {
	fresh := make(map[string]string, len(ids))
	complete := true
	for i, id := range ids {
		if i >= len(translated) || translated[i] == "" {
			complete = false
			continue
		}
		fresh[id] = translated[i]
	}
	return fresh, complete
}
