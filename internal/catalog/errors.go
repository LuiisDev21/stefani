package catalog

import "errors"

// Errors the public catalog can return to the app layer.
var (
	ErrNotFound    = errors.New("no encontramos ese contenido en el catálogo público")
	ErrUnavailable = errors.New("el catálogo público no está disponible")
	ErrNotPublic   = errors.New("este contenido requiere una cuenta")
)
