# Arquitectura

## Vista general

```
React 19 (frontend/src)
   │  bindings generados (frontend/bindings)
   ▼
internal/app  ── servicio Wails (DTOs, validacion de entrada, eventos)
   ├── internal/music      proveedores de catálogo, InnerTube visionOS y yt-dlp
   ├── internal/lyrics     parseo LRC/TTML/QRC/YRC, fuentes publicas, LRCLIB, cache
   ├── internal/phonetics  prompts, validación estricta, cache
   ├── internal/translator traducción automática de letras sin proveedor de IA
   ├── internal/about      Wikipedia, Wikidata, Songfacts y fotos de Commons para "Acerca de esta canción"
   ├── internal/ai         cliente OpenAI-compatible (timeout, retry, JSON)
   ├── internal/demo       fixture de tests: catálogo generado
   ├── internal/storage    SQLite, migraciones, repositorios
   ├── internal/config     ajustes tipados en JSON
   ├── internal/secret     almacén de credenciales del SO
   ├── internal/media      síntesis WAV y servidor loopback con Range
   ├── internal/ytaccount  sesión de Google en el perfil WebView2
   └── internal/domain     tipos compartidos, sin dependencias
```

La direccion de dependencias es siempre hacia `domain` y `storage`; ningun
paquete de dominio importa Wails. `internal/app` es el unico que conoce el
contrato con el frontend (DTOs) y el unico que habla con todos los servicios.

## Por que un servidor loopback para el audio

El reproductor necesita `Range` para poder buscar dentro de una pista, y la misma
URL tiene que funcionar en `wails3 dev`, en la app empaquetada y en el build
`server` que usa Playwright. El asset server de Wails no cubre los tres casos con
la misma semantica, asi que `internal/media.Server` abre un listener en
`127.0.0.1:0`, exige un token aleatorio por sesion y sirve solo IDs de pista
resueltos en la base de datos. La URL no contiene rutas: un request manipulado no
puede leer archivos arbitrarios.

## Reloj de reproduccion

Hay un solo `HTMLAudioElement` (creado de forma perezosa en
`frontend/src/stores/playerStore.ts`). Un bucle `requestAnimationFrame` publica su
posicion en un store externo (`frontend/src/player/clock.ts`) y el resto de la UI
se suscribe por campo (`usePlaybackTime`, `useDuration`, `useIsPlaying`). Ningun
componente mantiene su propio temporizador: la letra y la barra de progreso
derivan todo del mismo valor, lo que elimina la deriva entre paneles.

## Modelo de datos

SQLite con migraciones embebidas y versionadas (`PRAGMA user_version`). Cada
migracion corre en su propia transaccion; una migracion fallida deja la base en el
ultimo paso completo. El esquema actual es `user_version` = 7 (la migración 7 repara bases que quedaron marcadas en 6 sin las tablas de descargas).

- `tracks` guarda la ruta del audio local (`audio_path`) para los proveedores que
  lo tienen; el resto son entradas de catalogo.
- `lyrics_documents` / `lyrics_lines` / `lyrics_words` normalizan la letra. Los
  IDs de verso son direccionables por contenido (`lrc_<hash>-l000-<hash>`), de
  modo que una reconstruccion conserva las anotaciones de los versos que no
  cambiaron.
- `phonetic_annotations` tiene un indice unico por `(line_id, accent)`; la clave
  de cache incluye version de motor, modelo, prompt y formato de salida.
- `line_translations` guarda la traducción automática de cada verso con clave
  primaria `(line_id, target)` y `ON DELETE CASCADE` hacia `tracks`. Como el
  `line_id` deriva del contenido, un verso editado recibe otro id y no hereda la
  traducción vieja. La migración `0005_line_translations.sql` la incorpora.
- `playback_history`, `settings` y `track_offsets` completan el estado local; el
  ultimo guarda el desfase manual de la letra por cancion, que se aplica encima
  del que declare el `.lrc`.
- `track_about_sources` cachea el material que dieron las fuentes (y tambien el
  "no hay nada", para no repetir la busqueda en cada apertura); `track_about`
  guarda el resumen de la IA con sus bloques. Los dos duran 30 dias y `refresh`
  los ignora.

## Acerca de esta cancion

