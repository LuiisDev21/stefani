package lyrics

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// Source IDs match frontend/src/lib/lyricSources.ts. The provider name stays
// the short canonical one (lrclib, unison, blyrics, ...); the source ID adds
// the format bucket used by Ajustes > Fuentes de letras.
var defaultLyricSources = []string{
	"blyrics-syllable", "unison-syllable", "bini-syllable",
	"unison-word", "portato-word", "netease-word",
	"blyrics-line", "unison-line", "bini-line", "lrclib-line", "legato-line", "netease-line",
	"synced-original-line",
	"unison-plain", "lrclib-plain", "netease-plain", "youtube-music-plain",
}

type sourceDoc struct {
	sourceID string
	provider string
	lines    []domain.Line
	lang     string
	license  string
	detail   string
}

// SourceClient queries the public lyric services (lyrics stream, Unison and
// NetEase). LRCLib stays in the existing client.
type SourceClient struct {
	http       *http.Client
	streamURL  string
	unisonURL  string
	neteaseURL string
}

// NewSourceClient builds the public lyric-source client.
func NewSourceClient(timeout time.Duration) *SourceClient {
	if timeout <= 0 {
		timeout = 12 * time.Second
	}
	return &SourceClient{
		http:       &http.Client{Timeout: timeout},
		streamURL:  "https://ytm-rs-lyrics.grapedjuice.workers.dev/v2/lyrics",
		unisonURL:  "https://unison.betterlyrics.org/lyrics",
		neteaseURL: "https://music.163.com",
	}
}

