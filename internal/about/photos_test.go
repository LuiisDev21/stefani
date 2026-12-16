package about

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func photosServer(t *testing.T, body string) *Commons {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/w/api.php") {
			http.NotFound(w, r)
			return
		}
		if r.URL.Query().Get("generator") != "search" {
			t.Errorf("query = %s", r.URL.RawQuery)
		}
		if r.Header.Get("User-Agent") != "STEFANI/test" {
			t.Errorf("User-Agent = %q", r.Header.Get("User-Agent"))
		}
		io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)
	c := NewCommons(srv.Client(), "STEFANI/test")
	c.base = srv.URL
	c.gate = nil
	return c
}

const commonsFixture = `{"query":{"pages":[
 {"index":2,"title":"File:Radiohead live 2025.jpg","imageinfo":[{"thumburl":"https://upload.wikimedia.org/radiohead.jpg","descriptionurl":"https://commons.wikimedia.org/wiki/File:Radiohead_live_2025.jpg","extmetadata":{"LicenseShortName":{"value":"CC BY-SA 4.0"},"Artist":{"value":"<a href=\"//commons.wikimedia.org/wiki/User:Foto\">Foto</a>"}}}]},
 {"index":1,"title":"File:Radiohead logo.png","imageinfo":[{"thumburl":"https://upload.wikimedia.org/logo.png"}]},
 {"index":3,"title":"File:Radiohead sample.ogg","imageinfo":[{"thumburl":"https://upload.wikimedia.org/sample.ogg"}]},
 {"index":4,"title":"File:Radiohead Madrid.jpg","imageinfo":[{"url":"https://upload.wikimedia.org/madrid.jpg","descriptionurl":"https://commons.wikimedia.org/wiki/File:Radiohead_Madrid.jpg","extmetadata":{"LicenseShortName":{"value":"CC BY 2.0"}}}]}
]}}`

func TestCommonsSearchFiltersAndMapsPhotos(t *testing.T) {
	c := photosServer(t, commonsFixture)
	photos, err := c.Search(context.Background(), "Radiohead", 4)
	if err != nil {
		t.Fatalf("Search: %v", err)
	}
	if len(photos) != 2 {
		t.Fatalf("photos = %d, want 2: %+v", len(photos), photos)
	}
	if photos[0].Title != "Radiohead live 2025" || !strings.HasSuffix(photos[0].URL, "radiohead.jpg") {
		t.Fatalf("first photo = %+v", photos[0])
	}
	if photos[0].License != "CC BY-SA 4.0" || !strings.Contains(photos[0].Author, "Foto") {
		t.Fatalf("credit = %+v", photos[0])
	}
	if photos[0].Page != "https://commons.wikimedia.org/wiki/File:Radiohead_live_2025.jpg" {
		t.Fatalf("page = %q", photos[0].Page)
	}
	if photos[1].URL != "https://upload.wikimedia.org/madrid.jpg" {
		t.Fatalf("second photo = %+v", photos[1])
	}
}

func TestCommonsSearchWithoutQueryIsEmpty(t *testing.T) {
	c := NewCommons(http.DefaultClient, "test")
	photos, err := c.Search(context.Background(), "  ", 4)
	if err != nil || len(photos) != 0 {
		t.Fatalf("Search = %v, %v; want empty, nil", photos, err)
	}
}
