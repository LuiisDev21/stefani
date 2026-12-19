package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/LuiisDev21/stefani/internal/brand"
	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

// runLoginWindow is the helper process behind the account login. It owns its
// own WebView2 profile and its own WebView2 browser process: when the window
// closes and the helper exits, Chromium flushes the cookies to disk and
// releases the database, which is the moment the main process can read the new
// session. Keeping the login out of the main process also keeps the app's own
// profile free of Google pages.
//
// The page is a real Google/YouTube page, so Wails' runtime is not loaded in
// it. The helper therefore reads the browser's cookies over the loopback
// DevTools port the WebView2 window opens only for this short-lived process.
func runLoginWindow(profileRoot, startURL, debugPort, readyPath string) error {
	helperLog(profileRoot, "helper start port=%s", debugPort)
	args := []string{"--remote-debugging-port=" + debugPort}
	if os.Getenv("STEFANI_SOFTWARE_WEBVIEW") == "1" {
		args = append(args, "--disable-gpu", "--disable-gpu-compositing")
	}
	loginApp := application.New(application.Options{
		Name: brand.Name,
		Windows: application.WindowsOptions{
			WebviewUserDataPath:   profileRoot,
			AdditionalBrowserArgs: args,
			DisabledFeatures:      loginDisabledFeatures(),
		},
	})
	window := loginApp.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "account-login",
		Title:            "Conectar con YouTube Music",
		URL:              startURL,
		Width:            560,
		Height:           780,
		MinWidth:         420,
		MinHeight:        560,
		BackgroundColour: application.NewRGB(11, 14, 22),
	})
	var showOnce sync.Once
	if readyPath != "" {
		window.OnWindowEvent(events.Common.WindowShow, func(*application.WindowEvent) {
			showOnce.Do(func() {
				if err := os.WriteFile(readyPath, nil, 0o600); err != nil {
					helperLog(profileRoot, "could not signal that the window opened")
				}
			})
		})
	}
	done := make(chan struct{})
	window.OnWindowEvent(events.Common.WindowClosing, func(*application.WindowEvent) {
		select {
		case <-done:
		default:
			close(done)
		}
		loginApp.Quit()
	})
	go func() {
		if waitLoginReady(debugPort, done) {
			helperLog(profileRoot, "session found; closing login window")
			window.Close()
		}
	}()
	if err := loginApp.Run(); err != nil {
		helperLog(profileRoot, "helper failed to run (%T)", err)
		return err
	}
	helperLog(profileRoot, "helper exit")
	return nil
}

// helperLog appends only lifecycle facts (never cookies or URLs with tokens)
// to the app log, so a packaged-run failure is diagnosable.
func helperLog(profileRoot, format string, args ...any) {
	dir := filepath.Join(filepath.Dir(profileRoot), "logs")
	_ = os.MkdirAll(dir, 0o755)
	f, err := os.OpenFile(filepath.Join(dir, "stefani.log"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, "%s level=INFO msg=\"login helper\" detail=%q\n", time.Now().Format(time.RFC3339Nano), fmt.Sprintf(format, args...))
}

// waitLoginReady polls the helper window's DevTools target and reads its
// cookies until YouTube Music has a SAPISID cookie, i.e. a signed-in session.
func waitLoginReady(port string, done <-chan struct{}) bool {
	client := &http.Client{
		Timeout:   1500 * time.Millisecond,
		Transport: &http.Transport{Proxy: nil},
	}
	ticker := time.NewTicker(600 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-done:
			return false
		case <-ticker.C:
			if loginCookiesReady(client, port) {
				return true
			}
		}
	}
}

type devtoolsTarget struct {
	Type                 string `json:"type"`
	URL                  string `json:"url"`
	WebSocketDebuggerURL string `json:"webSocketDebuggerUrl"`
}

