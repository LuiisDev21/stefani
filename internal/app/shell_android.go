//go:build android && !server

package app

// shellDesktop is false on Android: the native window chrome and the desktop
// title bar do not exist there.
func shellDesktop() bool { return false }
