package app

import (
	"context"
	"errors"
	"time"

	"github.com/LuiisDev21/stefani/internal/ytaccount"
)

const (
	// The Google flow must land on YouTube Music, as the reference player does:
	// that is where the `.youtube.com` session cookies (SAPISID included) are
	// written. Continuing to the Google account page leaves no YouTube session,
	// so the login can never be captured.
	loginURL  = "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F"
	logoutURL = "https://www.youtube.com/logout"
)

// defaultAccountPoll is how often the open login window's profile is checked
// for a captured session. Reading the copied cookie store is cheap; the
// InnerTube proof only runs once the SAPISID cookie exists.
const defaultAccountPoll = 500 * time.Millisecond

// AccountStatus reports the Google session that lives in the app's WebView
// profile. Locked means the login window is on screen; Connecting means that
// window is the sign-in flow and the backend is watching for its session.
func (a *App) AccountStatus() AccountDTO {
	if a.account == nil {
		return AccountDTO{}
	}
	if a.loginOpen != nil && a.loginOpen() {
		return AccountDTO{Locked: true, Connecting: a.accountConnecting()}
	}
	ctx, cancel := a.opCtx()
	defer cancel()

	account, err := a.account.SignedIn(ctx)
	if errors.Is(err, ytaccount.ErrUnsupported) {
		// Not a failure: the WebView profile this reads only exists on Windows.
		return AccountDTO{}
	}
	if errors.Is(err, ytaccount.ErrLocked) {
		return AccountDTO{Locked: true}
	}
	if errors.Is(err, ytaccount.ErrRevoked) {
		return accountErrorDTO(err)
	}
	if err != nil {
		return AccountDTO{}
	}
	lists, err := a.account.Playlists(ctx)
	if err != nil {
		return AccountDTO{Connected: true, Name: account.Name, Email: account.Email, Avatar: account.Avatar}
	}
	return AccountDTO{
		Connected: true,
		Name:      account.Name,
		Email:     account.Email,
		Avatar:    account.Avatar,
		Playlists: len(lists),
	}
}

// accountErrorDTO maps the session errors the UI can explain by itself.
func accountErrorDTO(err error) AccountDTO {
	if errors.Is(err, ytaccount.ErrRevoked) {
		return AccountDTO{Expired: true}
	}
	return AccountDTO{}
}

// openLoginPage opens one Google page in the login window. The session is
// picked up from the profile while the window is open.
func (a *App) openLoginPage(url string) error {
	if a.openLogin == nil {
		return errors.New("el inicio de sesión no está disponible en este entorno")
	}
	return a.openLogin(url)
}

// ConnectAccount opens the Google login inside the app and starts watching the
// profile for the resulting session. It returns as soon as the window is up;
// the login completes by itself once the cookies are written and verified.
func (a *App) ConnectAccount() error {
	if a.loginOpen != nil && a.loginOpen() {
		return nil
	}
	if err := a.openLoginPage(loginURL); err != nil {
		return err
	}
	a.startAccountWatch()
	return nil
}

func (a *App) accountConnecting() bool {
	a.accountMu.Lock()
	defer a.accountMu.Unlock()
	return a.connecting
}

func (a *App) setAccountConnecting(value bool) {
	a.accountMu.Lock()
	a.connecting = value
	a.accountMu.Unlock()
}

// startAccountWatch polls the copied profile while the sign-in window is open.
// The cookie snapshot makes this possible without a second process, including
// inside the MSIX package; once the session is verified the window closes and
// the frontend refreshes through the usual account event.
func (a *App) startAccountWatch() {
	a.accountMu.Lock()
	if a.connecting {
		a.accountMu.Unlock()
		return
	}
	a.connecting = true
	interval := a.accountPollInterval
	if interval <= 0 {
		interval = defaultAccountPoll
	}
	probe := a.accountProbe
	a.accountMu.Unlock()
	go a.watchAccountLogin(interval, probe)
}

func (a *App) watchAccountLogin(interval time.Duration, probe func(context.Context) bool) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for range ticker.C {
		if a.loginOpen == nil || !a.loginOpen() {
			a.setAccountConnecting(false)
			return
		}
		if probe == nil {
			continue
		}
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		ready := probe(ctx)
		cancel()
		if !ready {
			continue
		}
		if a.loginOpen == nil || !a.loginOpen() {
			a.setAccountConnecting(false)
			return
		}
		if a.closeLogin != nil {
			_ = a.closeLogin()
		}
		a.emit("account:closed")
		a.setAccountConnecting(false)
		return
	}
}

// SignOutAccount opens Google's logout page in the login window; the session
// refreshes when the window closes.
func (a *App) SignOutAccount() error {
	return a.openLoginPage(logoutURL)
}

// RefreshAccount retries until WebView2 releases the profile database, so a
// session that was already signed in is picked up instead of reported as
// locked.
func (a *App) RefreshAccount() AccountDTO {
	for attempt := 0; attempt < 24; attempt++ {
		status := a.AccountStatus()
		if !status.Locked {
			return status
		}
		time.Sleep(500 * time.Millisecond)
	}
	return a.AccountStatus()
}

// AccountPlaylists lists the playlists saved in the signed-in library.
func (a *App) AccountPlaylists() ([]AccountPlaylistDTO, error) {
	if a.account == nil || !a.account.Available() {
		return nil, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	lists, err := a.account.Playlists(ctx)
	if noAccount(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out := make([]AccountPlaylistDTO, 0, len(lists))
	for _, item := range lists {
		out = append(out, AccountPlaylistDTO{
			ID:       item.ID,
			Title:    item.Title,
			Subtitle: item.Subtitle,
			Cover:    item.Cover,
		})
	}
	return out, nil
}

// ImportAccountPlaylist imports one of the account's playlists as a local list.
func (a *App) ImportAccountPlaylist(id, name string) (ImportDTO, error) {
	if !a.currentConfig().Features.YouTubeMusic {
		return ImportDTO{Notice: "El catalogo de YouTube Music esta desactivado en Ajustes"}, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.importPlaylist(ctx, id, name)
}