func (c *SourceClient) getJSON(ctx context.Context, url string, headers map[string]string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("status %d", resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(out)
}

// --- source order helpers -------------------------------------------------

func sourceProvider(id string) string {
	switch {
	case strings.HasPrefix(id, "blyrics-"):
		return "blyrics"
	case strings.HasPrefix(id, "bini-"):
		return "bini"
	case strings.HasPrefix(id, "unison-"):
		return "unison"
	case strings.HasPrefix(id, "portato-"):
		return "portato"
	case strings.HasPrefix(id, "legato-"):
		return "legato"
	case strings.HasPrefix(id, "lrclib-"):
		return "lrclib"
	case strings.HasPrefix(id, "netease-"):
		return "netease"
	case strings.HasPrefix(id, "synced-original-"):
		return "original"
	case strings.HasPrefix(id, "youtube-music-"):
		return "youtube"
	}
	return ""
}

func isStreamSource(id string) bool {
	switch id {
	case "blyrics-syllable", "blyrics-line", "bini-syllable", "bini-line", "portato-word", "legato-line":
		return true
	}
	return false
}

func hasAnyWords(lines []domain.Line) bool {
	for _, line := range lines {
		if len(line.Words) > 0 {
			return true
		}
	}
	return false
}

func timedLines(lines []domain.Line) []domain.Line {
	out := make([]domain.Line, 0, len(lines))
	for _, line := range lines {
		if strings.TrimSpace(line.Text) == "" && len(line.Words) == 0 {
			continue
		}
		line.Index = len(out)
		out = append(out, line)
	}
	return out
}

func syncOf(lines []domain.Line) domain.SyncLevel {
	if len(lines) == 0 {
		return domain.SyncUnsynced
	}
	timed, words := false, false
	for _, line := range lines {
		if line.StartMs > 0 || len(line.Words) > 0 {
			timed = true
		}
		if len(line.Words) > 0 {
			words = true
		}
	}
	if words {
		return domain.SyncWord
	}
	if timed {
		return domain.SyncLine
	}
	return domain.SyncUnsynced
}

func lineFromParsed(p Parsed) []domain.Line {
	out := make([]domain.Line, 0, len(p.Lines))
	out = append(out, p.Lines...)
	return timedLines(out)
}

// --- stream: Better Lyrics, BiniLyrics, QQ Music, KuGou ------------------

func (c *SourceClient) streamDocs(ctx context.Context, track domain.Track) map[string][]sourceDoc {
	out := map[string][]sourceDoc{}
	form := url.Values{}
	if track.ProviderID != "" {
		form.Set("videoId", track.ProviderID)
	}
	if v := strings.TrimSpace(cleanTitle(track.Title)); v != "" {
		form.Set("song", v)
	}
	if v := strings.TrimSpace(cleanArtist(track.Artist)); v != "" {
		form.Set("artist", v)
	}
	if track.DurationMs > 0 {
		form.Set("duration", strconv.Itoa(int(track.DurationMs/1000)))
	}
	if v := strings.TrimSpace(track.Album); v != "" {
		form.Set("album", v)
	}
	form.Set("alwaysFetchMetadata", "false")
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.streamURL, strings.NewReader(form.Encode()))
	if err != nil {
		return out
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", "STEFANI/1.0 (desktop lyrics client)")
	resp, err := c.http.Do(req)
	if err != nil {
		return out
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return out
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return out
	}
	add := func(doc sourceDoc) {
		if len(doc.lines) == 0 {
			return
		}
		out[doc.sourceID] = append(out[doc.sourceID], doc)
	}
	for _, block := range strings.Split(strings.ReplaceAll(string(body), "\r\n", "\n"), "\n\n") {
		event := ""
		var data strings.Builder
		for _, line := range strings.Split(block, "\n") {
			if strings.HasPrefix(line, "event:") {
				event = strings.TrimSpace(strings.TrimPrefix(line, "event:"))
			} else if strings.HasPrefix(line, "data:") {
				data.WriteString(strings.TrimSpace(strings.TrimPrefix(line, "data:")))
			}
		}
		if event != "provider" || data.Len() == 0 {
			continue
		}
		var ev struct {
			Provider string                     `json:"provider"`
			Results  map[string]json.RawMessage `json:"results"`
		}
		if json.Unmarshal([]byte(data.String()), &ev) != nil {
			continue
		}
		switch ev.Provider {
		case "golyrics":
			raw := rawString(ev.Results["lyrics"])
			var nested struct {
				TTML string `json:"ttml"`
			}
			if json.Unmarshal([]byte(raw), &nested) == nil && nested.TTML != "" {
				raw = nested.TTML
			}
			lines := parseTTML(raw)
			if len(lines) == 0 {
				continue
			}
			id := "blyrics-line"
			if hasAnyWords(lines) {
				id = "blyrics-syllable"
			}
			add(sourceDoc{sourceID: id, provider: "blyrics", lines: lines, license: "Better Lyrics (public lyrics stream)"})
		case "binimum":
			raw := rawString(ev.Results["lyrics"])
			lines := parseTTML(raw)
			if len(lines) == 0 {
				continue
			}
			id := "bini-line"
			if hasAnyWords(lines) {
				id = "bini-syllable"
			}
			add(sourceDoc{sourceID: id, provider: "bini", lines: lines, license: "BiniLyrics (public lyrics stream)"})
		case "qq":
			raw := rawString(ev.Results["lyrics"])
			var nested struct {
				Lyrics string `json:"lyrics"`
			}
			if json.Unmarshal([]byte(raw), &nested) == nil && nested.Lyrics != "" {
				raw = nested.Lyrics
			}
			lines := parseQRC(raw, track.DurationMs)
			if len(lines) == 0 {
				continue
			}
			add(sourceDoc{sourceID: "portato-word", provider: "portato", lines: lines, license: "QQ Music (public lyrics stream)"})
		case "kugou":
			raw := rawString(ev.Results["lyrics"])
			var nested struct {
				Lyrics string `json:"lyrics"`
			}
			if json.Unmarshal([]byte(raw), &nested) == nil && nested.Lyrics != "" {
				raw = nested.Lyrics
			}
			lines := timedLines(Parse(raw).Lines)
			if len(lines) == 0 {
				continue
			}
			add(sourceDoc{sourceID: "legato-line", provider: "legato", lines: lines, license: "KuGou (public lyrics stream)"})
		}
	}
	return out
}

func rawString(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	return string(raw)
}

// --- Unison ---------------------------------------------------------------

func (c *SourceClient) unisonDocs(ctx context.Context, track domain.Track) map[string][]sourceDoc {
	out := map[string][]sourceDoc{}
	q := url.Values{}
	q.Set("v", track.ProviderID)
	q.Set("song", cleanTitle(track.Title))
	q.Set("artist", cleanArtist(track.Artist))
	if track.DurationMs > 0 {
		q.Set("duration", strconv.Itoa(int(track.DurationMs/1000)))
	}
	if v := strings.TrimSpace(track.Album); v != "" {
		q.Set("album", v)
	}
	var resp struct {
		Data struct {
			Format   string `json:"format"`
			Lyrics   string `json:"lyrics"`
			SyncType string `json:"syncType"`
			Language string `json:"language"`
		} `json:"data"`
	}
	if err := c.getJSON(ctx, c.unisonURL+"?"+q.Encode(), map[string]string{"User-Agent": "STEFANI/1.0"}, &resp); err != nil {
		return out
	}
	body := resp.Data.Lyrics
	if strings.TrimSpace(body) == "" {
		return out
	}
	doc := sourceDoc{provider: "unison", lang: resp.Data.Language, license: "Unison (public lyrics API)"}
	switch strings.ToLower(resp.Data.Format) {
	case "ttml":
		lines := parseTTML(body)
		if len(lines) == 0 {
			return out
		}
		doc.sourceID = "unison-line"
		if hasAnyWords(lines) {
			doc.sourceID = "unison-syllable"
		}
		doc.lines = lines
	case "lrc":
		parsed := Parse(body)
		lines := timedLines(parsed.Lines)
		if len(lines) == 0 {
			return out
		}
		doc.sourceID = "unison-line"
		if hasAnyWords(lines) && strings.EqualFold(resp.Data.SyncType, "richsync") {
			doc.sourceID = "unison-word"
		}
		doc.lines = lines
	case "plain":
		parsed := Parse(body)
		lines := timedLines(parsed.Lines)
		if len(lines) == 0 {
			return out
		}
		doc.sourceID = "unison-plain"
		doc.lines = lines
	}
	if doc.sourceID != "" {
		out[doc.sourceID] = append(out[doc.sourceID], doc)
	}
	return out
}

// --- NetEase Cloud Music --------------------------------------------------

type neteaseSong struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	DT   int64  `json:"dt"`
	AR   []struct {
		Name string `json:"name"`
	} `json:"ar"`
}

