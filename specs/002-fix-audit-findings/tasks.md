---
description: "Task list for fixing the bugs found in the project audit"
---

# Tasks: Corrección de los bugs encontrados en la auditoría

**Input**: Design documents from `/specs/002-fix-audit-findings/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/fix-regression.md`, `quickstart.md`

**Tests**: La spec exige una prueba de regresión por hallazgo (FR-009). Las tareas de prueba se escriben antes de la implementación correspondiente y deben fallar antes del cambio. Para F-006/F-007 se admite verificación estática/compilación y, si no hay dispositivo, se registra como `blocked` con limitación (FR-012).

**Organization**: Las tareas se agrupan por historia de usuario (US1–US5) para que cada incremento sea implementable y verificable por separado. Las historias US1 y US3 comparten `frontend/src/stores/appStore.ts`/`appStore.test.ts`; US2 y US3 comparten `internal/app/app.go`/`app_test.go`; por eso se ejecutan en orden de prioridad o coordinando esos archivos.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencias pendientes).
- **[Story]**: Historia de usuario a la que pertenece (`US1`–`US5`).
- Todas las tareas incluyen la ruta exacta del archivo o directorio afectado.

## Path Conventions

- **Feature**: `specs/002-fix-audit-findings/`
- **Producto**: `frontend/src/`, `internal/app/`, `internal/music/`, `build/android/app/src/main/java/com/wails/app/`, `.github/workflows/`, `docs/`
- **Evidencia histórica (solo lectura)**: `specs/001-project-bug-audit/report.md`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirmar el estado de partida y las herramientas; esta feature no crea proyectos, dependencias ni esquemas nuevos.

- [X] T001 [P] Verificar que existan `specs/002-fix-audit-findings/spec.md`, `specs/002-fix-audit-findings/plan.md`, `specs/002-fix-audit-findings/contracts/fix-regression.md` y `specs/002-fix-audit-findings/quickstart.md`, y que `git status --short` no tenga cambios ajenos a la feature; registrar el estado en `specs/002-fix-audit-findings/quickstart.md` sin modificar `specs/001-project-bug-audit/report.md`.
- [X] T002 [P] Confirmar las herramientas de `specs/002-fix-audit-findings/quickstart.md` (Go, pnpm/Node, Playwright y, si están disponibles, JDK/SDK/NDK Android) sin añadir dependencias ni tocar `package.json`, `go.mod` o `build/android/app/build.gradle`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Ejecutar la línea base antes de tocar código para poder distinguir fallos previos de regresiones.

- [X] T003 Ejecutar la línea base de `specs/002-fix-audit-findings/quickstart.md`: `go vet ./...`, `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go test . -count=1`, limpiar `C:/Users/Luis/AppData/Local/Temp/stefani-e2e-playwright` y correr `pnpm test`, `pnpm exec tsc --noEmit` y `pnpm exec playwright test` en `frontend/`; registrar resultados y cualquier fallo previo en `specs/002-fix-audit-findings/quickstart.md`.

**Checkpoint**: Línea base conocida; las historias pueden comenzar.

---

## Phase 3: User Story 1 - Búsqueda y reproducción consecuentes (Priority: P1) 🎯 MVP

**Goal**: La búsqueda muestra solo la última consulta y las colecciones/recomendaciones solo ofrecen reproducción cuando la pista es realmente reproducible (F-001, F-003).

**Independent Test**: `pnpm exec vitest run src/stores/appStore.test.ts` debe cubrir respuestas A→B fuera de orden y error viejo; `go test ./internal/app -run 'Test.*(PlayShelf|Collection)' -count=1` debe cubrir online deshabilitado, sin streamer y con streamer fake disponible.

### Tests for User Story 1

