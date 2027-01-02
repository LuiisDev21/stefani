package main

import (
	"context"
	"embed"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/LuiisDev21/stefani/internal/about"
	"github.com/LuiisDev21/stefani/internal/ai"
	"github.com/LuiisDev21/stefani/internal/app"
	"github.com/LuiisDev21/stefani/internal/brand"
	"github.com/LuiisDev21/stefani/internal/catalog"
	"github.com/LuiisDev21/stefani/internal/config"
	"github.com/LuiisDev21/stefani/internal/demo"
	"github.com/LuiisDev21/stefani/internal/lyrics"
	"github.com/LuiisDev21/stefani/internal/media"
	"github.com/LuiisDev21/stefani/internal/music"
	"github.com/LuiisDev21/stefani/internal/phonetics"
	"github.com/LuiisDev21/stefani/internal/secret"
	"github.com/LuiisDev21/stefani/internal/storage"
	"github.com/LuiisDev21/stefani/internal/translator"
	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

//go:embed all:frontend/dist
var assets embed.FS

// assetFS lets the web build serve the frontend from disk instead of the copy
// embedded at compile time: `bun run build` then shows up on reload, which is what
// makes a visual review loop fast. Only STEFANI_WEB_DIST turns it on.
func assetFS(embedded embed.FS) fs.FS {
	if dir := os.Getenv("STEFANI_WEB_DIST"); dir != "" {
		return os.DirFS(dir)
	}
	return embedded
}

// webHost is loopback unless the operator asks for another interface. Opening
// the app to the LAN has no authentication, so it must be explicit.
func webHost() string {
	if host := os.Getenv("STEFANI_WEB_HOST"); host != "" {
		return host
	}
	return "127.0.0.1"
}

// settingsState is the shared settings snapshot for services that need the live
// configuration outside the app service (the phonetics engine reads the model
// and key on every call).
type settingsState struct {
	mu      sync.RWMutex
	cfg     config.Config
	secrets secret.Store
}

func (s *settingsState) set(cfg config.Config) {
	s.mu.Lock()
	s.cfg = cfg
	s.mu.Unlock()
}

// llm implements phonetics.ConfigFunc.
func (s *settingsState) llm() (config.LLM, string, error) {
	s.mu.RLock()
	cfg := s.cfg
	s.mu.RUnlock()
	key, err := s.secrets.Get(secret.KeyLLMAPIKey)
	if err != nil {
		return cfg.LLM, "", err
	}
	return cfg.LLM, key, nil
}

func (s *settingsState) youtubeMusic() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cfg.Features.YouTubeMusic
}

// wailsPicker opens native file dialogs for the app service.
type wailsPicker struct {
	audioDir string
}

// PickDownloadFolder opens the native directory picker for downloads.
func (p wailsPicker) PickDownloadFolder() (string, error) {
	d := p.attach(application.Get().Dialog.OpenFile().
		CanChooseFiles(false).
		CanChooseDirectories(true).
		CanCreateDirectories(true).
		SetTitle("Elige carpeta de descargas"))
	return d.PromptForSingleSelection()
}

func (p wailsPicker) attach(d *application.OpenFileDialogStruct) *application.OpenFileDialogStruct {
	if window := application.Get().Window.Current(); window != nil {
		d.AttachToWindow(window)
	}
	return d
}

func (p wailsPicker) PickAudioFiles() ([]string, error) {
	d := p.attach(application.Get().Dialog.OpenFile().
		SetTitle("Elige archivos de audio").
		SetMessage("Se agregan como referencia local; los archivos no se copian.").
		AddFilter("Audio", "*.mp3;*.m4a;*.aac;*.wav;*.flac;*.ogg;*.opus"))
	files, err := d.PromptForMultipleSelection()
	if err != nil {
		return nil, err
	}
	return persistPickedAudio(files, p.audioDir), nil
}

func (p wailsPicker) PickLyricsFile() (string, error) {
	d := p.attach(application.Get().Dialog.OpenFile().
		SetTitle("Elige un archivo de letra").
		AddFilter("Letras", "*.lrc;*.txt"))
	return d.PromptForSingleSelection()
}

// wailsOpener sends links to the system browser.
type wailsOpener struct{}

