package media

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestArtworkHandlerServesRegisteredFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "cover.jpg")
	if err := os.WriteFile(path, []byte("jpeg-bytes"), 0o644); err != nil {
		t.Fatal(err)
	}
	h := ArtworkHandler(func(_ *http.Request, id string) (string, error) {
		if id != "ytmusic:abc" {
			return "", ErrNoArtwork
		}
		return path, nil
	})
	req := httptest.NewRequest(http.MethodGet, "/artwork/ytmusic:abc", nil)
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, req)
	if rr.Code != http.StatusOK {
		t.Fatalf("status = %d", rr.Code)
	}
	if rr.Body.String() != "jpeg-bytes" {
		t.Fatalf("body = %q", rr.Body.String())
	}
	missing := httptest.NewRecorder()
	h.ServeHTTP(missing, httptest.NewRequest(http.MethodGet, "/artwork/ytmusic:nope", nil))
	if missing.Code != http.StatusNotFound {
		t.Fatalf("missing status = %d", missing.Code)
	}
	bad := httptest.NewRecorder()
	h.ServeHTTP(bad, httptest.NewRequest(http.MethodGet, "/artwork/..", nil))
	if bad.Code != http.StatusBadRequest {
		t.Fatalf("bad status = %d", bad.Code)
	}
}
