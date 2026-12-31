// Package config holds user-visible application settings. Secrets never live
// here: they belong to the OS keychain (see internal/secret).
package config

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Defaults are the values a fresh install starts with.
const (
	DefaultBaseURL = "https://api.openai.com/v1"
	DefaultModel   = "gpt-4o-mini"
	DefaultAccent  = "en-US"
	DefaultTimeout = 45
	DefaultRetries = 2
)

// LLM describes the OpenAI-compatible endpoint used for phonetics, translation
// and vocabulary. Any provider that speaks the same protocol works.
type LLM struct {
	// Provider is the preset id (openai, deepseek, opencode-go, ...). It is what
	// tells the client whether the endpoint needs a session header.
	Provider string `json:"provider"`
	// ClientID is stable per installation, filled on load from a side file. It
	// never round-trips through config.json or the settings DTO.
	ClientID       string  `json:"-"`
	BaseURL        string  `json:"baseUrl"`
	Model          string  `json:"model"`
	Temperature    float64 `json:"temperature"`
	TimeoutSeconds int     `json:"timeoutSeconds"`
	MaxRetries     int     `json:"maxRetries"`
	JSONMode       bool    `json:"jsonMode"`
}

// Features gates providers that may be unavailable or experimental.
type Features struct {
	YouTubeMusic bool `json:"youtubeMusic"`
}

// Window stores the last desktop window geometry.
type Window struct {
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	X         int  `json:"x"`
	Y         int  `json:"y"`
	Maximised bool `json:"maximised"`
	Valid     bool `json:"valid"`
}

// Downloads stores the folder preference for offline downloads. An empty
// Folder means the platform default (Music/STEFANI on desktop, private app
// storage on Android).
type Downloads struct {
	Folder string `json:"folder,omitempty"`
}

// Config is the whole persisted settings document.
type Config struct {
	Schema    int       `json:"schema"`
	LLM       LLM       `json:"llm"`
	Features  Features  `json:"features"`
	Downloads Downloads `json:"downloads,omitempty"`
	Window    Window    `json:"window"`
	Accent    string    `json:"accent"`
	// WindowEffect is the desktop window material: solid, mica, acrylic or
	// transparent. It is read before the main window is created, so a change
	// lands on the next launch.
	WindowEffect       string `json:"windowEffect,omitempty"`
	WindowTransparency int    `json:"windowTransparency"`
}

// CurrentSchema is the settings layout version. Bump it when a default must be
// migrated for documents written by an older build.
const CurrentSchema = 2

const (
	DefaultWindowTransparency = 24
	MaxWindowTransparency     = 60
)

// ClampWindowTransparency limits background transparency without fading controls.
func ClampWindowTransparency(value int) int {
	if value < 0 {
		return 0
	}
	if value > MaxWindowTransparency {
		return MaxWindowTransparency
	}
	return value
}

// Default returns a usable configuration.
func Default() Config {
	return Config{
		Schema: CurrentSchema,
		LLM: LLM{
			BaseURL:        DefaultBaseURL,
			Model:          DefaultModel,
			Temperature:    0.2,
			TimeoutSeconds: DefaultTimeout,
			MaxRetries:     DefaultRetries,
			JSONMode:       true,
		},
		// Online playback is the main source of music in the app, so it ships
		// enabled. It still degrades cleanly when yt-dlp is not installed: the
		// service reports the track as not streamable instead of failing.
		Features: Features{YouTubeMusic: true},
		Accent:   DefaultAccent,

		WindowEffect:       "solid",
		WindowTransparency: DefaultWindowTransparency,
	}
}

// Store reads and writes the config file.
type Store struct {
	path string
}

// NewStore points at the config file, creating parent directories lazily.
func NewStore(path string) *Store { return &Store{path: path} }

// Path returns the config file location.
func (s *Store) Path() string { return s.path }

// Load reads the config file, filling defaults for missing fields, and attaches
// the installation id that session headers need. A missing file is not an error:
// first run starts from defaults. The id lives in a side file so it survives
// config edits.
func (s *Store) Load() (Config, error) {
	cfg, err := s.load()
	cfg.LLM.ClientID = s.ensureClientID()
	return cfg, err
}

func (s *Store) load() (Config, error) {
	cfg := Default()
	data, err := os.ReadFile(s.path)
	if os.IsNotExist(err) {
		return cfg, nil
	}
	if err != nil {
		return cfg, fmt.Errorf("read config: %w", err)
	}
	if len(data) == 0 {
		return cfg, nil
	}
	if err := json.Unmarshal(data, &cfg); err != nil {
		return Default(), fmt.Errorf("config file is not valid JSON: %w", err)
	}
	// Default() already carries the current schema, so a missing key would look
	// migrated. Read it separately: 0 means "written by an older build".
	var header struct {
		Schema int `json:"schema"`
	}
	if err := json.Unmarshal(data, &header); err == nil {
		cfg.Schema = header.Schema
	}
	// Documents written before online playback became the main source have no
	// schema and carry the old default (off). Turn it on once; after that the
	// user's choice is respected.
	if cfg.Schema < CurrentSchema {
		cfg.Features.YouTubeMusic = true
		cfg.Schema = CurrentSchema
	}
	cfg.normalize()
	return cfg, nil
}

