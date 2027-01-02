# Pruebas

## Resumen de lo ejecutado

| Capa | Comando | Resultado |
|---|---|---|
| Go (dominio, storage, proveedores, letras, IA, demo, medios, app, traductor, cuenta, descargas) | `go test ./internal/... -count=1` | **338 pruebas de nivel superior + subtests pasan, 17 paquetes** (4 `Live` omitidas sin `STEFANI_LIVE=1`) |
| Go (sello de versión) | `go test ./cmd/stampversion -count=1` | **2 pruebas, 1 paquete** (normaliza `vX.Y.Z`, escribe todos los metadatos y es idempotente) |
| Go (raiz) | `go test . -count=1` | **6 pruebas, main package** (flags del login ventana, render por hardware y apoyo Android); tambien en CI |
| Go estatico | `go vet ./...` | sin hallazgos |
| Frontend unitario | `bun run test` (Bun test runner + APIs de Vitest/Testing Library) | **369 pruebas, 69 archivos, todas pasan** |
| Tipos | `bun run typecheck` | sin errores, `strict: true` |
| E2E | `bun run e2e` | **77 pruebas, todas pasan** contra el build `server` real |
| Build escritorio | `go build -o bin/stefani.exe .` | binario de ~26 MB |
| Humo nativo (Windows) | script `stefani-native-smoke.ps1` | ventana "STEFANI" abierta, DB y WAV creados, cierre limpio (exit 0) y geometria persistida en `config.json` |

## Que cubre cada capa

### Go

- **stampversion**: normaliza el tag del release (`v1.0.61` → `1.0.61` y
  `1.0.61.0`), escribe `config.yml`, `info.json`, `Info.plist`, `nfpm.yaml`,
  `project.nsi` y `package.json`, deja intactos los archivos ajenos y es
  idempotente; `dev` no cambia metadatos.
- **cuenta**: `AccountStatus` bloquea mientras la ventana está abierta y marca
  `connecting` sólo si hay un sondeo activo; `ConnectAccount` abre la URL de
  Google con `continue=music.youtube.com`, sondea la sesión, cierra la ventana y
  emite `account:closed` al detectarla; `HasSessionCookie` exige `SAPISID` en
  `.youtube.com` (no en `.google.com`) y tolera un perfil ilegible.
- **webview**: los argumentos usan GPU por hardware por defecto y sólo aplican
  `--disable-gpu`/`--disable-gpu-compositing` con `STEFANI_SOFTWARE_WEBVIEW=1`;
  los flags de sesiones ligadas a dispositivo siguen fuera de la ventana normal.
- **storage**: migraciones aplicadas una sola vez, claves foraneas activas, esquema
  `user_version` = 7, upsert
  de pistas, orden y reubicacion de playlists, borrado en cascada, acumulacion de
  progreso, vocabulario unico por palabra, `SaveLyrics` conserva anotaciones de
  versos sin cambios y descarta las de versos modificados.
- **storage (traducciones)**: `SaveTranslations` hace round-trip, upsert por
  `(line_id, target)` y borra en cascada al eliminar la pista.
- **demo**: tiempos monotonos por palabra, WAV valido (RIFF, mono, 44100),
  `Ensure` idempotente y **regresion**: una anotacion generada por el usuario
  sobrevive a un segundo arranque. Ademas, un invariante: unir los tiempos de
  palabra reconstruye el verso exacto, lo que impide que el karaoke parta
  palabras por la mitad.
- **media**: servidor loopback con token (403 sin token), 200 con cuerpo completo,
  206 con `Range` y `Content-Range`, 404 para pista desconocida, rechazo de
  traversal, tipos MIME correctos. Proxy remoto: reenvia `Range` al origen,
  conserva `Content-Range`/`Content-Type`, responde 404 ante hosts ajenos,
  `http` plano o fuente vacia.
