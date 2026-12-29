# README screenshot gallery

These PNGs are direct captures of the Windows native Wails WebView at 1440 × 900
from source commit `c74e7675366cf6432184b597dc5265ec805ef5dc` (v1.0.72).

The screenshots use the three original songs from `internal/demo`, with original
illustrative covers and locally created demonstration playlists. No real account,
personal music library or external media was used. The About capture uses a build
with the exact v1.0.72 version stamp. Online playback, AI and update checks were
disabled for this capture session.

| File | View |
| --- | --- |
| `immersive.png` | Immersive cover mode and synchronized lyrics |
| `home.png` | Home while a demo song is playing |
| `library.png` | Saved covers and tracks in the Paradise theme |
| `playlist.png` | Local playlist with a generated cover mosaic |
| `playlist-picker.png` | Universal add/remove selector |
| `lyrics.png` | Word-synchronized lyric panel and Spanish reading |
| `themes.png` | Developer theme previews, with Paradise selected |
| `audio.png` | Equalizer with the bass preset and spatial audio controls |
| `about.png` | Version and portable settings |

For future refreshes, use an isolated `STEFANI_HOME` with `STEFANI_SEED_DEMO=1`,
`STEFANI_DISABLE_ONLINE=1`, `STEFANI_DISABLE_AI=1` and
`STEFANI_DISABLE_UPDATES=1`. Use a unique test keyring service. Build the
intended release source with the correct version stamp, navigate the actual app,
and capture the WebView without editing the resulting UI. Check for transient
toasts, cropped controls, personal information and broken images before
replacing the gallery. Store listing assets in `store/screenshots` are managed
separately.
