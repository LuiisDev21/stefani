# Data Model: Audio Android, catálogo público y cuenta de Google opcional

**Feature**: `005-android-audio-account` | **Date**: 2026-12-31

No se añaden migraciones de SQLite. Se reutilizan `settings` (`audio.settings`), `playback_history`, `tracks`, `library_tracks`, `playlists` y `playlist_items`. La única persistencia nueva es la sesión de cuenta en el almacén seguro de Android, fuera de SQLite.

## 1. Ajustes de audio (`AudioSettings`)

Documento JSON versionado que ya comparten escritorio y Android en `settings` bajo `audio.settings`; el backend lo valida como JSON y el frontend lo normaliza con `clampAudioSettings`.

| Campo | Tipo | Reglas |
|---|---|---|
| `version` | entero | `1` (constante actual). |
| `eq.enabled` | booleano | Activa/desactiva ecualizador. |
| `eq.preset` | string | Uno de los 12 presets existentes o `custom`; un valor desconocido cae a `flat`. |
| `eq.bands` | número[10] | 31, 62, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz; cada uno entre -12 y +12 dB. |
| `eq.preamp` | número | -12 a +12 dB; el preset trae su compensación. |
| `output.normalize` | booleano | Normalización por RMS solo atenuando (ganancia 0.355–1). |
| `output.mono` | booleano | Mezcla mono explícita a dos canales. |
| `output.balance` | número | -100 a +100; 0 centrado. |
| `output.crossfade` | booleano | Fundido solo entre pistas locales/descargadas consecutivas; no en salto manual. |
| `spatial.enabled` | booleano | Activa el audio espacial. |
| `spatial.mode` | string | `off`, `subtle`, `orbit`, `wide`, `immersive`, `custom`. |
| `spatial.intensity` | número | 0–100. |
| `spatial.mix` | número | 0–100 (dry/wet). |
| `spatial.speed` | número | 0.01–0.6 revoluciones/s (UI muestra 1–60). |
| `spatial.direction` | número | `1` o `-1`. |
| `spatial.distance` | número | 1–10 m (UI muestra 10–100). |
| `spatial.reverb` | número | 0–100. |
| `spatial.width` | número | 0–200; 100 deja la imagen intacta. |

**Estado de aplicación**: `AudioCapabilities` es efímero, no se persiste:

- `processed: true` — el loopback responde al sondeo; el `<audio>` usa URL loopback con CORS y el grafo Web Audio se adjunta.
- `processed: false` — sin loopback alcanzable (TinyDroid o entorno sin loopback); reproducción con la ruta nativa sin efectos y aviso en Ajustes > Audio.

**Transiciones**: cargar ajustes de SQLite → normalizar → aplicar al grafo si `processed`; cambiar un control → aplicar en <1 s y persistir con debounce de 400 ms; cerrar/ocultar → flush; reiniciar → recargar mismos valores. Si `processed` es falso, los controles se muestran deshabilitados con el motivo; los valores guardados no se borran.

## 2. Capacidad y ruta de reproducción (`AudioCapabilitiesDTO` / `MediaSource`)

| Entidad | Campos | Reglas |
|---|---|---|
| `AudioCapabilitiesDTO` | `processed: bool`, `probeUrl?: string`, `reason?: string` | Devuelto por el backend; `probeUrl` apunta al health del loopback con token de sesión. No incluye rutas de archivos ni secretos. |
| `MediaSource` | `path?`, `url?`, `refresh?` | Ya existe en `internal/media`; `path` para local, `url` solo hosts `googlevideo.com`; `Refresh` se usa en 403/410. |

`ResolvePlaybackURL` decide internamente la URL; no se expone un DTO `PlaybackRoute`. El valor `processed` viaja en `AudioCapabilitiesDTO.processed` y el tipo local/online se deriva de la pista (`Track.audioPath`/`provider`).

**Reglas de seguridad**: el servidor loopback escucha solo en `127.0.0.1`, exige token por sesión y sirve únicamente IDs de pista resueltos por la base; el `probeUrl` no revela cookies ni rutas; las URLs firmadas de `googlevideo` no se registran en logs.

## 3. Catálogo público (`CatalogCollection`, `CatalogArtist`, `CatalogShelf`)

Tipos compartidos entre `internal/catalog` y `internal/ytaccount` (este último los reexporta como alias para no romper el contrato actual de `app`).

| Entidad | Campos | Reglas |
|---|---|---|
| `Collection` | `id`, `title`, `subtitle`, `artist`, `artistId`, `cover`, `kind`, `meta`, `tracks[]`, `shelves[]` | `kind` ∈ `artist`, `album`, `playlist`, `mix`. `id` normalizado (`UC...`, `MPRE...`, `VL...`/playlist, `RD...`/mix). Listas nunca `nil` en DTO. |
| `Shelf` | `title`, `items[]` | Fila de colección/artista; `title` vacío se descarta. |
| `ShelfItem` | `title`, `subtitle`, `artist`, `cover`, `videoId`, `listId`, `artistId`, `artworkCard` | `artist` limpio, nunca `Canción`/`Álbum`/`Single`/`Mix`; se descartan cartas sin título, sin portada, live o sin destino reproducible. `RD*` no se expone como `listId` de colección; el mix se resuelve por radio. |
| `ArtistSearch` | `name`, `artistId` | Resultado de búsqueda general; se prefiere coincidencia exacta de nombre y `pageType` de artista. |

