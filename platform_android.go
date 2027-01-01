//go:build android

package main

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/LuiisDev21/stefani/internal/brand"
	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/secret"
)

// platformConfigPaths puts the database, settings, logs and imports inside the
// Android app's private files directory (getFilesDir()), which is the only
// persistent, writable path the app owns on a real device.
func platformConfigPaths() (config.Paths, error) {
	base := strings.TrimSpace(application.Mobile.StoragePath())
	if base == "" {
		if override := strings.TrimSpace(os.Getenv("STEFANI_HOME")); override != "" {
			return config.ResolvePathsAt(override)
		}
		return config.Paths{}, errors.New("Android storage path unavailable")
	}
	return config.ResolvePathsAt(filepath.Join(base, brand.DataFolder))
}

// androidSecretStore stores API keys in Wails' Keystore-backed
// EncryptedSharedPreferences instead of the Linux/DBus keyring used on desktop.
type androidSecretStore struct {
	prefix string
}

func platformSecretStore(service string) secret.Store {
	return &androidSecretStore{prefix: service}
}

func (s *androidSecretStore) key(key string) string { return s.prefix + ":" + key }

func (s *androidSecretStore) Get(key string) (string, error) {
	value, found, err := application.Mobile.SecureGet(s.key(key))
	if err != nil {
		return "", fmt.Errorf("%w: %v", secret.ErrUnavailable, err)
	}
	if !found {
		return "", secret.ErrNotFound
	}
	return value, nil
}

func (s *androidSecretStore) Set(key, value string) error {
	if strings.TrimSpace(value) == "" {
		return fmt.Errorf("refusing to store an empty credential")
	}
	if err := application.Mobile.SecureSet(s.key(key), value); err != nil {
		return fmt.Errorf("%w: %v", secret.ErrUnavailable, err)
	}
	return nil
}

func (s *androidSecretStore) Delete(key string) error {
	if err := application.Mobile.SecureDelete(s.key(key)); err != nil {
		return fmt.Errorf("%w: %v", secret.ErrUnavailable, err)
	}
	return nil
}

func (s *androidSecretStore) Available() bool {
	_, _, err := application.Mobile.SecureGet(s.key("__probe__"))
	return err == nil
}

// The Google login helper is a desktop child process with a WebView2 profile;
// Android uses its own WebView activity and secure session store.
func accountLoginSupported() bool { return false }

// nativeAccountLogin reports that the frontend opens the Android login WebView.
func nativeAccountLogin() bool { return true }

// platformAccountSessionStore uses a fixed "stefani" prefix so the Java login
// activity and the Go session reader agree on stefani:ytaccount.session even if
// STEFANI_KEYRING_SERVICE changes the AI key namespace.
func platformAccountSessionStore(secret.Store) secret.Store {
	return &androidSecretStore{prefix: "stefani"}
}

// defaultDownloadsRoot keeps downloads inside the app's private files tree.
func defaultDownloadsRoot(paths config.Paths) string {
	return filepath.Join(paths.DataDir, "downloads")
}

// Android serves /media/<id> through the WebView asset bridge for now. TinyDroid
// runs the WebView in host Chrome and does not expose the guest loopback
// listener to it, so a localhost media server is unreachable there; the bridge
// path works both in TinyDroid and on devices (full-buffer playback until the
// streaming bridge lands).
func androidMediaServer() bool { return true }

// Wails' Android file picker copies the selected document into the app cache,
// which the OS may clear. Keep an app-owned copy for every imported audio file
// so the library keeps playing after a restart.
func persistPickedAudio(files []string, dataDir string) []string {
	if len(files) == 0 || strings.TrimSpace(dataDir) == "" {
		return files
	}
	dir := filepath.Join(dataDir, "audio")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return files
	}
	out := make([]string, 0, len(files))
	for _, source := range files {
		name := filepath.Base(source)
		if name == "" || name == "." || name == string(filepath.Separator) {
			out = append(out, source)
			continue
		}
		digest, err := fileDigest(source)
		if err != nil {
			out = append(out, source)
			continue
		}
		// Content-addressed folder keeps the user's original filename as the
		// track title fallback and makes importing the same file idempotent.
		folder := filepath.Join(dir, digest[:16])
		target := filepath.Join(folder, name)
		if _, err := os.Stat(target); err != nil {
			if err := os.MkdirAll(folder, 0o755); err != nil {
				out = append(out, source)
				continue
			}
			if err := copyFile(source, target); err != nil {
				_ = os.Remove(target)
				out = append(out, source)
				continue
			}
		}
		out = append(out, target)
	}
	return out
}

func fileDigest(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return "", err
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

func copyFile(source, target string) error {
	in, err := os.Open(source)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}
