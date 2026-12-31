# Implementation Plan: Descargas offline de canciones

**Branch**: `003-offline-downloads` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

Agregar descargas offline de canciones disponibles en el catálogo en línea, en escritorio Windows y Android, reutilizando el resolvedor y el reproductor local existentes. La descarga guarda audio, portada y letra disponible en almacenamiento gestionado, mantiene una cola persistente con progreso, cancelación, reintento y eliminación, y convierte cada pista completada en una pista local reproducible sin red.

La implementación no añade dependencias de runtime, no descarga video ni evita DRM, no redistribuye archivos y no cambia la importación local existente. Las diferencias de plataforma se limitan a la carpeta de destino, el ciclo de vida en Android y la apertura de diálogos de carpeta en escritorio.

## Technical Context

**Language/Version**: Go 1.26.0; React 19 + TypeScript estricto + Tailwind 4 (frontend existente).

**Primary Dependencies**: Wails 3.1.0, `modernc.org/sqlite`, `github.com/dhowden/tag`, Zustand 5, Vite 8; sin dependencias nuevas de runtime.

**Storage**: SQLite con migración embebida `0006_offline_downloads.sql` (`PRAGMA user_version = 6`); archivos de audio, portada y parciales en el sistema de archivos. Escritorio: carpeta configurable con valor por defecto `Music/STEFANI`; Android: `getFilesDir()/stefani/data/downloads`.

**Testing**: Go (`go test ./internal/... -count=1`, `go vet ./...`), Vitest, `tsc --noEmit`, Playwright contra el build `server`, compilación Java/Gradle de Android y validación manual en TinyDroid/dispositivo. Las pruebas de descarga usan un resolvedor falso y un servidor HTTP local para no depender de red ni de `yt-dlp`.

**Target Platform**: Windows de escritorio (plataforma probada) y Android arm64; el build `server` se usa para E2E.

**Project Type**: aplicación de escritorio y móvil con backend Go compartido, frontend React y puente nativo Android.

**Performance Goals**: progreso visible al menos una vez por segundo; dos descargas simultáneas como máximo; la reproducción en curso no se degrada; una descarga completada abre desde disco sin pedir red; escritura atómica y reanudación por rangos cuando el servidor lo permite.

**Constraints**: no añadir dependencias; no cambiar el esquema fuera de la migración; no descargar video, no evadir DRM, no redistribuir ni sustituir suscripciones; no pedir cuenta nueva; no pedir permiso de almacenamiento externo en Android; no tocar archivos importados localmente; mantener la UI en español y accesible; actualizar documentación afectada en la misma feature.

**Scale/Scope**: un usuario local; decenas o cientos de descargas; pistas típicas de pocos MB; cola persistente; una biblioteca de descargas por instalación.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento | Evidencia |
|---|---|---|
| I. Local-first y privacidad | PASS | Índice y cola en SQLite local; audio y portada en almacenamiento local; sin cuenta nueva ni telemetría; URLs firmadas y cookies nunca se guardan ni se registran. |
| II. Escritorio primero, Android aislado | PASS | El servicio de descargas es compartido; rutas, carpeta y ciclo de vida se resuelven por plataforma; no se altera la importación local ni el reproductor de escritorio; Android se valida con compilación y TinyDroid/dispositivo. |
| III. Simplicidad y arquitectura existente | PASS | Se reutilizan `internal/music` (resolvedor), `internal/media` (archivos y rangos), SQLite y el reproductor local; una migración; sin ORM ni dependencias nuevas. |
| IV. Pruebas proporcionales y evidencia real | PASS | Pruebas unitarias con servidor HTTP falso, pruebas de app, frontend y validación manual; los fallos de red y archivos parciales tienen casos explícitos. |
| V. Una sola versión y releases acotados | PASS | No se tocan assets, versionado ni `release.yml`; la documentación de release se actualiza cuando la feature exista. |
| VI. Producto en español y accesible | PASS | Textos en español; estados anunciados; botones con etiquetas accesibles; componentes móviles con objetivos táctiles existentes. |

**Post-design re-check**: PASS. No hay violaciones que justificar; la sección Complexity Tracking queda vacía.

## Project Structure

### Documentation (this feature)

```text
specs/003-offline-downloads/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── download-api.md
└── tasks.md              # generado por /speckit-tasks
```

### Source Code (repository root)

