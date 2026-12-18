package app

import (
	"context"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

type playbackRecording struct {
	ready  chan struct{}
	studio domain.Track
	video  bool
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
		entry = cached.(*playbackRecording)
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
			// Confirm the alternative can resolve; if not, the original may
			// still play but we do not claim that its timings match.
			check, stop := context.WithTimeout(ctx, 7*time.Second)
			_, err := a.streamer.Resolve(check, preferred.Studio.ProviderID)
			stop()
			if err == nil {
				entry.studio = preferred.Studio
				entry.video = false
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
