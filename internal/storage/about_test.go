package storage

import (
	"context"
	"testing"
	"time"
)

func TestAboutSourceRoundTripsAndReplaces(t *testing.T) {
	db := newTestDB(t)
	seedTrack(t, db, "about-1")
	ctx := context.Background()
	at := time.UnixMilli(1_700_000_000_000).UTC()

	if _, ok, err := db.AboutSource(ctx, "about-1"); err != nil || ok {
		t.Fatalf("AboutSource on a fresh track = ok %v, err %v; want false, nil", ok, err)
	}
	if err := db.SaveAboutSource(ctx, "about-1", []byte(`{"primary":{"kind":"song"}}`), at); err != nil {
		t.Fatalf("SaveAboutSource: %v", err)
	}
	got, ok, err := db.AboutSource(ctx, "about-1")
	if err != nil || !ok {
		t.Fatalf("AboutSource = ok %v, err %v; want true, nil", ok, err)
	}
	if string(got.Payload) != `{"primary":{"kind":"song"}}` {
		t.Fatalf("payload = %q", got.Payload)
	}
	if !got.FetchedAt.Equal(at) {
		t.Fatalf("FetchedAt = %v, want %v", got.FetchedAt, at)
	}

	later := at.Add(time.Hour)
	if err := db.SaveAboutSource(ctx, "about-1", []byte(`{"primary":{"kind":"album"}}`), later); err != nil {
		t.Fatalf("SaveAboutSource again: %v", err)
	}
	got, _, _ = db.AboutSource(ctx, "about-1")
	if string(got.Payload) != `{"primary":{"kind":"album"}}` {
		t.Fatalf("payload after replace = %q", got.Payload)
	}
}

func TestAboutSummaryRoundTrips(t *testing.T) {
	db := newTestDB(t)
	seedTrack(t, db, "about-2")
	ctx := context.Background()
	at := time.UnixMilli(1_700_000_000_000).UTC()

	if _, ok, _ := db.AboutSummary(ctx, "about-2"); ok {
		t.Fatal("AboutSummary on a fresh track = ok; want none")
	}
	want := AboutSummary{
		Summary:     "resumen",
		Sections:    []byte(`[{"kind":"origin"}]`),
		Facts:       []byte(`[{"label":"Año","value":"1997"}]`),
		Model:       "gpt-4o-mini",
		GeneratedAt: at,
	}
	if err := db.SaveAboutSummary(ctx, "about-2", want); err != nil {
		t.Fatalf("SaveAboutSummary: %v", err)
	}
	got, ok, err := db.AboutSummary(ctx, "about-2")
	if err != nil || !ok {
		t.Fatalf("AboutSummary = ok %v, err %v; want true, nil", ok, err)
	}
	if got.Summary != want.Summary || string(got.Sections) != string(want.Sections) ||
		string(got.Facts) != string(want.Facts) || got.Model != want.Model || !got.GeneratedAt.Equal(at) {
		t.Fatalf("AboutSummary = %+v, want %+v", got, want)
	}
}

// Deleting a track must not leave its cached material behind.
func TestAboutRowsGoWithTheTrack(t *testing.T) {
	db := newTestDB(t)
	seedTrack(t, db, "about-3")
	ctx := context.Background()
	now := time.Now().UTC()
	if err := db.SaveAboutSource(ctx, "about-3", []byte(`{}`), now); err != nil {
		t.Fatalf("SaveAboutSource: %v", err)
	}
	if err := db.SaveAboutSummary(ctx, "about-3", AboutSummary{Summary: "s", Sections: []byte(`[]`), Facts: []byte(`[]`), GeneratedAt: now}); err != nil {
		t.Fatalf("SaveAboutSummary: %v", err)
	}

	if _, err := db.sql.Exec(`DELETE FROM tracks WHERE id = 'about-3'`); err != nil {
		t.Fatalf("delete track: %v", err)
	}
	if _, ok, _ := db.AboutSource(ctx, "about-3"); ok {
		t.Fatal("about source survived its track")
	}
	if _, ok, _ := db.AboutSummary(ctx, "about-3"); ok {
		t.Fatal("about summary survived its track")
	}
}
