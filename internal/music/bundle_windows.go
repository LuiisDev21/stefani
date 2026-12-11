//go:build windows

package music

import _ "embed"

// The official Windows build of yt-dlp, embedded so a fresh install works
// without Python, network or user setup. Unlicense (public domain); the version
// is bundledYtDlpVersion and the bump procedure is in assets/README.md.
//
//go:embed assets/yt-dlp.exe
var bundledYtDlp []byte

// bundledYtDlpVersion is the release this build carries.
const bundledYtDlpVersion = "2026.12.06"
