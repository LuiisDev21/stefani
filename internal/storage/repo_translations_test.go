package storage

import (
	"context"
	"testing"
	"time"
)

func TestTranslationsRoundTripUpsertAndCascade(t *testing.T) {
	db := newTestDB(t)
	ctx := context.Background()
	seedTrack(t, db, "tr-1")
	at := time.UnixMilli(1_760_000_000_000)

	if err := db.SaveTranslations(ctx, "tr-1", "es", "machine", map[string]string{"l1": "Hola", "l2": "Adiós"}, at); err != nil {
		t.Fatalf("save: %v", err)
	}
	got, err := db.Translations(ctx, "tr-1", "es")
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	if len(got) != 2 || got["l1"] != "Hola" || got["l2"] != "Adiós" {
		t.Fatalf("got = %v", got)
	}

	// An upsert replaces the text; it must not duplicate the row.
	if err := db.SaveTranslations(ctx, "tr-1", "es", "machine", map[string]string{"l1": "Buenas"}, at); err != nil {
		t.Fatalf("upsert: %v", err)
	}
	got, _ = db.Translations(ctx, "tr-1", "es")
	if len(got) != 2 || got["l1"] != "Buenas" {
		t.Fatalf("after upsert = %v", got)
	}
	if other, _ := db.Translations(ctx, "tr-1", "fr"); len(other) != 0 {
		t.Fatalf("another target saw rows: %v", other)
	}

	// Deleting the track removes its rows (ON DELETE CASCADE).
	if _, err := db.sql.ExecContext(ctx, `DELETE FROM tracks WHERE id = ?`, "tr-1"); err != nil {
		t.Fatalf("delete track: %v", err)
	}
	if gone, _ := db.Translations(ctx, "tr-1", "es"); len(gone) != 0 {
		t.Fatalf("rows survived the track: %v", gone)
	}
}
