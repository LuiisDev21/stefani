//go:build windows

package app

import (
	"syscall"
	"unsafe"
)

var (
	kernel32                      = syscall.NewLazyDLL("kernel32.dll")
	procGetCurrentPackageFullName = kernel32.NewProc("GetCurrentPackageFullName")
)

// errNoPackage is APPMODEL_ERROR_NO_PACKAGE: the process has no package
// identity, which is the normal case for the NSIS install and for development.
const errNoPackage = 15700

// isPackaged reports whether the process runs from an MSIX package. The first
// call with a nil buffer answers ERROR_INSUFFICIENT_BUFFER when there is an
// identity to read, and APPMODEL_ERROR_NO_PACKAGE when there is not.
func isPackaged() bool {
	var length uint32
	result, _, _ := procGetCurrentPackageFullName.Call(uintptr(unsafe.Pointer(&length)), 0)
	return uint32(result) != errNoPackage
}