- **downloads**: cola y dedupe, dos workers, progreso, cancelación con limpieza
  de `.part`, reintento tras fallo, descarga en trozos `Range` de 1 MiB con
  reanudación desde el tamaño parcial, fallback si el servidor ignora `Range`,
  rechazo de hosts no
  permitidos, nombres seguros y confinamiento a la carpeta; el repositorio de
  descargas cubre migración 6, reparación idempotente 7 para bases marcadas en 6 sin tablas, claim atómico, estados y borrado. `FreeSpace` es
  un seam de pruebas para el rechazo sin espacio y el resumen `lowSpace`; la
  cola y los lotes consultan el espacio antes de encolar. `fetch_test.go` cubre
  refresco 403/410, reintentos 5xx, 4xx permanente, redirección a host externo,
  espacio por `Content-Range`, eventos de progreso, URL firmadas fuera de
  errores/logs y peticiones en trozos de 1 MiB que evitan el límite de
  googlevideo a un GET largo; `files_test.go` cubre extensiones, nombres, rutas y `.part`.
  Pruebas de aceptación: borrar fallidas, reconciliación de archivos truncados,
  borrado ≤5 s, lote de 10 pistas y tasa ≥95 % en red estable.
- **media (portadas)**: `ArtworkHandler` sirve solo IDs registrados, devuelve 404
  para desconocidos y 400 para traversal.
- **music (yt-dlp)**: deteccion ausente, URL valida y cache (una sola invocacion),
  identificadores invalidos sin ejecutar el binario, host no permitido, rechazo
  de `http`, error con detalle saneado (sin URLs) y expiracion de la cache.
- **music (InnerTube visionOS)**: `Player` elige Opus 251 sobre AAC 140/139,
  cae a AAC si falta Opus, rechaza hosts ajenos a `googlevideo.com`, reporta
  video no reproducible, cachea `visitorData` 24 h y rechaza un videoID
  invalido. En `YtDlp.Resolve` la ruta InnerTube va antes de `yt-dlp`, cae a
  `yt-dlp` si el player falla, funciona sin binario cuando el player responde,
  reporta la falta de ambos, pasa el archivo de cookies `0600` solo a la ruta
  `yt-dlp`, lo borra aunque falle y lo omite si no hay sesion. `Playable()`
  exige binario o ruta InnerTube.
- **translator**: Unison traduce el lote y Google cubre lo que falta; `gtx` cae
  a `dict-chrome-ex` cuando responde con limite; error si Google no puede
  dividir el lote en el numero de lineas pedido; entrada vacia no llama a la
  red.
- **music (metadatos)**: la segunda columna de YouTube ("Song", "Episode",
  "267K plays") no se toma como artista; los bullets separan artista y album.
- **lyrics**: una busqueda sin candidatos devuelve "sin letra" y nunca un
  documento nil (el fallo que dejaba el panel vacio por un panic); el fallback
  busca primero por titulo, asi que un artista ausente o incorrecto no oculta la
  letra. Los tests unitarios cubren `lyricsfile` por palabra, TTML, QRC, YRC,
  el orden de `ForTrackSources`, el evento SSE del stream y que las fuentes no
  integradas nunca se consulten; los `Live` de LRCLIB, Unison, el stream publico
  y NetEase se omiten salvo `STEFANI_LIVE=1`.
- **phonetics local**: IPA y lectura ES de frases conocidas, palabras
  desconocidas visibles, umbral de cobertura, monosilabas, palabras funcionales
  sin tilde y contracciones con apostrofo.
- **app**: una letra sin anotaciones recibe IPA local sin clave, una linea
  desconocida no se inventa y una anotacion de IA siempre tiene prioridad.
- **app (traduccion)**: `TranslateLyrics` cachea una respuesta completa,
  responde "No hay letra que traducir." sin tocar la red, no guarda una respuesta
  parcial (se reintenta en la siguiente apertura) y avisa si no hay traductor.
- **app (ajustes portatiles)**: exportar omite la clave de API, el ClientID y la
  ventana; importar aplica preferencias portatiles y conserva la clave guardada;
  un documento con `app` o `version` incorrectos se rechaza sin cambiar ajustes.
- **app (cuenta)**: `AccountDTO.Expired` refleja `ytaccount.ErrRevoked` y el
  estado bloqueado se distingue del conectado.
- **ytaccount**: `authHeader` manda todos los hashes SAPISID disponibles y
  funciona con solo la variante de primera parte; `NetscapeCookies` serializa el
  jar y devuelve vacio sin cookies; un HTTP 401 de InnerTube se reporta como
  `ErrRevoked`. `PlaylistTracks` sigue todas las continuaciones (dos páginas en
  el fixture, con una fila privada y una canción repetida que se conserva).
  `Home` expone el artista limpio de las tarjetas (`Canción • Kevin Kaarl` →
  Kevin Kaarl; `Canserbero • visualizaciones` → Canserbero).
