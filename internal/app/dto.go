package app

import (
	"net/url"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// DTOs are the wire format between Go and the React app. They are plain structs
// with JSON tags: no domain type crosses the bridge directly, so the storage
// model can evolve without breaking the UI.

// InfoDTO is the About panel and window metadata.
type InfoDTO struct {
	Name       string `json:"name"`
	Tagline    string `json:"tagline"`
	Version    string `json:"version"`
	Identifier string `json:"identifier"`
	DBPath     string `json:"dbPath"`
	Schema     int    `json:"schema"`
	// Platform is the Go runtime.GOOS value (windows, darwin, linux, android).
	Platform string `json:"platform"`
	// Desktop is false in the server and Android builds: the UI hides window
	// chrome and desktop-only update affordances there.
	Desktop bool      `json:"desktop"`
	Online  OnlineDTO `json:"online"`
}

// OnlineDTO reports whether online playback can work here: the feature flag
// plus a detected yt-dlp. The UI explains the requirement instead of offering a
// button that cannot work.
type OnlineDTO struct {
	Enabled   bool   `json:"enabled"`
	Available bool   `json:"available"`
	Playable  bool   `json:"playable"`
	Version   string `json:"version"`
	Detail    string `json:"detail"`
}

// AppUpdateDTO reports the latest published build next to the running one.
type AppUpdateDTO struct {
	Current   string `json:"current"`
	Latest    string `json:"latest"`
	Available bool   `json:"available"`
	Ready     bool   `json:"ready"`
	URL       string `json:"url"`
	Detail    string `json:"detail"`
	// StoreManaged marks the packaged build: the Store owns updates, so the app
	// must not offer its own installer.
	StoreManaged bool   `json:"storeManaged"`
	Notes        string `json:"notes,omitempty"`
}

// TrackDTO is a track as the UI sees it.
type TrackDTO struct {
	PlaylistAddedAt int64  `json:"playlistAddedAt,omitempty"`
	ID              string `json:"id"`
	Provider        string `json:"provider"`
	ProviderID      string `json:"providerId"`
	Title           string `json:"title"`
	Artist          string `json:"artist"`
	Album           string `json:"album"`
	DurationMs      int64  `json:"durationMs"`
	ArtworkURL      string `json:"artworkUrl"`
	ExternalURL     string `json:"externalUrl"`
	AudioURL        string `json:"audioUrl"`
	Playable        bool   `json:"playable"`
	InLibrary       bool   `json:"inLibrary"`
	Favorite        bool   `json:"favorite"`
	Downloaded      bool   `json:"downloaded"`
	DownloadStatus  string `json:"downloadStatus,omitempty"`
	Unavailable     bool   `json:"unavailable"`
	Note            string `json:"note"`
}

// DownloadDTO is one download row as the UI sees it.
type DownloadDTO struct {
	TrackID       string `json:"trackId"`
	Title         string `json:"title"`
	Artist        string `json:"artist"`
	Album         string `json:"album"`
	ArtworkURL    string `json:"artworkUrl"`
	Status        string `json:"status"`
	ProgressBytes int64  `json:"progressBytes"`
	TotalBytes    int64  `json:"totalBytes"`
	SizeBytes     int64  `json:"sizeBytes"`
	Error         string `json:"error"`
	BatchID       string `json:"batchId,omitempty"`
	BatchTitle    string `json:"batchTitle,omitempty"`
	Downloaded    bool   `json:"downloaded"`
	CreatedAt     int64  `json:"createdAt"`
	UpdatedAt     int64  `json:"updatedAt"`
	CompletedAt   int64  `json:"completedAt"`
}

// DownloadsDTO is the download list plus the storage summary.
type DownloadsDTO struct {
	Items          []DownloadDTO `json:"items"`
	TotalBytes     int64         `json:"totalBytes"`
	FreeBytes      int64         `json:"freeBytes"`
	ActiveCount    int           `json:"activeCount"`
	CompletedCount int           `json:"completedCount"`
	FailedCount    int           `json:"failedCount"`
	LowSpace       bool          `json:"lowSpace"`
	Folder         string        `json:"folder"`
}

// DownloadBatchDTO reports what happened when queueing a selection.
type DownloadBatchDTO struct {
	BatchID string `json:"batchId"`
	Title   string `json:"title"`
	Queued  int    `json:"queued"`
	Skipped int    `json:"skipped"`
	Failed  int    `json:"failed"`
}

// DownloadSettingsDTO exposes the download folder preference.
type DownloadSettingsDTO struct {
	Folder        string `json:"folder"`
	DefaultFolder string `json:"defaultFolder"`
	CanChoose     bool   `json:"canChoose"`
}

// PlaylistDTO is a playlist summary.
type PlaylistDTO struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Description  string   `json:"description"`
	Artwork      string   `json:"artwork"`
	Origin       string   `json:"origin"`
	ExternalID   string   `json:"externalId"`
	TrackCount   int      `json:"trackCount"`
	UpdatedAt    int64    `json:"updatedAt"`
	CoverSources []string `json:"coverSources"`
}

