// Package app is the Wails service: the single surface the React app talks to.
// It orchestrates the services, applies user-facing rules and converts domain
// types into the DTOs the UI understands.
package app

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LuiisDev21/stefani/internal/about"
	"github.com/LuiisDev21/stefani/internal/ai"
	"github.com/LuiisDev21/stefani/internal/brand"
	"github.com/LuiisDev21/stefani/internal/catalog"
	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/downloads"
	"github.com/LuiisDev21/stefani/internal/lyrics"
	"github.com/LuiisDev21/stefani/internal/media"
	"github.com/LuiisDev21/stefani/internal/music"
	"github.com/LuiisDev21/stefani/internal/phonetics"
	"github.com/LuiisDev21/stefani/internal/secret"
	"github.com/LuiisDev21/stefani/internal/storage"
	"github.com/LuiisDev21/stefani/internal/translator"
	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

// Emitter publishes events to the frontend.
type Emitter interface {
	Emit(name string, data ...any) bool
}

// Catalog reads public artists, albums, playlists and mixes without cookies.
type Catalog interface {
	FindArtist(ctx context.Context, name string) (string, error)
	Collection(ctx context.Context, id string) (catalog.Collection, error)
	Home(ctx context.Context) ([]catalog.Shelf, error)
}

// FilePicker opens native dialogs. It is an interface so the app layer can be
// tested without a window.
type FilePicker interface {
	PickAudioFiles() ([]string, error)
	PickLyricsFile() (string, error)
}

// Opener opens links in the system browser.
type Opener interface {
	OpenURL(url string) error
}

// Deps are the collaborators the service needs. Everything is injected so the
// service stays testable.
type Deps struct {
	DB           *storage.DB
	Configs      *config.Store
	Config       config.Config
	Secrets      secret.Store
	Music        *music.Service
	Lyrics       *lyrics.Service
	Phonetics    *phonetics.Service
	About        *about.Service
	Translations *translator.Client
	AI           *ai.Client
	Streamer     *music.YtDlp
	LocalPhon    *phonetics.LocalEngine
	Log          *slog.Logger
	Picker       FilePicker
	Emitter      Emitter
	Opener       Opener
	Account      *ytaccount.Client
	// Catalog reads public artists, albums, playlists and mixes without a
	// YouTube account. Nil keeps the authenticated account fallback.
	Catalog Catalog
	// NativeAccountLogin means the Android frontend opens its own login WebView;
	// ConnectAccount/SignOutAccount do not launch the desktop helper process.
	NativeAccountLogin bool
	// OpenAccountLogin starts the login helper process that shows the WebView
	// sign-in window. The helper owns its own profile; the main process reads
	// the session only after the helper exits and releases the cookie store.
	OpenAccountLogin func(url string) error
	// LoginOpen reports whether the login helper is on screen. The account is
	// reported as locked while it is, so the settings screen keeps saying so
	// instead of offering the button again.
	LoginOpen func() bool
	// OnConfigChange runs after settings are saved, so services holding their
	// own snapshot can refresh.
	OnConfigChange func(config.Config)
	// MediaURL builds the playable URL for a track. Nil keeps the relative
	// /media/<id> route used by the desktop asset server; Android passes the
	// loopback HTTP server URL so Range requests stay streaming.
	MediaURL func(trackID string) string
	// MediaProbeURL is the loopback /health URL used by the Android WebView to
	// decide whether audio processing is available.
	MediaProbeURL string
	// DefaultDownloadsRoot is the platform default download folder. Empty
	// disables the download manager in tests that do not need it.
	DefaultDownloadsRoot string
	// PickDownloadFolder opens the native folder picker on desktop.
	PickDownloadFolder func() (string, error)
}

// App is the bound service.
type App struct {
	db                 *storage.DB
	configs            *config.Store
	secrets            secret.Store
	music              *music.Service
	lyrics             *lyrics.Service
	phon               *phonetics.Service
	about              *about.Service
	translations       *translator.Client
	ai                 *ai.Client
	streamer           *music.YtDlp
	localPhon          *phonetics.LocalEngine
	log                *slog.Logger
	picker             FilePicker
	emitter            Emitter
	opener             Opener
	account            *ytaccount.Client
	nativeAccountLogin bool
	catalog            Catalog
	// collectionLoader, when set, replaces the account client for collection reads.
	collectionLoader func(context.Context, string) (ytaccount.Collection, error)
	health           healthState
	openLogin        func(url string) error
	loginOpen        func() bool

	recordingProbe func(context.Context, string) error
	recordings     recordingCache // track ID -> *playbackRecording, bounded for the session

	accountMu  sync.Mutex
	connecting bool
	loginIssue string

	onConfigChange func(config.Config)
	mediaURL       func(trackID string) string
	mediaProbeURL  string

	downloads           *downloads.Manager
	defaultDownloadsDir string
	pickDownloadFolder  func() (string, error)

	mu  sync.RWMutex
	cfg config.Config
}

