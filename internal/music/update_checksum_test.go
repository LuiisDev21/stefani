package music

import (
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// sumServer publishes a checksum list beside the asset, as a release does.
func sumServer(t *testing.T, list string) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/"+checksumFile) {
			http.NotFound(w, r)
			return
		}
		_, _ = io.WriteString(w, list)
	}))
	t.Cleanup(server.Close)
	return server
}

func assetURL(t *testing.T, server *httptest.Server) *url.URL {
	t.Helper()
	parsed, err := url.Parse(server.URL + "/releases/download/v1/yt-dlp")
	if err != nil {
		t.Fatal(err)
	}
	return parsed
}

func writeBinary(t *testing.T, body string) string {
	t.Helper()
	file := filepath.Join(t.TempDir(), "yt-dlp")
	if err := os.WriteFile(file, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return file
}

func TestVerifyChecksumAcceptsThePublishedHash(t *testing.T) {
	sum := sha256.Sum256([]byte("binary"))
	server := sumServer(t, hex.EncodeToString(sum[:])+"  yt-dlp\n")

	if err := verifyChecksum(t.Context(), server.Client(), assetURL(t, server), writeBinary(t, "binary")); err != nil {
		t.Fatalf("verifyChecksum: %v", err)
	}
}

func TestVerifyChecksumRejectsAnotherFile(t *testing.T) {
	sum := sha256.Sum256([]byte("something else"))
	server := sumServer(t, hex.EncodeToString(sum[:])+"  yt-dlp\n")

	err := verifyChecksum(t.Context(), server.Client(), assetURL(t, server), writeBinary(t, "binary"))
	if err == nil {
		t.Fatal("a binary that does not match the published hash was accepted")
	}
}

// A release without the list must not block an update: the size check already
// guards a truncated download, and the upstream file may be renamed one day.
func TestVerifyChecksumWithoutAListIsNotAFailure(t *testing.T) {
	server := sumServer(t, "")

	if err := verifyChecksum(t.Context(), server.Client(), assetURL(t, server), writeBinary(t, "binary")); err != nil {
		t.Fatalf("verifyChecksum: %v", err)
	}
}
