//go:build !windows || server

package main

import "github.com/wailsapp/wails/v3/pkg/application"

const fitStartupWindow = false

func configureStartupWindow(_ *application.App, _ *application.WebviewWindow) {}
