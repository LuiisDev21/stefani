# Tasks: Audio Android, catálogo público y cuenta de Google opcional

**Input**: Design documents from `specs/005-android-audio-account/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/audio-bridge-contract.md, contracts/catalog-account-contract.md, contracts/mobile-ui-contract.md, quickstart.md

**Tests**: Incluidas porque la spec (FR-024) y el plan exigen pruebas automatizadas por capa y verificación en dispositivo real/TinyDroid.

**Organization**: Tareas agrupadas por historia de usuario para permitir implementación y prueba independientes. `[P]` indica archivos distintos sin dependencias entre sí; las dependencias reales se indican en la descripción.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencias)
- **[Story]**: Historia de usuario (`US1`…`US5`)
- Cada tarea incluye una ruta de archivo concreta

## Path Conventions

- Backend Go: `internal/...`, `main.go`, `platform_android.go`, `platform_other.go`
- Frontend: `frontend/src/...`, pruebas `frontend/src/**/*.test.ts(x)`, E2E `frontend/e2e/`
- Android: `build/android/app/src/main/java/com/wails/app/...`, pruebas JVM `build/android/app/src/test/java/com/wails/app/...`, `build/android/app/src/main/AndroidManifest.xml`
- Documentación: `docs/...`, artefactos de feature `specs/005-android-audio-account/...`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Tipos compartidos que consumen varias historias (catálogo público, audio y cuenta).

- [X] T001 [P] Crear `internal/catalog/types.go` con los tipos compartidos `Collection`, `Shelf`, `ShelfItem` y `ArtistSearch` (campos y JSON tags alineados con `data-model.md`), sin lógica de transporte.
- [X] T002 [P] Añadir en `frontend/src/lib/types.ts` los tipos `AudioCapabilities` y la unión `LoginIssue` (`blocked`, `cancelled`, `closed`, `network`, `not_confirmed`, `not_opened`) que consumirán `api.ts`, `audioStore`, `playerStore` y la UI de cuenta.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Transporte anónimo de InnerTube, parsers compartidos y sesión de cuenta inyectable. Sin esta base no se pueden completar US2, US3 ni US4.

**⚠️ CRITICAL**: Completar T003–T005 antes de las historias que dependen de ellos (US2/US3/US4). US1 puede comenzar tras Setup.

- [X] T003 [P] Añadir `BrowseDocument(ctx, browseID)` y `SearchDocument(ctx, query, params)` anónimos en `internal/music/ytmusic.go` usando las credenciales `WEB_REMIX` existentes y sin cookies; añadir pruebas con `httptest` en `internal/music/ytmusic_test.go`.
- [X] T004 [P] Mover los tipos/parsers compartidos de colección, artista y home a `internal/catalog/parse.go`; hacer que `internal/ytaccount/collection.go` y `internal/ytaccount/home.go` deleguen en `internal/catalog` con alias de tipos para conservar el contrato de `internal/app` y el comportamiento de escritorio; añadir pruebas en `internal/catalog/parse_test.go`.
- [X] T005 [P] Implementar `SessionStore` y `NewWithStore(secret.Store)` en `internal/ytaccount/session_store.go` para leer/escribir/borrar la sesión JSON de cookies `.youtube.com`; la clave concreta la decide el store inyectado y el store Android dedicado usa exactamente `stefani:ytaccount.session` sin el prefijo de `keyringService()`. Añadir pruebas en `internal/ytaccount/session_store_test.go` y conservar `New(profiles...)` de escritorio sin cambios.

**Checkpoint**: Transporte anónimo, parsers compartidos y sesión inyectable listos. US1 puede implementarse en paralelo con US2/US4.

---

## Phase 3: User Story 1 - Ecualizador y salida de audio reales en Android (Priority: P1) 🎯 MVP

**Goal**: Reproducir audio Android a través del loopback CORS/Range y el grafo Web Audio existente, con fallback sin efectos si el loopback no es alcanzable, y mostrar en Ajustes > Audio todos los controles de escritorio con persistencia inmediata.

**Independent Test**: En Android con loopback disponible, activar ecualizador, cambiar preset, mover bandas/preamplificador, normalizar/mono/balance/fundido y comprobar sonido, persistencia y reproducción en segundo plano; en un entorno sin loopback (TinyDroid o `AudioCapabilities.processed=false`), comprobar aviso y reproducción sin silencio.

### Tests for User Story 1

- [X] T006 [P] [US1] Añadir pruebas Go de `/health`, CORS, `Range`/`206`/`416` y refresh del proxy en `internal/media/media_test.go` (contrato `contracts/audio-bridge-contract.md`).
- [X] T007 [P] [US1] Añadir pruebas Go de `AudioCapabilities` y `ResolvePlaybackURL(trackID, refresh, processed)` para local/online y procesado/fallback en `internal/app/android_playback_test.go` y `internal/app/audio_test.go`.
- [X] T008 [P] [US1] Añadir pruebas Vitest de sondeo/fallback en `frontend/src/stores/audioStore.test.ts` y de `crossOrigin`, URL procesada, fallback y retry en `frontend/src/stores/playerStore.test.ts`.
- [X] T009 [P] [US1] Añadir pruebas Vitest de `MobileAudioSection`/`AudioPanel` en estado listo y no soportado en `frontend/src/features/mobile/MobileSettingsView.test.tsx`.
- [X] T010 [P] [US1] Crear `frontend/e2e/mobile-audio.spec.ts` con Ajustes > Audio, cambio de controles, persistencia y aviso de fallback usando `?mobile=1` y `AudioCapabilities` simulado.

### Implementation for User Story 1

- [X] T011 [US1] Implementar `GET /health` y `HealthURL()` en `internal/media/server.go` (204, token, CORS `*`, `no-store`) conservando Range/CORS/proxy de `internal/media/stream.go`; verificar con T006.
- [X] T012 [US1] Implementar `AudioCapabilitiesDTO`, `ResolvePlaybackURL(trackID, refresh, processed)`, `MediaProbeURL` y el arranque del media server Android en `internal/app/audio.go`, `internal/app/app.go`, `internal/app/dto.go`, `main.go` y `platform_android.go`; mantener `TrackDTO.AudioURL` local relativo en `withAudioURL`. Citar `data-model.md → AudioCapabilitiesDTO.processed`, `AudioCapabilitiesDTO.probeUrl`, `AudioCapabilitiesDTO.reason`, `MediaSource.path`, `MediaSource.url`, `MediaSource.refresh`.
- [X] T013 [US1] Actualizar `frontend/src/lib/api.ts` y `frontend/src/lib/types.ts` para `audioCapabilities()` y `playbackUrl(trackId, refresh, processed)`; ajustar llamadas existentes y pruebas de API.
- [X] T014 [US1] Implementar el sondeo de capacidades, attach condicional del grafo y estado `unsupported` en `frontend/src/stores/audioStore.ts`; quitar el retorno temprano de Android en `frontend/src/features/settings/AudioPanel.tsx`. Conservar el esquema citado en `data-model.md → AudioSettings.version`, `AudioSettings.eq.enabled`, `AudioSettings.eq.preset`, `AudioSettings.eq.bands`, `AudioSettings.eq.preamp`, `AudioSettings.output.normalize`, `AudioSettings.output.mono`, `AudioSettings.output.balance`, `AudioSettings.output.crossfade`.
- [X] T015 [US1] Implementar la ruta Android en `frontend/src/stores/playerStore.ts`: `crossOrigin="anonymous"` antes de `src`, URL procesada para local/descargado/online, fallback directo/asset y reintento con `refresh`; ordenar `useAudio.load()` antes de `restoreSession()` en `frontend/src/stores/appStore.ts`; conservar pausa/reset al cambiar de pista y el fundido solo entre pistas locales/descargadas consecutivas (no en salto manual).
- [X] T016 [US1] Reutilizar `AudioPanel` en `frontend/src/features/mobile/MobileSettingsView.tsx` (`MobileAudioSection`) con estados carga/listo/no soportado, guardado inmediato, objetivos táctiles ≥44 px y adaptación en `frontend/src/features/mobile/mobile.css`; ocultar el `SectionTitle` de escritorio y no añadir botón «Guardar cambios».
- [ ] T017 [US1] Añadir cobertura de regresión de ciclo de vida y salida de audio en `frontend/src/stores/playerStore.test.ts` y `frontend/src/features/settings/AudioPanel.test.tsx`: cambio de pista, pausa/reanudación, pantalla apagada/encendida simulada, fundido en salto manual y error de carga con reintento una sola vez. Ejecutar en dispositivo real una muestra de al menos 20 cambios de audio y registrar tiempo (<1 s), silencios/cortes/reinicios; exigir ≥95 % dentro de 1 s y 0 silencios/cortes, guardando el resultado en `docs/TESTING.md`/`specs/005-android-audio-account/quickstart.md` (sin telemetría).
- [X] T018 [US1] Actualizar llamadas y pruebas Go afectadas por la nueva firma de `ResolvePlaybackURL` en `internal/app/android_playback_test.go`, `internal/app/app_test.go` y `internal/app/collection_test.go`; ejecutar `go test ./internal/media/... ./internal/app/... -count=1` y corregir hasta verde.

**Checkpoint**: US1 funcional y verificable de forma independiente; Ajustes > Audio de escritorio conserva su comportamiento.

---

## Phase 4: User Story 2 - Perfil de artista y catálogo público sin cuenta (Priority: P1)

**Goal**: Abrir artistas, álbumes, playlists públicas y mixes públicos mediante InnerTube anónimo sin pedir cuenta ni mostrar errores de cuenta/Windows, manteniendo el fallback autenticado solo para playlists privadas.

**Independent Test**: Sin cuenta conectada, abrir un artista desde el reproductor, una fila y la búsqueda; abrir un álbum, una playlist pública y un mix; reproducir una pista y volver atrás. Comprobar que no aparece ningún mensaje de cuenta ni de Windows.

### Tests for User Story 2

- [X] T019 [P] [US2] Añadir pruebas Go del cliente público `internal/catalog` (búsqueda de artista, colección de artista/álbum/playlist, discografía `MPAD`, mix/radio y errores) en `internal/catalog/client_test.go` y `internal/catalog/parse_test.go`.
- [X] T020 [P] [US2] Añadir pruebas Go de `OpenArtist` y `OpenCollection` sin cuenta, con fallback autenticado solo para playlist privada y sin errores de cuenta en rutas públicas, en `internal/app/collection_test.go`.
- [X] T021 [P] [US2] Añadir pruebas Vitest de estados vacío/error de colección pública y Playwright de artista/álbum/playlist sin cuenta en `frontend/src/features/collection/CollectionView.test.tsx` y `frontend/e2e/mobile-catalog.spec.ts`.

### Implementation for User Story 2

- [X] T022 [US2] Implementar `internal/catalog/client.go` con `FindArtist`, `Collection`, `Mix` y errores `ErrNotFound`/`ErrUnavailable`/`ErrNotPublic`, usando `music.YTMusic.BrowseDocument`/`SearchDocument` sin cookies. Citar `data-model.md → Collection.id`, `Collection.title`, `Collection.subtitle`, `Collection.artist`, `Collection.artistId`, `Collection.cover`, `Collection.kind`, `Collection.meta`, `Collection.tracks`, `Collection.shelves`, `Shelf.title`, `Shelf.items`, `ShelfItem.title`, `ShelfItem.subtitle`, `ShelfItem.artist`, `ShelfItem.cover`, `ShelfItem.videoId`, `ShelfItem.listId`, `ShelfItem.artistId`, `ShelfItem.artworkCard`, `ArtistSearch.name`, `ArtistSearch.artistId`.
- [X] T023 [US2] Integrar `Catalog` en `internal/app/app.go` y `main.go`; reescribir `OpenArtist` y `OpenCollection` en `internal/app/collection.go` para usar catálogo público primero y fallback de cuenta solo si hay sesión y la lectura pública no devuelve pistas; conservar `PlayCollection`/`PlayShelfItem` y los DTOs.
- [X] T024 [US2] Actualizar `frontend/src/features/collection/CollectionView.tsx` y `frontend/src/stores/appStore.ts` para mostrar estados vacío/error públicos («no encontramos ese artista», «no se pudo abrir esta colección») sin mencionar cuentas/Windows, conservar reproducción y Atrás, y mantener el comportamiento de escritorio.
- [X] T025 [US2] Añadir manejo de mixes/radio pública en `internal/app/collection.go`/`internal/app/autoplay.go` y en las tarjetas de `frontend/src/features/mobile/MobileHome.tsx` (un `RDAMVM` usa radio; una tarjeta sin destino reproducible se descarta), con pruebas en `internal/app/collection_test.go` y `frontend/src/features/mobile/MobileHome.test.tsx`.
- [X] T026 [US2] Verificar la regresión de escritorio de `ytaccount`/colecciones en `internal/ytaccount/collection_test.go`, `internal/ytaccount/home_test.go` y `frontend/e2e/app.spec.ts`; corregir cualquier diferencia de comportamiento de escritorio.

**Checkpoint**: US2 funcional sin cuenta; las rutas públicas no dependen de `ytaccount` y las privadas conservan el fallback autenticado.

---

## Phase 5: User Story 3 - Recomendaciones, mixes y «Escuchar de nuevo» sin cuenta (Priority: P2)

**Goal**: Usar el historial local para «Escuchar de nuevo», permitir iniciar mixes/radio desde una pista sin cuenta y fusionar las filas de cuenta sin duplicados cuando exista sesión.

**Independent Test**: Sin cuenta, reproducir una pista, verla en «Escuchado hace poco», iniciar un mix desde la pista y comprobar la cola; con cuenta, comprobar que «Escuchar de nuevo» de la cuenta y el historial local se fusionan sin duplicados.

### Tests for User Story 3

- [X] T027 [P] [US3] Añadir pruebas Go de `AutoplayTracks` con radio anónima y de `RecentlyPlayed`/historial local sin cuenta en `internal/app/autoplay_test.go` y `internal/app/app_test.go`.
- [X] T028 [P] [US3] Añadir pruebas Vitest de `MobileHome` sin cuenta (historial local) y con cuenta (fusión/dedupe) en `frontend/src/features/mobile/MobileHome.test.tsx`.
- [X] T029 [P] [US3] Crear `frontend/e2e/mobile-home.spec.ts` para «Escuchado hace poco», mix desde pista sin cuenta y estado sin conexión. Medir al menos 10 intentos de mix/recomendación con conexión y registrar cuántos llenan la cola con ≥1 pista reproducible; exigir ≥90 % con conexión y 100 % de estado comprensible sin conexión, documentando el resultado en `quickstart.md`/`docs/TESTING.md`.

### Implementation for User Story 3

- [X] T030 [US3] Implementar el helper de historial/fusión en `frontend/src/features/mobile/replay.ts` y usarlo en `frontend/src/features/mobile/MobileHome.tsx`: sin cuenta usar `recently` local; con cuenta fusionar la fila «Escuchar de nuevo» de `homeFeed` con las locales por `provider:providerId`, primero la cuenta y luego lo local faltante. Citar `data-model.md → PlaybackHistoryEntry.trackId`, `PlaybackHistoryEntry.playedAt`, `PlaybackHistoryEntry.durationListenedMs`, `ReplayShelf.tracks`, `HomeFeed.shelves`.
- [X] T031 [US3] Añadir la acción de mix desde una pista en `frontend/src/features/mobile/MobileNowPlaying.tsx` y `frontend/src/features/mobile/MobileTrackList.tsx` llamando a `AutoplayTracks` (límite existente), con estado vacío/error «No hay un mix disponible para esta canción» y conservación de la cola.
- [X] T032 [US3] Ajustar `frontend/src/stores/appStore.ts` y `frontend/src/features/mobile/MobileHome.tsx` para tarjetas públicas/mixes sin pedir cuenta, y para que un fallo de recomendaciones no oculte biblioteca/historial local; añadir pruebas de estado sin conexión.
- [X] T033 [US3] Añadir pruebas de regresión de `AutoplayTracks` y home de escritorio en `internal/app/autoplay_test.go` y `frontend/src/features/home/HomeView.test.tsx`; confirmar que no se cambia el orden ni el contrato de escritorio.

**Checkpoint**: US3 funcional sin cuenta; «Escuchar de nuevo» local y mixes públicos/radio disponibles; la cuenta solo enriquece.

---

## Phase 6: User Story 4 - Cuenta de Google opcional en Android (Priority: P2)

**Goal**: Conectar/cerrar sesión de Google en Android con un WebView dedicado, guardar la sesión solo en el almacén seguro, mostrar estados claros y mantener la cuenta como opcional.

**Independent Test**: Abrir Ajustes > Cuenta, conectar (o recibir bloqueo de Google), ver nombre/correo/avatar/playlists si conecta, reiniciar y conservar sesión, cerrar sesión y comprobar que las funciones públicas/locales siguen y que no hay secretos en SQLite/config/logs.

### Tests for User Story 4

- [X] T034 [P] [US4] Ampliar en `internal/ytaccount/session_store_test.go` las pruebas de `SessionStore`/`NewWithStore` creadas en T005 (load/save/clear/revoked) y añadir pruebas de `AccountStatus`/issues en `internal/app/account_test.go`.
- [X] T035 [P] [US4] Añadir pruebas JVM de parseo de cookies `.youtube.com`, detección de bloqueo/cancelación/error y mapeo de issues en `build/android/app/src/test/java/com/wails/app/GoogleLoginActivityTest.java`.
- [X] T036 [P] [US4] Añadir pruebas Vitest de `MobileAccountSection` (sin cuenta/conectando/conectada/bloqueada/cancelada/caducada) y de `appStore` Android connect/signout en `frontend/src/features/mobile/MobileSettingsView.test.tsx` y `frontend/src/stores/appStore.test.ts`, incluyendo que `connectAccount` Android no llama a `api.connectAccount()` y que `account:closed` mapea `issue` a `loginIssue`.
- [X] T037 [P] [US4] Crear `frontend/e2e/mobile-account.spec.ts` para estados de cuenta, bloqueo simulado, connect/signout Android con puente simulado sin llamar a `api.connectAccount()`, limpieza de sesión/cookies e importación de una playlist con verificación de reproducción/descarga usando datos simulados o una pista local, usando `?mobile=1`.

### Implementation for User Story 4

- [X] T038 [US4] Integrar la sesión Android y los issues en `internal/ytaccount/client.go`, `internal/app/account.go`, `internal/app/dto.go`, `platform_android.go` y `main.go`: elegir `NewWithStore(storeDedicado)` con la clave fija `stefani:ytaccount.session` (sin el prefijo de `keyringService()`), añadir `ClearSession()`, hacer `ConnectAccount` Android no-op (`return nil`) y conservar `New(loginProfile)` en escritorio; reutilizar `SessionStore`/`NewWithStore` de T005. Citar `data-model.md → AccountDTO.connected`, `AccountDTO.name`, `AccountDTO.email`, `AccountDTO.avatar`, `AccountDTO.playlists`, `AccountDTO.locked`, `AccountDTO.connecting`, `AccountDTO.expired`, `AccountDTO.loginIssue`, `AccountPlaylistDTO.id`, `AccountPlaylistDTO.title`, `AccountPlaylistDTO.subtitle`, `AccountPlaylistDTO.cover`, `AccountSession.cookies[]`, `AccountSession.cookies[].name`, `AccountSession.cookies[].value`, `AccountSession.cookies[].domain`, `AccountSession.cookies[].path`, `AccountSession.cookies[].secure`.
- [X] T039 [US4] Implementar `build/android/app/src/main/java/com/wails/app/GoogleLoginActivity.java`: WebView dedicado, URL `ServiceLogin` con `continue=https://music.youtube.com/`, `CookieManager`, captura de cookies `.youtube.com` con `SAPISID`/`__Secure-1PAPISID`, guardado en la clave fija `stefani:ytaccount.session` vía puente seguro (sin depender de `STEFANI_KEYRING_SERVICE`), detección de `blocked`/`cancelled`/`closed`/`network`/`not_confirmed`, evento `account:closed` sin cookies y cierre; registrar la actividad no exportada en `build/android/app/src/main/AndroidManifest.xml`.
- [X] T040 [US4] Exponer `stefaniStartGoogleLogin()` y `stefaniClearGoogleSession()` en `build/android/app/src/main/java/com/wails/app/WailsJSBridge.java` (y método puente necesario en `WailsBridge.java`) y declarar el puente en `frontend/src/lib/androidBridge.ts`; nunca pasar cookies por JS.
- [X] T041 [US4] Implementar en `frontend/src/stores/appStore.ts` las ramas Android de `connectAccount`/`signOutAccount`/evento `account:closed`: `connectAccount` NO llama a `api.connectAccount()` y usa `window.wails.stefaniStartGoogleLogin()`; `signOutAccount` llama a `api.signOutAccount()` y luego a `window.wails.stefaniClearGoogleSession()`; limpiar playlists/feed de cuenta y conservar biblioteca/historial. Implementar la UI real de `MobileAccountSection` en `frontend/src/features/mobile/MobileSettingsView.tsx` (estados, textos, importar playlists, objetivos ≥44 px, 200 % de texto) y verificar que una playlist importada se reproduce y descarga con el gestor existente (FR-019); conservar el flujo WebView2 de escritorio.
- [X] T042 [US4] Añadir en `frontend/src/features/mobile/MobileSettingsView.tsx` (`MobileAccountSection`) y `frontend/src/stores/appStore.ts` los textos/estados para `blocked`/`cancelled`/`network`/`not_confirmed`/`expired`, y en `GoogleLoginActivity.java`/`WailsJSBridge.java` la limpieza de sesión/cookies al cerrar sesión; no modificar `frontend/src/features/settings/SettingsView.tsx` de escritorio.
- [X] T043 [US4] Añadir una verificación automatizada de seguridad en `internal/app/account_test.go` y `internal/ytaccount/session_store_test.go`: las cookies nunca aparecen en DTOs, errores, SQLite, config ni logs; el cierre de sesión borra la clave segura y deja las funciones públicas/locales disponibles.

