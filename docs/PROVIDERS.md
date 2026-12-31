# Proveedores

Toda integracion externa vive detras de un contrato y se puede desactivar. El
motor educativo no depende de ninguno en particular.

## Resumen de capacidades

| Proveedor | Buscar | Metadatos | Portada | Reproducir | Letras | Estado real |
|---|---|---|---|---|---|---|
| Demo (sintetizado) | si | si | degradado generado | **si** | si, con tiempos por palabra | verificado |
| Archivos locales | si | segun etiquetas ID3/Vorbis | no | **si** | archivo `.lrc` al lado del audio | verificado |
| LRCLIB | — | — | — | — | si, por verso o por palabra (`lyricsfile`) | verificado contra la API real |
| Stream público de letras | — | — | — | — | Better Lyrics, BiniLyrics, QQ Music (Portato) y KuGou (Legato) | verificado en vivo |
| Unison | — | — | — | — | TTML, LRC richsync o plano | verificado contra la API real (404 = sin letra) |
| NetEase Cloud Music | — | — | — | — | YRC por palabra y LRC por línea/plana | verificado contra la API real |
| YouTube Music (experimental) | si | si | si | **si**, con yt-dlp o InnerTube | no | busqueda y reproduccion en linea verificadas |
| IA (OpenAI-compatible) | — | — | — | — | IPA, aproximacion, traduccion, diccionario | verificado con un stub local |
| Wikipedia (REST + Action API) | — | — | — | — | — | **Acerca de esta cancion**: entradilla, apartados y fotos; la IA resume | verificado contra la API real |
| Wikimedia Commons | — | — | — | — | — | **Acerca de esta cancion**: galería de fotos del artista con licencia y crédito | verificado contra la API real |
| Songfacts | — | — | — | — | — | **Acerca de esta cancion**: significado y datos curiosos (texto citado y enlazado) | verificado contra la página real |
| Wikidata (`wbgetentities`) | — | año, genero, sello, creditos | — | — | — | chips de "Acerca de" | verificado contra la API real |

## Demo

`internal/demo` es un fixture de pruebas con tres canciones originales; la app no lo siembra salvo `STEFANI_SEED_DEMO=1`.
El audio no se descarga: se sintetiza con `internal/media` (pads, melodia, pulso)
a partir de la misma partitura que produce los tiempos por palabra, asi que audio
y letra estan alineados por construccion. Los WAV se generan en
`<datos>/demo/*.wav` la primera vez y se reutilizan.

Las anotaciones vienen precalculadas con `model = "precomputed"`. Son una
**semilla**: si el usuario genera anotaciones con IA, la semilla no las
sobrescribe en el siguiente arranque (hay una prueba de regresion para eso).

## Archivos locales

- Extensiones: `.mp3 .m4a .aac .wav .flac .ogg .opus`.
- Metadatos leidos con `github.com/dhowden/tag`; si no hay etiquetas, el titulo es
  el nombre del archivo.
- La ruta se guarda tal cual: la app **no copia** el archivo. Si el usuario lo
  mueve, la pista deja de sonar y la UI lo informa.
- La duracion se completa cuando el motor de audio la reporta
  (`SetTrackDuration`).
- Letra: si existe `<mismo nombre>.lrc` junto al audio, se importa sola.

## LRCLIB

- `GET /api/get` con titulo, artista y duracion; si no hay coincidencia exacta,
  `GET /api/search` y se elige el candidato con mejor puntuacion (titulo, artista,
  tolerancia de duracion y preferencia por tiempos por palabra).
- Formatos: `lyricsfile` (por palabra, con `words` por linea), LRC
  (`[mm:ss.xx]`) y LRC mejorado (`<mm:ss.xx>` por palabra). El texto plano se
  guarda como `UNSYNCED`.
- Una consulta por pista y el resultado se cachea en SQLite; el `User-Agent`
  identifica la app, segun la politica del servicio.
