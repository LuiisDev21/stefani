//go:build windows

package ytaccount

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	_ "modernc.org/sqlite"
)

// cookie is one row of the WebView2 cookie store, already decrypted.
type cookie struct {
	name   string
	value  string
	host   string
	path   string
	secure bool
}

func profileExists(profile string) bool {
	_, err := os.Stat(filepath.Join(profile, "Local State"))
	return err == nil
}

func unprotect(data []byte) ([]byte, error) {
	var in, out windows.DataBlob
	in.Data = &data[0]
	in.Size = uint32(len(data))
	if err := windows.CryptUnprotectData(&in, nil, nil, 0, nil, 0, &out); err != nil {
		return nil, err
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.Data)))
	return unsafe.Slice(out.Data, out.Size), nil
}

// parseMasterKey pulls the DPAPI-wrapped key out of the profile's Local State.
// The base64 blob carries a five-byte "DPAPI" tag before the protected bytes.
func parseMasterKey(raw []byte) ([]byte, error) {
	var state struct {
		OSCrypt struct {
			EncryptedKey string `json:"encrypted_key"`
		} `json:"os_crypt"`
	}
	if err := json.Unmarshal(raw, &state); err != nil {
		return nil, fmt.Errorf("perfil ilegible: %w", err)
	}
	blob, err := base64.StdEncoding.DecodeString(state.OSCrypt.EncryptedKey)
	if err != nil || len(blob) < 6 {
		return nil, fmt.Errorf("clave del perfil ilegible")
	}
	if string(blob[:5]) != "DPAPI" {
		return nil, fmt.Errorf("método de cifrado no soportado: %q", blob[:5])
	}
	return blob[5:], nil
}

// decryptCookie opens one v10 value. Chromium prefixes the plaintext with
// SHA256(host_key); it comes off when it matches, and stays when the value was
// written without it.
func decryptCookie(gcm cipher.AEAD, host string, enc []byte) (string, bool) {
	if len(enc) < 15 || string(enc[:3]) != "v10" {
		return "", false
	}
	plain, err := gcm.Open(nil, enc[3:15], enc[15:], nil)
	if err != nil || len(plain) == 0 {
		return "", false
	}
	if len(plain) > 32 {
		sum := sha256.Sum256([]byte(host))
		if bytes.Equal(sum[:], plain[:32]) {
			return string(plain[32:]), true
		}
	}
	return string(plain), true
}

// readCookies decrypts the profile cookies. WebView2 uses the same v10 scheme
// as Chromium (DPAPI-protected master key + AES-GCM) but not App-Bound
// Encryption, so this works where `--cookies-from-browser` fails.
//
// The browser keeps the database open for the life of the process, so a
// read-only open fails with a bare "unable to open database file". Copying the
// file and its side files first gives a consistent snapshot without asking the
// browser to let go of anything, and that is what lets the login live in a
// window of this process instead of a second one.
func readCookies(profile string) ([]cookie, error) {
	raw, err := os.ReadFile(filepath.Join(profile, "Local State"))
	if err != nil {
		return nil, ErrNotSignedIn
	}
	wrapped, err := parseMasterKey(raw)
	if err != nil {
		return nil, err
	}
	key, err := unprotect(wrapped)
	if err != nil {
		return nil, fmt.Errorf("descifrar la clave del perfil: %w", err)
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}

	snapshot, err := copyStore(filepath.Join(profile, "Default", "Network", "Cookies"))
	if err != nil {
		if isLocked(err) {
			return nil, ErrLocked
		}
		return nil, err
	}
	defer snapshot.cleanup()

	// The snapshot is a private temporary copy, so SQLite may recover a hot
	// rollback journal there without touching the live browser database.
	dsn := "file:" + filepath.ToSlash(snapshot.path) + "?mode=rw"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		if isLocked(err) {
			return nil, ErrLocked
		}
		return nil, fmt.Errorf("abrir las cookies: %w", err)
	}
	defer db.Close()

	rows, err := db.Query("select host_key, name, encrypted_value, path, is_secure from cookies")
	if err != nil {
		if isLocked(err) {
			return nil, ErrLocked
		}
		return nil, fmt.Errorf("leer las cookies: %w", err)
	}
	defer rows.Close()

	var out []cookie
	for rows.Next() {
		var host, name, path string
		var enc []byte
		var secure bool
		if err := rows.Scan(&host, &name, &enc, &path, &secure); err != nil {
			return nil, err
		}
		value, ok := decryptCookie(gcm, host, enc)
		if !ok {
			continue
		}
		out = append(out, cookie{name: name, value: value, host: host, path: path, secure: secure})
	}
	if err := rows.Err(); err != nil {
		if isLocked(err) {
			return nil, ErrLocked
		}
		return nil, err
	}
	return out, nil
}

func isLocked(err error) bool {
	if errors.Is(err, sql.ErrConnDone) ||
		errors.Is(err, windows.ERROR_SHARING_VIOLATION) ||
		errors.Is(err, windows.ERROR_LOCK_VIOLATION) {
		return true
	}
	text := strings.ToLower(err.Error())
	return strings.Contains(text, "locked") || strings.Contains(text, "busy") ||
		strings.Contains(text, "being used by another process") ||
		strings.Contains(text, "utilizado por otro proceso")
}

// cookieSnapshot is a private copy of a cookie store, removed on cleanup.
type cookieSnapshot struct {
	path    string
	cleanup func()
}

// copyStore copies the database and its side files into a temporary folder. The
// log goes first, so what it holds is never newer than the database SQLite
// replays it onto.
func copyStore(src string) (cookieSnapshot, error) {
	dir, err := os.MkdirTemp("", "stefani-cookies-")
	if err != nil {
		return cookieSnapshot{}, fmt.Errorf("preparar una copia de las cookies: %w", err)
	}
	snapshot := cookieSnapshot{
		path:    filepath.Join(dir, "Cookies"),
		cleanup: func() { _ = os.RemoveAll(dir) },
	}
	for _, suffix := range []string{"-wal", "-shm", "-journal", ""} {
		from := src + suffix
		if _, err := os.Stat(from); err != nil {
			if suffix == "" {
				snapshot.cleanup()
				return cookieSnapshot{}, ErrNotSignedIn
			}
			continue
		}
		if err := copyFile(from, snapshot.path+suffix); err != nil {
			snapshot.cleanup()
			return cookieSnapshot{}, fmt.Errorf("copiar las cookies: %w", err)
		}
	}
	return snapshot, nil
}

func copyFile(from, to string) error {
	data, err := os.ReadFile(from)
	if err != nil {
		return err
	}
	return os.WriteFile(to, data, 0o600)
}

// WaitProfileReleased waits until the cookie store is no longer held by a
// WebView2 process (or has no cookie store at all). The login helper runs in a
// separate process: its browser flushes the cookies when that process exits,
// and only then can the main process read the session it just created.
func WaitProfileReleased(profile string, limit time.Duration) bool {
	deadline := time.Now().Add(limit)
	for {
		_, err := readCookies(profile)
		if err == nil || !errors.Is(err, ErrLocked) {
			return true
		}
		if time.Now().After(deadline) {
			return false
		}
		time.Sleep(80 * time.Millisecond)
	}
}
