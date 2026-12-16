package app

import (
	"github.com/LuiisDev21/stefani/internal/domain"
)

// AutoplayTracks returns similar songs to keep playing when the queue ends:
// YouTube Music's radio for the current track, or for the latest online track
// in the history when the seed has no radio. Seeds and repeats are left out so
// the queue never loops on itself and the result stays bounded by limit.
func (a *App) AutoplayTracks(trackID string, limit int) ([]TrackDTO, error) {
	if limit <= 0 || limit > 30 {
		limit = 20
	}
	if a.music == nil {
		return []TrackDTO{}, nil
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	seeds := make([]domain.Track, 0, 8)
	seenSeeds := map[string]bool{}
	addSeed := func(track domain.Track) {
		key := string(track.Provider) + "\x00" + track.ProviderID
		if track.ProviderID == "" || seenSeeds[key] {
			return
		}
		seenSeeds[key] = true
		seeds = append(seeds, track)
	}
	if seed, err := a.db.Track(ctx, trackID); err == nil {
		addSeed(seed)
	}
	if entries, err := a.db.History(ctx, 12); err == nil {
		for _, entry := range entries {
			if track, err := a.db.Track(ctx, entry.TrackID); err == nil {
				addSeed(track)
			}
		}
	}
	var radio []domain.Track
	for _, seed := range seeds {
		tracks, err := a.music.Radio(ctx, seed, limit)
		if err == nil && len(tracks) > 0 {
			radio = tracks
			break
		}
	}
	if len(radio) == 0 {
		return []TrackDTO{}, nil
	}
	out := make([]TrackDTO, 0, len(radio))
	seenOut := map[string]bool{}
	for _, track := range radio {
		key := string(track.Provider) + "\x00" + track.ProviderID
		if seenSeeds[key] || seenOut[key] {
			continue
		}
		seenOut[key] = true
		id, err := a.db.SaveTrack(ctx, track)
		if err != nil {
			continue
		}
		track.ID = id
		fav, inLibrary := a.db.IsFavorite(ctx, id)
		dto := a.trackDTO(track, inLibrary, fav)
		if !dto.Playable {
			continue
		}
		out = append(out, dto)
		if len(out) >= limit {
			break
		}
	}
	return out, nil
}
