# Research: Audio Android, catálogo público y cuenta de Google opcional

**Feature**: `005-android-audio-account` | **Date**: 2026-12-31

Este documento resuelve las decisiones técnicas de la Fase 0. No quedan incógnitas pendientes en el plan: las dos decisiones de producto (fallback del login embebido y paridad del audio espacial) se resolvieron en la spec.

## R1. Procesamiento de audio en Android

**Decision**: Encender el servidor de medios loopback que ya existe (`internal/media`) también en Android y usarlo como origen de todo el audio que se reproduce en la app; el `<audio>` de Android carga ese origen con `crossOrigin="anonymous"` y el grafo de Web Audio existente (`frontend/src/audio/engine.ts`) se adjunta cuando el servidor responde. Si el sondeo de disponibilidad falla (TinyDroid, donde el WebView corre en Chrome del host y no alcanza el loopback del proceso Android, o un entorno sin loopback), el reproductor usa la ruta actual sin procesamiento: `/media/<id>` por el puente de assets para local/descargado y URL directa de `googlevideo` para online; Ajustes > Audio muestra un aviso claro y mantiene la reproducción.

**Rationale**:

- `createMediaElementSource` silencia el audio si el `<audio>` carga un origen cross-origin sin CORS. `googlevideo` no envía CORS y el `src` de audio actual es cross-origin; por eso el código existente desactiva Web Audio en Android.
- El servidor loopback existente ya entrega `Range`/`206`, `Content-Range`, `Accept-Ranges`, MIME y CORS `*` con token por sesión; `proxyRemote` ya valida hosts de Google, reintenta `403/410` con `Source.Refresh` y no expone la URL firmada al WebView. Reutilizarlo evita una segunda implementación de streaming y mantiene el grafo de audio de escritorio.
- El loopback es TCP dentro del proceso Android (no el puente JNI `byte[]` que bloquea en TinyDroid); el cuerpo se copia con `io.Copy` y `Range`, sin cargar la canción completa en memoria.
- El fallback explícito es obligatorio: si se adjunta Web Audio a un origen sin CORS o se usa una URL de loopback inalcanzable, la UI puede mostrar progreso y a la vez no salir sonido. El sondeo previo y la ruta sin DSP evitan ese fallo silencioso.
- Mantener `TrackDTO.AudioURL` relativo para local/descargado permite que el fallback use el puente de assets actual; `ResolvePlaybackURL` decide la URL procesada o directa.

**Alternatives considered**:

- **Desactivar Web Audio y usar solo `AudioEffect` nativo**: el `HTMLAudioElement` del WebView no expone un `audioSessionId` público al host Java; no se puede garantizar el efecto sobre el reproductor actual sin reemplazar el motor de reproducción por `MediaPlayer`/ExoPlayer, lo que rompería el servicio de fondo, la cola y el MediaSession existentes.
- **Proxy de audio por el puente de assets de Wails**: `serveAsset` devuelve un `byte[]` completo y no implementa streaming; en TinyDroid bloquea el runtime y en un dispositivo real carga la canción entera. Descartado.
- **Proxy online por loopback solo para online y mantener local por assets**: funciona, pero deja dos caminos de audio y no permite DSP en pistas locales; el servidor existente ya sirve ambos y simplifica la matriz de pruebas.
- **Adjuntar Web Audio sin sondeo y confiar en que el loopback responde**: produce silencio en TinyDroid y en cualquier entorno donde el loopback no sea alcanzable; descartado por la regla de no silenciar nunca la reproducción.

## R2. Paridad de controles de audio y UI móvil

**Decision**: Reutilizar `AudioPanel` (ecualizador, preamplificador, `OutputPanel`, audio espacial) dentro de `MobileAudioSection`, con una variante móvil de presentación y los mismos `useAudio`/`AudioSettings`. Quitar la puerta incondicional de Android en `AudioPanel` y `audioStore.load`; la disponibilidad se decide con el sondeo de R1. Los ajustes siguen siendo el mismo documento JSON versionado en SQLite; no hay migración ni esquema nuevo. El fundido entre pistas se mantiene en la lógica existente de `playerStore` (solo pistas locales/descargadas consecutivas; no en salto manual).

**Rationale**:

- `AudioPanel` ya contiene todos los controles y valores que la spec exige (12 presets, 10 bandas, preamplificador, normalización, mono, balance, fundido, 6 modos espaciales y sus parámetros). Duplicarlo en móvil haría divergir etiquetas, límites y persistencia.
- `audioStore` ya persiste con debounce y aplica al grafo; `AudioSettingsDTO` es un blob JSON validado en backend, así que no se necesita migración.
- `AudioPanel` se puede renderizar en la pantalla de detalle de Ajustes móvil; el CSS móvil ya tiene el patrón de ocultar `SectionTitle` y adaptar controles.

