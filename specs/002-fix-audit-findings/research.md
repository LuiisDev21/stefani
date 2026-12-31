# Phase 0 Research: Corrección de los bugs encontrados en la auditoría

**Feature**: `002-fix-audit-findings` | **Date**: 2026-12-31

Decisiones de diseño para corregir F-001 a F-008 sin cambiar arquitectura,
dependencias ni esquema. Todas las incógnitas quedan resueltas; no hay
marcadores pendientes de aclaración.

## 1. Búsqueda fuera de orden (F-001)

- **Decision**: añadir un contador de secuencia en `appStore` (`searchSeq`). Cada
  `search()` incrementa el contador, captura el valor local y solo aplica
  `searchResult`/`searching`/error si sigue siendo el último; `clearSearch()`
  también invalida las peticiones en vuelo.
- **Rationale**: el store ya usa el patrón de contador para `navigationRequest`,
  `libraryRequest` y `accountRead`; ignorar respuestas obsoletas evita carreras
  sin depender de cancelar la petición HTTP ni cambiar la API.
- **Alternatives considered**:
  - Cancelar la petición anterior con `AbortController`: la API Wails no expone
    cancelación por búsqueda; añadiría complejidad y no cubre respuestas ya
    resueltas.
  - Bloquear nuevas búsquedas mientras hay una en curso: empeora la UX y no
    resuelve respuestas que llegan tarde.
- **Tests**: nuevo `frontend/src/stores/appStore.test.ts` con promesas diferidas:
  A→B con B resolviendo primero; error de A después de B; limpiar búsqueda
  mientras hay una petición.

## 2. Temporizador de avisos (F-002)

- **Decision**: capturar un id local por aviso y guardar/limpiar el temporizador
  activo; el callback solo borra si `get().toast?.id` coincide con el id local.
- **Rationale**: el bug actual compara contra la variable global `toastId`, que
  ya cambió cuando vence el temporizador viejo. Un id local y un timer cancelable
  eliminan el cierre prematuro y el trabajo pendiente.
- **Alternatives considered**:
  - No usar timeout y cerrar solo manualmente: cambia la UX esperada.
  - Guardar el id dentro del toast y comparar contra `toastId`: sigue usando una
    variable mutable global; el id local es más simple y testeable.
- **Tests**: `appStore.test.ts` con `vi.useFakeTimers()`: aviso nuevo a 1 s del
  anterior; comprobar que sigue visible tras vencer el primero.

## 3. Gate de reproducción en colecciones y recomendaciones (F-003)

- **Decision**: usar `a.streamable(track)` para decidir `Playable` y la URL de
  audio en `OpenCollection` y `PlayShelfItem`, igual que `Track()`/`Search()`.
  Para las pistas de colección mantener el resto del DTO (`inLibrary/favorite`
  falsos como hoy).
- **Rationale**: `streamable()` ya encapsula la regla real: pista local
  reproducible, o YT Music con bandera activa y `streamer.Playable()`. Duplicar
  la condición con `ProviderID != ""` fue la causa del bug.
- **Alternatives considered**:
  - Comprobar solo la bandera de configuración: ignora si falta yt-dlp/InnerTube.
  - Resolver la URL durante la apertura de colección: costoso y puede fallar por
    red; la UI solo necesita saber si es reproducible.
- **Tests**: ampliar `internal/app/collection_test.go` con `newTestEnv` (online
  deshabilitado/sin streamer) y `newTestEnvWith` + `fakeStreamer` (online
  habilitado), verificando `Playable`, `AudioURL` y que no haya regresión con
  pistas locales.

## 4. Validación de hosts de playlist (F-004)

- **Decision**: validar `parsed.Hostname()` con una lista exacta: `youtube.com`,
  `youtu.be` y subdominios que terminen en `.youtube.com`; aceptar solo esquemas
  `http`/`https`. Mantener la aceptación de un id corto que cumpla el patrón
  actual. Rechazar cualquier otro host con el mensaje existente de URL de YouTube
  Music.
- **Rationale**: `strings.Contains(host, "youtube.com")` acepta
  `youtube.com.evil.test`; la comparación por igualdad/sufijo con punto es la
  forma correcta de validar dominios. `www.youtube.com`, `music.youtube.com` y
  `m.youtube.com` quedan cubiertos por `.youtube.com`.
- **Alternatives considered**:
  - Usar solo `Contains`: mantiene el bypass.
  - Lista blanca solo de hosts exactos: rompería subdominios legítimos de YouTube.
- **Tests**: ampliar `TestParsePlaylistURL` en `internal/app/app_test.go` con
  hosts señuelo, mayúsculas/punto final, subdominios válidos, `youtu.be`, URL sin
  `list` y esquema no web.

## 5. Fallback del selector de archivos Android (F-007)

- **Decision**: centralizar el filtrado de resultados del selector en un helper
  que aplique `isFileChooserUriSafe` a toda URI; usarlo tanto en la lectura
  directa de `ClipData`/`getData` como en el resultado de
  `FileChooserParams.parseResult`. Si el fallback devuelve solo URIs no seguras,
  devolver `null` al callback.