```text
internal/downloads/              # nuevo paquete de cola, descarga y archivos
├── manager.go                   # estados, workers, pausa/reanudación, eventos
├── fetch.go                     # HTTP con rangos, reintentos y refresco de URL
├── files.go                     # nombres seguros, .part, rename, borrado
└── *_test.go

internal/storage/
├── migrations/0006_offline_downloads.sql
├── repo_downloads.go
└── repo_downloads_test.go

internal/app/
├── downloads.go                 # métodos Wails, DTOs y eventos
├── downloads_test.go
├── dto.go                       # DownloadDTO, DownloadSummaryDTO y flags en TrackDTO
└── app.go                       # cableado del manager y resolución local existente

internal/media/
├── stream.go                    # sin cambios de contrato; sirve audio local
└── artwork.go                   # handler /artwork/<id> para portadas descargadas

internal/config/
├── config.go                    # preferencia de carpeta de descargas
└── config_test.go

main.go                          # construye el manager, rutas y middleware /artwork/
platform_android.go              # carpeta privada y comportamiento Android
build/android/                   # solo si la validación muestra que visibilitychange no basta

frontend/src/
├── lib/api.ts                   # bindings de descargas
├── lib/types.ts                 # Download, DownloadStatus, Track extendido
├── stores/downloadStore.ts      # estado, eventos, acciones y visibilidad
├── features/downloads/
│   ├── DownloadsView.tsx        # lista, progreso, resumen y acciones
│   └── DownloadsView.test.tsx
├── components/track/
│   ├── DownloadButton.tsx
│   └── DownloadButton.test.tsx
├── features/settings/
│   ├── DownloadSettingsSection.tsx
│   └── catalog.ts               # sección Descargas
├── features/library/LibraryView.tsx
├── features/mobile/MobileLibraryView.tsx
├── features/mobile/MobileTrackList.tsx
└── components/track/TrackRow.tsx
```

**Structure Decision**: se mantiene el backend Go en `internal/downloads` con responsabilidades separadas de cola, transferencia y archivos; `internal/app` sigue siendo el único contrato Wails; el frontend consume bindings generados y un store dedicado. El audio descargado se integra en el reproductor existente mediante `tracks.audio_path`, por lo que no se crea un segundo reproductor.

## Design

### 1. Resolución y descarga

- El manager de descargas recibe un `Resolver` inyectado desde `internal/app`; el resolvedor reutiliza la misma ruta que la reproducción (`resolvePlaybackStream` / `music.YtDlp`), incluida la selección de grabación de estudio y la validación de hosts `*.googlevideo.com`.
- Solo se encolan pistas del proveedor en línea con audio resoluble; una pista local existente, una pista ya descargada o una pista no disponible no crea un trabajo duplicado.
- La descarga hace GET al URL resuelto con cliente HTTP sin timeout total, timeout de cabeceras y contexto cancelable; acepta rangos para reanudar un `.part`. Un 403/410 refresca la URL con `Recover` y reintenta desde el byte actual; 429/5xx reintentan con backoff acotado; 4xx permanentes fallan con mensaje claro.
- Se guardan los bytes originales sin recodificar. La extensión se deriva del `Content-Type`/URL (`m4a`, `webm`, `ogg`, `opus`, `mp3`); el servidor de medios existente ya reconoce esos tipos. No se convierte a MP3.
- Se escriben `.part` en la carpeta de destino y se renombran de forma atómica al completar. Un `.part` nunca se marca como descargado; al cancelar se borra; al reiniciar se reanuda si el servidor soporta rangos o se reinicia el archivo de forma segura.
- Antes de encolar y antes de escribir el archivo final, el manager consulta el espacio libre de la raíz de descargas. Si el espacio libre está por debajo del umbral configurado (por defecto 250 MB o 5 % del volumen), marca `lowSpace` y la UI muestra un aviso; si no cabe el archivo, rechaza el trabajo con el error de espacio suficiente. El umbral se documenta en `quickstart.md`.

### 2. Persistencia y estado

- Migración `0006_offline_downloads.sql`: `downloads` (estado por pista, progreso, ruta, tamaño, error, intentos, portada, lote, timestamps) y `download_batches` (título y tipo del lote). Ver `data-model.md`.
- Al completar: se mueve el archivo final, se actualiza la fila `downloads` a `completed`, se guarda `tracks.audio_path` con la ruta final y se asocian portada y letra disponibles. Al eliminar: se borra el archivo y la portada, se limpia `downloads`, se limpia `tracks.audio_path` solo si apunta a esa descarga y se conserva la pista en catálogo/listas como pista en línea.
- Al arrancar: se verifica que los archivos `completed` existan y tengan tamaño coherente; si faltan se marcan `missing` y la pista deja de ser reproducible sin conexión, sin perder el resto. Los trabajos `downloading` de un proceso anterior pasan a `queued` para reintentar/reanudar.
- Los estados persistidos son `queued`, `downloading`, `paused`, `failed`, `completed`, `missing`; `cancelled` es terminal y se emite mientras se elimina el trabajo y su parcial.

### 3. Carpeta y plataforma

