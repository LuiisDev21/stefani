// Package downloads owns the offline download queue, transfer and file layout.
// It is deliberately independent of Wails: internal/app adapts its methods to
// the UI contract and supplies the same stream resolver used for playback.
package downloads

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
	"github.com/LuiisDev21/stefani/internal/music"
	"github.com/LuiisDev21/stefani/internal/storage"
)

// Resolver resolves a track through the existing playback path. It returns the
// recording that actually matched (studio version when available) and its
// temporary stream URL.
type Resolver interface {
	Resolve(ctx context.Context, track domain.Track) (domain.Track, music.StreamURL, error)
	Recover(ctx context.Context, providerID string) (music.StreamURL, error)
}

// Event is emitted when a download changes or is removed.
type Event struct {
	TrackID        string `json:"trackId,omitempty"`
	DeletedTrackID string `json:"deletedTrackId,omitempty"`
	BatchID        string `json:"batchId,omitempty"`
	Title          string `json:"title,omitempty"`
}

// Deps are the collaborators of the download manager.
type Deps struct {
	DB             *storage.DB
	Resolver       Resolver
	Root           func() string
	Log            *slog.Logger
	Notify         func(Event)
	PrefetchLyrics func(ctx context.Context, trackID string) error
	Workers        int
	Now            func() time.Time
	// HTTPClient, AllowedStreamHost and FreeSpace are test seams. Production
	// leaves them nil so only Google's HTTPS media hosts are accepted and the
	// real filesystem is queried.
	HTTPClient        *http.Client
	AllowedStreamHost func(host string) bool
	FreeSpace         func(path string) (int64, int64, error)
}

// Errors returned by the manager for predictable user-facing conditions.
var (
	ErrNotOnline      = errors.New("no se puede descargar una pista local")
	ErrAlreadyQueued  = errors.New("la descarga ya está en cola")
	ErrNotDownloaded  = errors.New("la descarga no existe")
	ErrAlreadyDone    = errors.New("la canción ya está descargada")
	ErrNoRoot         = errors.New("no hay una carpeta de descargas disponible")
	ErrNoSpace        = errors.New("no hay espacio suficiente para guardar la descarga")
	ErrNotRetryable   = errors.New("esta descarga no se puede reintentar")
	ErrNotCancellable = errors.New("esta descarga no se puede cancelar")
)

// lowSpaceBytes and lowSpacePercent are the default low-space thresholds.
const (
	lowSpaceBytes   int64 = 250 << 20
	lowSpacePercent       = 0.05
)