- [X] T004 [P] [US1] Escribir en `frontend/src/stores/appStore.test.ts` las pruebas Vitest de F-001 con promesas diferidas: A→B con B resolviendo primero, error de A después de B y `clearSearch()` con petición en vuelo; citar `data-model.md` → `SearchRequestState.request_seq`, `SearchRequestState.active_seq`, `SearchRequestState.query`, `SearchRequestState.result`, `SearchRequestState.searching`, `SearchRequestState.error`. Deben fallar antes de T006.
- [X] T005 [P] [US1] Ampliar `internal/app/collection_test.go` con pruebas Go de F-003 para `PlayShelfItem` y `OpenCollection` con online deshabilitado/sin streamer y con `fakeStreamer`; citar `data-model.md` → `PlaybackAvailability.track_kind`, `PlaybackAvailability.online_enabled`, `PlaybackAvailability.resolver_available`, `PlaybackAvailability.playable`, `PlaybackAvailability.audio_url`. Deben fallar antes de T007.

### Implementation for User Story 1

- [X] T006 [P] [US1] Implementar en `frontend/src/stores/appStore.ts` la secuencia de búsqueda de F-001: incrementar `request_seq`, capturar el valor local y descartar respuestas/errores obsoletos; `clearSearch()` invalida la secuencia activa; respetar `data-model.md` → `SearchRequestState.request_seq`, `SearchRequestState.active_seq`, `SearchRequestState.query`, `SearchRequestState.result`, `SearchRequestState.searching`, `SearchRequestState.error` (depende de T004).
- [X] T007 [P] [US1] Implementar en `internal/app/collection.go` el gate de F-003 usando `a.streamable(track)` para `Playable` y `AudioURL` en `PlayShelfItem` y `OpenCollection`; respetar `data-model.md` → `PlaybackAvailability.track_kind`, `PlaybackAvailability.online_enabled`, `PlaybackAvailability.resolver_available`, `PlaybackAvailability.playable`, `PlaybackAvailability.audio_url` (depende de T005).

**Checkpoint**: US1 funcional y testeable de forma independiente.

---

## Phase 4: User Story 2 - Entradas y archivos seguros (Priority: P1)

**Goal**: Las URLs de playlist solo aceptan hosts legítimos de YouTube/YouTube Music y el selector Android valida todas sus ramas (F-004, F-007).

**Independent Test**: `go test ./internal/app -run TestParsePlaylistURL -count=1` debe aceptar hosts válidos y rechazar señuelos; la revisión/compilación de `MainActivity.java` debe confirmar que el fallback aplica `isFileChooserUriSafe`.

### Tests for User Story 2

- [X] T008 [P] [US2] Ampliar `TestParsePlaylistURL` en `internal/app/app_test.go` con hosts señuelo (`youtube.com.evil.test`, `notyoutube.com`, `youtu.be.evil.test`), hosts válidos (`youtube.com`, `www.youtube.com`, `music.youtube.com`, `m.youtube.com`, `youtu.be`), esquema no web y URL sin `list`; citar `data-model.md` → `PlaylistHostRule.scheme`, `PlaylistHostRule.host`, `PlaylistHostRule.list_id`. Debe fallar antes de T009.

### Implementation for User Story 2

- [X] T009 [US2] Implementar en `internal/app/app.go` la validación de F-004: aceptar solo `http`/`https`, `youtube.com`/`youtu.be` o subdominios `.youtube.com` y un `list` válido; rechazar el resto con el mensaje actual; respetar `data-model.md` → `PlaylistHostRule.scheme`, `PlaylistHostRule.host`, `PlaylistHostRule.list_id` (depende de T008).
- [X] T010 [P] [US2] Implementar en `build/android/app/src/main/java/com/wails/app/MainActivity.java` el filtro de F-007 para que la rama de respaldo de `FileChooserParams.parseResult` aplique `isFileChooserUriSafe` a cada URI y devuelva `null` si no queda ninguna segura; respetar `data-model.md` → `AndroidFilePickerResult.source`, `AndroidFilePickerResult.scheme`, `AndroidFilePickerResult.uris`.
- [X] T011 [US2] Verificar F-007: revisar el diff de `build/android/app/src/main/java/com/wails/app/MainActivity.java`, compilar Android si SDK/NDK están disponibles (`cd build/android && sh ./gradlew compileDebugJavaWithJavac`) y probar en dispositivo/emulador si existe; si no hay dispositivo, registrar `blocked` y limitación; citar `data-model.md` → `AndroidFilePickerResult.source`, `AndroidFilePickerResult.scheme`, `AndroidFilePickerResult.uris` (depende de T010).

