package about

import (
	"html"
	"regexp"
	"strings"
	"unicode"
)

var accentReplacer = strings.NewReplacer(
	"á", "a", "à", "a", "ä", "a", "â", "a", "ã", "a",
	"é", "e", "è", "e", "ë", "e", "ê", "e",
	"í", "i", "ì", "i", "ï", "i", "î", "i",
	"ó", "o", "ò", "o", "ö", "o", "ô", "o", "õ", "o",
	"ú", "u", "ù", "u", "ü", "u", "û", "u",
	"ñ", "n", "ç", "c", "ý", "y", "ÿ", "y",
	"š", "s", "ž", "z", "č", "c", "ć", "c", "ł", "l", "ø", "o", "å", "a",
	"æ", "ae", "œ", "oe",
)

// fold lowercases and strips accents so a track title and an article name can
// be compared without caring about case or spelling. Anything that is not a
// letter or a digit becomes a single space.
func fold(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = accentReplacer.Replace(s)
	var b strings.Builder
	lastSpace := false
	for _, r := range s {
		switch {
		case (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9'):
			b.WriteRune(r)
			lastSpace = false
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
			lastSpace = false
		default:
			if !lastSpace && b.Len() > 0 {
				b.WriteByte(' ')
				lastSpace = true
			}
		}
	}
	return strings.TrimSpace(b.String())
}

func containsString(list []string, value string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}

func containsAny(s string, words []string) bool {
	for _, word := range words {
		if strings.Contains(s, word) {
			return true
		}
	}
	return false
}

// plainText turns a tiny HTML fragment from a source page into one readable
// line: line breaks become spaces, tags are removed and entities are decoded.
func plainText(raw string) string {
	raw = strings.ReplaceAll(raw, "\r", " ")
	raw = strings.ReplaceAll(raw, "\n", " ")
	raw = tagRE.ReplaceAllString(raw, " ")
	return strings.Join(strings.Fields(html.UnescapeString(raw)), " ")
}

// lead returns at most n runes of s, trimmed. It is the only truncation this
// package uses, so a long article never bloats a prompt or the cache.
func lead(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= n {
		return string(r)
	}
	return strings.TrimSpace(string(r[:n]))
}

func uniqueStrings(values []string) []string {
	out := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value != "" && !containsString(out, value) {
			out = append(out, value)
		}
	}
	return out
}

func limitFacts(facts []Fact, n int) []Fact {
	if len(facts) <= n {
		return facts
	}
	return facts[:n]
}

var (
	qualifierRE = regexp.MustCompile(`\s*[\(\[][^)\]]*[\)\]]`)
	featRE      = regexp.MustCompile(`(?i)\s+(feat\.?|ft\.?|featuring)\s+.*$`)
)
