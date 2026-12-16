package app

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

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

func TestConnectAccountWatchesTheWindowAndClosesOnSession(t *testing.T) {
	var mu sync.Mutex
	open := false
	var openedURL string
	closed := 0
	probed := make(chan struct{}, 1)
	closedCh := make(chan struct{}, 1)
	ready := false
	emitter := &recordingEmitter{}
	svc := &App{
		account:             ytaccount.New(t.TempDir()),
		emitter:             emitter,
		accountPollInterval: 2 * time.Millisecond,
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
		closeLogin: func() error {
			mu.Lock()
			open = false
			closed++
			mu.Unlock()
			closedCh <- struct{}{}
			return nil
		},
		accountProbe: func(context.Context) bool {
			select {
			case probed <- struct{}{}:
			default:
			}
			mu.Lock()
			defer mu.Unlock()
			return ready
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
	select {
	case <-probed:
	case <-time.After(500 * time.Millisecond):
		t.Fatal("login watcher never probed the profile")
	}
	status := svc.AccountStatus()
	if !status.Locked || !status.Connecting {
		t.Fatalf("AccountStatus while waiting = %+v, want locked + connecting", status)
	}
	mu.Lock()
	ready = true
	mu.Unlock()
	select {
	case <-closedCh:
	case <-time.After(500 * time.Millisecond):
		t.Fatal("login watcher never closed the window after the session was ready")
	}
	deadline := time.Now().Add(time.Second)
	for svc.accountConnecting() && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if svc.accountConnecting() {
		t.Fatal("AccountStatus still connecting after the watcher finished")
	}
	mu.Lock()
	gotClosed := closed
	mu.Unlock()
	if gotClosed != 1 {
		t.Fatalf("closeLogin calls = %d, want 1", gotClosed)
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