// Save writes the config atomically.
func (s *Store) Save(cfg Config) error {
	cfg.normalize()
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return fmt.Errorf("encode config: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0o755); err != nil {
		return fmt.Errorf("create config directory: %w", err)
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, append(data, '\n'), 0o600); err != nil {
		return fmt.Errorf("write config: %w", err)
	}
	if err := os.Rename(tmp, s.path); err != nil {
		return fmt.Errorf("replace config: %w", err)
	}
	return nil
}

func (c *Config) normalize() {
	c.WindowTransparency = ClampWindowTransparency(c.WindowTransparency)
	c.Downloads.Folder = strings.TrimSpace(c.Downloads.Folder)
	d := Default()
	c.LLM.BaseURL = strings.TrimRight(strings.TrimSpace(c.LLM.BaseURL), "/")
	if c.LLM.BaseURL == "" {
		c.LLM.BaseURL = d.LLM.BaseURL
	}
	if strings.TrimSpace(c.LLM.Model) == "" {
		c.LLM.Model = d.LLM.Model
	}
	if c.LLM.TimeoutSeconds <= 0 || c.LLM.TimeoutSeconds > 300 {
		c.LLM.TimeoutSeconds = d.LLM.TimeoutSeconds
	}
	if c.LLM.MaxRetries < 0 || c.LLM.MaxRetries > 5 {
		c.LLM.MaxRetries = d.LLM.MaxRetries
	}
	if c.LLM.Temperature < 0 || c.LLM.Temperature > 2 {
		c.LLM.Temperature = d.LLM.Temperature
	}
	if c.Accent == "" {
		c.Accent = d.Accent
	}
	switch strings.ToLower(strings.TrimSpace(c.WindowEffect)) {
	case "mica", "acrylic", "transparent":
		c.WindowEffect = strings.ToLower(strings.TrimSpace(c.WindowEffect))
	default:
		c.WindowEffect = "solid"
	}
}

// Paths resolves the per-user directories STEFANI uses. Branding (name and
// identifier) is centralised in internal/brand, so a rename does not touch the
// storage layout logic.
type Paths struct {
	ConfigDir string
	DataDir   string
	DBPath    string
	DemoDir   string
	Config    string
	Logs      string
}

// ResolvePaths computes paths under the OS config directory, creating the
// directories it returns.
func ResolvePaths(appFolder string) (Paths, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return Paths{}, fmt.Errorf("resolve user config directory: %w", err)
	}
	return ResolvePathsAt(filepath.Join(base, appFolder))
}

// ResolvePathsAt computes the same layout inside an explicit root. The E2E host
// and portable runs use it to keep test data away from the real profile.
func ResolvePathsAt(root string) (Paths, error) {
	p := Paths{
		ConfigDir: root,
		DataDir:   filepath.Join(root, "data"),
		DBPath:    filepath.Join(root, "data", "stefani.db"),
		DemoDir:   filepath.Join(root, "data", "demo"),
		Config:    filepath.Join(root, "config.json"),
		Logs:      filepath.Join(root, "logs"),
	}
	for _, dir := range []string{p.ConfigDir, p.DataDir, p.DemoDir, p.Logs} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return Paths{}, fmt.Errorf("create %s: %w", dir, err)
		}
	}
	return p, nil
}

// DefaultDownloadsFolder is the user-visible default on desktop.
func DefaultDownloadsFolder() string {
	home, err := os.UserHomeDir()
	if err != nil || strings.TrimSpace(home) == "" {
		return ""
	}
	return filepath.Join(home, "Music", "STEFANI")
}

// ensureClientID returns a stable, random installation id. It is used as the
// prefix of the x-opencode-session header so routing and prompt caching stay
// stable across restarts without exposing anything personal.
func (s *Store) ensureClientID() string {
	path := filepath.Join(filepath.Dir(s.path), "client-id")
	if data, err := os.ReadFile(path); err == nil {
		if id := strings.TrimSpace(string(data)); id != "" {
			return id
		}
	}
	id := randomID(16)
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err == nil {
		_ = os.WriteFile(path, []byte(id+"\n"), 0o600)
	}
	return id
}

func randomID(bytes int) string {
	buf := make([]byte, bytes)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("stefani-%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(buf)
}
