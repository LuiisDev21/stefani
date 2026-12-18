//go:build windows && !server

package main

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/LuiisDev21/stefani/internal/brand"
)

// Keep the original WebView alive: it owns both the queue and the audio.
func installBackgroundTray(app *application.App, window *application.WebviewWindow, resetRendererHealth func()) {
	show := func() {
		resetRendererHealth() // The hidden WebView can throttle its heartbeat.
		window.UnMinimise()
		window.Show().Focus()
	}

	menu := app.NewMenu()
	menu.Add("Abrir " + brand.Name).OnClick(func(*application.Context) { show() })
	menu.AddSeparator()
	menu.Add("Salir de " + brand.Name).OnClick(func(*application.Context) { app.Quit() })

	tray := app.SystemTray.New()
	tray.SetIcon(appIcon)
	tray.SetTooltip(brand.Name)
	tray.SetMenu(menu)
	tray.OnClick(show)

	window.RegisterHook(events.Common.WindowClosing, func(event *application.WindowEvent) {
		event.Cancel()
		window.Hide()
	})
}
