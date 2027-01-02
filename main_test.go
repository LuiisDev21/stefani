package main

import (
	"strings"
	"testing"
)

func TestLoginWindowDisablesDeviceBoundSessions(t *testing.T) {
	args := strings.Join(loginBrowserArgs(), " ")
	for _, want := range []string{"DeviceBoundSessions", "EnableBoundSessionCredentials"} {
		if !strings.Contains(args, want) {
			t.Fatalf("login args = %q, missing %q", args, want)
		}
	}
	// The main window keeps its own args untouched.
	if strings.Contains(strings.Join(webviewArgs(), " "), "DeviceBoundSessions") {
		t.Fatal("webviewArgs() must not change for the main window")
	}
}

func TestWindowVisibilityPayloadContract(t *testing.T) {
	payload := windowVisibilityPayload(true, false, true)
	if payload["visible"] != true || payload["minimised"] != false || payload["focused"] != true {
		t.Fatalf("payload = %#v", payload)
	}
	hidden := windowVisibilityPayload(false, true, false)
	if hidden["visible"] != false || hidden["minimised"] != true || hidden["focused"] != false {
		t.Fatalf("hidden payload = %#v", hidden)
	}
}

func TestWebviewArgsPreferHardwareAndAllowSoftwareFallback(t *testing.T) {
	t.Setenv("STEFANI_SOFTWARE_WEBVIEW", "")
	t.Setenv("STEFANI_DEBUG_WEBVIEW", "")
	if args := strings.Join(webviewArgs(), " "); strings.Contains(args, "--disable-gpu") {
		t.Fatalf("webviewArgs() = %q, hardware rendering must be the default for 60 fps", args)
	}
	t.Setenv("STEFANI_SOFTWARE_WEBVIEW", "1")
	args := strings.Join(webviewArgs(), " ")
	for _, want := range []string{"--disable-gpu", "--disable-gpu-compositing"} {
		if !strings.Contains(args, want) {
			t.Fatalf("software fallback args = %q, missing %q", args, want)
		}
	}
}
