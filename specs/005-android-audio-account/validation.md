# Validation: Audio Android, catálogo público y cuenta opcional

**Feature**: `005-android-audio-account` | **Fecha**: 2026-12-31

## Evidencia ejecutada

### Backend Go

```bash
go test ./internal/... -count=1
```

Resultado: **ok** en todos los paquetes, incluidos `internal/media`,
`internal/catalog`, `internal/ytaccount` y `internal/app` (~95 s en `app`).
Cobertura nueva destacada:

- `internal/media`: `/health` 204 con CORS/no-store, rechazo 403 con token inválido,
  `405` con `Allow: GET, HEAD` en `/health` y `/media`, y `416` para rangos inválidos.
- `internal/catalog`: parser de artista/colección/discografía, lectura anónima de `browse` sin cabecera `Cookie` y `Home` público (`FEmusic_home`/`FEmusic_new_releases`) para Inicio sin sesión.
- `internal/ytaccount`: `NewWithStore`, lectura/borrado de sesión y `SAPISID`.
- `internal/app`: `AudioCapabilities`, `ResolvePlaybackURL(trackID, refresh, processed)` local/online procesado y fallback (`audio_test.go`), `OpenArtist` público sin cuenta, `HomeFeed` con fallback al catálogo público anónimo, error amigable y captura de logs sin cookies.

### Frontend

```bash
cd frontend
pnpm test -- --run
pnpm exec tsc --noEmit
pnpm build
```

Resultado: **68 archivos / 360 pruebas pasadas**, `tsc --noEmit` sin errores y build de Vite correcto.
Incluye pruebas de `audioStore` (sondeo correcto/fallback y persistencia espacial),
`playerStore` (URL loopback + `crossOrigin`, fallback local/online, cambio de
pista, pausa/reanudación, pantalla apagada/encendida simulada y salto manual con
cancelación real de un fundido pendiente), `AudioPanel` (seis modos espaciales,
parámetros, aviso no bloqueante, controles deshabilitados sin procesamiento y
controles de EQ/preamplificador), `MobileSettingsView` (Audio con `AudioPanel`
compartido y Cuenta opcional/bloqueada/conectada/caducada/importación),
`MobileHome` (historial local, fusión sin duplicados, pista local importada
reproducible y descarte de tarjetas sin destino), `replay`,
`MobileNowPlaying` (mix sin cuenta), `CollectionView` (error y vacío públicos sin
mención de cuenta), `HomeView` (orden de filas de escritorio), `spatial`
(mezcla seca/húmeda y salida nunca silenciosa) y `appStore` (connect/signout
Android sin llamar a `ConnectAccount` Go y mapeo de `account:closed`).

### E2E

```bash
cd frontend
rm -rf "$LOCALAPPDATA/Temp/stefani-e2e-playwright" test-results
pnpm exec playwright test
```

Resultado: **69 passed (3.1 m)** de la suite completa (escritorio + móvil),
incluidos `mobile-audio.spec.ts` (fallback, seis modos espaciales, parámetros,
persistencia y 20 cambios <1 s en navegador), `mobile-catalog.spec.ts`
(artista/álbum/playlist/mix y error público sin cuenta), `mobile-home.spec.ts`
(historial local, 10/10 mixes simulados y estado sin conexión),
`mobile-account.spec.ts` (copy opcional, bloqueo, connect/signout por puente sin
llamar a Go, limpieza de cookies e importación con reproducción/descarga
simuladas) y `mobile-settings-matrix.spec.ts` (360 px, 200 % de texto y nueve
temas sin overflow).

### Android

```bash
cd build/android
sh ./gradlew :app:testDebugUnitTest
```

Resultado: **BUILD SUCCESSFUL**; incluye `GoogleLoginActivityTest` (detección de
página bloqueada, mapeo de issues de bloqueo/cancelación/red y parseo/deduplicación
de cookies).

```bash
wails3 task android:build ARCH=arm64
wails3 task android:assemble:apk
adb -s emulator-5554 install -r bin/stefani.apk
adb -s emulator-5554 shell am start -n app.stefani.mobile/com.wails.app.MainActivity
```

Resultado: APK generado en `bin/stefani.apk` (36 813 920 bytes), instalado y
abierto en TinyDroid (emulator-5554). Capturas de evidencia:

- `specs/005-android-audio-account/tinydroid-home-public.png`: Inicio sin sesión
  con la fila pública «Año Nuevo» y tarjetas de álbumes/listas (contenido real
  del catálogo anónimo).

