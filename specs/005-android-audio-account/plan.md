# Implementation Plan: Audio Android, catálogo público y cuenta de Google opcional

**Branch**: `005-android-audio-account` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/005-android-audio-account/spec.md`

## Summary

Entregar paridad real de audio en Android reutilizando el servidor de medios loopback existente (`internal/media`) como origen CORS/Range para el `<audio>` y el grafo de Web Audio ya existente (`audioEngine`/`AudioPanel`), con fallback explícito sin efectos cuando el loopback no sea alcanzable (TinyDroid). Desbloquear artistas, álbumes, playlists y mixes públicos sin cuenta mediante un cliente InnerTube anónimo compartido (`internal/catalog`), usando el historial local existente para «Escuchar de nuevo» y la radio anónima para mixes/recomendaciones. Añadir cuenta de Google opcional en Android con un WebView de login dedicado, sesión en el almacén seguro del sistema y aviso claro si Google bloquea el flujo embebido. El comportamiento y la UI de escritorio se conservan; no hay migraciones de SQLite, dependencias nuevas ni permisos nuevos.

## Technical Context

**Language/Version**: Go 1.26 (Wails 3.1.0 backend), TypeScript 5 + React 19 (frontend), Java 11 (Android host, compileSdk/targetSdk 36, minSdk 21).

**Primary Dependencies**: React 19, Zustand, Vite, Tailwind 4 + CSS variables, Wails 3 runtime, `internal/media`, `internal/music` (InnerTube `WEB_REMIX`), `internal/ytaccount`, `internal/secret`; Android `androidx.appcompat`, `androidx.webkit`, `androidx.security:security-crypto` (ya presente), WebView `CookieManager`, `EncryptedSharedPreferences`. **No se añaden** dependencias Go, npm, Gradle ni permisos.

**Storage**: Sin migraciones de SQLite. Se reutilizan `settings` (`audio.settings`, documento JSON versionado), `playback_history`, `tracks`, `playlists`/`playlist_items`. La sesión de Google Android se guarda solo en `EncryptedSharedPreferences` (`wails_secure`) bajo `stefani:ytaccount.session`; escritorio conserva el perfil WebView2/DPAPI. La caché de streams (`streams.json`) y su versión actual no cambian de formato.

**Testing**: Go `go test ./internal/... -count=1`, `go vet ./...`; frontend Vitest (`pnpm test`), `pnpm exec tsc --noEmit`, `pnpm build`; Playwright E2E contra build `server` real (`?mobile=1` para shell Android y escritorio como regresión); Gradle JVM (`sh ./gradlew :app:testDebugUnitTest`); build/instalación Android (`wails3 task android:build/assemble:apk`) y verificación en dispositivo Android real (Infinix X6881 o equivalente) más TinyDroid para el fallback sin loopback.

**Target Platform**: Android arm64 (TinyDroid/Android 11+ y Android 15+ target 36) y escritorio Windows sin cambios de comportamiento.

**Project Type**: Aplicación Wails 3 con backend Go compartido, frontend React compartido y host Android WebView en `build/android`; la UI móvil se monta solo con `isAndroidPlatform()`.

**Performance Goals**: Cambios de ecualizador/salida/espacial aplicados en <1 s sin silencios, cortes ni reinicios; sondeo de capacidades al arrancar con timeout corto; reproducción local/online fluida con el proxy loopback (streaming Range, sin cargar la pista completa en memoria); UI móvil mantiene el objetivo existente de 60 FPS.

**Constraints**: Audio solo sale por el loopback `127.0.0.1` con token de sesión; nunca se adjunta Web Audio a un origen sin CORS; fallback sin DSP obligatorio si el sondeo falla; credenciales solo en almacén seguro; sin cookies/tokens en SQLite, config, logs, JS ni UI; sin cambios de comportamiento en escritorio; sin nuevos permisos, telemetría ni cuentas propias; textos en español; guardado inmediato de ajustes; objetivos táctiles ≥44 px y soporte 200 % de texto/temas existentes.

**Scale/Scope**: 3 bloques funcionales (audio Android, catálogo público/historial, cuenta opcional), ~12 archivos Go nuevos/modificados, 1 actividad Java nueva + puente JS, ~8 archivos frontend nuevos/modificados, 3 contratos y ~4 grupos de pruebas; 12 presets/10 bandas/6 modos espaciales; 3 tipos de colección pública + artistas/mixes; 2 estados de cuenta (conectada/no conectada) + errores.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento | Evidencia / decisión |
|---|---|---|
| I. Local-first y privacidad por defecto | PASS | Sin cuenta propia ni telemetría; sesión Google solo en `EncryptedSharedPreferences`; el catálogo público no usa cookies; los ajustes de audio y el historial local viven en SQLite/localStorage existentes; no se añaden migraciones. |
| II. Escritorio primero, Android aislado | PASS | El servidor loopback y el grafo Web Audio se habilitan por plataforma; el fallback conserva la ruta nativa; `MobileSettingsView`/`MobileHome` y `LoginActivity` son Android-only; `AudioPanel`/`audioStore` reciben ramas por plataforma sin cambiar el comportamiento por defecto de escritorio; pruebas de regresión desktop/E2E. |
| III. Simplicidad y arquitectura existente | PASS | Se reutilizan `internal/media`, `internal/music`, `internal/ytaccount`, `audioEngine`, `audioStore`, `AudioPanel`, `playback_history` y `EncryptedSharedPreferences`; se añade `internal/catalog` para compartir parsers, sin ORM/frameworks/dependencias nuevas; no hay refactors fuera del alcance. |
| IV. Pruebas proporcionales y evidencia real | PASS | Pruebas Go de media/catálogo/app/cuenta, Vitest de audio/UI/historial, E2E desktop/móvil, JVM del login, build/instalación y verificación en dispositivo real; limitaciones de TinyDroid documentadas. |
| V. Una sola versión y releases acotados | PASS | No se toca el pipeline de release ni los assets; no se publica release en esta feature; el APK de validación se construye localmente. |
| VI. Producto en español, UI minimalista y accesible | PASS | Textos en español; se reutilizan tokens/temas; guardado inmediato; controles táctiles ≥44 px; estados vacío/error/sin conexión; sin emojis. |

**Gate result**: PASS. Sin violaciones que justificar; `Complexity Tracking` queda vacío.

## Project Structure

### Documentation (this feature)

```text
specs/005-android-audio-account/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones y alternativas
├── data-model.md        # Fase 1: entidades, validación y transiciones
├── quickstart.md        # Fase 1: guía de validación ejecutable
├── contracts/
│   ├── audio-bridge-contract.md
│   ├── catalog-account-contract.md
│   └── mobile-ui-contract.md
├── checklists/
│   └── requirements.md
├── spec.md              # Especificación
└── tasks.md             # Fase 2 (lo crea /speckit-tasks; no aquí)
```

### Source Code (repository root)

```text
internal/media/
├── server.go             # /health con token; CORS/Range existentes; BaseURL/HealthURL
├── stream.go             # proxyRemote/Refresh existentes; sin cambios de formato
└── media_test.go         # pruebas de health, CORS, Range y refresh