// New builds the service.
func New(d Deps) *App {
	log := d.Log
	if log == nil {
		log = slog.Default()
	}
	svc := &App{
		db:                  d.DB,
		configs:             d.Configs,
		secrets:             d.Secrets,
		music:               d.Music,
		lyrics:              d.Lyrics,
		phon:                d.Phonetics,
		about:               d.About,
		translations:        d.Translations,
		ai:                  d.AI,
		streamer:            d.Streamer,
		recordingProbe:      media.ProbeAudio,
		localPhon:           d.LocalPhon,
		log:                 log,
		picker:              d.Picker,
		emitter:             d.Emitter,
		opener:              d.Opener,
		account:             d.Account,
		nativeAccountLogin:  d.NativeAccountLogin,
		catalog:             d.Catalog,
		openLogin:           d.OpenAccountLogin,
		loginOpen:           d.LoginOpen,
		cfg:                 d.Config,
		onConfigChange:      d.OnConfigChange,
		mediaURL:            d.MediaURL,
		mediaProbeURL:       d.MediaProbeURL,
		defaultDownloadsDir: strings.TrimSpace(d.DefaultDownloadsRoot),
		pickDownloadFolder:  d.PickDownloadFolder,
	}
	if d.DB != nil && svc.defaultDownloadsDir != "" {
		svc.downloads = downloads.New(downloads.Deps{
			DB:       d.DB,
			Resolver: &appDownloadResolver{app: svc},
			Root:     svc.downloadRoot,
			Log:      log,
			Notify: func(event downloads.Event) {
				svc.notifyDownloadEvent(event)
			},
			PrefetchLyrics: func(ctx context.Context, trackID string) error {
				_, err := svc.Lyrics(trackID, false)
				return err
			},
		})
		svc.downloads.Start(context.Background())
	}
	return svc
}

func (a *App) downloadRoot() string {
	cfg := a.currentConfig()
	if folder := strings.TrimSpace(cfg.Downloads.Folder); folder != "" {
		return folder
	}
	return a.defaultDownloadsDir
}

// validateDownloadFolder checks that a desktop folder is absolute, writable
// and a directory. The probe file is removed immediately.
func validateDownloadFolder(folder string) (string, error) {
	folder = strings.TrimSpace(folder)
	if folder == "" {
		return "", errors.New("la carpeta de descargas no puede estar vacía")
	}
	if !filepath.IsAbs(folder) {
		return "", errors.New("la carpeta de descargas debe ser una ruta absoluta")
	}
	folder = filepath.Clean(folder)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return "", fmt.Errorf("no se puede crear la carpeta de descargas: %w", err)
	}
	info, err := os.Stat(folder)
	if err != nil || !info.IsDir() {
		return "", errors.New("la carpeta de descargas no es un directorio válido")
	}
	probe, err := os.CreateTemp(folder, ".stefani-write-*")
	if err != nil {
		return "", errors.New("No se puede escribir en la carpeta de descargas.")
	}
	name := probe.Name()
	_ = probe.Close()
	_ = os.Remove(name)
	return folder, nil
}

func (a *App) opCtx() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), 45*time.Second)
}

func (a *App) currentConfig() config.Config {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return a.cfg
}

func (a *App) emit(name string, data ...any) {
	if a.emitter != nil {
		a.emitter.Emit(name, data...)
	}
}

// Info returns application metadata for the About panel.
func (a *App) Info() InfoDTO {
	ctx, cancel := a.opCtx()
	defer cancel()
	schema, _ := a.db.SchemaVersion(ctx)
	return InfoDTO{
		Name:       brand.Name,
		Tagline:    brand.Tagline,
		Version:    brand.Version,
		Identifier: brand.Identifier,
		DBPath:     a.db.Path(),
		Schema:     schema,
		Platform:   runtime.GOOS,
		Desktop:    shellDesktop(),
		Online: OnlineDTO{
			Enabled:   a.currentConfig().Features.YouTubeMusic,
			Available: a.streamer.Available(),
			Playable:  a.streamer.Playable(),
			Version:   a.streamer.Version(),
			Detail:    a.streamer.Detail(),
		},
	}
}

