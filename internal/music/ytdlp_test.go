package music

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const sampleStreamURL = "https://rr1---sn-uxab05-hb5k.googlevideo.com/videoplayback?expire=1893456000&itag=251&id=o-abc"

func fakeRunner(url string, calls *atomic.Int32, stderr string, err error) Runner {
	return func(ctx context.Context, name string, args ...string) ([]byte, []byte, error) {
		if calls != nil {
			calls.Add(1)
		}
		if err != nil {
			return nil, []byte(stderr), err
		}
		return []byte(url + "\n"), nil, nil
	}
}

func TestResolveRejectsUnavailableBinary(t *testing.T) {
	resolver := NewYtDlpWithRunner("", fakeRunner(sampleStreamURL, nil, "", nil), nil, 0)
	if resolver.Available() {
		t.Fatal("empty path must not be available")
	}
	_, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ")
	if !errors.Is(err, ErrYtDlpMissing) {
		t.Fatalf("error = %v, want ErrYtDlpMissing", err)
	}
}

func TestResolveReturnsStreamURLAndCachesIt(t *testing.T) {
	var calls atomic.Int32
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner(sampleStreamURL, &calls, "", nil), nil, time.Hour)

	first, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("resolve: %v", err)
	}
	if first.URL != sampleStreamURL {
		t.Fatalf("url = %q", first.URL)
	}
	if first.ExpiresAt.Before(time.Now().Add(23 * time.Hour)) {
		t.Fatalf("expiry should come from the expire parameter: %v", first.ExpiresAt)
	}

	second, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("second resolve: %v", err)
	}
	if second.URL != first.URL {
		t.Fatalf("cache returned a different url")
	}
	if calls.Load() != 1 {
		t.Fatalf("runner calls = %d, want 1 (cached)", calls.Load())
	}
}

func TestResolveExpiresCachedEntry(t *testing.T) {
	var calls atomic.Int32
	now := time.Now()
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner(sampleStreamURL, &calls, "", nil), func() time.Time { return now }, time.Minute)
	// The URL's own expire is far in the future, so force a short TTL instead.
	resolver.run = fakeRunner("https://x.googlevideo.com/a?itag=251", &calls, "", nil)

	if _, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("first: %v", err)
	}
	now = now.Add(2 * time.Minute)
	if _, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("second: %v", err)
	}
	// The fallback TTL only applies when the URL has no expire parameter, so the
	// cache must have been bypassed for the second call.
	if calls.Load() != 2 {
		t.Fatalf("runner calls = %d, want 2", calls.Load())
	}
}

func TestResolveValidatesVideoID(t *testing.T) {
	var calls atomic.Int32
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner(sampleStreamURL, &calls, "", nil), nil, 0)
	for _, id := range []string{"", "short", "https://evil.example/x", "aaaaaaaaaaaaaaaaaaaa"} {
		if _, err := resolver.Resolve(context.Background(), id); !errors.Is(err, ErrStreamResolve) {
			t.Fatalf("id %q: error = %v", id, err)
		}
	}
	if calls.Load() != 0 {
		t.Fatalf("runner must not run for invalid ids: %d calls", calls.Load())
	}
}

func TestResolveRejectsNonGoogleHost(t *testing.T) {
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner("https://evil.example/audio.m4a", nil, "", nil), nil, 0)
	_, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ")
	if !errors.Is(err, ErrStreamResolve) {
		t.Fatalf("error = %v, want ErrStreamResolve", err)
	}
	if !strings.Contains(err.Error(), "host no permitido") {
		t.Fatalf("error should explain the host rule: %v", err)
	}
}

func TestResolveRejectsPlainHTTP(t *testing.T) {
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner("http://x.googlevideo.com/a", nil, "", nil), nil, 0)
	if _, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ"); !errors.Is(err, ErrStreamResolve) {
		t.Fatalf("error = %v, want ErrStreamResolve", err)
	}
}

