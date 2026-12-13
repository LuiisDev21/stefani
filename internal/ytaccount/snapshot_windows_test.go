//go:build windows

package ytaccount

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

// The browser keeps the database open, so the read has to work from a copy. The
// log carries the rows written since the last checkpoint: leaving it behind
// would read a session that is one sign-in old.
func TestCopyStoreTakesTheLogWithTheDatabase(t *testing.T) {
	src := filepath.Join(t.TempDir(), "Cookies")
	if err := os.WriteFile(src, []byte("database"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(src+"-wal", []byte("log"), 0o600); err != nil {
		t.Fatal(err)
	}

	snapshot, err := copyStore(src)
	if err != nil {
		t.Fatalf("copyStore: %v", err)
	}
	defer snapshot.cleanup()

	got, err := os.ReadFile(snapshot.path)
	if err != nil || string(got) != "database" {
		t.Fatalf("database copy = %q, %v", got, err)
	}
	got, err = os.ReadFile(snapshot.path + "-wal")
	if err != nil || string(got) != "log" {
		t.Fatalf("log copy = %q, %v", got, err)
	}
}

func TestCopyStoreCleansUpAfterItself(t *testing.T) {
	src := filepath.Join(t.TempDir(), "Cookies")
	if err := os.WriteFile(src, []byte("database"), 0o600); err != nil {
		t.Fatal(err)
	}

	snapshot, err := copyStore(src)
	if err != nil {
		t.Fatalf("copyStore: %v", err)
	}
	dir := filepath.Dir(snapshot.path)
	snapshot.cleanup()

	if _, err := os.Stat(dir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("snapshot folder survived cleanup: %v", err)
	}
}

// A profile with no cookie store is a normal state, not a failure.
func TestCopyStoreWithoutAStoreMeansNoSession(t *testing.T) {
	if _, err := copyStore(filepath.Join(t.TempDir(), "Cookies")); !errors.Is(err, ErrNotSignedIn) {
		t.Fatalf("want ErrNotSignedIn, got %v", err)
	}
}