- **raiz (main)**: `loginBrowserArgs` incluye `DeviceBoundSessions` y
  `EnableBoundSessionCredentials` para la ventana de login, mientras
  `webviewArgs` de la ventana principal no cambia.
- **music**: parseo de metadatos de InnerTube, refresco de credenciales una sola
  vez, `parseClock`, importacion de archivos no soportados, catalogo sin
  `Playable`.
- **lyrics**: LRC plano (UNSYNCED), LRC con tiempos de linea, LRC mejorado con
  tiempos por palabra, offsets, timestamps duplicados, orden fuera de secuencia,
  seleccion por duracion en LRCLIB, cache en SQLite (la segunda consulta no toca
  la red), lectura de `.lrc` al lado del audio.
- **ai**: reintento ante 429, limite de reintentos, 401 sin reintentar, respuesta
  vacia, cancelacion por contexto, limpieza de bloques markdown, backoff acotado.
- **phonetics**: validacion estricta (lineId inventado, `original` alterado),
  cache por clave, reparacion en un solo reintento, error de credenciales,
  normalizacion de IPA, busqueda de palabras.
- **app**: bootstrap con la demo, letra inexistente como estado (no error),
  validacion de URL de IA, clave solo en el almacen seguro, `needsSetup` sin
  clave, biblioteca, busqueda, importacion, parseo de URL de playlist, geometria
  de ventana y rechazo de esquemas peligrosos en `OpenExternal`.
- **about**: clientes de Wikipedia, Wikidata, Commons y Songfacts con servidores
  `httptest` (búsqueda, entradilla, apartados, imágenes, filtros de fotos, 404
  como `ErrNotFound`, 500 como error, etiquetas en
  español e ingles, anios y claims sin valor), reglas de emparejamiento (titulo
  normalizado + artista, mismo titulo de otro artista rechazado, desambiguaciones
  fuera), validacion del prompt (tipos desconocidos, fuentes inventadas, hechos
  de mas), cache y refresco (`Source` no llama al modelo, `Track` no repite
  busquedas tras `Source`, refresh ignora la cache), caidas (fuente sin red,
  respuesta del modelo que rompe el contrato, `STEFANI_DISABLE_AI`), articulo en
  ingles como contexto cuando el español es flaco, y el DTO plano con listas
  vacias serializadas como `[]`.

### Frontend

- **downloadStore / DownloadButton / DownloadsView / DownloadSettingsSection**:
  carga y resumen, dedupe de la cola, error del backend, cancelar/eliminar,
  carpeta de escritorio, estados del botón, confirmación de borrado, aviso de
  espacio bajo, aviso al iniciar una descarga y resumen agregado del último
  lote (completadas, omitidas, fallidas y progreso total); la suscripción a
  `downloads:changed` refresca la lista. El E2E móvil comprueba objetivos
  táctiles de 44 px en Ajustes > Descargas.
- **useTrackOffset**: carga el desfase guardado al cambiar de pista, guarda cada
  correccion, clampa a +/-3 s, `reset` escribe cero y una lectura fallida no
  rompe el panel.
- **AboutView**: muestra resumen, bloques con su fuente, chips y bloque de
  artista; avisa cuando el texto trata del artista o del album porque la
  cancion no tiene articulo propio; pide primero `aboutSource`, pinta la fuente y reemplaza por el resumen
  cuando llega de `aboutTrack` ("Redactando el resumen con IA…" mientras tanto,
  sin perder el texto si el modelo falla); pide actualizar con `refresh`, cae al
  texto original sin clave, ofrece buscar en Wikipedia si no hay fuentes y
  reintentar si la busqueda falla.
- **timeline**: linea activa (incluido el caso "antes del primer verso"), progreso
  por palabra, palabra activa, offset, soporte de karaoke.
- **format**: tiempos, duracion de estudio, fechas relativas, clamp.
- **LyricLine**: cada palabra se renderiza una sola vez (sin duplicar el texto del
  karaoke), IPA/aproximacion/traduccion solo en el verso activo, toggles, click y
  teclado sobre palabras, seek al pulsar el verso. Cubre ademas el respaldo de
  `translation` cuando la anotacion de IA no trae traduccion, el barrido CSS por
  `--sweep-edge` con `data-sweep`, el glow blanco con `wordGlow`, la ausencia de
  ámbar, la escala 0,95 -> 1 de la linea activa y la escalera de blur/opacidad
  por distancia.
