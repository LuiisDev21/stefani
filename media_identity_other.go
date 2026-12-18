//go:build !windows || server

package main

import "github.com/wailsapp/wails/v3/pkg/application"

func installMediaIdentity(_ *application.App, _ *application.WebviewWindow) {}

func desktopDisabledFeatures() []string { return loginDisabledFeatures() }
