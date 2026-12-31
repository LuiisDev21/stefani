# Bug Assessment: Las descargas offline no permiten adelantar con la barra de progreso

- **Slug**: offline-download-seek-reset
- **Created**: 2026-12-31
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

> encontre un bug las canciones descargadas que se estan reproduciendo no se pueden adelantar con la barra de progreso, vuelven a iniciar de nuevo

## Symptom

Al reproducir una canción descargada y mover la barra de progreso hacia adelante, la reproducción no salta a la nueva posición: vuelve a empezar desde el inicio. Ocurre en la ruta de reproducción local de Android; el reproductor de escritorio usa el servidor de medios con soporte de `Range` y no pasa por el puente de assets de Android.

## Reproduction

1. En Android, descargar una canción (por ejemplo, `Paper` de An2) y abrir Biblioteca > Descargas.
2. Pulsar Reproducir y dejar avanzar la pista unos segundos.
3. Arrastrar la barra de progreso hacia la mitad o hacia adelante.
4. Observar que el tiempo vuelve a 0 y la canción reinicia en lugar de continuar desde la posición elegida.

[NEEDS CLARIFICATION: confirmar si el reporte es en Android; si también ocurre en escritorio, revisar la ruta de `PlayerBar`/`media.StreamHandler` porque el puente de assets no se usa allí.]

## Suspected Code Paths

- `build/android/app/src/main/java/com/wails/app/MainActivity.java:282-293` — el branch `/media/` llama a `bridge.serveAsset`, recibe el archivo completo como `byte[]` y devuelve un `WebResourceResponse` `200 OK` sin `Accept-Ranges`, sin `Content-Range`, sin `Content-Length` y sin leer el header `Range` de la petición.
- `build/android/app/src/main/java/com/wails/app/MainActivity.java:498-560` — `serveCaptureFile` ya implementa respuestas `206 Partial Content` con `Content-Range`, `Content-Length` y `LimitedInputStream`; es el patrón que falta en `/media/`.
- `platform_android.go:90-95` — `androidMediaServer()` devuelve `false`; el comentario confirma que el puente actual usa reproducción con buffer completo hasta que exista el puente de streaming.
- `frontend/src/stores/playerStore.ts:462-484` — en Android el elemento `<audio>` carga directamente `track.audioUrl` (`/media/<id>`), sin URL de loopback con `Range`.
- `frontend/src/stores/playerStore.ts:626-637` — `seekMs` asigna `el.currentTime = clamped / 1000`; si el recurso no es seekable, Chromium ignora o reinicia la posición y el `timeupdate` devuelve el reloj a 0.
- `internal/app/app.go:945-948` — para pistas locales con `AudioPath`, `ResolvePlaybackURL` devuelve `mediaURL(trackID)` si existe o `/media/<id>`; en Android `mediaURL` es nil.
- `internal/media/stream.go:99-103` — en escritorio el handler usa `http.ServeContent`, que responde `Range`/`206`; por eso la misma función no se rompe allí.

## Root Cause Hypothesis

**Confianza: alta.** El puente de assets de Android sirve `/media/` como un único `200 OK` con el archivo completo en memoria, sin anunciar `Accept-Ranges` ni responder a `Range`. Un `HTMLAudioElement` sobre ese recurso no tiene rangos seekables; al asignar `currentTime` el WebView no puede reposicionar el decodificador y la reproducción vuelve al inicio. El servidor de loopback con `Range` está desactivado en Android (`androidMediaServer() == false`), así que las descargas locales usan el mismo camino que la reproducción local tradicional y quedan afectadas.

## Proposed Remediation

**Preferred**: dar soporte de `Range` al branch `/media/` de `MainActivity.shouldInterceptRequest`. Reutilizar el patrón de `serveCaptureFile` (o extraer un helper común) para:

- Leer `Range` de `request.getRequestHeaders()`.
- Responder `206 Partial Content` con `Content-Range: bytes start-end/length`, `Content-Length`, `Accept-Ranges: bytes`, `Content-Type` (usar `sniffAudioMime(audio)`), `Cache-Control: no-store` y CORS; devolver `new ByteArrayInputStream(audio, (int) start, (int) count)`.
- Sin `Range`, responder `200 OK` con `Accept-Ranges: bytes` y `Content-Length`.
- Soportar `bytes=start-`, `bytes=start-end` y rangos inválidos con `416 Range Not Satisfiable`; manejar `HEAD`.
- Mantener el `byte[]` actual mientras no exista el puente de streaming; el cambio funcional es la semántica HTTP, no el almacenamiento.

**Alternativas**:
- Activar `androidMediaServer()` para usar el servidor de loopback con `Range` en dispositivos reales; en TinyDroid el WebView del host no alcanza el loopback del guest, así que no resuelve el entorno donde se reproduce el bug.
- Servir el archivo local mediante un `PathHandler`/stream de archivo con `RandomAccessFile` en vez de `byte[]`; evita cargar el archivo completo en memoria, pero requiere exponer la ruta local al puente nativo y es un cambio mayor.

**Files likely to change**:
- `build/android/app/src/main/java/com/wails/app/MainActivity.java`
- `build/android/app/src/main/java/com/wails/app/WailsBridge.java` (solo si se elige exponer la ruta local en vez de `byte[]`)

**Tests to add or update**:
- Prueba de que una petición `GET /media/<id>` con `Range: bytes=100-199` devuelve `206`, `Content-Range` correcto, `Content-Length: 100` y exactamente esos bytes.
- Prueba de que sin `Range` devuelve `200` con `Accept-Ranges: bytes` y `Content-Length`.
- Prueba de que un rango fuera de límites devuelve `416` y que `HEAD` no devuelve cuerpo.
- Validación manual/Android: reproducir una descarga, mover la barra a la mitad y comprobar que el tiempo se mantiene en el destino y no vuelve a 0; repetir con pausa/reanudación.

## Risks & Considerations

- `bridge.serveAsset` sigue cargando el archivo completo en memoria para cada petición; el soporte de `Range` mejora el seek, pero no elimina el costo de memoria en pistas grandes. El streaming real desde archivo queda como mejora posterior.
- El offset y el conteo de `ByteArrayInputStream` usan `int`; aceptable para audio típico, pero conviene validar el tamaño antes de convertir.
- No cambiar el comportamiento de escritorio: `internal/media/stream.go` ya sirve `Range` con `http.ServeContent` y sus pruebas existentes deben seguir pasando.
- El branch `/media/` también sirve pistas locales importadas y demo; la corrección beneficia a todas, pero hay que verificar que el MIME sniffing y los headers CORS no rompan la reproducción en línea de Android.
- Si el usuario confirmó el bug también en escritorio, esta hipótesis no cubre ese caso y habría que revisar `playerStore.seekMs`/`PlayerProgress` antes de implementar.

## Open Questions

- [NEEDS CLARIFICATION: ¿el bug ocurre solo en Android/TinyDroid o también en la app de escritorio?]
- [NEEDS CLARIFICATION: ¿la barra se mueve y vuelve a 0, o el tirador ni siquiera acepta la nueva posición?]
