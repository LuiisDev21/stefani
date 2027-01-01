# Contrato: catálogo público, historial y cuenta

**Feature**: `005-android-audio-account` | **Alcance**: métodos Go, DTOs, sesión Android y eventos del puente.

## 1. Catálogo público

### `OpenArtist(name string) (CollectionDTO, error)`

- Limpia el nombre con `cleanShelfArtist`; rechaza vacío con `"no hay artista que abrir"`.
- Resuelve el nombre con el catálogo público anónimo (búsqueda general, `browseEndpoint` con `pageType` de artista; coincidencia exacta primero).
- Abre la colección del artista y devuelve `CollectionDTO` con `kind: "artist"`, pistas populares y `shelves` (incluida la discografía `MPAD` cuando esté disponible).
- **No** consulta `ytaccount`, no exige cuenta y no devuelve errores de cuenta. Si no encuentra o no hay contenido: error/estado comprensible (`"no encontramos ese artista"` o colección vacía), nunca `"solo disponible en Windows"`.
- Si el nombre es ambiguo, elige la mejor coincidencia; si no hay coincidencia, falla de forma limpia.

### `OpenCollection(id string) (CollectionDTO, error)`

- Acepta `UC...` (artista), `MPRE...` (álbum), playlist pública (`VL...` o ID de playlist) y mix (`RDAMVM<videoID>` o `RD...` con semilla).
- Lee primero el catálogo público anónimo (`internal/catalog`). Solo si la lectura pública no devuelve pistas y hay una cuenta conectada, intenta el cliente autenticado para playlists privadas de la cuenta.
- `kind` ∈ `artist`, `album`, `playlist`, `mix`; `tracks` se guardan con `SaveTrack` antes de devolver DTOs reproducibles; `shelves` nunca es `nil` en el JSON.
- Mix/radio: usa `music.Service.Radio`/`YTMusic.Radio` (anónimo) para llenar pistas relacionadas; un mix sin semilla o sin radio devuelve estado vacío comprensible, no error de cuenta.
- Errores públicos: `"no encontramos ese artista"`, `"no se pudo abrir esta colección"`, `"esta colección no está disponible"`; sin mencionar cuenta/Windows en rutas públicas.

### `HomeFeed() ([]ShelfDTO, error)`

- Sin cuenta o sin sesión válida: devuelve `nil`/lista vacía, nunca error. El home Android muestra el historial local y las funciones públicas.
- Con cuenta: devuelve las filas personalizadas existentes (incluida «Escuchar de nuevo» y mixes de la cuenta).
- No se cambia el contrato de escritorio; la fusión con historial local se hace en la UI móvil.

### `AutoplayTracks(trackID string, limit int) ([]TrackDTO, error)`

- Ya existe; usa la radio anónima de `music.Service.Radio` a partir de la pista o del historial local.
- Límite 1–30 (por defecto 20), excluye la semilla, deduplica y guarda las pistas antes de devolver DTOs.
- Sin cuenta y sin conexión devuelve lista vacía/error manejable; la UI muestra un estado comprensible y conserva la cola local.

## 2. Historial local y «Escuchar de nuevo»

- Fuente: `playback_history` (`DB.RecordPlayback`, `DB.RecentlyPlayed`, `DB.History`), ya existente; no hay tabla nueva.
- `InitialData.recentlyPlayed` sigue entregando las pistas recientes al bootstrap.
- En Android, `MobileHome` muestra «Escuchado hace poco» con `recently` aunque no haya cuenta.
- Con cuenta, la fila de cuenta «Escuchar de nuevo» se fusiona con `recently` por `provider:providerId`: primero las de la cuenta, luego las locales que falten; sin duplicados.
- Sin conexión, las pistas locales/descargadas del historial siguen reproduciéndose; las online muestran su error normal.

## 3. Cuenta de Google en Android

### DTO `AccountDTO`

```json
{
  "connected": true,
  "name": "Nombre",
  "email": "cuenta@ejemplo.com",
  "avatar": "https://...",
  "playlists": 3,
  "locked": false,
  "connecting": false,
  "expired": false,
  "loginIssue": ""
}
```

- `loginIssue` nuevos valores: `blocked` (Google rechaza el flujo embebido), `cancelled`, `closed`, `network`, `not_confirmed`, `not_opened`.
- `expired: true` cuando InnerTube responde 401/revocada; no se confunde con "sin conectar".
- El DTO nunca contiene cookies, tokens, contraseñas ni identificadores de sesión.

### Métodos

