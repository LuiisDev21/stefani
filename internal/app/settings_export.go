package app

import (
	"encoding/json"
	"errors"
	"fmt"
)

const (
	settingsExportApp     = "stefani-settings"
	settingsExportVersion = 1
)

// SettingsExport is the portable settings document. It carries preferences
// only: the API key lives in the system store, and the client id and window
// geometry belong to this machine, so none of them are part of the export.
type SettingsExport struct {
	App      string         `json:"app"`
	Version  int            `json:"version"`
	LLM      LLMSettingsDTO `json:"llm"`
	Features FeaturesDTO    `json:"features"`
	Accent   string         `json:"accent,omitempty"`
}

// ExportSettings returns the portable preferences as formatted JSON. Secrets
// are never read and machine state is never included.
func (a *App) ExportSettings() (string, error) {
	settings, err := a.Settings()
	if err != nil {
		return "", err
	}
	doc := SettingsExport{
		App:      settingsExportApp,
		Version:  settingsExportVersion,
		LLM:      settings.LLM,
		Features: settings.Features,
		Accent:   settings.Accent,
	}
	raw, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return "", fmt.Errorf("no pude preparar los ajustes: %w", err)
	}
	return string(raw), nil
}

// ImportSettings applies a portable settings document. Unknown fields are
// ignored, so an older or edited file still works, and the stored API key is
// left untouched because SaveSettings only replaces it for a non-empty key.
func (a *App) ImportSettings(raw string) (SettingsDTO, error) {
	var doc SettingsExport
	if err := json.Unmarshal([]byte(raw), &doc); err != nil {
		return SettingsDTO{}, errors.New("el archivo no es un JSON válido")
	}
	if doc.App != settingsExportApp {
		return SettingsDTO{}, errors.New("el archivo no es una exportación de ajustes de STEFANI")
	}
	if doc.Version != settingsExportVersion {
		return SettingsDTO{}, errors.New("la versión de ajustes no está soportada")
	}
	return a.SaveSettings(SettingsInput{
		LLM:      doc.LLM,
		Features: doc.Features,
		Accent:   doc.Accent,
	})
}
