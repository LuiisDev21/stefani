package storage

import (
	"context"
	"github.com/LuiisDev21/stefani/internal/domain"
	"reflect"
	"testing"
)

func TestPlaylistMembershipPreservesOtherTracks(t *testing.T) {
	ctx := context.Background()
	db := newTestDB(t)
	first, err := db.CreatePlaylist(ctx, domain.Playlist{Name: "Uno"})
	if err != nil {
		t.Fatal(err)
	}
	other, err := db.CreatePlaylist(ctx, domain.Playlist{Name: "Dos"})
	if err != nil {
		t.Fatal(err)
	}
	makeTrack := func(key string) string {
		id, err := db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderLocal, ProviderID: key, Title: key})
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	a, b, c := makeTrack("a"), makeTrack("b"), makeTrack("c")
	for _, id := range []string{a, b, b, c} {
		if err := db.AddToPlaylistUnique(ctx, first.ID, id); err != nil {
			t.Fatal(err)
		}
	}
	if err := db.AddToPlaylistUnique(ctx, other.ID, b); err != nil {
		t.Fatal(err)
	}
	found, err := db.TrackPlaylistIDs(ctx, b)
	if err != nil || len(found) != 2 {
		t.Fatalf("%v %v", found, err)
	}
	if err := db.RemoveTrackFromPlaylist(ctx, first.ID, b); err != nil {
		t.Fatal(err)
	}
	found, err = db.TrackPlaylistIDs(ctx, b)
	if err != nil || !reflect.DeepEqual(found, []string{other.ID}) {
		t.Fatalf("%v %v", found, err)
	}
	row, err := db.Playlist(ctx, first.ID)
	if err != nil || row.TrackCount != 2 {
		t.Fatalf("%+v %v", row, err)
	}
	if err := db.MovePlaylistItem(ctx, first.ID, 1, 0); err != nil {
		t.Fatal(err)
	}
}
