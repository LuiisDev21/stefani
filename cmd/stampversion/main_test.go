package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseVersion(t *testing.T) {
	cases := []struct {
		raw, semver, quad string
		skip              bool
		wantErr           bool
	}{
		{raw: "v1.0.61", semver: "1.0.61", quad: "1.0.61.0"},
		{raw: "1.0.61", semver: "1.0.61", quad: "1.0.61.0"},
		{raw: " v0.1.60 ", semver: "0.1.60", quad: "0.1.60.0"},
		{raw: "dev", skip: true},
		{raw: "", skip: true},
		{raw: "v1.0", wantErr: true},
		{raw: "1.0.61.0", wantErr: true},
		{raw: "basura", wantErr: true},
	}
	for _, c := range cases {
		semver, quad, skip, err := parseVersion(c.raw)
		if c.wantErr {
			if err == nil {
				t.Errorf("parseVersion(%q): quería error", c.raw)
			}
			continue
		}
		if err != nil {
			t.Errorf("parseVersion(%q): %v", c.raw, err)
			continue
		}
		if semver != c.semver || quad != c.quad || skip != c.skip {
			t.Errorf("parseVersion(%q) = (%q, %q, %v), want (%q, %q, %v)", c.raw, semver, quad, skip, c.semver, c.quad, c.skip)
		}
	}
}

func TestStampWritesEveryMetadataFile(t *testing.T) {
	root := t.TempDir()
	files := map[string]string{
		"build/config.yml":                    "version: '3'\ninfo:\n  version: \"0.0.0\"\n#  version: \"no tocar\"\n",
		"build/windows/info.json":             "{\n  \"fixed\": {\"file_version\": \"0.0.0.0\", \"product_version\": \"0.0.0.0\"},\n  \"info\": {\"0409\": {\"FileVersion\": \"0.0.0.0\", \"ProductVersion\": \"0.0.0.0\"}}\n}\n",
		"build/darwin/Info.plist":             "<key>CFBundleVersion</key>\n<string>0.0.0</string>\n<key>CFBundleShortVersionString</key>\n<string>0.0.0</string>\n",
		"build/darwin/Info.dev.plist":         "<key>CFBundleVersion</key>\n<string>0.0.0</string>\n<key>CFBundleShortVersionString</key>\n<string>0.0.0</string>\n",
		"build/linux/nfpm/nfpm.yaml":          "name: \"stefani\"\nversion: \"0.0.0\"\n",
		"build/windows/nsis/project.nsi":      "!define INFO_PRODUCTVERSION \"0.0.0\"\r\n!include \"wails_tools.nsh\"\r\n",
		"build/windows/msix/app_manifest.xml": "<Identity Version=\"0.0.0.0\" />\n",
		"frontend/package.json":               "{\n  \"name\": \"x\",\n  \"version\": \"0.0.0\"\n}\n",
		"build/android/app/build.gradle":      "android {\n  defaultConfig {\n    versionCode = 1\n    versionName = \"0.1.0\"\n  }\n}\n",
	}
	for rel, content := range files {
		path := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := stamp(root, "1.0.61", "1.0.61.0"); err != nil {
		t.Fatalf("stamp: %v", err)
	}
	wants := map[string][]string{
		"build/config.yml":                    {`version: "1.0.61"`, `version: "no tocar"`},
		"build/windows/info.json":             {`"file_version": "1.0.61.0"`, `"ProductVersion": "1.0.61.0"`},
		"build/darwin/Info.plist":             {"<string>1.0.61</string>"},
		"build/darwin/Info.dev.plist":         {"<string>1.0.61</string>"},
		"build/linux/nfpm/nfpm.yaml":          {`version: "1.0.61"`},
		"build/windows/nsis/project.nsi":      {`!define INFO_PRODUCTVERSION "1.0.61"`},
		"build/windows/msix/app_manifest.xml": {`Version="0.0.0.0"`},
		"frontend/package.json":               {`"version": "1.0.61"`},
		"build/android/app/build.gradle":      {`versionCode = 1000061`, `versionName = "1.0.61"`},
	}
	for rel, needles := range wants {
		data, err := os.ReadFile(filepath.Join(root, rel))
		if err != nil {
			t.Fatal(err)
		}
		for _, needle := range needles {
			if !strings.Contains(string(data), needle) {
				t.Errorf("%s: falta %q en:\n%s", rel, needle, data)
			}
		}
	}
	before, _ := os.ReadFile(filepath.Join(root, "build/windows/info.json"))
	if err := stamp(root, "1.0.61", "1.0.61.0"); err != nil {
		t.Fatalf("segundo stamp: %v", err)
	}
	after, _ := os.ReadFile(filepath.Join(root, "build/windows/info.json"))
	if string(before) != string(after) {
		t.Errorf("stamp no es idempotente")
	}
}

func TestAndroidVersionCode(t *testing.T) {
	cases := map[string]int{"1.0.61": 1000061, "1.0.74": 1000074, "2.3.4": 2003004}
	for raw, want := range cases {
		got, err := androidVersionCode(raw)
		if err != nil || got != want {
			t.Errorf("androidVersionCode(%q) = (%d, %v), want %d", raw, got, err, want)
		}
	}
	if _, err := androidVersionCode("1.0"); err == nil {
		t.Errorf("androidVersionCode aceptó una versión incompleta")
	}
}
