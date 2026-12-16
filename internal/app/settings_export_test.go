package app

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/LuiisDev21/stefani/internal/secret"
)

func TestExportSettingsOmitsSecretsAndMachineState(t *testing.T) {
	env := newTestEnv(t)
	if err := env.secrets.Set(secret.KeyLLMAPIKey, "***"); err != nil {
		t.Fatalf("seed secret: %v", err)
	}
	if _, err := env.app.SaveSettings(SettingsInput{
		LLM: LLMSettingsDTO{
			Provider:       "deepseek",
			BaseURL:        "https://api.deepseek.com/v1",
			Model:          "deepseek-chat",
			Temperature:    0.33,
			TimeoutSeconds: 42,
			MaxRetries:     3,
			JSONMode:       true,
		},
		Features: FeaturesDTO{YouTubeMusic: true},
		Accent:   "en-GB",
	}); err != nil {
		t.Fatalf("save settings: %v", err)
	}

	raw, err := env.app.ExportSettings()
	if err != nil {
		t.Fatalf("export: %v", err)
	}

	for _, forbidden := range []string{"***", "apiKey", "clientId", `"window"`, `"width"`} {
		if strings.Contains(raw, forbidden) {
			t.Fatalf("export contains %q:\n%s", forbidden, raw)
		}
	}
	for _, want := range []string{
		`"app": "stefani-settings"`,
		`"version": 1`,
		`"model": "deepseek-chat"`,
		`"temperature": 0.33`,
		`"accent": "en-GB"`,
		`"youtubeMusic": true`,
	} {
		if !strings.Contains(raw, want) {
			t.Fatalf("export missing %q:\n%s", want, raw)
		}
	}
}

func TestImportSettingsAppliesPortablePreferencesAndKeepsTheKey(t *testing.T) {
	source := newTestEnv(t)
	if _, err := source.app.SaveSettings(SettingsInput{
		LLM: LLMSettingsDTO{
			Provider:       "deepseek",
			BaseURL:        "https://api.deepseek.com/v1",
			Model:          "deepseek-chat",
			Temperature:    0.45,
			TimeoutSeconds: 55,
			MaxRetries:     4,
			JSONMode:       false,
		},
		Features: FeaturesDTO{YouTubeMusic: true},
		Accent:   "en-GB",
		APIKey:   "sk-a-export",
	}); err != nil {
		t.Fatalf("save source settings: %v", err)
	}
	exported, err := source.app.ExportSettings()
	if err != nil {
		t.Fatalf("export: %v", err)
	}

	target := newTestEnv(t)
	if err := target.secrets.Set(secret.KeyLLMAPIKey, "sk-b-keep"); err != nil {
		t.Fatalf("seed target key: %v", err)
	}
	if _, err := target.app.SaveSettings(SettingsInput{
		LLM: LLMSettingsDTO{
			BaseURL:        "https://api.openai.com/v1",
			Model:          "gpt-4o-mini",
			Temperature:    0.1,
			TimeoutSeconds: 30,
			MaxRetries:     1,
			JSONMode:       true,
		},
		Features: FeaturesDTO{YouTubeMusic: false},
		Accent:   "en-US",
	}); err != nil {
		t.Fatalf("save target settings: %v", err)
	}

	got, err := target.app.ImportSettings(exported)
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	if got.LLM.Model != "deepseek-chat" || got.LLM.Provider != "deepseek" || got.LLM.Temperature != 0.45 {
		t.Fatalf("returned llm = %+v", got.LLM)
	}
	if !got.Features.YouTubeMusic || got.Accent != "en-GB" {
		t.Fatalf("returned features/accent = %+v %q", got.Features, got.Accent)
	}

	stored, err := target.app.Settings()
	if err != nil {
		t.Fatalf("settings: %v", err)
	}
	if !reflect.DeepEqual(stored.LLM, got.LLM) || !reflect.DeepEqual(stored.Features, got.Features) || stored.Accent != got.Accent {
		t.Fatalf("stored settings = %+v, want %+v", stored, got)
	}
	key, err := target.secrets.Get(secret.KeyLLMAPIKey)
	if err != nil || key != "sk-b-keep" {
		t.Fatalf("target key = %q (err %v), want sk-b-keep", key, err)
	}

	// An exported document with an extra apiKey field must be ignored.
	var doc map[string]any
	if err := json.Unmarshal([]byte(exported), &doc); err != nil {
		t.Fatalf("parse export: %v", err)
	}
	doc["apiKey"] = "evil"
	tampered, err := json.Marshal(doc)
	if err != nil {
		t.Fatalf("marshal tampered: %v", err)
	}
	if _, err := target.app.ImportSettings(string(tampered)); err != nil {
		t.Fatalf("import tampered: %v", err)
	}
	key, err = target.secrets.Get(secret.KeyLLMAPIKey)
	if err != nil || key != "sk-b-keep" {
		t.Fatalf("target key after tampered import = %q (err %v), want sk-b-keep", key, err)
	}
}

func TestImportSettingsRejectsBadDocumentsWithoutChangingSettings(t *testing.T) {
	env := newTestEnv(t)
	if _, err := env.app.SaveSettings(SettingsInput{
		LLM: LLMSettingsDTO{
			BaseURL:        "https://api.openai.com/v1",
			Model:          "gpt-4o-mini",
			Temperature:    0.2,
			TimeoutSeconds: 45,
			MaxRetries:     2,
			JSONMode:       true,
		},
		Features: FeaturesDTO{YouTubeMusic: false},
		Accent:   "en-US",
		APIKey:   "sk-baseline",
	}); err != nil {
		t.Fatalf("save baseline: %v", err)
	}
	before, err := env.app.Settings()
	if err != nil {
		t.Fatalf("baseline settings: %v", err)
	}

	invalidLLM, err := json.Marshal(SettingsExport{
		App:     settingsExportApp,
		Version: settingsExportVersion,
		LLM: LLMSettingsDTO{
			BaseURL:        "http://example.com/v1",
			Model:          "m",
			Temperature:    0.2,
			TimeoutSeconds: 30,
			MaxRetries:     1,
		},
		Accent: "en-GB",
	})
	if err != nil {
		t.Fatalf("marshal invalid llm: %v", err)
	}

	cases := []struct {
		name    string
		raw     string
		wantErr string
	}{
		{"invalid json", "{not json", "el archivo no es un JSON válido"},
		{"foreign app", `{"app":"otra-app","version":1}`, "el archivo no es una exportación de ajustes de STEFANI"},
		{"unsupported version", `{"app":"stefani-settings","version":2}`, "la versión de ajustes no está soportada"},
		{"invalid llm", string(invalidLLM), "https"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := env.app.ImportSettings(tc.raw)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("err = %v, want one containing %q", err, tc.wantErr)
			}
			after, err := env.app.Settings()
			if err != nil {
				t.Fatalf("settings: %v", err)
			}
			if !reflect.DeepEqual(before, after) {
				t.Fatalf("settings changed on rejected import: before %+v, after %+v", before, after)
			}
		})
	}
}