- **Rationale**: la rama principal ya valida `content://`, pero el fallback
  llamaba a `parseResult` sin filtrar. Un helper único garantiza la misma regla
  en todas las rutas y evita duplicar lógica.
- **Alternatives considered**:
  - Eliminar el fallback: podría romper pickers que devuelven resultados por una
    forma no estándar; filtrar mantiene compatibilidad sin abrir la frontera.
  - Validar dentro del callback de la vista web: llega demasiado tarde y mezcla
    capas.
- **Tests**: compilación Android (`compileDebugJavaWithJavac` o build equivalente)
  y revisión estática del helper; si hay TinyDroid/emulador Android 13+, prueba
  manual con un picker que devuelva `file://` y con uno normal que devuelva
  `content://`. Sin dispositivo se registra limitación.

## 6. Permiso de notificaciones Android (F-006)

- **Decision**: añadir un booleano `notificationPermissionRequested` en
  `WailsBridge` (una instancia por `MainActivity`). En `updatePlayback`, solicitar
  el permiso solo si `Build.VERSION.SDK_INT >= 33`, el permiso no está concedido,
  el estado es de reproducción activa y el booleano es falso; marcarlo antes de
  llamar a `requestPermissions`. Las actualizaciones periódicas posteriores no
  repiten la solicitud. Una nueva instancia de actividad/app reinicia el booleano,
  permitiendo una nueva solicitud en una nueva sesión si sigue sin concederse.
- **Rationale**: el permiso es una decisión del usuario y no debe pedirse en cada
  actualización de 5 s; el estado por instancia de `WailsBridge` coincide con el
  ciclo de vida de la actividad y no requiere persistir nada.
- **Alternatives considered**:
  - Pedirlo siempre en `onCreate`: interrumpe al abrir la app aunque el usuario
    no reproduzca música.
  - Pedirlo una vez por proceso estático: impediría volver a pedirlo en una nueva
    sesión tras reiniciar si el usuario lo denegó; el estado por actividad es
    suficiente.
  - Añadir una librería de permisos: dependencia nueva innecesaria.
- **Tests**: revisión estática del flujo y compilación Java; prueba manual en
  Android 13+ (concedido, denegado, actualizaciones periódicas) si hay
  dispositivo; si no, limitación documentada.

## 7. Textos de YouTube Music (F-008)

- **Decision**: introducir una función/ayuda de copy que distinga:
  catálogo desactivado; catálogo activo con reproducción en línea disponible; y
  catálogo activo sin resolvedor disponible. Usarla en `providerStates` y en el
  aviso de `importPlaylist`; actualizar la nota por defecto de `ytmusic.go` para
  que no afirme que la reproducción queda solo en la app oficial.
- **Rationale**: la app ya reproduce YouTube Music en línea cuando hay resolvedor
  (`TestOnlinePlaybackStreamsWithYtDlp`), y los textos actuales contradicen ese
  comportamiento. El copy debe seguir la disponibilidad real, no una suposición.
- **Alternatives considered**:
  - Deshabilitar la reproducción en línea para que el texto viejo sea cierto:
    contradice la spec y elimina funcionalidad.
  - Cambiar solo un string: dejaría otros dos lugares contradictorios.
- **Tests**: pruebas en `internal/app/app_test.go` que verifiquen los textos con
  catálogo activo + streamer fake y con catálogo desactivado/sin streamer;
  actualizar expectativas existentes si mencionan el copy viejo.

## 8. Pruebas de raíz en CI (F-005)

- **Decision**: añadir un paso `go test . -count=1` al job `go` de
  `.github/workflows/ci.yml`, después de las pruebas internas y de versión. No se
  cambia la matriz de sistemas operativos ni se añaden assets.
- **Rationale**: las seis pruebas de raíz existen y pasan en local; el job actual
  solo ejecuta `go vet`, `internal/...` y `cmd/stampversion`. Un paso explícito
  mantiene el tiempo de ejecución acotado y hace visible la cobertura.
- **Alternatives considered**:
  - Cambiar a `go test ./...`: también incluiría paquetes auxiliares de build;
    añade tiempo y puede incluir paquetes sin pruebas; el paso explícito de raíz
    cubre el hueco sin ampliar el alcance.
  - No tocar CI y confiar en pruebas locales: mantiene el riesgo de regresión.
- **Tests**: inspección del workflow y ejecución local `go test . -count=1`; CI
  real se valida en el push/PR siguiente (no se dispara un release).

## 9. Estrategia de verificación Android sin dispositivo

- **Decision**: para F-006 y F-007, la evidencia mínima es compilación Java
  Android + revisión estática del diff y, si el SDK/NDK local está disponible, la
  tarea de compilación de Android; la prueba manual en TinyDroid/Android 13+ se
  registra como limitación si no hay dispositivo. No se inventan resultados de
  dispositivo.
- **Rationale**: la spec FR-012 lo exige y la constitución prohíbe afirmar
  cobertura no observada. La compilación detecta errores de sintaxis/tipos y la
  revisión verifica las condiciones de seguridad.
- **Alternatives considered**:
  - Añadir Robolectric/JUnit: dependencia nueva y configuración no presente;
    rechazado.
  - Omitir validación Android: dejaría dos hallazgos sin evidencia.
