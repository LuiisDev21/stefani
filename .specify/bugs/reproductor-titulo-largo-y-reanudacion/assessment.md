# Bug Assessment: Título largo con scrollbar y reproducción bloqueada tras reanudar

- **Slug**: reproductor-titulo-largo-y-reanudacion
- **Created**: 2026-12-31
- **Source**: pasted text (reporte en español del usuario)
- **Verdict**: valid
- **Severity**: high (bug 1: medium; bug 2: high)

## Report (verbatim or summarized)

Reporte pegado:

> "encontre dos bugs Al reproducir una canción con el título muy largo se pone un slider en la parte de la reproducción. Esto no debería pasar, debería estar alineado correctamente para que no aparezca ese deslizador porque no es necesario que deslice esa parte de la ventana. También otro error es que al apagar la pantalla y volver a prenderla, al cerrar la aplicación y volver a entrar sin eliminar el proceso. No quiere reproducir la canción. Al darle a reproducir al botón, se supone que no quiere reproducirla."

No se proporcionó URL ni slug; el usuario eligió el slug combinado `reproductor-titulo-largo-y-reanudacion` para evaluar ambos bugs en un solo assessment.

## Symptom

**Bug 1 — título largo:** al abrir el reproductor inmersivo con una canción cuyo título ocupa varias líneas, el contenido de `.m-now-body` supera la altura visible y aparece un scrollbar vertical en el borde derecho de la pantalla de reproducción. Debería caber sin necesidad de desplazar esa superficie.

**Bug 2 — reproducción tras reanudar:** después de apagar/encender la pantalla y volver a entrar a la app (sin matar el proceso, con la sesión restaurada), la canción aparece en pausa y pulsar el botón de reproducir no inicia el audio; el botón vuelve a quedar en estado de pausa. Debería reanudar la pista restaurada o, como mínimo, reintentar y mostrar un error comprensible.

## Reproduction

### Bug 1

1. Abrir el reproductor inmersivo en el Infinix X6881 (Android 14, WebView 159.0.8154.107, 1080×2436, 480 dpi) con una pista de título corto (`Freak`).
2. Medir el contenedor `.m-now-body` y sustituir el texto de `.m-now-title` por un título largo de varias líneas (o reproducir una pista real con ese título).
3. Medir de nuevo `scrollHeight`/`clientHeight` y revisar el borde derecho.

Resultado medido en dispositivo:

- Línea base: `.m-now-body` `scrollHeight=680`, `clientHeight=680`, `scrollWidth=360`, `clientWidth=360`; `.m-now-title` `clientHeight=24`; sin scrollbar.
- Con título largo: `.m-now-body` `scrollHeight=710`, `clientHeight=680` (30 px de desborde vertical), `scrollWidth=348`, `clientWidth=348`; `.m-now-title` `clientHeight=71` (3 líneas); `scrollbarVisible=true`.
- Captura: `.specify/bugs/reproductor-titulo-largo-y-reanudacion/long-title.png` (se ve la barra vertical gris en el borde derecho).

### Bug 2

1. Reproducir una pista de YouTube Music en Android (probado con `Freak` y `Cinnamon Girl` de Lana Del Rey).
2. Apagar y encender la pantalla: en el Infinix la reproducción en curso continuó; apagar/encender por sí solo **no** reprodujo el fallo.
3. Relanzar la app con la sesión restaurada (o resolver una pista nueva de YouTube Music) y pulsar reproducir.
4. La UI permanece en «Reproducir»; el `<audio>` queda `paused=true`, `readyState=0`, `error.code=4` (`MEDIA_ERR_SRC_NOT_SUPPORTED`). Reintentar con el botón genera URLs nuevas y vuelve a fallar.

Prueba directa en el WebView del dispositivo con URLs frescas de la misma pista:

- `itag=140` (`audio/mp4`, AAC): reproduce correctamente (`paused=false`, `currentTime≈2.4 s`, `readyState=4`, sin error).
- `itag=251` (`audio/webm`, Opus): falla con `NotSupportedError: Failed to load because no supported source was found` y `error.code=4`.

No se pudo aislar por completo el paso exacto de «cerrar la app sin eliminar el proceso» en el dispositivo; el fallo se reprodujo al relanzar/recrear el WebView con la sesión restaurada y también al resolver cualquier pista nueva de YouTube Music. La causa técnica (formato devuelto al WebView) está confirmada.

## Suspected Code Paths

### Bug 1