// WordTimingDTO is one word with its span.
type WordTimingDTO struct {
	Text    string `json:"text"`
	StartMs int64  `json:"startMs"`
	EndMs   int64  `json:"endMs"`
}

// NoteDTO is a pronunciation hint.
type NoteDTO struct {
	Type string `json:"type"`
	Text string `json:"text"`
}

// AnnotationDTO is study data for a line.
type AnnotationDTO struct {
	LineID        string    `json:"lineId"`
	Accent        string    `json:"accent"`
	IPA           string    `json:"ipa"`
	SpanishApprox string    `json:"spanishApprox"`
	Translation   string    `json:"translation"`
	Notes         []NoteDTO `json:"notes"`
	Model         string    `json:"model"`
	// Source tells the UI where the transcription came from: "ai" for a
	// generated annotation, "local" for the bundled CMU dictionary.
	Source string `json:"source"`
}

// LineDTO is one lyric line with optional study data.
type LineDTO struct {
	ID         string          `json:"id"`
	Index      int             `json:"index"`
	Text       string          `json:"text"`
	StartMs    int64           `json:"startMs"`
	EndMs      int64           `json:"endMs"`
	Words      []WordTimingDTO `json:"words"`
	Annotation *AnnotationDTO  `json:"annotation"`
}

// LyricsDTO is a lyric document plus its availability state.
type LyricsDTO struct {
	Language  string    `json:"language,omitempty"`
	TrackID   string    `json:"trackId"`
	Available bool      `json:"available"`
	Provider  string    `json:"provider"`
	Sync      string    `json:"sync"`
	Source    string    `json:"source"`
	License   string    `json:"license"`
	HasWords  bool      `json:"hasWords"`
	Lines     []LineDTO `json:"lines"`
	Notice    string    `json:"notice"`
}

// WordDTO is a vocabulary entry.
type WordDTO struct {
	ID           string `json:"id"`
	Word         string `json:"word"`
	Lemma        string `json:"lemma"`
	PartOfSpeech string `json:"partOfSpeech"`
	Meaning      string `json:"meaning"`
	IPA          string `json:"ipa"`
	Translation  string `json:"translation"`
	Example      string `json:"example"`
	Source       string `json:"source"`
	TrackID      string `json:"trackId"`
	CreatedAt    int64  `json:"createdAt"`
}

// ProgressDTO is per-track study progress.
type ProgressDTO struct {
	TrackID        string `json:"trackId"`
	Title          string `json:"title"`
	Artist         string `json:"artist"`
	LinesPracticed int    `json:"linesPracticed"`
	StudySeconds   int64  `json:"studySeconds"`
	LastStudiedAt  int64  `json:"lastStudiedAt"`
	Status         string `json:"status"`
	WordsSaved     int    `json:"wordsSaved"`
}

// HistoryDTO is one playback row.
type HistoryDTO struct {
	ID         int64  `json:"id"`
	TrackID    string `json:"trackId"`
	Title      string `json:"title"`
	Artist     string `json:"artist"`
	PlayedAt   int64  `json:"playedAt"`
	ListenedMs int64  `json:"listenedMs"`
}

// LLMSettingsDTO is the editable AI configuration (never the key).
type LLMSettingsDTO struct {
	// Provider is the preset id; it decides whether the client sends the
	// OpenCode session header.
	Provider       string  `json:"provider"`
	BaseURL        string  `json:"baseUrl"`
	Model          string  `json:"model"`
	Temperature    float64 `json:"temperature"`
	TimeoutSeconds int     `json:"timeoutSeconds"`
	MaxRetries     int     `json:"maxRetries"`
	JSONMode       bool    `json:"jsonMode"`
}

// FeaturesDTO gates experimental providers.
type FeaturesDTO struct {
	YouTubeMusic bool `json:"youtubeMusic"`
}