**Alternatives considered**:

- **Construir un panel móvil nuevo**: duplica 400+ líneas de controles y curvas; riesgo de que los presets o límites difieran. Descartado.
- **Guardar ajustes en un esquema separado de Android**: rompe la compatibilidad con escritorio y la spec pide el mismo esquema. Descartado.

## R3. Catálogo público sin cuenta

**Decision**: Crear `internal/catalog` con los tipos y parsers compartidos de colecciones/artistas/home y un cliente público que usa las credenciales anónimas de `music.YTMusic` para `browse` y `search` (`WEB_REMIX`, sin cookies). `music.YTMusic` expone dos métodos nuevos que devuelven el documento crudo (`BrowseDocument`, `SearchDocument`); `internal/catalog` normaliza el ID (`UC...` artista, `MPRE...` álbum, `VL...` playlist) y parsea:

- perfil de artista: cabecera, canciones populares, filas de la página y discografía completa con `MPAD<channel>`;
- álbum/playlist pública: cabecera y pistas;
- artista por nombre: búsqueda general y selección de `browseEndpoint` con `pageType` de artista (coincidencia exacta primero);
- mix/radio: `RDAMVM<videoID>` o la acción de mix desde una pista usan `music.Service.Radio`/`YTMusic.Radio` (ya anónimo).

`app.OpenArtist` y `app.OpenCollection` usan el catálogo público primero; solo si la lectura pública no devuelve contenido y hay una cuenta conectada se intenta el cliente autenticado para playlists privadas de la cuenta. `ytaccount` conserva `Home`, `Playlists`, `SignedIn` y `ImportAccountPlaylist` para lo personal, y delega los parsers de colección/artista a `internal/catalog` para no tener dos implementaciones.

**Rationale**:

- El fallo actual es exactamente que `OpenArtist`, `OpenCollection` y `HomeFeed` pasan por `ytaccount.Client.call`, que exige cookies y en Android devuelve `ErrUnsupported`; el catálogo público no necesita sesión.
- `music.YTMusic` ya obtiene la API key y `clientVersion` anónimas, invalida credenciales caducadas y habla `WEB_REMIX`; `BrowsePlaylist` y `Radio` ya son anónimos. Reutilizar su transporte evita otra capa HTTP.
- Mover los parsers a `internal/catalog` mantiene una sola interpretación del árbol de InnerTube y evita que el catálogo público y la cuenta diverjan en títulos, artistas o filtros de mixes.
- El `HomeFeed` personalizado (recomendaciones de la cuenta) sí depende de la cuenta; sin cuenta, la spec pide recomendaciones/mixes públicos y «Escuchar de nuevo» local, no un home personalizado falso.

**Alternatives considered**:

- **Hacer que `ytaccount.Client.call` acepte cookies vacías**: mezcla responsabilidades y deja el nombre/paquete de cuenta en el catálogo público; además `Available()` y los errores de sesión seguirían contaminando las rutas públicas.
- **Duplicar parsers en `internal/music` y `ytaccount`**: dos interpretaciones del mismo JSON, con riesgo de que una muestre artistas o mixes distintos. Descartado.
- **Usar solo `ytaccount` también para artistas públicos**: no funciona sin cookies y es la causa del bug. Descartado.

## R4. «Escuchar de nuevo» y recomendaciones sin cuenta

**Decision**: Reutilizar la tabla `playback_history` y `DB.RecentlyPlayed`/`History` ya existentes. `MobileHome` ya muestra «Escuchado hace poco» desde `recentlyPlayed`; se amplía para que:

- sin cuenta, esa sección sea la fuente de «Escuchar de nuevo» y funcione sin red para pistas locales/descargadas;
- con cuenta, las filas de `HomeFeed` tituladas «Escuchar de nuevo» se fusionen con las locales por identidad `provider:providerId`, sin duplicados y conservando primero el orden de la cuenta y luego lo local que falte;
- el botón/acción de mix desde una pista use `AutoplayTracks` (radio anónima) para llenar la cola; no requiere cuenta.

**Rationale**:

- El backend ya registra reproducciones y devuelve `recentlyPlayed` en el bootstrap; no hace falta una tabla ni un endpoint nuevo.
- La fusión en la UI móvil evita cambiar el comportamiento de `HomeView` de escritorio; el requisito es de Android y la spec prohíbe alterar escritorio.
- `AutoplayTracks` ya usa `music.Radio` sin cookies y tiene límites y deduplicación; es la fuente natural para el mix sin cuenta.

**Alternatives considered**:

- **Crear una tabla `replay_history` o un endpoint `Replay()`**: duplica `playback_history` y obliga a migración sin aportar valor.
- **Usar el home de la cuenta como única fuente**: deja sin «Escuchar de nuevo» a quien no conecta cuenta y repite el bloqueo que la spec quiere eliminar.