- Si la letra solo trae tiempos por verso, la UI lo dice y no inventa tiempos por
  palabra.

### Fuentes de letras en Ajustes

Ajustes > Fuentes de letras muestra el catalogo agrupado por formato (silaba,
palabra, linea y plana) e indica que fuentes estan integradas y cuales siguen
disponibles. El orden y los interruptores se guardan en `stefani.lyricSources`
(localStorage) y el backend los recibe como lista ordenada de IDs.

- **Integradas (15)**: Better Lyrics, BiniLyrics, QQ Music (Portato) y KuGou
  (Legato) mediante el stream publico de letras; Unison (TTML, LRC richsync o
  plano); NetEase Cloud Music (YRC por palabra, LRC por linea y plana); LRCLib
  (linea, plana y por palabra con `lyricsfile`). Antes que cualquier fuente
  remota se leen los `.lrc` locales junto al archivo de audio.
- **Disponibles (2, sin integrar)**: "Sincronizada a partir de la original" y
  YouTube Music (plana). Sus interruptores y flechas quedan desactivados.
- El backend (`ForTrackSources`) consulta en el orden pedido y solo pide cada
  grupo (stream, Unison, NetEase, LRCLIB) cuando llega a esa fuente. NetEase
  empieza desactivada; el resto de integradas empiezan activadas.

## YouTube Music (experimental)

- Cliente InnerTube publico (`WEB_REMIX`), la misma superficie que usa el sitio
  web. La clave de API se descubre en el HTML de `music.youtube.com` y se
  refresca una vez si el servicio la rechaza.
- Operaciones: búsqueda (`/youtubei/v1/search`) y lectura de playlists públicas
  (`/youtubei/v1/browse` con `browseId=VL...`).
- **No** extrae audio por sí mismo: los resultados se marcan `Playable=false`
  cuando no hay resolvedor disponible y el copy de estado/importación lo indica.
  La reproducción en línea se resuelve aparte, en la sección siguiente, y la app
  la ofrece cuando el resolvedor está operativo.
- Detras de un flag (`features.youtubeMusic`). Si falla, la busqueda local sigue
  funcionando y se registra un aviso.

## IA (fonetica, traduccion, diccionario)

- Cualquier endpoint compatible con `POST /chat/completions`. Configurable: URL
  base, modelo, temperatura, timeout, reintentos y modo JSON.
- `https` obligatorio; `http` solo para `localhost`, `127.0.0.1` o `::1`.
- La clave se guarda en el almacen del sistema operativo (`go-keyring`), nunca en
  SQLite ni en los registros.
- Respuestas validadas: JSON bien formado, `lineId` exactos (no inventados),
  `original` identico al verso pedido, IPA con caracteres IPA, longitudes maximas
  y notas acotadas. Un lote rechazado se reintenta una vez con el error; lo que
  sigue fallando no se guarda.
- Cache por `(texto normalizado, acento, version de motor, modelo, version de
  prompt, version de formato)`.

## Politica de fallos

| Situacion | Comportamiento |
|---|---|
| Sin red | busqueda local y demo siguen funcionando; el error se informa como aviso |
| 429 / 5xx del LLM | reintentos acotados con backoff y jitter; luego error claro |
| 401 / 403 del LLM | "el proveedor rechazo la clave", sin reintentos |
| Sin clave | `needsSetup`: la UI lleva a Ajustes en lugar de fallar |
| Playlist privada o regional | cero resultados + aviso |
| Cambio de contrato de YouTube | el proveedor queda no disponible y se registra; no bloquea la app |

## Reproducción en línea (YouTube Music)

`music.YtDlp` resuelve una URL de audio y `media` la reenvia al reproductor con
soporte de `Range`. La ruta rápida es el cliente InnerTube `VISIONOS`
(`music.Player`), que obtiene una URL `googlevideo.com` directa sin cifra `n`/`sig`
ni PO token; `yt-dlp` queda como respaldo y recibe la sesión iniciada en un
archivo temporal.