func (c *SourceClient) neteaseDocs(ctx context.Context, track domain.Track) map[string][]sourceDoc {
	out := map[string][]sourceDoc{}
	title := cleanTitle(track.Title)
	artist := cleanArtist(track.Artist)
	if title == "" || artist == "" {
		return out
	}
	q := url.Values{}
	q.Set("s", strings.TrimSpace(title+" "+artist))
	q.Set("type", "1")
	q.Set("limit", "10")
	headers := map[string]string{"User-Agent": "Mozilla/5.0", "Referer": c.neteaseURL}
	var search struct {
		Result struct {
			Songs []neteaseSong `json:"songs"`
		} `json:"result"`
	}
	if err := c.getJSON(ctx, c.neteaseURL+"/api/cloudsearch/pc?"+q.Encode(), headers, &search); err != nil {
		return out
	}
	bestID, bestScore := int64(0), 0.0
	for _, song := range search.Result.Songs {
		name := strings.ToLower(song.Name)
		score := 0.0
		if name == strings.ToLower(title) {
			score += 4
		} else if strings.Contains(name, strings.ToLower(title)) || strings.Contains(strings.ToLower(title), name) {
			score += 2
		}
		for _, a := range song.AR {
			an := strings.ToLower(a.Name)
			at := strings.ToLower(artist)
			if an == at {
				score += 3
			} else if strings.Contains(an, at) || strings.Contains(at, an) {
				score += 1.5
			}
		}
		if track.DurationMs > 0 && song.DT > 0 {
			diff := float64(song.DT-track.DurationMs) / 1000
			if diff < 0 {
				diff = -diff
			}
			switch {
			case diff <= 2:
				score += 2
			case diff <= 5:
				score += 1
			case diff > 15:
				score -= 3
			}
		}
		if score > bestScore {
			bestScore, bestID = score, song.ID
		}
	}
	if bestID == 0 || bestScore < 2 {
		return out
	}
	lq := url.Values{}
	lq.Set("id", strconv.FormatInt(bestID, 10))
	lq.Set("lv", "-1")
	lq.Set("tv", "-1")
	lq.Set("rv", "-1")
	lq.Set("yv", "-1")
	var payload struct {
		LRC struct {
			Lyric string `json:"lyric"`
		} `json:"lrc"`
		YRC struct {
			Lyric string `json:"lyric"`
		} `json:"yrc"`
	}
	if err := c.getJSON(ctx, c.neteaseURL+"/api/song/lyric/v1?"+lq.Encode(), headers, &payload); err != nil {
		return out
	}
	if lines := parseYRC(payload.YRC.Lyric); len(lines) > 0 {
		out["netease-word"] = append(out["netease-word"], sourceDoc{sourceID: "netease-word", provider: "netease", lines: lines, license: "NetEase Cloud Music (public API)"})
	}
	lrc := stripCreditLines(payload.LRC.Lyric)
	if lines := timedLines(Parse(lrc).Lines); len(lines) > 0 {
		id := "netease-line"
		if syncOf(lines) == domain.SyncUnsynced {
			id = "netease-plain"
		}
		doc := sourceDoc{sourceID: id, provider: "netease", lines: lines, license: "NetEase Cloud Music (public API)"}
		out[id] = append(out[id], doc)
	}
	return out
}