`internal/about` resuelve primero las fuentes y despues, si hay proveedor de IA,
redacta. La busqueda intenta el articulo de la cancion en espanol y en ingles,
cae al del album y al del artista si no existe. El `AboutDTO` expone `subject`
(`song`, `album` o `artist`) con el tipo del articulo primario: el panel lo usa
para avisar («No hay un articulo sobre esta cancion: este texto trata sobre el
artista o el album») y el prompt recibe el mismo campo para no atribuir a la
cancion datos que las fuentes no dan. Un candidato solo cuenta si el
titulo normalizado coincide y la descripcion o el arranque mencionan al artista,
asi que una cancion homonima de otro no se acepta. Del articulo aceptado se
guardan la entradilla y los apartados utiles (composicion, letra, historia,
recepcion, legado...), que es donde suele estar la historia. Si el articulo
aceptado es flaco (sin apartados utiles y con una entradilla de menos de 600
caracteres), se busca el tema en ingles y se le pasa solo al modelo como
contexto: la entradilla que ve el usuario sigue siendo la del idioma elegido y
las dos se acreditan como fuente.

El `wikibase_item` de la entradilla abre los hechos de Wikidata (ano, genero,
sello, compositor, letrista, productor, album) y se muestran como chips. Todo
eso es el `Material`: se cachea y es tambien lo que se muestra sin clave de IA
(la entradilla real con su enlace).

Ademas de Wikipedia, `resolve` consulta **Songfacts** (significado y datos
curiosos; puede ser la fuente primaria si no hay articulo) y **Wikimedia
Commons** (hasta cuatro fotos del artista con licencia y credito, con la
miniatura de Wikipedia como respaldo). `AboutDTO.artist.image` y
`AboutDTO.photos` alimentan la foto circular del artista y la galeria del panel.
El material guarda `version = 2` para que una pista ya cacheada se enriquezca
en la siguiente apertura; el resumen se regenera una vez si quedo mas viejo que
el material nuevo.

Con proveedor, el prompt recibe solo ese material en JSON y devuelve un resumen,
bloques `origin`, `meaning`, `trivia` o `legacy`, y hasta cuatro hechos.
`parseGeneration` valida largos y tipos, descarta cualquier `source` que no este
en la lista y exige al menos una fuente real por bloque; si el resumen falta, no
se muestra nada generado. Las secciones se titulan desde el codigo, no desde el
modelo.

Las peticiones a las wikis llevan un `User-Agent` con el nombre y el repo, y
pasan por un gate con medio segundo entre peticiones, en serie. Las licencias
van junto a cada fuente: Wikipedia CC BY-SA 4.0, Wikidata CC0.

El panel lee en dos pasos. `Source` devuelve el material y, si existe, el
resumen en cache sin llamar al modelo: la UI pinta la entradilla, los chips y
las fuentes de una. Si hay proveedor y el resumen no esta en cache, `AboutTrack`
lo genera y completa los bloques; un resultado disponible, sin resumen, sin
aviso y sin `needsSetup` es la senal de "pendiente" que usa la UI.

## Pipeline de audio

`music.YtDlp.Resolve` intenta primero la ruta rápida de `music.Player`: un
cliente InnerTube `VISIONOS` que hace `POST youtubei/v1/player` con los headers
`X-YouTube-Client-Name: 101` y `X-YouTube-Client-Version: 1.02`, y `visitorData`
obtenido de la portada de YouTube y cacheado 24 horas. De `adaptiveFormats` elige
el primer `itag` en orden 251 (Opus), 140 (AAC-LC) y 139 (HE-AAC) que traiga una
URL `https` de `googlevideo.com`; esa URL llega sin cifra `n`/`sig` y sin PO
token. Si `playabilityStatus` no es `OK`, no hay formato o la URL no valida,
`Resolve` cae a `yt-dlp` como hasta ahora y conserva la caché y la expiración por
`videoID` (hasta `expire - 90 s`, o 4 h si la URL no lo declara).

El fallback usa la sesión iniciada en el perfil WebView2: `SetCookieSource` entrega
`NetscapeCookies()` y `YtDlp.Resolve` la escribe en un archivo temporal `0600`
que pasa con `--cookies` solo a la ruta de `yt-dlp` y borra al terminar, tanto si
la herramienta responde como si falla. `YtDlp.Playable()` es verdadero si existe
el binario o la ruta InnerTube está configurada, y `OnlineDTO.Playable` lleva ese
estado a la UI de Ajustes (`playable`).

## Sesión de YouTube

`main.go` aplica `loginDisabledFeatures()` (`DeviceBoundSessions` y
`EnableBoundSessionCredentials`) en `application.Options.WindowsOptions.DisabledFeatures`.
Wails 3.1 comparte un solo entorno WebView2 y no tiene argumentos por ventana, así
que los flags son globales al entorno; sin ellos Google ata el inicio de sesión a
una clave del navegador (`__Secure-1PSIDRTS`) y la sesión copiada muere en horas.

