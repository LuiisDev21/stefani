# Validación manual — 003-offline-downloads

Fecha: 2026-12-31. Entorno de escritorio: build `server,production` con
`STEFANI_HOME` temporal y la API real de Wails; Android: APK `arm64` en
TinyDroid 0.11.5 (`emulator-5554`).

## Escritorio

- Se descargaron cinco canciones reales de YouTube Music: `Jinsang - affection`
  (1 974 445 B), `lost tree & LoFi VGM - Green Hill Zone` (2 559 147 B),
  `Echoes_ - past lives...` (3 232 724 B), `African Lofi - Afro Soul`
  (1 600 071 B) y `Sad Music - Late Night Lofi` (3 897 687 B). Las cinco
  terminaron en estado `completed` en la carpeta por defecto.
- Se cambió la carpeta a una ruta temporal nueva y se descargó
  `L'Indécis - Soulful` (4 049 935 B): el archivo nuevo quedó en la carpeta
  nueva y los cinco anteriores permanecieron en la carpeta original.
- Una ruta que apuntaba a un archivo existente fue rechazada; la carpeta
  configurada no cambió.
- Tras reiniciar con `STEFANI_DISABLE_ONLINE=1`, YouTube Music quedó
  `disabled`, las seis descargas siguieron visibles como `completed`,
  `ResolvePlaybackURL` devolvió `/media/ytmusic:NAkZ8gUXcIE` y el media server
  respondió `200 audio/webm` con los 1 974 445 B del archivo local;
  `ResolveAudioSource` devolvió la ruta local del archivo.

Limitación: la validación de escritorio usó el build `server` y la API de
Wails, no la ventana nativa; la UI de Descargas/Ajustes está cubierta por
Playwright y las pruebas Vitest.

## Android

- `wails3 task android:build ARCH=arm64` y `android:assemble:apk` generaron e
  instalaron `bin/stefani.apk` sin errores.
- Se descargó `An2 - Paper` (3 317 947 B) en el almacenamiento privado
  (`files/stefani/data/downloads`), con portada lateral; Biblioteca > Descargas
  mostró la pista y permitió reproducirla.
- Pausa/reanudación: al iniciar la descarga de `Paper` y pulsar Inicio, la fila
  pasó a `paused` (16 384 B parciales); al volver a la app se reanudó y terminó
  en `completed` con 3 317 947 B. No se solicitó permiso de almacenamiento
  externo.
- Limitación observada: varias pistas de prueba devolvieron
  `No se pudo obtener el audio de esta canción.` en Android al no haber
  `yt-dlp` (`online="yt-dlp no disponible"`); la cola y la pausa funcionaron,
  pero la resolución de audio depende de InnerTube. `Paper` sí resolvió y se
  usó para validar la descarga completa.
