//go:build !android

package main

import (
	"os"
	"strings"

	"github.com/LuiisDev21/stefani/internal/brand"
	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/secret"
)

// platformConfigPaths keeps the desktop behavior: STEFANI_HOME for isolated
// runs, otherwise the per-user configuration directory.
func platformConfigPaths() (config.Paths, error) {
	if override := strings.TrimSpace(os.Getenv("STEFANI_HOME")); override != "" {
		return config.ResolvePathsAt(override)
	}
	return config.ResolvePaths(brand.DataFolder)
}

func platformSecretStore(service string) secret.Store { return secret.New(service) }

func accountLoginSupported() bool { return true }

// nativeAccountLogin is false on desktop: the WebView2 helper opens the login.
func nativeAccountLogin() bool { return false }

// platformAccountSessionStore is Android-only; desktop uses the WebView2 profile.
func platformAccountSessionStore(secret.Store) secret.Store { return nil }

// defaultDownloadsRoot is the user-visible desktop Music/STEFANI folder.
func defaultDownloadsRoot(_ config.Paths) string {
	return config.DefaultDownloadsFolder()
}

func androidMediaServer() bool { return false }

// persistPickedAudio is a no-op on desktop, where the picked paths point at
// stable files on disk.
func persistPickedAudio(files []string, _ string) []string { return files }