// Bootstrap loads everything the shell needs on start.
func (a *App) Bootstrap() (BootstrapDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()

	library, err := a.library(ctx)
	if err != nil {
		return BootstrapDTO{}, err
	}
	favorites, err := a.favorites(ctx)
	if err != nil {
		return BootstrapDTO{}, err
	}
	recentIDs, err := a.db.RecentlyPlayed(ctx, 8)
	if err != nil {
		return BootstrapDTO{}, err
	}
	recent, err := a.tracksByIDs(ctx, recentIDs)
	if err != nil {
		return BootstrapDTO{}, err
	}
	playlists, err := a.playlists(ctx)
	if err != nil {
		return BootstrapDTO{}, err
	}
	settings, err := a.Settings()
	if err != nil {
		return BootstrapDTO{}, err
	}
	counts, err := a.counts(ctx)
	if err != nil {
		return BootstrapDTO{}, err
	}

	return BootstrapDTO{
		App:            a.Info(),
		RecentlyPlayed: recent,
		Library:        library,
		Favorites:      favorites,
		Playlists:      playlists,
		Settings:       settings,
		Providers:      a.providerStates(ctx),
		Counts:         counts,
	}, nil
}

func (a *App) counts(ctx context.Context) (StoredCountsDTO, error) {
	lib, err := a.db.CountLibrary(ctx)
	if err != nil {
		return StoredCountsDTO{}, err
	}
	fav, err := a.db.CountFavorites(ctx)
	if err != nil {
		return StoredCountsDTO{}, err
	}
	all, err := a.db.AllTracks(ctx)
	if err != nil {
		return StoredCountsDTO{}, err
	}
	playlists, err := a.db.Playlists(ctx)
	if err != nil {
		return StoredCountsDTO{}, err
	}
	return StoredCountsDTO{
		Tracks:        len(all),
		LibraryTracks: lib,
		Favorites:     fav,
		Playlists:     len(playlists),
	}, nil
}

func (a *App) providerStates(ctx context.Context) []ProviderStateDTO {
	cfg := a.currentConfig()
	ytState := "disabled"
	ytDetail := "Activa el catalogo experimental en Ajustes"
	if cfg.Features.YouTubeMusic {
		ytState = "enabled"
		if a.onlinePlaybackAvailable() {
			ytDetail = "Busqueda y reproduccion en linea disponibles en la app."
		} else {
			ytDetail = "Busqueda de catalogo activa. La reproduccion en linea no esta disponible en este momento."
		}
	}
	return []ProviderStateDTO{
		{Name: "Biblioteca local", State: "ready", Detail: "Archivos de audio importados por ti"},
		{Name: "Demo", State: "ready", Detail: "Canciones originales sintetizadas con tiempos por palabra"},
		{Name: "LRCLIB", State: "ready", Detail: "Letras sincronizadas de la base comunitaria"},
		{Name: "YouTube Music", State: ytState, Detail: ytDetail},
	}
}

// ---- tracks ----

func (a *App) tracksOfProvider(ctx context.Context, provider domain.Provider) ([]TrackDTO, error) {
	tracks, err := a.db.TracksByProvider(ctx, provider)
	if err != nil {
		return nil, err
	}
	return a.toTrackList(ctx, tracks), nil
}

func (a *App) tracksByIDs(ctx context.Context, ids []string) ([]TrackDTO, error) {
	tracks, err := a.db.TracksByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	return a.toTrackList(ctx, tracks), nil
}

func (a *App) toTrackList(ctx context.Context, tracks []domain.Track) []TrackDTO {
	out := make([]TrackDTO, 0, len(tracks))
	for _, t := range tracks {
		fav, inLibrary := a.db.IsFavorite(ctx, t.ID)
		out = append(out, a.trackDTO(t, inLibrary, fav))
	}
	return out
}

