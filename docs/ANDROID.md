# STEFANI en Android

Estado: **MVP experimental en desarrollo**. Cada release de GitHub publica un
APK arm64 de producción (`stefani-android-arm64.apk`), firmado con la keystore
de depuración mientras no se configuren los secretos `ANDROID_KEYSTORE_*`; no
hay AAB firmado ni publicación en Play Store. El APK se instala y se prueba en
un dispositivo o en [TinyDroid](https://github.com/zhinea/tinydroid), una capa
de compatibilidad Android para Windows que no necesita emulador.

## Qué funciona hoy

- La misma app de siempre: Wails 3 compila el backend Go como `libwails.so`
  (`arm64-v8a`) y el frontend React se sirve desde `https://wails.localhost`
  dentro de un `WebView` Android.
- **Interfaz móvil propia** (`features/mobile/`), distinta de la de escritorio:
  cabecera reducida al título de la pantalla (sin logo, sin corazón y sin línea
  divisora), portada como foco, mini reproductor persistente, barra inferior de
  5 destinos (Inicio, Buscar, Biblioteca, Listas, Ajustes), reproductor a
  pantalla completa con portada grande y controles táctiles, y hojas a pantalla
  completa para letra, cola y «Acerca de». Favoritos vive en el segmento
  «Favoritas» de Biblioteca. Biblioteca y búsqueda se diseñaron para el pulgar;
  Listas y Colección reutilizan sus vistas con una capa CSS móvil que oculta la
  barra de escritorio. Objetivos táctiles de 48 px y sin scroll horizontal.
- **Ajustes móviles** (`MobileSettingsView`): lista nativa de categorías
  agrupadas (Reproductor, Conexiones, Aplicación) que abre pantallas de detalle
  con botón Volver, al estilo de Ajustes de Android y Spotify. No existe el
  botón «Guardar cambios»: tema, acento, latido, letras, fuentes y preferencias
  de audio guardan al tocar; en Proveedor de IA los presets y modelos guardan al
  tocarse y los campos al perder el foco (la clave se guarda con «Probar
  conexión»). Ajustes > Apariencia usa tarjetas de tema a una columna.
- **Reproductor completo**: sin selector de volumen; debajo de la fila
  shuffle/anterior/play/siguiente/repetir hay tres iconos sin borde ni texto
  (Letra, Cola y Acerca de), y «Acerca de» usa el icono Sparkles. Las portadas
  de la lista, el hero, el mini reproductor, el reproductor y las notificaciones
  piden la miniatura grande (`hiResArtwork`, 128–544 px) en lugar de la de
  120 px.
- **Reproducción en segundo plano** (`PlaybackService`): servicio en primer
  plano de tipo `mediaPlayback` con `MediaSession` y notificación MediaStyle
  (título, artista, carátula, anterior, reproducir/pausar, siguiente). El JS
  publica el estado con `window.wails.stefaniPlayback(json)`, incluida la
  carátula en alta resolución: las URL públicas las descarga el servicio y las
  portadas locales relativas se envían como data URL; el servicio las decodifica
  en segundo plano y actualiza la notificación y `MediaSession`. Los comandos
  de la notificación, pantalla de bloqueo y botones del casco llegan como
  eventos `media:native-command` / `media:native-seek`. Esos eventos llevan
  payload objeto (`{"command":"next"}`, `{"positionMs":12345}`) porque
  `nativeEmitEvent` lo deserializa a `map[string]any`; un string o número
  suelto se convierte en `null` y el JS lo ignora. La actividad no llama a
  `webView.onPause()`, así que el `<audio>` del WebView sigue sonando mientras
  el proceso está vivo. La notificación se inicia al primer play y se detiene
  al quedar la cola vacía o al cerrar la actividad.
- **Navegación del sistema**: edge-to-edge real (Android 15+ lo impone con
  `targetSdk` 36) con los insets de barras, cutout e IME aplicados al contenedor
  del WebView, barras transparentes e iconos claros. El gesto/botón Atrás usa
  `OnBackInvokedDispatcher` en API 33+ (y `onBackPressed` por debajo) y se
  reenvía a `window.__stefaniAndroidBack()`: cierra primero el selector de
  listas, luego la hoja, el reproductor completo, la búsqueda, las subpáginas y
  las pestañas; en Inicio, si hay música sonando manda la app a segundo plano y
  si está en pausa la cierra.
- **Audio local**: el selector SAF de Wails permite importar MP3, M4A, AAC,
  WAV, FLAC, OGG y Opus. El archivo se copia a una carpeta propia de la app
  (`files/stefani/data/audio/<hash>/<nombre original>`), se guarda en la
  biblioteca y se sirve por el puente de assets con su MIME detectado.
- **Descargas offline**: las canciones en línea se guardan en
  `files/stefani/data/downloads` (almacenamiento privado de la app) con un
  archivo `.part` temporal, reanudación por rangos y renombrado atómico. La
  portada lateral se sirve por `/artwork/<trackID>` y la letra queda en la caché
  local. La cola se pausa al salir de primer plano y se reanuda al volver; no se
  solicita permiso de almacenamiento externo. La actividad emite
  `android:ForegroundChanged` y llama a `window.__stefaniDownloadsForeground`
  desde `onPause`/`onResume`, porque el `WebView` no siempre dispara
  `visibilitychange` al pasar a segundo plano. La lista y las acciones están en
  Biblioteca > Descargas y en Ajustes > Descargas.
- **YouTube Music en línea**: búsqueda y reproducción con la ruta InnerTube
  `VISIONOS` (sin yt-dlp). En Android el reproductor pide una URL firmada al
  backend y deja que el `WebView` descargue el audio directamente; así conserva
  `Range`, búsqueda dentro de la pista y la red del host.
- **Almacén seguro**: la clave de API se guarda en
  `EncryptedSharedPreferences` (Keystore) a través de Wails, no en el keyring
  de escritorio.
- **Rutas propias**: base de datos, ajustes, caché y audio importado viven en
  `getFilesDir()/stefani`; no dependen de `$HOME`.
- **Cuenta de Google**: desactivada por ahora. Ajustes explica que no está
  disponible en Android y no ofrece el botón de conectar. La importación de
  listas de la cuenta y el ayudante de login WebView2 son de escritorio.
- **Actualizaciones**: el actualizador de GitHub queda oculto/desactivado en
  Android; se instala un APK nuevo.

## Requisitos de compilación

- Go 1.26+ y Bun 1.5+.
- Wails CLI v3.1.0 (`wails3`).
- JDK 21 (el `JAVA_HOME` debe apuntar a él; no hace falta que `java` esté en el
  `PATH` del shell, pero sí en el de Gradle).
- Android SDK con `platforms;android-36`, `build-tools;36.0.0` y
  `platform-tools`.
- Android NDK `29.0.14206865` (o el que fije `ANDROID_NDK_HOME`).
- Windows: Git Bash/`sh` disponible para el task de Wails.

Variables de entorno usadas por los tasks:

```bash
export ANDROID_HOME="C:/Users/Luis/dev-tv/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
export JAVA_HOME="C:/Java/jdk-21.0.13+9"
export PATH="/c/Java/jdk-21.0.13+9/bin:$PATH"
```

### Compilar el APK de depuración

```bash
# 1) Compila libwails.so (arm64) y construye el frontend.
wails3 task android:build ARCH=arm64

# 2) Ensambla el APK con Gradle y lo copia a bin/stefani.apk.
wails3 task android:assemble:apk
```

La salida de Gradle también queda en
`build/android/app/build/outputs/apk/debug/app-debug.apk`.

El `build/android/Taskfile.yml` ya contempla el host Windows (`windows-x86_64`
del NDK, sufijo `.cmd` para `clang`) y llama al wrapper con `sh ./gradlew`
porque el intérprete de tareas no ejecuta scripts sin extensión en Windows.

### Probar en TinyDroid

1. Inicia `D:\tinydroid-v0.11.5\tinydroid-windows\tinydroid-v0.11.5.exe`.
   TinyDroid usa Chrome/Chromium del PC para las páginas web de las apps, así
   que debe estar instalado.
2. Conecta `adb` (solo la propia máquina):

   ```bash
   adb connect localhost:5555
   adb devices -l
   ```

3. Instala y abre la app (TinyDroid solo expone `run-as`/input en apps
   depurables, por eso se prueba con el APK debug):

   ```bash
   adb -s emulator-5554 install -r bin/stefani.apk
   adb -s emulator-5554 shell am start -n app.stefani.mobile/com.wails.app.MainActivity
   ```

4. Logs y evidencia:

   ```bash
   adb -s emulator-5554 logcat -d | grep -E "Wails|stefani|AndroidRuntime"
   adb -s emulator-5554 shell run-as app.stefani.mobile cat files/stefani/logs/stefani.log
   adb -s emulator-5554 exec-out screencap -p > captura.png
   ```

La app usa el paquete `app.stefani.mobile`, la etiqueta `STEFANI` y los iconos
generados desde `build/appicon.png`. Los ABI declarados son `arm64-v8a` y
`x86_64`; TinyDroid exige bibliotecas nativas `arm64-v8a` (el APK de desarrollo
se compila con `ARCH=arm64`).

## Decisiones y límites conocidos

- **Audio en línea y procesamiento en Android (005)**: el servidor loopback de
  `internal/media` se inicia también en Android con `/health` y CORS; cuando el
  sondeo desde el WebView funciona, `ResolvePlaybackURL` entrega la URL loopback
  para pistas locales, descargadas y online y el grafo de Web Audio se adjunta
  con `crossOrigin="anonymous"`. Si el loopback no es alcanzable (TinyDroid o un
  entorno sin loopback), el reproductor usa el fallback: `/media/<id>` por el
  puente de assets para local/descargado y URL directa de googlevideo para
  online, sin adjuntar Web Audio. Ajustes > Audio muestra el aviso y mantiene la
  reproducción sonando; nunca se adjunta el grafo a un origen sin CORS.
- **Catálogo público sin cuenta (005)**: `internal/catalog` lee artistas,
  álbumes, playlists públicas y mixes con InnerTube anónimo; `OpenArtist` y
  `OpenCollection` ya no dependen de `ytaccount`. La cuenta autenticada solo se
  usa como fallback para playlists privadas y para el home personalizado.
- **Cuenta de Google opcional en Android (005)**: `GoogleLoginActivity` abre un
  WebView dedicado, lee las cookies `.youtube.com` con `CookieManager` y las
  guarda en `EncryptedSharedPreferences` bajo `stefani:ytaccount.session`; el
  backend las lee con `ytaccount.NewWithStore` sin que crucen JavaScript. Si
  Google bloquea el flujo embebido, la cuenta queda no conectada con aviso
  `blocked` y las funciones públicas/locales siguen disponibles.
- **Sin yt-dlp**: Android no lleva binario de yt-dlp; la resolución depende de
  InnerTube `VISIONOS`. Si esa ruta falla, el reintento vuelve a resolver por la
  misma vía.
- **Cuenta de Google opcional (005)**: el login usa `GoogleLoginActivity` y la
  sesión segura; no hay helper WebView2 ni `ytaccount` de escritorio en Android.
  La ausencia de cuenta no bloquea artistas, álbumes, playlists públicas, mixes,
  historial local ni ajustes de audio.
- **Segundo plano y TinyDroid**: el servicio `PlaybackService` arranca y
  `dumpsys activity services` lo lista en TinyDroid, pero TinyDroid solo corre
  una app a la vez y detiene la app al pulsar Home (su documentación lo dice:
  «One app at a time. Nothing goes on in the background»). La reproducción con
  pantalla apagada, la notificación y los controles de bloqueo solo pueden
  verificarse en un Android real. El servicio decodifica la carátula (se
  registra `StefaniPlayback: artwork decoded=true` en logcat de debug), pero la
  superficie de la notificación no se dibuja en TinyDroid; los comandos se
  probaron con `adb shell input keyevent` (play/pausa, siguiente, anterior) y
  con `am startservice` sobre las acciones `PLAYBACK_TOGGLE/NEXT/PREVIOUS`, que
  son las mismas que disparan los botones de la notificación. Al cambiar a una
  pista online en Android se pausa y rebobina el audio anterior antes de
  resolver la URL: si la nueva pista falla, no queda sonando la anterior ni el
  botón «anterior» confunde su posición con la pista nueva. La actividad deja
  de pausar el WebView para no cortar el audio; si el sistema mata el proceso,
  la música se detiene.
- **Firma Android**: el job `android` de `.github/workflows/release.yml` compila
  el APK arm64 con `wails3 task android:package ARCH=arm64`. Si existen los
  secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`, Gradle firma con esa keystore;
  si no, `assembleRelease` cae a la keystore de depuración. Eso sirve para
  instalar y probar, pero no para Play Store ni para actualizar sobre una
  instalación firmada con otra clave. Antes de Play Store hace falta keystore
  propia, AAB y probar en dispositivos reales.
- **Versión Android sellada**: `cmd/stampversion` escribe `versionName` (1.0.N)
  y `versionCode` (1.000.000 × major + 1.000 × minor + patch) en
  `build/android/app/build.gradle`, igual que los metadatos de Windows y MSIX.
- **Atrás y edge-to-edge**: verificados en TinyDroid con `adb shell input
  keyevent 4` (cierra reproductor, hoja, búsqueda y en Inicio sale cuando está en
  pausa). Los insets reales de barras/cutout solo se ven en un dispositivo con
  Android 15+; TinyDroid no dibuja barras del sistema. El atajo de escritorio
  `?mobile=1` sirve para previsualizar la shell móvil en el navegador durante
  desarrollo; no cambia el comportamiento de la app instalada.
- **Diseño y revisión**: la dirección y las reglas de la superficie móvil viven
  en `docs/DESIGN_SYSTEM.md` (sección 8) y `.impeccable/surfaces/mobile-brief.md`.
- **Navegador antiguo**: `targetSdk` 36, `compileSdk` 36, `minSdk` 21. TinyDroid
  se probó con Android 11 (API 30) sobre Chrome del host.
- **Layout adaptativo (004)**: la shell móvil usa `useAdaptiveLayout`; en
  compacto conserva la barra inferior de 5 destinos y en mediano/expandido
  muestra `MobileNavRail` (92 px) con dos paneles donde aporte. Biblioteca usa
  la cola actual (`MobileQueuePane`) en el panel derecho; Listas/Colección y el
  reproductor adaptan su composición. El contenido sigue bajo el padding nativo
  de insets (`systemBars | displayCutout` + `ime`).
- **Háptica y barras del sistema (004)**: `WailsJSBridge` expone
  `stefaniHaptic(type)` y `stefaniSystemBars("light"|"dark")`. `WailsBridge.haptic`
  respeta `Settings.System.HAPTIC_FEEDBACK_ENABLED` y `hasVibrator()`; no hay
  ajuste propio en Ajustes. El manifiesto declara `android.permission.VIBRATE`
  (sin ese permiso `Vibrator.vibrate` lanzaba `SecurityException` en dispositivo
  real). `themeStore` sincroniza la apariencia de los iconos de barras al iniciar
  y cambiar de tema mediante `themeAppearance`.
- **Audio espacial (005)**: los seis modos (`off`, `subtle`, `orbit`, `wide`,
  `immersive`, `custom`) y sus parámetros se aplican con el mismo grafo Web
  Audio que en escritorio cuando `processingEnabled` es verdadero; el modo
  `wide` usa la anchura estéreo y los demás el panner HRTF/equal-power con
  mezcla seca/húmeda sin silenciar la salida. Si el loopback no responde, los
  controles se muestran deshabilitados con el aviso y los valores guardados se
  conservan; el efecto audible en un dispositivo físico queda pendiente de
  validación (el efecto equivalente de Android es el mismo grafo, no un DSP
  nativo distinto).
- **Verificación 005**: `specs/005-android-audio-account/validation.md` recoge
  las pruebas Go/Bun test/E2E, Gradle JVM, build/instalación del APK y la prueba en
  TinyDroid del fallback de audio (aviso visible y reproducción sin efectos).
  Evidencia TinyDroid: `tinydroid-start-2.png`, `tinydroid-settings-2.png` y
  `tinydroid-audio-2.png`. La matriz de
  360 px/200 %/9 temas se ejecutó en Playwright
  (`e2e/mobile-settings-matrix.spec.ts`); TinyDroid no permite cambiar `wm size`
  (resolución fija al arrancar) y la muestra con `font_scale 2.0` quedó en
  `tinydroid-matrix-360-200.png`. La verificación en dispositivo físico del DSP
  audible, del login real de Google y de la matriz completa queda pendiente y
  registrada como limitación.

- **Verificación 004**: `docs/TESTING.md` y
  `specs/004-android-ui-ux-refinement/audit.md` recogen la matriz de temas,
  viewports, escalas y la verificación en un Infinix X6881 (Android 14, API 34,
  1080×2436, 480 dpi) por ADB inalámbrico: escalas 100/130/200 %, densidades
  480/288/160 dpi, rotación horizontal, IME, TalkBack, FPS y háptica. El gesto
  descendente del reproductor usa un fallback táctil porque el WebView cancela
  los eventos pointer al reclamar el scroll; `allowStart` evita cerrar el
  reproductor cuando `.m-now-body` está desplazado. Las descargas reales se
  verificaron en su estado de error/eliminación/vacío; la descarga completada no
  se pudo comprobar porque el audio de YouTube caducó y el reintento no lo
  refrescó. TinyDroid queda como emulador de regresión; sus limitaciones de
  barras/vibración no aplican al dispositivo físico.


## Presión de memoria y rendimiento (007)

`MainActivity` reenvía `onTrimMemory`/`onLowMemory` como `android:MemoryPressure` (`{level}`) mediante `WailsBridge.emitMemoryPressure`; el frontend limpia la caché de portada procesada y otros recursos no esenciales sin detener audio ni descargas. La actividad sigue sin llamar a `webView.onPause()` durante reproducción y `PlaybackService` no cambia. TinyDroid no permite medir GPU ni audio real con pantalla apagada; esas métricas se documentan como limitación en `specs/007-optimizacion-recursos-desktop-movil/validation.md`.
