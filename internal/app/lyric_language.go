package app

import (
	"strings"
	"unicode"

	"github.com/LuiisDev21/stefani/internal/domain"
)

var spanishMarkers = lyricWordSet("aunque contigo conmigo quiero quieres siempre nunca noche mundo alguien nadie cuando donde desde hasta estás estoy estuvo ahora corazón canción después también tengo tienes pueda puedo puedes porque búsqueda quedarme quedarte apenas sólo mismo ojos tantas hemos vuestro nuestra llévame vámonos cielo sueño sueños desear silencio extraño volver volveré casa amor lejos entre mientras sabes sé siento vuelta contigo tuyo lado labios veces")
var spanishGlue = lyricWordSet("el la los las del una unos unas eso esa esas esos aquello aquel aquí allá ahí tus sus mis tu yo tú muy más ni sin pero te me se que qué para por en un y")
var otherLanguageMarkers = lyricWordSet("the you your they this that with from would could should will what when where there and then have into was were don't ain't can't away not never always it's i'm are meu minha você vocês não são ainda sinto nosso vocês também embora pois mas muito onde hoje tudo coração nós coração uma les des nous vous suis parce dans avec mais quand coeur alors eux gli sono anche non della questo sono delle così")

func lyricWordSet(words string) map[string]bool {
	set := make(map[string]bool)
	for _, word := range strings.Fields(words) {
		set[word] = true
	}
	return set
}

// lyricSourceLanguage recognises Spanish advertised by the provider. When
// metadata is absent or an older importer defaulted to English, require
// several independent Spanish words plus sentence markers. Ambiguous snippets
// and mixed-language lyrics keep their existing reading and translation.
func lyricSourceLanguage(doc domain.Lyrics) string {
	language := strings.ToLower(strings.TrimSpace(doc.Language))
	primary := strings.SplitN(strings.ReplaceAll(language, "_", "-"), "-", 2)[0]
	if primary == "es" || primary == "spa" || primary == "spanish" || primary == "español" {
		return "es"
	}
	found := make(map[string]bool)
	wordCount := 0
	for _, line := range doc.Lines {
		for _, word := range strings.FieldsFunc(strings.ToLower(line.Text), func(r rune) bool {
			return !unicode.IsLetter(r) && r != '\''
		}) {
			found[strings.Trim(word, "'")] = true
			wordCount++
			if wordCount >= 1200 {
				break
			}
		}
		if wordCount >= 1200 {
			break
		}
	}
	strong, glue, other := 0, 0, 0
	for word := range found {
		if spanishMarkers[word] {
			strong++
		}
		if spanishGlue[word] {
			glue++
		}
		if otherLanguageMarkers[word] {
			other++
		}
	}
	if strong >= 3 && glue >= 3 && strong >= other*2+2 {
		return "es"
	}
	return language
}
