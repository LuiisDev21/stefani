package ytaccount

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/secret"
)

const sessionKey = "ytaccount.session"

type sessionCookie struct {
	Name   string `json:"name"`
	Value  string `json:"value"`
	Domain string `json:"domain"`
	Path   string `json:"path"`
	Secure bool   `json:"secure"`
}

type sessionDocument struct {
	Cookies []sessionCookie `json:"cookies"`
}

// NewWithStore builds a client whose session comes from an injected secure
// store instead of a WebView2 profile. Android uses this path; desktop keeps
// New(profiles...) unchanged.
func NewWithStore(store secret.Store) *Client {
	c := &Client{
		http:         &http.Client{Timeout: 30 * time.Second},
		origin:       origin,
		webURL:       origin + "/",
		sessionStore: store,
	}
	c.cookies = func() ([]cookie, error) {
		if store == nil {
			return nil, ErrNotSignedIn
		}
		raw, err := store.Get(sessionKey)
		if errors.Is(err, secret.ErrNotFound) {
			return nil, ErrNotSignedIn
		}
		if err != nil {
			return nil, fmt.Errorf("%w: %v", ErrUnavailable, err)
		}
		var doc sessionDocument
		if err := json.Unmarshal([]byte(raw), &doc); err != nil {
			return nil, fmt.Errorf("%w: sesión ilegible", ErrUnavailable)
		}
		rows := make([]cookie, 0, len(doc.Cookies))
		for _, item := range doc.Cookies {
			name := strings.TrimSpace(item.Name)
			if name == "" || item.Value == "" {
				continue
			}
			host := strings.TrimSpace(item.Domain)
			if host == "" {
				host = ".youtube.com"
			}
			path := strings.TrimSpace(item.Path)
			if path == "" {
				path = "/"
			}
			rows = append(rows, cookie{name: name, value: item.Value, host: host, path: path, secure: item.Secure})
		}
		if len(rows) == 0 {
			return nil, ErrNotSignedIn
		}
		return rows, nil
	}
	return c
}

// ClearSession removes the injected Android session. It is a no-op for the
// WebView2 profile client, whose logout is handled by the desktop helper.
func (c *Client) ClearSession() error {
	if c.sessionStore == nil {
		return nil
	}
	return c.sessionStore.Delete(sessionKey)
}
