//go:build !windows

package app

// isPackaged is always false outside Windows: the Store build only exists there.
func isPackaged() bool { return false }