- `frontend/src/features/mobile/mobile.css:931` — `.m-now-body` tiene `overflow-y: auto`; al desbordar la altura aparece el scrollbar. Además, al ser `overflow-y` no visible, el cálculo de `overflow-x` pasa a `auto` y deja la puerta abierta a un scrollbar horizontal.
- `frontend/src/features/mobile/mobile.css:944` — `.m-now-art` usa `flex: 1 0 auto`, por lo que la portada no se encoge cuando el bloque de metadatos crece.
- `frontend/src/features/mobile/mobile.css:954` — `.m-now-cover` fija un cuadrado de `min(100%, 360px)` con `aspect-ratio: 1`; no considera la altura disponible que queda tras el título.
- `frontend/src/features/mobile/mobile.css:977` — `.m-now-title` permite 3 líneas (`-webkit-line-clamp: 3`); el título largo pasa de 1 a 3 líneas y aumenta `.m-now-meta` de 56 a 101 px.
- `frontend/src/features/mobile/MobileNowPlaying.tsx` — estructura `.m-now-body` con portada flexible, metadatos, progreso, controles y acciones; no hay un límite de altura coordinado entre portada y metadatos.

### Bug 2

- `internal/music/player.go:139` — `pickAudioURL` prueba primero `itag=251` (Opus/WebM), luego `140` (AAC/MP4) y `139` (HE-AAC). En el WebView Android el 251 falla y el 140 sí reproduce.
- `internal/music/ytdlp.go:373` — el fallback de yt-dlp usa `-f bestaudio`, que también puede devolver el formato Opus 251.
- `internal/app/app.go:937` — `ResolvePlaybackURL` y `RecoverTrackStream` devuelven la URL del streamer; `refresh=true` vuelve a resolver, pero con la misma preferencia de formato.
- `frontend/src/stores/playerStore.ts:381` — `needsDirectStream` usa la resolución directa en Android para pistas `ytmusic`; `loadAndPlay` (`:436`) asigna esa URL al `<audio>` y llama `play()`.
- `frontend/src/stores/playerStore.ts:390` — `handlePlaybackFailure` reintenta una vez con URL fresca y, si vuelve a fallar, deja el reproductor en pausa; `describePlayError` (`:366`) mapea `NotSupportedError` a un mensaje que la vista móvil no muestra.
- `frontend/src/stores/playerStore.ts:676` — `restoreSession` restaura `current` en pausa; al pulsar reproducir, `toggle` (`:566`) llama a `loadAndPlay` y fuerza una nueva resolución del stream. Por eso el fallo se hace visible tras recrear/relanzar la app.
- `build/android/app/src/main/java/com/wails/app/MainActivity.java:197` — `setMediaPlaybackRequiresUserGesture(false)` permite el autoplay, pero no hace que el WebView decodifique Opus/WebM; no es la causa.

## Root Cause Hypothesis

**Bug 1 (confianza alta):** el reproductor compacto no tiene un presupuesto de altura compartido entre portada y metadatos. La portada es un cuadrado fijo que no se encoge (`flex: 1 0 auto`) y el título puede ocupar tres líneas; con un título largo, el contenido total supera la altura del `.m-now-body` y su `overflow-y: auto` muestra el scrollbar vertical. No es un fallo del texto en sí: el título se trunca correctamente, pero su altura extra desplaza el resto del layout.

**Bug 2 (confianza alta):** el backend prefiere audio Opus en contenedor WebM (`itag=251`) tanto en InnerTube como en yt-dlp. El `<audio>` del WebView Android de este dispositivo no reproduce ese formato (`MEDIA_ERR_SRC_NOT_SUPPORTED`), mientras que el AAC/MP4 (`itag=140`) sí. Mientras el reproductor conserva un `<audio>` ya cargado con una URL reproducible, la reproducción continúa; al recrearse el WebView (relanzar la app o volver a entrar con la sesión restaurada) hay que resolver una URL nueva, que vuelve a ser 251, y pulsar reproducir falla. El reintento de `handlePlaybackFailure` no cambia el formato, por lo que vuelve a fallar; además la vista móvil no muestra el error, dando la impresión de que el botón «no hace nada».

## Proposed Remediation

**Preferred (bug 2):** seleccionar formato compatible con el cliente de reproducción. La opción más segura y sencilla es preferir AAC-LC `itag=140` (y `139` como respaldo) antes que `251` en `pickAudioURL`, y usar un selector equivalente en yt-dlp (`bestaudio[ext=m4a]/bestaudio[acodec=aac]/bestaudio`). Si se quiere conservar Opus en escritorio, pasar un hint de plataforma (`android`) desde `ResolvePlaybackURL`/`RecoverTrackStream` hasta `Player`/`YtDlp` y ordenar los formatos solo para Android. Invalidar o versionar la caché de streams (`cachedStream`) para no seguir sirviendo URLs 251 ya cacheadas tras el cambio. Añadir además un mensaje visible en el reproductor móvil cuando `usePlayer.error` exista, para que el usuario vea el fallo en vez de un botón silencioso.

