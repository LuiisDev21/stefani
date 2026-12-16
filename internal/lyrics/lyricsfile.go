package lyrics

import (
	"strconv"
	"strings"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// parseLyricsfile reads the simple YAML document LRCLIB returns in
// `lyricsfile`: metadata, a `lines:` list with text/start_ms/end_ms and an
// optional `words:` list with text/start_ms. Word ends are the next word's
// start (or the line end), which is what the karaoke renderer expects.
func parseLyricsfile(text string) ([]domain.Line, bool) {
	text = strings.ReplaceAll(text, "\r\n", "\n")
	lines := make([]domain.Line, 0, 32)
	inLines := false
	var cur *domain.Line
	inWords := false
	var curWord *domain.Word
	flushWord := func() {
		if cur != nil && curWord != nil {
			curWord.Text = strings.TrimSpace(curWord.Text)
			if curWord.Text != "" {
				cur.Words = append(cur.Words, *curWord)
			}
		}
		curWord = nil
	}
	flushLine := func() {
		flushWord()
		if cur == nil {
			return
		}
		cur.Text = strings.TrimSpace(cur.Text)
		if cur.Text != "" {
			for i := range cur.Words {
				w := &cur.Words[i]
				if w.EndMs <= w.StartMs {
					if i+1 < len(cur.Words) {
						w.EndMs = cur.Words[i+1].StartMs
					} else if cur.EndMs > w.StartMs {
						w.EndMs = cur.EndMs
					} else {
						w.EndMs = w.StartMs + 250
					}
				}
			}
			if cur.EndMs <= cur.StartMs {
				cur.EndMs = cur.StartMs + 3000
			}
			cur.Index = len(lines)
			lines = append(lines, *cur)
		}
		cur = nil
		inWords = false
	}
	for _, raw := range strings.Split(text, "\n") {
		raw = strings.TrimRight(raw, " \t")
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		indent := len(raw) - len(strings.TrimLeft(raw, " "))
		if indent == 0 {
			if trimmed == "lines:" {
				inLines = true
				continue
			}
			if inLines && !strings.HasPrefix(trimmed, "-") {
				flushLine()
				inLines = false
				continue
			}
		}
		if !inLines {
			continue
		}
		// Line item or word item: "- text: ..." at indent 0 (lines) or 2 (words).
		if strings.HasPrefix(trimmed, "- text:") {
			value := yamlScalar(strings.TrimSpace(strings.TrimPrefix(trimmed, "- text:")))
			if indent <= 0 || (cur == nil) {
				flushLine()
				cur = &domain.Line{Text: value}
				inWords = false
				continue
			}
			if inWords {
				flushWord()
				curWord = &domain.Word{Text: value, TimingSrc: "provider"}
				continue
			}
		}
		key, value, ok := strings.Cut(trimmed, ":")
		if !ok || cur == nil {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.TrimSpace(value)
		switch key {
		case "start_ms":
			if n, err := strconv.ParseInt(value, 10, 64); err == nil {
				if curWord != nil && inWords {
					curWord.StartMs = n
				} else {
					cur.StartMs = n
				}
			}
		case "end_ms":
			if n, err := strconv.ParseInt(value, 10, 64); err == nil {
				cur.EndMs = n
				if curWord != nil && inWords {
					curWord.EndMs = n
				}
			}
		case "words":
			inWords = true
		}
	}
	flushLine()
	if len(lines) == 0 {
		return nil, false
	}
	return lines, true
}

func yamlScalar(value string) string {
	if len(value) >= 2 && value[0] == '\'' && value[len(value)-1] == '\'' {
		return strings.ReplaceAll(value[1:len(value)-1], "''", "'")
	}
	if len(value) >= 2 && value[0] == '"' && value[len(value)-1] == '"' {
		if unquoted, err := strconv.Unquote(value); err == nil {
			return unquoted
		}
		return value[1 : len(value)-1]
	}
	return value
}