- **Cuenta (SettingsView)**: el botón «Conectar» queda deshabilitado con
  «Inicié, estoy conectando» mientras `connecting` está activo (sin «Listo» ni
  «Conectar»), y muestra «Cerrar sesión» cuando el backend confirma la sesión.
- **timeline**: `wordSweep` (bordes -20 y 140, palabra de duracion cero sin NaN),
  `wordGlow` (lleno mientras se canta y decaimiento en `max(1.2x, 1200 ms)`),
  `scrollEase` cúbica in-out monótona y `scrollDurationMs` acotada entre 420 y
  1100 ms.
- **coverArt / lyricContrast**: recorte 64×64, acento vívido, tinte de zonas
  oscuras, blur, pico de brillo; scrim que sube en carátulas claras, contraste
  WCAG AA del gris (≥4.5:1), notas ≥3.5:1 y blanco ≥7:1.
- **theme**: normalizacion de ids y acentos hex, `applyTheme` sobre las
  propiedades CSS, contraste de `inkOn`, extraccion de acento desde pixeles,
  rechazo de pixeles neutros y persistencia/lectura tolerante a fallos.
- **themeStore**: aplica el tema almacenado, cambia de preset, alterna acento del
  tema o de portada y descarta respuestas viejas de `dominantAccent`.
- **lyricPrefs**: rango 90-130 % en pasos de 5, defaults con
  `prefers-reduced-motion`, parseo tolerante de JSON invalido o parcial,
  persistencia y actualizacion compartida entre consumidores; los interruptores
  de pronunciacion y traduccion viajan en el mismo documento.
- **media**: el proxy reintenta una vez con `Source.Refresh` cuando el edge de
  googlevideo responde 403/410, y entrega 206 con el rango pedido.
- **PlayShelfItem**: un artista genérico (`Canción` o vacío) no sustituye al
  artista, álbum, duración ni portada ya guardados; el reparador de filas
  antiguas solo reconoce placeholder como artista.
- **SidePanel**: el panel compartido de letras/About/cola persiste el ancho con
  teclado, lo reutiliza al remontar otra pestaña, lo restablece con doble clic y
  lo acota a 320–1100 px; `QueuePanel` expone el mismo separador.
- **panelWidth**: redondeo y limites del ancho, lectura tolerante y escritura
  con storage ausente o que lanza.
- **useMachineTranslations**: una sola peticion compartida entre el panel de
  letras y el inmersivo, nada mientras la traduccion esta oculta o hay
  anotaciones de IA, y aviso del servicio cuando no traduce.
- **SettingsView**: arranca en Cuenta y marca `aria-current`; el buscador filtra
  secciones por titulo o sinonimo; cambiar de pestana muestra la seccion;
  `playable` se refleja en la seccion de musica; la seccion Letras persiste sus
  controles, los interruptores de pronunciacion y traduccion, y ajusta el
  desfase del tema en curso; Apariencia cambia tokens y modo de acento; exportar descarga
  `stefani-ajustes.json`; importar recarga ajustes y reporta exito o error,
  deshabilitando los botones mientras trabaja.
- **catalog**: `filterSections` devuelve todo con consulta vacia, encuentra por
  titulo o termino ignorando mayusculas, conserva el orden y devuelve vacio si
  no hay coincidencia.
- **AboutView y demas**: sin cambios de contrato; siguen pasando junto al resto
  de la suite.

### Android (TinyDroid)

- `TestResolvePlaybackURLUsesPlatformMediaEndpointForLocalTracks` y
  `TestResolvePlaybackURLRejectsUnknownTrack` cubren la URL de reproducción
  directa/relativa que usa Android.
- `TestImportPathsSavesSelectedAudioInLibrary` comprueba que un archivo local
  importado queda en la biblioteca y conserva su ruta `/media/`.
- `audioStore.test.ts` verifica que `load()` no crea el grafo de Web Audio en
  Android (el culpable de que la canción avanzara sin sonar) y que en
  escritorio sí lo adjunta.
- `lib/androidBridge.test.ts` comprueba que el estado del reproductor se envía
  como JSON por `window.wails.stefaniPlayback` (incluida la carátula) y que
  `resolveAndroidArtwork` deja pasar URL públicas y convierte portadas relativas
  en data URL.
