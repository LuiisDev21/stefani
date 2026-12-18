package app

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"image/jpeg"
	"strings"
)

// Store only a bounded, decodable JPEG already cropped by the client.
func validatePlaylistArtwork(artwork string) error {
	if artwork == "" {
		return nil
	}
	const prefix = "data:image/jpeg;base64,"
	encoded, ok := strings.CutPrefix(artwork, prefix)
	if !ok || len(encoded) > base64.StdEncoding.EncodedLen(256*1024) {
		return fmt.Errorf("la portada debe ser una imagen JPEG de hasta 256 KB")
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(data) > 256*1024 {
		return fmt.Errorf("la portada no es válida")
	}
	config, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width < 1 || config.Width != config.Height || config.Width > 512 {
		return fmt.Errorf("la portada debe ser cuadrada y de hasta 512 píxeles")
	}
	if _, err := jpeg.Decode(bytes.NewReader(data)); err != nil {
		return fmt.Errorf("no se pudo leer la imagen de portada")
	}
	return nil
}