**Preferred (bug 1):** hacer que la portada y el bloque inferior compartan la altura disponible en vez de competir: permitir que `.m-now-art` se encoja (`flex: 1 1 auto; min-height: 0`) y dimensionar `.m-now-cover` por la altura restante manteniendo `aspect-ratio: 1` (por ejemplo, altura limitada por el contenedor y `width: auto; max-width: 100%`), o usar una unidad de viewport calculada que reserve espacio para tres líneas de título. Añadir `overflow-x: clip`/`hidden` a `.m-now-body` y mantener `overflow-y: auto` solo como red de seguridad para escalas de texto grandes; no basta con ocultar el scrollbar si el contenido sigue desbordando. Revisar también el layout de dos columnas (`min-width: 840px`) con títulos largos.

**Alternatives:**
- Bug 1: limitar el título a 2 líneas y reducir el gap; es más simple pero no garantiza que quepa a 200 % de escala de texto y no resuelve el problema de fondo de la portada.
- Bug 2: cambiar solo yt-dlp a `-f 140`; no cubre la vía InnerTube (`Player.Resolve`), que es la primera que se intenta.
- Bug 2: transcode/proxy el audio en el backend; añade complejidad y latencia, innecesario si AAC funciona directamente en el WebView.

**Files likely to change:**
- `frontend/src/features/mobile/mobile.css`
- `frontend/src/features/mobile/MobileNowPlaying.tsx` (solo si se añade mensaje de error o ajuste de estructura)
- `internal/music/player.go`
- `internal/music/ytdlp.go`
- `internal/music/player_test.go`
- `internal/music/ytdlp_test.go`
- `internal/app/app.go` (si el hint de plataforma se pasa por la capa de aplicación)
- `frontend/src/features/mobile/MobileNowPlaying.test.tsx` / `frontend/e2e/mobile.spec.ts` (layout y error visible)
- `frontend/src/stores/playerStore.test.ts` (restauración y reintento)

**Tests to add or update:**
- Bug 1: prueba de layout con un título de 3 líneas en `MobileNowPlaying`/E2E que verifique `scrollHeight <= clientHeight` y ausencia de scrollbar vertical en compacto 100 % y 130 %; incluir el caso en la matriz de temas/layouts y una captura de regresión. Verificar también que a 200 % el scroll siga siendo utilizable sin scroll horizontal.
- Bug 2: prueba Go de `pickAudioURL` que espere `itag=140` (o el orden específico de Android) cuando hay 140 y 251; prueba de los argumentos de yt-dlp con preferencia m4a; prueba de integración Android que reproduzca una pista `ytmusic` tras relanzar la app con sesión restaurada; prueba de que un fallo de formato deja `error` visible y no se queda reintentando indefinidamente. Actualizar las expectativas existentes de `player_test.go`/`ytdlp_test.go` que hoy asumen 251.

## Risks & Considerations

- Cambiar la preferencia global a AAC puede alterar la calidad percibida o el consumo de datos en escritorio; validar con audición y tamaño de archivo. Si se usa hint de plataforma, cubrir Android y escritorio por separado.
- La caché de streams por `videoID` puede conservar URLs 251 hasta 4 horas; hay que invalidarla o incluir la política de formato en la clave para que el fix surta efecto inmediato.
- `restoreSession` guarda `pendingMs`; al cambiar de formato, confirmar que la reanudación de posición sigue funcionando y que el `loadedmetadata` aplica el offset correcto.
- Bug 1: apretar demasiado la portada puede volverla pequeña en pantallas cortas o con títulos de 1 línea; conviene un mínimo visual y probar 360 px de ancho, 200 % de texto y horizontal.
- La vista móvil no muestra `usePlayer.error`; si solo se corrige el formato, un fallo futuro seguiría pareciendo un botón muerto. Añadir feedback es recomendable, pero no sustituye el fix de formato.

## Open Questions

- [NEEDS CLARIFICATION: ¿el bug 2 ocurre también con pistas locales/importadas o solo con canciones de YouTube Music? En el dispositivo no había pistas locales para probar ese caso.]
- [NEEDS CLARIFICATION: ¿el usuario cierra la app con el botón Atrás, con el gesto de inicio o desde Recientes? El paso exacto no se pudo aislar en el dispositivo; el fallo se reprodujo al relanzar con sesión restaurada.]
- [NEEDS CLARIFICATION: ¿se prefiere AAC solo en Android o también en escritorio, donde Opus 251 sí funciona?]
