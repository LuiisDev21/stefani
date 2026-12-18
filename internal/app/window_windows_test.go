//go:build windows && !server

package app

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestMainWindowBeforeActivation(t *testing.T) {
	host := application.New(application.Options{Name: "Stefani window regression test"})
	host.Window.NewWithOptions(application.WebviewWindowOptions{Name: "other", Hidden: true})
	want := host.Window.NewWithOptions(application.WebviewWindowOptions{Name: MainWindowName, Hidden: true})
	if current := host.Window.Current(); current != nil {
		t.Fatal("the test requires no active native window")
	}
	if got := mainWindow(); got != want {
		t.Fatalf("controls found %v, want the player window", got)
	}
}
