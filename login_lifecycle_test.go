package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestLoginLifecycle(t *testing.T) {
	for _, tc := range []struct {
		name        string
		ready, exit bool
		exitErr     error
		want        string
	}{
		{"early exit", false, true, nil, "not_opened"},
		{"window closed normally", true, true, nil, ""},
		{"window crashed", true, true, errors.New("worker exit"), "closed_with_error"},
		{"timeout before window", false, false, nil, "not_opened"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "ready")
			if tc.ready {
				if err := os.WriteFile(path, nil, 0o600); err != nil {
					t.Fatal(err)
				}
			}
			ch := make(chan error, 1)
			if tc.exit {
				ch <- tc.exitErr
			}
			killed := false
			got := superviseLoginWindow(func() error { killed = true; ch <- nil; return nil }, path, ch, 20*time.Millisecond)
			if got != tc.want || killed == tc.exit {
				t.Fatalf("result=%q, killed=%v", got, killed)
			}
		})
	}
}
