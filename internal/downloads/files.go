package downloads

import (
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"unicode"

	"github.com/LuiisDev21/stefani/internal/domain"
)

var allowedAudioExt = map[string]bool{
	".m4a": true, ".mp3": true, ".aac": true, ".wav": true,
	".flac": true, ".ogg": true, ".opus": true, ".webm": true,
}

// EnsureRoot creates the downloads root and returns an error if it is not a
// usable directory. It is called before every write, so a deleted folder is
// recreated instead of producing a confusing failure.
func EnsureRoot(root string) error {
	root = strings.TrimSpace(root)
	if root == "" {
		return ErrNoRoot
	}
	if err := os.MkdirAll(root, 0o755); err != nil {
		return fmt.Errorf("crear carpeta de descargas: %w", err)
	}
	info, err := os.Stat(root)
	if err != nil {
		return fmt.Errorf("revisar carpeta de descargas: %w", err)
	}
	if !info.IsDir() {
		return fmt.Errorf("la carpeta de descargas no es un directorio")
	}
	return nil
}

// IsWithinRoot reports whether path resolves inside root. Both paths are
// cleaned and made absolute first.
func IsWithinRoot(root, path string) bool {
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return false
	}
	absPath, err := filepath.Abs(path)
	if err != nil {
		return false
	}
	rel, err := filepath.Rel(absRoot, absPath)
	if err != nil {
		return false
	}
	return rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) && !filepath.IsAbs(rel)
}

func shortHash(value string) string {
	sum := sha1.Sum([]byte(value))
	return hex.EncodeToString(sum[:])[:8]
}

// SanitizeName turns an artist/title pair into a safe file stem. Windows
// reserved device names are prefixed and trailing dots/spaces are removed.
func SanitizeName(value string) string {
	var b strings.Builder
	for _, r := range value {
		switch {
		case unicode.IsControl(r), r == '/', r == '\\', r == ':', r == '*',
			r == '?', r == '"', r == '<', r == '>', r == '|':
			b.WriteRune(' ')
		default:
			b.WriteRune(r)
		}
	}
	name := strings.TrimSpace(strings.Join(strings.Fields(b.String()), " "))
	name = strings.Trim(name, ". ")
	if name == "" {
		return "cancion"
	}
	runes := []rune(name)
	if len(runes) > 100 {
		name = strings.TrimSpace(string(runes[:100]))
	}
	if isReservedWindowsName(name) {
		name = "_" + name
	}
	return name
}

func isReservedWindowsName(name string) bool {
	base := strings.ToUpper(strings.TrimSpace(strings.SplitN(name, ".", 2)[0]))
	switch base {
	case "CON", "PRN", "AUX", "NUL",
		"COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
		"LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9":
		return true
	}
	return false
}

// SafeExtension normalizes a content-derived extension and rejects anything
// outside the audio formats the player supports.
func SafeExtension(ext string) string {
	ext = strings.ToLower(strings.TrimSpace(ext))
	if ext == "" || ext[0] != '.' {
		ext = "." + ext
	}
	if allowedAudioExt[ext] {
		return ext
	}
	return ".m4a"
}

// ExtensionFor chooses a file extension from a MIME type or a media URL's
// mime query parameter.
func ExtensionFor(contentType, rawURL string) string {
	ct := strings.ToLower(strings.TrimSpace(strings.Split(contentType, ";")[0]))
	switch ct {
	case "audio/mp4", "audio/x-m4a", "audio/m4a":
		return ".m4a"
	case "audio/webm":
		return ".webm"
	case "audio/ogg", "audio/opus":
		return ".ogg"
	case "audio/mpeg", "audio/mp3":
		return ".mp3"
	case "audio/aac":
		return ".aac"
	case "audio/flac":
		return ".flac"
	case "audio/wav", "audio/x-wav":
		return ".wav"
	}
	if parsed, err := url.Parse(rawURL); err == nil {
		if mime := strings.ToLower(parsed.Query().Get("mime")); mime != "" {
			return ExtensionFor(mime, "")
		}
		if ext := strings.ToLower(filepath.Ext(parsed.Path)); allowedAudioExt[ext] {
			return ext
		}
	}
	return ".m4a"
}

// FinalPath returns the final audio path under root for a track.
func FinalPath(root string, track domain.Track, ext string) (string, error) {
	if err := EnsureRoot(root); err != nil {
		return "", err
	}
	stem := SanitizeName(strings.TrimSpace(track.Artist) + " - " + strings.TrimSpace(track.Title))
	name := fmt.Sprintf("%s [%s]%s", stem, shortHash(track.ID), SafeExtension(ext))
	target := filepath.Join(root, name)
	if !IsWithinRoot(root, target) {
		return "", fmt.Errorf("ruta de descarga fuera de la carpeta")
	}
	return target, nil
}

// PartPath is the stable temporary file for a track while it downloads.
func PartPath(root, trackID string) (string, error) {
	if err := EnsureRoot(root); err != nil {
		return "", err
	}
	target := filepath.Join(root, "."+shortHash(trackID)+".part")
	if !IsWithinRoot(root, target) {
		return "", fmt.Errorf("ruta parcial fuera de la carpeta")
	}
	return target, nil
}

// ArtworkPath returns the sidecar cover path for a track.
func ArtworkPath(root, trackID, ext string) (string, error) {
	if err := EnsureRoot(root); err != nil {
		return "", err
	}
	ext = strings.ToLower(strings.TrimSpace(ext))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp":
	default:
		ext = ".jpg"
	}
	dir := filepath.Join(root, "artwork")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("crear carpeta de portadas: %w", err)
	}
	target := filepath.Join(dir, shortHash(trackID)+ext)
	if !IsWithinRoot(root, target) {
		return "", fmt.Errorf("ruta de portada fuera de la carpeta")
	}
	return target, nil
}

// Remove deletes a file if it exists; a missing file is not an error.
func Remove(path string) error {
	if strings.TrimSpace(path) == "" {
		return nil
	}
	err := os.Remove(path)
	if os.IsNotExist(err) {
		return nil
	}
	return err
}
