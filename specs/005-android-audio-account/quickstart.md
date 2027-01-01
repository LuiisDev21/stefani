# Quickstart: validación de Audio Android, catálogo público y cuenta opcional

**Feature**: `005-android-audio-account` | **Fecha**: 2026-12-31

Guía para validar la feature end-to-end. Los contratos están en `contracts/` y las entidades en `data-model.md`; este documento no repite el código de implementación.

## 1. Prerrequisitos

- Repo en `C:/Users/Luis/Desktop/stefani` (Windows + Git Bash).
- Go 1.26, Node/pnpm, Wails CLI v3.1.0, JDK 21.
- Android SDK/NDK configurados para build local:

```bash
export ANDROID_HOME="C:/Users/Luis/dev-tv/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
export JAVA_HOME="C:/Java/jdk-21.0.13+9"
export PATH="/c/Java/jdk-21.0.13+9/bin:$PATH"
```

- Dispositivo Android real con depuración inalámbrica/USB (preferido para audio, login y segundo plano) o TinyDroid/emulador (solo para UI y fallback; TinyDroid no alcanza el loopback del proceso Android).
- Para las pruebas de servidor: `frontend/dist` construido (`pnpm build`) y `pnpm exec playwright test`.

## 2. Pruebas automáticas

### Go

```bash
unset GOOS GOARCH CGO_ENABLED CC CXX
go test ./internal/media/... ./internal/catalog/... ./internal/ytaccount/... ./internal/app/... -count=1
go vet ./...
go test ./internal/... -count=1
```

**Esperado**: `internal/media` prueba `/health`, CORS, Range/206/416 y refresh; `internal/catalog` prueba `OpenArtist`/`OpenCollection`/`Mix` con `httptest` sin cookies; `internal/ytaccount` prueba la sesión inyectada y `ErrRevoked`; `internal/app` prueba `OpenArtist` sin cuenta, `OpenCollection` público, fallback de cuenta, `ResolvePlaybackURL` procesado/fallback, `AudioCapabilities`, `AutoplayTracks` y `HomeFeed` sin cuenta. `go vet` sin errores nuevos.

### Frontend

```bash
cd frontend
pnpm test
pnpm exec tsc --noEmit
pnpm build
```

**Esperado**: Vitest en verde; `audioStore` distingue sondeo correcto/fallido; `playerStore` asigna `crossOrigin` antes de `src` y elige loopback o fallback; `MobileAudioSection` muestra controles o aviso; `MobileAccountSection` cubre estados; `MobileHome` fusiona/deduplica historial; `tsc` y build sin errores.

### E2E (servidor real + shell móvil)

```bash
cd frontend
rm -rf "$LOCALAPPDATA/Temp/stefani-e2e-playwright" test-results
pnpm exec playwright test
```

**Esperado**: suite completa en verde (incluidas las de escritorio). Los casos nuevos de `?mobile=1` cubren: Ajustes > Audio con `AudioCapabilities` simulado (procesado y fallback), Ajustes > Cuenta (sin cuenta, bloqueada, conectada simulada), abrir artista público desde búsqueda/reproductor sin error de cuenta, «Escuchado hace poco» sin cuenta y mix desde una pista. No debe aparecer `"solo está disponible en Windows"` ni un `422` de cuenta en rutas públicas.

### Android JVM

```bash
cd build/android
sh ./gradlew :app:testDebugUnitTest
```

**Esperado**: pruebas JVM de `GoogleLoginActivity`/parseo de cookies e issues en verde (sin UI).

## 3. Build e instalación Android

```bash
cd C:/Users/Luis/Desktop/stefani
wails3 task android:build ARCH=arm64
wails3 task android:assemble:apk
adb -s <dispositivo> install -r bin/stefani.apk
adb -s <dispositivo> shell am start -n app.stefani.mobile/com.wails.app.MainActivity
```

**Esperado**: `Success` en instalación y la app abre en Inicio.

## 4. Escenarios manuales en dispositivo real

### 4.1 Audio procesado y fallback