**Checkpoint**: US2 funcional; la validación de hosts y archivos queda cubierta.

---

## Phase 5: User Story 3 - Avisos y mensajes coherentes (Priority: P2)

**Goal**: Cada aviso tiene su propio ciclo de vida y los textos de YouTube Music reflejan la disponibilidad real de reproducción (F-002, F-008).

**Independent Test**: `pnpm exec vitest run src/stores/appStore.test.ts` debe comprobar avisos encadenados; `go test ./internal/app -run 'Test.*(Online|Provider|Copy)' -count=1` debe comprobar los textos con catálogo activo/inactivo y streamer disponible/no disponible.

### Tests for User Story 3

- [X] T012 [US3] Añadir a `frontend/src/stores/appStore.test.ts` las pruebas de F-002 con temporizadores falsos: aviso nuevo a 1 s del anterior y vencimiento del primero; citar `data-model.md` → `ToastState.id`, `ToastState.kind`, `ToastState.message`, `ToastState.timer`. Deben fallar antes de T014 (depende de T004/T006 por compartir archivo).
- [X] T013 [US3] Ampliar `internal/app/app_test.go` con pruebas de F-008 para los tres estados de copy y el aviso de importación; citar `data-model.md` → `ProviderCopyState.catalog_enabled`, `ProviderCopyState.playback_available`, `ProviderCopyState.state_text`, `ProviderCopyState.import_notice`. Deben fallar antes de T015 (depende de T008 por compartir archivo).

### Implementation for User Story 3

- [X] T014 [US3] Implementar en `frontend/src/stores/appStore.ts` el temporizador por aviso de F-002: id local, limpieza del timer anterior y callback condicionado al id vigente; respetar `data-model.md` → `ToastState.id`, `ToastState.kind`, `ToastState.message`, `ToastState.timer` (depende de T012 y T006).
- [X] T015 [US3] Implementar en `internal/app/app.go` y `internal/music/ytmusic.go` los textos de F-008 para catálogo desactivado, activo con reproducción disponible y activo sin resolvedor, incluido el aviso de importación y la nota por defecto; respetar `data-model.md` → `ProviderCopyState.catalog_enabled`, `ProviderCopyState.playback_available`, `ProviderCopyState.state_text`, `ProviderCopyState.import_notice` (depende de T013 y T009).

**Checkpoint**: US3 funcional y verificable sin cambiar el comportamiento de reproducción.

---

## Phase 6: User Story 4 - Permiso de notificaciones Android sin repetición (Priority: P2)

**Goal**: En Android 13+ el permiso de notificaciones se solicita como máximo una vez por sesión/acción de reproducción y nunca en cada actualización periódica (F-006).

**Independent Test**: revisar `WailsBridge.java` y compilar Android; si hay dispositivo/emulador Android 13+, reproducir con permiso pendiente, concedido y denegado y contar las solicitudes.

### Implementation for User Story 4

- [X] T016 [P] [US4] Implementar en `build/android/app/src/main/java/com/wails/app/WailsBridge.java` la bandera de sesión `notificationPermissionRequested` y solicitar `POST_NOTIFICATIONS` solo si API 33+, permiso no concedido, reproducción activa y no solicitado antes; marcarla antes de llamar a `requestPermissions`; respetar `data-model.md` → `AndroidNotificationPermission.sdk_int`, `AndroidNotificationPermission.granted`, `AndroidNotificationPermission.requested_this_session`, `AndroidNotificationPermission.playback_active`.
- [X] T017 [US4] Verificar F-006: revisar el diff de `build/android/app/src/main/java/com/wails/app/WailsBridge.java`, compilar Android si SDK/NDK están disponibles y, si hay dispositivo, ejecutar el flujo de permiso concedido/denegado; si no hay dispositivo, registrar `blocked` y limitación; citar `data-model.md` → `AndroidNotificationPermission.sdk_int`, `AndroidNotificationPermission.granted`, `AndroidNotificationPermission.requested_this_session`, `AndroidNotificationPermission.playback_active` (depende de T016).