func (wailsOpener) OpenURL(rawURL string) error {
	return application.Get().Browser.OpenURL(rawURL)
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "stefani: %v\n", err)
		os.Exit(1)
	}
}

// keyringService returns the credential namespace. Profiles that must not share
// the user's real credentials (E2E runs, portable installs) override it with
// STEFANI_KEYRING_SERVICE.
func keyringService() string {
	if override := strings.TrimSpace(os.Getenv("STEFANI_KEYRING_SERVICE")); override != "" {
		return override
	}
	return brand.DataFolder
}

func run() error {
	// The sign-in window runs in its own process with its own WebView profile.
	// WebView2 keeps the cookie database locked (with pending writes not yet in
	// the file) while any window of that profile lives; exiting this helper
	// flushes the session and releases the store for the main process.
	if len(os.Args) >= 5 && os.Args[1] == "--login" {
		ready := ""
		if len(os.Args) > 5 {
			ready = os.Args[5]
		}
		return runLoginWindow(os.Args[2], os.Args[3], os.Args[4], ready)
	}

	paths, err := platformConfigPaths()
	if err != nil {
		return err
	}
	logFile, err := os.OpenFile(filepath.Join(paths.Logs, "stefani.log"),
		os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return fmt.Errorf("open log file: %w", err)
	}
	defer logFile.Close()
	// The log file goes first: a GUI app launched from Explorer or an MSIX
	// tile has no usable stderr, and a failed write there must not swallow the
	// log line.
	logger := slog.New(slog.NewTextHandler(io.MultiWriter(logFile, os.Stderr),
		&slog.HandlerOptions{Level: slog.LevelInfo}))

	db, err := storage.Open(paths.DBPath)
	if err != nil {
		return err
	}
	defer db.Close()

	cfgStore := config.NewStore(paths.Config)
	cfg, err := cfgStore.Load()
	if err != nil {
		// A corrupt config must not brick the app: keep the file for the user
		// and start from defaults.
		logger.Warn("config could not be read, using defaults", "error", err)
		cfg = config.Default()
	}
	secrets := platformSecretStore(keyringService())
	// CI and offline runs must not depend on YouTube: this forces the online
	// provider off without touching the user's saved settings.
	if os.Getenv("STEFANI_DISABLE_ONLINE") == "1" {
		cfg.Features.YouTubeMusic = false
	}
	state := &settingsState{cfg: cfg, secrets: secrets}

	// The generated catalog is a test fixture now: production starts empty and
	// the UI never presents those songs as content.
	if os.Getenv("STEFANI_SEED_DEMO") == "1" {
		demoLib := demo.New(paths.DemoDir)
		startupCtx, cancelStartup := context.WithTimeout(context.Background(), 90*time.Second)
		if err := demoLib.Ensure(startupCtx, db); err != nil {
			logger.Error("demo fixture could not be prepared", "error", err)
		}
		cancelStartup()
	}

	yt := music.NewYTMusic(12 * time.Second)
	music.SetManagedDir(filepath.Join(paths.ConfigDir, "bin"))
	music.SetCacheFile(filepath.Join(paths.ConfigDir, "cache", "streams.json"))
	streamer := music.DetectYtDlp()
	localPhon := phonetics.NewLocal()
	musicSvc := music.NewService(db, yt, logger, state.youtubeMusic)
	lyricSvc := lyrics.NewService(db, lyrics.NewLRCLIB(10*time.Second), logger).WithSources(lyrics.NewSourceClient(12 * time.Second))
	aiClient := ai.New(45 * time.Second)
	phonSvc := phonetics.NewService(db, aiClient, state.llm, logger)
	aboutSvc := about.NewService(db, aiClient, state.llm, logger)
	translations := translator.New(nil)

	// The account session lives in the login profile, owned by the short-lived
	// login helper process (webview-login/EBWebView). The main WebView profile
	// stays free for the app UI. Existing sessions from the old in-process
	// login lived in webview/EBWebView; migrate one once on upgrade so the user
	// does not have to sign in again.
	loginRoot := filepath.Join(paths.ConfigDir, "webview-login")
	loginProfile := filepath.Join(loginRoot, "EBWebView")
	mainProfile := filepath.Join(paths.ConfigDir, "webview", "EBWebView")
	if accountLoginSupported() {
		migrateAccountProfile(logger, mainProfile, loginProfile)
	}
	accountClient := ytaccount.New(loginProfile)
	if store := platformAccountSessionStore(secrets); store != nil {
		accountClient = ytaccount.NewWithStore(store)
	}
	streamer.SetCookieSource(func() (string, bool) { return accountClient.NetscapeCookies() })

	var wailsApp *application.App
	var appSvc *app.App
	var mediaServer *media.Server
	var mediaURL func(string) string
	var mediaProbeURL string
	if androidMediaServer() {
		mediaServer, err = media.NewServer(func(r *http.Request, trackID string) (media.Source, error) {
			if appSvc == nil {
				return media.Source{}, media.ErrNoAudio
			}
			if r.URL.Query().Get("retry") != "" {
				return appSvc.ResolveAudioSourceFresh(trackID)
			}
			return appSvc.ResolveAudioSource(trackID)
		})
		if err != nil {
			return fmt.Errorf("start media server: %w", err)
		}
		defer mediaServer.Close()
		mediaURL = mediaServer.URL
		mediaProbeURL = mediaServer.HealthURL()
	}
	var loginMu sync.Mutex
	var loginCmd *exec.Cmd
	openLogin := func(url string) error {
		if !accountLoginSupported() {
			return fmt.Errorf("el inicio de sesión de YouTube Music aún no está disponible en Android")
		}
		loginMu.Lock()
		defer loginMu.Unlock()
		if loginCmd != nil {
			return nil
		}
		exe, err := os.Executable()
		if err != nil {
			return err
		}
		port, err := loginHelperPort()
		if err != nil {
			return fmt.Errorf("reservar el puerto del inicio de sesión: %w", err)
		}
		if err := os.MkdirAll(loginRoot, 0o700); err != nil {
			return fmt.Errorf("preparar el perfil de inicio de sesión: %w", err)
		}
		attempt, err := os.MkdirTemp(loginRoot, ".launch-")
		if err != nil {
			return fmt.Errorf("preparar la ventana de inicio de sesión: %w", err)
		}
		ready := filepath.Join(attempt, "ready")
		cmd := exec.Command(exe, "--login", loginRoot, url, port, ready)
		// A packaged executable can live under the read-only WindowsApps tree.
		// Keep the child working directory in the writable app profile.
		cmd.Dir = loginRoot
		if err := cmd.Start(); err != nil {
			_ = os.Remove(attempt)
			return fmt.Errorf("abrir la ventana de inicio de sesión: %w", err)
		}
		loginCmd = cmd
		exited := make(chan error, 1)
		go func() { exited <- cmd.Wait() }()
		go func() {
			issue := superviseLoginWindow(cmd.Process.Kill, ready, exited, 18*time.Second)
			if issue != "" {
				logger.Warn("account window failed", "stage", issue)
			}
			_ = os.Remove(ready)
			_ = os.Remove(attempt)
			// Keep new attempts out until WebView2 releases the current profile.
			ytaccount.WaitProfileReleased(loginProfile, 3*time.Second)
			loginMu.Lock()
			if loginCmd == cmd {
				loginCmd = nil
			}
			loginMu.Unlock()
			if appSvc != nil {
				appSvc.AccountWindowClosed(issue)
			}
		}()
		return nil
	}

	app.ConfigureShellIdentity(appIcon)
	sink := &eventSink{}
	picker := &wailsPicker{audioDir: paths.DataDir}
	appSvc = app.New(app.Deps{
		DB:                   db,
		Emitter:              sink,
		Configs:              cfgStore,
		Config:               cfg,
		Secrets:              secrets,
		Music:                musicSvc,
		Lyrics:               lyricSvc,
		Phonetics:            phonSvc,
		About:                aboutSvc,
		Translations:         translations,
		AI:                   aiClient,
		Streamer:             streamer,
		LocalPhon:            localPhon,
		Log:                  logger,
		Opener:               wailsOpener{},
		Picker:               picker,
		MediaURL:             mediaURL,
		MediaProbeURL:        mediaProbeURL,
		Catalog:              catalog.New(yt),
		DefaultDownloadsRoot: defaultDownloadsRoot(paths),
		PickDownloadFolder:   picker.PickDownloadFolder,
		Account:              accountClient,
		NativeAccountLogin:   nativeAccountLogin(),
		OpenAccountLogin:     openLogin,
		LoginOpen: func() bool {
			loginMu.Lock()
			defer loginMu.Unlock()
			return loginCmd != nil
		},
		OnConfigChange: state.set,
	})

	mediaHandler := media.StreamHandler(func(r *http.Request, trackID string) (media.Source, error) {
		return appSvc.ResolveAudioSource(trackID)
	})
	artworkHandler := media.ArtworkHandler(func(r *http.Request, trackID string) (string, error) {
		if appSvc == nil {
			return "", media.ErrNoArtwork
		}
		return appSvc.ResolveArtwork(trackID)
	})
	assetMiddleware := application.Middleware(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if strings.HasPrefix(r.URL.Path, "/media/") {
				mediaHandler.ServeHTTP(w, r)
				return
			}
			if strings.HasPrefix(r.URL.Path, "/artwork/") {
				artworkHandler.ServeHTTP(w, r)
				return
			}
			// A new build ships new asset hashes; a cached index.html would
			// point at a bundle that no longer exists and leave the window black.
			w.Header().Set("Cache-Control", "no-store, must-revalidate")
			next.ServeHTTP(w, r)
		})
	})

	wailsApp = application.New(application.Options{
		Name:        brand.Name,
		Description: brand.Tagline,
		Icon:        appIcon,
		Services: []application.Service{
			application.NewService(appSvc),
		},
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(assetFS(assets)),
			Middleware: assetMiddleware,
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		Windows: application.WindowsOptions{
			// The Google session must survive restarts and stay inside the app's
			// own directory, so the cookie reader knows exactly where to look.
			WebviewUserDataPath: filepath.Join(paths.ConfigDir, "webview"),
			// Opt-in only: a debugging port must never be open in normal use.
			AdditionalBrowserArgs: webviewArgs(),
			// Wails v3.1 shares one WebView2 environment for every window and
			// has no per-window browser args, so the login flags are applied
			// app-wide. Without this Google binds the login to a device key
			// (__Secure-1PSIDRTS) and the copied session dies within hours.
			DisabledFeatures: desktopDisabledFeatures(),
		},
		Server: application.ServerOptions{
			Host: webHost(),
			Port: 8080,
		},
	})

	sink.set(wailsApp.Event)

	windowOptions := application.WebviewWindowOptions{
		Name:             app.MainWindowName,
		Title:            brand.Name,
		Width:            startupWidth,
		Height:           startupHeight,
		MinWidth:         minimumWidth,
		MinHeight:        minimumHeight,
		Hidden:           fitStartupWindow,
		BackgroundColour: application.NewRGB(11, 14, 22),
		Frameless:        true,
		Windows:          application.WindowsWindow{BackdropType: application.None},
		URL:              "/",
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 38,
			Backdrop:                application.MacBackdropTranslucent,
			TitleBar:                application.MacTitleBarHiddenInset,
		},
	}
	switch cfg.WindowEffect {
	case "mica":
		windowOptions.BackgroundColour = application.NewRGBA(0, 0, 0, 0)
		windowOptions.BackgroundType = application.BackgroundTypeTranslucent
		windowOptions.Windows.BackdropType = application.Mica
	case "acrylic":
		windowOptions.BackgroundColour = application.NewRGBA(0, 0, 0, 0)
		windowOptions.BackgroundType = application.BackgroundTypeTranslucent
		windowOptions.Windows.BackdropType = application.Acrylic
	case "transparent":
		windowOptions.BackgroundColour = application.NewRGBA(0, 0, 0, 0)
		windowOptions.BackgroundType = application.BackgroundTypeTransparent
	}
	window := wailsApp.Window.NewWithOptions(windowOptions)
	installWindowVisibilityEvents(window)
	installTaskbarControls(wailsApp, window, logger)
	installMediaIdentity(wailsApp, window)
	configureStartupWindow(wailsApp, window)
	installBackgroundTray(wailsApp, window, appSvc.ResetRendererHealth)

	logger.Info("starting", "name", brand.Name, "version", brand.Version, "db", db.Path(),
		"online", streamer.Detail())
	// One-off background repair for rows stored by older builds that saved the
	// shelf card kind ("Canción") as the artist. Public oEmbed only; no-op when
	// there is nothing to fix.
	go appSvc.RepairPlaceholderArtists()
	go func() {
		ticker := time.NewTicker(5 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			if !window.IsVisible() || window.IsMinimised() {
				continue
			}
			stale, detail := appSvc.RendererStatus()
			if !stale {
				continue
			}
			logger.Warn("la interfaz dejó de responder; recargando", "detalle", detail)
			window.Reload()
			appSvc.ResetRendererHealth()
		}
	}()

	return wailsApp.Run()
}