func TestResolveReportsFailureWithoutLeakingURLs(t *testing.T) {
	boom := errors.New("exit status 1")
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner("", nil, "ERROR: https://secret.example/token failed", boom), nil, 0)
	_, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ")
	if !errors.Is(err, ErrStreamResolve) {
		t.Fatalf("error = %v, want ErrStreamResolve", err)
	}
	if strings.Contains(err.Error(), "https://") {
		t.Fatalf("error leaks a URL: %v", err)
	}
	if !strings.Contains(err.Error(), "hxxps://") {
		t.Fatalf("error should keep the sanitized detail: %v", err)
	}
}

func TestResolveEmptyOutputIsAnError(t *testing.T) {
	resolver := NewYtDlpWithRunner("yt-dlp", fakeRunner("", nil, "", nil), nil, 0)
	if _, err := resolver.Resolve(context.Background(), "dQw4w9WgXcQ"); !errors.Is(err, ErrStreamResolve) {
		t.Fatalf("error = %v", err)
	}
}

func TestIsAllowedStreamHost(t *testing.T) {
	allowed := []string{"googlevideo.com", "rr1---sn-x.googlevideo.com", "RR1.GOOGLEVIDEO.COM"}
	for _, host := range allowed {
		if !IsAllowedStreamHost(host) {
			t.Fatalf("%q should be allowed", host)
		}
	}
	for _, host := range []string{"", "googlevideo.com.evil.example", "evil.example", "notgooglevideo.com"} {
		if IsAllowedStreamHost(host) {
			t.Fatalf("%q should be rejected", host)
		}
	}
}

func TestDetailExplainsMissingBinary(t *testing.T) {
	if got := NewYtDlpWithRunner("", nil, nil, 0).Detail(); got != "yt-dlp no disponible" {
		t.Fatalf("detail = %q", got)
	}
	if got := NewYtDlpWithRunner("yt-dlp", fakeRunner("", nil, "", nil), nil, 0).Detail(); !strings.Contains(got, "yt-dlp") {
		t.Fatalf("detail = %q", got)
	}
}

func fakePlayer(t *testing.T, url string, err error) *Player {
	t.Helper()
	if err != nil {
		return &Player{http: &http.Client{Timeout: time.Second}, webURL: "http://127.0.0.1:1/", playerURL: "http://127.0.0.1:1/player", now: time.Now}
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			io.WriteString(w, `{"VISITOR_DATA":"visitor"}`)
			return
		}
		io.WriteString(w, `{"playabilityStatus":{"status":"OK"},"streamingData":{"adaptiveFormats":[{"itag":251,"url":"`+url+`"}]}}`)
	}))
	t.Cleanup(srv.Close)
	return &Player{http: srv.Client(), webURL: srv.URL + "/", playerURL: srv.URL + "/player", now: time.Now}
}

func TestRecoverPrefersFreshYtDlpURL(t *testing.T) {
	const freshURL = "https://rr2---sn-x.googlevideo.com/fresh?expire=1893456000&itag=251"
	var calls atomic.Int32
	y := NewYtDlpWithRunner("yt-dlp", fakeRunner(freshURL, &calls, "", nil), nil, time.Hour)
	y.player = fakePlayer(t, "https://rr1---sn-x.googlevideo.com/stale?expire=1893456000&itag=251", nil)

	old, err := y.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("initial resolve: %v", err)
	}
	if !strings.Contains(old.URL, "/stale") {
		t.Fatalf("initial URL = %q, want the fast path URL", old.URL)
	}
	got, err := y.Recover(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("Recover: %v", err)
	}
	if got.URL != freshURL {
		t.Fatalf("Recover URL = %q, want fresh yt-dlp URL", got.URL)
	}
	if calls.Load() != 1 {
		t.Fatalf("yt-dlp calls = %d, want 1", calls.Load())
	}
	again, err := y.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil || again.URL != freshURL || calls.Load() != 1 {
		t.Fatalf("cache after recovery = %+v, %v, calls=%d", again, err, calls.Load())
	}
}