// trackDTO is the only converter the service uses: it knows whether the track
// can actually stream on this machine (local file, or online with yt-dlp).
func (a *App) trackDTO(t domain.Track, inLibrary, favorite bool) TrackDTO {
	dto := a.withAudioURL(toTrackDTO(t, inLibrary, favorite, a.streamable(t)))
	dto.Downloaded, dto.DownloadStatus = a.downloadState(t.ID)
	if dto.Downloaded {
		if rec, err := a.db.Download(context.Background(), t.ID); err == nil && rec.ArtworkPath != "" {
			if _, statErr := os.Stat(rec.ArtworkPath); statErr == nil {
				dto.ArtworkURL = "/artwork/" + url.PathEscape(t.ID)
			}
		}
	}
	return dto
}

// withAudioURL keeps local/descargado URLs relative so the Android fallback
// can use the asset bridge; Android chooses the loopback URL through
// ResolvePlaybackURL when audio processing is available.
func (a *App) withAudioURL(dto TrackDTO) TrackDTO {
	return dto
}

// onlinePlaybackAvailable reports whether YouTube Music can stream in-app.
func (a *App) onlinePlaybackAvailable() bool {
	return a.currentConfig().Features.YouTubeMusic && a.streamer != nil && a.streamer.Playable()
}

// streamable answers "can this track play right now?". Online tracks need the
// feature enabled and a working yt-dlp; there is no optimistic true.
func (a *App) streamable(t domain.Track) bool {
	if t.Playable() {
		return true
	}
	if t.Provider != domain.ProviderYTMusic {
		return false
	}
	return a.onlinePlaybackAvailable()
}

func (a *App) onlinePlaybackStatusText() string {
	if a.onlinePlaybackAvailable() {
		return "La reproduccion en linea esta disponible en la app."
	}
	return "La reproduccion en linea no esta disponible en este momento."
}

// Track returns one track by id.
func (a *App) Track(id string) (TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, id)
	if err != nil {
		return TrackDTO{}, fmt.Errorf("no encontré esa canción")
	}
	fav, inLibrary := a.db.IsFavorite(ctx, id)
	return a.trackDTO(track, inLibrary, fav), nil
}

// Search queries the configured providers.
func (a *App) Search(query string, limit int) (SearchDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	query = strings.TrimSpace(query)
	if query == "" {
		return SearchDTO{Query: query, Providers: a.providerStates(ctx)}, nil
	}
	results, err := a.music.Search(ctx, query, limit)
	if err != nil {
		return SearchDTO{}, err
	}
	items := make([]TrackDTO, 0, len(results))
	for _, r := range results {
		fav, inLibrary := false, false
		if existing, err := a.db.TrackByProviderID(ctx, r.Track.Provider, r.Track.ProviderID); err == nil {
			fav, inLibrary = a.db.IsFavorite(ctx, existing.ID)
			// The catalog just told us the artist and duration. Rows written by
			// an older build can be empty, so metadata is taken from the fresh
			// result and only the local identity is kept.
			fresh := r.Track
			fresh.ID = existing.ID
			fresh.AudioPath = existing.AudioPath
			if fresh.Artist == "" {
				fresh.Artist = existing.Artist
			}
			if fresh.Album == "" {
				fresh.Album = existing.Album
			}
			if fresh.DurationMs == 0 {
				fresh.DurationMs = existing.DurationMs
			}
			if fresh.ArtworkURL == "" {
				fresh.ArtworkURL = existing.ArtworkURL
			}
			if fresh.ExternalURL == "" {
				fresh.ExternalURL = existing.ExternalURL
			}
			r.Track = fresh
			// Refresh the stored row so the next search starts from good data.
			if _, err := a.db.SaveTrack(ctx, fresh); err != nil {
				a.log.Warn("refresh cached track failed", "track", fresh.ProviderID, "error", err)
			}
		} else {
			// Remote results need a local row: that is what gives the player a
			// stable id, the library state and a media URL.
			id, err := a.db.SaveTrack(ctx, r.Track)
			if err != nil {
				a.log.Warn("could not persist catalogue track", "provider", r.Track.Provider, "error", err)
			} else {
				r.Track.ID = id
			}
		}
		dto := a.trackDTO(r.Track, inLibrary, fav)
		dto.Playable = r.Playable || dto.Playable
		if dto.Playable {
			dto.Note = ""
		} else {
			dto.Note = r.Note
		}
		items = append(items, dto)
	}
	cfg := a.currentConfig()
	notice := ""
	if !cfg.Features.YouTubeMusic {
		notice = "Buscando solo en tu biblioteca. Activa YouTube Music en Ajustes para buscar en el catalogo."
	}
	return SearchDTO{Query: query, Items: items, Providers: a.providerStates(ctx), Notice: notice}, nil
}

