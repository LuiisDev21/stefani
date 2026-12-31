# Tasks: Descargas offline de canciones

**Input**: Design documents from `/specs/003-offline-downloads/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/download-api.md, quickstart.md

**Tests**: Incluidos porque la constitución exige pruebas proporcionales y el plan define una estrategia de pruebas por capa. Las pruebas de cada historia se escriben antes de su implementación y deben fallar antes de codificar.

**Organization**: Tareas agrupadas por historia de usuario para implementar y probar cada historia de forma independiente.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencias entre sí)
- **[Story]**: Historia de usuario a la que pertenece la tarea (`US1`, `US2`, `US3`, `US4`)
- Todas las tareas incluyen una ruta de archivo concreta

## Path Conventions

- Backend Go: `internal/downloads/`, `internal/storage/`, `internal/app/`, `internal/media/`, `internal/config/`, `main.go`, `platform_android.go`
- Frontend React: `frontend/src/`
- Pruebas E2E: `frontend/e2e/`
- Documentación de la feature: `specs/003-offline-downloads/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Preparar los tipos, la configuración y la estructura compartida que necesitan todas las historias.

- [X] T001 [P] Crear el paquete `internal/downloads` con su comentario de paquete y los tipos base de estado/error en `internal/downloads/types.go`, citando `data-model.md → downloads.status` y `data-model.md → downloads.error`
- [X] T002 [P] Añadir la configuración `Downloads.Folder` y la resolución de la carpeta por defecto en `internal/config/config.go` con pruebas en `internal/config/config_test.go`
- [X] T003 [P] Añadir los tipos TypeScript `Download`, `DownloadStatus`, `DownloadsState` y los campos de descarga de `Track` en `frontend/src/lib/types.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Migración, repositorio, downloader, manager, contrato Wails y store base. Ninguna historia puede empezar hasta completar esta fase.

**⚠️ CRITICAL**: No iniciar las historias de usuario hasta terminar la fase 2.

- [X] T004 Crear la migración `internal/storage/migrations/0006_offline_downloads.sql` con `download_batches` y `downloads`, incluyendo `data-model.md → download_batches.id`, `data-model.md → download_batches.title`, `data-model.md → download_batches.kind`, `data-model.md → download_batches.created_at`, `data-model.md → downloads.track_id`, `data-model.md → downloads.batch_id`, `data-model.md → downloads.status`, `data-model.md → downloads.progress_bytes`, `data-model.md → downloads.total_bytes`, `data-model.md → downloads.file_path`, `data-model.md → downloads.format`, `data-model.md → downloads.size_bytes`, `data-model.md → downloads.artwork_path`, `data-model.md → downloads.error`, `data-model.md → downloads.attempts`, `data-model.md → downloads.created_at`, `data-model.md → downloads.updated_at` y `data-model.md → downloads.completed_at`; añadir prueba de migración en `internal/storage/storage_test.go`
- [X] T005 [P] Implementar el repositorio de descargas y lotes en `internal/storage/repo_downloads.go` con operaciones de alta, consulta, resumen, actualización de estado/progreso, reconciliación y borrado, respetando `data-model.md → downloads.status`, `data-model.md → downloads.progress_bytes`, `data-model.md → downloads.total_bytes`, `data-model.md → downloads.file_path`, `data-model.md → downloads.size_bytes`, `data-model.md → downloads.error`, `data-model.md → downloads.attempts`, `data-model.md → downloads.updated_at` y `data-model.md → downloads.completed_at`; pruebas en `internal/storage/repo_downloads_test.go`
- [X] T006 [P] Implementar utilidades de archivos en `internal/downloads/files.go`: nombres seguros, confinamiento a la raíz, `.part`, renombrado atómico, borrado de audio/portada y validación de rutas, citando `data-model.md → downloads.file_path`, `data-model.md → downloads.format`, `data-model.md → downloads.size_bytes` y `data-model.md → downloads.artwork_path`; pruebas en `internal/downloads/files_test.go`
- [X] T007 [P] Implementar el cliente de transferencia HTTP en `internal/downloads/fetch.go` con rangos, reanudación, reintentos acotados, refresco de URL ante 403/410, validación de hosts/redirecciones y progreso, citando `data-model.md → downloads.progress_bytes`, `data-model.md → downloads.total_bytes`, `data-model.md → downloads.attempts` y `data-model.md → downloads.error`; pruebas con `httptest` en `internal/downloads/fetch_test.go`
- [X] T008 Implementar el manager de cola en `internal/downloads/manager.go`: dos workers, dedupe, pausa/reanudación, cancelación, eventos, recuperación al arrancar y límite de frecuencia de progreso, citando `data-model.md → downloads.status`, `data-model.md → downloads.batch_id`, `data-model.md → downloads.progress_bytes`, `data-model.md → downloads.created_at` y `data-model.md → downloads.updated_at`; pruebas en `internal/downloads/manager_test.go`
- [X] T009 [P] Añadir los DTOs de descargas y los campos `downloaded`/`downloadStatus` de `TrackDTO` en `internal/app/dto.go`, y el contrato de métodos/eventos en `internal/app/downloads.go` según `contracts/download-api.md`
- [X] T010 [P] Implementar el handler de portadas `/artwork/<trackID>` en `internal/media/artwork.go` y registrarlo en el middleware de `main.go`, resolviendo solo IDs registrados en la base y citando `data-model.md → downloads.artwork_path`; pruebas en `internal/media/artwork_test.go`
- [X] T011 [P] Añadir los métodos de la API de descargas y los tipos de retorno en `frontend/src/lib/api.ts` y regenerar los bindings de Wails en `frontend/bindings/`
- [X] T012 Crear el store base `frontend/src/stores/downloadStore.ts` con carga inicial, resumen, acciones de descarga y suscripción al evento `downloads:changed`; pruebas en `frontend/src/stores/downloadStore.test.ts`

**Checkpoint**: Fundación lista; las historias 1–4 pueden implementarse en orden de prioridad.

---

## Phase 3: User Story 1 - Descargar una canción y escucharla sin conexión (Priority: P1) 🎯 MVP

**Goal**: El usuario descarga una canción disponible en línea y la reproduce desde el archivo local sin red, con metadatos, portada y letra disponible.

**Independent Test**: Descargar una canción, activar modo sin conexión o `STEFANI_DISABLE_ONLINE=1`, reproducirla desde la lista de descargas y comprobar audio, pausa, búsqueda dentro de la pista y metadatos.

### Tests for User Story 1

- [X] T013 [P] [US1] Escribir pruebas Go de descarga individual y reproducción offline en `internal/app/downloads_test.go` y `internal/downloads/manager_test.go`, usando resolvedor falso y `httptest`
- [X] T014 [P] [US1] Escribir pruebas de frontend para el botón de descarga y el estado offline en `frontend/src/components/track/DownloadButton.test.tsx` y `frontend/src/stores/downloadStore.test.ts`

### Implementation for User Story 1

- [X] T015 [US1] Implementar la descarga de una pista en `internal/downloads/manager.go` y `internal/app/downloads.go`, resolviendo por la ruta de reproducción existente y escribiendo el archivo final, citando `data-model.md → downloads.track_id`, `data-model.md → downloads.status`, `data-model.md → downloads.file_path`, `data-model.md → downloads.format`, `data-model.md → downloads.size_bytes`, `data-model.md → downloads.completed_at` y `data-model.md → tracks.audio_path`
- [X] T016 [US1] Guardar portada lateral y letra disponible al completar en `internal/downloads/manager.go` y `internal/app/downloads.go`, citando `data-model.md → downloads.artwork_path`; la falta de portada o letra no debe bloquear la descarga
- [X] T017 [US1] Integrar la pista descargada con el reproductor local en `internal/app/app.go` y `internal/app/dto.go`: `audio_path` apunta al archivo final, `TrackDTO.downloaded` es verdadero y `ResolveAudioSource`/`ResolvePlaybackURL` sirven el archivo local, citando `data-model.md → tracks.audio_path`
- [X] T018 [US1] Crear `frontend/src/components/track/DownloadButton.tsx` con estados descargar/en cola/descargando/completada/fallida y etiquetas accesibles, e integrarlo en `frontend/src/components/track/TrackRow.tsx` y `frontend/src/features/mobile/MobileTrackList.tsx`
- [X] T019 [US1] Conectar el botón y el store con `DownloadTrack` y el evento `downloads:changed` en `frontend/src/stores/downloadStore.ts` y `frontend/src/stores/appStore.ts`; actualizar el estado de la pista en biblioteca/cola sin recargar toda la pantalla
- [X] T020 [US1] Añadir la ruta local de portada al DTO de pista en `internal/app/app.go` y verificar que `TrackDTO.artworkUrl` usa `/artwork/<trackID>` cuando existe portada descargada, citando `data-model.md → downloads.artwork_path`

**Checkpoint**: US1 funciona de forma independiente: descargar una canción y reproducirla sin red.

---

## Phase 4: User Story 2 - Gestionar descargas y espacio de almacenamiento (Priority: P1)

**Goal**: El usuario ve sus descargas, entiende su estado y tamaño, cancela, reintenta, elimina y recupera espacio sin afectar archivos importados ni listas.

**Independent Test**: Descargar varias canciones, cancelar una en curso, reintentar una fallida y eliminar una completada; comprobar que las demás siguen disponibles y que la pista eliminada permanece en el catálogo/listas como pista en línea.

### Tests for User Story 2

- [X] T021 [P] [US2] Escribir pruebas Go de cancelación, reintento, eliminación, resumen de espacio, archivos perdidos y reconciliación al arrancar en `internal/downloads/manager_test.go` y `internal/app/downloads_test.go`, incluyendo que cancelar/eliminar libera espacio en ≤ 5 segundos, la tasa de éxito en red simulada estable es ≥ 95 % y el aviso de espacio insuficiente
- [X] T022 [P] [US2] Escribir pruebas de frontend para la lista de descargas, estados, acciones y anuncios accesibles en `frontend/src/features/downloads/DownloadsView.test.tsx` y `frontend/src/stores/downloadStore.test.ts`, incluyendo que cancelar retira el trabajo de la lista de inmediato

### Implementation for User Story 2

- [X] T023 [US2] Implementar cancelar, reintentar, eliminar y reconciliación al arrancar en `internal/downloads/manager.go` y `internal/storage/repo_downloads.go`, citando `data-model.md → downloads.status`, `data-model.md → downloads.error`, `data-model.md → downloads.attempts`, `data-model.md → downloads.progress_bytes`, `data-model.md → downloads.file_path`, `data-model.md → downloads.artwork_path`, `data-model.md → downloads.completed_at` y `data-model.md → tracks.audio_path`
- [X] T024 [US2] Implementar `Downloads`, `CancelDownload`, `RetryDownload`, `DeleteDownload`, el resumen de almacenamiento y el cálculo de espacio libre (`freeBytes`) y `lowSpace` para `DownloadsDTO` en `internal/app/downloads.go` y `internal/app/dto.go`, citando `data-model.md → downloads.batch_id`, `data-model.md → downloads.size_bytes`, `data-model.md → downloads.total_bytes` y `data-model.md → downloads.updated_at`
- [X] T025 [US2] Crear `frontend/src/features/downloads/DownloadsView.tsx` con lista, progreso, tamaño, error, aviso de espacio bajo antes de descargar, manejo del error de espacio agotado, estado vacío, confirmación de borrado y anuncios `aria-live`; integrarla en `frontend/src/features/library/LibraryView.tsx` y `frontend/src/features/mobile/MobileLibraryView.tsx`
- [X] T026 [US2] Implementar las acciones de cancelar/reintentar/eliminar, la actualización de resumen/espacio y el aviso de espacio bajo (`lowSpace`) en `frontend/src/stores/downloadStore.ts` y `frontend/src/features/downloads/DownloadsView.tsx`

**Checkpoint**: US1 y US2 funcionan; las descargas se pueden gestionar y eliminar sin tocar archivos locales importados.

---

## Phase 5: User Story 3 - Descargar un álbum o una lista completa (Priority: P2)

**Goal**: El usuario encola todas las canciones disponibles de un álbum o lista, omite las ya descargadas y ve el progreso agregado.

**Independent Test**: Elegir un álbum o lista con canciones descargadas y no descargadas, iniciar la descarga del conjunto y comprobar que las existentes se omiten, las nuevas se encolan y el resumen muestra completadas, omitidas y fallidas.

### Tests for User Story 3

- [X] T027 [P] [US3] Escribir pruebas Go de lotes, deduplicación, omisión de completadas, progreso agregado y fallos parciales en `internal/downloads/manager_test.go` y `internal/app/downloads_test.go`, incluyendo tasa de éxito ≥ 95 % en lote y reintentos acotados
- [X] T028 [P] [US3] Escribir pruebas de frontend para la acción de descarga masiva y el progreso del lote en `frontend/src/features/downloads/DownloadsView.test.tsx` y `frontend/src/components/layout/CollectionHeader.test.tsx`

### Implementation for User Story 3

- [X] T029 [US3] Implementar la creación y consulta de lotes en `internal/storage/repo_downloads.go` y `internal/downloads/manager.go`, citando `data-model.md → download_batches.id`, `data-model.md → download_batches.title`, `data-model.md → download_batches.kind`, `data-model.md → download_batches.created_at` y `data-model.md → downloads.batch_id`
- [X] T030 [US3] Implementar `DownloadTracks` y `DownloadBatchDTO` en `internal/app/downloads.go` y `internal/app/dto.go`, omitiendo pistas completadas y devolviendo `queued`, `skipped` y `failed`, citando `data-model.md → download_batches.title` y `data-model.md → downloads.batch_id`
- [X] T031 [US3] Añadir la acción de descarga de álbum/lista en `frontend/src/components/layout/CollectionHeader.tsx` y en la vista de lista correspondiente, llamando a `DownloadTracks` con los IDs de las pistas cargadas
- [X] T032 [US3] Mostrar el progreso agregado y los estados omitidos/fallidos del lote en `frontend/src/features/downloads/DownloadsView.tsx` y `frontend/src/stores/downloadStore.ts`

**Checkpoint**: US1, US2 y US3 funcionan; un álbum o lista se prepara para uso sin conexión.

---

## Phase 6: User Story 4 - Controlar dónde y cómo se guardan las descargas (Priority: P2)

**Goal**: En escritorio el usuario elige la carpeta de descargas (las existentes permanecen en su sitio); en Android las descargas viven en el almacenamiento privado y se pausan/reanudan al cambiar de primer plano.

**Independent Test**: Cambiar la carpeta de escritorio, descargar una canción nueva y comprobar que va a la nueva mientras la anterior sigue en la original; en Android, descargar, reiniciar y comprobar que sigue disponible sin permiso de almacenamiento externo.

### Tests for User Story 4

- [X] T033 [P] [US4] Escribir pruebas Go de carpeta por defecto, validación de ruta, carpeta inválida, cambio solo para descargas nuevas y restauración de la carpeta por defecto en `internal/config/config_test.go` y `internal/app/downloads_test.go`
- [X] T034 [P] [US4] Escribir pruebas de frontend para la sección de ajustes de descargas y el selector de carpeta en `frontend/src/features/settings/DownloadSettingsSection.test.tsx`

### Implementation for User Story 4

- [X] T035 [US4] Implementar `DownloadSettings`, `SaveDownloadSettings` y `PickDownloadFolder` en `internal/app/downloads.go`, `internal/config/config.go`, `main.go` y `platform_android.go`, conservando `data-model.md → downloads.file_path` de las descargas existentes y aplicando la carpeta nueva solo a las nuevas
- [X] T036 [US4] Añadir el diálogo nativo de carpeta a `wailsPicker`/`FilePicker` en `main.go` y el comportamiento no disponible en Android, con pruebas en `internal/app/downloads_test.go`
- [X] T037 [US4] Crear `frontend/src/features/settings/DownloadSettingsSection.tsx`, añadir la sección `descargas` a `frontend/src/features/settings/catalog.ts` e integrarla en `SettingsView.tsx` y `MobileSettingsView.tsx`
- [X] T038 [US4] Implementar `SetDownloadsForeground` en `internal/downloads/manager.go` y `internal/app/downloads.go`, y conectarlo a `visibilitychange` en `frontend/src/stores/downloadStore.ts` para pausar/reanudar en Android, citando `data-model.md → downloads.status`
- [X] T039 [US4] Configurar la raíz privada de Android en `platform_android.go` y el cableado de `main.go` para usar `paths.DataDir/downloads`, sin solicitar permiso de almacenamiento externo, citando `data-model.md → downloads.file_path`

**Checkpoint**: US4 funciona; la carpeta de escritorio se controla y Android mantiene las descargas en su espacio privado.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentación, seguridad, accesibilidad, pruebas completas y validación manual.

- [X] T040 [P] Actualizar la documentación afectada: `README.md`, `docs/ANDROID.md`, `docs/TESTING.md`, `docs/PROVIDERS.md`, `docs/LICENSES.md` y `docs/STORE.md`, reflejando las descargas de uso personal y sus límites
- [X] T041 [P] Añadir pruebas de seguridad y robustez en `internal/downloads/security_test.go`: hosts no permitidos, redirecciones, path traversal, nombres reservados de Windows, URLs firmadas fuera de logs/DB y archivos parciales
- [X] T042 [P] Añadir pruebas E2E de descargas, Biblioteca y Ajustes en `frontend/e2e/downloads.spec.ts`, ejecutándolas contra el build `server` con un fixture local sin red externa
- [X] T043 Ejecutar la validación completa: `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go test . -count=1`, `go vet ./...`, `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build` y `pnpm exec playwright test`; corregir cualquier regresión en `internal/` y `frontend/`
- [X] T044 Validar manualmente escritorio y Android según `specs/003-offline-downloads/quickstart.md`: en escritorio, cinco canciones descargadas, reproducción con `STEFANI_DISABLE_ONLINE=1`, cambio de carpeta y rechazo de ruta inválida; en Android, compilar e instalar el APK con `wails3 task android:build ARCH=arm64` y `wails3 task android:assemble:apk`, descargar, reproducir desde almacenamiento privado, comprobar pausa/reanudación y ausencia de permiso de almacenamiento externo; registrar limitaciones observadas
- [X] T045 Revisar accesibilidad y textos en `frontend/src/components/track/DownloadButton.tsx`, `frontend/src/features/downloads/DownloadsView.tsx` y `frontend/src/features/settings/DownloadSettingsSection.tsx`; limpiar temporales y verificar `git status` sin artefactos de prueba

---

## Data Model Coverage

| Campo de `data-model.md` | Tareas que lo implementan |
|---|---|
| `data-model.md → download_batches.id` | T004, T029 |
| `data-model.md → download_batches.title` | T004, T029, T030 |
| `data-model.md → download_batches.kind` | T004, T029 |
| `data-model.md → download_batches.created_at` | T004, T029 |
| `data-model.md → downloads.track_id` | T004, T015 |
| `data-model.md → downloads.batch_id` | T004, T024, T029, T030 |
| `data-model.md → downloads.status` | T004, T005, T008, T015, T023, T038 |
| `data-model.md → downloads.progress_bytes` | T004, T005, T007, T008, T023 |
| `data-model.md → downloads.total_bytes` | T004, T005, T007, T024 |
| `data-model.md → downloads.file_path` | T004, T005, T006, T015, T023, T035, T039 |
| `data-model.md → downloads.format` | T004, T006, T015 |
| `data-model.md → downloads.size_bytes` | T004, T005, T006, T015, T024 |
| `data-model.md → downloads.artwork_path` | T004, T006, T010, T016, T020, T023 |
| `data-model.md → downloads.error` | T004, T005, T007, T023 |
| `data-model.md → downloads.attempts` | T004, T005, T007, T023 |
| `data-model.md → downloads.created_at` | T004, T008 |
| `data-model.md → downloads.updated_at` | T004, T005, T008, T024 |
| `data-model.md → downloads.completed_at` | T004, T005, T015, T023 |
| `data-model.md → tracks.audio_path` | T015, T017, T023 |

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; puede empezar ya.
- **Foundational (Phase 2)**: depende de Setup y bloquea todas las historias.
- **US1 (Phase 3)**: depende de Foundational; no depende de otras historias.
- **US2 (Phase 4)**: depende de Foundational; integra con US1 para gestionar descargas completadas.
- **US3 (Phase 5)**: depende de Foundational y US1/US2 para reutilizar la cola y la lista.
- **US4 (Phase 6)**: depende de Foundational y US1/US2 para aplicar carpeta y ciclo de vida.
- **Polish (Phase 7)**: depende de todas las historias deseadas.

### User Story Dependencies

- **US1**: puede completarse sola y entregar el MVP (descargar una canción y reproducirla sin conexión).
- **US2**: necesita US1 para tener descargas completadas, pero sus pruebas de cancelar/reintentar/eliminar pueden usar el manager con trabajos simulados.
- **US3**: necesita la cola y el modelo de lotes de Foundational; reutiliza US1/US2 para el progreso y la lista.
- **US4**: necesita la carpeta configurable y el manager; reutiliza US1/US2 para verificar que las descargas existentes no se mueven.

### Within Each User Story

- Pruebas primero y deben fallar antes de implementar.
- Tipos/repositorio antes de servicios; servicios antes de métodos Wails; métodos antes de UI.
- Implementación central antes de integración y pulido.

### Parallel Opportunities

- T001, T002 y T003 pueden ejecutarse en paralelo.
- T005, T006, T007, T009, T010 y T011 pueden ejecutarse en paralelo tras T004, si los archivos no se solapan.
- En US1, T013 y T014 pueden escribirse en paralelo; T018 y T020 tocan archivos distintos.
- En US2, T021 y T022 pueden escribirse en paralelo.
- En US3, T027 y T028 pueden escribirse en paralelo.
- En US4, T033 y T034 pueden escribirse en paralelo; T035–T039 se solapan solo en archivos compartidos y deben secuenciarse cuando corresponda.
- En Polish, T040, T041 y T042 son independientes.

## Implementation Strategy

1. Completar Setup y Foundational; ejecutar `go test ./internal/downloads ./internal/storage -count=1` y `pnpm exec tsc --noEmit` para confirmar la base.
2. Implementar US1 completa y validar el MVP con una descarga real y reproducción sin red.
3. Implementar US2 y verificar cancelar/reintentar/eliminar sin afectar archivos importados.
4. Implementar US3 para álbumes/listas y US4 para carpeta/ciclo de vida Android.
5. Ejecutar Polish, documentación, E2E y validación manual en TinyDroid/dispositivo.

**MVP sugerido**: US1 (fases 1–3). Entrega descarga individual y reproducción offline; US2–US4 añaden gestión, lotes y configuración de carpeta.

---

## Phase 8: Convergence

- [X] T046 Mostrar en `frontend/src/features/downloads/DownloadsView.tsx` el resumen agregado del lote (completadas, omitidas, fallidas y progreso total) y usar el resultado de `DownloadTracks` en `CollectionView.tsx`/`PlaylistsView.tsx`; añadir la prueba de frontend del lote en `frontend/src/features/downloads/DownloadsView.test.tsx` per `US3/AC2` (`partial`)
- [X] T047 Completar la validación manual pendiente de `specs/003-offline-downloads/quickstart.md`: cinco canciones en escritorio, reproducción con `STEFANI_DISABLE_ONLINE=1`, cambio de carpeta y rechazo de ruta inválida; confirmar en Android la pausa/reanudación al pasar a segundo plano y registrar el resultado per `T044` (`missing`)
- [X] T048 Consultar el espacio libre antes de encolar en `internal/downloads/manager.go` (`QueueTrack`/`QueueTracks`), exponer el aviso o rechazo correspondiente en `internal/app/downloads.go` y cubrirlo con pruebas en `internal/downloads/manager_test.go` y `internal/app/downloads_test.go` per `plan: low-space check` (`partial`)

---

## Phase 9: Convergence

- [X] T049 Emitir eventos de progreso de descarga con frecuencia ≤1/s y payload compatible con `contracts/download-api.md` (`download` actualizado), refrescar `downloadStore`/`DownloadsView` durante la descarga y añadir una prueba de que el progreso visible avanza mientras el trabajo sigue activo per `FR-003/SC-006/plan: event design 5/contract Eventos` (`partial`)
- [X] T050 Completar la validación manual Android de `SC-001` con cinco canciones descargadas y reproducidas sin conexión; si una pista reproducible en línea falla al descargar, corregir la paridad del resolvedor (`FR-001`/`FR-002`) o registrar la limitación con evidencia per `SC-001/T044/T047` (`partial`)
- [X] T051 Alinear la acción Eliminar de `frontend/src/features/downloads/DownloadsView.tsx` con `DeleteDownload` (`internal/downloads/manager.go`): permitir borrar filas `failed` y actualizar el contrato, o no ofrecer la acción para fallidas; añadir prueba de UI/backend per `FR-008/US2/contract DeleteDownload` (`contradicts`)
- [X] T052 Mostrar un aviso o confirmación de espacio bajo al iniciar una descarga desde `DownloadButton`/cabecera de colección y lista, además del aviso de `DownloadsView`, con prueba de frontend per `FR-011/US2/AC5/contract lowSpace/plan: design 1` (`partial`)
- [X] T053 Asegurar objetivos táctiles de 44–64 px en los controles de descarga móviles (`DownloadButton`, `DownloadsView` y `DownloadSettingsSection`) mediante CSS de `.mobile-shell` y prueba de layout móvil per `FR-019/Constitution VI` (`partial`)
- [X] T054 Revalidar el archivo de una descarga completada (existencia y tamaño) en `Downloads`/`DownloadDTO`, `QueueTracks` y `downloadState`, marcando `missing` cuando falte o esté dañado; añadir pruebas de archivo borrado o truncado en caliente per `FR-020/contract DownloadDTO/data-model` (`partial`)
- [X] T055 Añadir `internal/downloads/fetch_test.go` y `internal/downloads/files_test.go` con pruebas de 403/410 `Recover`, 429/5xx, 4xx permanente, redirecciones a host no permitido, reanudación 206/200, espacio por `Content-Length`, throttle de progreso, nombres/rutas seguras y URLs firmadas fuera de logs/DB per `T006/T007/FR-010/FR-015` (`missing`)
- [X] T056 Añadir pruebas de aceptación en `internal/downloads/manager_test.go` y `internal/app/downloads_test.go` para cancelar/eliminar en ≤5 s sin afectar importaciones, tasa de éxito ≥95 % en red estable con reintentos, lote de ≥10 pistas y reconciliación de descargas perdidas per `T021/T027/SC-002/SC-004/SC-005/SC-007` (`missing`)
- [X] T057 Actualizar `docs/ROADMAP.md` para marcar las descargas offline como completadas y retirarlas de pendientes, manteniendo la nota de uso personal per `Constitution Flujo de desarrollo 5/T040` (`partial`)
