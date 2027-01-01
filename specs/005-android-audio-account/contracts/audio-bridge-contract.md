# Contrato: audio Android y puente de reproducción

**Feature**: `005-android-audio-account` | **Alcance**: backend Go, servidor loopback `internal/media`, frontend de audio y UI móvil.

## 1. Métodos Go expuestos al frontend

### `AudioCapabilities() AudioCapabilitiesDTO`

```json
{
  "processed": true,
  "probeUrl": "http://127.0.0.1:41234/health?token=<session-token>",
  "reason": ""
}
```

- `processed` es `true` solo si existe el servidor de medios loopback y el sondeo es posible; no implica que el sondeo haya tenido éxito todavía.
- `probeUrl` solo está presente cuando `processed` es `true`; incluye el token de sesión y nunca se registra en logs.
- `reason` es un texto en español para la UI cuando `processed` es `false` (por ejemplo, un entorno sin loopback).
- En escritorio no se usa para decidir el motor; el comportamiento existente se mantiene.

### `ResolvePlaybackURL(trackID string, refresh bool, processed bool) (string, error)`

- **Local o descargado** (`track.AudioPath != ""`):
  - `processed=true` y servidor loopback disponible → URL `http://127.0.0.1:<port>/media/<id>?token=<token>` (con `retry` añadido si `refresh=true`).
  - En cualquier otro caso → `/media/<id>` (puente de assets actual).
- **Online** (`provider=ytmusic`):
  - `processed=true` y servidor loopback disponible → URL loopback de `/media/<id>`; el servidor resuelve y proxya `googlevideo` con Range y `Source.Refresh`.
  - En cualquier otro caso → URL directa `googlevideo` fresca (comportamiento actual de Android/TinyDroid).
- `refresh=true` debe forzar una resolución nueva o añadir un `retry` que haga que el servidor vuelva a resolver; nunca devuelve una URL caducada si la recuperación falla.
- Errores: `"no encontré esa canción"`, `"esta canción no se puede reproducir"`, `"No se pudo recuperar el audio de esta canción."`; la UI los muestra en español y no como error crudo.
- **Compatibilidad**: se actualizan los tests Go y `frontend/src/lib/api.ts`; escritorio sigue usando `track.audioUrl` para local y no llama a este método en el flujo normal.
- **Sin DTO `PlaybackRoute`**: la ruta se decide internamente y `processed` se consulta en `AudioCapabilitiesDTO.processed`; `kind` se deriva de la pista (`Track.audioPath`/`provider`). No se expone un objeto `PlaybackRoute`.

### `AudioSettings() AudioSettingsDTO` / `SaveAudioSettings(in AudioSettingsDTO)`

Sin cambios de forma: `{ "json": "<AudioSettings JSON>" }`. El backend sigue validando JSON y límite de 16 KiB. El esquema de `AudioSettings` es el de `data-model.md`.

## 2. Servidor loopback `internal/media`

- Escucha únicamente en `127.0.0.1` con puerto efímero y token aleatorio por sesión.
- `GET /health?token=<token>` → `204 No Content`, `Access-Control-Allow-Origin: *`, `Cache-Control: no-store`. Se usa para el sondeo; no resuelve pistas ni revela datos.
- `GET`/`HEAD /media/<id>?token=<token>`:
  - Local: `http.ServeContent`, `Accept-Ranges: bytes`, `206` + `Content-Range` para rangos válidos, `416` para rango inválido, MIME por extensión/bytes.
  - Online: `proxyRemote` con `Range`, reenvía `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `Last-Modified`, `ETag`; `Cache-Control: private, no-store`.
  - `403`/`410` del upstream: si `Source.Refresh` existe, reintenta una vez; si falla, `502`.
- CORS: `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: Range`, `Access-Control-Expose-Headers: Content-Range, Accept-Ranges, Content-Length`; `OPTIONS` → `204`.
- Seguridad: solo IDs de pista resueltos por la base; nunca rutas arbitrarias; hosts remotos limitados a `googlevideo.com`/subdominios; la URL firmada no se registra.

## 3. Comportamiento del frontend

### Inicialización

1. `appStore.init()` fija `setAndroidPlatform(...)` y obtiene el bootstrap.
2. En Android, `audioStore.load()` llama a `api.audioCapabilities()`. Si `processed` es `true`, hace `fetch(probeUrl, { mode: "cors", cache: "no-store" })`; una respuesta HTTP (incluido 204) confirma el loopback.
3. Solo con sondeo correcto se marca `processingEnabled = true` y se adjunta `audioEngine.attach(ensureAudioElement())`; en caso contrario `unsupported` explica el motivo y no se adjunta el grafo.
4. `useAudio.load()` se completa antes de `restoreSession()` para que una pista restaurada no cree un `<audio>` sin el grafo cuando el procesamiento está disponible.

### Reproducción

- Con `processingEnabled`:
  - antes de asignar `src`, `el.crossOrigin = "anonymous"`;
  - para cualquier pista Android se llama a `api.playbackUrl(track.id, refresh, true)` y se asigna la URL loopback;
  - el grafo Web Audio existente procesa EQ, salida y espacial; el `<audio>` sigue siendo el reloj y la fuente de MediaSession/servicio de fondo.
- Sin `processingEnabled`:
  - local/descargado usa `track.audioUrl` (`/media/<id>` del puente de assets);
  - online usa `api.playbackUrl(track.id, refresh, false)` (URL directa);
  - no se adjunta Web Audio; Ajustes > Audio muestra el aviso y oculta/deshabilita los controles de efectos.
- En error de carga: se pausa y se reinicia el `<audio>` actual antes de resolver la siguiente pista; un primer fallo reintenta una vez con `refresh=true`; un segundo fallo muestra un mensaje en español.
- Cambiar un ajuste de audio se aplica al grafo en <1 s y se persiste con el debounce existente; nunca se bloquea la reproducción mientras se guarda.
- El servicio de reproducción en primer plano, el MediaSession y el comportamiento con pantalla apagada no se alteran; no se llama `webView.onPause()`/`pauseTimers()`.

### Pruebas mínimas del contrato

- `internal/media`: `/health`, CORS, `Range`/`206`/`416`, proxy y refresh.
- `internal/app`: `ResolvePlaybackURL` con `processed` true/false para local y online, `AudioCapabilities`, ruta de recuperación.
- Vitest: `audioStore` (probe ok/fallo), `playerStore` (`crossOrigin` antes de `src`, URL procesada vs fallback, retry), `AudioPanel` en Android con procesamiento y sin él.