// ImportLocalTracks opens a native picker and imports the chosen files.
func (a *App) ImportLocalTracks() (ImportDTO, error) {
	if a.picker == nil {
		return ImportDTO{}, fmt.Errorf("el selector de archivos no esta disponible en este entorno")
	}
	paths, err := a.picker.PickAudioFiles()
	if err != nil {
		return ImportDTO{}, fmt.Errorf("no pude abrir el selector de archivos: %w", err)
	}
	return a.importPaths(paths)
}

// ImportDroppedFiles imports files dropped onto the window.
func (a *App) ImportDroppedFiles(paths []string) (ImportDTO, error) {
	return a.importPaths(paths)
}

func (a *App) importPaths(paths []string) (ImportDTO, error) {
	if len(paths) == 0 {
		return ImportDTO{Notice: "No seleccionaste archivos"}, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	tracks, skipped, err := a.music.ImportFiles(ctx, paths)
	if err != nil {
		return ImportDTO{}, err
	}
	// Local files the listener picked belong in the library, not only in the
	// tracks table: importing on Android follows the same rule as desktop.
	for _, track := range tracks {
		if err := a.db.SaveToLibrary(ctx, track.ID); err != nil {
			return ImportDTO{}, err
		}
	}
	out := ImportDTO{
		Imported: a.toTrackList(ctx, tracks),
		Skipped:  skipped,
	}
	if len(tracks) > 0 {
		out.Notice = fmt.Sprintf("%d archivo(s) importados", len(tracks))
	}
	if len(skipped) > 0 {
		out.Notice += fmt.Sprintf(", %d omitidos (formato no soportado o ilegible)", len(skipped))
	}
	return out, nil
}

// SetTrackDuration stores the duration reported by the audio element.
func (a *App) SetTrackDuration(trackID string, durationMs int64) error {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.music.UpdateDuration(ctx, trackID, durationMs)
}

// ---- library ----

func (a *App) library(ctx context.Context) ([]TrackDTO, error) {
	ids, err := a.db.LibraryTrackIDs(ctx)
	if err != nil {
		return nil, err
	}
	return a.tracksByIDs(ctx, ids)
}

func (a *App) favorites(ctx context.Context) ([]TrackDTO, error) {
	ids, err := a.db.Favorites(ctx)
	if err != nil {
		return nil, err
	}
	return a.tracksByIDs(ctx, ids)
}

// Library lists saved tracks.
func (a *App) Library() ([]TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.library(ctx)
}

// Favorites lists favourite tracks.
func (a *App) Favorites() ([]TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.favorites(ctx)
}

// SetInLibrary saves or removes a track from the library.
func (a *App) SetInLibrary(trackID string, save bool) (TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	if save {
		if err := a.db.SaveToLibrary(ctx, trackID); err != nil {
			return TrackDTO{}, err
		}
	} else {
		if err := a.db.RemoveFromLibrary(ctx, trackID); err != nil {
			return TrackDTO{}, err
		}
	}
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return TrackDTO{}, fmt.Errorf("no encontré esa canción")
	}
	fav, inLibrary := a.db.IsFavorite(ctx, trackID)
	return a.trackDTO(track, inLibrary, fav), nil
}

// SetFavorite flags or unflags a track.
func (a *App) SetFavorite(trackID string, favorite bool) (TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	if err := a.db.SetFavorite(ctx, trackID, favorite); err != nil {
		return TrackDTO{}, err
	}
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return TrackDTO{}, fmt.Errorf("no encontré esa canción")
	}
	fav, inLibrary := a.db.IsFavorite(ctx, trackID)
	return a.trackDTO(track, inLibrary, fav), nil
}

// ---- playlists ----

func (a *App) playlists(ctx context.Context) ([]PlaylistDTO, error) {
	list, err := a.db.Playlists(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]PlaylistDTO, 0, len(list))
	for _, p := range list {
		out = append(out, toPlaylistDTO(p))
	}
	return out, nil
}

// Playlists lists every playlist.
func (a *App) Playlists() ([]PlaylistDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.playlists(ctx)
}

// Playlist returns one playlist.
func (a *App) Playlist(id string) (PlaylistDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	p, err := a.db.Playlist(ctx, id)
	if err != nil {
		return PlaylistDTO{}, fmt.Errorf("no encontre esa lista")
	}
	return toPlaylistDTO(p), nil
}

