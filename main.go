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
// embedded at compile time: `pnpm build` then shows up on reload, which is what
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
type wailsPicker struct{}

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
	return d.PromptForMultipleSelection()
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
	var paths config.Paths
	var err error
	if override := strings.TrimSpace(os.Getenv("STEFANI_HOME")); override != "" {
		pathOpts, pathErr := config.ResolvePathsAt(override)
		paths, err = pathOpts, pathErr
	} else {
		paths, err = config.ResolvePaths(brand.DataFolder)
	}
	if err != nil {
		return err
	}
	logFile, err := os.OpenFile(filepath.Join(paths.Logs, "stefani.log"),
		os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return fmt.Errorf("open log file: %w", err)
	}
	defer logFile.Close()
	logger := slog.New(slog.NewTextHandler(io.MultiWriter(os.Stderr, logFile),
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
	secrets := secret.New(keyringService())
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

	// The session lives in the profile the app itself opens. A second process
	// used to own the login because WebView2 keeps the cookie database open
	// while any window is alive, and inside an MSIX package that spawn is what
	// stopped the login window from ever appearing. The reader now copies the
	// store before reading it, so the login is just another window here.
	//
	// The old profile stays as a fallback: a user who signed in before the
	// change keeps their session instead of signing in again.
	profileRoot := filepath.Join(paths.ConfigDir, "webview", "EBWebView")
	legacyProfile := filepath.Join(paths.ConfigDir, "webview-login", "EBWebView")
	accountClient := ytaccount.New(profileRoot, legacyProfile)
	streamer.SetCookieSource(func() (string, bool) { return accountClient.NetscapeCookies() })

	var wailsApp *application.App
	var loginMu sync.Mutex
	var loginWindow *application.WebviewWindow
	openLogin := func(url string) error {
		loginMu.Lock()
		defer loginMu.Unlock()
		if loginWindow != nil {
			return nil
		}
		w := wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
			Name:             "account-login",
			Title:            "Conectar con YouTube Music",
			URL:              url,
			Width:            560,
			Height:           780,
			MinWidth:         420,
			MinHeight:        560,
			BackgroundColour: application.NewRGB(11, 14, 22),
		})
		loginWindow = w
		w.OnWindowEvent(events.Common.WindowClosing, func(*application.WindowEvent) {
			loginMu.Lock()
			loginWindow = nil
			loginMu.Unlock()
			// The reader copies the store the moment it is asked, so the beat
			// lets the browser flush what the sign-in just wrote.
			time.AfterFunc(time.Second, func() {
				wailsApp.Event.Emit("account:closed")
			})
		})
		return nil
	}
	closeLogin := func() error {
		loginMu.Lock()
		w := loginWindow
		loginWindow = nil
		loginMu.Unlock()
		if w != nil {
			w.Close()
		}
		return nil
	}

	appSvc := app.New(app.Deps{
		DB:                db,
		Configs:           cfgStore,
		Config:            cfg,
		Secrets:           secrets,
		Music:             musicSvc,
		Lyrics:            lyricSvc,
		Phonetics:         phonSvc,
		About:             aboutSvc,
		Translations:      translations,
		AI:                aiClient,
		Streamer:          streamer,
		LocalPhon:         localPhon,
		Log:               logger,
		Opener:            wailsOpener{},
		Picker:            wailsPicker{},
		Account:           accountClient,
		OpenAccountLogin:  openLogin,
		CloseAccountLogin: closeLogin,
		LoginOpen: func() bool {
			loginMu.Lock()
			defer loginMu.Unlock()
			return loginWindow != nil
		},
		OnConfigChange: state.set,
	})

	mediaHandler := media.StreamHandler(func(r *http.Request, trackID string) (media.Source, error) {
		return appSvc.ResolveAudioSource(trackID)
	})
	assetMiddleware := application.Middleware(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if strings.HasPrefix(r.URL.Path, "/media/") {
				mediaHandler.ServeHTTP(w, r)
				return
			}
			// A new build ships new asset hashes; a cached index.html would
			// point at a bundle that no longer exists and leave the window black.
			w.Header().Set("Cache-Control", "no-store, must-revalidate")
			next.ServeHTTP(w, r)
		})
	})

	geometry := appSvc.WindowState()
	wailsApp = application.New(application.Options{
		Name:        brand.Name,
		Description: brand.Tagline,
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
			DisabledFeatures: loginDisabledFeatures(),
		},
		Server: application.ServerOptions{
			Host: webHost(),
			Port: 8080,
		},
	})

	windowOptions := application.WebviewWindowOptions{
		Name:             "main",
		Title:            brand.Name,
		Width:            geometry.Width,
		Height:           geometry.Height,
		MinWidth:         960,
		MinHeight:        620,
		BackgroundColour: application.NewRGB(11, 14, 22),
		Frameless:        true,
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
	if geometry.X != 0 || geometry.Y != 0 {
		window.SetPosition(geometry.X, geometry.Y)
	}
	if geometry.Maximised {
		window.Maximise()
	}

	saveGeometry := func() {
		w, h := window.Size()
		x, y := window.Position()
		_ = appSvc.SaveWindowState(app.WindowStateInput{
			Width: w, Height: h, X: x, Y: y, Maximised: window.IsMaximised(),
		})
	}
	// WindowClosing fires while the window still has a valid size; OnShutdown is
	// the backup for quits that bypass the close button.
	window.OnWindowEvent(events.Common.WindowClosing, func(*application.WindowEvent) {
		saveGeometry()
	})
	wailsApp.OnShutdown(saveGeometry)

	logger.Info("starting", "name", brand.Name, "version", brand.Version, "db", db.Path(),
		"online", streamer.Detail())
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
