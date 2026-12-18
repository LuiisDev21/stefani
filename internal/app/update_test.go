package app

import (
	"archive/zip"
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestIsNewer(t *testing.T) {
	cases := []struct {
		latest, current string
		want            bool
	}{
		{"v0.1.10", "v0.1.9", true},
		{"v0.2.0", "v0.1.99", true},
		{"v1.0.1", "v0.1.60", true},
		{"v1.0.10", "v1.0.9", true},
		{"v0.1.10", "v0.1.10", false},
		{"v0.1.9", "v0.1.10", false},
		{"v0.1.10", "dev", false},
		{"basura", "v0.1.0", false},
	}
	for _, c := range cases {
		if got := isNewer(c.latest, c.current); got != c.want {
			t.Errorf("isNewer(%q, %q) = %v, want %v", c.latest, c.current, got, c.want)
		}
	}
}

func TestLatestTagFollowsRedirect(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/releases/tag/v9.9.9", http.StatusFound)
	}))
	defer server.Close()

	old := releasesLatestURL
	releasesLatestURL = server.URL
	defer func() { releasesLatestURL = old }()

	tag, err := latestTag(updateClient)
	if err != nil {
		t.Fatalf("latestTag: %v", err)
	}
	if tag != "v9.9.9" {
		t.Fatalf("tag = %q", tag)
	}
}

func TestExtractAsset(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create(installerName)
	_, _ = w.Write([]byte("installer-bytes"))
	_ = zw.Close()

	target := filepath.Join(t.TempDir(), installerName)
	if err := extractAsset(buf.Bytes(), installerName, target); err != nil {
		t.Fatalf("extractAsset: %v", err)
	}
	data, err := os.ReadFile(target)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	if string(data) != "installer-bytes" {
		t.Fatalf("content = %q", data)
	}
}

func TestExtractAssetMissing(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	_, _ = zw.Create("otro.exe")
	_ = zw.Close()
	if err := extractAsset(buf.Bytes(), installerName, filepath.Join(t.TempDir(), installerName)); err == nil {
		t.Fatal("expected an error when the installer is absent")
	}
}

func TestCheckAppUpdateInsideStoreSkipsTheNetwork(t *testing.T) {
	oldPackaged := packaged
	packaged = func() bool { return true }
	defer func() { packaged = oldPackaged }()

	called := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))
	defer server.Close()

	old := releasesLatestURL
	releasesLatestURL = server.URL
	defer func() { releasesLatestURL = old }()

	dto := (&App{}).CheckAppUpdate()

	if called {
		t.Fatal("the Store owns updates: the packaged build must not call GitHub")
	}
	if !dto.StoreManaged {
		t.Fatal("storeManaged must be true inside the package")
	}
	if dto.Available {
		t.Fatal("a packaged build never offers its own installer")
	}
	if dto.Detail == "" {
		t.Fatal("the panel needs a line explaining who updates the app")
	}
}

func TestReleaseNotesPreferAssetAndFallBackToTheTaggedBody(t *testing.T) {
	hits := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/assets/v1.0.80/" + releaseNotesFile:
			fmt.Fprintln(w, "### Novedades")
		case "/api/v1.0.81":
			hits++
			fmt.Fprint(w, "{\"tag_name\":\"v1.0.81\",\"body\":\"- Cambio de respaldo.\"}")
		case "/api/v1.0.82":
			hits++
			fmt.Fprint(w, "{\"tag_name\":\"v1.0.82\",\"prerelease\":true,\"body\":\"No mostrar\"}")
		case "/assets/v1.0.83/" + releaseNotesFile:
			fmt.Fprint(w, strings.Repeat("x", releaseNotesLimit+1))
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	oldAsset, oldAPI := releaseNotesAssetURL, releaseNotesAPIURL
	releaseNotesAssetURL, releaseNotesAPIURL = server.URL+"/assets/", server.URL+"/api/"
	defer func() { releaseNotesAssetURL, releaseNotesAPIURL = oldAsset, oldAPI }()
	for _, tc := range []struct{ tag, want string }{
		{"v1.0.80", "### Novedades"},
		{"v1.0.81", "- Cambio de respaldo."},
		{"v1.0.82", ""},
		{"v1.0.83", ""},
		{"v1.0.80/other", ""},
	} {
		if got := releaseNotes(server.Client(), tc.tag); got != tc.want {
			t.Errorf("%s got %q, want %q", tc.tag, got, tc.want)
		}
	}
	if hits != 2 {
		t.Errorf("expected 2 requests to release API, got %d", hits)
	}
}
