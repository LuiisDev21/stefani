//go:build !windows

package ytaccount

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
