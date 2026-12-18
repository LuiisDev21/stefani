package app

import (
	"testing"

	"github.com/LuiisDev21/stefani/internal/domain"
)

func TestLyricSourceLanguageSpanish(t *testing.T) {
	for _, tc := range []struct{ description, hint, text, want string }{
		{"tag from provider", "es-MX", "Hola", "es"},
		{"legacy import default", "en", "Cuando llegue la noche, quiero estar contigo. Sé que también puedo volver a tus ojos, aunque estemos lejos.", "es"},
		{"Portuguese sounds similar", "", "Ainda não sei onde você está. Quero tanto estar com você, meu coração é teu, pois tudo fica aqui.", ""},
		{"English", "en", "When the lights go out, I will always find my way home. This is where you will find me.", "en"},
		{"bilingual", "", "Cuando llegue la noche, quiero estar contigo y volver a tus ojos. I would follow you anywhere when the lights are gone, you know that I will never leave.", ""},
		{"too short to classify", "", "la la la, luna", ""},
	} {
		t.Run(tc.description, func(t *testing.T) {
			got := lyricSourceLanguage(domain.Lyrics{Language: tc.hint, Lines: []domain.Line{{Text: tc.text}}})
			if got != tc.want {
				t.Fatalf("got %q, want %q", got, tc.want)
			}
		})
	}
}
