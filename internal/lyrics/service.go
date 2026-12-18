package lyrics

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/storage"
)

// Logger is the logging surface the service needs.
type Logger interface {
	Info(msg string, args ...any)
	Warn(msg string, args ...any)
}

// Service resolves lyrics for a track: local sidecar file first, then LRCLIB,
// always caching the result in SQLite.
type Service struct {
	db      *storage.DB
	lib     *LRCLIB
	sources *SourceClient
	log     Logger
}

// NewService wires the lyric service.
func NewService(db *storage.DB, lib *LRCLIB, log Logger) *Service {
	return &Service{db: db, lib: lib, log: log}
}

// WithSources enables the public lyric providers (stream, Unison, NetEase).
func (s *Service) WithSources(c *SourceClient) *Service {
	s.sources = c
	return s
}

// ForTrack returns lyrics for a track, fetching them when not cached. refresh
// forces a provider lookup even if a document exists.
func (s *Service) ForTrack(ctx context.Context, track domain.Track, refresh bool) (domain.Lyrics, error) {
	return s.ForTrackSources(ctx, track, refresh, nil)
}

// ForTrackSources resolves lyrics trying the enabled source IDs in order. A
// nil order keeps the historical LRCLIB-only path (used by tests and offline
// builds); an explicit order with the source pipeline wired is respected.
func (s *Service) ForTrackSources(ctx context.Context, track domain.Track, refresh bool, order []string) (domain.Lyrics, error) {
	if s.sources == nil {
		return s.forTrackLRCLIB(ctx, track, refresh)
	}
	if order == nil {
		order = defaultLyricSources
	}
	if track.Provider == "demo" {
		if !refresh {
			if cached, err := s.db.Lyrics(ctx, track.ID); err == nil && len(cached.Lines) > 0 {
				return cached, nil
			}
		}
		return domain.Lyrics{}, ErrNoLyrics
	}
	if !refresh {
		if cached, err := s.db.Lyrics(ctx, track.ID); err == nil && len(cached.Lines) > 0 {
			switch cached.Provider {
			case "file", "demo", "local":
				return cached, nil
			}
			// Online lyrics are cached against the actual recording, not the queue ID.
			if providerAllowed(cached.Provider, order) && (track.Provider != domain.ProviderYTMusic || strings.HasSuffix(cached.Source, "#"+track.ProviderID)) {
				return cached, nil
			}
		}
	}
	if path := sidecarPath(track.AudioPath); path != "" {
		doc, err := s.importPath(ctx, track, path)
		if err == nil {
			return doc, nil
		}
		s.log.Warn("sidecar lyrics could not be read", "path", path, "error", err)
	}
	docs := s.resolveSources(ctx, track, order)
	if len(docs) == 0 {
		return domain.Lyrics{}, ErrNoLyrics
	}
	picked := docs[0]
	result := domain.Lyrics{
		TrackID:  track.ID,
		Provider: picked.provider,
		Language: picked.lang,
		Sync:     syncOf(picked.lines),
		Source:   picked.sourceID + "#" + track.ProviderID,
		License:  picked.license,
		Lines:    picked.lines,
	}
	if err := s.db.SaveLyrics(ctx, result); err != nil {
		return domain.Lyrics{}, err
	}
	if saved, err := s.db.Lyrics(ctx, track.ID); err == nil {
		return saved, nil
	}
	return result, nil
}

func providerAllowed(provider string, order []string) bool {
	for _, id := range order {
		if sourceProvider(strings.TrimSpace(id)) == provider {
			return true
		}
	}
	return false
}

func (s *Service) resolveSources(ctx context.Context, track domain.Track, order []string) []sourceDoc {
	var streamDocs, unisonDocs, neteaseDocs, lrclibDocs map[string][]sourceDoc
	streamFetched, unisonFetched, neteaseFetched, lrclibFetched := false, false, false, false
	for _, raw := range order {
		sid := strings.TrimSpace(raw)
		if sid == "" || sid == "__none__" {
			continue
		}
		var docs []sourceDoc
		switch {
		case isStreamSource(sid):
			if !streamFetched {
				streamDocs = s.sources.streamDocs(ctx, track)
				streamFetched = true
			}
			docs = streamDocs[sid]
		case strings.HasPrefix(sid, "unison-"):
			if !unisonFetched {
				unisonDocs = s.sources.unisonDocs(ctx, track)
				unisonFetched = true
			}
			docs = unisonDocs[sid]
		case strings.HasPrefix(sid, "netease-"):
			if !neteaseFetched {
				neteaseDocs = s.sources.neteaseDocs(ctx, track)
				neteaseFetched = true
			}
			docs = neteaseDocs[sid]
		case sid == "lrclib-line" || sid == "lrclib-plain":
			if !lrclibFetched {
				lrclibDocs = s.lrclibSourceDocs(ctx, track)
				lrclibFetched = true
			}
			docs = lrclibDocs[sid]
		}
		if len(docs) > 0 {
			return docs
		}
	}
	return nil
}