| Método | Escritorio | Android |
|---|---|---|
| `AccountStatus()` | Sin cambios (WebView2/DPAPI) | Lee la sesión del almacén seguro; `SignedIn` verifica con InnerTube; `ErrRevoked` → `expired`. |
| `ConnectAccount()` | Helper WebView2 existente | No-op: devuelve `nil` sin abrir proceso hijo ni tocar la sesión. El frontend Android invoca `window.wails.stefaniStartGoogleLogin()` y mantiene `connecting` local hasta `account:closed`. |
| `SignOutAccount()` | Helper de logout existente | Borra la sesión segura de `AccountSession`; el frontend Android invoca además `window.wails.stefaniClearGoogleSession()` para limpiar cookies del WebView de login, limpia `accountPlaylists`/`homeFeed` y refresca la cuenta. |
| `RefreshAccount()` | Sin cambios | Relee la sesión y verifica; espera breve si el login acaba de cerrar. |
| `AccountPlaylists()` | Sin cambios | Lista playlists de la cuenta si hay sesión; sin sesión devuelve vacío. |
| `ImportAccountPlaylist(id, name)` | Sin cambios | Importa con el cliente autenticado; sin sesión devuelve aviso comprensible. |

### Flujo de connect/signout en Android

- `appStore.connectAccount` en Android MUST NOT llamar a `api.connectAccount()`; MUST marcar `connecting: true` localmente, invocar `window.wails.stefaniStartGoogleLogin()` y esperar `account:closed`.
- Si el puente `stefaniStartGoogleLogin` no existe o falla al abrir, `appStore` MUST restaurar el estado anterior y notificar un error comprensible.
- `appStore.signOutAccount` en Android MUST llamar a `api.signOutAccount()` (borra la sesión segura), luego a `window.wails.stefaniClearGoogleSession()` (limpia cookies del WebView de login), limpiar `accountPlaylists`/`homeFeed` y llamar a `loadAccount()`.
- `account:closed` con payload `{issue}`: si `issue == ""`, llamar a `refreshAccount()`; si `issue` no está vacío, fijar `AccountDTO.loginIssue = issue`, `connecting = false` y conservar todas las funciones públicas/locales.
- `LoginAttempt` no es un DTO: el estado local del intento se deriva de `AccountDTO.connecting`, `AccountDTO.loginIssue` y del payload `{issue}` de `account:closed`.

### Sesión segura

- Clave: `stefani:ytaccount.session` en `EncryptedSharedPreferences` (`wails_secure`) del almacén seguro de Android. Esta clave es fija para la sesión de cuenta: el store dedicado de Android la usa sin volver a aplicar el prefijo de `androidSecretStore`, y `STEFANI_KEYRING_SERVICE` sigue aplicando solo a las claves de IA.
- Valor: JSON con `cookies[]` (`name`, `value`, `domain`, `path`, `secure`); solo cookies `.youtube.com` relevantes (incluidas `SAPISID`, `__Secure-1PAPISID`, `__Secure-3PAPISID`, `PSID`, `HSID`, `SSID`), deduplicadas por nombre.
- Se escribe desde `GoogleLoginActivity` a través del puente nativo; nunca cruza JavaScript, SQLite, `config.json`, logs ni respuestas de error.
- Al cerrar sesión se borra la clave y las cookies del WebView de login; el WebView principal (`https://wails.localhost`) no recibe cookies de Google.
- Tras importar una playlist de la cuenta, sus pistas quedan en las listas locales y son reproducibles y descargables con el gestor de descargas existente (FR-019).

### Puente nativo Android

- `@JavascriptInterface public void stefaniStartGoogleLogin()` en `WailsJSBridge`: abre `GoogleLoginActivity` (WebView dedicado) con la URL de `ServiceLogin` que aterriza en `music.youtube.com`.
- `@JavascriptInterface public void stefaniClearGoogleSession()`: borra la sesión segura y las cookies del login.
- Evento al finalizar: `account:closed` con payload JSON `{"issue":""}` o `{"issue":"blocked|cancelled|closed|network|not_confirmed"}`; la UI llama a `refreshAccount()`/`loadAccount()`.
- Si Google bloquea el flujo embebido, `issue="blocked"`; no se guarda sesión y la UI muestra: «Google no permite iniciar sesión dentro de la app en este dispositivo. Puedes seguir usando la búsqueda, tus listas y el audio local sin cuenta.»
- Si el usuario cancela o cierra: `cancelled`/`closed`; mensaje breve y botón Conectar disponible de nuevo.

## 4. Reglas de compatibilidad

- Escritorio conserva sus métodos, DTOs y comportamiento; los cambios de `OpenArtist`/`OpenCollection` hacia catálogo público son una mejora que no exige sesión y no elimina el fallback autenticado para playlists privadas.
- `ytaccount` mantiene los alias de `Collection`/`Shelf`/`ShelfItem` para no romper `internal/app` ni sus tests; los parsers compartidos viven en `internal/catalog`.
- No se añaden permisos, telemetría ni cuentas propias de STEFANI.