func loginCookiesReady(client *http.Client, port string) bool {
	req, err := http.NewRequest(http.MethodGet, "http://127.0.0.1:"+port+"/json/list", nil)
	if err != nil {
		return false
	}
	res, err := client.Do(req)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	var targets []devtoolsTarget
	if json.NewDecoder(res.Body).Decode(&targets) != nil {
		return false
	}
	for _, target := range targets {
		if target.Type != "page" || target.WebSocketDebuggerURL == "" ||
			!strings.HasPrefix(target.URL, "https://music.youtube.com/") {
			continue
		}
		if targetHasSessionCookie(target.WebSocketDebuggerURL) {
			return true
		}
	}
	return false
}

func targetHasSessionCookie(wsURL string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 2500*time.Millisecond)
	defer cancel()
	conn, _, err := websocket.Dial(ctx, wsURL, nil)
	if err != nil {
		return false
	}
	defer conn.Close(websocket.StatusNormalClosure, "")
	if err := conn.Write(ctx, websocket.MessageText, []byte(`{"id":1,"method":"Network.getAllCookies"}`)); err != nil {
		return false
	}
	for {
		_, raw, err := conn.Read(ctx)
		if err != nil {
			return false
		}
		var reply struct {
			ID     int `json:"id"`
			Result struct {
				Cookies []struct {
					Name   string `json:"name"`
					Value  string `json:"value"`
					Domain string `json:"domain"`
				} `json:"cookies"`
			} `json:"result"`
		}
		if json.Unmarshal(raw, &reply) != nil || reply.ID != 1 {
			continue
		}
		for _, c := range reply.Result.Cookies {
			if c.Name == "SAPISID" && c.Value != "" &&
				strings.HasSuffix(strings.TrimPrefix(c.Domain, "."), "youtube.com") {
				return true
			}
		}
		return false
	}
}

// loginHelperPort picks a free loopback port for the helper's DevTools
// endpoint. It is only bound while the sign-in window is open.
func loginHelperPort() (string, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", err
	}
	defer ln.Close()
	_, port, err := net.SplitHostPort(ln.Addr().String())
	if err != nil {
		return "", err
	}
	return port, nil
}

// migrateAccountProfile moves an existing signed-in session from the app's
// main WebView profile to the login profile, so the upgrade that restores the
// separate login process keeps users signed in instead of asking them to
// connect again. It copies only the cookie store and the Local State that
// holds its DPAPI-wrapped key.
func migrateAccountProfile(logger *slog.Logger, from, to string) {
	marker := filepath.Join(filepath.Dir(to), ".migration-done")
	if _, err := os.Stat(marker); err == nil {
		return
	}
	if !ytaccount.New(from).HasSessionCookie() {
		_ = os.WriteFile(marker, []byte("no session"), 0o600)
		return
	}
	if ytaccount.New(to).HasSessionCookie() && !cookiesMtime(to).Before(cookiesMtime(from)) {
		_ = os.WriteFile(marker, []byte("already newer"), 0o600)
		return
	}
	fromCookie := filepath.Join(from, "Default", "Network", "Cookies")
	toCookie := filepath.Join(to, "Default", "Network", "Cookies")
	if err := os.MkdirAll(filepath.Dir(toCookie), 0o755); err != nil {
		logger.Warn("could not prepare the login profile", "error", err)
		return
	}
	if err := copyProfileFile(filepath.Join(from, "Local State"), filepath.Join(to, "Local State")); err != nil {
		logger.Warn("could not copy the login profile key", "error", err)
		return
	}
	for _, suffix := range []string{"-wal", "-shm", "-journal"} {
		_ = os.Remove(toCookie + suffix)
	}
	if err := copyProfileFile(fromCookie, toCookie); err != nil {
		logger.Warn("could not copy the login profile cookies", "error", err)
		return
	}
	for _, suffix := range []string{"-wal", "-shm", "-journal"} {
		_ = copyProfileFile(fromCookie+suffix, toCookie+suffix)
	}
	_ = os.WriteFile(marker, []byte("migrated"), 0o600)
	logger.Info("account session migrated to the login profile")
}

func cookiesMtime(profile string) time.Time {
	info, err := os.Stat(filepath.Join(profile, "Default", "Network", "Cookies"))
	if err != nil {
		return time.Time{}
	}
	return info.ModTime()
}

func copyProfileFile(from, to string) error {
	data, err := os.ReadFile(from)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	tmp := to + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, to)
}
