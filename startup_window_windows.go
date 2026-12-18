//go:build windows && !server

package main

import (
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/w32"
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
		prepareStartupFrame(window)
		window.Show()
	})
}

func prepareStartupFrame(window *application.WebviewWindow) {
	application.InvokeSync(func() {
		hwnd := uintptr(window.NativeWindow())
		if hwnd == 0 {
			return
		}
		// Wails extends this frame on WM_ACTIVATE. Explorer can leave the
		// window inactive on its first show, so initialise the same frame
		// before exposing the WebView, without stealing focus.
		_ = w32.ExtendFrameIntoClientArea(hwnd, true)
		const windowCornerPreference = 33 // DWMWA_WINDOW_CORNER_PREFERENCE
		roundWhenAppropriate := int32(2)  // DWMWCP_ROUND
		// Unsupported on Windows 10; DWM still owns the shadow and resize frame.
		_ = w32.DwmSetWindowAttribute(hwnd, windowCornerPreference,
			unsafe.Pointer(&roundWhenAppropriate), unsafe.Sizeof(roundWhenAppropriate))
		w32.SetWindowPos(hwnd, 0, 0, 0, 0, 0,
			w32.SWP_NOMOVE|w32.SWP_NOSIZE|w32.SWP_NOZORDER|w32.SWP_NOACTIVATE|w32.SWP_FRAMECHANGED)
	})
}
