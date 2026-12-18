package app

// AudioOutputDTO separates the system output from the application's session.
type AudioOutputDTO struct {
	Device        string `json:"device"`
	SessionKnown  bool   `json:"sessionKnown"`
	SessionVolume int    `json:"sessionVolume"`
	SessionMuted  bool   `json:"sessionMuted"`
}

func (a *App) AudioOutput() AudioOutputDTO { return readAudioOutput() }