func stripCreditLines(text string) string {
	var keep []string
	for _, line := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "{") || strings.HasPrefix(trimmed, "}") {
			continue
		}
		keep = append(keep, line)
	}
	return strings.Join(keep, "\n")
}

// --- TTML -----------------------------------------------------------------

var ttmlAttrTime = regexp.MustCompile(`^\s*(\d+(?:\.\d+)?)(ms|s|m|h)\s*$`)

func ttmlTime(value string) int64 {
	value = strings.TrimSpace(value)
	if value == "" {
		return 0
	}
	if m := ttmlAttrTime.FindStringSubmatch(value); m != nil {
		f, _ := strconv.ParseFloat(m[1], 64)
		switch m[2] {
		case "ms":
			return int64(f)
		case "s":
			return int64(f * 1000)
		case "m":
			return int64(f * 60000)
		case "h":
			return int64(f * 3600000)
		}
	}
	parts := strings.Split(value, ":")
	secs := 0.0
	for _, p := range parts {
		f, err := strconv.ParseFloat(p, 64)
		if err != nil {
			return 0
		}
		secs = secs*60 + f
	}
	return int64(secs * 1000)
}

type ttmlWord struct {
	text       string
	start, end int64
}

// parseTTML turns an Apple-style TTML document into timed lines (and words when
// spans carry begin/end). It tolerates missing namespaces and stray DTDs.
func parseTTML(raw string) []domain.Line {
	raw = strings.ReplaceAll(raw, `\"`, `"`)
	dec := xml.NewDecoder(strings.NewReader(raw))
	dec.Strict = false
	var lines []domain.Line
	var cur *domain.Line
	var words []ttmlWord
	var wordText strings.Builder
	var wordStart, wordEnd int64
	inWord := false
	textBuf := strings.Builder{}
	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "p":
				start, end := int64(0), int64(0)
				for _, a := range t.Attr {
					if a.Name.Local == "begin" {
						start = ttmlTime(a.Value)
					} else if a.Name.Local == "end" {
						end = ttmlTime(a.Value)
					}
				}
				cur = &domain.Line{StartMs: start, EndMs: end}
				words = nil
				textBuf.Reset()
				inWord = false
			case "span":
				if cur != nil {
					if inWord {
						flushTTMLWord(&words, &wordText, wordStart, wordEnd)
					}
					inWord = true
					wordText.Reset()
					wordStart, wordEnd = 0, 0
					for _, a := range t.Attr {
						if a.Name.Local == "begin" {
							wordStart = ttmlTime(a.Value)
						} else if a.Name.Local == "end" {
							wordEnd = ttmlTime(a.Value)
						}
					}
				}
			case "br":
				if cur != nil {
					textBuf.WriteByte(' ')
				}
			}
		case xml.CharData:
			if cur != nil {
				s := string(t)
				textBuf.WriteString(s)
				if inWord {
					wordText.WriteString(s)
				}
			}
		case xml.EndElement:
			if t.Name.Local == "span" && cur != nil && inWord {
				flushTTMLWord(&words, &wordText, wordStart, wordEnd)
				inWord = false
			} else if t.Name.Local == "p" && cur != nil {
				cur.Text = normalizeSpaces(textBuf.String())
				if len(words) > 0 {
					cur.Words = make([]domain.Word, 0, len(words))
					for i, w := range words {
						text := normalizeSpaces(w.text)
						if text == "" {
							continue
						}
						end := w.end
						if end <= w.start {
							if i+1 < len(words) && words[i+1].start > w.start {
								end = words[i+1].start
							} else if cur.EndMs > w.start {
								end = cur.EndMs
							} else {
								end = w.start + 300
							}
						}
						cur.Words = append(cur.Words, domain.Word{Text: text, StartMs: w.start, EndMs: end, TimingSrc: "provider"})
					}
				}
				if cur.Text != "" {
					lines = append(lines, *cur)
				}
				cur = nil
			}
		}
	}
	lines = timedLines(lines)
	for i := range lines {
		if lines[i].EndMs <= lines[i].StartMs {
			if i+1 < len(lines) {
				lines[i].EndMs = lines[i+1].StartMs
			} else {
				lines[i].EndMs = lines[i].StartMs + 4000
			}
		}
	}
	return lines
}

