# yt-dlp.exe

El binario que viaja dentro de la aplicación. Está aquí para que una instalación
nueva pueda resolver audio sin Python, sin `PATH` y sin conexión en el primer
arranque: en un equipo limpio no hay nada instalado y la app no puede pedirle al
usuario que prepare el terreno.

| | |
|---|---|
| Versión | `2026.12.06` |
| Origen | <https://github.com/yt-dlp/yt-dlp/releases/tag/2026.12.06> (`yt-dlp.exe`) |
| Tamaño | 23 634 477 bytes |
| SHA-256 | `ac8abef2…` (comprobado al descargar) |
| Licencia | Unlicense (dominio público) |

## Cómo se usa

`internal/music/bundle_windows.go` lo embebe con `go:embed` y
`internal/music/bundle.go` lo escribe en la carpeta de datos de la app la primera
vez (`%APPDATA%\stefani\bin\yt-dlp.exe`, o bajo `STEFANI_HOME`). A partir de ahí
manda esa copia, que es la que reemplaza el botón **Actualizar** de Ajustes.

El archivo se escribe en `.part` y se renombra al final: si algo se corta, no
queda un binario a medias que falle más tarde con un error confuso.

## Cómo se actualiza

1. Descarga el `.exe` del release nuevo.
2. Sustituye el archivo y cambia `bundledYtDlpVersion` en `bundle_windows.go`.
3. `go test ./internal/music/` y compila; el binario crece ~23 MB.

Conviene hacerlo cada pocos meses: YouTube cambia y una versión vieja deja de
resolver formatos. Los usuarios que ya tengan la app pueden adelantarse con el
botón **Actualizar**, que baja la última desde GitHub.

## Aviso que no es un problema

yt-dlp avisa `No supported JavaScript runtime could be found` cuando no hay
`deno`, `node` ni `bun` en el equipo. Comprobado con cinco videos distintos: la
URL de audio se resuelve igual. No se embebe un runtime JS porque son más de
100 MB y el aviso no bloquea la reproducción.