| Aspecto | Comportamiento |
|---|---|
| Ruta rápida | `music.Player`: `POST youtubei/v1/player`, cliente `VISIONOS`, headers 101 / 1.02 y `visitorData` cacheado 24 h |
| Formatos | primer `itag` disponible en orden 251 (Opus), 140 (AAC-LC), 139 (HE-AAC) con URL `https` de `googlevideo.com` |
| Detección | `exec.LookPath("yt-dlp")` y copia gestionada al arrancar; la versión se muestra en Ajustes |
| Resolución de respaldo | `yt-dlp -f bestaudio -g --no-playlist <music.youtube.com/watch?v=ID>`, timeout 25 s |
| Sesión en el respaldo | `SetCookieSource` entrega `NetscapeCookies()`; archivo temporal `0600` pasado con `--cookies` solo en la ruta `yt-dlp` y borrado garantizado al terminar |
| Validación | solo `https`, host `*.googlevideo.com`, `videoID` con forma de 11 caracteres |
| Cache | por `videoID` hasta `expire - 90 s` (o 4 h si la URL no lo declara) |
| Entrega | proxy en Go con `Range`/`If-Range`; el frontend solo ve `/media/<id>` |
| Caducidad | la URL caduca y está atada a la IP; ante un 403/410 del edge, el proxy resuelve de nuevo (yt-dlp primero) y reintenta el `Range` |
| Disponibilidad | `YtDlp.Playable()` es cierto si hay binario o ruta InnerTube; `OnlineDTO.Playable` alimenta la UI de Ajustes (`playable`) |
| Descargas offline | el audio resuelto se guarda como archivo local con `.part`, reanudación por rangos, reintentos y refresco de URL; la pista completada usa `tracks.audio_path` y el reproductor local existente |
| Flag | `features.youtubeMusic`, activo por defecto; `STEFANI_DISABLE_ONLINE=1` lo fuerza apagado (CI) |

Capacidades reales con esta fuente: `play`, `seek`, `rate`, `abLoop` = true,
porque el reloj es el propio `<audio>` y no un iframe.

Riesgos asumidos: va contra los terminos de YouTube, puede romperse cuando
cambie el servicio y el binario no se distribuye con la aplicacion. Si el
cliente `VISIONOS` deja de servir URLs sin cifra o sin PO token, el fallback a
`yt-dlp` es automático.

## Sesión de YouTube

La sesión de Google vive en el perfil WebView2 del **proceso ayudante de
inicio de sesión** (`webview-login/EBWebView`) y `internal/ytaccount` la lee en
copia para firmar las peticiones de cuenta y playlists. El ayudante se lanza con
`--login` y su propio perfil: al detectar `SAPISID` (por el puerto DevTools
efímero de loopback y `Network.getAllCookies`), cierra su ventana y termina, con
lo que Chromium vuelca las cookies y libera la base; el proceso principal espera
la liberación y emite `account:closed`. Un perfil `webview-login` antiguo o sin
sesión se migra al arrancar desde `webview/EBWebView` si este tiene una sesión
más reciente. Para que la sesión sobreviva, `main.go` desactiva
`DeviceBoundSessions` y `EnableBoundSessionCredentials` en
`application.Options.WindowsOptions.DisabledFeatures` (Wails 3.1 comparte un solo
entorno WebView2 y no tiene argumentos por ventana, así que los flags son
globales al entorno).

`PlayShelfItem` y las filas de Inicio ya no usan el primer segmento del subtítulo
como artista: YouTube prefija las tarjetas con el tipo (`Canción • Kevin Kaarl`,
`Álbum • twenty one pilots`). `ShelfItem.Artist` lleva el artista limpio (se
descarta el tipo y la cola de reproducciones), y el backend nunca guarda
`Canción` como artista ni pisa metadatos buenos con un valor vacío.