func (s *Service) lrclibSourceDocs(ctx context.Context, track domain.Track) map[string][]sourceDoc {
	out := map[string][]sourceDoc{}
	if s.lib == nil {
		return out
	}
	remote, err := s.lib.Lookup(ctx, track)
	if err != nil {
		return out
	}
	doc, err := s.buildLRCLIB(track, remote)
	if err != nil {
		return out
	}
	id := "lrclib-line"
	if doc.Sync == domain.SyncUnsynced {
		id = "lrclib-plain"
	}
	out[id] = append(out[id], sourceDoc{
		sourceID: id, provider: "lrclib", lines: doc.Lines, lang: doc.Language,
		license: doc.License, detail: doc.Source,
	})
	return out
}

func (s *Service) forTrackLRCLIB(ctx context.Context, track domain.Track, refresh bool) (domain.Lyrics, error) {
	if !refresh {
		if cached, err := s.db.Lyrics(ctx, track.ID); err == nil && len(cached.Lines) > 0 {
			return cached, nil
		}
	}

	if path := sidecarPath(track.AudioPath); path != "" {
		doc, err := s.importPath(ctx, track, path)
		if err == nil {
			return doc, nil
		}
		s.log.Warn("sidecar lyrics could not be read", "path", path, "error", err)
	}

	if s.lib == nil {
		return domain.Lyrics{}, ErrNoLyrics
	}
	remote, err := s.lib.Lookup(ctx, track)
	if err != nil {
		if errors.Is(err, ErrNoLyrics) {
			return domain.Lyrics{}, ErrNoLyrics
		}
		return domain.Lyrics{}, err
	}
	if remote == nil {
		return domain.Lyrics{}, ErrNoLyrics
	}
	doc, err := s.buildLRCLIB(track, remote)
	if err != nil {
		return domain.Lyrics{}, err
	}
	if err := s.db.SaveLyrics(ctx, doc); err != nil {
		return domain.Lyrics{}, err
	}
	saved, err := s.db.Lyrics(ctx, track.ID)
	if err != nil {
		return doc, nil
	}
	return saved, nil
}

func (s *Service) buildLRCLIB(track domain.Track, remote *RemoteLyrics) (domain.Lyrics, error) {
	doc := domain.Lyrics{
		TrackID:  track.ID,
		Provider: "lrclib",
		Language: "en",
		License:  "LRCLIB community database, cached locally for private study",
	}
	if file := stringValue(remote.Lyricsfile); strings.TrimSpace(file) != "" {
		if lines, ok := parseLyricsfile(file); ok {
			doc.Source = fmt.Sprintf("lrclib:lyricsfile#%d", remote.ID)
			doc.Sync = syncOf(lines)
			doc.Lines = lines
			return doc, nil
		}
	}
	raw := stringValue(remote.SyncedLyrics)
	source := "lrclib:synced"
	if raw == "" {
		raw = stringValue(remote.PlainLyrics)
		source = "lrclib:plain"
	}
	parsed := Parse(raw)
	if len(parsed.Lines) == 0 {
		return domain.Lyrics{}, ErrNoLyrics
	}
	doc.Source = fmt.Sprintf("%s#%d", source, remote.ID)
	doc.Sync = parsed.Sync
	doc.Lines = parsed.Lines
	return doc, nil
}

// ImportFile stores a lyric file chosen by the user for a track.
func (s *Service) ImportFile(ctx context.Context, track domain.Track, path string) (domain.Lyrics, error) {
	return s.importPath(ctx, track, path)
}

func (s *Service) importPath(ctx context.Context, track domain.Track, path string) (domain.Lyrics, error) {
	info, err := os.Stat(path)
	if err != nil {
		return domain.Lyrics{}, fmt.Errorf("read lyrics file: %w", err)
	}
	if info.Size() > 4<<20 {
		return domain.Lyrics{}, fmt.Errorf("lyrics file is too large (limit 4 MB)")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return domain.Lyrics{}, fmt.Errorf("read lyrics file: %w", err)
	}
	parsed := Parse(string(raw))
	if len(parsed.Lines) == 0 {
		return domain.Lyrics{}, fmt.Errorf("the file contains no lyric lines")
	}
	doc := domain.Lyrics{
		TrackID:  track.ID,
		Provider: "file",
		Language: "en",
		Sync:     parsed.Sync,
		Source:   filepath.Base(path),
		License:  "provided by the user",
		Lines:    parsed.Lines,
	}
	if err := s.db.SaveLyrics(ctx, doc); err != nil {
		return domain.Lyrics{}, err
	}
	return s.db.Lyrics(ctx, track.ID)
}

// Delete removes the cached document for a track.
func (s *Service) Delete(ctx context.Context, trackID string) error {
	return s.db.DeleteLyrics(ctx, trackID)
}

// sidecarPath returns the .lrc next to an audio file, if it exists.
func sidecarPath(audioPath string) string {
	if audioPath == "" {
		return ""
	}
	candidate := strings.TrimSuffix(audioPath, filepath.Ext(audioPath)) + ".lrc"
	if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
		return candidate
	}
	return ""
}
