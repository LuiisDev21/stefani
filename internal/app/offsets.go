package app

// maxTrackOffsetMs is the range the panel offers. The service enforces it too:
// a hand-written request or a stale build must not store something the lyric
// engine would only have to clamp on the way out.
const maxTrackOffsetMs = 3000

// TrackOffset returns the manual lyric offset saved for a track, in
// milliseconds. Zero means the track was never corrected.
func (a *App) TrackOffset(trackID string) (int64, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.db.TrackOffset(ctx, trackID)
}

// SaveTrackOffset stores the manual lyric offset for a track. Zero clears it,
// which is what the panel's Restablecer sends.
func (a *App) SaveTrackOffset(trackID string, offsetMs int64) error {
	if offsetMs > maxTrackOffsetMs {
		offsetMs = maxTrackOffsetMs
	}
	if offsetMs < -maxTrackOffsetMs {
		offsetMs = -maxTrackOffsetMs
	}
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.db.SetTrackOffset(ctx, trackID, offsetMs)
}
