# Hoja de ruta

## Completado en el MVP

- [x] Proyecto Wails 3 con React 19, TypeScript estricto y Tailwind 4
- [x] SQLite con migraciones versionadas y repositorios probados
- [x] Importacion de audio local con metadatos y streaming con `Range`
- [x] Letras desde LRCLIB, archivo `.lrc` y sidecar junto al audio
- [x] Renderizador con resaltado progresivo por palabra y autoscroll respetuoso
- [x] Anotaciones de IA (IPA, aproximacion, traduccion) con validacion estricta
- [x] Cache de anotaciones y de letras
- [x] Velocidad de reproduccion 0.75x, 1x y 1.25x
- [x] Modo inmersivo
- [x] Ajustes de IA con clave en el almacen del sistema
- [x] Catalogo experimental de YouTube Music (busqueda e importacion)
- [x] Pruebas Go, Vitest y Playwright contra el backend real
- [x] CI con matriz Go, frontend y E2E

## Siguiente

- [ ] Revisar la ventana nativa en Linux y macOS con runners reales
- [ ] Notarizar la app de macOS (requiere cuenta de Apple; el instalador de
      Windows y el MSIX ya van firmados)
- [ ] Soporte TTML para letras que ya lo incluyen
- [ ] Alineacion forzada de audio para letras sin tiempos por palabra (Whisper
      local u otro metodo autorizado), marcada como estimada en la UI
- [ ] Perfil ligero/movil con el mismo `main.go` (Wails 3 lo permite)

## Ideas registradas, fuera de alcance

- Cuentas propias, suscripciones o pagos
- Reconocimiento de voz para puntuar pronunciacion
- Sincronizacion entre dispositivos
- Gamificacion compleja
- Descargas de audio de plataformas externas

Cualquier propuesta que implique descargar audio de terceros, evadir DRM o
reutilizar contenido sin licencia queda descartada por diseno.

## Completado despues del MVP inicial

- Reproduccion en linea de YouTube Music con `yt-dlp` y proxy `Range`.
- Persistencia de resultados remotos con id estable y deduplicacion por
  proveedor.
- Estado real del reproductor en linea en Ajustes y apagado forzado para CI.
- Letra cargada automaticamente al reproducir desde cualquier vista.
- Pronunciacion local (IPA + lectura ES) sin clave de IA.
- Fallback de busqueda de letras por titulo y metadatos de YouTube saneados.
- Desfase manual de la letra por cancion: se guarda en `track_offsets` y
  sobrevive a cerrar la app.
- "Acerca de esta cancion": Wikipedia (es/en) y Wikidata como fuentes, un
  resumen de la IA validado contra ellas, cache de 30 dias y, sin clave, el texto
  original de la fuente con su enlace.
- Cuenta de Google en una ventana del propio proceso: la sesion vive en el
  perfil del WebView y se lee de una copia del almacen de cookies.
- Releases para Windows, Linux y macOS con instalador NSIS, portable y
  actualizador que verifica el hash publicado antes de instalar.
- Paquete MSIX para la Microsoft Store construido y firmado en CI, con la misma
  identidad de publicador que el instalador.
- Firma del ejecutable, del instalador y del MSIX con el certificado del
  publicador, y lista `SHA256SUMS.txt` en cada release.

## Retirado

- La capa de aprendizaje: vista Aprendizaje, vocabulario, progreso de practica y
  repeticion de versos. La migracion `0002_player_only.sql` borro sus tablas y el
  catalogo de demostracion dejo de sembrarse en produccion. Ver ADR-021 en
  `docs/DECISIONS.md`.