**Checkpoint**: US4 implementada con evidencia estática/compilación y limitación explícita si falta dispositivo.

---

## Phase 7: User Story 5 - Verificación continua de las pruebas de raíz (Priority: P3)

**Goal**: El pipeline ejecuta las pruebas del paquete raíz además de las suites existentes (F-005).

**Independent Test**: `grep -n 'go test \. -count=1' .github/workflows/ci.yml` encuentra el paso en el job Go y `go test . -count=1` pasa en local.

### Implementation for User Story 5

- [X] T018 [P] [US5] Añadir en `.github/workflows/ci.yml` un paso `go test . -count=1` dentro del job `go`, después de `go test ./cmd/stampversion -count=1` y antes de `go build`, sin añadir jobs, plataformas ni assets nuevos.
- [X] T019 [US5] Verificar F-005: revisar la estructura YAML de `.github/workflows/ci.yml`, ejecutar `go test . -count=1` en local y confirmar que las seis pruebas de raíz se ejecutan; registrar el resultado (depende de T018).

**Checkpoint**: US5 cubierta; CI ejecuta las pruebas de raíz sin cambiar el pipeline de release.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Actualizar documentación afectada, ejecutar la validación completa y cerrar la trazabilidad de los ocho hallazgos.

- [X] T020 [P] Actualizar `docs/TESTING.md` para documentar que la verificación continua ejecuta las pruebas del paquete raíz y los comandos de validación de esta feature (depende de T019).
- [X] T021 [P] Actualizar `docs/PROVIDERS.md` para describir la disponibilidad real de reproducción en línea de YouTube Music y el copy de estado/importación (depende de T015).
- [X] T022 Ejecutar la validación completa de `specs/002-fix-audit-findings/quickstart.md`: suites Go/frontend/E2E, pruebas dirigidas de F-001–F-008, compilación Android y prueba en dispositivo si existe; registrar resultados y limitaciones Android (`blocked`) sin presentar como verificado lo no ejecutado (depende de T006, T007, T009, T011, T014, T015, T017 y T019).
- [X] T023 Verificar el alcance y las restricciones de solo lectura: `git diff --name-only` no debe mostrar cambios en `internal/storage/migrations`, `build/windows`, `build/android/app/src/main/jniLibs`, `bin`, `.github/workflows/release.yml` ni `specs/001-project-bug-audit/report.md`; confirmar que solo se tocaron los archivos de `specs/002-fix-audit-findings/plan.md` y sus pruebas/docs (depende de T022).
- [X] T024 Consolidar la evidencia final de F-001–F-008, marcar las tareas completadas en `specs/002-fix-audit-findings/tasks.md` y verificar la trazabilidad según `data-model.md` → `AuditFix.finding_id`, `AuditFix.title`, `AuditFix.requirement_refs`, `AuditFix.gap_type`, `AuditFix.status`, `AuditFix.regression_case_ids`, `AuditFix.limitation_id`, `RegressionCase.id`, `RegressionCase.finding_id`, `RegressionCase.layer`, `RegressionCase.given`, `RegressionCase.when`, `RegressionCase.then`, `RegressionCase.command`, `RegressionCase.result`, `RegressionCase.evidence`; no afirmar `verified` sin evidencia (depende de T023).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; T001 y T002 pueden ejecutarse en paralelo.
- **Foundational (Phase 2)**: T003 depende de T001/T002; bloquea todas las historias.
- **User Stories (Phase 3–7)**: todas dependen de T003.
  - **US1 (P1)**: T004/T005 → T006/T007.
  - **US2 (P1)**: T008 → T009; T010 → T011.
  - **US3 (P2)**: T012 → T014; T013 → T015. Comparte `appStore.*` con US1 y `app.go`/`app_test.go` con US2; ejecutar después de US1/US2 o coordinar archivos.
  - **US4 (P2)**: T016 → T017; archivos Android independientes.
  - **US5 (P3)**: T018 → T019; workflow independiente.
