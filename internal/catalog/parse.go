package catalog

import (
	"strconv"
	"strings"

	"github.com/LuiisDev21/stefani/internal/domain"
)

// ParseCollection parses a browse response for an album, playlist or artist.
// discography is the optional MPAD response for an artist.
func ParseCollection(page any, discography any, rawID string) Collection {
	id := strings.TrimSpace(rawID)
	kind := "playlist"
	switch {
	case strings.HasPrefix(id, "UC"):
		kind = "artist"
	case strings.HasPrefix(id, "MPRE"):
		kind = "album"
	case strings.HasPrefix(id, "RD"):
		kind = "mix"
	}
	out := Collection{ID: id, Kind: kind, Tracks: []domain.Track{}, Shelves: []Shelf{}}
	if header := firstRenderer(page, "musicImmersiveHeaderRenderer"); header != nil {
		out.Title = strings.TrimSpace(runsText(header["title"]))
		out.Cover = thumbnail(header)
		out.Subtitle = "Artista"
	} else if header := firstRenderer(page, "musicResponsiveHeaderRenderer", "musicDetailHeaderRenderer"); header != nil {
		out.Title = strings.TrimSpace(runsText(header["title"]))
		out.Subtitle = strings.TrimSpace(runsJoin(header["subtitle"]))
		out.Meta = strings.TrimSpace(runsJoin(header["secondSubtitle"]))
		out.Cover = thumbnail(header)
		if run, ok := firstRun(header["straplineTextOne"]); ok {
			out.Artist, _ = run["text"].(string)
			out.Artist = strings.TrimSpace(out.Artist)
			out.ArtistID, _ = dig(run, "navigationEndpoint", "browseEndpoint", "browseId").(string)
		}
	}
	seen := map[string]bool{}
	for _, row := range collectPlaylistRows(page) {
		track, ok := playlistTrack(row)
		if !ok || track.ProviderID == "" || seen[track.ProviderID] {
			continue
		}
		if track.Artist == "" {
			track.Artist = out.Artist
		}
		if track.ArtworkURL == "" {
			track.ArtworkURL = out.Cover
		}
		seen[track.ProviderID] = true
		out.Tracks = append(out.Tracks, track)
	}
	if kind == "artist" {
		covered := map[string]bool{}
		for _, shelf := range ParseDiscography(discography) {
			covered[shelf.Title] = true
			out.Shelves = append(out.Shelves, shelf)
		}
		var shelves []map[string]any
		collectShelves(page, &shelves)
		for _, raw := range shelves {
			title := shelfTitle(raw)
			if title == "" || covered[title] {
				continue
			}
			items := shelfItems(raw)
			if len(items) < 2 {
				continue
			}
			out.Shelves = append(out.Shelves, Shelf{Title: title, Items: items})
		}
	}
	return out
}

// ParseDiscography parses the MPAD<channel> release grid into grouped shelves.
func ParseDiscography(doc any) []Shelf {
	if doc == nil {
		return nil
	}
	var grids []map[string]any
	var walk func(n any)
	walk = func(n any) {
		switch value := n.(type) {
		case map[string]any:
			if grid, ok := value["gridRenderer"].(map[string]any); ok {
				grids = append(grids, grid)
			}
			for _, child := range value {
				walk(child)
			}
		case []any:
			for _, child := range value {
				walk(child)
			}
		}
	}
	walk(doc)
	groups := map[string][]ShelfItem{}
	var order []string
	for _, grid := range grids {
		rows, _ := grid["items"].([]any)
		for _, raw := range rows {
			row, ok := dig(raw, "musicTwoRowItemRenderer").(map[string]any)
			if !ok {
				continue
			}
			item, ok := twoRowItem(row)
			if !ok {
				continue
			}
			name := releaseGroup(strings.TrimSpace(runsJoin(row["subtitle"])))
			if _, seen := groups[name]; !seen {
				order = append(order, name)
			}
			groups[name] = append(groups[name], item)
		}
	}
	out := make([]Shelf, 0, len(order))
	for _, name := range order {
		if len(groups[name]) == 0 {
			continue
		}
		out = append(out, Shelf{Title: name, Items: groups[name]})
	}
	return out
}