func flushTTMLWord(words *[]ttmlWord, buf *strings.Builder, start, end int64) {
	text := normalizeSpaces(buf.String())
	if text != "" && start > 0 {
		*words = append(*words, ttmlWord{text: text, start: start, end: end})
	}
	buf.Reset()
}

func normalizeSpaces(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

// --- QRC (QQ Music Portato) ----------------------------------------------

func qrcContent(text string) string {
	if i := strings.Index(text, `LyricContent="`); i >= 0 {
		rest := text[i+len(`LyricContent="`):]
		if j := strings.Index(rest, `"`); j >= 0 {
			return html.UnescapeString(rest[:j])
		}
	}
	return html.UnescapeString(text)
}

func parseQRC(text string, songMs int64) []domain.Line {
	content := qrcContent(text)
	var lines []domain.Line
	for _, raw := range strings.Split(strings.ReplaceAll(content, "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(raw)
		if line == "" || strings.HasPrefix(line, "[ti:") || strings.HasPrefix(line, "[ar:") ||
			strings.HasPrefix(line, "[al:") || strings.HasPrefix(line, "[by:") || strings.HasPrefix(line, "[offset:") {
			continue
		}
		if !strings.HasPrefix(line, "[") {
			continue
		}
		close := strings.Index(line, "]")
		if close < 0 {
			continue
		}
		head := strings.Split(line[1:close], ",")
		if len(head) < 2 {
			continue
		}
		start, err1 := strconv.ParseInt(strings.TrimSpace(head[0]), 10, 64)
		dur, err2 := strconv.ParseInt(strings.TrimSpace(head[1]), 10, 64)
		if err1 != nil || err2 != nil {
			continue
		}
		rest := line[close+1:]
		var words []domain.Word
		pos := 0
		chunkStart := 0
		for pos < len(rest) {
			open := strings.IndexByte(rest[pos:], '(')
			if open < 0 {
				break
			}
			open += pos
			closing := strings.IndexByte(rest[open:], ')')
			if closing < 0 {
				break
			}
			closing += open
			parts := strings.Split(rest[open+1:closing], ",")
			if len(parts) < 2 {
				pos = open + 1
				continue
			}
			ws, e1 := strconv.ParseInt(strings.TrimSpace(parts[0]), 10, 64)
			wd, e2 := strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
			if e1 != nil || e2 != nil {
				pos = open + 1
				continue
			}
			chunk := rest[chunkStart:open]
			appendTimedWords(&words, chunk, ws, wd)
			pos = closing + 1
			chunkStart = pos
		}
		if chunkStart < len(rest) {
			appendTimedWords(&words, rest[chunkStart:], start+max64(dur-10, 0), 10)
		}
		textLine := joinWordTexts(words)
		if textLine == "" || isCreditText(textLine) {
			continue
		}
		lineEnd := start + dur
		if dur <= 0 {
			lineEnd = start + 4000
		}
		if len(words) == 0 {
			words = []domain.Word{{Text: textLine, StartMs: start, EndMs: lineEnd, TimingSrc: "provider"}}
		}
		lines = append(lines, domain.Line{Text: textLine, StartMs: start, EndMs: lineEnd, Words: words})
	}
	lines = timedLines(lines)
	for i := range lines {
		if lines[i].EndMs <= lines[i].StartMs {
			if i+1 < len(lines) {
				lines[i].EndMs = lines[i+1].StartMs
			} else if songMs > lines[i].StartMs {
				lines[i].EndMs = songMs
			} else {
				lines[i].EndMs = lines[i].StartMs + 4000
			}
		}
	}
	return lines
}

func appendTimedWords(words *[]domain.Word, chunk string, start, dur int64) {
	fields := strings.Fields(chunk)
	if len(fields) == 0 || start < 0 {
		return
	}
	step := dur / int64(len(fields))
	if step <= 0 {
		step = 250
	}
	for i, f := range fields {
		ws := start + int64(i)*step
		we := ws + step
		*words = append(*words, domain.Word{Text: f, StartMs: ws, EndMs: we, TimingSrc: "provider"})
	}
}

func joinWordTexts(words []domain.Word) string {
	parts := make([]string, 0, len(words))
	for _, w := range words {
		if t := strings.TrimSpace(w.Text); t != "" {
			parts = append(parts, t)
		}
	}
	return strings.Join(parts, " ")
}

// --- YRC (NetEase word timing) -------------------------------------------

func parseYRC(text string) []domain.Line {
	if strings.TrimSpace(text) == "" {
		return nil
	}
	var lines []domain.Line
	for _, raw := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(raw)
		if !strings.HasPrefix(line, "[") || strings.HasPrefix(line, "{") {
			continue
		}
		close := strings.Index(line, "]")
		if close < 0 {
			continue
		}
		head := strings.Split(line[1:close], ",")
		if len(head) < 2 {
			continue
		}
		start, e1 := strconv.ParseInt(strings.TrimSpace(head[0]), 10, 64)
		dur, e2 := strconv.ParseInt(strings.TrimSpace(head[1]), 10, 64)
		if e1 != nil || e2 != nil {
			continue
		}
		rest := line[close+1:]
		var words []domain.Word
		pos := 0
		for pos < len(rest) {
			open := strings.IndexByte(rest[pos:], '(')
			if open < 0 {
				break
			}
			open += pos
			closing := strings.IndexByte(rest[open:], ')')
			if closing < 0 {
				break
			}
			closing += open
			parts := strings.Split(rest[open+1:closing], ",")
			if len(parts) < 2 {
				pos = open + 1
				continue
			}
			ws, e1 := strconv.ParseInt(strings.TrimSpace(parts[0]), 10, 64)
			wd, e2 := strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
			if e1 != nil || e2 != nil {
				pos = open + 1
				continue
			}
			nextOpen := len(rest)
			if k := strings.IndexByte(rest[closing+1:], '('); k >= 0 {
				nextOpen = closing + 1 + k
			}
			chunk := rest[closing+1 : nextOpen]
			appendTimedWords(&words, chunk, ws, wd)
			pos = nextOpen
		}
		textLine := joinWordTexts(words)
		if textLine == "" || isCreditText(textLine) {
			continue
		}
		lineEnd := start + dur
		if dur <= 0 {
			lineEnd = start + 4000
		}
		if len(words) == 0 {
			words = []domain.Word{{Text: textLine, StartMs: start, EndMs: lineEnd, TimingSrc: "provider"}}
		}
		lines = append(lines, domain.Line{Text: textLine, StartMs: start, EndMs: lineEnd, Words: words})
	}
	return timedLines(lines)
}

func isCreditText(text string) bool {
	lower := strings.ToLower(strings.TrimSpace(text))
	for _, marker := range []string{"lyrics by", "composed by", "produced by", "producer:", "written by", "作词", "作曲", "编曲", "制作人"} {
		if strings.Contains(lower, marker) {
			return true
		}
	}
	return false
}

func max64(a, b int64) int64 {
	if a > b {
		return a
	}
	return b
}

func readerToString(r io.Reader) string {
	var buf bytes.Buffer
	_, _ = io.Copy(&buf, r)
	return buf.String()
}