`authHeader()` envía `SAPISIDHASH` con `SAPISID`, `SAPISID1PHASH` con
`__Secure-1PAPISID` y `SAPISID3PHASH` con `__Secure-3PAPISID`, según las cookies
presentes; funciona también si solo está la variante de primera parte. Un HTTP 401
de InnerTube se reporta como `ErrRevoked`, que se convierte en `AccountDTO.Expired`
y en el aviso «La sesión caducó» de Ajustes.

La importación de una lista de la cuenta usa `ytaccount.Client.PlaylistTracks`:
hace `browse` con `VL<id>` y sigue cada `continuationCommand.token` (o
`nextContinuationData.continuation`) con `{"continuation": token}` hasta agotar la
lista (tope de seguridad 1000). El primer `browse` solo devuelve ~100 filas; si
no se sigue la continuación, la lista importada se queda en 100 aunque la cuenta
muestre 373. Se conservan las posiciones duplicadas: una lista es una secuencia,
`SaveTrack` reutiliza la fila de la canción y `AddToPlaylist` guarda cada
posición. El camino anónimo (`internal/music/playlist_pages.go`) mantiene su
propia paginación para enlaces públicos.

## Traducción automática de letras (sin IA)

`internal/translator.Client` traduce las líneas de una letra sin clave ni
proveedor de IA, en cascada:

1. Unison (`POST https://unison.betterlyrics.org/translate`) traduce el lote
   completo en una petición.
2. Google `translate_a/single` sin clave con `client=gtx` cubre lo que Unison no
   resolvió o dejó vacío.
3. `dict-chrome-ex` sobre `translate_a/single` de `clients5.google.com` actúa
   como respaldo si `gtx` responde con error o límite.

Antes de enviar se deduplican líneas vacías y repetidas. La respuesta de Google
llega en un lote que el cliente trocea por el separador original, por `;` o por
saltos de línea; si no puede dividirlo en el número exacto de líneas pedido, es
un error y no se inventa el emparejamiento.

| Aspecto | Comportamiento |
|---|---|
| Clave | no requiere clave de API ni proveedor de IA configurado |
| Caché | tabla `line_translations` con PK `(line_id, target)` y FK en cascada a `tracks` |
| Escritura | `App.TranslateLyrics(trackID)` guarda solo respuestas completas; una parcial se pinta pero se reintenta en la próxima apertura |
| Prioridad | nunca pisa la traducción generada por IA; se usa como fallback cuando falta `annotation.translation` |
| UI | `StudyPanel` consulta solo con la traducción visible y sin anotaciones de IA; muestra «Traducción automática» o el aviso del DTO |
| Privacidad | cuando esa traducción se muestra, las líneas de la letra viajan a Unison y a Google; si está oculta o hay anotación de IA, no se envía nada |

Los endpoints de Google sin clave no son una API oficial: pueden limitar o cambiar
y la traducción automática es más plana que la de un modelo. Por eso hay dos
clientes de respaldo y la caché local.

## Temas y ajustes

- **Temas por tokens**: `frontend/src/lib/theme.ts` define los presets `stefani`
  y `papel` como conjuntos completos de propiedades CSS; `applyTheme` las escribe
  en la raíz del documento y `themeStore` conserva la selección (`stefani.theme`).
- **Acento de portada**: `dominantAccent` dibuja la carátula en un canvas de
  16 x 16, promedia los píxeles utilizables y deriva un color legible; el acento
  puede ser el del tema o el de la portada (`stefani.accent`).
- **Preferencias de letra**: `frontend/src/lib/lyricPrefs.ts` guarda en
  `stefani.lyrics` tamaño (90 % a 130 %, pasos de 5), brillo y animación; los
  valores por defecto de brillo y animación respetan `prefers-reduced-motion`.
- **Ajustes con búsqueda**: `SETTINGS_SECTIONS` y `filterSections` en
  `frontend/src/features/settings/catalog.ts` filtran Cuenta, Proveedor de IA,
  Música en línea, Letras, Apariencia y Acerca de; la sección activa usa
  `aria-current`.
