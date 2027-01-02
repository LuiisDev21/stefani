package app

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/lyrics"
	"github.com/LuiisDev21/stefani/internal/music"
)

type recordingFixture struct {
	fakeCatalog
	result music.Recording
	calls  int
}

func (f *recordingFixture) PreferredRecording(context.Context, domain.Track) music.Recording {
	f.calls++
	return f.result
}

func TestPlaybackAndLyricsUseTheSameRecording(t *testing.T) {
	const clip = "clip_000001"
	const studio = "song_000001"
	for _, variant := range []string{"studio", "video only", "studio unavailable", "studio bytes denied"} {
		t.Run(variant, func(t *testing.T) {
			cat := &recordingFixture{result: music.Recording{Video: true}}
			if variant != "video only" {
				cat.result.Studio = domain.Track{ProviderID: studio, Title: "Song", Artist: "Artist", Album: "Album", DurationMs: 200000}
			}
			var ids []string
			runner := music.NewYtDlpWithRunner("yt-dlp", func(_ context.Context, _ string, args ...string) ([]byte, []byte, error) {
				last := args[len(args)-1]
				for _, id := range []string{clip, studio} {
					if strings.HasSuffix(last, id) {
						ids = append(ids, id)
					}
				}
				if variant == "studio unavailable" && strings.HasSuffix(last, studio) {
					return nil, nil, errors.New("unavailable")
				}
				return []byte(testStreamURL + "\n"), nil, nil
			}, nil, time.Hour)
			cfg := config.Default()
			cfg.Features.YouTubeMusic = true
			env := newTestEnvFull(t, cfg, runner, cat)
			env.app.recordingProbe = func(_ context.Context, _ string) error {
				if variant == "studio bytes denied" {
					return errors.New("media edge returned 403")
				}
				return nil
			}
			ctx := context.Background()
			id, err := env.db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderYTMusic, ProviderID: clip, Title: "Song (Official Video)", Artist: "Artist", DurationMs: 240000})
			if err != nil {
				t.Fatal(err)
			}
			err = env.db.SaveLyrics(ctx, domain.Lyrics{TrackID: id, Provider: "lrclib", Sync: domain.SyncLine, Lines: []domain.Line{{Text: "First line", StartMs: 1000, EndMs: 5600}}})
			if err != nil {
				t.Fatal(err)
			}
			lyric, err := env.app.Lyrics(id, false)
			if err != nil || !lyric.Available || len(lyric.Lines) != 1 {
				t.Fatalf("lyrics %v %v", lyric, err)
			}
			want := clip
			if variant == "studio" {
				want = studio
			}
			if want == studio && (lyric.Sync != "LINE" || lyric.Lines[0].StartMs != 1000) {
				t.Fatalf("studio lyric: %+v", lyric)
			}
			if want == clip && (lyric.Sync != "UNSYNCED" || lyric.Lines[0].StartMs != 0 || lyric.Notice == "") {
				t.Fatalf("video lyric: %+v", lyric)
			}
			if _, err = env.app.ResolveAudioSource(id); err != nil {
				t.Fatal(err)
			}
			if _, err = env.app.RecoverTrackStream(id); err != nil {
				t.Fatal(err)
			}
			if len(ids) < 2 || ids[len(ids)-1] != want || ids[len(ids)-2] != want {
				t.Fatalf("resolution and recovery: %v; want %s", ids, want)
			}
			if cat.calls != 1 {
				t.Fatalf("lookups: %d", cat.calls)
			}
			original, err := env.db.Track(ctx, id)
			if err != nil || original.ProviderID != clip || original.DurationMs != 240000 {
				t.Fatalf("mutated library: %+v %v", original, err)
			}
		})
	}
}

