# Contract: descargas offline

Contrato entre el servicio Wails (`internal/app`), el frontend React y el almacenamiento local. Los nombres de campos JSON se mantienen estables; los cambios incompatibles requieren actualizar este documento y el plan.

## Métodos de la app

```text
Downloads() -> DownloadsDTO
DownloadTrack(trackID string) -> DownloadDTO
DownloadTracks(trackIDs []string, batchTitle string) -> DownloadBatchDTO
CancelDownload(trackID string) -> void
RetryDownload(trackID string) -> DownloadDTO
DeleteDownload(trackID string) -> void
DownloadSettings() -> DownloadSettingsDTO
SaveDownloadSettings(folder string) -> DownloadSettingsDTO
PickDownloadFolder() -> DownloadSettingsDTO
SetDownloadsForeground(foreground bool) -> void
```

### Reglas de los métodos

- `Downloads` devuelve todas las descargas visibles (activas, completadas, fallidas y perdidas) y el resumen de espacio, incluido el espacio libre (`freeBytes`) y el aviso de espacio bajo (`lowSpace`); las canceladas no se incluyen.
- `DownloadTrack` encola una pista; si ya está completada devuelve su descarga sin duplicar; si ya está en cola devuelve el trabajo existente; si la pista no existe, es local o no es reproducible, devuelve error en español.
- `DownloadTracks` encola las pistas no descargadas y omite las ya completadas; crea un `batch` con `batchTitle` y devuelve el resumen del lote con `queued`, `skipped`, `failed` y `batchId`.
- `CancelDownload` detiene el trabajo, borra el `.part` y elimina la fila; si la descarga ya estaba completada, devuelve error y no borra el archivo.
- `RetryDownload` solo acepta trabajos `failed` o `missing`; los devuelve a `queued` y conserva el `batch_id`.
- `DeleteDownload` solo actúa sobre una descarga completada, perdida o fallida; borra audio, portada, fila y limpia `tracks.audio_path` si coincide; no borra la pista, sus listas ni importaciones locales.
- `DownloadSettings` devuelve la carpeta actual, la carpeta por defecto y si se puede elegir (`canChoose` es falso en Android).
- `SaveDownloadSettings` valida la carpeta; una ruta inválida devuelve error y no cambia la configuración; una carpeta vacía restaura la carpeta por defecto. Solo afecta a descargas nuevas.
- `PickDownloadFolder` abre el diálogo nativo en escritorio; en Android devuelve error de operación no disponible.
- `SetDownloadsForeground(false)` pausa los trabajos activos; `true` los reanuda. En escritorio no tiene efecto adverso.

## DTOs

### `DownloadDTO`

```json
{
  "trackId": "ytmusic:abc123",
  "title": "Canción",
  "artist": "Artista",
  "album": "Álbum",
  "artworkUrl": "/artwork/ytmusic:abc123",
  "status": "downloading",
  "progressBytes": 1048576,
  "totalBytes": 4194304,
  "sizeBytes": 0,
  "error": "",
  "batchId": "b_01",
  "batchTitle": "Mi lista",
  "downloaded": false,
  "createdAt": 1790000000000,
  "updatedAt": 1790000005000,
  "completedAt": 0
}
```

- `status`: `queued`, `downloading`, `paused`, `failed`, `completed`, `missing`.
- `progressBytes`/`totalBytes`: progreso en bytes; `totalBytes` puede ser 0 si la fuente no lo declara.
- `sizeBytes`: tamaño final; 0 mientras no esté completada.
- `downloaded`: verdadero solo si `status = completed` y el archivo existe.
- `artworkUrl`: URL local `/artwork/<trackId>` cuando hay portada descargada; si no, la URL de la pista o vacío.
- `error`: mensaje saneado, nunca una URL firmada ni una cookie.

### `DownloadsDTO`

```json
{
  "items": [],
  "totalBytes": 12582912,
  "activeCount": 1,
  "completedCount": 3,
  "failedCount": 0,
  "freeBytes": 123456789,
  "lowSpace": false,
  "folder": "C:\\Users\\Luis\\Music\\STEFANI"
}
```

- `freeBytes`: espacio libre actual en la raíz de descargas, en bytes.
- `lowSpace`: verdadero cuando el espacio libre está por debajo del umbral configurado (por defecto 250 MB o 5 % del volumen); la UI muestra un aviso antes de iniciar una descarga.

### `DownloadBatchDTO`

```json
{
  "batchId": "b_01",
  "title": "Mi lista",
  "queued": 8,
  "skipped": 2,
  "failed": 0
}
```

### `DownloadSettingsDTO`

```json
{
  "folder": "C:\\Users\\Luis\\Music\\STEFANI",
  "defaultFolder": "C:\\Users\\Luis\\Music\\STEFANI",
  "canChoose": true
}
```

### Cambios en `TrackDTO`

Se añaden:

```json
{
  "downloaded": true,
  "downloadStatus": "completed"
}
```

`downloadStatus` es vacío si la pista no tiene descarga; `downloaded` es verdadero solo para una descarga completada con archivo existente. `Playable` sigue siendo verdadero para la pista descargada porque su `audio_path` local está disponible.

## Eventos

- **`downloads:changed`**: payload `{ "download": DownloadDTO }` cuando cambia una pista; `{ "deletedTrackId": "..." }` cuando se elimina; `{ "batchId": "...", "title": "..." }` al terminar un lote. El frontend puede refrescar `Downloads()` tras el evento para reconciliar el resumen.
- Frecuencia: como máximo una emisión por segundo por descarga activa; los cambios de estado terminal se emiten inmediatamente.

## Errores visibles

Los errores de la app se devuelven como `error` de Go y el frontend muestra el mensaje en español. Categorías mínimas:

- `No se pudo obtener el audio de esta canción.` (resolución fallida o pista no disponible).
- `No hay conexión para descargar esta canción.` (red caída antes de empezar).
- `No hay espacio suficiente para guardar la descarga.` (escritura fallida o espacio agotado).
- `No se puede escribir en la carpeta de descargas.` (permisos o ruta inválida).
- `El archivo descargado ya no está disponible.` (descarga perdida).
- `No se puede descargar una pista local.` (pista ya offline o importada).

## Invariantes de seguridad y almacenamiento

- Solo se descargan pistas del catálogo en línea que la app puede reproducir; nunca video, nunca DRM, nunca redistribución.
- Las URLs firmadas se usan en memoria durante la transferencia y nunca se guardan en SQLite, logs ni DTOs.
- Las cookies solo se manejan en el resolvedor existente; el downloader no las recibe ni las registra.
- Las rutas se confinan a la raíz de descargas; los nombres se sanean y los archivos finales solo se crean con rename atómico desde `.part`.
- El servidor `/artwork/<trackId>` resuelve el ID en la base y solo sirve archivos de portada registrados; no acepta rutas.
- Una descarga parcial nunca se marca `completed`; un archivo `completed` ausente pasa a `missing` al arrancar.
- Cambiar la carpeta de escritorio solo afecta a descargas nuevas; las existentes conservan su `file_path` y siguen disponibles.
- En Android no se solicita permiso de almacenamiento externo; todo queda en `getFilesDir()/stefani/data/downloads`.