internal/music/
└── ytmusic.go            # BrowseDocument/SearchDocument anónimos (WEB_REMIX, sin cookies)
internal/catalog/         # NUEVO: parsers compartidos + cliente público
├── parse.go              # Parsers de colección/artista/home movidos desde ytaccount
├── client.go             # Cliente público anónimo; errores ErrNotFound/ErrUnavailable
└── client_test.go
internal/ytaccount/
├── client.go             # call/transport; sin cambios de comportamiento desktop
├── collection.go         # Delega parsers a internal/catalog; alias de tipos
├── home.go               # Home personalizado; parser compartido
├── session_store.go      # NUEVO: SessionStore/NewWithStore(secret.Store)
├── session_store_test.go # NUEVO
└── session_other.go      # Stub no-Windows existente; Android usa NewWithStore

internal/app/
├── app.go                # Deps.Catalog/MediaProbeURL; wiring; withAudioURL relativo
├── audio.go              # AudioCapabilities; ResolvePlaybackURL(trackID, refresh, processed)
├── android_playback_test.go
├── collection.go         # OpenArtist/OpenCollection públicos; fallback cuenta
├── account.go            # AccountStatus/Connect/SignOut Android; issues
├── autoplay.go           # Radio/mix anónimo existente; límites
├── dto.go                # AudioCapabilitiesDTO/CollectionDTO/AccountDTO (loginIssue)
├── collection_test.go
├── account_test.go
└── audio_test.go         # NUEVO: capacidades, rutas procesadas/fallback

main.go                   # Wiring Catalog, media server/health, cuenta Android
platform_android.go       # androidMediaServer() true; sesión segura; cuenta Android
platform_other.go         # Cuenta desktop sin cambios