func TestStudioLookupRejectsLyricsForDifferentLength(t *testing.T) {
	var calls int
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/get":
			calls++
			if q := r.URL.Query(); q.Get("duration") != "200" || q.Get("track_name") != "Song" {
				t.Errorf("lookup used the video metadata: %s", q.Encode())
			}
			io.WriteString(w, "{\"id\":1,\"trackName\":\"Song\",\"artistName\":\"Artist\",\"duration\":240,\"syncedLyrics\":\"[00:28.00]Wrong cut\"}")
		case "/search":
			io.WriteString(w, "[{\"id\":2,\"trackName\":\"Song\",\"artistName\":\"Artist\",\"duration\":201,\"syncedLyrics\":\"[00:01.00]Correct cut\"}]")
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	cat := &recordingFixture{result: music.Recording{Video: true, Studio: domain.Track{ProviderID: "song_000001", Title: "Song", Artist: "Artist", Album: "Album", DurationMs: 200000}}}
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	env := newTestEnvFull(t, cfg, fakeStreamer(t), cat)
	env.app.recordingProbe = func(context.Context, string) error { return nil }
	env.app.lyrics = lyrics.NewService(env.db, lyrics.NewLRCLIB(time.Second).WithBaseURL(server.URL), env.app.log).WithSources(lyrics.NewSourceClient(time.Second))
	id, err := env.db.SaveTrack(context.Background(), domain.Track{Provider: domain.ProviderYTMusic, ProviderID: "clip_000001", Title: "Song (Official Video)", Artist: "Artist", DurationMs: 240000})
	if err != nil {
		t.Fatal(err)
	}
	dto, err := env.app.LyricsWithSources(id, false, []string{"lrclib-line"})
	if err != nil || !dto.Available || len(dto.Lines) != 1 || dto.Lines[0].StartMs != 1000 || !strings.HasSuffix(dto.Source, "#song_000001") || calls != 1 {
		t.Fatalf("lyrics=%+v error=%v calls=%d", dto, err, calls)
	}
}

type overlapCatalog struct {
	fakeCatalog
	originalStarted <-chan struct{}
	result          music.Recording
}

func (c *overlapCatalog) PreferredRecording(ctx context.Context, _ domain.Track) music.Recording {
	// A sequential implementation would wait here until the context expires.
	select {
	case <-c.originalStarted:
		return c.result
	case <-ctx.Done():
		return music.Recording{}
	}
}

func TestPlaybackStartsResolvingBeforeRecordingDecision(t *testing.T) {
	const clip = "clip_000001"
	const studio = "song_000001"
	originalStarted := make(chan struct{})
	var once sync.Once
	runner := music.NewYtDlpWithRunner("yt-dlp", func(ctx context.Context, _ string, args ...string) ([]byte, []byte, error) {
		if strings.HasSuffix(args[len(args)-1], clip) {
			once.Do(func() { close(originalStarted) })
			<-ctx.Done()
			return nil, nil, ctx.Err()
		}
		return []byte(testStreamURL + "\n"), nil, nil
	}, nil, time.Hour)
	catalog := &overlapCatalog{
		originalStarted: originalStarted,
		result:          music.Recording{Video: true, Studio: domain.Track{ProviderID: studio, DurationMs: 210000}},
	}
	cfg := config.Default()
	cfg.Features.YouTubeMusic = true
	env := newTestEnvFull(t, cfg, runner, catalog)
	env.app.recordingProbe = func(_ context.Context, _ string) error { return nil }
	track := domain.Track{ID: "cold-track", Provider: domain.ProviderYTMusic, ProviderID: clip}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	selected, stream, err := env.app.resolvePlaybackStream(ctx, track)
	if err != nil || selected.ProviderID != studio || stream.VideoID != studio {
		t.Fatalf("did not choose the verified studio recording after parallel startup: %s %s %v", selected.ProviderID, stream.VideoID, err)
	}
}

func TestRecordingCacheIsBoundedAndKeepsInFlightEntries(t *testing.T) {
	var cache recordingCache
	inFlight := &playbackRecording{ready: make(chan struct{})}
	if got, loaded := cache.LoadOrStore("in-flight", inFlight); loaded || got != inFlight {
		t.Fatalf("first store: got=%p loaded=%v", got, loaded)
	}
	// Same key while in flight returns the existing entry.
	if got, loaded := cache.LoadOrStore("in-flight", &playbackRecording{ready: make(chan struct{})}); !loaded || got != inFlight {
		t.Fatalf("second store: got=%p loaded=%v", got, loaded)
	}
	for i := 0; i < maxPlaybackRecordings+20; i++ {
		key := fmt.Sprintf("track-%03d", i)
		entry := &playbackRecording{ready: make(chan struct{})}
		close(entry.ready)
		cache.LoadOrStore(key, entry)
	}
	if cache.len() > maxPlaybackRecordings {
		t.Fatalf("cache len = %d, want <= %d", cache.len(), maxPlaybackRecordings)
	}
	if entry, ok := cache.Load("track-000"); ok || entry != nil {
		t.Fatal("old completed entry should have been evicted")
	}
	if entry, ok := cache.Load("in-flight"); !ok || entry != inFlight {
		t.Fatal("in-flight entry must not be evicted")
	}
	close(inFlight.ready)
}