- `specs/005-android-audio-account/tinydroid-start.png`: Inicio con estado vacío.
- `specs/005-android-audio-account/tinydroid-settings.png`: hub con Audio
  («Ecualizador y audio espacial») y Cuenta («Opcional»).
- `specs/005-android-audio-account/tinydroid-audio-2.png`: Ajustes > Audio con
  controles de salida y aviso de fallback («Android no pudo abrir el
  procesamiento de audio local. La reproducción continúa sin efectos.»).
- `specs/005-android-audio-account/tinydroid-settings-2.png`: evidencia
  adicional de la shell móvil.
- `specs/005-android-audio-account/tinydroid-matrix-360-200.png`: muestra
  TinyDroid con `font_scale 2.0`; TinyDroid no permite cambiar `wm size`
  (resolución fija al arrancar), por lo que la matriz completa 360 px/200 %/9
  temas se ejecutó en Playwright.

## Medición de éxito

- **SC-002**: 20 cambios de intensidad espacial en el navegador móvil, 20/20
  reflejados en menos de 1 s; el silencio/corte audible en hardware real no se
  pudo medir (TinyDroid usa fallback sin Web Audio).
- **SC-006**: 10/10 intentos de mix simulados en E2E llenaron la cola; 1/1 sin
  conexión mostró un estado comprensible. La red real de YouTube Music no se
  midió.
- **SC-007**: login real de Google no completado en esta sesión; pendiente en
  dispositivo físico con cuenta.

## Aplazamiento formal de verificación física (2026-12-31)

Por decisión explícita del usuario, la verificación que requiere un Android
físico queda **formalmente aplazada** por no haber dispositivo real conectado
(`adb devices` solo mostró `emulator-5554`, Tinydroid).

- Las tareas **T017, T058, T059, T065 y T066 permanecen abiertas (`[ ]`)** en
  `tasks.md`; no se marcan como completadas ni se convierten en verificadas.
- **No se afirma cumplimiento físico** de `SC-002` (medición audible de 20
  cambios, 0 silencios/cortes) ni de `SC-011` (matriz 360 px/200 %/9 temas con
  escala real de texto en dispositivo). TinyDroid solo cubre el fallback de
  audio, la UI y la carga de Inicio público; no sustituye la validación física.
- **Condición para reanudar**: conectar un Android físico, ejecutar los
  escenarios de `quickstart.md` §4.1–§4.4, registrar la evidencia y actualizar
  este archivo; después marcar las tareas y volver a ejecutar
  `/speckit-converge`.
- Mientras el aplazamiento siga vigente, **no se volverá a ejecutar
  `/speckit-converge`** para evitar tareas de convergencia duplicadas por las
  mismas casillas abiertas. El código puede commitearse o publicarse como
  «005 implementado con verificación física pendiente», sin presentarlo como
  cumplimiento total de la spec.

## Limitaciones no verificadas

- **Dispositivo físico**: no había un Android real conectado en esta sesión; el
  DSP audible con loopback, el segundo plano real y la matriz 360 px/200 %/9
  temas quedan pendientes de validación en dispositivo físico.
- **Login real de Google**: no se completó un inicio de sesión contra Google en
  Android; se validó compilación/JVM y el flujo de UI. Si Google bloquea el
  WebView embebido, la app muestra `blocked` y mantiene las funciones públicas y
  locales, pero el flujo real debe probarse en un dispositivo con cuenta.
- **Catálogo público en red**: la suite E2E corre con `STEFANI_DISABLE_ONLINE=1`;
  `internal/catalog` se probó con `httptest` y no se abrió un artista real de
  YouTube Music desde el dispositivo.
- **TinyDroid**: no alcanza el loopback del proceso Android, por lo que solo
  confirma el fallback sin efectos; no demuestra que el Web Audio suene en un
  dispositivo real.
- **T017/T058 (medición audible en dispositivo físico)**: queda pendiente la
  muestra de 20 cambios con confirmación audible y 0 silencios/cortes en un
  Android real; la cobertura automatizada (`playerStore.test.ts`,
  `AudioPanel.test.tsx`) y la medición de tiempos en navegador móvil (20/20
  <1 s) están hechas.
- **T059 (verificación física/TinyDroid)**: login real de Google, catálogo/mix
  contra la red real, descarga real de la playlist importada y matriz completa
  360 px/200 %/9 temas con escala real de texto quedan pendientes en dispositivo
  físico; TinyDroid no permite `wm size`.
- **Descarga de playlist importada**: la importación y la acción de descarga se
  cubrieron con datos simulados en E2E; no se ejecutó una descarga real en esta
  sesión y queda pendiente en la validación de dispositivo.