build/android/app/src/main/java/com/wails/app/
├── GoogleLoginActivity.java   # NUEVO: WebView login, CookieManager, issues
├── WailsJSBridge.java         # stefaniStartGoogleLogin/stefaniClearGoogleSession
├── MainActivity.java          # Sin cambios de pausa/reanudación del WebView
└── ...
build/android/app/src/main/AndroidManifest.xml  # Registra actividad no exportada
build/android/app/src/test/java/com/wails/app/  # Pruebas JVM de parseo/issues

frontend/src/
├── audio/engine.ts       # Sin cambios de grafo; estado supported/hrtf existente
├── audio/settings.ts     # Esquema/presets existentes (sin cambios de forma)
├── stores/audioStore.ts  # Sondeo Android; attach solo si procesado; fallback
├── stores/playerStore.ts # crossOrigin, playbackUrl(processed), retry/fallback
├── stores/appStore.ts    # Audio/Account Android; merge de historial en MobileHome
├── lib/api.ts            # audioCapabilities/playbackUrl(processed)/account Android
├── lib/androidBridge.ts  # Declaraciones de puente de login (sin secretos)
├── features/settings/AudioPanel.tsx  # Reutilizable en móvil; sin puerta Android
├── features/settings/OutputPanel.tsx # Sin cambios de contrato
├── features/mobile/MobileSettingsView.tsx # AudioPanel real y Cuenta real
├── features/mobile/MobileHome.tsx        # Historial local + merge cuenta + mix
├── features/mobile/MobileNowPlaying.tsx  # Acción de mix (si aplica)
├── features/mobile/mobile.css            # Ajustes de Audio/Cuenta
└── features/mobile/*.test.tsx, e2e/*.spec.ts

docs/
├── ANDROID.md            # Audio loopback/fallback, catálogo, login, límites
├── ARCHITECTURE.md       # Flujo de audio Android y catálogo público
├── DECISIONS.md          # ADR de audio loopback y cuenta opcional Android
└── TESTING.md            # Matriz de pruebas y verificación en dispositivo
```

**Structure Decision**: Se conserva un único proyecto Go/React con el host Android existente. `internal/catalog` se añade para compartir los parsers de InnerTube entre catálogo público y cuenta, sin duplicar la interpretación del árbol. El audio Android reutiliza `internal/media` y `audioEngine` en lugar de crear un motor nativo; `AudioPanel` se reutiliza en la pantalla de detalle móvil. La actividad de login es la única pieza Java nueva y vive aislada en `build/android`.

## Design

### 1. Audio Android: procesamiento real con fallback explícito

- **Servidor loopback**: `androidMediaServer()` pasa a `true` en `platform_android.go`; `main.go` ya crea `media.NewServer` y lo inyecta como `MediaURL`. Se añade `HealthURL()` y la ruta `/health?token=...` (204, CORS `*`, `no-store`) para el sondeo. El servidor sigue escuchando solo en `127.0.0.1:0` y resolviendo IDs de pista por la base; `proxyRemote` conserva Range, validación de hosts y `Source.Refresh`.
- **Capacidad**: `App.AudioCapabilities()` devuelve `{processed, probeUrl, reason}`; `appStore.init()`/`audioStore.load()` lo consulta en Android y hace `fetch(probeUrl)` con `mode: "cors"` y timeout corto. Solo si responde se marca `processingEnabled` y se adjunta `audioEngine` al `<audio>`. Si falla (TinyDroid u otro entorno sin loopback alcanzable), `unsupported` muestra el motivo y no se adjunta el grafo.
- **Ruta de reproducción**: `ResolvePlaybackURL(trackID, refresh, processed)` decide:
  - `processed=true` + loopback → URL `http://127.0.0.1:<port>/media/<id>?token=...` para local, descargado y online; el servidor sirve local con `http.ServeContent` y online con `proxyRemote`.
  - `processed=false` → `/media/<id>` (puente de assets actual) para local/descargado y URL directa `googlevideo` para online.
  - `TrackDTO.AudioURL` de local/descargado permanece relativo `/media/<id>`; `withAudioURL` deja de reescribirlo al loopback para que el fallback funcione sin una segunda petición.
  - En `playerStore`, `ensureAudio` pone `el.crossOrigin = "anonymous"` antes de asignar `src` cuando el procesamiento está activo; `loadAndPlay` usa `api.playbackUrl(track.id, false, true)` para cualquier pista Android procesada. Al fallar, pausa/reinicia el `<audio>` actual y reintenta una vez con `refresh=true`; el servidor puede reintentar `Source.Refresh` o resolver de nuevo con el query `retry`.
- **Ajustes**: `audioStore.load()` deja de devolver `unsupported` por ser Android; usa el resultado del sondeo. `AudioPanel` elimina el retorno temprano de Android y se renderiza en `MobileAudioSection`; el mismo `AudioSettings` y `useAudio` aplican EQ, preamplificador, salida (normalizar/mono/balance/fundido) y espacial. `OutputPanel` y la lógica de fundido existente no cambian de contrato.
- **Ciclo de vida**: no se toca `PlaybackService` ni el MediaSession; no se llama `webView.onPause()`/`pauseTimers()`. `useAudio.load()` se completa antes de `restoreSession()` en `appStore.init()` para que la restauración no cree un `<audio>` sin grafo cuando el procesamiento está disponible.
- **UI**: `MobileAudioSection` oculta el `SectionTitle` de escritorio, muestra estados de carga/ready/unsupported y mantiene el guardado inmediato. Se adaptan espaciados/objetivos táctiles con CSS móvil existente; sin cambios en `SettingsView` de escritorio.

### 2. Catálogo público y «Escuchar de nuevo»

- **Transporte anónimo**: `music.YTMusic` expone `BrowseDocument(ctx, browseID)` y `SearchDocument(ctx, query, params)` usando las credenciales anónimas ya cacheadas (`WEB_REMIX`, `key`, sin cookies). `internal/catalog` implementa `Client` con:
  - `FindArtist(ctx, name)`: búsqueda general, selección de `browseEndpoint` `UC...` con `pageType` de artista, coincidencia exacta prioritaria.
  - `Collection(ctx, id)`: normaliza `UC...`/`MPRE...`/playlist; llama `browse`; parsea cabecera, pistas y filas; para artista llama `MPAD<channel>` y fusiona la discografía; para `RDAMVM<videoID>`/mix usa `music.YTMusic.Radio`.
  - `ErrNotFound`/`ErrUnavailable`/`ErrNotPublic` como estados, nunca errores de cuenta.
- **Parsers compartidos**: los tipos `Collection`, `Shelf`, `ShelfItem` y los helpers de parsing se mueven a `internal/catalog`; `internal/ytaccount` los reexporta con alias y delega `Collection`/`Home`/`FindArtist` a los parsers compartidos. `ytaccount` conserva `call` autenticado, `Home`, `Playlists`, `SignedIn`, `NetscapeCookies` y la lógica de sesión; escritorio no cambia de comportamiento.
- **Rutas de app**: `OpenArtist` usa siempre el catálogo público (sin `account`); `OpenCollection` intenta público primero y solo hace fallback autenticado si la lectura pública no trae pistas y hay sesión (playlists privadas). `PlayCollection`, `PlayShelfItem` y `AutoplayTracks` conservan su contrato; los mixes usan `music.Radio` anónimo. Los errores públicos se traducen a estados vacíos/«no encontramos…» y nunca mencionan Windows/cuenta.
- **Historial**: no se crea tabla ni endpoint; `playback_history`/`RecentlyPlayed` ya alimentan `InitialData.recentlyPlayed`. `MobileHome` usa `recently` para «Escuchado hace poco» sin cuenta y, cuando hay cuenta, fusiona la fila «Escuchar de nuevo» de `homeFeed` con `recently` deduplicando por `provider:providerId`. Se añade una acción de mix desde pista (llamada a `AutoplayTracks`) en la superficie móvil que corresponda; sin radio muestra aviso y conserva la cola.
- **Feature flag**: si `Features.YouTubeMusic` está desactivado, las rutas públicas devuelven estado vacío/aviso existente y no se hacen llamadas online; la biblioteca local sigue.

### 3. Cuenta de Google opcional en Android

- **Sesión**: `ytaccount` añade `SessionStore` y `NewWithStore(secret.Store)`; la sesión es un JSON de cookies `.youtube.com` en la clave `ytaccount.session` del `secret.Store` (en Android un store dedicado usa exactamente `stefani:ytaccount.session`, sin el prefijo de `keyringService()`; `STEFANI_KEYRING_SERVICE` sigue aplicando solo a las claves de IA). `Available()`/`SignedIn()`/`Playlists()`/`Home()` usan esa fuente; `ErrRevoked` en 401 se expone como `expired`. `main.go` elige `New(loginProfile)` en desktop y `NewWithStore(storeDedicado)` en Android; el resto de plataformas conserva su stub.
- **LoginActivity**: actividad no exportada con WebView dedicado; carga la URL de `ServiceLogin` con `continue=https://music.youtube.com/`; configura `CookieManager` y observa `onPageFinished`/navegación. Cuando `CookieManager.getCookie("https://music.youtube.com")`/`https://www.youtube.com` contiene `SAPISID`/`__Secure-1PAPISID`, serializa las cookies `.youtube.com` y las guarda con el puente seguro (`stefani:ytaccount.session`); emite `account:closed` con `{issue:""}` y cierra. Detecta página de bloqueo de Google (`blocked`), cancelación (`cancelled`), cierre (`closed`), error de red (`network`) o sesión no confirmada (`not_confirmed`), emite el issue y no guarda nada. Nunca registra cookies/URLs de login.
- **Puente JS**: `WailsJSBridge` expone `stefaniStartGoogleLogin()` y `stefaniClearGoogleSession()`. En Android, `appStore.connectAccount` NO llama a `api.connectAccount()`: marca `connecting` local, invoca el puente y espera `account:closed`; `SignOutAccount` Go borra la sesión segura y el frontend llama a `stefaniClearGoogleSession()` para las cookies del login, limpia `accountPlaylists`/`homeFeed` y refresca la cuenta. `ConnectAccount` Go en Android es no-op (`return nil`) y no llama a `openLoginPage`. En escritorio se conserva el helper WebView2. `MobileAccountSection` implementa estados sin cuenta/conectando/conectada/bloqueada/cancelada/caducada y textos del contrato de UI; `SettingsView` de escritorio no cambia.
- **Seguridad**: las cookies no cruzan JavaScript; el WebView principal (`https://wails.localhost`) no navega a Google; cerrar sesión borra la clave segura y limpia las cookies del WebView de login; la UI/DTOs solo muestran nombre, correo, avatar y número de playlists.

### 4. Integración, documentación y verificación

- `app.Deps` añade `Catalog` y `MediaProbeURL`; `main.go` construye el cliente público y pasa `mediaServer.HealthURL()`; los tests de `app` inyectan un catálogo fake/`collectionLoader` y un `mediaURL` fake.
- `AudioPanel` se reutiliza en `MobileAudioSection`; `mobile.css` ajusta el layout de los controles reutilizados sin introducir tokens paralelos.
- Documentación: `docs/ANDROID.md` (loopback/fallback, catálogo, login, límites TinyDroid/Google), `docs/ARCHITECTURE.md` (flujo de audio y catálogo), `docs/DECISIONS.md` (ADR de las decisiones), `docs/TESTING.md` (comandos/matriz). `specs/005.../quickstart.md` contiene los escenarios ejecutables.
- Verificación obligatoria: pruebas Go/Vitest/tsc/build/E2E, Gradle JVM, build/instalación Android, prueba en dispositivo real de audio audible, artista público, historial/mix, login o bloqueo y cierre de sesión; TinyDroid para confirmar el fallback sin silencio. La verificación incluye la matriz de Ajustes > Audio y Ajustes > Cuenta en 360 px, 200 % de texto y los nueve temas (T054), y registra sin telemetría las métricas SC-002 (≥95 % de cambios <1 s sin cortes/silencios), SC-006 (≥90 % de mixes con conexión) y SC-007 (<2 min hasta cuenta conectada). Cualquier limitación no ejecutada se documenta, no se afirma como verificada.

## Post-Design Constitution Check

Re-evaluado después de la Fase 1 (research, data-model, contratos, quickstart): **PASS**.

- No hay migraciones, dependencias nuevas, permisos nuevos ni telemetría; la sesión Google solo usa el almacén seguro existente.
- El audio Android queda aislado por plataforma y con fallback; el escritorio conserva `audioStore`/`AudioPanel`/`ytaccount` y sus pruebas de regresión.
- El catálogo público se apoya en InnerTube anónimo ya usado por `music.YTMusic`; los parsers compartidos evitan duplicación y el fallback autenticado solo aplica a playlists privadas.
- Las pruebas cubren cada capa y la verificación en dispositivo real está especificada con limitaciones honestas; no quedan violaciones que justificar.

## Complexity Tracking

> No hay violaciones de la constitución que justificar. Se añade un paquete Go interno (`internal/catalog`) para compartir parsers y una actividad Java aislada (`GoogleLoginActivity`); no se crean proyectos, dependencias ni cambios de esquema. El servidor loopback de Android reutiliza `internal/media` y mantiene un fallback sin procesamiento para entornos donde el loopback no es alcanzable.