- **Exportar e importar**: `ExportSettings`/`ImportSettings` mueven
  `{app:"stefani-settings", version:1, llm, features, accent}` en
  `stefani-ajustes.json`. El documento no contiene la clave de API, el ClientID ni
  la ventana; al importar se ignoran campos desconocidos y la clave guardada en el
  almacén del sistema no se toca.

## Pronunciacion local (CMUdict)

`phonetics.LocalEngine` transcribe ingles a IPA y a una lectura en espanol sin
red y sin IA. Es la fuente por defecto de la columna de pronunciacion.

| Aspecto | Comportamiento |
|---|---|
| Diccionario | `cmudict.dict` embebido (135k entradas, ARPAbet con acento) |
| Conversion | ARPAbet -> IPA americano; marca de acento con heuristica de onset (hasta 3 consonantes) |
| Lectura ES | tabla IPA -> grafia espanola, tilde en la vocal tonica, palabras funcionales sin tilde |
| Cobertura | si menos del 55 % de las palabras de un verso estan en el diccionario, no se inventa nada |
| Prioridad | una anotacion generada por IA siempre gana; la local solo rellena huecos |
| Traduccion | **no** la genera: eso sigue siendo trabajo del proveedor de IA |

Limitaciones honestas: el diccionario da la pronunciacion de cada palabra, no la
prosodia de la frase ni las reducciones del canto; y el acento britanico no esta
cubierto (el diccionario es americano).

## LRCLIB (letras)

Cliente: `internal/lyrics/lrclib.go`. Sin clave, con `User-Agent` que identifica
la app (`STEFANI/0.1`), y una consulta por pista con caché en SQLite.

Contrato que respeta el cliente, segun `https://lrclib.net/docs`:

| Regla | Por que |
|---|---|
| `/api/get` exige `track_name` **y** `artist_name` | sin artista el framework responde `400` en texto plano, no JSON |
| `duration` es la senal fuerte del match (±2 s) | con duracion 0 se omite; el ranking usa titulo y artista |
| Busqueda con `/api/v2/search` y luego `/api/get/{id}` | v2 devuelve 20 resumenes sin letra; descargar solo el elegido ahorra ancho de banda |
| `400` = "sin letra", no caida | una query invalida no debe romper el panel ni impedir el fallback |
| `429`/`503` con `Retry-After` | se reintenta hasta 3 veces con jitter; si la espera supera 5 s se informa al usuario |
| Titulos y artistas limpios antes de consultar | YouTube añade "(Official Video)" y " - Topic", que rompen el match |

Si v2 falla, el cliente cae a `/api/search` (v1), que trae la letra en la misma
respuesta.

## IA (presets, descubrimiento y OpenCode Go)

La app habla **OpenAI Chat Completions** contra cualquier endpoint compatible.
Los presets viven en `frontend/src/lib/llmPresets.ts` y solo rellenan URL y
modelo: la lista de modelos que se muestra sale de `GET {baseURL}/models` al
pulsar **Probar y buscar modelos**, nunca de una tabla fija.

| Preset | Base URL | Modelo inicial |
|---|---|---|
| OpenCode Go | `https://opencode.ai/inference/go/openai/v1` | `deepseek-v4.1-flash` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-6-luna` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-3.8-flash` |
| xAI | `https://api.x.ai/v1` | `grok-4.7` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| Mistral | `https://api.mistral.ai/v1` | `mistral-large-latest` |
| OpenRouter | `https://openrouter.ai/api/v1` | `deepseek/deepseek-chat` |
| Ollama / LM Studio | `http://127.0.0.1:11434/v1` · `:1234/v1` | local |

### OpenCode Go

