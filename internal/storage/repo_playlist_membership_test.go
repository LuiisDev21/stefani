package storage

import (
	"context"
	"errors"
	"github.com/LuiisDev21/stefani/internal/domain"
	"reflect"
	"sync"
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

func TestPlaylistMembershipValidation(t *testing.T) {
	ctx := context.Background()
	db := newTestDB(t)
	p, err := db.CreatePlaylist(ctx, domain.Playlist{Name: "Validation"})
	if err != nil {
		t.Fatal(err)
	}
	id, err := db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderLocal, ProviderID: "one", Title: "Same title"})
	if err != nil {
		t.Fatal(err)
	}
	otherID, err := db.SaveTrack(ctx, domain.Track{Provider: domain.ProviderLocal, ProviderID: "two", Title: "Same title"})
	if err != nil {
		t.Fatal(err)
	}
	for _, op := range []func(context.Context, string, string) error{db.AddToPlaylistUnique, db.RemoveTrackFromPlaylist} {
		for _, pair := range [][2]string{{"", id}, {p.ID, " "}, {"missing", id}, {p.ID, "missing"}} {
			if err := op(ctx, pair[0], pair[1]); err == nil {
				t.Fatalf("invalid membership accepted: %v", pair)
			}
		}
	}
	if _, err := db.TrackPlaylistIDs(ctx, "missing"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("missing track: %v", err)
	}
	if ids, err := db.TrackPlaylistIDs(ctx, id); err != nil || len(ids) != 0 {
		t.Fatalf("valid track without memberships: %v %v", ids, err)
	}
	// All concurrent requests to add the same canonical ID must succeed as one entry.
	var wg sync.WaitGroup
	failures := make(chan error, 12)
	for range 12 {
		wg.Add(1)
		go func() { defer wg.Done(); failures <- db.AddToPlaylistUnique(ctx, p.ID, id) }()
	}
	wg.Wait()
	close(failures)
	for err := range failures {
		if err != nil {
			t.Fatal(err)
		}
	}
	if err := db.AddToPlaylistUnique(ctx, p.ID, otherID); err != nil {
		t.Fatal(err)
	}
	before, err := db.PlaylistItems(ctx, p.ID)
	if err != nil || len(before) != 2 {
		t.Fatalf("expected two different canonical IDs: %v %v", before, err)
	}
	if err := db.AddToPlaylistUnique(ctx, p.ID, id); err != nil {
		t.Fatal(err)
	}
	after, err := db.PlaylistItems(ctx, p.ID)
	if err != nil || !reflect.DeepEqual(before, after) {
		t.Fatalf("duplicate changed manual order or metadata: %v %v", after, err)
	}
	for range 2 {
		if err := db.RemoveTrackFromPlaylist(ctx, p.ID, id); err != nil {
			t.Fatal(err)
		}
	}
	remaining, err := db.PlaylistItems(ctx, p.ID)
	if err != nil || len(remaining) != 1 || remaining[0].Track.ID != otherID || remaining[0].Position != 0 {
		t.Fatalf("removal affected another song: %v %v", remaining, err)
	}
	if err := db.DeletePlaylist(ctx, p.ID); err != nil {
		t.Fatal(err)
	}
	if err := db.AddToPlaylistUnique(ctx, p.ID, id); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted list: %v", err)
	}
}
