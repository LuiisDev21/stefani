package app

func (a *App) TrackPlaylistIDs(trackID string) ([]string, error) {
	ctx, cancel := a.opCtx()
	defer cancel()
	return a.db.TrackPlaylistIDs(ctx, trackID)
}
func (a *App) SetTrackPlaylist(playlistID, trackID string, member bool) error {
	ctx, cancel := a.opCtx()
	defer cancel()
	var err error
	if member {
		err = a.db.AddToPlaylistUnique(ctx, playlistID, trackID)
	} else {
		err = a.db.RemoveTrackFromPlaylist(ctx, playlistID, trackID)
	}
	if err != nil {
		return err
	}
	a.emit("playlist:changed", playlistID)
	return nil
}
