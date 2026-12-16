package ytaccount

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func testClient(t *testing.T, handler http.Handler) *Client {
	t.Helper()
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	c := New("unused")
	c.origin = server.URL
	c.webURL = server.URL + "/"
	c.cookies = func() ([]cookie, error) {
		return []cookie{
			{name: "SAPISID", value: "youtube-value", host: ".youtube.com", path: "/"},
			{name: "SAPISID", value: "google-value", host: ".google.com", path: "/"},
			{name: "SID", value: "sid-value", host: ".google.com", path: "/"},
		}, nil
	}
	return c
}

func TestSignedInReadsTheAccountName(t *testing.T) {
	var gotAuth, gotCookie string
	client := testClient(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`<script>{"INNERTUBE_CLIENT_VERSION":"1.20261115.14.00"}</script>`))
			return
		}
		gotAuth = r.Header.Get("Authorization")
		gotCookie = r.Header.Get("Cookie")
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		name, _ := body["context"].(map[string]any)["client"].(map[string]any)["clientVersion"].(string)
		if name != "1.20261115.14.00" {
			t.Errorf("unexpected client version %q", name)
		}
		_, _ = w.Write([]byte(`{"actions":[{"openPopupAction":{"popup":{"multiPageMenuRenderer":{"header":{"activeAccountHeaderRenderer":{"accountName":{"runs":[{"text":"Luis Leo"}]}}}}}}}]}`))
	}))

	account, err := client.SignedIn(context.Background())
	if err != nil {
		t.Fatalf("signed in: %v", err)
	}
	if account.Name != "Luis Leo" {
		t.Fatalf("unexpected name %q", account.Name)
	}
	if !strings.HasPrefix(gotAuth, "SAPISIDHASH ") {
		t.Fatalf("missing signature: %q", gotAuth)
	}
	if !strings.Contains(gotCookie, "SAPISID=youtube-value") || strings.Contains(gotCookie, "google-value") {
		t.Fatalf("wrong cookie order or duplicate: %q", gotCookie)
	}
	if !strings.Contains(gotCookie, "SID=sid-value") {
		t.Fatalf("google cookies missing: %q", gotCookie)
	}
}

func TestHasSessionCookieNeedsSapisidOnYouTube(t *testing.T) {
	client := testClient(t, http.NotFoundHandler())
	if !client.HasSessionCookie() {
		t.Fatal("HasSessionCookie = false with a .youtube.com SAPISID")
	}
	client.cookies = func() ([]cookie, error) {
		return []cookie{{name: "SAPISID", value: "google-only", host: ".google.com", path: "/"}}, nil
	}
	if client.HasSessionCookie() {
		t.Fatal("HasSessionCookie = true with only a .google.com SAPISID")
	}
	client.cookies = func() ([]cookie, error) { return nil, ErrLocked }
	if client.HasSessionCookie() {
		t.Fatal("HasSessionCookie = true when the cookie store cannot be read")
	}
}

func TestSignedInWithoutNameIsNotSignedIn(t *testing.T) {
	client := testClient(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`"INNERTUBE_CLIENT_VERSION":"1.0"`))
			return
		}
		_, _ = w.Write([]byte(`{"actions":[]}`))
	}))
	if _, err := client.SignedIn(context.Background()); err != ErrNotSignedIn {
		t.Fatalf("want ErrNotSignedIn, got %v", err)
	}
}

func TestPlaylistsReadsTheGrid(t *testing.T) {
	client := testClient(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`"INNERTUBE_CLIENT_VERSION":"1.0"`))
			return
		}
		_, _ = w.Write([]byte(`{"contents":{"singleColumnBrowseResultsRenderer":{"tabs":[{"tabRenderer":{"content":{"sectionListRenderer":{"contents":[{"gridRenderer":{"items":[
			{"musicTwoRowItemRenderer":{"title":{"runs":[{"text":"Favoritas"}]},"subtitle":{"runs":[{"text":"12 canciones"}]},"navigationEndpoint":{"browseEndpoint":{"browseId":"VLPLabc"}},"thumbnailRenderer":{"musicThumbnailRenderer":{"thumbnail":{"thumbnails":[{"url":"https://img/1"}]}}}}},
			{"musicTwoRowItemRenderer":{"title":{"runs":[{"text":"Para correr"}]},"navigationEndpoint":{"browseEndpoint":{"browseId":"VLPLdef"}}}}
		]}}]}}}}]}}}`))
	}))
	list, err := client.Playlists(context.Background())
	if err != nil {
		t.Fatalf("playlists: %v", err)
	}
	if len(list) != 2 {
		t.Fatalf("want 2 playlists, got %d", len(list))
	}
	if list[0].ID != "PLabc" || list[0].Title != "Favoritas" || list[0].Subtitle != "12 canciones" || list[0].Cover != "https://img/1" {
		t.Fatalf("unexpected first playlist: %+v", list[0])
	}
}