1. Reproducir una pista local/descargada y una online (búsqueda de YouTube Music).
2. Abrir Ajustes > Audio: deben verse salida, ecualizador (12 presets, 10 bandas, preamplificador) y audio espacial.
3. Activar ecualizador, cambiar de preset y mover una banda/preamplificador: el sonido cambia en <1 s sin cortes; el valor persiste tras `am force-stop` + `am start`.
4. Activar normalización, mono, balance y fundido; cambiar de pista; comprobar que el fundido no se aplica al salto manual.
5. Activar audio espacial, recorrer modos y parámetros; comprobar efecto o aviso de no soportado sin silencio.
6. Apagar/encender pantalla y volver a la app; la pista sigue y el procesamiento sigue activo.
7. En un entorno donde el sondeo del loopback falle (TinyDroid o forzar `AudioCapabilities.processed=false` en E2E): Ajustes > Audio muestra el aviso, la reproducción local/online sigue sonando sin efectos y no hay silencio.
8. **Medición SC-002**: realizar al menos 20 cambios de audio en dispositivo real, cronometrar cada aplicación y contar silencios, cortes o reinicios; exigir ≥95 % de cambios en menos de 1 s y 0 silencios/cortes. Registrar el resultado en `docs/TESTING.md` (sin telemetría).

**Evidencia**: capturas de Ajustes > Audio, valores persistidos tras reinicio, `audio.src` en CDP (`http://127.0.0.1:...` en modo procesado; `/media/...` o `googlevideo` en fallback), y confirmación audible/loopback en el dispositivo.

### 4.2 Artista, álbum, playlist y mix sin cuenta

1. Sin cuenta conectada, buscar una canción y tocar el nombre del artista en el reproductor y en una fila.
2. Comprobar que se abre el perfil (nombre, imagen, canciones populares, álbumes/sencillos) sin pedir cuenta ni mostrar error.
3. Abrir un álbum, una playlist pública y un mix; reproducir una pista y volver atrás conservando la reproducción.
4. Reproducir una canción y usar la acción de mix/`AutoplayTracks`: la cola se llena con canciones relacionadas sin cuenta.
5. Tras reproducir al menos una canción, abrir Inicio: «Escuchado hace poco» muestra esa pista; reiniciar la app y confirmar que persiste.
6. Sin conexión: Inicio muestra historial local y descargas; abrir un artista muestra estado sin conexión comprensible y la biblioteca local sigue sonando.
7. **Medición SC-006**: con conexión, realizar al menos 10 intentos de mix/recomendación desde una canción y contar cuántos llenan la cola con al menos una pista reproducible; exigir ≥90 %. Sin conexión, comprobar que el estado es comprensible en el 100 % de los casos y registrar el resultado en `docs/TESTING.md`.

**Evidencia**: capturas de perfil de artista/álbum/mix, cola con mix, «Escuchado hace poco», ausencia de toasts de cuenta/Windows y registro de que `OpenArtist`/`OpenCollection` no llaman a `ytaccount`.

### 4.3 Cuenta de Google Android

1. Ajustes > Cuenta sin sesión: explicación de cuenta opcional y botón Conectar.
2. Pulsar Conectar: se abre el WebView de login de Google. Si Google bloquea el flujo embebido, debe aparecer el aviso `blocked` y la cuenta queda no conectada; la búsqueda y el audio siguen funcionando.
3. Si el login se completa: Ajustes > Cuenta muestra nombre, correo, avatar y playlists; Inicio muestra recomendaciones/mixes de la cuenta; importar una playlist la deja en Listas, se reproduce y permite descargar al menos una pista con el gestor existente (si el audio caduca, registrar la limitación).
4. Reiniciar la app: la sesión persiste; `AccountStatus` sigue conectada.
5. Cerrar sesión: la cuenta queda no conectada, desaparecen playlists/feed de cuenta y las funciones públicas/locales siguen.
6. Revisar `stefani.db`, `config.json` y logs: no debe haber cookies, tokens ni contraseñas; la sesión solo está en el almacén seguro (`wails_secure` / `stefani:ytaccount.session`).
7. **Medición SC-007**: cronometrar desde pulsar Conectar hasta que la cuenta conectada sea visible; exigir menos de 2 minutos en una conexión normal. Si Google bloquea el flujo, registrar `blocked` y no contar ese intento como conexión exitosa; guardar el resultado en `docs/TESTING.md`.

