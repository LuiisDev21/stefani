package app

import (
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

// AccountStatus reports the Google session that lives in the login helper's
// WebView profile. Locked means the login window is on screen; Connecting
// means that window is the sign-in flow and the backend is watching for its
// exit.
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
		a.accountMu.Lock()
		issue := a.loginIssue
		a.accountMu.Unlock()
		return AccountDTO{LoginIssue: issue}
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

// openLoginPage starts one Google page in the login helper window. The session
// is read once that helper has exited and flushed its cookie store.
func (a *App) openLoginPage(url string) error {
	if a.openLogin == nil {
		return errors.New("el inicio de sesión no está disponible en este entorno")
	}
	return a.openLogin(url)
}

// ConnectAccount starts the login helper process. The helper shows the Google
// login in its own WebView profile, detects the signed-in SAPISID cookie and
// exits; the main process is notified when it has closed and the profile is
// readable.
func (a *App) ConnectAccount() error {
	if a.nativeAccountLogin {
		// Android opens its own WebView from appStore and keeps the connecting
		// state locally until account:closed.
		return nil
	}
	if a.loginOpen != nil && a.loginOpen() {
		return nil
	}
	a.accountMu.Lock()
	a.loginIssue = ""
	a.connecting = true
	a.accountMu.Unlock()
	if err := a.openLoginPage(loginURL); err != nil {
		a.setAccountConnecting(false)
		return err
	}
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

// AccountWindowClosed is called by the login helper watcher after the helper
// process has exited and its WebView2 cookie store has been flushed. It clears
// the connecting state and tells the UI to refresh the account.
func (a *App) AccountWindowClosed(issue string) {
	a.accountMu.Lock()
	wasConnecting := a.connecting
	a.connecting = false
	a.loginIssue = issue
	if issue == "" && wasConnecting {
		a.loginIssue = "not_confirmed"
	}
	a.accountMu.Unlock()
	a.emit("account:closed")
}

// SignOutAccount opens Google's logout page in the login helper; the session
// refreshes when the helper exits and releases the cookie store.
func (a *App) SignOutAccount() error {
	if a.nativeAccountLogin {
		if a.account != nil {
			if err := a.account.ClearSession(); err != nil {
				return err
			}
		}
		a.setAccountConnecting(false)
		return nil
	}
	if err := a.openLoginPage(logoutURL); err != nil {
		return err
	}
	a.setAccountConnecting(false)
	return nil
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
