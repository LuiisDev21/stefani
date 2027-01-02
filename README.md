<p align="center">
  <img src="brand/final/final-horizontal.svg" alt="STEFANI" height="72" />
</p>

# STEFANI

[![Latest release](https://img.shields.io/github/v/release/LuiisDev21/stefani)](https://github.com/LuiisDev21/stefani/releases/latest)
[![CI](https://github.com/LuiisDev21/stefani/actions/workflows/ci.yml/badge.svg)](https://github.com/LuiisDev21/stefani/actions/workflows/ci.yml)

A desktop music player built around the lyrics. Listen to your own music or
discover tracks through YouTube Music, follow synchronized lyrics with
Spanish-friendly pronunciation and translation, and make the listening room
your own.

**[Download STEFANI](https://github.com/LuiisDev21/stefani/releases/latest)** · [Features](#features) · [Screenshots](#screenshots) · [Build from source](#build-from-source)

<p align="center">
  <a href="docs/screenshots/immersive.png"><img src="docs/screenshots/immersive.png" alt="Immersive cover view with synchronized lyrics, pronunciation, translation and wave progress" width="100%"></a>
</p>

Windows is the tested desktop platform. Releases publish the Windows build,
the Microsoft Store MSIX package and the Android APK (arm64).

## Features

- **Listen your way.** Play local MP3, M4A, AAC, WAV, FLAC, OGG and Opus files,
  or search the YouTube Music catalogue through the unofficial integration.
  Resume the last queue and position without automatically starting playback.
- **Lyrics in sync.** Word-level karaoke when timings are available, or line
  timings and plain text. Follow Spanish-friendly pronunciation and translation,
  with redundant Spanish pronunciation/translation omitted.
  Local phonetics do not require an API key.
- **Immersive listening.** Choose the cover or classic layout, with a soft
  lyric sweep, cover-derived accents and an optional beat-reactive cover.
- **A library that stays yours.** Favorites, editable local playlists,
  persistent display order, shuffle, customizable covers and automatic cover
  mosaics. Import playlists from a connected YouTube Music account. The
  universal playlist selector lets you add or remove a track across multiple
  lists, including creating a list without leaving the current view.
- **Make it yours.** Light and dark presets, additional color themes, theme
  previews, cover-derived accent colors and adjustable window effects on
  supported platforms. Developer selection includes
  [ARTPOP](frontend/public/artpop), [Joanne](frontend/public/joanne) and
  [Paradise](frontend/public/paradise), with locally bundled typefaces.
- **Offline listening.** Download songs you can already play online as audio files for personal offline use, with progress, queue, retry, cancellation, storage management and offline artwork/lyrics where available. On desktop the folder is configurable; on Android downloads stay in the app's private storage. The app does not remove DRM, download video or redistribute content.
- **Audio controls.** Equalizer, spatial audio, volume normalization
  (attenuation only), mono, stereo balance, output selection where supported,
  a sound test and optional crossfade between consecutive local tracks.
- **Flexible services.** Configurable lyric sources and AI provider presets,
  including OpenAI-compatible endpoints. Translation and song context depend
  on the selected providers and the availability of source material.
- **Desktop convenience.** Keyboard navigation, background playback in the
  system tray and native Windows media controls. Searchable settings, portable
  preference export/import and an update notice with release notes.

## Screenshots

Captured from the current desktop interface (v1.0.72 source) using the project's
original demo songs and sample artwork in an isolated profile. Click a capture
to view it at full size.

<table>
  <tr>
    <td width="50%"><a href="docs/screenshots/home.png"><img src="docs/screenshots/home.png" alt="Home with now playing and synchronized lyrics"></a><br><strong>Home &amp; playback</strong></td>
    <td width="50%"><a href="docs/screenshots/library.png"><img src="docs/screenshots/library.png" alt="Library and saved cover artwork"></a><br><strong>Library</strong></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/playlist.png"><img src="docs/screenshots/playlist.png" alt="Playlist with automatic collage, shuffle and sorting"></a><br><strong>Playlists</strong></td>
    <td><a href="docs/screenshots/playlist-picker.png"><img src="docs/screenshots/playlist-picker.png" alt="Playlist selector showing memberships and a new list form"></a><br><strong>Universal playlist selector</strong></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/themes.png"><img src="docs/screenshots/themes.png" alt="Developer theme previews with Paradise selected"></a><br><strong>Theme previews &amp; Paradise</strong></td>
    <td><a href="docs/screenshots/audio.png"><img src="docs/screenshots/audio.png" alt="Audio settings and equalizer"></a><br><strong>Audio settings</strong></td>
  </tr>
</table>

More: [synchronized lyrics](docs/screenshots/lyrics.png) ·
[version and updates](docs/screenshots/about.png) ·
[capture notes](docs/screenshots/README.md).

## Install

Download your platform's artifact from the
[latest GitHub release](https://github.com/LuiisDev21/stefani/releases/latest).

| Platform | Asset |
| --- | --- |
| Windows (64-bit) | `stefani-windows-amd64.zip` — portable executable and NSIS installer |
| Windows (MSIX) | `STEFANI-*-amd64.msix` — separately downloadable package |
| Android (arm64) | `stefani-android-arm64.apk` — production-tag APK signed with the debug keystore until `ANDROID_KEYSTORE_*` secrets are configured |

The **Android** build is published from the same release version as Windows and
the MSIX package. It is still experimental, arm64-only and has no Play Store AAB
yet. Build and test instructions, current capabilities and limitations live in
[docs/ANDROID.md](docs/ANDROID.md).

The Windows installer bundles yt-dlp. In desktop builds, **Ajustes → Acerca de**
checks for new GitHub releases, displays the installed version and release
notes, and asks before starting the installer. MSIX availability on GitHub is
separate from Microsoft Store distribution; Store installations use the Store
update channel.

## Build from source

Requirements:

- Go 1.26 or newer (CI uses Go 1.27).
- Bun 1.5 or newer (package manager and frontend runtime).
- Wails CLI v3.1.0.
- Windows: WebView2 runtime.
- Linux: `libgtk-3-dev`, `libgtk-4-dev`, `libwebkit2gtk-4.1-dev` and `libwebkitgtk-6.0-dev`.
- macOS: Xcode Command Line Tools.

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0

cd frontend
bun install --frozen-lockfile
cd ..

# Regenerate bindings after changing the Go service API.
wails3 generate bindings -ts

# Development and production desktop build.
wails3 dev
wails3 build PACKAGE_MANAGER=bun
```

To produce the platform's installer, use the packaging tasks in
[Taskfile.yml](Taskfile.yml). See [the release workflow](.github/workflows/release.yml)
for the complete production build, signing and packaging steps.

### Frontend in a browser

The optional server build runs the real Go service and frontend over HTTP.
On Windows:

```powershell
.\scripts\serve-web.ps1 -Rebuild
```

It listens at <http://127.0.0.1:8080>. The `-Lan` option exposes it to the local
network without authentication. Use it only on a trusted network.

## How it works

| Layer | Role |
| --- | --- |
| Go + SQLite | Library, playlists, metadata, preferences, lyric pipeline and provider adapters |
| Wails 3 | Native desktop window, platform integration and typed Go/TypeScript bindings |
| React 19 + TypeScript + Vite | Playback interface, theme system and synchronized lyric rendering |
| Web Audio | Audio output, equalizer and effects; one player clock drives lyric timing |

The desktop app uses a local media server for playback and seeking. Online
stream resolution is handled separately from the UI. See
[Architecture](docs/ARCHITECTURE.md) and [Providers](docs/PROVIDERS.md) for details.

## Tests

```bash
go test ./internal/... -count=1
go vet ./...

cd frontend
bun run typecheck
bun run test
bun run e2e
```

Playwright exercises the UI against a real Go server with a temporary
`STEFANI_HOME`, rather than the user's library. See [Testing](docs/TESTING.md)
and the [CI workflow](.github/workflows/ci.yml).

## Data and privacy

- The local library database is SQLite at `data/stefani.db` in the operating
  system's per-user configuration directory (on Windows, `%APPDATA%\stefani`).
- Local audio files are referenced in place, not copied into the library.
- Offline downloads are stored as local audio files under `Music/STEFANI` by
  default on desktop (configurable) or inside the app's private storage on
  Android. Downloading is for personal offline use; the app does not remove
  DRM, download video or redistribute files.
- Configured AI keys are stored in the operating system credential store,
  and excluded from portable settings exports.
- YouTube Music playlist import uses the app's separate web sign-in session.
- Lyrics and translations can be cached locally. When online providers are
  used, the necessary song metadata or lyric text is sent to those services.
- No telemetry and no separate Stefani account.

## Limitations

- YouTube Music integration is unofficial. Availability, online playback,
  offline downloads and playlist sign-in can depend on the upstream service,
  region and package. The application does not replace a YouTube Music
  subscription.
- Offline downloads are limited to audio that the current device can resolve;
  DRM-protected content, video and unavailable tracks are not downloaded.
- Word-level highlighting requires word timings from the lyric source;
  line-timed or plain lyrics do not gain invented word timings.
- Output device selection, effects, seeking and native window integrations
  depend on the source, WebView and operating system.
- Windows releases can trigger SmartScreen for an untrusted publisher.
- The Android APK is arm64-only and is signed with the debug keystore until
  release signing secrets are configured.

## Release notes

Maintainers can pass a Markdown file of user-facing changes to the manual
release workflow:

```sh
gh workflow run release.yml --ref main -F notes=@release-notes.md
```

The workflow publishes release notes on GitHub and includes `NOTAS-DE-VERSION.md`
and `SHA256SUMS.txt` with the artifacts.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [UI polish](docs/UI_POLISH.md)
- [Universal playlist selector](docs/PLAYLIST_PICKER.md)
- [Providers](docs/PROVIDERS.md)
- [Testing](docs/TESTING.md)
- [Security](docs/SECURITY.md)
- [Licenses](docs/LICENSES.md)
- [Decisions](docs/DECISIONS.md)
- [Roadmap](docs/ROADMAP.md)
- [Spec Kit](docs/SPEC_KIT.md)
- [Brand guidelines](brand/final/GUIA.md)

The product identity is centralized in `internal/brand/brand.go`,
`build/config.yml` and [brand/final](brand/final). Created by
[@LuiisDev21](https://github.com/LuiisDev21).