func windowVisibilityPayload(visible, minimised, focused bool) map[string]any {
	return map[string]any{
		"visible":   visible,
		"minimised": minimised,
		"focused":   focused,
	}
}

// installWindowVisibilityEvents forwards native window state to the renderer so
// visual loops can stop when the window is minimised, hidden or unfocused.
// Page Visibility remains the fallback if a platform does not emit one of these.
func installWindowVisibilityEvents(window *application.WebviewWindow) {
	if window == nil {
		return
	}
	var mu sync.Mutex
	visible := window.IsVisible()
	minimised := window.IsMinimised()
	focused := true
	emit := func() {
		mu.Lock()
		payload := windowVisibilityPayload(visible, minimised, focused)
		mu.Unlock()
		window.EmitEvent("window:visibility", payload)
	}
	hook := func(eventType events.WindowEventType, update func()) {
		window.OnWindowEvent(eventType, func(_ *application.WindowEvent) {
			mu.Lock()
			update()
			mu.Unlock()
			emit()
		})
	}
	hook(events.Common.WindowMinimise, func() { minimised = true })
	hook(events.Common.WindowUnMinimise, func() { minimised = false; visible = true })
	hook(events.Common.WindowRestore, func() { minimised = false; visible = true })
	hook(events.Common.WindowShow, func() { visible = true; minimised = false })
	hook(events.Common.WindowHide, func() { visible = false })
	hook(events.Common.WindowFocus, func() { focused = true })
	hook(events.Common.WindowLostFocus, func() { focused = false })
}