**Checkpoint**: US4 funcional con cuenta opcional; si Google bloquea el login, la UI muestra `blocked` y todo lo público/local sigue operativo.

---

## Phase 7: User Story 5 - Audio espacial en Android (Priority: P2)

**Goal**: Ofrecer en Android los mismos modos y parámetros de audio espacial que escritorio con efecto equivalente y aviso claro si el dispositivo/entorno no puede aplicarlo.

**Independent Test**: Con `processingEnabled=true`, activar audio espacial, recorrer los 6 modos y mover intensidad/mezcla/velocidad/distancia/reverberación/amplitud/dirección; comprobar cambio perceptible, persistencia y ausencia de silencios. Con `processingEnabled=false`, comprobar aviso y reproducción sin efectos.

### Tests for User Story 5

- [X] T044 [P] [US5] Añadir pruebas Vitest de los controles espaciales en Android y del estado no soportado en `frontend/src/features/settings/AudioPanel.test.tsx` y `frontend/src/stores/audioStore.test.ts`.
- [X] T045 [P] [US5] Ampliar `frontend/e2e/mobile-audio.spec.ts` con los 6 modos espaciales, parámetros, persistencia y aviso de fallback.

### Implementation for User Story 5

- [X] T046 [US5] Ajustar `frontend/src/features/settings/AudioPanel.tsx`, `frontend/src/stores/audioStore.ts` y `frontend/src/features/mobile/mobile.css` para que los modos/parámetros espaciales funcionen con el grafo Android cuando hay procesamiento y muestren el aviso no bloqueante cuando no; conservar la persistencia inmediata. Citar `data-model.md → AudioSettings.spatial.enabled`, `AudioSettings.spatial.mode`, `AudioSettings.spatial.intensity`, `AudioSettings.spatial.mix`, `AudioSettings.spatial.speed`, `AudioSettings.spatial.direction`, `AudioSettings.spatial.distance`, `AudioSettings.spatial.reverb`, `AudioSettings.spatial.width`.
- [X] T047 [US5] Verificar el comportamiento del grafo espacial en `frontend/src/audio/engine.ts`/`frontend/src/audio/outputStage.ts` y añadir una prueba de que el audio no queda silencioso al activar/cambiar un modo o al cambiar de salida; documentar la limitación de efecto equivalente en `docs/ANDROID.md` (se completa en Phase 8).