// SettingsDTO is everything the settings screen needs.
type SettingsDTO struct {
	LLM                LLMSettingsDTO `json:"llm"`
	Features           FeaturesDTO    `json:"features"`
	Accent             string         `json:"accent"`
	WindowEffect       string         `json:"windowEffect"`
	WindowTransparency int            `json:"windowTransparency"`
	HasKey             bool           `json:"hasKey"`
	KeyAvailable       bool           `json:"keyStoreAvailable"`
	ConfigPath         string         `json:"configPath"`
	KeyStoreError      string         `json:"keyStoreError"`
}

// ProviderStateDTO reports a provider's availability.
type ProviderStateDTO struct {
	Name   string `json:"name"`
	State  string `json:"state"`
	Detail string `json:"detail"`
}

// StoredCountsDTO summarizes local data.
type StoredCountsDTO struct {
	Tracks        int `json:"tracks"`
	LibraryTracks int `json:"libraryTracks"`
	Favorites     int `json:"favorites"`
	Playlists     int `json:"playlists"`
}

// BootstrapDTO is the first payload the UI loads.
type BootstrapDTO struct {
	App            InfoDTO            `json:"app"`
	RecentlyPlayed []TrackDTO         `json:"recentlyPlayed"`
	Library        []TrackDTO         `json:"library"`
	Favorites      []TrackDTO         `json:"favorites"`
	Playlists      []PlaylistDTO      `json:"playlists"`
	Settings       SettingsDTO        `json:"settings"`
	Providers      []ProviderStateDTO `json:"providers"`
	Counts         StoredCountsDTO    `json:"counts"`
}

// SearchDTO is a search result set with its provider states.
type SearchDTO struct {
	Query     string             `json:"query"`
	Items     []TrackDTO         `json:"items"`
	Providers []ProviderStateDTO `json:"providers"`
	Notice    string             `json:"notice"`
}

// ImportDTO reports an import.
type ImportDTO struct {
	Imported []TrackDTO   `json:"imported"`
	Skipped  []string     `json:"skipped"`
	Notice   string       `json:"notice"`
	Playlist *PlaylistDTO `json:"playlist"`
}

