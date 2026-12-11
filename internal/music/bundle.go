package music

import (
	"os"
	"path/filepath"
	"sync"
)

// minimumBinarySize is the floor a real yt-dlp passes. A truncated download or
// an interrupted extraction leaves something smaller, and running that would
// fail with a confusing error much later.
const minimumBinarySize = 1 << 20

// ensureMu keeps two concurrent resolvers from writing the same file.
var ensureMu sync.Mutex

// usable reports whether path holds something that looks like the binary.
func usable(path string) bool {
	if path == "" {
		return false
	}
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		return false
	}
	return info.Size() >= minimumBinarySize
}

// ensureManaged returns the app's own copy of yt-dlp, extracting the embedded
// build the first time. A fresh install has no Python, no PATH entry and often
// no network yet: the copy has to come from inside the application.
//
// The managed copy wins when it already exists, because the user may have
// updated it past the embedded version. Writes go to a temporary file that is
// renamed into place, so an interrupted run never leaves a half binary.
func ensureManaged() string {
	target := managedBinary()
	if target == "" {
		return ""
	}
	if usable(target) {
		return target
	}
	if len(bundledYtDlp) == 0 {
		return ""
	}

	ensureMu.Lock()
	defer ensureMu.Unlock()
	if usable(target) {
		return target
	}
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		return ""
	}
	tmp := target + ".part"
	if err := os.WriteFile(tmp, bundledYtDlp, 0o755); err != nil {
		return ""
	}
	if info, err := os.Stat(tmp); err != nil || info.Size() < minimumBinarySize {
		_ = os.Remove(tmp)
		return ""
	}
	if err := os.Rename(tmp, target); err != nil {
		_ = os.Remove(tmp)
		return ""
	}
	return target
}

// BundledYtDlpVersion is the yt-dlp release compiled into this build, empty on
// platforms without one.
func BundledYtDlpVersion() string { return bundledYtDlpVersion }
