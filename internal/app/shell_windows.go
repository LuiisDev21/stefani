//go:build windows && !server

package app

import (
	"bytes"
	"os"
	"path/filepath"
	"syscall"
	"unsafe"

	"github.com/LuiisDev21/stefani/internal/brand"
	"golang.org/x/sys/windows/registry"
)

// appUserModelID is what Windows shows as the app name in the media flyout and
// the notification centre. Without an explicit id the shell falls back to
// "Unknown application".
const appUserModelID = brand.Identifier

// ConfigureShellIdentity gives an unpackaged Stefani process a name and icon.
func ConfigureShellIdentity(icon []byte) {
	// MSIX already supplies a registered identity and tile logo.
	var size uint32
	getPackage := syscall.NewLazyDLL("kernel32.dll").NewProc("GetCurrentPackageFullName")
	if result, _, _ := getPackage.Call(uintptr(unsafe.Pointer(&size)), 0); result == 122 {
		return
	}
	proc := syscall.NewLazyDLL("shell32.dll").NewProc("SetCurrentProcessExplicitAppUserModelID")
	if id, err := syscall.UTF16PtrFromString(appUserModelID); err == nil {
		_, _, _ = proc.Call(uintptr(unsafe.Pointer(id)))
	}

	exe, err := os.Executable()
	if err != nil {
		return
	}
	key, _, err := registry.CreateKey(
		registry.CURRENT_USER,
		`Software\Classes\AppUserModelId\`+appUserModelID,
		registry.WRITE,
	)
	if err != nil {
		return
	}
	defer key.Close()
	_ = key.SetStringValue("DisplayName", brand.Name)
	iconPath := exe
	if cache, err := os.UserCacheDir(); err == nil && len(icon) != 0 {
		dir := filepath.Join(cache, brand.DataFolder, "shell")
		path := filepath.Join(dir, "stefani-icon.png")
		if err := os.MkdirAll(dir, 0o755); err == nil {
			existing, _ := os.ReadFile(path)
			if bytes.Equal(existing, icon) || os.WriteFile(path, icon, 0o644) == nil {
				iconPath = path
			}
		}
	}
	_ = key.SetStringValue("IconUri", iconPath)
}
