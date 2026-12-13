package app

import (
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func checksumList(t *testing.T, list string) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, list)
	}))
	t.Cleanup(server.Close)
	return server
}

func TestVerifyAssetChecksumAcceptsThePublishedArchive(t *testing.T) {
	data := []byte("archive")
	sum := sha256.Sum256(data)
	list := hex.EncodeToString(sum[:]) + "  " + windowsAsset + "\n"
	server := checksumList(t, list)

	if err := verifyAssetChecksumAt(server.Client(), server.URL, windowsAsset, data); err != nil {
		t.Fatalf("verifyAssetChecksumAt: %v", err)
	}
}

// The installer runs elevated: an archive that is not the one the release
// published must never reach it.
func TestVerifyAssetChecksumRejectsAnotherArchive(t *testing.T) {
	sum := sha256.Sum256([]byte("something else"))
	list := hex.EncodeToString(sum[:]) + "  " + windowsAsset + "\n"
	server := checksumList(t, list)

	if err := verifyAssetChecksumAt(server.Client(), server.URL, windowsAsset, []byte("archive")); err == nil {
		t.Fatal("an archive that does not match the published hash was accepted")
	}
}

func TestVerifyAssetChecksumNeedsAnEntryForTheAsset(t *testing.T) {
	server := checksumList(t, "abc  another-file.zip\n")

	if err := verifyAssetChecksumAt(server.Client(), server.URL, windowsAsset, []byte("archive")); err == nil {
		t.Fatal("a list without the asset was accepted")
	}
}