func TestResolveUsesTheInnerTubePlayerBeforeYtDlp(t *testing.T) {
	var calls atomic.Int32
	y := NewYtDlpWithRunner("yt-dlp", fakeRunner("https://x.googlevideo.com/a?itag=251", &calls, "", nil), nil, 0)
	y.player = fakePlayer(t, "https://rr1---sn-x.googlevideo.com/p?expire=1893456000&itag=251", nil)

	out, err := y.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if !strings.Contains(out.URL, "rr1---sn-x.googlevideo.com") {
		t.Fatalf("URL = %q, want the InnerTube one", out.URL)
	}
	if calls.Load() != 0 {
		t.Fatalf("yt-dlp ran %d times, want 0", calls.Load())
	}
}

func TestResolveFallsBackToYtDlpWhenThePlayerRefuses(t *testing.T) {
	var calls atomic.Int32
	y := NewYtDlpWithRunner("yt-dlp", fakeRunner("https://x.googlevideo.com/a?itag=251", &calls, "", nil), nil, 0)
	y.player = fakePlayer(t, "", ErrNotPlayable)

	out, err := y.Resolve(context.Background(), "dQw4w9WgXcQ")
	if err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if calls.Load() != 1 || !strings.Contains(out.URL, "x.googlevideo.com") {
		t.Fatalf("calls = %d, url = %q", calls.Load(), out.URL)
	}
}

func TestResolveWorksWithoutYtDlpWhenThePlayerAnswers(t *testing.T) {
	y := NewYtDlpWithRunner("", fakeRunner("", nil, "", nil), nil, 0)
	y.player = fakePlayer(t, "https://rr1---sn-x.googlevideo.com/p?expire=1893456000&itag=251", nil)

	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("Resolve without yt-dlp: %v", err)
	}
	if !y.Playable() {
		t.Fatal("Playable() = false with a working fast path")
	}
}

func TestResolveReportsMissingYtDlpWhenBothFail(t *testing.T) {
	y := NewYtDlpWithRunner("", fakeRunner("", nil, "", nil), nil, 0)
	y.player = fakePlayer(t, "", ErrNotPlayable)
	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); !errors.Is(err, ErrYtDlpMissing) {
		t.Fatalf("err = %v, want ErrYtDlpMissing", err)
	}
}

func TestResolvePassesTheSessionCookieFileToYtDlp(t *testing.T) {
	var cookiePath, bodyDuring string
	var existsDuring bool
	runner := func(ctx context.Context, name string, args ...string) ([]byte, []byte, error) {
		for i, arg := range args {
			if arg != "--cookies" || i+1 >= len(args) {
				continue
			}
			cookiePath = args[i+1]
			info, err := os.Stat(cookiePath)
			existsDuring = err == nil && !info.IsDir()
			if raw, err := os.ReadFile(cookiePath); err == nil {
				bodyDuring = string(raw)
			}
		}
		return []byte(sampleStreamURL + "\n"), nil, nil
	}
	y := NewYtDlpWithRunner("yt-dlp", runner, nil, 0)
	jar := "# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t0\tSAPISID\tvalue\n"
	y.SetCookieSource(func() (string, bool) { return jar, true })

	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if cookiePath == "" {
		t.Fatal("yt-dlp was not given --cookies")
	}
	if !existsDuring {
		t.Fatalf("cookie file %q was missing during the yt-dlp run", cookiePath)
	}
	if !strings.Contains(bodyDuring, "Netscape HTTP Cookie File") || !strings.Contains(bodyDuring, "SAPISID") {
		t.Fatalf("cookie file body = %q", bodyDuring)
	}
	if _, err := os.Stat(cookiePath); !os.IsNotExist(err) {
		t.Fatalf("cookie file survived Resolve: %v", err)
	}
}