// ParseHome extracts the carousel shelves from an account home response.
func ParseHome(doc any) []Shelf {
	var shelves []map[string]any
	collectShelves(doc, &shelves)
	out := make([]Shelf, 0, len(shelves))
	seen := map[string]bool{}
	for _, raw := range shelves {
		title := shelfTitle(raw)
		items := shelfItems(raw)
		if title == "" || len(items) < 2 || seen[title] {
			continue
		}
		seen[title] = true
		out = append(out, Shelf{Title: title, Items: items})
	}
	return out
}

// ParseArtistSearch returns the best artist browse id from a general search.
func ParseArtistSearch(doc any, name string) (string, error) {
	type candidate struct {
		name string
		id   string
	}
	var found []candidate
	var walk func(n any)
	walk = func(n any) {
		switch value := n.(type) {
		case map[string]any:
			if id, ok := dig(value, "navigationEndpoint", "browseEndpoint", "browseId").(string); ok &&
				strings.HasPrefix(id, "UC") {
				pageType, _ := dig(value, "navigationEndpoint", "browseEndpoint",
					"browseEndpointContextSupportedConfigs", "browseEndpointContextMusicConfig", "pageType").(string)
				if strings.Contains(pageType, "ARTIST") {
					label := strings.TrimSpace(runsText(value["title"]))
					if label == "" {
						label = strings.TrimSpace(flexText(value, 0))
					}
					found = append(found, candidate{name: label, id: id})
				}
			}
			for _, child := range value {
				walk(child)
			}
		case []any:
			for _, child := range value {
				walk(child)
			}
		}
	}
	walk(doc)
	if len(found) == 0 {
		return "", ErrNotFound
	}
	lower := strings.ToLower(strings.TrimSpace(name))
	seen := map[string]bool{}
	var best string
	for _, item := range found {
		if seen[item.id] {
			continue
		}
		seen[item.id] = true
		if strings.ToLower(item.name) == lower {
			return item.id, nil
		}
		if best == "" {
			best = item.id
		}
	}
	if best == "" {
		return "", ErrNotFound
	}
	return best, nil
}

// --- parsing helpers shared by the public catalog and ytaccount ---

func firstRenderer(node any, names ...string) map[string]any {
	var found map[string]any
	var walk func(n any) bool
	walk = func(n any) bool {
		switch value := n.(type) {
		case map[string]any:
			for _, name := range names {
				if row, ok := value[name].(map[string]any); ok {
					found = row
					return true
				}
			}
			for _, child := range value {
				if walk(child) {
					return true
				}
			}
		case []any:
			for _, child := range value {
				if walk(child) {
					return true
				}
			}
		}
		return false
	}
	walk(node)
	return found
}

func firstRun(text any) (map[string]any, bool) {
	runs, _ := dig(text, "runs").([]any)
	if len(runs) == 0 {
		return nil, false
	}
	run, ok := runs[0].(map[string]any)
	return run, ok
}

func collectShelves(node any, out *[]map[string]any) {
	switch value := node.(type) {
	case map[string]any:
		for key, child := range value {
			if key == "musicCarouselShelfRenderer" {
				if shelf, ok := child.(map[string]any); ok {
					*out = append(*out, shelf)
				}
			}
			collectShelves(child, out)
		}
	case []any:
		for _, child := range value {
			collectShelves(child, out)
		}
	}
}

func shelfTitle(shelf map[string]any) string {
	header, _ := dig(shelf, "header", "musicCarouselShelfBasicHeaderRenderer").(map[string]any)
	if header == nil {
		return ""
	}
	return strings.TrimSpace(runsText(header["title"]))
}

func shelfItems(shelf map[string]any) []ShelfItem {
	contents, _ := shelf["contents"].([]any)
	items := make([]ShelfItem, 0, len(contents))
	for _, raw := range contents {
		if row, ok := dig(raw, "musicTwoRowItemRenderer").(map[string]any); ok {
			if item, ok := twoRowItem(row); ok {
				items = append(items, item)
			}
			continue
		}
		row, ok := dig(raw, "musicResponsiveListItemRenderer").(map[string]any)
		if !ok {
			continue
		}
		subtitle := strings.TrimSpace(rowText(row, 1))
		item := ShelfItem{
			Title:    strings.TrimSpace(flexText(row, 0)),
			Subtitle: shelfDisplay(subtitle),
			Artist:   shelfArtist(subtitle),
			Cover:    thumbnail(row),
		}
		item.VideoID, _ = dig(row, "flexColumns", 0, "musicResponsiveListItemFlexColumnRenderer",
			"text", "runs", 0, "navigationEndpoint", "watchEndpoint", "videoId").(string)
		item.ArtistID = artistFromRuns(dig(row, "flexColumns", 0, "musicResponsiveListItemFlexColumnRenderer", "text"))
		if item.Title == "" || item.Cover == "" || isLive(row) {
			continue
		}
		items = append(items, item)
	}
	return items
}

