package app

import (
	"errors"
	"testing"

	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

// Settings says "waiting" while the login window is up, and the answer has to
// come from the window itself: the cookie read no longer fails with a lock, so
// there is no error left to infer it from.
func TestAccountStatusIsLockedWhileTheLoginWindowIsUp(t *testing.T) {
	svc := &App{
		account:   ytaccount.New(t.TempDir()),
		loginOpen: func() bool { return true },
	}

	if got := svc.AccountStatus(); !got.Locked {
		t.Fatalf("Locked = false with the login window open")
	}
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
