package lyrics

import (
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// These pin the scoring before pickBest and pickBestSummary are merged: same
// candidates in, same winner out.

func TestPickBestSummaryPrefersTheExactTitle(t *testing.T) {
	track := domain.Track{Title: "Night Drive", Artist: "Ana", DurationMs: 200_000}
	results := []SearchSummary{
		{TrackName: "Night Drive (Live)", ArtistName: "Ana", Duration: 200, HasSyncedLyrics: true},
		{TrackName: "Night Drive", ArtistName: "Ana", Duration: 200, HasSyncedLyrics: true},
	}
	if got := pickBestSummary(results, track); got == nil || got.TrackName != "Night Drive" {
		t.Fatalf("ganó %+v", got)
	}
}

func TestPickBestSummaryScoresDurationAndArtist(t *testing.T) {
	track := domain.Track{Title: "Night Drive", Artist: "Ana", DurationMs: 200_000}
	results := []SearchSummary{
		{TrackName: "Night Drive", ArtistName: "Otra", Duration: 230, HasPlainLyrics: true},
		{TrackName: "Night Drive", ArtistName: "Ana", Duration: 201, HasPlainLyrics: true},
	}
	if got := pickBestSummary(results, track); got == nil || got.ArtistName != "Ana" {
		t.Fatalf("ganó %+v", got)
	}
}

func TestPickBestSummarySkipsInstrumentalAndEmpty(t *testing.T) {
	track := domain.Track{Title: "Night Drive", Artist: "Ana"}
	results := []SearchSummary{
		{TrackName: "Night Drive", ArtistName: "Ana", Instrumental: true},
		{TrackName: "Night Drive", ArtistName: "Ana"},
	}
	if got := pickBestSummary(results, track); got != nil {
		t.Fatalf("debería ser nil, fue %+v", got)
	}
}

func TestPickBestPrefersWordSyncOnATie(t *testing.T) {
	track := domain.Track{Title: "Night Drive", Artist: "Ana", DurationMs: 200_000}
	synced := "[00:01.00]hola"
	results := []RemoteLyrics{
		{TrackName: "Night Drive", ArtistName: "Ana", Duration: 200, SyncedLyrics: &synced},
		{TrackName: "Night Drive", ArtistName: "Ana", Duration: 200, SyncedLyrics: &synced, HasWordSync: true},
	}
	if got := pickBest(results, track); got == nil || !got.HasWordSync {
		t.Fatalf("ganó %+v", got)
	}
}

func TestPickBestSkipsRecordsWithoutLyrics(t *testing.T) {
	track := domain.Track{Title: "Night Drive", Artist: "Ana"}
	empty := ""
	results := []RemoteLyrics{
		{TrackName: "Night Drive", ArtistName: "Ana", SyncedLyrics: &empty},
		{TrackName: "Night Drive", ArtistName: "Ana", Instrumental: true},
	}
	if got := pickBest(results, track); got != nil {
		t.Fatalf("debería ser nil, fue %+v", got)
	}
}

// The previous behaviour kept the first candidate on a tie.
func TestPickBestSummaryKeepsTheFirstOnATie(t *testing.T) {
	track := domain.Track{Title: "Night Drive", Artist: "Ana"}
	results := []SearchSummary{
		{TrackName: "Night Drive", ArtistName: "Ana", HasPlainLyrics: true},
		{TrackName: "Night Drive", ArtistName: "Ana", HasPlainLyrics: true},
	}
	if got := pickBestSummary(results, track); got == nil || got != &results[0] {
		t.Fatalf("ganó %+v", got)
	}
}