// PlaylistTracks lists a playlist's tracks in order.
func (a *App) PlaylistTracks(id string) ([]TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	items, err := a.db.PlaylistItems(ctx, id)
	if err != nil {
		return nil, err
	}
	tracks := make([]domain.Track, 0, len(items))
	for _, item := range items {
		tracks = append(tracks, item.Track)
	}
	out := a.toTrackList(ctx, tracks)
	for i, item := range items {
		out[i].PlaylistAddedAt = item.AddedAt.UnixMilli()
	}
	return out, nil
}

// CreatePlaylist creates an empty playlist.
func (a *App) CreatePlaylist(name string) (PlaylistDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	name = strings.TrimSpace(name)
	if name == "" {
		return PlaylistDTO{}, fmt.Errorf("la lista necesita un nombre")
	}
	p, err := a.db.CreatePlaylist(ctx, domain.Playlist{Name: name, Origin: "local"})
	if err != nil {
		return PlaylistDTO{}, err
	}
	return toPlaylistDTO(p), nil
}

// UpdatePlaylist saves details and optionally replaces or clears the cover.
func (a *App) UpdatePlaylist(id, name, description, artwork string, replaceArtwork bool) (PlaylistDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	if strings.TrimSpace(name) == "" {
		return PlaylistDTO{}, fmt.Errorf("la lista necesita un nombre")
	}
	if replaceArtwork {
		if err := validatePlaylistArtwork(artwork); err != nil {
			return PlaylistDTO{}, err
		}
	}
	if err := a.db.UpdatePlaylist(ctx, id, strings.TrimSpace(name), strings.TrimSpace(description), artwork, replaceArtwork); err != nil {
		return PlaylistDTO{}, err
	}
	p, err := a.db.Playlist(ctx, id)
	if err != nil {
		return PlaylistDTO{}, err
	}
	return toPlaylistDTO(p), nil
}

// DeletePlaylist removes a playlist.
func (a *App) DeletePlaylist(id string) error {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.db.DeletePlaylist(ctx, id)
}

// AddToPlaylist appends a track to a playlist.
func (a *App) AddToPlaylist(playlistID, trackID string) error {
	ctx, cancel := a.opCtx()
	defer cancel()
	if err := a.db.AddToPlaylistUnique(ctx, playlistID, trackID); err != nil {
		return err
	}
	a.emit("playlist:changed", playlistID)
	return nil
}

// RemoveFromPlaylist removes the item at a position.
func (a *App) RemoveFromPlaylist(playlistID string, position int) error {
	ctx, cancel := a.opCtx()
	defer cancel()
	if err := a.db.RemovePlaylistItem(ctx, playlistID, position); err != nil {
		return err
	}
	a.emit("playlist:changed", playlistID)
	return nil
}

// MovePlaylistItem reorders a playlist.
func (a *App) MovePlaylistItem(playlistID string, from, to int) error {
	ctx, cancel := a.opCtx()
	defer cancel()
	if err := a.db.MovePlaylistItem(ctx, playlistID, from, to); err != nil {
		return err
	}
	a.emit("playlist:changed", playlistID)
	return nil
}

var playlistIDRe = regexp.MustCompile(`^[A-Za-z0-9_-]{10,}$`)

