# STEFANI en Android

Estado: **MVP experimental en desarrollo**. Todavía no forma parte de los
artefactos de release (no hay APK/AAB firmado ni publicación en Play Store).
Lo que hay ya se instala y se prueba en un dispositivo o en
[TinyDroid](https://github.com/zhinea/tinydroid), una capa de compatibilidad
Android para Windows que no necesita emulador.

## Qué funciona hoy

- La misma app de siempre: Wails 3 compila el backend Go como `libwails.so`
  (`arm64-v8a`) y el frontend React se sirve desde `https://wails.localhost`
  dentro de un `WebView` Android.
- **Inicio, búsqueda, biblioteca, favoritos, listas, cola y ajustes** con el
  diseño adaptable: en pantallas estrechas el panel lateral (letra, cola,
  «Acerca de esta canción») se abre como una hoja a pantalla completa desde los
  botones de la barra del reproductor.
- **Audio local**: el selector SAF de Wails permite importar MP3, M4A, AAC,
  WAV, FLAC, OGG y Opus. El archivo se copia a una carpeta propia de la app
  (`files/stefani/data/audio/<hash>/<nombre original>`), se guarda en la
  biblioteca y se sirve por el puente de assets con su MIME detectado.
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

- Go 1.26+, Node 22+ y pnpm.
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

- **Audio en línea directo en Android** (`ResolvePlaybackURL`): el puente de
  assets in-process de Wails entrega un `byte[]` completo y no reenvía `Range`;
  además, en TinyDroid el servidor loopback de la app no es alcanzable por el
  Chrome anfitrión y las descargas grandes desde Go se bloquean. Por eso Android
  resuelve la URL firmada y el `WebView` la carga directamente. En escritorio se
  conserva el proxy `/media/<id>` con refresco ante 403.
- **Web Audio desactivado en Android**: las URLs de googlevideo no traen CORS y
  el grafo de Web Audio silenciaría el audio. El elemento `<audio>` nativo es
  la salida; por tanto el ecualizador, el audio espacial y el crossfade de Web
  Audio no se aplican en esta versión. `audioStore.load()` y el panel de Audio
  no deben crear nunca el `MediaElementSource` en Android (incluido el arranque
  de la app): si se adjunta, la canción avanza pero no suena. Ajustes > Audio
  muestra el aviso de procesamiento no disponible y oculta el ecualizador.
- **Sin yt-dlp**: Android no lleva binario de yt-dlp; la resolución depende de
  InnerTube `VISIONOS`. Si esa ruta falla, el reintento vuelve a resolver por la
  misma vía.
- **Sin cuenta de Google**: no hay login WebView2 ni `ytaccount` en Android
  (`session_other.go`); las listas de la cuenta no se importan.
- **Sin reproducción en segundo plano**: el audio vive en el `WebView`; falta
  sesión de medios/notificación y servicio en primer plano para que siga al
  bloquear la pantalla o salir de la actividad.
- **Sin firma de release**: `assembleRelease` usa la keystore de depuración
  salvo que se exporten `ANDROID_KEYSTORE_*`. Antes de Play Store/Store hace
  falta keystore propio, versión sellada, AAB y probar en dispositivos reales.
- **Botón Atrás**: la actividad no intercepta el back de Android; por ahora
  vuelve al lanzador en lugar de retroceder en la navegación de la app.
- **Navegador antiguo**: `targetSdk` 36, `compileSdk` 36, `minSdk` 21. TinyDroid
  se probó con Android 11 (API 30) sobre Chrome del host.