El inicio de sesión vive en un proceso ayudante (`stefani.exe --login <raíz> <url>
<puerto>`) con su propio perfil `webview-login/EBWebView`: mientras su WebView2
sigue vivo, Chromium mantiene bloqueada la base de cookies y las cookies nuevas
quedan en memoria; por eso no basta leer el archivo mientras la ventana está
abierta. El ayudante abre la ventana, consulta el puerto DevTools de loopback
(efímero, solo durante el inicio de sesión) con `Network.getAllCookies` y, al ver
`SAPISID` en `youtube.com`, cierra la ventana y termina. Al salir su navegador,
las cookies se vuelcan a disco; el proceso principal espera a que el perfil quede
legible (`WaitProfileReleased`), emite `account:closed` y el frontend vuelve a
pedir `AccountStatus`. Un inicio de sesión existente del perfil `webview` se
migra una vez a `webview-login` al arrancar (solo `Local State` y `Cookies`).
`eventSink` conecta el `Emitter` de la app con `wailsApp.Event` después de
construir Wails, para que los eventos de cuenta y progreso sí lleguen al
frontend.

`ytaccount.authHeader()` construye el header `Authorization` como el cliente web:
`SAPISIDHASH` con `SAPISID`, `SAPISID1PHASH` con `__Secure-1PAPISID` y
`SAPISID3PHASH` con `__Secure-3PAPISID`, según las cookies presentes; basta una
sola variante de primera parte para autenticar. Un HTTP 401 de InnerTube se
traduce a `ytaccount.ErrRevoked`, que `internal/app` convierte en
`AccountDTO.Expired` y Ajustes muestra con el aviso «La sesión caducó».

## Traducción de letras sin IA

`internal/translator.Client` traduce lotes de líneas sin clave ni proveedor de IA:
primero `POST https://unison.betterlyrics.org/translate`, y para lo que falte o
falle el endpoint sin clave de Google `translate_a/single` con `client=gtx` y,
como respaldo ante límites, el endpoint `translate_a/single` de
`clients5.google.com` con `client=dict-chrome-ex`. Antes
de enviar deduplica líneas vacías o repetidas; al recibir la respuesta de Google
la trocea por el separador del lote (o por `;` o saltos de línea) y falla si no
puede dividirla en el número exacto de líneas pedido, para no mostrar una línea
equivocada.

`App.TranslateLyrics(trackID)` lee primero `line_translations`, pide solo los ids
sin traducir y guarda con `DB.SaveTranslations` únicamente las respuestas
completas; si falta alguna línea no la cachea y la próxima apertura vuelve a
reintentar las pendientes, aunque pinta lo que sí llegó. `DB.Translations`
devuelve el mapa por `line_id` y `target`.

En el frontend `api.translateLyrics(trackID)` llama al binding. `LyricLine` recibe
`translation` como respaldo cuando `annotation.translation` no existe (la IA
siempre tiene prioridad), `LyricsView` pasa el mapa `translations` y `StudyPanel`
consulta solo si `showTranslation` está activo y no hay anotaciones generadas por
IA. La UI muestra «Traducción automática» o el aviso que traiga el DTO. Privacidad:
cuando esa traducción se muestra, las líneas de la letra viajan a Unison y a
Google; no se envía nada si la traducción está oculta o si ya hay anotación de IA.

## Karaoke y preferencias de letra

`frontend/src/lib/timeline.ts` expone dos helpers puros: `wordSweep` (progreso del
barrido de color por palabra, acotado a -20..140) y `wordGlow` (brillo que empieza
lleno mientras se canta la palabra y decae a cero durante `max(1.2 x duración,
1200 ms)`). `LyricLine` pinta el gradiente con un borde suave de 10 puntos, aplica
el glow y escala la línea activa de 0,95 a 1 en 166 ms; por distancia a la línea
activa usa una escalera de blur y opacidad: distancia 1 lleva blur 0.7 px y 70 % de
opacidad, distancia 2 lleva 1.5 px y 45 %, y más de 2 queda al 35 % sin blur.

Las preferencias viven en `frontend/src/lib/lyricPrefs.ts` con localStorage
`stefani.lyrics`: tamaño de letra de 90 % a 130 % en pasos de 5, brillo y
animación. Por defecto brillo y animación respetan `prefers-reduced-motion` del
sistema y se editan en la sección Letras de Ajustes.