## R5. Inicio de sesión de Google en Android

**Decision**: Implementar un `GoogleLoginActivity` nativo en `build/android` con un WebView dedicado:

- carga `https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F` (el mismo flujo que escritorio, aterrizando en YouTube Music para que se emitan las cookies `.youtube.com`);
- usa `CookieManager` para leer las cookies de `https://music.youtube.com`/`https://www.youtube.com` cuando aparece `SAPISID`/`__Secure-1PAPISID`;
- guarda el JSON de cookies solo en el almacén seguro de Android con la clave `stefani:ytaccount.session` (misma `EncryptedSharedPreferences` `wails_secure` de Wails), nunca en SQLite, config, logs ni JS;
- emite `account:closed`/`account:login-issue` al cerrar; detecta cancelación, cierre, error de red, sesión no confirmada y bloqueo del proveedor (página de «browser not secure»/`disallowed_useragent`) y devuelve un `loginIssue` claro;
- `ytaccount` añade un constructor con `secret.Store`/`SessionStore` que lee ese JSON y se usa en Android; escritorio sigue con `ytaccount.New(perfiles WebView2)`;
- `ConnectAccount`/`SignOutAccount` en Android se coordinan desde `appStore` con el puente JS (`window.wails.stefaniStartGoogleLogin`, `stefaniClearGoogleSession`), manteniendo el estado `connecting` local hasta el evento; cerrar sesión borra la clave segura y las cookies del WebView de login;
- si Google bloquea el flujo embebido, no se simula sesión: se muestra el aviso y la cuenta queda no conectada; el catálogo público y el audio local siguen funcionando.

**Rationale**:

- La lectura de cookies WebView2/DPAPI es Windows-only; en Android no existe `EBWebView` ni DPAPI. `CookieManager` es la vía nativa para obtener la sesión del WebView de login.
- Guardar en `EncryptedSharedPreferences` cumple la constitución y permite que el backend Go use `application.Mobile.SecureGet` sin exponer cookies a JavaScript.
- Un WebView embebido puede ser rechazado por Google; la spec ya decidió que el fallback sea un aviso claro y cuenta opcional, no un requisito de funcionamiento.
- La actividad dedicada evita mezclar cookies de Google con el WebView principal de la app (`https://wails.localhost`).

**Alternatives considered**:

- **Abrir el navegador del sistema / Custom Tabs**: el navegador tiene su propio jar de cookies y la app no puede leer la sesión; no sirve para el cliente InnerTube autenticado sin un flujo OAuth con backend, que no existe y exigiría credenciales de Google propias. Descartado para esta feature.
- **Leer cookies del WebView principal**: el WebView principal carga `wails.localhost` y no debe navegar a Google; además las cookies HttpOnly no son accesibles por JS. Descartado.
- **Guardar cookies en SQLite o config**: viola la constitución y la spec. Descartado.

## R6. Contratos de UI y pruebas

**Decision**: Añadir a `appStore`/`api` la capacidad `audioCapabilities` y los métodos de cuenta Android; la UI móvil de Ajustes > Audio reutiliza `AudioPanel`; Ajustes > Cuenta implementa conectar/cerrar sesión/estado/issue; `MobileHome` fusiona historial local y cuenta; las pruebas se distribuyen así:

- Go: `internal/media` (health, CORS, Range, proxy), `internal/catalog` (parsers y browse anónimo con servidor `httptest`), `internal/ytaccount` (sesión inyectada, `ErrRevoked`, parsers delegados), `internal/app` (rutas públicas sin cuenta, fallback de cuenta, `ResolvePlaybackURL` procesado/fallback, `AudioCapabilities`, `OpenArtist` sin cuenta, home/historial, login issues).
- Frontend: Vitest de `audioStore` (capacidad procesada/fallback), `playerStore` (origen loopback + `crossOrigin`, fallback directo/asset, retry), `AudioPanel`/`MobileAudioSection`, `MobileHome` merge/dedupe, `appStore` cuenta Android y `MobileAccountSection`.
- E2E: `?mobile=1` con API interceptada para artista público, estados de error, Ajustes > Audio/ Cuenta, y un caso de cuenta bloqueada; escritorio sin cambios.
- Android: JVM tests de `GoogleLoginActivity` para parseo de cookies/issue (sin UI), build/instalación, dispositivo real para audio audible, loopback, login real y fallback; TinyDroid para verificar que el fallback sin DSP no silencia.

**Rationale**: Cada capa tiene una prueba proporcional y la verificación en dispositivo cubre lo que JVM/WebView simulado no puede probar (decodificación, salida de audio, Google bloqueando el login).

**Alternatives considered**: confiar solo en E2E con `?mobile=1` (no prueba el loopback Android ni el WebView nativo); confiar solo en tests JVM (no prueba audio real). Se combinan.
