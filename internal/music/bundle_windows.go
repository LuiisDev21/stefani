//go:build windows

package music

import _ "embed"

// The official Windows build of yt-dlp, embedded so a fresh install can resolve
// audio without Python, without a network round-trip and without the user
// installing anything. Unlicense (public domain); the version lives next to the
// binary in assets/VERSION and is reported by the settings panel.
//
//go:embed assets/yt-dlp.exe
var bundledYtDlp []byte

// bundledYtDlpVersion is the release this build carries.
const bundledYtDlpVersion = "2026.12.06"