func twoRowItem(row map[string]any) (ShelfItem, bool) {
	subtitle := strings.TrimSpace(runsJoin(row["subtitle"]))
	item := ShelfItem{
		Title:    strings.TrimSpace(runsText(row["title"])),
		Subtitle: shelfDisplay(subtitle),
		Artist:   shelfArtist(subtitle),
		Cover:    thumbnail(row),
	}
	item.ArtworkCard = true
	item.VideoID, _ = dig(row, "navigationEndpoint", "watchEndpoint", "videoId").(string)
	if id, ok := dig(row, "navigationEndpoint", "watchEndpoint", "playlistId").(string); ok {
		if trimmed := strings.TrimPrefix(id, "VL"); !strings.HasPrefix(trimmed, "RD") {
			item.ListID = trimmed
		}
	}
	if id, ok := dig(row, "navigationEndpoint", "browseEndpoint", "browseId").(string); ok {
		if strings.HasPrefix(id, "MPRE") || strings.HasPrefix(id, "VL") {
			item.ListID = strings.TrimPrefix(id, "VL")
		}
	}
	item.ArtistID = artistFromRuns(row["subtitle"])
	if item.VideoID == "" && item.ListID == "" {
		return ShelfItem{}, false
	}
	if item.Title == "" || item.Cover == "" || isLive(row) {
		return ShelfItem{}, false
	}
	return item, true
}

func releaseGroup(subtitle string) string {
	kind := strings.TrimSpace(strings.SplitN(subtitle, " • ", 2)[0])
	switch {
	case strings.HasPrefix(kind, "Álbum"), strings.HasPrefix(kind, "Album"):
		return "Álbumes"
	case strings.Contains(kind, "Single"), strings.Contains(kind, "Sencillo"), kind == "EP", strings.HasPrefix(kind, "EP"):
		return "Singles y EPs"
	case kind == "":
		return "Otros lanzamientos"
	default:
		return kind
	}
}

func shelfKindLabel(label string) bool {
	switch strings.ToLower(strings.TrimSpace(label)) {
	case "canción", "cancion", "song", "álbum", "album", "ep", "sencillo", "single",
		"mix", "lista", "playlist", "vídeo", "video":
		return true
	}
	return false
}

func shelfArtist(subtitle string) string {
	parts := strings.SplitN(strings.TrimSpace(subtitle), " • ", 2)
	if len(parts) == 0 {
		return ""
	}
	if shelfKindLabel(parts[0]) {
		if len(parts) == 1 {
			return ""
		}
		rest := strings.SplitN(strings.TrimSpace(parts[1]), " • ", 2)[0]
		return strings.TrimSpace(rest)
	}
	return strings.TrimSpace(parts[0])
}

func shelfDisplay(subtitle string) string { return shelfArtist(subtitle) }

// ShelfArtist exposes the shelf subtitle cleaner to the account package.
func ShelfArtist(subtitle string) string { return shelfArtist(subtitle) }

// ShelfDisplay exposes the card subtitle cleaner to the account package.
func ShelfDisplay(subtitle string) string { return shelfDisplay(subtitle) }

// TwoRowItem exposes card parsing to the account package.
func TwoRowItem(row map[string]any) (ShelfItem, bool) { return twoRowItem(row) }

func isLive(row map[string]any) bool {
	badges, _ := row["subtitleBadges"].([]any)
	for _, raw := range badges {
		if _, ok := dig(raw, "liveBadgeRenderer").(map[string]any); ok {
			return true
		}
	}
	return false
}

func flexText(row map[string]any, index int) string {
	text, _ := dig(row, "flexColumns", index, "musicResponsiveListItemFlexColumnRenderer", "text").(map[string]any)
	if text == nil {
		return ""
	}
	return strings.SplitN(runsJoin(text), " • ", 2)[0]
}

func artistFromRuns(text any) string {
	run, ok := firstRun(text)
	if !ok {
		return ""
	}
	pageType, _ := dig(run, "navigationEndpoint", "browseEndpoint",
		"browseEndpointContextSupportedConfigs", "browseEndpointContextMusicConfig", "pageType").(string)
	if !strings.Contains(pageType, "ARTIST") {
		return ""
	}
	id, _ := dig(run, "navigationEndpoint", "browseEndpoint", "browseId").(string)
	return id
}