**Checkpoint**: US5 funcional sobre la base de US1; el audio espacial no silencia ni bloquea el ecualizador/salida.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Documentación, regresión completa, evidencia real y limpieza.

- [X] T048 [P] Actualizar `docs/ANDROID.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` y `docs/TESTING.md` con el flujo loopback/fallback, catálogo público, historial local, login Android, limitaciones (TinyDroid/Google bloqueado) y comandos de validación.
- [X] T049 [P] Ejecutar la regresión Go completa (`go test ./internal/... -count=1`, `go vet ./...`) y corregir fallos en `internal/...`/`main.go`/`platform_*.go`.
- [X] T050 [P] Ejecutar la regresión frontend completa (`pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build`, `pnpm exec playwright test`) y corregir fallos en `frontend/src/...`/`frontend/e2e/...`, incluida la suite de escritorio.
- [X] T051 [P] Construir e instalar el APK Android (`wails3 task android:build ARCH=arm64`, `wails3 task android:assemble:apk`, `adb install -r bin/stefani.apk`) y validar en dispositivo real/TinyDroid los escenarios de `specs/005-android-audio-account/quickstart.md`; registrar evidencia, mediciones de SC-002/SC-006/SC-007 y limitaciones reales en `docs/ANDROID.md` y `docs/TESTING.md`.
- [X] T052 [P] Revisar seguridad/privacidad en `internal/app/account.go`, `internal/ytaccount/session_store.go`, `build/android/app/src/main/java/com/wails/app/GoogleLoginActivity.java`, `build/android/app/src/main/AndroidManifest.xml` y `frontend/src`: sin cookies/tokens en logs/SQLite/config/JS, sin permisos nuevos, sin telemetría ni cuentas propias.
- [X] T053 [P] Limpiar scripts/artefactos temporales de pruebas (`.tmp-*`, `test-results`, forwards ADB) y ejecutar la auditoría de regresión de escritorio comparando `git diff` de archivos compartidos; documentar en `specs/005-android-audio-account/quickstart.md` cualquier limitación no verificada.
- [X] T054 [P] Crear `frontend/e2e/mobile-settings-matrix.spec.ts` y validar Ajustes > Audio y Ajustes > Cuenta en 360 px de ancho, 200 % de escala de texto y los nueve temas, comprobando controles alcanzables, sin scroll horizontal ni desbordes; ejecutar la misma matriz en dispositivo real/TinyDroid y registrar evidencia/limitaciones en `docs/TESTING.md` y `specs/005-android-audio-account/quickstart.md`.
- [X] T055 [P] Revisar en `specs/005-android-audio-account/tasks.md` que todos los campos restringidos de `data-model.md` tengan tarea implementadora y que las pruebas de `specs/005-android-audio-account/quickstart.md` estén ejecutadas o marcadas como limitación; actualizar los checkboxes de `specs/005-android-audio-account/tasks.md`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sin dependencias; puede iniciar de inmediato.
- **Foundational (Phase 2)**: Depende de Setup; T003–T005 bloquean US2/US3/US4. US1 puede comenzar tras Setup.
- **User Stories (Phase 3+)**: US1 y US2 pueden avanzar en paralelo tras Setup/Foundational según disponibilidad; US3 depende de US2 (catálogo público) y de la radio existente; US4 depende de T005 (sesión inyectable) y puede avanzar en paralelo con US2; US5 depende de US1 (grafo Android y `AudioCapabilities`).
- **Polish (Phase 8)**: Depende de todas las historias deseadas completadas.