// ImportPlaylist imports the metadata of a public YouTube Music playlist.
func (a *App) ImportPlaylist(rawURL string) (ImportDTO, error) {
	cfg := a.currentConfig()
	if !cfg.Features.YouTubeMusic {
		return ImportDTO{Notice: "El catalogo de YouTube Music esta desactivado en Ajustes"}, nil
	}
	playlistID, err := parsePlaylistURL(rawURL)
	if err != nil {
		return ImportDTO{}, err
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.importPlaylist(ctx, playlistID, "")
}

// importPlaylist stores the metadata of one playlist and its tracks.
func (a *App) importPlaylist(ctx context.Context, playlistID, name string) (ImportDTO, error) {
	// The signed-in client sees the private lists of the library; the anonymous
	// catalog is the fallback for public links and for users without a session.
	var tracks []domain.Track
	if a.account != nil && a.account.Available() {
		if signed, err := a.account.PlaylistTracks(ctx, playlistID); err == nil {
			tracks = signed
		}
	}
	if len(tracks) == 0 {
		anonymous, err := a.music.ImportPlaylist(ctx, playlistID)
		if err != nil {
			return ImportDTO{}, err
		}
		tracks = anonymous
	}
	if len(tracks) == 0 {
		return ImportDTO{Notice: "La lista no devolvio canciones (puede ser privada o regional)"}, nil
	}

	unavailable := 0
	saved := make([]domain.Track, 0, len(tracks))
	for _, track := range tracks {
		if track.ProviderID == "" {
			// No video id: YouTube will not serve it. The synthetic id keeps it
			// in the list, where the UI renders the row greyed out.
			sum := sha1.Sum([]byte(track.Title + "|" + track.Artist))
			track.ProviderID = "na:" + hex.EncodeToString(sum[:8])
			track.ExternalURL = ""
			unavailable++
		}
		id, err := a.db.SaveTrack(ctx, track)
		if err != nil {
			return ImportDTO{}, err
		}
		track.ID = id
		saved = append(saved, track)
	}
	if name == "" {
		name = "Importada de YouTube Music"
	}
	playlist, err := a.db.CreatePlaylist(ctx, domain.Playlist{
		Name:       name,
		Origin:     "ytmusic",
		ExternalID: playlistID,
	})
	if err != nil {
		return ImportDTO{}, err
	}
	for _, track := range saved {
		if err := a.db.AddToPlaylist(ctx, playlist.ID, track.ID); err != nil {
			return ImportDTO{}, err
		}
	}
	updated, err := a.db.Playlist(ctx, playlist.ID)
	if err != nil {
		return ImportDTO{}, err
	}
	dto := toPlaylistDTO(updated)
	notice := fmt.Sprintf("Importadas %d pistas como metadatos. %s", len(saved), a.onlinePlaybackStatusText())
	if unavailable > 0 {
		notice = fmt.Sprintf("Importadas %d pistas. %d no estan disponibles en YouTube Music y quedaron en gris.",
			len(saved), unavailable)
	}
	return ImportDTO{
		Imported: a.toTrackList(ctx, saved),
		Notice:   notice,
		Playlist: &dto,
	}, nil
}

func parsePlaylistURL(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if playlistIDRe.MatchString(raw) {
		return raw, nil
	}
	parsed, err := url.Parse(raw)
	if err != nil {
		return "", fmt.Errorf("esa URL no es valida")
	}
	scheme := strings.ToLower(parsed.Scheme)
	if scheme != "http" && scheme != "https" {
		return "", fmt.Errorf("pega una URL de YouTube Music")
	}
	host := strings.ToLower(strings.TrimSuffix(parsed.Hostname(), "."))
	if !isYouTubeHost(host) {
		return "", fmt.Errorf("pega una URL de YouTube Music")
	}
	id := parsed.Query().Get("list")
	if id == "" {
		return "", fmt.Errorf("la URL no contiene el identificador de una lista (parametro list)")
	}
	return id, nil
}

func isYouTubeHost(host string) bool {
	return host == "youtube.com" || host == "youtu.be" || strings.HasSuffix(host, ".youtube.com")
}

// OpenExternal opens a link in the system browser after validating the scheme.
func (a *App) OpenExternal(rawURL string) error {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return fmt.Errorf("esa URL no es valida")
	}
	switch strings.ToLower(parsed.Scheme) {
	case "http", "https", "mailto":
	default:
		return fmt.Errorf("solo abro enlaces http, https o mailto")
	}
	if a.opener == nil {
		return fmt.Errorf("no puedo abrir enlaces en este entorno")
	}
	return a.opener.OpenURL(parsed.String())
}

// ResolveAudioSource maps a media URL id to bytes: a local file for demo and
// local tracks, or a proxied online stream when the feature is enabled.
func (a *App) ResolveAudioSource(trackID string) (media.Source, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return media.Source{}, media.ErrNoAudio
	}
	if track.AudioPath != "" {
		return media.Source{Path: track.AudioPath}, nil
	}
	if !a.streamable(track) {
		return media.Source{}, media.ErrNoAudio
	}
	track, stream, err := a.resolvePlaybackStream(ctx, track)
	if err != nil {
		a.log.Warn("online stream could not be resolved", "track", track.ID, "error", err)
		return media.Source{}, media.ErrNoAudio
	}
	src := media.Source{URL: stream.URL}
	// Some googlevideo URLs answer 403 even before their expiry. Let the relay
	// resolve a fresh URL (yt-dlp first) and retry the range request instead of
	// turning a bad cached URL into a playback error in the webview.
	src.Refresh = func(ctx context.Context) (media.Source, error) {
		fresh, err := a.streamer.Recover(ctx, track.ProviderID)
		if err != nil {
			return media.Source{}, err
		}
		return media.Source{URL: fresh.URL}, nil
	}
	return src, nil
}

