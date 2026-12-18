//go:build !windows

package main

import (
	"log/slog"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func installTaskbarControls(_ *application.App, _ *application.WebviewWindow, _ *slog.Logger) {}