- **Polish (Phase 8)**: T020–T024 dependen de las historias completadas; T022 es la validación integradora y T024 cierra la trazabilidad.

### Within Each User Story

- Las pruebas se escriben antes de la implementación y deben fallar antes del cambio correspondiente (F-001, F-002, F-003, F-004, F-008).
- F-006/F-007 no tienen framework de test Android en el repo; la evidencia mínima es compilación/revisión estática y prueba manual si hay dispositivo (FR-012).
- Cada historia termina en su checkpoint antes de pasar a la siguiente prioridad; US1 es el MVP.

### Parallel Opportunities

- Setup: T001 y T002.
- Foundational: ninguna (T003 bloquea).
- US1: T004 y T005 en paralelo; después T006 y T007 en paralelo (archivos distintos).
- US2: T008 y T010 en paralelo (archivos distintos); T009 depende de T008 y T011 de T010.
- US3: T012 y T013 pueden empezar en paralelo si US1/US2 ya crearon los archivos compartidos; T014 y T015 dependen de sus pruebas.
- US4 y US5: T016 y T018 pueden ejecutarse en paralelo con las historias de otros archivos una vez completada la base.
- Polish: T020 y T021 en paralelo; T022–T024 en secuencia.

---

## Parallel Example: User Story 1

```bash
# Pruebas de US1 en paralelo (archivos distintos):
# T004: frontend/src/stores/appStore.test.ts (F-001)
# T005: internal/app/collection_test.go (F-003)

# Implementaciones de US1 en paralelo tras sus pruebas:
# T006: frontend/src/stores/appStore.ts
# T007: internal/app/collection.go
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar T001–T003 (setup y línea base).
2. Completar US1: T004–T007.
3. Ejecutar las pruebas independientes de US1 y validar búsqueda fuera de orden + gate de reproducción.
4. Detenerse y revisar el incremento antes de continuar con US2.

### Incremental Delivery

1. Base lista (T001–T003).
2. US1 → probar y validar (F-001, F-003).
3. US2 → probar y validar (F-004, F-007).
4. US3 → probar y validar (F-002, F-008).
5. US4 → compilar/verificar Android (F-006).
6. US5 → verificar CI (F-005).
7. Polish → documentación, quickstart completo y cierre de trazabilidad.

### Parallel Team Strategy

Con más de un desarrollador, tras T003: US1 y US2 pueden avanzar en paralelo (archivos distintos), y US4/US5 también. US3 debe esperar o coordinar los archivos compartidos `appStore.ts`, `appStore.test.ts`, `app.go` y `app_test.go`.

---

## Notes

- `[P]` implica archivos distintos y sin dependencias pendientes.
- Las pruebas de regresión deben fallar antes del cambio y pasar después; no se aceptan como evidencia los resultados de dispositivo no ejecutados.
- No se modifican `specs/001-project-bug-audit/report.md`, migraciones, assets de release ni versionado.
- Los archivos de evidencia y comandos están en `specs/002-fix-audit-findings/quickstart.md` y `specs/002-fix-audit-findings/contracts/fix-regression.md`.

---

## Phase 9: Convergence

- [ ] T025 Actualizar los conteos de pruebas en `docs/TESTING.md` (Go interno: 295 pruebas de nivel superior; frontend: 252 pruebas Vitest en 35 archivos) para que coincidan con las suites actuales per FR-011 (partial)
