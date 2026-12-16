package about

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

// Wikidata reads the structured claims of an item.
type Wikidata struct {
	http  *http.Client
	agent string
	base  string
	gate  *gate
}

func NewWikidata(client *http.Client, agent string) *Wikidata {
	return &Wikidata{
		http:  client,
		agent: agent,
		base:  "https://www.wikidata.org",
		gate:  &gate{gap: 500 * time.Millisecond},
	}
}

type wdProperty struct {
	ID    string
	Label string
}

// wdProperties is the closed set of claims that become chips, in display
// order. Anything else an item carries is ignored on purpose.
var wdProperties = []wdProperty{
	{"P577", "Publicada"},
	{"P136", "Género"},
	{"P264", "Sello"},
	{"P86", "Compositor"},
	{"P676", "Letrista"},
	{"P162", "Productor"},
	{"P361", "Álbum"},
}

type wdClaim struct {
	MainSnak struct {
		SnakType  string `json:"snaktype"`
		DataValue *struct {
			Type  string          `json:"type"`
			Value json.RawMessage `json:"value"`
		} `json:"datavalue"`
	} `json:"mainsnak"`
}

// wdValue is either a literal (the year of a time, already formatted) or a
// reference to another item whose label is resolved in a second request.
type wdValue struct {
	text string
	id   string
}

type wdClaimsPayload struct {
	Entities map[string]struct {
		Claims map[string][]wdClaim `json:"claims"`
	} `json:"entities"`
}

type wdLabelsPayload struct {
	Entities map[string]struct {
		Labels map[string]struct {
			Value string `json:"value"`
		} `json:"labels"`
	} `json:"entities"`
}

// Facts reads the claims listed in wdProperties and turns them into chips with
// labels in Spanish (English when there is no Spanish label). A property with
// no value is simply skipped: most songs carry only a handful.
func (w *Wikidata) Facts(ctx context.Context, qid string) ([]Fact, error) {
	var payload wdClaimsPayload
	if err := w.get(ctx, url.Values{
		"action": {"wbgetentities"}, "ids": {qid}, "props": {"claims"},
		"format": {"json"}, "formatversion": {"2"},
	}, &payload); err != nil {
		return nil, err
	}
	item, ok := payload.Entities[qid]
	if !ok {
		return nil, nil
	}
	needed := map[string]bool{}
	raw := claimValues(item.Claims, needed)
	return buildFacts(raw, w.labelsFor(ctx, needed)), nil
}

// claimValues walks the closed set of properties and turns each snak into a
// literal or an entity reference whose label is fetched later. It records the
// referenced items so the second request asks only for those.
func claimValues(claims map[string][]wdClaim, needed map[string]bool) map[string][]wdValue {
	raw := map[string][]wdValue{}
	for _, prop := range wdProperties {
		for _, claim := range claims[prop.ID] {
			snak := claim.MainSnak
			if snak.SnakType != "value" || snak.DataValue == nil {
				continue
			}
			switch snak.DataValue.Type {
			case "wikibase-entityid":
				var ref struct {
					ID string `json:"id"`
				}
				if json.Unmarshal(snak.DataValue.Value, &ref) == nil && strings.HasPrefix(ref.ID, "Q") {
					raw[prop.ID] = append(raw[prop.ID], wdValue{id: ref.ID})
					needed[ref.ID] = true
				}
			case "time":
				var tv struct {
					Time string `json:"time"`
				}
				if json.Unmarshal(snak.DataValue.Value, &tv) == nil {
					if year := timeYear(tv.Time); year != "" {
						raw[prop.ID] = append(raw[prop.ID], wdValue{text: year})
					}
				}
			}
		}
	}
	return raw
}

// labelsFor resolves the referenced items in one batch request. A missing
// label only costs a chip; it never fails the lookup.
func (w *Wikidata) labelsFor(ctx context.Context, needed map[string]bool) map[string]string {
	labels := map[string]string{}
	if len(needed) == 0 {
		return labels
	}
	ids := make([]string, 0, len(needed))
	for id := range needed {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	var payload wdLabelsPayload
	if err := w.get(ctx, url.Values{
		"action": {"wbgetentities"}, "ids": {strings.Join(ids, "|")}, "props": {"labels"},
		"languages": {"es|en"}, "format": {"json"}, "formatversion": {"2"},
	}, &payload); err != nil {
		return labels
	}
	for id, entry := range payload.Entities {
		if v, ok := entry.Labels["es"]; ok && v.Value != "" {
			labels[id] = v.Value
			continue
		}
		if v, ok := entry.Labels["en"]; ok && v.Value != "" {
			labels[id] = v.Value
		}
	}
	return labels
}

// buildFacts walks the properties in display order, keeps at most two names
// per property, and drops the ones that came out empty.
func buildFacts(raw map[string][]wdValue, labels map[string]string) []Fact {
	facts := make([]Fact, 0, len(wdProperties))
	for _, prop := range wdProperties {
		names := make([]string, 0, 2)
		for _, v := range raw[prop.ID] {
			name := v.text
			if v.id != "" {
				name = labels[v.id]
			}
			if name == "" || containsString(names, name) {
				continue
			}
			names = append(names, name)
			if len(names) == 2 {
				break
			}
		}
		if len(names) > 0 {
			facts = append(facts, Fact{Label: prop.Label, Value: strings.Join(names, ", ")})
		}
	}
	return facts
}

func (w *Wikidata) get(ctx context.Context, values url.Values, out any) error {
	if err := w.gate.wait(ctx); err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, w.base+"/w/api.php?"+values.Encode(), nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", w.agent)
	req.Header.Set("Accept", "application/json")
	res, err := w.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("wikidata HTTP %d", res.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return err
	}
	if err := json.Unmarshal(body, out); err != nil {
		return fmt.Errorf("decode wikidata: %w", err)
	}
	return nil
}

// timeYear turns "+1997-12-01T00:00:00Z" into "1997". The chip only orients,
// so the precision of the claim (a year, a decade) is not represented.
func timeYear(value string) string {
	value = strings.TrimPrefix(value, "+")
	if len(value) < 4 {
		return ""
	}
	year := value[:4]
	for _, r := range year {
		if r < '0' || r > '9' {
			return ""
		}
	}
	return year
}