func testClientForServer(t *testing.T, srv *httptest.Server, jar []cookie) *Client {
	t.Helper()
	c := New("unused")
	c.origin = srv.URL
	c.webURL = srv.URL + "/"
	c.cookies = func() ([]cookie, error) { return jar, nil }
	return c
}

// authServer serves the client version at the root and captures the
// Authorization header of the InnerTube call under test.
func authServer(t *testing.T, auth *string) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`"INNERTUBE_CLIENT_VERSION":"1.0"`))
			return
		}
		*auth = r.Header.Get("Authorization")
		_, _ = w.Write([]byte(`{"responseContext":{}}`))
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestCallSendsEverySapisidHashItHas(t *testing.T) {
	var auth string
	srv := authServer(t, &auth)
	c := testClientForServer(t, srv, []cookie{
		{name: "SAPISID", value: "main", host: ".youtube.com", path: "/"},
		{name: "__Secure-1PAPISID", value: "one", host: ".youtube.com", path: "/"},
		{name: "__Secure-3PAPISID", value: "three", host: ".youtube.com", path: "/"},
	})
	if _, err := c.call(context.Background(), "browse", map[string]any{}); err != nil {
		t.Fatalf("call: %v", err)
	}
	parts := strings.Split(auth, " ")
	if len(parts) != 6 {
		t.Fatalf("Authorization = %q, want three scheme+hash pairs", auth)
	}
	for i, scheme := range []string{"SAPISIDHASH", "SAPISID1PHASH", "SAPISID3PHASH"} {
		if parts[2*i] != scheme {
			t.Fatalf("pair %d = %q, want %q (header %q)", i, parts[2*i], scheme, auth)
		}
	}
}

func TestCallWorksWithOnlyTheFirstPartySapisid(t *testing.T) {
	var auth string
	srv := authServer(t, &auth)
	c := testClientForServer(t, srv, []cookie{
		{name: "SAPISID", value: "other", host: ".google.com", path: "/"},
		{name: "__Secure-1PAPISID", value: "one", host: ".youtube.com", path: "/"},
	})
	if _, err := c.call(context.Background(), "browse", map[string]any{}); err != nil {
		t.Fatalf("call: %v", err)
	}
	if !strings.HasPrefix(auth, "SAPISID1PHASH ") || strings.Contains(auth, "other") {
		t.Fatalf("Authorization = %q", auth)
	}
}

func TestNetscapeCookiesRendersTheJar(t *testing.T) {
	c := New("unused")
	c.cookies = func() ([]cookie, error) {
		return []cookie{
			{name: "SAPISID", value: "yt-value", host: ".youtube.com", path: "/", secure: true},
			{name: "SID", value: "g-value", host: ".google.com", path: "/"},
			{name: "HOSTONLY", value: "h-value", host: "music.youtube.com", path: "/"},
			{name: "", value: "nameless", host: ".youtube.com", path: "/"},
			{name: "ORPHAN", value: "hostless", host: "", path: "/"},
		}, nil
	}

	body, ok := c.NetscapeCookies()
	if !ok {
		t.Fatal("NetscapeCookies returned false for a populated jar")
	}
	if !strings.HasPrefix(body, "# Netscape HTTP Cookie File\n") {
		t.Fatalf("missing Netscape header: %q", body)
	}
	for _, want := range []string{
		".youtube.com\tTRUE\t/\tTRUE\t0\tSAPISID\tyt-value\n",
		".google.com\tTRUE\t/\tFALSE\t0\tSID\tg-value\n",
		"music.youtube.com\tFALSE\t/\tFALSE\t0\tHOSTONLY\th-value\n",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("missing line %q in:\n%s", want, body)
		}
	}
	for _, unwanted := range []string{"nameless", "hostless", "ORPHAN"} {
		if strings.Contains(body, unwanted) {
			t.Fatalf("cookie without name/host was rendered (%q) in:\n%s", unwanted, body)
		}
	}
}

func TestNetscapeCookiesWithoutAJar(t *testing.T) {
	c := New("unused")
	c.cookies = func() ([]cookie, error) { return nil, ErrNotSignedIn }
	if body, ok := c.NetscapeCookies(); ok || body != "" {
		t.Fatalf("NetscapeCookies = (%q, %v), want empty and false", body, ok)
	}
}

func TestCallReportsARevokedSession(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`"INNERTUBE_CLIENT_VERSION":"1.0"`))
			return
		}
		http.Error(w, `{"error":{"status":"UNAUTHENTICATED"}}`, http.StatusUnauthorized)
	}))
	t.Cleanup(srv.Close)
	c := testClientForServer(t, srv, []cookie{
		{name: "SAPISID", value: "main", host: ".youtube.com", path: "/"},
	})
	if _, err := c.call(context.Background(), "browse", map[string]any{}); !errors.Is(err, ErrRevoked) {
		t.Fatalf("err = %v, want ErrRevoked", err)
	}
}
