# Research: Descargas offline de canciones

## Decisión 1: reutilizar el resolvedor de reproducción existente

- **Decisión**: la descarga obtiene la URL de audio por la misma ruta que la reproducción en línea (`resolvePlaybackStream` en `internal/app`, apoyado en `music.YtDlp.Resolve`/`Recover`). Se conserva la selección de grabación de estudio y la validación de hosts.
- **Razón**: el proyecto ya resuelve audio en escritorio con InnerTube y `yt-dlp` de respaldo, y en Android con InnerTube; duplicar esa lógica crearía dos comportamientos distintos para la misma canción y expondría cookies o URLs firmadas en otro lugar. `music.IsAllowedStreamHost` ya limita los hosts a `*.googlevideo.com`.
- **Alternativas consideradas**: invocar `yt-dlp -o` directamente (solo escritorio, duplica el manejo de cookies y no existe en Android); usar solo InnerTube (perdería el respaldo de escritorio); aceptar URLs arbitrarias del usuario (fuera de alcance y riesgo de SSRF).

## Decisión 2: guardar el audio original sin recodificar

- **Decisión**: se guardan los bytes que entrega la fuente y la extensión se deriva del `Content-Type`/URL; el reproductor local existente ya reconoce `.m4a`, `.webm`, `.ogg`, `.opus`, `.mp3`, etc.
- **Razón**: evita una dependencia de codificación, conserva la calidad y funciona igual en escritorio y Android. El reproductor sirve archivos locales por `/media/<id>` con `Range` y ya tiene MIME para `.webm` y `.opus`.
- **Alternativas consideradas**: convertir a MP3 (requiere un codificador nuevo y baja la calidad; fuera de alcance de la spec); remuxar con `yt-dlp` (solo escritorio; no disponible en Android); guardar solo en memoria (no sirve para offline).

## Decisión 3: SQLite + archivos, reutilizando `tracks.audio_path`

- **Decisión**: una migración nueva (`0006_offline_downloads.sql`) crea `downloads` y `download_batches`; al completar, `tracks.audio_path` apunta al archivo final. La pista conserva su identidad de proveedor y sus listas.
- **Razón**: SQLite ya es la fuente de verdad local, tiene migraciones versionadas y transacciones; reutilizar `audio_path` hace que `Playable`, `ResolveAudioSource`, `ResolvePlaybackURL` y el reproductor local funcionen sin una segunda ruta de reproducción. Un índice JSON separado perdería consultas, estados y recuperación atómica.
- **Alternativas consideradas**: crear una pista `local` duplicada (rompe listas, favoritos y letras asociadas); guardar todo en JSON (sin transacciones ni migraciones); añadir columnas de descarga a `tracks` (mezcla catálogo con estado de trabajo y complica la cola).

## Decisión 4: archivo parcial atómico con reanudación por rangos

- **Decisión**: escribir `<archivo>.part` en la carpeta de destino; reanudar con `Range` si el servidor responde 206; renombrar al final; ante 403/410 refrescar la URL y reintentar; borrar el parcial al cancelar o ante un fallo definitivo.
- **Razón**: una descarga interrumpida nunca debe parecer completa ni corromper el archivo final. Los servidores de audio del catálogo aceptan rangos (el reproductor ya los usa); el refresco de URL ya existe en el proxy de medios.
- **Alternativas consideradas**: escribir directo al archivo final (deja archivos corruptos); descargar todo en memoria (consumo excesivo); reintentar siempre desde cero (pierde progreso en conexiones lentas).

## Decisión 5: portada lateral y letra en la caché existente

- **Decisión**: guardar la portada como archivo lateral en `<downloads>/artwork/` y servirla por `/artwork/<trackID>`; obtener la letra con el servicio existente al completar (mejor esfuerzo) para que quede en las tablas de letras.
- **Razón**: no hay escritor de etiquetas en las dependencias actuales y añadir uno violaría la regla de justificar dependencias nuevas; la letra ya se cachea en SQLite y el reproductor la consulta por `trackID`. Un archivo lateral es simple, inspeccionable y se borra con la descarga.
- **Alternativas consideradas**: incrustar portada/letra en el audio (requiere dependencia de escritura y más casos de error); usar solo URLs remotas (fallan sin red); devolver la portada en base64 en el DTO (pesado y duplicado).