- `e2e/mobile.spec.ts` (viewport 432×768, `?mobile=1`) recorre la shell móvil:
  pestañas, búsqueda, mini reproductor, selector de listas abierto sobre el
  reproductor completo, ausencia de volumen y de etiquetas en las acciones
  secundarias, hoja de letra y el enrutado de `window.__stefaniAndroidBack`
  (reproductor → hoja → búsqueda → Inicio). El segundo test abre el hub de
  Ajustes, entra en Apariencia y Letras, comprueba que no hay «Guardar cambios»
  y que los cambios (tema, interruptor de pronunciación) se aplican al tocar.
  También entra en Fuentes de letras, comprueba que ningún knob sale de su
  track de 44×26 px y que el interruptor de Better Lyrics cambia de estado.
- `SettingsView.test.tsx` verifica que en Android se oculta «Conectar» con el
  aviso de cuenta no disponible y que no se muestra el efecto de ventana.
- La prueba manual en TinyDroid (APK debug arm64) está descrita en
  [ANDROID.md](ANDROID.md): búsqueda y reproducción en línea, importación SAF,
  reproducción local, panel móvil de letra/cola y ajustes.

### E2E (Playwright)

Contra `go run -tags server,production .`, con `STEFANI_HOME` y
`STEFANI_KEYRING_SERVICE` propios:

1. carga la biblioteca de demostracion desde el servicio Go y no registra errores
   de consola (la suite corre con `STEFANI_DISABLE_ONLINE=1`: determinista y sin
   red);
2. navega todas las secciones y mantiene `aria-current` en la activa;
3. muestra letra con tiempos por palabra, IPA, aproximacion y traduccion;
4. mantiene el ecualizador y su preset tras un `reload` (navegando por secciones
   de Ajustes);
5. crea una playlist que sobrevive a un `reload`;
6. el panel de letras no muestra los controles de estudio (Generar, Importar
   .lrc, Pronunciacion, Traduccion) y la barra del reproductor ofrece "Acerca de
   esta cancion";
7. rechaza un endpoint `http` remoto antes de guardar;
8. busca desde la barra y abre los resultados debajo;
9. abre Biblioteca > Descargas y Ajustes > Descargas, y muestra el estado vacío y
   la carpeta configurada sin depender de red.

## Verificaciones manuales con servicios reales

| Verificacion | Resultado |
|---|---|
| `https://lrclib.net/api/get` y `/search` | respuesta real con `hasWordSync` |
| YouTube Music InnerTube (busqueda) | `STEFANI_LIVE=1 go test ./internal/music -run Live -v` devuelve metadatos reales |
| Streaming de audio | `curl` con y sin `Range`: 200 y 206, WAV RIFF valido, 3.6 MB |
| Ruta completa de IA | stub OpenAI-compatible local: "Probar conexion" OK (4 ms) y 6 versos anotados, luego cacheados |
| Persistencia | tras reiniciar: playlists, ajustes, clave y progreso siguen ahi |

## Limitaciones del arnes

- **Audio en CI**: Chromium headless del entorno de automatizacion no decodifica
  audio (se comprobo tambien con un WAV en `data:`), asi que los E2E afirman los
  estados derivados del catalogo, la base y los eventos, no la forma de onda. La
  reproduccion real se verifico en la ventana nativa y con el servidor de medios
  via `curl`.
- **UI nativa**: el humo comprueba proceso, ventana, datos y cierre limpio; no
  compara pixeles. La revision visual se hizo sobre el build `server` en Chromium
  (capturas durante el desarrollo).
- **Linux y macOS**: el codigo no usa APIs exclusivas de Windows y la CI compila
  en Ubuntu, pero no se ejecuto la app nativa en esos sistemas.

## Verificación continua

El job `go` de `.github/workflows/ci.yml` ejecuta `go vet ./...`,
`go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`,
`go test . -count=1` (las 6 pruebas de raiz) y `go build` en Windows y Linux.
No anade jobs, plataformas ni assets de release nuevos.

## Como reproducir

```bash
# backend
go test ./internal/... -count=1
go vet ./...

# frontend
cd frontend
bun install --frozen-lockfile
bun run typecheck
bun run test

# E2E (compila el frontend y arranca el servidor Go real)
CI=1 bun run e2e

# humo nativo (Windows)
go build -o bin/stefani.exe .
powershell -NoProfile -ExecutionPolicy Bypass -File "$LOCALAPPDATA/Temp/stefani-native-smoke.ps1"
```

### Inicio de sesión de YouTube en Windows