### User Story Dependencies

- **US1 (P1, MVP)**: Setup; no depende de US2–US5. Bloquea a US5.
- **US2 (P1)**: Setup + T003/T004; no depende de US1. Bloquea a US3 para las tarjetas/colecciones públicas.
- **US3 (P2)**: Setup + US2 (catálogo público) + `AutoplayTracks` existente; puede probarse independientemente con historial local.
- **US4 (P2)**: Setup + T005; no depende de US1/US2; puede probarse con cuenta bloqueada/sin cuenta sin tocar catálogo.
- **US5 (P2)**: US1 (procesamiento/fallback y `AudioPanel`); no depende de US2–US4.

### Within Each User Story

- Tests antes de implementación (T006–T010, T019–T021, T027–T029, T034–T037, T044–T045).
- Modelos/tipos → servicios → integración → pruebas de regresión.
- Cada historia se valida en su checkpoint antes de pasar a la siguiente prioridad.

### Parallel Opportunities

- Setup: T001 y T002 en paralelo.
- Foundational: T003, T004 y T005 en paralelo (archivos distintos; T004/T005 tocan `internal/ytaccount` en archivos distintos, coordinar si se solapan tipos).
- US1: T006–T010 en paralelo; T011 y T012 pueden empezar tras T006/T007; T013–T016 tras T012.
- US2: T019–T021 en paralelo; T022–T026 tras T003/T004.
- US3: T027–T029 en paralelo; T030–T033 tras T022/T023.
- US4: T034–T037 en paralelo; T038–T043 tras T005/T034/T035.
- US5: T044–T045 en paralelo; T046–T047 tras T014/T016.

