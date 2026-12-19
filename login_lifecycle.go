package main

import (
	"os"
	"time"
)

// superviseLoginWindow tracks whether the native window opened. A stuck or
// failed helper must never leave the account controls locked indefinitely.
func superviseLoginWindow(kill func() error, readyPath string, exited <-chan error, timeout time.Duration) string {
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	ready := func() bool { _, err := os.Stat(readyPath); return err == nil }
	for {
		select {
		case err := <-exited:
			if !ready() {
				return "not_opened"
			}
			if err != nil {
				return "closed_with_error"
			}
			return ""
		case <-ticker.C:
			if ready() {
				timer.Stop()
				ticker.Stop()
				if err := <-exited; err != nil {
					return "closed_with_error"
				}
				return ""
			}
		case <-timer.C:
			if ready() {
				if err := <-exited; err != nil {
					return "closed_with_error"
				}
				return ""
			}
			_ = kill()
			select {
			case <-exited:
			case <-time.After(2 * time.Second):
			}
			return "not_opened"
		}
	}
}