// eventSink lets the service emit events before the Wails application value
// exists (app.New needs the service, the application needs the service). Every
// account and progress event goes through it.
type eventSink struct {
	mu     sync.RWMutex
	target app.Emitter
}

func (s *eventSink) set(target app.Emitter) {
	s.mu.Lock()
	s.target = target
	s.mu.Unlock()
}

func (s *eventSink) Emit(name string, data ...any) bool {
	s.mu.RLock()
	target := s.target
	s.mu.RUnlock()
	if target == nil {
		return false
	}
	return target.Emit(name, data...)
}

// webviewArgs keeps the renderer hardware-accelerated by default: the immersive
// backdrop is WebGL animated at the display refresh rate (60 fps+), and the old
// unconditional software flags forced WARP and capped it around 50 fps. A
// machine whose GPU compositor freezes black can opt into software rendering
// with STEFANI_SOFTWARE_WEBVIEW=1. The debugging port stays opt-in only.
func webviewArgs() []string {
	var args []string
	if os.Getenv("STEFANI_SOFTWARE_WEBVIEW") == "1" {
		args = append(args, "--disable-gpu", "--disable-gpu-compositing")
	}
	if os.Getenv("STEFANI_DEBUG_WEBVIEW") == "1" {
		args = append(args, "--remote-debugging-port=9222")
	}
	return args
}

// loginDisabledFeatures are the WebView2 features turned off for the sign-in:
// Google binds a sign-in from a browser that offers device-bound sessions to
// a key only that browser holds (__Secure-1PSIDRTS, renewed every ten
// minutes); a copied session then stops working within hours. Turning the
// feature off makes Google sign in the way it does Safari and Firefox.
func loginDisabledFeatures() []string {
	return []string{"DeviceBoundSessions", "EnableBoundSessionCredentials"}
}

// loginBrowserArgs is webviewArgs() plus the flags the sign-in window needs.
func loginBrowserArgs() []string {
	args := webviewArgs()
	return append(args, "--disable-features="+strings.Join(loginDisabledFeatures(), ","))
}