- Escritorio: `config.Downloads.Folder` (vacío = `Music/STEFANI` bajo el home del usuario). `SaveDownloadSettings` valida que sea una ruta absoluta, existente o creable, escribible y que no sea un archivo; un error conserva la carpeta anterior. Las descargas existentes conservan su `file_path`; solo las nuevas usan la carpeta nueva. `PickDownloadFolder` usa el diálogo nativo existente; Android no ofrece selector.
- Android: la raíz es `paths.DataDir/downloads` dentro de `getFilesDir()/stefani`; no se solicita permiso de almacenamiento externo. `SetDownloadsForeground(false)` pausa los trabajos activos y `SetDownloadsForeground(true)` los reanuda; el store frontend lo invoca en `visibilitychange`. Si la verificación en TinyDroid muestra que el evento no basta, se añade el aviso desde el ciclo de vida nativo sin cambiar el contrato de la app.
- `main.go` construye el manager con las rutas de plataforma y registra el handler `/artwork/` en el mismo middleware que `/media/`; el servidor de medios sigue sirviendo el audio local por `/media/<id>`.

### 4. Portada y letra offline

- La portada se descarga como archivo lateral en `<downloads>/artwork/<hash>.<ext>` con límite de tamaño y solo HTTPS; si falla, la descarga de audio sigue siendo válida. `TrackDTO.ArtworkURL` usa `/artwork/<trackID>` cuando existe una portada local; el handler valida el ID y sirve el archivo desde la base de datos, nunca una ruta arbitraria.
- La letra se obtiene al completar la descarga mediante el servicio de letras existente (mejor esfuerzo) y queda en las tablas de letras ya cacheadas; si no hay letra, no se bloquea la descarga ni la reproducción. No se incrustan etiquetas en el audio para no añadir dependencias de escritura de metadatos.

### 5. Contrato Wails y eventos

- Métodos nuevos en `internal/app`: `Downloads`, `DownloadTrack`, `DownloadTracks`, `CancelDownload`, `RetryDownload`, `DeleteDownload`, `DownloadSettings`, `SaveDownloadSettings`, `PickDownloadFolder`, `SetDownloadsForeground`. Los DTOs y errores están en `contracts/download-api.md`.
- Evento `downloads:changed` con el estado actualizado de una pista o del lote; el frontend lo escucha en `downloadStore` y refresca lista/resumen. El progreso se emite como máximo una vez por segundo por trabajo para no saturar el puente.
- `TrackDTO` añade `downloaded` y `downloadStatus`; `Playable` sigue siendo verdadero para una pista descargada porque `tracks.audio_path` apunta al archivo local. `ResolveAudioSource` y `ResolvePlaybackURL` no necesitan una rama nueva: ya prefieren `AudioPath`.

### 6. Interfaz

- `DownloadButton` con estados disponibles (descargar, en cola, descargando, completada, fallida, reintentar) y etiquetas accesibles; se integra en `TrackRow` y `MobileTrackList`, y en la cabecera de colecciones/listas para el lote.
- `DownloadsView` muestra la lista de descargas, estado, progreso, tamaño, error y acciones; resumen de espacio ocupado y aviso de espacio bajo (`lowSpace`); estado vacío; se abre desde Biblioteca en escritorio y Android.
- `DownloadSettingsSection` en Ajustes (sección Descargas) permite ver/elegir carpeta en escritorio y muestra la ubicación privada en Android; `catalog.ts` incluye términos de búsqueda.
- El store `downloadStore` mantiene los elementos, el resumen y el estado de carga; las acciones llaman a la API y actualizan el estado tras cada evento. Los textos y estados se anuncian con `aria-live` cuando corresponda.

### 7. Pruebas y validación

- `internal/downloads`: cola/dedupe, dos workers, progreso, pausa/reanudación, cancelación con limpieza de `.part`, reintentos, refresco 403/410, rangos 206, límite de host/redirecciones, nombres seguros y recuperación tras reinicio.
- `internal/storage`: migración 6 y repositorio de descargas/lotes; resumen de tamaños; estados.
- `internal/app`: DTOs, alta/eliminación, `tracks.audio_path` y `Playable`, carpeta existente vs nueva, borrado sin afectar importaciones locales/listas, evento de cambio y errores de permisos.
- Frontend: Vitest para store, botón, vista y ajustes; `tsc --noEmit`; Playwright con el build `server` para el flujo de descargas y la sección de Biblioteca/Ajustes.
- Android: `compileDebugJavaWithJavac`/build del APK, instalación en TinyDroid; validación manual de descarga y reproducción local; la limitación de segundo plano/notificación se registra si no se puede verificar.
- Documentación afectada: `README.md`, `docs/ANDROID.md`, `docs/TESTING.md`, `docs/PROVIDERS.md`, `docs/LICENSES.md`, `docs/STORE.md` y `docs/DECISIONS.md` (ADR-050 ya registra la decisión).

## Complexity Tracking

No hay violaciones de la constitución que justificar.
