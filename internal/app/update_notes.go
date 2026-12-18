package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/brand"
)

const (
	releaseTagPage    = "https://github.com/LuiisDev21/stefani/releases/tag/"
	releaseNotesFile  = "NOTAS-DE-VERSION.md"
	releaseNotesLimit = 64 << 10
)

var (
	stableReleaseTag     = regexp.MustCompile("^v[0-9]+\\.[0-9]+\\.[0-9]+$")
	releaseNotesAssetURL = releasesDownload
	releaseNotesAPIURL   = "https://api.github.com/repos/LuiisDev21/stefani/releases/tags/"
	releaseNotesHTTP     = &http.Client{Timeout: 5 * time.Second}
)

func releaseNotes(client *http.Client, tag string) string {
	if !stableReleaseTag.MatchString(tag) {
		return ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
	defer cancel()

	// The tagged notes file also works when GitHub's anonymous API is rate limited.
	if raw := fetchReleaseNotes(ctx, client, releaseNotesAssetURL+tag+"/"+releaseNotesFile, "text/plain", releaseNotesLimit); len(raw) != 0 {
		if body := strings.TrimSpace(string(raw)); body != "" {
			return body
		}
	}
	// Releases made before the notes file still carry the GitHub release body.
	raw := fetchReleaseNotes(ctx, client, releaseNotesAPIURL+tag, "application/vnd.github+json", 2<<20)
	var doc struct {
		Tag        string `json:"tag_name"`
		Body       string `json:"body"`
		Draft      bool   `json:"draft"`
		Prerelease bool   `json:"prerelease"`
	}
	if json.Unmarshal(raw, &doc) != nil || doc.Tag != tag || doc.Draft || doc.Prerelease || len(doc.Body) > releaseNotesLimit {
		return ""
	}
	return strings.TrimSpace(doc.Body)
}

func fetchReleaseNotes(ctx context.Context, client *http.Client, url, accept string, limit int64) []byte {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil
	}
	req.Header.Set("User-Agent", brand.Name)
	req.Header.Set("Accept", accept)
	resp, err := client.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil || int64(len(data)) > limit {
		return nil
	}
	return data
}