## Ajustes, temas y exportación portátil

Ajustes usa `frontend/src/features/settings/catalog.ts` (`SETTINGS_SECTIONS` y
`filterSections`) para navegar con buscador por Cuenta, Proveedor de IA, Música en
línea (con `AudioPanel`), Letras, Fuentes de letras, Apariencia y Acerca de,
marcando la sección
activa con `aria-current="page"`.

Los temas son conjuntos completos de tokens CSS en `frontend/src/lib/theme.ts`:
presets `stefani` y `papel`; `applyTheme` escribe las propiedades en la raíz del
documento y `dominantAccent` toma un acento dominante de la portada dibujándola en
un canvas de 16 x 16, con `themeStore` como estado. El modo de acento puede ser
del tema o de la portada.

La barra de título integrada (`frontend/src/components/layout/TopNav.tsx`, 42 px,
tokens `titlebar-*`) lleva la marca, la búsqueda global y, a la derecha, el
engranaje de Ajustes pegado a `WindowControls` (minimizar, maximizar, cerrar).
El arrastre de ventana usa `--wails-draggable: drag` en la barra y `no-drag` en
sus controles. Apariencia incluye además el efecto de ventana (`windowEffect`:
`solid`, `mica`, `acrylic`, `transparent`): se guarda en la configuración, el
backend lo aplica al crear la ventana y el frontend lo refleja en
`<html data-window-effect="...">` con `applyWindowEffect` para la vista previa y
las reglas translúcidas de `styles/index.css`. `docs/DESIGN_SYSTEM.md` es la guía
de estilo propia vigente.

El backend expone `ExportSettings` e `ImportSettings` en
`internal/app/settings_export.go`. El documento es
`{app:"stefani-settings", version:1, llm, features, accent}`; nunca incluye la
clave de API, el ClientID ni la geometría de ventana. Al importar se ignoran los
campos desconocidos y la clave guardada en el almacén del sistema queda intacta.
En la sección Acerca de, exportar descarga `stefani-ajustes.json` e importar lee un
archivo JSON.

## Panel de letras, barra del reproductor y paneles

El panel de letras solo muestra el título, el aviso de traducción automática y la
letra: los botones de recargar, importar `.lrc`, "Generar" con IA, Pronunciación,
Traducción, Acerca de y Desfase salieron de ahí. Letras, «Acerca de esta canción»
y Cola comparten el mismo `SidePanel` (`components/layout/SidePanel.tsx`): su
ancho se arrastra entre 320 y 1100 px, se guarda en `stefani.lyrics.width` y se
reutiliza al cambiar de pestaña; el sidebar se pliega a 64 px con
solo iconos y su ancho (180 a 320 px) vive en `stefani.sidebar.width`. Pronunciación,
traducción, tamaño, brillo, animación y el desfase por canción están en Ajustes >
Letras (`LyricPrefs`, localStorage `stefani.lyrics`). "Acerca de esta canción" se
abre desde el botón de información de la barra del reproductor, que usa el panel
lateral `about`. `useMachineTranslations` es la única fuente de traducción
automática y la comparte el panel de letras con el modo inmersivo. La barra de
progreso del tema de la app usa `--color-ink` y `--color-line-strong`, de modo que
el tema claro (papel) también la muestra.

El modo inmersivo tiene letras más grandes (`clamp(24px, 2.7vw, 39px)`), la
columna de letra desplazada a la derecha y una portada mayor
(`clamp(240px, 31vw, 560px)`). El reloj de reproducción se publica en cada frame
de animación (60 fps+) y solo lo consumen los nodos pequeños que lo necesitan: la
línea activa, el pie del inmersivo (`ImmersiveProgress`), la barra del reproductor
(`PlayerProgress`) y la sesión de medios del sistema (una vez por segundo). Antes
el inmersivo entero, portada y lista de letras incluidas, se re-renderizaba en
cada frame. El fondo WebGL y la onda de progreso también se dibujan en cada
frame; el render por hardware es el modo por defecto.
En Ajustes > Música en línea solo queda el panel de audio: el interruptor de
YouTube Music desapareció (siempre está activo) y el estado del resolvedor
(`yt-dlp listo`, botón de actualizar) ya no se muestra al usuario.

## Contratos del servicio

`internal/app` expone DTOs planos (nunca tipos de dominio) y sigue una regla:

- Estados previsibles (sin letra, sin clave de IA, proveedor deshabilitado) se
  devuelven como campos del DTO (`available`, `notice`, `needsSetup`).
- Errores de programacion o de infraestructura se devuelven como `error` de Go y
  la UI los muestra como aviso.

Asi la interfaz no depende de mensajes de excepcion para pintar estados.

## Concurrencia

- HTTP saliente con `context.WithTimeout` y reintentos con backoff exponencial y
  jitter, acotados por `maxRetries`.
- La base abre con `SetMaxOpenConns(1)` (SQLite tiene un solo escritor) y WAL.
- Las anotaciones se emiten por lotes y publican progreso por eventos
  (`annotate:progress`), sin bloquear el hilo de UI.

## Errores del proveedor de IA

`internal/ai` clasifica los fallos (`ErrAuth`, `ErrRateLimited`,
`ErrNoEndpoint`, `ErrEmptyAnswer`) para que `internal/phonetics` y `internal/app`
puedan reaccionar distinto: pedir configuracion, reintentar, o informar un error
real. Nunca se guarda una respuesta que no pase la validacion.

## Audio Android, catálogo público y cuenta (005)

- **Audio**: `internal/media` expone `/health` y `/media/<id>` en `127.0.0.1`
  con token, CORS y Range. En Android, `App.AudioCapabilities()` entrega el
  `probeUrl`; si el WebView lo alcanza, `ResolvePlaybackURL(trackID, refresh,
  processed)` devuelve la URL loopback y `audioStore` adjunta el grafo Web Audio
  existente con `crossOrigin="anonymous"`. Si el sondeo falla, el reproductor
  mantiene `/media/<id>` (asset bridge) o `googlevideo` directo y no adjunta el
  grafo; Ajustes > Audio muestra el aviso.
- **Catálogo**: `internal/catalog` usa `music.YTMusic.BrowseDocument`/
  `SearchDocument` anónimos y parsers compartidos con `internal/ytaccount`.
  `OpenArtist`/`OpenCollection` leen primero el catálogo público; solo las
  playlists privadas con sesión usan el cliente autenticado.
- **Cuenta Android**: `GoogleLoginActivity` captura cookies `.youtube.com` y las
  guarda en `EncryptedSharedPreferences` (`stefani:ytaccount.session`); el
  backend las lee con `ytaccount.NewWithStore` y nunca cruzan JavaScript ni
  SQLite. El frontend Android invoca el puente nativo y mantiene `connecting`
  local hasta `account:closed`; `SettingsView` de escritorio no cambia.


## Rendimiento y ciclo de vida (007)

- **Actividad única**: `frontend/src/lib/activity.ts` combina Page Visibility, el evento nativo `window:visibility` (escritorio), `android:ForegroundChanged`, `android:ScreenLocked`/`ScreenUnlocked` y `android:MemoryPressure`, además de `prefers-reduced-motion`. Deriva `canAnimate`, `canPublishClock` y `shouldRefreshUi` sin re-render global.
- **Scheduler compartido**: `frontend/src/lib/frameScheduler.ts` mantiene un solo `requestAnimationFrame` con suscriptores y cadencias; se pausa cuando la app está oculta, minimizada, en segundo plano o con la pantalla bloqueada y se reanuda con sincronización. El reloj del reproductor, `WavyProgress`, `AmbientBackdrop`, `useCoverPulse`, `LyricsView` y `AudioPanel` lo consumen; el audio crítico (crossfade/órbita espacial) no depende del rAF visual.
- **Listas y recursos**: `frontend/src/lib/useWindowedList.ts` ventana listas de más de 120 filas (overscan 8–10, ARIA, foco fijado); `TrackList` y `MobileTrackList` la usan, y las listas secundarias aplican contención CSS. `frontend/src/lib/coverCache.ts` limita a 16 entradas el `CoverArt` procesado y se limpia con presión de memoria.
- **Backend**: la caché de sesión `recordingCache` (`internal/app/playback_recording.go`) está acotada a 256 entradas sin evictar resoluciones en vuelo; `App.Downloads()` solo reconcilia archivos cuando la cola está inactiva y el progreso de descargas ya se emite coalescido por segundo.
- **Medición local**: `scripts/perf/measure-windows.ps1`, `scripts/perf/measure-mobile.ps1` y `frontend/scripts/perf-scenarios.ts` generan informes locales validados por `frontend/scripts/perf-report-schema.ts`; `frontend/scripts/perf-budget.ts` compara presupuestos. Sin telemetría ni panel visible.
