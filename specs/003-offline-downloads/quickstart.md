# Quickstart: validar descargas offline

Guía de validación de la feature `003-offline-downloads`. No contiene implementación; los detalles de diseño están en [plan.md](./plan.md), [data-model.md](./data-model.md) y [contracts/download-api.md](./contracts/download-api.md).

## Prerrequisitos

- Windows con Go 1.26, Node/pnpm, Wails 3 y el proyecto compilando.
- Para descargas reales: conexión a Internet y, en escritorio, `yt-dlp` disponible o la ruta InnerTube operativa; en Android, la ruta InnerTube del APK.
- Para Android: `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `JAVA_HOME` y NDK configurados como en `docs/ANDROID.md`; TinyDroid o dispositivo/emulador conectado por `adb`.
- Para pruebas automatizadas no hace falta red ni `yt-dlp`: se usa un resolvedor falso y un servidor HTTP local.

## 1. Pruebas automatizadas

```bash
cd C:/Users/Luis/Desktop/stefani
go test ./internal/downloads ./internal/storage ./internal/app ./internal/media -count=1
go test ./internal/... -count=1
go test ./cmd/stampversion -count=1
go test . -count=1
go vet ./...

cd frontend
pnpm test
pnpm exec tsc --noEmit
pnpm build
```

Resultado esperado: todos los paquetes y pruebas en verde; los casos de descarga cubren cola, dedupe, progreso, cancelación, reintento, rangos, 403/410, nombres seguros y recuperación al reiniciar.

Umbral de espacio bajo: por defecto la app avisa cuando quedan menos de 250 MB libres o menos del 5 % del volumen de la carpeta de descargas; si el archivo no cabe, rechaza el trabajo con el error de espacio suficiente.

Para la integración de UI:

```bash
cd frontend
pnpm exec playwright test
```

Resultado esperado: el flujo de Biblioteca/Ajustes y la vista de descargas pasan contra el build `server`; no se usan credenciales reales.

## 2. Escritorio: descarga y reproducción sin red

Usa un perfil temporal para no tocar la biblioteca real:

```bash
export STEFANI_HOME="C:/Users/Luis/AppData/Local/Temp/stefani-downloads-check"
rm -rf "$STEFANI_HOME"
wails3 dev
```

Si se usa el build `server`:

```bash
STEFANI_HOME="$STEFANI_HOME" go run -tags server,production .
```

Pasos:

1. Abre una canción disponible en línea y pulsa **Descargar**; también prueba desde una lista o álbum.
2. Comprueba que la fila muestra estado y progreso y que la canción aparece en **Biblioteca > Descargas** al terminar.
3. Verifica el archivo en la carpeta configurada (`Music/STEFANI` por defecto) y su tamaño; no debe existir ningún `.part` tras completar.
4. Cierra la app y vuelve a abrirla con `STEFANI_DISABLE_ONLINE=1` (o desconecta la red) para forzar el modo sin conexión.
5. Reproduce la canción desde Descargas: debe sonar desde el archivo local, permitir pausa, reanudación y búsqueda dentro de la pista; comprueba título, artista, portada y letra si estaba disponible.
6. Cambia la carpeta en **Ajustes > Descargas** a otra carpeta válida; descarga una canción nueva y comprueba que va a la nueva mientras la anterior sigue disponible en la carpeta original.
7. Prueba una ruta inválida o sin permisos: debe mostrar error y conservar la carpeta anterior.
8. Cancela una descarga en curso, reintenta una fallida y elimina una completada; comprueba que se libera el espacio y que las listas y los archivos importados localmente siguen intactos.

## 3. Android: compilación, instalación y descarga

```bash
cd C:/Users/Luis/Desktop/stefani
export ANDROID_HOME="C:/Users/Luis/dev-tv/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="C:/Users/Luis/dev-tv/sdk/ndk/29.0.14206865"
export JAVA_HOME="C:/Java/jdk-21.0.13+9"
export PATH="/c/Java/jdk-21.0.13+9/bin:$PATH"

wails3 task android:build ARCH=arm64
wails3 task android:assemble:apk
adb connect localhost:5555
adb devices -l
adb -s emulator-5554 install -r bin/stefani.apk
adb -s emulator-5554 shell am start -n app.stefani.mobile/com.wails.app.MainActivity
```

Pasos en TinyDroid o dispositivo:

1. Busca una canción disponible en línea y descárgala; observa estado y progreso.
2. Comprueba que el archivo queda dentro de la app:

```bash
adb -s emulator-5554 shell run-as app.stefani.mobile ls -l files/stefani/data/downloads
```

3. Reproduce desde **Biblioteca > Descargas**; comprueba audio local, portada y letra disponible.
4. Pasa la app a segundo plano y vuelve; si TinyDroid no permite mantener la descarga, comprueba que el trabajo se pausa y se reanuda sin dejar un archivo corrupto. Registra la limitación si no se puede observar.
5. Elimina una descarga y confirma que desaparece del almacenamiento y de la lista, sin afectar archivos importados.
6. Comprueba que no se solicita permiso de almacenamiento externo y que la app no pide una cuenta nueva.

## 4. Evidencia y limpieza

- Guarda la salida de las pruebas, la ruta del archivo descargado, una captura de la lista de descargas y el resultado de reproducir con la red desactivada.
- En Android, guarda `getprop ro.build.version.sdk`, la salida de `run-as ... ls` y el logcat filtrado por la app.
- Al terminar, borra `STEFANI_HOME` temporal, archivos de prueba y capturas que no formen parte del reporte; no borres descargas reales del usuario.

## Criterios de aceptación cubiertos

- **SC-001**: cinco canciones descargadas en escritorio y cinco en Android se reproducen sin red y muestran metadatos/portada.
- **SC-002/SC-008**: una descarga interrumpida nunca se muestra completada; se reanuda o reintenta sin archivo corrupto.
- **SC-003**: duplicados y canciones ya descargadas no ocupan espacio dos veces.
- **SC-004/SC-006**: cancelar/eliminar libera espacio; el resumen de tamaño coincide con los archivos.
- **SC-005/SC-007**: reintentos acotados; álbum/lista encola lo pendiente y omite lo existente.
- **SC-009**: cambiar carpeta solo afecta a descargas nuevas; una ruta inválida no rompe la configuración.
- **SC-010**: las pruebas existentes y la importación local siguen pasando; no hay URLs firmadas ni credenciales en logs/DB.
