//go:build !windows || server

package app

func readAudioOutput() AudioOutputDTO { return AudioOutputDTO{} }