El ayudante abre una ventana nativa y notifica al proceso principal cuando
Windows la muestra. Si sale antes de mostrarla o no llega a abrirse, Ajustes
recupera el botón Conectar e indica el fallo. Cerrar la ventana sin confirmar
una cuenta permite comprobar el estado otra vez o iniciar un intento nuevo.

Para probar un cambio de empaquetado, usa un MSIX instalado desde un canal
firmado y un perfil aislado. Abrir el EXE extraído del MSIX sirve para comprobar
el binario, pero no valida la identidad ni la activación del paquete. No guardes
cookies, tokens ni URLs de redirección en registros o resultados de pruebas.

### Audio Android, catálogo público y cuenta (005)

- Backend: `go test ./internal/... -count=1` (incluye `internal/media`,
  `internal/catalog`, `internal/ytaccount` y `internal/app`), `go vet ./...`.
- Frontend: `bun run test`, `bun run typecheck`, `bun run build`.
- E2E: `bun run e2e` (suite completa) y
  `e2e/mobile-audio.spec.ts` / `e2e/mobile-account.spec.ts` para la shell móvil.
- Android: `./gradlew :app:testDebugUnitTest`, `wails3 task android:build
  ARCH=arm64`, `wails3 task android:assemble:apk`, instalación y prueba en
  TinyDroid; la evidencia y limitaciones están en
  `specs/005-android-audio-account/validation.md`.

### Verificación 005 ejecutada (2026-12-31)

- **Automática**: `go test ./internal/... -count=1` y `go vet ./...` verdes;
  `bun run test` (68 archivos / 360 pruebas), `bun run typecheck` y
  `bun run build` verdes; Playwright suite completa **69 passed (3.1 m)**.
- **Inicio sin sesión**: `App.HomeFeed` consulta el catálogo público anónimo
  (`FEmusic_home` y `FEmusic_new_releases`) cuando no hay cuenta disponible o
  la home de la cuenta no devuelve filas; Inicio deja de quedar vacío en un
  primer uso. La prueba real del cliente anónimo devolvió 4 filas públicas
  («Año Nuevo», «Mixes de canciones», «Álbumes y singles», «Vídeos musicales»);
  la suite usa además un fixture `httptest` sin cookies.
- **Convergencia 005 (T056–T064)**: se corrigió la reproducción del historial
  local junto a la fila de cuenta (las pistas `local`/`demo` conservan su
  proveedor e ID y no pasan por `api.playShelfItem`); se ampliaron
  `GoogleLoginActivityTest`, `MobileSettingsView.test.tsx`, `appStore.test.ts` y
  `mobile-account.spec.ts` (bloqueo, connect/signout por puente, limpieza de
  cookies, importación con reproducción/descarga simuladas); se añadieron
  `internal/app/audio_test.go`, pruebas `416`/`405` en `internal/media`, pruebas
  de cancelación real de fundido y EQ en frontend, captura de logs sin cookies y
  la actualización de `docs/ROADMAP.md`. Quedan abiertas T017/T058/T059 por
  requerir dispositivo físico.
- **SC-002 (medición en navegador móvil)**: 20 cambios de intensidad espacial
  consecutivos, 20/20 aplicados y reflejados en menos de 1 s; no se midió el
  silencio/corte audible en un dispositivo físico (TinyDroid usa fallback sin
  Web Audio). La medición en hardware real queda pendiente.
- **SC-006 (medición simulada)**: 10/10 intentos de mix desde una pista sin
  cuenta llenaron la cola con una pista reproducible usando la ruta
  `AutoplayTracks` interceptada en E2E; sin conexión se mostró «No hay un mix
  disponible para esta canción» en 1/1. No se midió contra la red real de
  YouTube Music en esta sesión.
- **SC-007**: no se completó un login real de Google en Android; se verificaron
  compilación/JVM, el puente nativo y la UI de estados (`blocked`/sin cuenta).
  La medición de <2 min queda pendiente de dispositivo con cuenta.
- **TinyDroid**: APK `bin/stefani.apk` (36 813 920 bytes) instalado y abierto en
  `emulator-5554` (432×768); Inicio mostró la fila pública «Año Nuevo» sin
  sesión (`tinydroid-home-public.png`). Ajustes > Audio mostró el aviso de fallback y los
  controles de salida; Ajustes > Cuenta y el catálogo público se validaron en
  E2E/WebView móvil. TinyDroid no permite `wm size` (la resolución se fija al
  arrancar), así que la matriz de 360 px/200 %/9 temas se ejecutó en Playwright
  y la prueba TinyDroid con `font_scale 2.0` quedó como muestra limitada
  (`specs/005-android-audio-account/tinydroid-matrix-360-200.png`).