func collectPlaylistRows(node any) []map[string]any {
	var out []map[string]any
	var walk func(n any)
	walk = func(n any) {
		switch v := n.(type) {
		case map[string]any:
			if row, ok := v["musicResponsiveListItemRenderer"].(map[string]any); ok {
				out = append(out, row)
			}
			for _, child := range v {
				walk(child)
			}
		case []any:
			for _, child := range v {
				walk(child)
			}
		}
	}
	walk(node)
	return out
}

func playlistTrack(row map[string]any) (domain.Track, bool) {
	title := rowText(row, 0)
	if title == "" {
		return domain.Track{}, false
	}
	videoID, _ := dig(row, "playlistItemData", "videoId").(string)
	artist, album, duration := splitSubtitle(rowText(row, 1))
	if duration == 0 {
		duration = rowDuration(row)
	}
	track := domain.Track{
		Provider:   domain.ProviderYTMusic,
		ProviderID: videoID,
		Title:      title,
		Artist:     artist,
		Album:      album,
		DurationMs: duration,
		ArtworkURL: rowThumbnail(row),
	}
	if videoID != "" {
		track.ExternalURL = "https://music.youtube.com/watch?v=" + videoID
	}
	return track, true
}

func rowText(row map[string]any, column int) string {
	text, _ := dig(row, "flexColumns", column, "musicResponsiveListItemFlexColumnRenderer", "text").(map[string]any)
	return runsJoin(text)
}

func rowDuration(row map[string]any) int64 {
	text, _ := dig(row, "fixedColumns", 0, "musicResponsiveListItemFixedColumnRenderer", "text").(map[string]any)
	if ms, ok := parseClock(runsJoin(text)); ok {
		return ms
	}
	return 0
}

func thumbnail(row map[string]any) string {
	if url := thumbFrom(row, "thumbnailRenderer", "musicThumbnailRenderer", "thumbnail", "thumbnails"); url != "" {
		return url
	}
	return rowThumbnail(row)
}

func rowThumbnail(row map[string]any) string {
	return thumbFrom(row, "thumbnail", "musicThumbnailRenderer", "thumbnail", "thumbnails")
}

func thumbFrom(row map[string]any, path ...any) string {
	list, _ := dig(row, path...).([]any)
	if len(list) == 0 {
		return ""
	}
	last, _ := list[len(list)-1].(map[string]any)
	url, _ := last["url"].(string)
	return url
}

func splitSubtitle(subtitle string) (artist, album string, durationMs int64) {
	parts := strings.Split(subtitle, " • ")
	if len(parts) == 0 {
		return "", "", 0
	}
	if ms, ok := parseClock(parts[len(parts)-1]); ok {
		durationMs = ms
		parts = parts[:len(parts)-1]
	}
	if len(parts) > 0 {
		artist = strings.TrimSpace(parts[0])
	}
	if len(parts) > 1 {
		album = strings.TrimSpace(parts[1])
	}
	return artist, album, durationMs
}

func parseClock(text string) (int64, bool) {
	parts := strings.Split(strings.TrimSpace(text), ":")
	if len(parts) < 2 || len(parts) > 3 {
		return 0, false
	}
	var total int64
	for _, part := range parts {
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 {
			return 0, false
		}
		total = total*60 + int64(n)
	}
	return total * 1000, true
}

func dig(value any, path ...any) any {
	cur := value
	for _, step := range path {
		switch key := step.(type) {
		case string:
			m, ok := cur.(map[string]any)
			if !ok {
				return nil
			}
			cur = m[key]
		case int:
			s, ok := cur.([]any)
			if !ok || key >= len(s) {
				return nil
			}
			cur = s[key]
		}
	}
	return cur
}

func runsText(value any) string { return runsJoin(value) }

func runsJoin(value any) string {
	m, ok := value.(map[string]any)
	if !ok {
		return ""
	}
	runs, ok := m["runs"].([]any)
	if !ok {
		return ""
	}
	parts := make([]string, 0, len(runs))
	for _, run := range runs {
		if text, ok := run.(map[string]any)["text"].(string); ok {
			parts = append(parts, text)
		}
	}
	return strings.TrimSpace(strings.Join(parts, ""))
}
