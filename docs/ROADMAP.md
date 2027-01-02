# Hoja de ruta

## Completado en el MVP

- [x] Proyecto Wails 3 con React 19, TypeScript estricto y Tailwind 4
- [x] SQLite con migraciones versionadas y repositorios probados
- [x] Importacion de audio local con metadatos y streaming con `Range`
- [x] Letras desde LRCLIB, archivo `.lrc` y sidecar junto al audio
- [x] Renderizador con resaltado progresivo por palabra y autoscroll respetuoso
- [x] Anotaciones de IA (IPA, aproximacion, traduccion) con validacion estricta
- [x] Cache de anotaciones y de letras
- [x] Velocidad de reproduccion 0.75x, 1x y 1.25x
- [x] Modo inmersivo
- [x] Ajustes de IA con clave en el almacen del sistema
- [x] Catalogo experimental de YouTube Music (busqueda e importacion)
- [x] Pruebas Go, Bun test y Playwright contra el backend real
- [x] CI con matriz Go, frontend y E2E

## Siguiente

- [ ] Segunda fuente de letras (Unison) como proveedor con orden, on/off y pin
      por canción.
- [ ] Llavero de sesión propio en el Credential Manager/Keychain con rotación
      de cookies y login en macOS/Linux.
- [ ] Auto-cierre de la ventana de login al aterrizar en `music.youtube.com`
      (requiere hook de navegación de Wails).
- [ ] HLS para redes donde `VISIONOS` queda limitado a 1 MiB.
- [ ] Solver de `n`/`sig` embebido con QuickJS/goja y EJS.
- [ ] Tienda de temas instalables desde archivo o URL.
- [ ] Paleta de comandos (Ctrl+K).
- [ ] Letter wave y scroll con easing escalonado.

## Ideas registradas, fuera de alcance

- Cuentas propias, suscripciones o pagos
- Reconocimiento de voz para puntuar pronunciacion
- Sincronizacion entre dispositivos
- Gamificacion compleja

La descarga de audio de plataformas externas está permitida solo para uso
personal y desde las fuentes que el usuario ya puede reproducir; no se admite
evadir DRM, redistribuir contenido ni sustituir una suscripción.

## Completado despues del MVP inicial

- [x] Tema **Apple** de escritorio: carbón oscuro `#0F0F10` con superficies `#18181A`/`#212124`/`#2C2C30`, acento verde `#1ED760`, superficies suaves, tabla integrada, píldora flotante sin fondo detrás y modo letras en dos columnas con karaoke y brillo por palabra; se aplica a toda la app (Inicio, biblioteca, listas, descargas, ajustes, paneles y diálogos) y Android/móvil conserva sus nueve temas. Evidencia en `specs/006-apple-desktop-theme/validation.md`.
- Descargas offline de canciones en escritorio y Android, con cola, gestión de
  almacenamiento y reproducción sin conexión (uso personal, sin DRM ni
  redistribución).
- Reproduccion en linea de YouTube Music con `yt-dlp` y proxy `Range`.
- Persistencia de resultados remotos con id estable y deduplicacion por
  proveedor.
- Estado real del reproductor en linea en Ajustes y apagado forzado para CI.
- Letra cargada automaticamente al reproducir desde cualquier vista.
- Pronunciacion local (IPA + lectura ES) sin clave de IA.
- Fallback de busqueda de letras por titulo y metadatos de YouTube saneados.
- Desfase manual de la letra por cancion: se guarda en `track_offsets` y
  sobrevive a cerrar la app.
- "Acerca de esta cancion": Wikipedia (es/en) y Wikidata como fuentes, un
  resumen de la IA validado contra ellas, cache de 30 dias y, sin clave, el texto
  original de la fuente con su enlace.
- Cuenta de Google en una ventana del propio proceso: la sesion vive en el
  perfil del WebView y se lee de una copia del almacen de cookies.
- Pipeline de audio con InnerTube `VISIONOS` como ruta rápida (URLs de
  `googlevideo.com` sin cifra ni PO token) y `yt-dlp` como respaldo con la
  sesión pasada en archivo temporal `0600`.
- Sesión de YouTube endurecida: flags `DeviceBoundSessions` y
  `EnableBoundSessionCredentials` en el WebView2, hashes SAPISID/1P/3P completos
  y sesión revocada reportada como `Expired` con aviso en Ajustes.
- Traducción automática de letras sin proveedor de IA: cascada Unison, Google
  `gtx` y `dict-chrome-ex`, caché por `line_id` en `line_translations` (esquema
  5) y fallback de la traducción de IA.
- Karaoke con barrido suave, glow con decaimiento, escala de la línea activa y
  escalera de blur/opacidad, más preferencias de tamaño, brillo y animación
  respetando `prefers-reduced-motion`.
- Ajustes con navegación por secciones y buscador, sección Letras, temas por
  tokens (`stefani` y `papel`) con acento derivado de la portada y
  exportación/importación portátil de ajustes sin secretos.
- Releases para Windows y Android, con paquete MSIX para la Store, instalador
  NSIS, portable y actualizador que verifica el hash publicado antes de instalar.
- Paquete MSIX para la Microsoft Store construido y firmado en CI, con la misma
  identidad de publicador que el instalador.
- Firma del ejecutable, del instalador y del MSIX con el certificado del
  publicador, y lista `SHA256SUMS.txt` en cada release.
- Spec Driven Development con Spec Kit: constitución del proyecto, plantillas,
  scripts Python, extensiones `bug` y `assess`, y guía en `docs/SPEC_KIT.md`.

## Android (en desarrollo)

- [x] Compilación Wails 3 Android (`libwails.so` arm64 + Gradle), paquete
      `app.stefani.mobile` y tarea de build compatible con Windows.
- [x] APK debug funcionando en TinyDroid (Android 11): Inicio, búsqueda en
      YouTube Music, biblioteca, importación local por SAF, reproducción de
      audio local y en línea, ajustes y panel lateral móvil de letra/cola/info.
- [x] Rutas propias en `getFilesDir()/stefani`, almacén seguro con
      `EncryptedSharedPreferences` y copias persistentes de audio importado.
- [x] Audio en línea directo desde el WebView con URL firmada fresca y reintento.
- [x] Sesión de medios, notificación y reproducción en segundo plano; comandos
      verificados con las acciones del servicio y teclas multimedia.
- [x] Cuenta de Google en Android: login nativo opcional con WebView dedicado,
      sesión en `EncryptedSharedPreferences`, cierre de sesión y estados de error
      sin bloquear las funciones públicas y locales.
- [x] Botón Atrás/navegación y gestos móviles finos.
- [x] Audio Android con ecualizador, salida, audio espacial y fundido mediante
      loopback Web Audio, con fallback sin efectos y aviso en Ajustes > Audio.
- [x] Versionado sellado, CI de Android y APK arm64 publicado en GitHub.
- [ ] Keystore propia de Android, AAB y publicación en Play Store.

## Retirado

- La capa de aprendizaje: vista Aprendizaje, vocabulario, progreso de practica y
  repeticion de versos. La migracion `0002_player_only.sql` borro sus tablas y el
  catalogo de demostracion dejo de sembrarse en produccion. Ver ADR-021 en
  `docs/DECISIONS.md`.
