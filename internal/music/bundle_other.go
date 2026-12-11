//go:build !windows

package music

// Only the Windows build carries a binary. Elsewhere the managed copy is
// downloaded on first use, as before.
var bundledYtDlp []byte

const bundledYtDlpVersion = ""