// AccountDTO is the Google session state for the settings screen.
type AccountDTO struct {
	Connected bool   `json:"connected"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Avatar    string `json:"avatar"`
	Playlists int    `json:"playlists"`
	Locked    bool   `json:"locked"`
	// Connecting is true while the sign-in window is open and the backend is
	// waiting for the captured session; Settings keeps that button disabled
	// until the account arrives instead of offering a manual confirmation.
	Connecting bool   `json:"connecting"`
	Expired    bool   `json:"expired"`
	LoginIssue string `json:"loginIssue,omitempty"`
}

// AccountPlaylistDTO is one playlist of the signed-in library.
type AccountPlaylistDTO struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Subtitle string `json:"subtitle"`
	Cover    string `json:"cover"`
}

// AnnotateOutcome reports an annotation run.
type AnnotateOutcome struct {
	Generated  int      `json:"generated"`
	Cached     int      `json:"cached"`
	Failed     []string `json:"failed"`
	NeedsSetup bool     `json:"needsSetup"`
	Message    string   `json:"message"`
}

// TestOutcome reports an AI connectivity check.
type TestOutcome struct {
	OK        bool   `json:"ok"`
	Message   string `json:"message"`
	LatencyMs int64  `json:"latencyMs"`
	// Models is the list the provider publishes on /models, sorted. Empty when
	// the endpoint does not offer one.
	Models []string `json:"models"`
	// ModelsNotice explains why the list is empty, without turning a healthy
	// connection into an error.
	ModelsNotice string `json:"modelsNotice"`
}

// WordRequest asks for a dictionary lookup.
type WordRequest struct {
	TrackID string `json:"trackId"`
	LineID  string `json:"lineId"`
	Word    string `json:"word"`
	Context string `json:"context"`
}

// WordInput is a vocabulary entry coming from the UI.
type WordInput struct {
	Word         string `json:"word"`
	Lemma        string `json:"lemma"`
	PartOfSpeech string `json:"partOfSpeech"`
	Meaning      string `json:"meaning"`
	IPA          string `json:"ipa"`
	Translation  string `json:"translation"`
	Example      string `json:"example"`
	TrackID      string `json:"trackId"`
}

// StudyInput records practice time.
type StudyInput struct {
	TrackID string `json:"trackId"`
	Seconds int64  `json:"seconds"`
	Lines   int    `json:"lines"`
}

// SettingsInput is a settings update from the UI.
type SettingsInput struct {
	LLM                LLMSettingsDTO `json:"llm"`
	Features           FeaturesDTO    `json:"features"`
	Accent             string         `json:"accent"`
	WindowEffect       string         `json:"windowEffect"`
	WindowTransparency *int           `json:"windowTransparency,omitempty"`
	APIKey             string         `json:"apiKey"`
}

// WindowStateInput is the geometry to persist.
type WindowStateInput struct {
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	X         int  `json:"x"`
	Y         int  `json:"y"`
	Maximised bool `json:"maximised"`
}

// ---- converters ----

func toTrackDTO(t domain.Track, inLibrary, favorite, playable bool) TrackDTO {
	// Rows imported without a video id are songs YouTube will not serve; they
	// stay in the list so the order survives, and the UI greys them out.
	unavailable := strings.HasPrefix(t.ProviderID, "na:")
	if unavailable {
		playable = false
	}
	dto := TrackDTO{
		ID:          t.ID,
		Provider:    string(t.Provider),
		ProviderID:  t.ProviderID,
		Title:       t.Title,
		Artist:      t.Artist,
		Album:       t.Album,
		DurationMs:  t.DurationMs,
		ArtworkURL:  t.ArtworkURL,
		ExternalURL: t.ExternalURL,
		Playable:    playable,
		InLibrary:   inLibrary,
		Favorite:    favorite,
		Unavailable: unavailable,
	}
	if playable {
		dto.AudioURL = "/media/" + url.PathEscape(t.ID)
	}
	return dto
}

func toPlaylistDTO(p domain.Playlist) PlaylistDTO {
	return PlaylistDTO{
		ID:           p.ID,
		Name:         p.Name,
		Description:  p.Description,
		Artwork:      p.Artwork,
		CoverSources: p.CoverSources,
		Origin:       p.Origin,
		ExternalID:   p.ExternalID,
		TrackCount:   p.TrackCount,
		UpdatedAt:    p.UpdatedAt.UnixMilli(),
	}
}

// toLineDTOs attaches study data to each line. When a line has no generated
// annotation, the local dictionary fills IPA and the Spanish reading, so a
// freshly fetched lyric is usable before any AI provider is configured.
func (a *App) toLineDTOs(lines []domain.Line, annotations map[string]domain.Annotation, pronunciation bool) []LineDTO {
	out := make([]LineDTO, 0, len(lines))
	for _, line := range lines {
		dto := LineDTO{
			ID:      line.ID,
			Index:   line.Index,
			Text:    line.Text,
			StartMs: line.StartMs,
			EndMs:   line.EndMs,
			Words:   make([]WordTimingDTO, 0, len(line.Words)),
		}
		for _, w := range line.Words {
			dto.Words = append(dto.Words, WordTimingDTO{Text: w.Text, StartMs: w.StartMs, EndMs: w.EndMs})
		}
		if a2, ok := annotations[line.ID]; ok {
			notes := make([]NoteDTO, 0, len(a2.Notes))
			for _, n := range a2.Notes {
				notes = append(notes, NoteDTO{Type: n.Type, Text: n.Text})
			}
			dto.Annotation = &AnnotationDTO{
				LineID:        a2.LineID,
				Accent:        a2.Accent,
				IPA:           a2.IPA,
				SpanishApprox: a2.SpanishApprox,
				Translation:   a2.Translation,
				Notes:         notes,
				Model:         a2.Model,
				Source:        "ai",
			}
		} else if pronunciation && a.localPhon != nil {
			if ipa, spanish, ok := a.localPhon.Line(line.Text, 0.55); ok {
				dto.Annotation = &AnnotationDTO{
					LineID:        line.ID,
					Accent:        "en-US",
					IPA:           ipa,
					SpanishApprox: spanish,
					Source:        "local",
				}
			}
		}
		out = append(out, dto)
	}
	return out
}

func toHistoryDTO(h domain.HistoryEntry) HistoryDTO {
	return HistoryDTO{
		ID:         h.ID,
		TrackID:    h.TrackID,
		Title:      h.TrackTitle,
		Artist:     h.TrackArtist,
		PlayedAt:   h.PlayedAt.UnixMilli(),
		ListenedMs: h.ListenedMs,
	}
}

func millis(t time.Time) int64 {
	if t.IsZero() {
		return 0
	}
	return t.UnixMilli()
}