**Evidencia**: capturas de estados, log de `account:closed` con issue (sin cookies), consulta a la base/config/logs sin secretos y prueba de que las rutas públicas funcionan tras cerrar sesión.

### 4.4 Matriz de Ajustes > Audio y Ajustes > Cuenta

En 360 px de ancho, 200 % de escala de texto y cada uno de los nueve temas:

1. Abrir Ajustes > Audio y recorrer salida, ecualizador y audio espacial; comprobar que todos los controles son alcanzables y no hay scroll horizontal no intencional.
2. Abrir Ajustes > Cuenta y recorrer los estados sin cuenta/conectando/conectada/bloqueada/caducada; comprobar textos legibles, botones alcanzables y ausencia de desbordes.
3. Registrar capturas/mediciones y cualquier tema o estado no verificado como limitación en `docs/TESTING.md`.

### 4.5 Resultado de la validación 005 (2026-12-31)

- **Automático**: Go, Vitest, tsc, build y E2E completos en verde; ver
  `specs/005-android-audio-account/validation.md` y `docs/TESTING.md`.
- **Audio**: el fallback se verificó en TinyDroid (aviso visible, controles
  deshabilitados y reproducción nativa); el grafo procesado se verificó en
  Playwright con `AudioCapabilities` simulado y en pruebas Vitest. La medición
  audible de SC-002 en un Android físico queda pendiente.
- **Catálogo y mixes**: artista/álbum/playlist/mix y el error público se
  validaron en `e2e/mobile-catalog.spec.ts`; el historial local y 10/10 mixes
  simulados en `e2e/mobile-home.spec.ts`. La red real de YouTube Music no se
  midió en esta sesión.
- **Cuenta**: UI de cuenta opcional/bloqueada y puente nativo cubiertos por
  pruebas; el login real de Google y SC-007 quedan pendientes de dispositivo.
- **Matriz**: `e2e/mobile-settings-matrix.spec.ts` cubrió 360 px, 200 % de
  texto y los nueve temas sin overflow; TinyDroid no permite cambiar la
  resolución con `wm size`, por lo que solo se tomó una muestra con
  `font_scale 2.0` y se documentó como limitación.

### 4.6 Aplazamiento formal (2026-12-31)

La verificación en Android físico queda **formalmente aplazada** por decisión
del usuario: no hay dispositivo real conectado (`adb devices` solo muestra
`emulator-5554`, Tinydroid). Las tareas **T017, T058, T059, T065 y T066
permanecen abiertas (`[ ]`)** en `tasks.md` y no se declaran verificados
`SC-002` ni `SC-011` en hardware.

Para reanudar: conectar un Android físico, ejecutar §4.1–§4.4, registrar la
evidencia en `validation.md`/`docs/TESTING.md`, marcar las tareas y ejecutar
`/speckit-converge`. Mientras tanto no se ejecutará `/speckit-converge` de
nuevo para no duplicar tareas por las mismas casillas abiertas.

## 5. Regresión de escritorio

```bash
go test ./internal/... -count=1
cd frontend && pnpm test && pnpm exec tsc --noEmit && pnpm build && pnpm exec playwright test
```

**Esperado**: suite completa de escritorio en verde; Ajustes > Audio de escritorio sin cambios; `OpenArtist`/`OpenCollection` siguen funcionando; no se añaden permisos, telemetría ni dependencias nuevas. Si no se reconstruyó el instalador de escritorio, indicarlo; no afirmar que el binario empaquetado se probó si solo se probó el build `server`.

## 6. Limitaciones a documentar si aparecen

- TinyDroid no puede alcanzar el loopback del proceso Android: sirve para probar el fallback y la UI, no para afirmar que el DSP suena en un dispositivo real.
- Google puede bloquear el login embebido en Android; en ese caso la validación correcta es el aviso `blocked` y la cuenta opcional, no una sesión simulada.
- La salida de audio real no se demuestra con `readyState`/`currentTime`; usar confirmación audible, loopback del altavoz o el estado del grafo en CDP.
- Si el dispositivo no tiene servicio de notificaciones visible (TinyDroid), la reproducción en segundo plano/MediaSession se valida en dispositivo físico.
