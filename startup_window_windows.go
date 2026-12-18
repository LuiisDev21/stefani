//go:build windows && !server

package main

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

const fitStartupWindow = true

func configureStartupWindow(app *application.App, window *application.WebviewWindow) {
	app.Event.OnApplicationEvent(events.Windows.ApplicationStarted, func(*application.ApplicationEvent) {
		// Wails has measured the monitors by now. Size in logical pixels using
		// the work area (not the desktop bounds, which include the taskbar).
		if screen := app.Screen.GetPrimary(); screen != nil {
			work := screen.WorkArea
			width, height := compactStartupSize(work.Width, work.Height)
			window.SetMinSize(min(minimumWidth, width), min(minimumHeight, height))
			window.SetBounds(application.Rect{
				X: work.X + (work.Width-width)/2, Y: work.Y + (work.Height-height)/2,
				Width: width, Height: height,
			})
		}
		window.Show()
	})
}