**Origen**: lectura anónima de InnerTube (`WEB_REMIX`, sin cookies) para artistas, álbumes, playlists públicas y discografía `MPAD`; `music.YTMusic.Radio` para mixes/radio. Si la lectura pública no trae pistas y hay cuenta conectada, `OpenCollection` puede intentar el cliente autenticado solo para playlists privadas de la cuenta.

**Errores**: `ErrNotFound` (artista/colección inexistente o sin contenido), `ErrUnavailable` (proveedor no responde), `ErrNotPublic` (requiere cuenta/región); la UI los traduce a estados vacíos/error sin mencionar cuentas en rutas públicas.

## 4. Historial local y «Escuchar de nuevo»

| Entidad | Campos | Reglas |
|---|---|---|
| `PlaybackHistoryEntry` | `trackId`, `playedAt`, `durationListenedMs` | Ya existe en `playback_history`; se escribe al reproducir. |
| `ReplayShelf` (derivado) | `tracks[]` | Construido desde `RecentlyPlayed(limit)`/`History`; orden reciente, sin duplicados por `provider:providerId`; disponible sin cuenta y sin red para pistas locales/descargadas. |
| `HomeFeed` (cuenta) | `shelves[]` | Solo con cuenta; puede contener una fila «Escuchar de nuevo» y mixes personales. |

**Fusión**: en Android, `MobileHome` combina `recentlyPlayed` local con la fila de cuenta «Escuchar de nuevo»; se conserva el orden de la cuenta y se añaden las pistas locales que falten, deduplicando por `provider:providerId`. Sin cuenta, `recentlyPlayed` es la única fuente de «Escuchar de nuevo». No se modifica el orden ni el contrato de escritorio.

## 5. Cuenta y sesión de Google

| Entidad | Campos | Reglas |
|---|---|---|
| `AccountDTO` | `connected`, `name`, `email`, `avatar`, `playlists`, `locked`, `connecting`, `expired`, `loginIssue` | Ya existe. Nuevos valores de `loginIssue`: `blocked` (Google rechaza el flujo embebido), `cancelled`, `closed`, `network`, `not_confirmed`, `not_opened`; `expired` para 401/revocada. Sin cookies ni tokens. |
| `AccountPlaylistDTO` | `id`, `title`, `subtitle`, `cover` | Lista de la cuenta para importar; no se persiste como credencial. |
| `AccountSession` | `cookies[]` con `name`, `value`, `domain`, `path`, `secure` | Solo en almacén seguro Android bajo `stefani:ytaccount.session`; nunca en SQLite, `config.json`, logs ni UI. En escritorio sigue en el perfil WebView2. |

El intento de inicio de sesión no tiene DTO propio: se representa con `AccountDTO.connecting`, `AccountDTO.loginIssue` y el payload `{issue}` del evento `account:closed`; `connecting` se limpia al recibir el evento o un error.

**Transiciones de sesión Android**:

1. `idle` → usuario pulsa Conectar → `connecting` (UI local; se abre `GoogleLoginActivity`).
2. Login completo con cookies `.youtube.com` (`SAPISID`) → se guarda `AccountSession` en almacén seguro → `account:closed` → `refreshAccount` → `AccountStatus` verifica con InnerTube → `connected` (nombre, correo, avatar, playlists).
3. Google bloquea el flujo → no se guarda sesión → `blocked` → UI explica y mantiene funciones públicas/locales.
4. Cancelación/cierre/red → no se guarda sesión → `cancelled`/`closed`/`network` → se puede reintentar.
5. Sesión caducada/revocada (401) → `expired` → se conserva la sesión marcada como caducada hasta reconectar o cerrar sesión; no se usa para catálogo público.
6. Cerrar sesión → se borra `AccountSession` y las cookies del WebView de login → `idle`; se limpian playlists/feed de cuenta en la UI; los datos locales e historial permanecen.

## 6. Relaciones

- `Track` es la unidad que comparten catálogo, historial, descargas y reproducción; las filas remotas se guardan con `SaveTrack` antes de reproducir (regla existente).
- `Collection.tracks` referencia pistas guardadas; `ShelfItem.listId`/`videoId`/`artistId` enlazan con `OpenCollection`, `PlayShelfItem` y `OpenArtist`.
- `AudioSettings` es independiente por dispositivo y no se sincroniza con la cuenta ni con escritorio.
- `AccountSession` solo habilita `HomeFeed` personalizado, `AccountPlaylists`/importación y funciones de cuenta; ninguna ruta pública depende de ella.
