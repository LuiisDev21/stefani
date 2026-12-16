package about

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// newJSONServer answers the Wikidata endpoints: the handler receives the query
// values and returns the body. It is only used by the client tests.
func newJSONServer(t *testing.T, body func(query map[string]string) string) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		query := map[string]string{}
		for key, list := range r.URL.Query() {
			if len(list) > 0 {
				query[key] = list[0]
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(body(query)))
	}))
	t.Cleanup(srv.Close)
	return srv
}

// fixtureClaimsJSON and fixtureLabelsJSON are the two answers the Wikidata
// client needs for Q769491 (Angels): its claims, and the labels of the items
// those claims point at.
const fixtureClaimsJSON = `{"entities":{"Q769491":{"claims":{` +
	`"P577":[{"mainsnak":{"snaktype":"value","datavalue":{"type":"time","value":{"time":"+1997-12-01T00:00:00Z","precision":11}}}}],` +
	`"P136":[{"mainsnak":{"snaktype":"value","datavalue":{"type":"wikibase-entityid","value":{"id":"Q202287"}}}}],` +
	`"P264":[{"mainsnak":{"snaktype":"value","datavalue":{"type":"wikibase-entityid","value":{"id":"Q12345"}}}}],` +
	`"P86":[{"mainsnak":{"snaktype":"value","datavalue":{"type":"wikibase-entityid","value":{"id":"Q67890"}}}}],` +
	`"P676":[{"mainsnak":{"snaktype":"novalue"}}]` +
	`}}}}`

const fixtureLabelsJSON = `{"entities":{` +
	`"Q202287":{"labels":{"es":{"value":"pop rock"}}},` +
	`"Q12345":{"labels":{"en":{"value":"Chrysalis"}}},` +
	`"Q67890":{"labels":{"es":{"value":"Guy Chambers"}}}}}`

// summaryFor is the fixture the Wikipedia client and the service tests share:
// the two Angels leads and the artist page, each in its language.
func summaryFor(lang, title string) (string, bool) {
	switch lang + "|" + title {
	case "es|Angels (canción de Robbie Williams)":
		return `{"type":"standard","title":"Angels (canción de Robbie Williams)","description":"canción de Robbie Williams","extract":"«Angels» es una power ballad escrita por Robbie Williams y Guy Chambers, versionada después por varios artistas.","wikibase_item":"Q769491","content_urls":{"desktop":{"page":"https://es.wikipedia.org/wiki/Angels_(canci%C3%B3n_de_Robbie_Williams)"}}}`, true
	case "en|Angels (Robbie Williams song)":
		return `{"type":"standard","title":"Angels (Robbie Williams song)","description":"1997 single by Robbie Williams","extract":"Angels is a song by the English singer Robbie Williams, released on 1 December 1997 by Chrysalis.","wikibase_item":"Q769491","content_urls":{"desktop":{"page":"https://en.wikipedia.org/wiki/Angels_(Robbie_Williams_song)"}}}`, true
	case "es|Robbie Williams":
		return `{"type":"standard","title":"Robbie Williams","description":"cantante británico","extract":"Robert Peter Williams es un cantante y compositor británico, exintegrante de Take That.","wikibase_item":"Q47138","content_urls":{"desktop":{"page":"https://es.wikipedia.org/wiki/Robbie_Williams"}}}`, true
	case "en|Robbie Williams":
		return `{"type":"standard","title":"Robbie Williams","description":"English singer","extract":"Robert Peter Williams is an English singer and songwriter.","wikibase_item":"Q47138","content_urls":{"desktop":{"page":"https://en.wikipedia.org/wiki/Robbie_Williams"}}}`, true
	case "es|Thin Song (canción)":
		return `{"type":"standard","title":"Thin Song (canción)","description":"sencillo de The Band","extract":"Thin Song es un sencillo de la banda The Band.","content_urls":{"desktop":{"page":"https://es.wikipedia.org/wiki/Thin_Song"}}}`, true
	case "en|Thin Song (English song)":
		return `{"type":"standard","title":"Thin Song (English song)","description":"single by The Band","extract":"Thin Song is a single by The Band.","content_urls":{"desktop":{"page":"https://en.wikipedia.org/wiki/Thin_Song_(English_song)"}}}`, true
	}
	return "", false
}

// searchFor is the fixture for the search endpoint: it decides by the words in
// the query, the way a real search would.
func searchFor(lang, query string) string {
	q := fold(query)
	switch {
	case strings.Contains(q, "angels"):
		if lang == "es" {
			return `{"query":{"search":[{"title":"Angels (canción de Robbie Williams)","snippet":"«Angels» es una power ballad"}]}}`
		}
		return `{"query":{"search":[{"title":"Angels (Robbie Williams song)","snippet":"Angels is a song"}]}}`
	case strings.Contains(q, "thin"):
		if lang == "es" {
			return `{"query":{"search":[{"title":"Thin Song (canción)","snippet":"Thin Song es un sencillo"}]}}`
		}
		return `{"query":{"search":[{"title":"Thin Song (English song)","snippet":"Thin Song is a single"}]}}`
	case strings.Contains(q, "robbie williams"):
		return `{"query":{"search":[{"title":"Robbie Williams","snippet":"Robert Peter Williams"}]}}`
	}
	return `{"query":{"search":[]}}`
}
