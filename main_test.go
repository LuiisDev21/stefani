package main

import (
	"strings"
	"testing"
)

func TestLoginWindowDisablesDeviceBoundSessions(t *testing.T) {
	args := strings.Join(loginBrowserArgs(), " ")
	for _, want := range []string{"--disable-gpu", "DeviceBoundSessions", "EnableBoundSessionCredentials"} {
		if !strings.Contains(args, want) {
			t.Fatalf("login args = %q, missing %q", args, want)
		}
	}
	// The main window keeps its own args untouched.
	if strings.Contains(strings.Join(webviewArgs(), " "), "DeviceBoundSessions") {
		t.Fatal("webviewArgs() must not change for the main window")
	}
}
