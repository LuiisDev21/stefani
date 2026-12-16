package lyrics

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestLiveSources(t *testing.T) {
	if os.Getenv("STEFANI_LIVE") == "" {
		t.Skip("set STEFANI_LIVE=1 to hit the public lyric providers")
	}
	client := NewSourceClient(20 * time.Second)
	track := domain.Track{
		ID: "live", Title: "Blinding Lights", Artist: "The Weeknd",
		ProviderID: "_l3v7ZyJZUI", DurationMs: 200045,
	}
	ctx := context.Background()
	for name, docs := range map[string]map[string][]sourceDoc{
		"stream":  client.streamDocs(ctx, track),
		"unison":  client.unisonDocs(ctx, track),
		"netease": client.neteaseDocs(ctx, track),
	} {
		for id, list := range docs {
			for _, doc := range list {
				t.Logf("%s -> %s lines=%d words=%v", name, id, len(doc.lines), hasAnyWords(doc.lines))
			}
		}
	}
}