- Plan de suscripcion (Go $10/mes). Se usa con una API key del console.
- El endpoint compatible es `https://opencode.ai/inference/go/openai/v1`; el
  catalogo incluye GLM, Kimi, Qwen, MiMo, MiniMax, DeepSeek, Grok, GPT, Gemini y
  Claude traducidos al formato OpenAI.
- **Requiere `x-opencode-session`**: un id estable por conversacion para enrutado
  y cache de prompt. La app lo compone como `<client-id>-<scope>` (`ping`,
  `annotate`), donde `client-id` es un valor aleatorio persistido en
  `client-id` junto a la configuracion (no viaja en config.json).
- Tambien exige un **User-Agent propio**; el cliente envia
  `STEFANI/0.1 (desktop study app; +https://github.com/LuiisDev21/stefani)` en
  todas las peticiones, incluidas `/models`.
- Los modelos DeepSeek de Go necesitan region **Global** activada en
  Settings › Privacy del workspace.

### Descubrimiento de modelos

`ai.Client.Models` hace `GET /models`, valida el sobre `{data:[{id}]}` y
devuelve los ids ordenados y sin duplicados. Si el proveedor responde 404/405
no se considera un fallo: `TestLLM` devuelve `modelsNotice` y la UI mantiene el
campo editable. Un 401 si es un error de credenciales.

## Wikipedia y Wikidata (Acerca de esta cancion)

- **Wikipedia** (`internal/about/wiki.go`): busqueda con `action=query&list=search`,
  entradilla con `/api/rest_v1/page/summary/{titulo}` y apartados con
  `prop=extracts&explaintext`. Espanol primero, ingles de respaldo. El texto es
  CC BY-SA 4.0: el panel enlaza cada articulo citado junto a su licencia.
- **Wikidata** (`wikidata.go`): `wbgetentities` sobre el `wikibase_item` del
  articulo; se leen P577, P136, P264, P86, P676, P162 y P361, con etiquetas en
  espanol (ingles de respaldo). CC0.
- **Songfacts** (`internal/about/songfacts.go`): intenta la URL directa
  `/facts/<artista>/<canción>` y, si falla, busca en `/search/songs/<canción>`
  quedándose con el resultado del mismo artista. Extrae los elementos de
  `ul.songfacts-results > li .inner`, limpia HTML y entidades, y los une como
  una fuente `songfacts` con su enlace. Se usa para el significado y los datos
  curiosos que Wikipedia no trae; su texto se cita como © Songfacts y nunca se
  guarda como fuente primaria si ya hay artículo de Wikipedia (queda como
  `Extra` para el prompt). Si no hay artículo de Wikipedia, Songfacts puede ser
  la fuente primaria de la canción.
- **Wikimedia Commons** (`photos.go`): `generator=search&gsrnamespace=6` sobre
  el nombre del artista con `prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800`;
  filtra logos, iconos, SVG, portadas y audio, toma hasta 4 fotos y guarda URL
  de miniatura, página de descripción, licencia y autor. Si no devuelve nada se
  usa la miniatura de la ficha del artista en Wikipedia. Las fotos se muestran
  en la galería del panel con enlace a su página y crédito de licencia.
- **Caché**: `Material` lleva `version = 2`; un material anterior se vuelve a
  resolver en la siguiente apertura para añadir fotos y Songfacts, y el resumen
  viejo se regenera una vez porque `cachedGeneration` exige que su fecha sea
  posterior a la del material.
- Todas las peticiones llevan un `User-Agent` que identifica a STEFANI con su
  repo y pasan por un gate con medio segundo entre peticiones, en serie. Si una
  fuente no responde, el panel muestra la caché o un aviso; nunca un error de la
  UI. Songfacts y Commons son opcionales: un fallo suyo no tumba la resolución
  de Wikipedia.
- **MusicBrainz** estaba en el plan como fuente opcional de creditos, pero el
  servicio respondio "web server is currently busy" durante la implementacion,
  asi que no se integro codigo sin poder probarlo contra la API real. El lugar
  para volver a intentarlo es `internal/about/resolve.go`.