---

## Parallel Example: User Story 1

```bash
# Pruebas en paralelo
Task: "T006 Go media health/CORS/Range tests"
Task: "T007 Go AudioCapabilities/ResolvePlaybackURL tests"
Task: "T008 Vitest audioStore/playerStore tests"
Task: "T009 Vitest MobileAudioSection tests"
Task: "T010 Playwright mobile-audio.spec.ts"

# Implementación en paralelo cuando no comparten archivo
Task: "T011 /health y HealthURL en internal/media"
Task: "T013 api.ts audioCapabilities/playbackUrl"
Task: "T016 MobileAudioSection + mobile.css"
```

## Parallel Example: User Story 2

```bash
Task: "T019 Go internal/catalog client/parse tests"
Task: "T020 Go OpenArtist/OpenCollection tests"
Task: "T021 Vitest/Playwright public catalog tests"
Task: "T022 internal/catalog/client.go"
```

## Parallel Example: User Story 4

```bash
Task: "T034 Go session store/account tests"
Task: "T035 JVM GoogleLoginActivity tests"
Task: "T036 Vitest MobileAccountSection/appStore tests"
Task: "T037 Playwright mobile-account.spec.ts"
Task: "T039 GoogleLoginActivity.java"
Task: "T040 WailsJSBridge + androidBridge.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup) y Phase 2 (Foundational, al menos T003–T005 para no bloquear después).
2. Completar Phase 3: US1.
3. **STOP and VALIDATE**: ejecutar T006–T010, `go test ./internal/media/... ./internal/app/...`, Vitest de audio y `quickstart.md` §4.1 en dispositivo real/TinyDroid.
4. Entregar/demostrar el MVP de audio Android con fallback.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → audio Android real con fallback (MVP).
3. US2 → artistas y catálogo público sin cuenta.
4. US3 → historial local, «Escuchar de nuevo» y mixes sin cuenta.
5. US4 → cuenta Google Android opcional y login bloqueado controlado.
6. US5 → audio espacial Android.
7. Phase 8 → documentación, regresión, dispositivo real y limpieza.

### Parallel Team Strategy

Con varios desarrolladores:

1. Equipo completa Setup + Foundational.
2. Developer A: US1; Developer B: US2; Developer C: US4 (tras T005).
3. Tras US2, Developer B continúa US3; tras US1, Developer A continúa US5.
4. Integrar y ejecutar Phase 8 entre todos.

---

## Notes

- `[P]` = archivos distintos y sin dependencia de una tarea incompleta.
- Las tareas de test se escriben antes de la implementación correspondiente y deben fallar antes de implementar.
- No se añaden migraciones, permisos, dependencias ni telemetría; la sesión Google solo vive en el almacén seguro.
- No se modifica el flujo de escritorio; cada checkpoint incluye regresión desktop cuando aplique.
- Cualquier verificación no ejecutada (por ejemplo, login real bloqueado por Google o audio en un dispositivo no disponible) se registra como limitación en `docs/ANDROID.md`/`docs/TESTING.md`, no se declara verificada.

## Phase 9: Convergence

- [X] T056 Corregir la fusión de «Escuchado hace poco» para conservar el proveedor y el ID local de cada pista (no convertir pistas `local`/`demo` en `videoId` de YTMusic ni enviarlas por `api.playShelfItem`), añadir una prueba con una pista `provider: "local"` junto a una fila de cuenta y verificar que se reproduce sin duplicarla per FR-013/FR-011/T030 (contradicts).
- [X] T057 Completar la cobertura de cuenta Android de T035–T037: pruebas JVM de cancelación/error y mapeo de issues en `GoogleLoginActivityTest.java`; Vitest de estados conectado/conectando/cancelada/caducada y del evento `account:closed` en `MobileSettingsView.test.tsx`/`appStore.test.ts`; E2E `mobile-account.spec.ts` con bloqueo simulado, connect/signout por puente sin llamar a `api.connectAccount()`, limpieza de sesión/cookies e importación de playlist con reproducción/descarga; conservar FR-015/FR-016/FR-019 y SC-007/SC-008/SC-009 per FR-015/FR-016/FR-019/T035-T037 (partial).
- [ ] T058 Ejecutar en un Android físico la medición de T017/SC-002: al menos 20 cambios de audio, registrar tiempos (<1 s), silencios/cortes/reinicios, exigir ≥95 % dentro de 1 s y 0 silencios, y anotar el resultado en `docs/TESTING.md`/`quickstart.md`; TinyDroid solo cubre el fallback per SC-002/FR-002/FR-004/T017 (partial).
- [ ] T059 Completar la verificación en dispositivo físico/TinyDroid de T051/T054: escenarios de quickstart (login real o bloqueo, catálogo/mix real, descarga de playlist importada) y matriz 360 px/200 %/9 temas con escala real de texto; registrar evidencia y limitaciones en `docs/TESTING.md`/`quickstart.md`/`validation.md`; TinyDroid no permite `wm size` per FR-024/SC-011/T051/T054 (partial).
- [X] T060 Crear `internal/app/audio_test.go` y cubrir en Go `ResolvePlaybackURL` para pistas online y para `processed` verdadero/falso y `refresh`, además de los casos local/online ya exigidos por T007 per FR-001/FR-002/T007 (missing).
- [X] T061 Añadir pruebas de `internal/media/media_test.go` para respuestas `416` y para el rechazo `405` con cabecera `Allow` en `/health` y `/media`, completando T006/T011 per FR-001/FR-005/T006/T011 (partial).
- [X] T062 Añadir en `AudioPanel.test.tsx` la cobertura de ciclo de vida/salida que cita T017 y en `playerStore.test.ts` simular un fundido pendiente antes del salto manual para comprobar que se cancela de verdad, no solo que cambia la pista per FR-002/FR-003/FR-004/T017 (partial).
- [X] T063 Ampliar la verificación de seguridad de T043 para capturar también los logs y comprobar que el marcador de cookie no aparece en ellos, además de DTOs, errores, SQLite y config per FR-017/SC-009/T043 (partial).
- [X] T064 Actualizar `docs/ROADMAP.md` para marcar la cuenta de Google Android como disponible y sustituir el aviso obsoleto de que ecualizador/espacial no están disponibles en Android por el alcance real de 005, con referencia a `docs/ANDROID.md`/`validation.md` per FR-023/T048 (partial).

## Phase 10: Convergence

- [ ] T065 Ejecutar en un Android físico la medición audible pendiente de T017/T058/SC-002: al menos 20 cambios de audio, registrar tiempos (<1 s), silencios/cortes/reinicios, exigir ≥95 % dentro de 1 s y 0 silencios, y actualizar `docs/TESTING.md`/`quickstart.md`; TinyDroid solo cubre el fallback per SC-002/FR-002/FR-004/T017/T058 (partial).
- [ ] T066 Completar en dispositivo físico la verificación pendiente de T059/T051/T054/FR-024/SC-011: login real o bloqueo, catálogo/mix real, descarga real de la playlist importada y matriz 360 px/200 %/9 temas con escala real de texto; registrar evidencia y limitaciones en `docs/TESTING.md`/`quickstart.md`/`validation.md`; TinyDroid no permite `wm size` per FR-024/SC-011/T051/T054/T059 (partial).
