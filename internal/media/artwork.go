package media

import (
	"errors"
	"net/http"
	"os"
	"path"
	"strings"
)

// ErrNoArtwork means the track has no downloaded cover to serve.
var ErrNoArtwork = errors.New("no artwork for this track")

// ArtworkResolveFunc maps a track id from the request to a local cover file.
type ArtworkResolveFunc func(r *http.Request, trackID string) (string, error)

// ArtworkHandler serves sidecar covers of completed downloads. Like the audio
// handler, the URL only carries a track id; the resolver looks it up in the
// database, so a crafted request cannot read arbitrary files.
func ArtworkHandler(resolve ArtworkResolveFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, "/artwork/") {
			http.NotFound(w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		trackID := strings.TrimPrefix(r.URL.Path, "/artwork/")
		trackID = path.Clean("/" + trackID)
		trackID = strings.TrimPrefix(trackID, "/")
		if trackID == "" || strings.Contains(trackID, "..") {
			http.Error(w, "invalid artwork id", http.StatusBadRequest)
			return
		}
		if resolve == nil {
			http.Error(w, "artwork not available", http.StatusNotFound)
			return
		}
		filePath, err := resolve(r, trackID)
		if err != nil {
			http.Error(w, "artwork not available", http.StatusNotFound)
			return
		}
		file, err := os.Open(filePath)
		if err != nil {
			http.Error(w, "artwork not available", http.StatusNotFound)
			return
		}
		defer file.Close()
		info, err := file.Stat()
		if err != nil || info.IsDir() {
			http.Error(w, "artwork not available", http.StatusNotFound)
			return
		}
		if ct := contentType(filePath); ct != "" {
			w.Header().Set("Content-Type", ct)
		}
		w.Header().Set("Cache-Control", "private, max-age=3600")
		http.ServeContent(w, r, info.Name(), info.ModTime(), file)
	})
}