// ResolveAudioSourceFresh bypasses the cached stream and asks the resolver for
// a fresh URL. It is used by the loopback /media retry query.
func (a *App) ResolveAudioSourceFresh(trackID string) (media.Source, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return media.Source{}, media.ErrNoAudio
	}
	if track.AudioPath != "" {
		return media.Source{Path: track.AudioPath}, nil
	}
	if !a.streamable(track) || a.streamer == nil {
		return media.Source{}, media.ErrNoAudio
	}
	fresh, err := a.streamer.Recover(ctx, track.ProviderID)
	if err != nil {
		return a.ResolveAudioSource(trackID)
	}
	src := media.Source{URL: fresh.URL}
	src.Refresh = func(ctx context.Context) (media.Source, error) {
		next, err := a.streamer.Recover(ctx, track.ProviderID)
		if err != nil {
			return media.Source{}, err
		}
		return media.Source{URL: next.URL}, nil
	}
	return src, nil
}

// ResolvePlaybackURL returns a URL the WebView can load directly.
//
// processed=true with a loopback server available returns the loopback URL for
// local and online tracks so the Web Audio graph can process them with CORS.
// processed=false keeps the fallback: /media/<id> for local/downloaded tracks
// and a fresh direct googlevideo URL for online tracks. refresh=true forces a
// new resolution/retry.
func (a *App) ResolvePlaybackURL(trackID string, refresh bool, processed bool) (string, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return "", errors.New("no encontré esa canción")
	}
	if track.AudioPath != "" {
		if processed && a.mediaURL != nil {
			return withMediaRetry(a.mediaURL(trackID), refresh), nil
		}
		return "/media/" + url.PathEscape(trackID), nil
	}
	if !a.streamable(track) || a.streamer == nil {
		return "", errors.New("esta canción no se puede reproducir")
	}
	if processed && a.mediaURL != nil {
		return withMediaRetry(a.mediaURL(trackID), refresh), nil
	}
	if refresh {
		fresh, err := a.streamer.Recover(ctx, track.ProviderID)
		if err != nil {
			a.log.Warn("online stream recovery failed", "track", track.ID, "error", err)
			return "", errors.New("No se pudo recuperar el audio de esta canción.")
		}
		return fresh.URL, nil
	}
	_, stream, err := a.resolvePlaybackStream(ctx, track)
	if err != nil {
		a.log.Warn("online stream could not be resolved", "track", track.ID, "error", err)
		return "", errors.New("No se pudo cargar el audio de esta canción.")
	}
	return stream.URL, nil
}

func withMediaRetry(raw string, retry bool) string {
	if !retry {
		return raw
	}
	separator := "?"
	if strings.Contains(raw, "?") {
		separator = "&"
	}
	return raw + separator + "retry=" + strconv.FormatInt(time.Now().UnixNano(), 10)
}

// RecoverTrackStream resolves a fresh URL after the audio element rejected the
// previous one, bypassing a stale cached InnerTube URL and preferring yt-dlp.
// It is deliberately called once per failed load by the player.
func (a *App) RecoverTrackStream(trackID string) (TrackDTO, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	track, err := a.db.Track(ctx, trackID)
	if err != nil {
		return TrackDTO{}, errors.New("no encontré esa canción")
	}
	if a.streamer == nil {
		return TrackDTO{}, errors.New("no se pudo recuperar el audio en este entorno")
	}
	if track.AudioPath == "" {
		if !a.streamable(track) {
			return TrackDTO{}, errors.New("esta canción no se puede reproducir")
		}
		recording, _ := a.playbackRecording(ctx, track)
		if _, err := a.streamer.Recover(ctx, recording.ProviderID); err != nil {
			a.log.Warn("online stream recovery failed", "track", track.ID, "error", err)
			return TrackDTO{}, errors.New("No se pudo recuperar el audio de esta canción.")
		}
	}
	fav, inLibrary := a.db.IsFavorite(ctx, trackID)
	return a.trackDTO(track, inLibrary, fav), nil
}
