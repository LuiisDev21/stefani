<p align="center">
  <img src="brand/final/final-horizontal.svg" alt="STEFANI" height="72" />
</p>

# STEFANI

[![Release](https://github.com/LuiisDev21/stefani/actions/workflows/release.yml/badge.svg)](https://github.com/LuiisDev21/stefani/actions/workflows/release.yml)
[![CI](https://github.com/LuiisDev21/stefani/actions/workflows/ci.yml/badge.svg)](https://github.com/LuiisDev21/stefani/actions/workflows/ci.yml)

A desktop music player built around the lyrics. STEFANI plays local files and
YouTube Music, follows the words in time with the audio, and shows how every
line sounds: a Spanish-friendly reading of the words and, when a provider is
configured, a contextual translation with notes on the hard sounds.

Windows is the tested platform. The release workflow also builds Linux and
macOS (Apple silicon) artifacts.

<p align="center">
  <img src="docs/screenshots/home.png" alt="Home" width="49%">
  <img src="docs/screenshots/lyrics.png" alt="Synchronized lyrics with pronunciation" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/playlist.png" alt="Playlist imported from YouTube Music" width="49%">
  <img src="docs/screenshots/about.png" alt="Version and update status" width="49%">
</p>

## Features

- **Local playback.** Imports mp3, m4a, aac, wav, flac, ogg and opus. Files are
  referenced in place; nothing is copied into the library.
- **Synchronized lyrics.** LRC, enhanced LRC with word timings and plain text.
  Auto-scroll yields as soon as you scroll manually.
- **Phonetic reading with no setup.** US IPA and a Spanish approximation for any
  lyric, generated locally from the CMU dictionary. No API key required.
- **AI translation.** With a provider configured, the Generate button adds a
  contextual translation and short notes on difficult sounds. Without one, a
  keyless machine translation (Unison, then Google Translate) is shown as a
  fallback and cached per lyric line.
- **Playback speed.** 0.75x, 1x and 1.25x.
- **YouTube Music.** Search and play the catalogue resolving audio through
  InnerTube's visionOS client first and `yt-dlp` as fallback, with the same
  lyrics panel. Unofficial integration, enabled by default.
- **Library, favorites and playlists.** Local lists plus import of YouTube Music
  playlists from a connected Google account. Each playlist remembers its display
  order without changing its manual order. Start a shuffled queue in one click,
  and choose a custom cover or let the playlist combine up to four track covers.
- **ARTPOP theme.** Find it under Appearance > Developer selection. The three
  typefaces ship locally with their licenses in [frontend/public/artpop](frontend/public/artpop).
- **Joanne theme.** An ivory, dusty-pink and powder-blue preset in the same
  Developer selection, with [offline Source fonts](frontend/public/joanne).
- **Paradise theme.** Champagne gold, warm bronze and pool-green accents in Developer
  selection, with local [Oswald typography](frontend/public/paradise).
- **Immersive mode.** Full-screen lyrics with the current line highlighted.
  Word karaoke uses a soft sweep, glow, line scale and a blur ladder.
- **AI settings.** Any OpenAI-compatible Chat Completions endpoint. The key lives
  in the OS credential store, never in the database or the logs.
- **Themes and portable settings.** Token themes (`stefani` and light `papel`)
  with an optional cover-derived accent; Settings has section search, lyric
  size/glow/motion preferences and export/import of `stefani-ajustes.json`
  without the API key.
- **Updates.** Stefani shows the installed version under Settings → Acerca de.
  Desktop builds notify once per newer GitHub release and show its release notes.
  The installer only starts after you choose to update.

## Install

Download the artifact for your platform from the
[latest release](https://github.com/LuiisDev21/stefani/releases/latest):

| Platform | Asset |
| --- | --- |
| Windows | `stefani-windows-amd64.zip` (portable build and NSIS installer) |
| Linux | `stefani-linux-amd64.tar.gz` |
| macOS (Apple silicon) | `stefani-macos-arm64.zip` |

The Windows installer bundles `yt-dlp`, so online playback works on first launch.
After installing, **Settings → Acerca de** keeps the app up to date: it checks the
latest release and, when there is a newer one, downloads the installer and asks
Windows for elevation.

## Release notes

Pass a Markdown file with user-facing highlights to the manual release workflow:

```sh
gh workflow run release.yml --ref main -F notes=@release-notes.md
```

The workflow appends the commit history and publishes the same notes on GitHub
and as `NOTAS-DE-VERSION.md`, which the desktop updater reads. Windows Store
installs keep using Microsoft Store for updates.

## Build from source

Requirements:

- Go 1.26 or newer (tested with 1.27.1)
- Node 22 or newer and pnpm 11
- Wails CLI v3: `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0`
- Windows: WebView2 (included in Windows 11) and a C compiler for cgo
- Linux: `libgtk-3-dev`, `libgtk-4-dev`, `libwebkit2gtk-4.1-dev` and
  `libwebkitgtk-6.0-dev`
- macOS: Xcode Command Line Tools

```bash
# 1. frontend dependencies
cd frontend && pnpm install && cd ..

# 2. Go to TypeScript bindings (after changing the service API)
wails3 generate bindings -ts

# 3. development with hot reload
wails3 dev

# 4. desktop build
go build -o bin/stefani.exe .    # Windows
go build -o bin/stefani .        # Linux / macOS
```

`wails3 build` packages the native app and, on Windows, the NSIS installer.

### Frontend in a browser

The desktop binary opens no ports. To inspect the UI from Chrome or Edge, run the
server build, which serves the whole app over HTTP with the same database:

```powershell
.\scripts\serve-web.ps1 -Rebuild
```

It listens on <http://127.0.0.1:8080>. `-Lan` exposes it on the local network
(`STEFANI_WEB_HOST=0.0.0.0`); there is no authentication, so use it only on a
trusted network.

## How it works

- **Go** owns playback state, the library, SQLite storage, the lyrics pipeline
  (LRC parsing, LRCLIB, CMUdict phonetics) and the InnerTube + `yt-dlp`
  integration.
- **React 19 + Vite** render the UI. The player clock is the single source of
  truth: the lyric view derives the active line, the active word and the fill
  progress from a timestamp and never keeps its own timer.
- **Wails 3** hosts the WebView2 window and exposes the service as typed
  TypeScript bindings.
- Online audio is streamed through a Range proxy in front of `yt-dlp`, so seeking
  works like a local file. The Windows build carries the official `yt-dlp` inside
  the executable and extracts it to the app's folder on first launch, so a clean
  machine needs neither Python nor `PATH`; a copy the user updates from Settings
  takes priority over the bundled one.

## Tests

```bash
go test ./internal/... -count=1      # domain, storage, lyrics, AI
go vet ./...

cd frontend
pnpm exec tsc --noEmit
pnpm test
pnpm exec playwright test            # E2E against the real Go server
```

The E2E harness builds the app with `-tags server` and drives it with Playwright
against `http://127.0.0.1:8080` using a temporary `STEFANI_HOME`, so it never
touches the real profile. Coverage and details live in
[docs/TESTING.md](docs/TESTING.md).

## Data and privacy

- Everything is stored in the user configuration directory:
  `%APPDATA%\stefani` on Windows, `~/.config/stefani` on Linux and macOS.
- The database is SQLite at `data/stefani.db`.
- The AI API key is kept in the system credential store, never in the database,
  the config file or the logs.
- The Google session used to read playlists lives in the app's WebView2 profile;
  it is never copied to the database, the config file or the logs.
- Lyrics fetched from LRCLIB are cached locally for private use.
- When the machine translation is displayed, lyric lines are sent to Unison and
  Google Translate; no lines are sent while it is hidden or when an AI annotation
  already exists.
- No telemetry and no accounts of our own.

## Limitations

- **YouTube Music catalogue tracks.** Search and playlist import use the public
  web client (InnerTube). Tracks without a playable stream are opened in the
  official page instead of playing in-app; the experimental catalogue must be
  enabled in Settings.
- **eSpeak NG is not bundled.** Its GPL license complicates binary distribution.
  The Spanish approximation is computed locally with CMUdict; IPA for a new song
  comes from the configured AI provider.
- **Word alignment.** When a lyric only has line timings, the app says so and
  never invents word timings.
- **Speed and seeking** depend on the HTML5 audio engine; sources that do not
  support them (the YouTube catalogue) disable those controls.
- **Unsigned builds.** The Windows installer and the portable executable carry a
  self-signed certificate, so SmartScreen still warns about an unknown publisher.
  The macOS build is neither signed nor notarized.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Providers](docs/PROVIDERS.md)
- [Testing](docs/TESTING.md)
- [Security](docs/SECURITY.md)
- [Licenses](docs/LICENSES.md)
- [Decisions](docs/DECISIONS.md)
- [Roadmap](docs/ROADMAP.md)

The product name, identifier and branding live in `internal/brand/brand.go` and
`build/config.yml`; renaming the product does not require touching the
architecture.

The mark itself — a wave resting on a line, the music and the lyric — lives in
`brand/final/`: symbol, single-ink versions, horizontal and stacked lockups (name
outlined), favicons and app icons. `brand/final/GUIA.md` has the palette, the
minimum sizes and the misuse list. The UI component is
`frontend/src/components/ui/Logo.tsx`.