- **Matriz 360 px / 200 % / 9 temas**: `e2e/mobile-settings-matrix.spec.ts`
  pasó en los nueve temas (Audio con controles habilitados mediante
  `AudioCapabilities` simulado y Cuenta en estado `blocked`), sin overflow
  horizontal en `.m-settings-scroll` ni en `.mobile-shell`.

### Refinamiento UI/UX Android (004)

- Frontend: `bun run test` (incluye `mobileTokens`, `useAdaptiveLayout`,
  `useSwipeGesture`, `haptics`, primitivas móviles, `MobileThemePreview`,
  `ThemeGallery`, `MobileNavRail`, `MobileLibraryView`, cobertura de tokens),
  `bun run typecheck`, `bun run build`.
- E2E: `CI=1 bun run e2e e2e/mobile-adaptive.spec.ts e2e/mobile-themes.spec.ts`
  contra `?mobile=1`; viewports 360×800, 720×1000, 1100×800 y 800×360.
- Android: `./gradlew :app:testDebugUnitTest` (incluye `MainActivityRangeTest` y
  `ThemeAppearanceTest`), `wails3 task android:build/assemble:apk` y prueba
  TinyDroid/emulador. La matriz completa de temas/escalas y la verificación
  física de insets/háptica/FPS se registran en
  `specs/004-android-ui-ux-refinement/audit.md`.

### Tema Apple de escritorio (006)

- **Frontend**: `bun run test` (69 archivos / 369 pruebas), `bun run typecheck`, `bun run build`.
- **E2E**: `bun run e2e e2e/apple-theme.spec.ts` (6/6) y suite completa (77 passed, 3.5 m).
- **Evidencia y matriz SC-001–SC-007**: `specs/006-apple-desktop-theme/validation.md`; capturas en `specs/006-apple-desktop-theme/screenshots/` (Inicio, playlist, inmersivo y Ajustes en 1280×720, 1440×900 y 1920×1080).
- **Alcance**: solo escritorio; Android/móvil conserva sus nueve temas. Apple está en la sección normal de temas y su selección persiste en `stefani.theme`. Paleta `#0F0F10`/`#18181A`/`#212124`/`#2C2C30`, acento primario blanco y acento de control verde `#1ED760`, superficies suaves, álbum en la píldora flotante y modo letras en dos columnas con brillo por palabra; el modo de acento de portada adapta controles primarios/sliders/interruptores/progreso y restaura el acento del tema; la barra flotante es transparente alrededor, se limita a la columna central con márgenes de 16 px y respeta Mica/Acrílico/Transparente; tokens y reglas se aplican a toda la app, incluidos Ajustes, biblioteca, listas, descargas, autoplay/radio, menús, notificaciones y estados vacío/carga/error; el shell móvil ignora `stefani.theme=apple` y vuelve a `stefani` sin borrar la preferencia.
- **Límite**: no se reconstruyó ni probó el instalador Windows empaquetado; la validación usó el frontend build y el servidor Go real del entorno E2E.


### Optimización de recursos (007)

- **Unitarias**: `frontend/src/lib/activity.test.ts`, `frameScheduler.test.ts`, `useWindowedList.test.tsx`, `coverCache.test.ts`, `frontend/scripts/perf-report-schema.test.ts` y `perf-budget.test.ts`.
- **Backend**: `TestRecordingCacheIsBoundedAndKeepsInFlightEntries` en `internal/app/playback_recording_test.go`; `TestWindowVisibilityPayloadContract` en `main_test.go`.
- **E2E**: `frontend/e2e/performance.spec.ts` cubre suspensión/reanudación de escritorio, señales Android simuladas y presión de memoria.
- **Medición local**: ver `specs/007-optimizacion-recursos-desktop-movil/quickstart.md`. Requiere escritorio compilado y, para móvil, TinyDroid/emulador conectado por ADB; si faltan, el arnés registra la limitación y no inventa métricas.
- **Estado de esta pasada**: ver `specs/007-optimizacion-recursos-desktop-movil/validation.md`; la línea base completa y las capturas antes/después quedan pendientes porque el entorno no tenía dispositivo ADB/SDK Android y la optimización se implementó antes de correr el arnés completo.
