//go:build !windows || server

package app

// ConfigureShellIdentity is a no-op outside Windows, where the desktop
// environment names the app from the bundle instead.
func ConfigureShellIdentity(_ []byte) {}
