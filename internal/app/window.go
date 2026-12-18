package app

import "github.com/wailsapp/wails/v3/pkg/application"

// MainWindowName identifies the player window independently of system focus.
const MainWindowName = "main"

func mainWindow() application.Window {
	app := application.Get()
	if app == nil {
		return nil
	}
	// On Windows Current() is unset until the first native activation.
	// These controls belong to the player, even before it receives focus.
	window, _ := app.Window.GetByName(MainWindowName)
	return window
}

// WindowMinimise, WindowToggleMaximise and WindowClose back the controls the
// app draws in its own title bar; the window is frameless, so the system no
// longer provides them.
func (a *App) WindowMinimise() {
	if w := mainWindow(); w != nil {
		w.Minimise()
	}
}

func (a *App) WindowToggleMaximise() {
	if w := mainWindow(); w != nil {
		w.ToggleMaximise()
	}
}

// WindowSetFullscreen puts the window in real fullscreen, or restores it. The
// immersive view sets the state on mount and unmount instead of toggling, so a
// missed call cannot leave the window stuck without a title bar.
func (a *App) WindowSetFullscreen(fullscreen bool) {
	w := mainWindow()
	if w == nil {
		return
	}
	if fullscreen {
		if !w.IsFullscreen() {
			w.Fullscreen()
		}
		return
	}
	if w.IsFullscreen() {
		w.UnFullscreen()
	}
}

func (a *App) WindowClose() {
	if w := mainWindow(); w != nil {
		w.Close()
	}
}
