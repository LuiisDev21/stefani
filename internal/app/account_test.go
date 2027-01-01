package app

import (
	"bytes"
	"encoding/json"
	"errors"
	"log/slog"
	"os"
	"runtime"
	"strings"
	"sync"
	"testing"

	"github.com/LuiisDev21/stefani/internal/secret"
	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

// Settings says "connecting" while the login window is up, and the answer has
// to come from the window itself: the cookie read no longer fails with a lock,
// so there is no error left to infer it from.
func TestAccountStatusIsLockedWhileTheLoginWindowIsUp(t *testing.T) {
	svc := &App{
		account:   ytaccount.New(t.TempDir()),
		loginOpen: func() bool { return true },
	}

	if got := svc.AccountStatus(); !got.Locked {
		t.Fatalf("Locked = false with the login window open")
	}
	if got := svc.AccountStatus(); got.Connecting {
		t.Fatal("Connecting = true without an active sign-in watch")
	}
}

func TestConnectAccountStartsTheHelperAndClearsOnClose(t *testing.T) {
	var mu sync.Mutex
	open := false
	var openedURL string
	emitter := &recordingEmitter{}
	svc := &App{
		account: ytaccount.New(t.TempDir()),
		emitter: emitter,
		openLogin: func(url string) error {
			mu.Lock()
			openedURL = url
			open = true
			mu.Unlock()
			return nil
		},
		loginOpen: func() bool {
			mu.Lock()
			defer mu.Unlock()
			return open
		},
	}

	if err := svc.ConnectAccount(); err != nil {
		t.Fatalf("ConnectAccount: %v", err)
	}
	mu.Lock()
	gotURL := openedURL
	mu.Unlock()
	if !strings.Contains(gotURL, "service=youtube") || !strings.Contains(gotURL, "music.youtube.com") || strings.Contains(gotURL, "myaccount.google.com") {
		t.Fatalf("login URL = %q, want a redirect to music.youtube.com", gotURL)
	}
	status := svc.AccountStatus()
	if !status.Locked || !status.Connecting {
		t.Fatalf("AccountStatus while waiting = %+v, want locked + connecting", status)
	}
	mu.Lock()
	open = false
	mu.Unlock()
	svc.AccountWindowClosed("")
	if svc.accountConnecting() {
		t.Fatal("still connecting after the helper window closed")
	}
	if svc.loginIssue != "not_confirmed" {
		t.Fatalf("stored login issue = %q, want not_confirmed", svc.loginIssue)
	}
	// Only Windows has the WebView profile read by AccountStatus.
	wantIssue := ""
	if runtime.GOOS == "windows" {
		wantIssue = "not_confirmed"
	}
	if got := svc.AccountStatus().LoginIssue; got != wantIssue {
		t.Fatalf("reported login issue = %q, want %q", got, wantIssue)
	}
	if len(emitter.events) == 0 || emitter.events[len(emitter.events)-1] != "account:closed" {
		t.Fatalf("events = %v, want account:closed", emitter.events)
	}
}

type recordingEmitter struct {
	events []string
}

func (e *recordingEmitter) Emit(name string, _ ...any) bool {
	e.events = append(e.events, name)
	return true
}

func TestAccountStatusWithoutALoginWindowReadsTheProfile(t *testing.T) {
	svc := &App{
		account:   ytaccount.New(t.TempDir()),
		loginOpen: func() bool { return false },
	}

	got := svc.AccountStatus()
	if got.Locked {
		t.Fatal("Locked = true with no login window")
	}
	if got.Connected {
		t.Fatal("Connected = true without a profile")
	}
}

func TestSignOutAndroidClearsSecureSessionAndKeepsPublicLocal(t *testing.T) {
	const marker = "cookie-marker-never-leaks"
	store := secret.NewMemory()
	raw := `{"cookies":[{"name":"SAPISID","value":"` + marker + `","domain":".youtube.com","path":"/","secure":true}]}`
	if err := store.Set("ytaccount.session", raw); err != nil {
		t.Fatalf("seed secure store: %v", err)
	}
	env := newTestEnv(t)
	env.app.account = ytaccount.NewWithStore(store)
	env.app.nativeAccountLogin = true
	if !env.app.account.Available() {
		t.Fatal("seeded session should be available")
	}
	if err := env.app.SignOutAccount(); err != nil {
		t.Fatalf("SignOutAccount: %v", err)
	}
	if _, err := store.Get("ytaccount.session"); !errors.Is(err, secret.ErrNotFound) {
		t.Fatalf("secure session key still present: %v", err)
	}
	if env.app.account.Available() {
		t.Fatal("account still available after sign-out")
	}
	// Public and local features must keep working after closing the session.
	data, err := env.app.Bootstrap()
	if err != nil {
		t.Fatalf("Bootstrap after sign-out: %v", err)
	}
	if len(data.Library) == 0 {
		t.Fatal("local library disappeared after sign-out")
	}
	if _, err := env.app.Track("demo:paper-boats"); err != nil {
		t.Fatalf("local track unavailable after sign-out: %v", err)
	}
	// The cookie marker must not reach DTOs, config or the SQLite file.
	encoded, _ := json.Marshal(data)
	if strings.Contains(string(encoded), marker) {
		t.Fatal("bootstrap DTO leaked the session cookie")
	}
	if configRaw, err := os.ReadFile(env.configs.Path()); err == nil && strings.Contains(string(configRaw), marker) {
		t.Fatal("config.json leaked the session cookie")
	}
	for _, path := range []string{env.dbPath, env.dbPath + "-wal"} {
		if rawDB, err := os.ReadFile(path); err == nil && strings.Contains(string(rawDB), marker) {
			t.Fatalf("%s leaked the session cookie", path)
		}
	}
}

func TestAccountLogsNeverCarryCookies(t *testing.T) {
	const marker = "cookie-marker-never-leaks"
	store := secret.NewMemory()
	raw := `{"cookies":[{"name":"SAPISID","value":"` + marker + `","domain":".youtube.com","path":"/","secure":true}]}`
	if err := store.Set("ytaccount.session", raw); err != nil {
		t.Fatalf("seed secure store: %v", err)
	}
	env := newTestEnv(t)
	var logs bytes.Buffer
	env.app.log = slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	env.app.account = ytaccount.NewWithStore(store)
	env.app.nativeAccountLogin = true
	_ = env.app.AccountStatus()
	_, _ = env.app.AccountPlaylists()
	if err := env.app.SignOutAccount(); err != nil {
		t.Fatalf("SignOutAccount: %v", err)
	}
	if _, err := env.app.Bootstrap(); err != nil {
		t.Fatalf("Bootstrap: %v", err)
	}
	if text := logs.String(); strings.Contains(text, marker) || strings.Contains(text, "SAPISID") {
		t.Fatalf("logs leaked the session cookie: %s", text)
	}
}

func TestAccountDTOsAndErrorsNeverCarryCookies(t *testing.T) {
	const marker = "cookie-marker-never-leaks"
	for _, dto := range []AccountDTO{
		accountErrorDTO(ytaccount.ErrRevoked),
		{Connected: true, Name: "Name", Email: "name@example.com", Playlists: 2},
		{LoginIssue: "blocked"},
	} {
		encoded, err := json.Marshal(dto)
		if err != nil {
			t.Fatalf("marshal account DTO: %v", err)
		}
		if strings.Contains(string(encoded), marker) || strings.Contains(string(encoded), "SAPISID") {
			t.Fatalf("account DTO leaked session data: %s", encoded)
		}
	}
}

func TestAccountErrorMapsARevokedSession(t *testing.T) {
	if got := accountErrorDTO(ytaccount.ErrRevoked); !got.Expired || got.Connected {
		t.Fatalf("dto = %+v", got)
	}
	if got := accountErrorDTO(errors.New("otra cosa")); got.Expired || got.Connected {
		t.Fatalf("dto = %+v", got)
	}
}
