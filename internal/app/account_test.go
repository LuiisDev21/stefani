package app

import (
	"errors"
	"runtime"
	"strings"
	"sync"
	"testing"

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

func TestAccountErrorMapsARevokedSession(t *testing.T) {
	if got := accountErrorDTO(ytaccount.ErrRevoked); !got.Expired || got.Connected {
		t.Fatalf("dto = %+v", got)
	}
	if got := accountErrorDTO(errors.New("otra cosa")); got.Expired || got.Connected {
		t.Fatalf("dto = %+v", got)
	}
}
