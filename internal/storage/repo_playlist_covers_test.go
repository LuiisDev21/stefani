package storage

import (
	"context"
	"reflect"
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestPlaylistReturnsDistinctCoversAndPersistsOverride(t *testing.T) {
	ctx := context.Background()
	db := newTestDB(t)
	playlist, err := db.CreatePlaylist(ctx, domain.Playlist{Name: "Covers"})
	if err != nil {
		t.Fatal(err)
	}
	for i, artwork := range []string{"cover-b", "cover-a", "cover-b", "cover-c", "", "cover-d", "cover-e"} {
		id, err := db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderLocal, ProviderID: string(rune(65 + i)), Title: "Demo", ArtworkURL: artwork})
		if err != nil {
			t.Fatal(err)
		}
		if err := db.AddToPlaylist(ctx, playlist.ID, id); err != nil {
			t.Fatal(err)
		}
	}
	check := func(store *DB, wantArt string, wantSources []string) {
		t.Helper()
		got, err := store.Playlist(ctx, playlist.ID)
		if err != nil {
			t.Fatal(err)
		}
		listed, err := store.Playlists(ctx)
		if err != nil || len(listed) != 1 {
			t.Fatalf("list: %v %v", listed, err)
		}
		for _, entry := range []domain.Playlist{got, listed[0]} {
			if entry.Artwork != wantArt || !reflect.DeepEqual(entry.CoverSources, wantSources) || entry.TrackCount != 7 {
				t.Fatalf("cover = %q, sources = %v, count = %d", entry.Artwork, entry.CoverSources, entry.TrackCount)
			}
		}
	}
	want := []string{"cover-b", "cover-a", "cover-c", "cover-d"}
	check(db, "", want)
	if err := db.UpdatePlaylist(ctx, playlist.ID, "Cover", "Caption", "custom", true); err != nil {
		t.Fatal(err)
	}
	if err := db.UpdatePlaylist(ctx, playlist.ID, "Renamed", "Caption", "", false); err != nil {
		t.Fatal(err)
	}
	path := db.Path()
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	again, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer again.Close()
	check(again, "custom", []string{})
	if err := again.UpdatePlaylist(ctx, playlist.ID, "Renamed", "Caption", "", true); err != nil {
		t.Fatal(err)
	}
	check(again, "", want)
}