## Decisión 6: carpeta de escritorio configurable sin mover lo existente

- **Decisión**: `config.Downloads.Folder` guarda la carpeta para descargas nuevas; vacío usa `Music/STEFANI`. Cambiar la carpeta no mueve archivos existentes; el registro conserva el `file_path` de cada descarga. La ruta se valida como absoluta, creable y escribible.
- **Razón**: es la respuesta aceptada en la clarificación de la spec; evita migraciones de archivos grandes y fallos por unidades desconectadas. En Android no hay selector: la raíz privada de la app es la única ubicación.
- **Alternativas consideradas**: mover todas las descargas al cambiar de carpeta (descartada por la respuesta A); guardar siempre en datos de la app en escritorio (difícil de encontrar para el usuario).

## Decisión 7: pausa/reanudación en Android sin servicio persistente

- **Decisión**: exponer `SetDownloadsForeground(bool)` y llamarlo desde `visibilitychange` en el frontend; al pasar a segundo plano se pausan los trabajos y al volver se reanudan desde el `.part`. Si TinyDroid muestra que el evento no llega, se conecta el mismo método al ciclo de vida nativo existente. La cola sobrevive reinicios y se reconcilia al arrancar.
- **Razón**: la spec excluye un servicio persistente en esta iteración y TinyDroid solo mantiene una app a la vez; pausar/reanudar evita descargas corruptas y cumple el requisito sin WorkManager ni permisos adicionales.
- **Alternativas consideradas**: WorkManager o servicio en primer plano (fuera de alcance; más superficie Android y notificación); no pausar (puede matar el proceso y dejar parciales).

## Decisión 8: acciones en componentes existentes y vista de descargas en Biblioteca

- **Decisión**: `DownloadButton` en `TrackRow`/`MobileTrackList` y cabeceras de colección/lista; `DownloadsView` accesible desde Biblioteca; sección Descargas en Ajustes; store dedicado con evento `downloads:changed`.
- **Razón**: evita añadir una pestaña nueva a la navegación móvil de cinco elementos y mantiene el diseño minimalista; el usuario encuentra las descargas donde ya busca su música. El evento evita polling y mantiene la UI sincronizada.
- **Alternativas consideradas**: pestaña principal nueva (sobrecarga móvil); ventana separada (no encaja con Wails actual); solo desde Ajustes (poco descubrible).

## Decisión 9: límites de seguridad y cumplimiento

- **Decisión**: solo pistas en línea reproducibles; audio, nunca video; hosts validados y redirecciones limitadas; nombres saneados y rutas confinadas a la raíz; sin cookies, URLs firmadas ni credenciales en logs/DB; sin DRM, redistribución ni cuenta nueva; actualizar `LICENSES.md`, `STORE.md`, `README.md` y documentación de plataforma al implementar.
- **Razón**: mantiene la constitución v2.0.0 y la promesa de uso personal; evita que una URL o ruta manipulada se convierta en lectura/escritura arbitraria.
- **Alternativas consideradas**: permitir URL manual (SSRF y fuera de alcance); guardar URLs firmadas para reanudar (caducan y son sensibles); descargar video (fuera de alcance).

## Decisión 10: estrategia de pruebas sin red ni binarios externos

- **Decisión**: pruebas Go con resolvedor falso y servidor `httptest` que simula rangos, 403, 410, 429, cortes y contenido; pruebas de app con base temporal; Vitest/Playwright para la UI; compilación Android y validación manual en TinyDroid/dispositivo.
- **Razón**: CI no tiene `yt-dlp` y la red puede fallar; un servidor falso permite probar los casos difíciles de forma determinista. La validación manual cubre lo que no se puede simular (archivo real, Android, ciclo de vida).
- **Alternativas consideradas**: descargas reales en tests (lentas, dependientes de YouTube y de la región); mocks de UI sin backend (no prueban la integración).
