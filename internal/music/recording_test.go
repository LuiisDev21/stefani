package music

import (
	"context"
	"encoding/json"
	"github.com/LuiisDev21/stefani/internal/domain"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

const clipID = "clip_000001"
const albumID = "song_000001"
const otherID = "song_000002"

func TestRecordingUsesOnlyTheCounterpartOfRequestedVideo(t *testing.T) {
	clip := radioRow(clipID, "Song (Official Music Video)", "Artist", "", true)
	album := radioRow(albumID, "Song", "Artist", "Album", false)
	for _, tt := range []struct {
		name string
		doc  any
		want string
	}{
		{"forward", wrappedRadioDoc(clip, album), albumID},
		{"reverse", wrappedRadioDoc(album, clip), albumID},
		{"unrelated", wrappedRadioDoc(radioRow(otherID, "Different Video", "Artist", "", true), album), ""},
		{"not paired", radioDoc(clip, album), ""},
		{"missing evidence", wrappedRadioDoc(clip, map[string]any{"videoId": albumID}), ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			actual, _, _ := findRecording(tt.doc, clipID)
			if actual.ProviderID != tt.want {
				t.Fatalf("got %q want %q", actual.ProviderID, tt.want)
			}
			if tt.want != "" && actual.DurationMs != 234000 {
				t.Fatalf("wrong duration: %+v", actual)
			}
		})
	}
	if studio, kind, _ := findRecording(wrappedRadioDoc(clip, album), albumID); studio.ProviderID != "" || kind != songRecording {
		t.Fatalf("changed already selected album track: %q %q", studio.ProviderID, kind)
	}
}

func TestRecordingRequestsTheExactSelectedID(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			io.WriteString(w, "{\"INNERTUBE_API_KEY\":\"fixture\",\"INNERTUBE_CLIENT_VERSION\":\"1\"}")
			return
		}
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || r.URL.Path != "/next" || body["videoId"] != clipID {
			t.Errorf("unexpected request %s %+v %v", r.URL.Path, body, err)
			http.Error(w, "invalid", 400)
			return
		}
		_ = json.NewEncoder(w).Encode(wrappedRadioDoc(
			radioRow(clipID, "Song (Official Video)", "Artist", "", true),
			radioRow(albumID, "Song", "Artist", "Album", false),
		))
	}))
	defer srv.Close()
	c := NewYTMusic(time.Second).WithBaseURL(srv.URL+"/search", srv.URL+"/")
	got := c.PreferredRecording(context.Background(), domain.Track{ProviderID: clipID})
	if !got.Video || got.Studio.ProviderID != albumID {
		t.Fatalf("result = %+v", got)
	}
}

func TestYTMusicLiveRecording(t *testing.T) {
	if os.Getenv("STEFANI_LIVE") == "" {
		t.Skip("set STEFANI_LIVE=1 for a public metadata check")
	}
	c := NewYTMusic(10 * time.Second)
	ctx, stop := context.WithTimeout(context.Background(), 15*time.Second)
	defer stop()
	got := c.PreferredRecording(ctx, domain.Track{ProviderID: "sOnqjkJTMaA", Title: "Thriller", Artist: "Michael Jackson"})
	if !got.Video || got.Studio.ProviderID == "" || got.Studio.ProviderID == "sOnqjkJTMaA" {
		t.Fatalf("no validated alternate: %+v", got)
	}
	t.Logf("confirmed studio ID %s (%d ms)", got.Studio.ProviderID, got.Studio.DurationMs)
}
