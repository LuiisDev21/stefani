package app

import (
	"context"
	"sync"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/music"
)

const maxPlaybackRecordings = 256

type playbackRecording struct {
	ready  chan struct{}
	studio domain.Track
	video  bool
}

// recordingCache is a small session cache. In-flight resolutions are never
// evicted; once resolved, the oldest entry is dropped to keep long listening
// sessions bounded.
type recordingCache struct {
	mu      sync.Mutex
	entries map[string]*playbackRecording
	order   []string
}

func (c *recordingCache) Load(key string) (*playbackRecording, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[key]
	return entry, ok
}

func (c *recordingCache) LoadOrStore(key string, entry *playbackRecording) (*playbackRecording, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = make(map[string]*playbackRecording)
	}
	if existing, ok := c.entries[key]; ok {
		return existing, true
	}
	if len(c.entries) >= maxPlaybackRecordings {
		c.evictLocked()
	}
	c.entries[key] = entry
	c.order = append(c.order, key)
	return entry, false
}

func (c *recordingCache) evictLocked() {
	for i, key := range c.order {
		entry, ok := c.entries[key]
		if !ok {
			continue
		}
		select {
		case <-entry.ready:
			delete(c.entries, key)
			c.order = append(c.order[:i], c.order[i+1:]...)
			return
		default:
		}
	}
	// All entries are still resolving; keep them and allow a temporary exceed
	// rather than evicting a channel another goroutine is waiting on.
}

func (c *recordingCache) len() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.entries)
}

// A track keeps its queue/library identity. Only the recording's metadata and
// provider ID change. Range requests, recovery and lyrics must agree on that ID.
func (a *App) playbackRecording(ctx context.Context, track domain.Track) (domain.Track, bool) {
	if track.Provider != domain.ProviderYTMusic || track.AudioPath != "" || a.music == nil ||
		!a.streamable(track) {
		return track, false
	}

	entry := &playbackRecording{ready: make(chan struct{})}
	cached, waiting := a.recordings.LoadOrStore(track.ID, entry)
	if waiting {
		entry = cached
		select {
		case <-entry.ready:
		case <-ctx.Done():
			return track, false
		}
	} else {
		defer close(entry.ready)
		lookup, stop := context.WithTimeout(ctx, 3*time.Second)
		preferred := a.music.PreferredRecording(lookup, track)
		stop()
		entry.video = preferred.Video
		if preferred.Studio.ProviderID != "" && preferred.Studio.ProviderID != track.ProviderID {
			// Confirm the alternative can actually deliver bytes; the original may
			// still play but we do not claim that its timings match.
			check, stop := context.WithTimeout(ctx, 7*time.Second)
			stream, err := a.streamer.Resolve(check, preferred.Studio.ProviderID)
			if err == nil {
				probe, cancelProbe := context.WithTimeout(check, 1800*time.Millisecond)
				err = a.recordingProbe(probe, stream.URL)
				cancelProbe()
			}
			stop()
			if err == nil {
				entry.studio = preferred.Studio
				entry.video = false
			} else {
				a.log.Info("studio recording unavailable; keeping selected audio", "track", track.ID)
			}
		}
	}
	if studio := entry.studio; studio.ProviderID != "" {
		track.ProviderID = studio.ProviderID
		track.MatchRecordingDuration = true
		if studio.Title != "" {
			track.Title = studio.Title
		}
		if studio.Artist != "" {
			track.Artist = studio.Artist
		}
		track.Album = studio.Album
		track.DurationMs = studio.DurationMs
	}
	return track, entry.video
}

type preparedStream struct {
	stream music.StreamURL
	err    error
}

// Resolve the selected stream while the catalogue checks which recording it is.
// Do not deliver a byte until that decision is final: if a verified studio
// counterpart wins, lyrics and audio must still use the same recording.
func (a *App) resolvePlaybackStream(ctx context.Context, track domain.Track) (domain.Track, music.StreamURL, error) {
	if existing, ok := a.recordings.Load(track.ID); ok {
		select {
		case <-existing.ready:
			recording, _ := a.playbackRecording(ctx, track)
			stream, err := a.streamer.Resolve(ctx, recording.ProviderID)
			return recording, stream, err
		default:
		}
	}

	originalCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	original := make(chan preparedStream, 1)
	go func() {
		stream, err := a.streamer.Resolve(originalCtx, track.ProviderID)
		original <- preparedStream{stream: stream, err: err}
	}()

	recording, _ := a.playbackRecording(ctx, track)
	if recording.ProviderID != track.ProviderID {
		cancel()
		stream, err := a.streamer.Resolve(ctx, recording.ProviderID)
		return recording, stream, err
	}
	select {
	case result := <-original:
		return recording, result.stream, result.err
	case <-ctx.Done():
		return recording, music.StreamURL{}, ctx.Err()
	}
}
