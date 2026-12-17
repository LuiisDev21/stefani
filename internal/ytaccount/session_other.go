//go:build !windows

package ytaccount

import "time"

// The account session lives in the WebView2 profile, which only exists on
// Windows. Other platforms report the feature as unavailable.

type cookie struct {
	name   string
	value  string
	host   string
	path   string
	secure bool
}

func profileExists(string) bool { return false }

func readCookies(string) ([]cookie, error) {
	return nil, ErrUnsupported
}

// WaitProfileReleased has nothing to wait for outside Windows (no WebView2
// profile is read there).
func WaitProfileReleased(string, time.Duration) bool { return true }