func TestResolveRemovesTheCookieFileWhenYtDlpFails(t *testing.T) {
	var cookiePath string
	runner := func(ctx context.Context, name string, args ...string) ([]byte, []byte, error) {
		for i, arg := range args {
			if arg == "--cookies" && i+1 < len(args) {
				cookiePath = args[i+1]
			}
		}
		return nil, []byte("ERROR: nope"), errors.New("exit status 1")
	}
	y := NewYtDlpWithRunner("yt-dlp", runner, nil, 0)
	y.SetCookieSource(func() (string, bool) { return "# Netscape HTTP Cookie File\n", true })

	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); !errors.Is(err, ErrStreamResolve) {
		t.Fatalf("err = %v, want ErrStreamResolve", err)
	}
	if cookiePath == "" {
		t.Fatal("yt-dlp was not given --cookies")
	}
	if _, err := os.Stat(cookiePath); !os.IsNotExist(err) {
		t.Fatalf("cookie file survived a failed Resolve: %v", err)
	}
}

func TestResolvePrefersAacAudioFormat(t *testing.T) {
	var gotArgs []string
	runner := func(ctx context.Context, name string, args ...string) ([]byte, []byte, error) {
		gotArgs = append([]string(nil), args...)
		return []byte(sampleStreamURL + "\n"), nil, nil
	}
	y := NewYtDlpWithRunner("yt-dlp", runner, nil, 0)
	y.SetCookieSource(func() (string, bool) { return "", false })

	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	for i, arg := range gotArgs {
		if arg == "-f" && i+1 < len(gotArgs) {
			if gotArgs[i+1] != "bestaudio[ext=m4a]/bestaudio[acodec=aac]/bestaudio" {
				t.Fatalf("format selector = %q", gotArgs[i+1])
			}
			return
		}
	}
	t.Fatalf("yt-dlp was not given -f: %v", gotArgs)
}

func TestLoadCacheIgnoresLegacyFormatCache(t *testing.T) {
	dir := t.TempDir()
	path := dir + "/streams.json"
	legacy := `{"dQw4w9WgXcQ":{"url":"https://rr1---sn-x.googlevideo.com/videoplayback?itag=251","expiresAt":"2099-01-01T00:00:00Z"}}`
	if err := os.WriteFile(path, []byte(legacy), 0o600); err != nil {
		t.Fatal(err)
	}
	SetCacheFile(path)
	t.Cleanup(func() { SetCacheFile("") })

	calls := atomic.Int32{}
	y := NewYtDlpWithRunner("yt-dlp", fakeRunner(sampleStreamURL, &calls, "", nil), nil, 0)
	y.loadCache()
	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	if calls.Load() != 1 {
		t.Fatalf("legacy cache was reused; runner calls = %d", calls.Load())
	}
}

func TestResolveSkipsCookiesWhenTheSessionIsEmpty(t *testing.T) {
	var gotArgs []string
	runner := func(ctx context.Context, name string, args ...string) ([]byte, []byte, error) {
		gotArgs = append([]string(nil), args...)
		return []byte(sampleStreamURL + "\n"), nil, nil
	}
	y := NewYtDlpWithRunner("yt-dlp", runner, nil, 0)
	y.SetCookieSource(func() (string, bool) { return "", false })

	if _, err := y.Resolve(context.Background(), "dQw4w9WgXcQ"); err != nil {
		t.Fatalf("Resolve: %v", err)
	}
	for _, arg := range gotArgs {
		if arg == "--cookies" {
			t.Fatalf("--cookies passed without a session: %v", gotArgs)
		}
	}
}

func TestPlayableRequiresABinaryOrTheFastPath(t *testing.T) {
	if NewYtDlpWithRunner("", nil, nil, 0).Playable() {
		t.Fatal("Playable() = true with neither yt-dlp nor the InnerTube player")
	}
	y := NewYtDlpWithRunner("", nil, nil, 0)
	y.player = fakePlayer(t, "", ErrNotPlayable)
	if !y.Playable() {
		t.Fatal("Playable() = false with the fast path configured")
	}
	if !NewYtDlpWithRunner("yt-dlp", nil, nil, 0).Playable() {
		t.Fatal("Playable() = false with yt-dlp available")
	}
}
