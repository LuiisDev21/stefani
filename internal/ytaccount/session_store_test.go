package ytaccount

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/secret"
)

func TestClearSessionDeletesSecureKeyAndLeavesNoSession(t *testing.T) {
	store := secret.NewMemory()
	const marker = "cookie-marker-never-leaks"
	raw := `{"cookies":[{"name":"SAPISID","value":"` + marker + `","domain":".youtube.com","path":"/","secure":true}]}`
	if err := store.Set(sessionKey, raw); err != nil {
		t.Fatalf("seed store: %v", err)
	}
	client := NewWithStore(store)
	if err := client.ClearSession(); err != nil {
		t.Fatalf("clear session: %v", err)
	}
	if _, err := store.Get(sessionKey); !errors.Is(err, secret.ErrNotFound) {
		t.Fatalf("secure key still present: %v", err)
	}
	if client.Available() || client.HasSessionCookie() {
		t.Fatal("cleared session must not report available cookies")
	}
}

func TestMalformedSessionErrorDoesNotLeakCookieText(t *testing.T) {
	store := secret.NewMemory()
	const marker = "cookie-marker-never-leaks"
	if err := store.Set(sessionKey, `{"cookies":[`+marker); err != nil {
		t.Fatalf("seed store: %v", err)
	}
	client := NewWithStore(store)
	if _, err := client.SignedIn(context.Background()); err == nil {
		t.Fatal("malformed session should fail")
	} else if strings.Contains(err.Error(), marker) {
		t.Fatalf("error leaked session content: %v", err)
	}
}

func TestNewWithStoreReadsAndClearsSession(t *testing.T) {
	store := secret.NewMemory()
	raw := `{"cookies":[{"name":"SAPISID","value":"session-value","domain":".youtube.com","path":"/","secure":true}]}`
	if err := store.Set(sessionKey, raw); err != nil {
		t.Fatalf("seed store: %v", err)
	}
	client := NewWithStore(store)
	if !client.Available() {
		t.Fatal("session store should be available")
	}
	if !client.HasSessionCookie() {
		t.Fatal("SAPISID should be recognized")
	}
	if err := client.ClearSession(); err != nil {
		t.Fatalf("clear session: %v", err)
	}
	if client.Available() {
		t.Fatal("cleared session must not be available")
	}
}

func TestNewWithStoreWithoutSessionIsNotSignedIn(t *testing.T) {
	client := NewWithStore(secret.NewMemory())
	if client.Available() {
		t.Fatal("empty store must not report an available session")
	}
}
