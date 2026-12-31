# Bug Fix: Las descargas offline no permiten adelantar con la barra de progreso

- **Slug**: offline-download-seek-reset
- **Fixed**: 2026-12-31
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

El puente de assets de Android ahora responde `/media/<id>` con semántica HTTP de rangos: anuncia `Accept-Ranges: bytes`, contesta `206 Partial Content` con `Content-Range`/`Content-Length` y el slice solicitado, y devuelve `416` ante rangos inválidos. Con eso el `<audio>` del WebView puede hacer seek en canciones descargadas y locales sin reiniciar desde el inicio.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `build/android/app/src/main/java/com/wails/app/MainActivity.java` | modified | El branch `/media/` delega en `serveMediaBytes`; se añaden `serveMediaBytes` y `parseByteRange` con soporte `200`/`206`/`416`, `Accept-Ranges`, `Content-Range`, `Content-Length`, `HEAD` y CORS. |
| `build/android/app/build.gradle` | modified | Se añade `testImplementation 'junit:junit:4.13.2'` para la prueba JVM del parser. |
| `build/android/app/src/test/java/com/wails/app/MainActivityRangeTest.java` | added | Pruebas del parser de rangos: acotado, abierto, sufijo, clamp y rechazo de inválidos/múltiples. |

## Diff Highlights (optional)

```java
if (path != null && path.startsWith("/media/")) {
    byte[] audio = bridge.serveAsset(path, request.getMethod(), "{}");
    if (audio == null || audio.length == 0) {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                new java.util.HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
    }
    return serveMediaBytes(audio, request);
}
```

```java
headers.put("Accept-Ranges", "bytes");
...
headers.put("Content-Range", "bytes " + start + "-" + end + "/" + length);
headers.put("Content-Length", String.valueOf(count));
return new WebResourceResponse(mime, null, 206, "Partial Content", headers, body);
```

## Tests Added or Updated

- `build/android/app/src/test/java/com/wails/app/MainActivityRangeTest.java` — valida `bytes=100-199`, `bytes=0-`, `bytes=-100`, `bytes=-5000`, `bytes=900-2000` y rechaza `bytes=1000-`, `bytes=5-2`, rangos múltiples, esquema incorrecto, `bytes=-0`, nulo y longitud cero.

## Local Verification

- Commands run: `cd build/android && ./gradlew :app:testDebugUnitTest` → **BUILD SUCCESSFUL** (13 s; `:app:compileDebugJavaWithJavac` y `:app:testDebugUnitTest` ejecutados).
- Commands run: `wails3 task android:build ARCH=arm64` + `wails3 task android:assemble:apk` + `adb -s emulator-5554 install -r bin/stefani.apk` → **Success**.
- Manual checks: en el emulador Android se reprodujo la descarga `Green Hills` de Ten Towers; el reproductor completo mostraba `0:05` y, tras arrastrar la barra a ~1:43, pasó a `1:43` y luego a `1:46` de `3:17` sin reiniciar, manteniendo el seek handle en la nueva posición y la reproducción activa. Antes del fix el mismo gesto devolvía la pista a `0:00`.

## Deviations from Assessment

- Se añadió una dependencia **test-only** (`junit:junit:4.13.2`) y un archivo de prueba JVM, fuera de la lista de archivos del assessment, porque el proyecto Android no tenía infraestructura de pruebas unitarias y el assessment pedía pruebas del parser/respuestas `Range`. No afecta al APK ni a la app.

## Follow-ups

- Evaluar un puente de streaming desde archivo (`RandomAccessFile`) para evitar cargar el audio completo en memoria en cada petición `Range`; el fix actual mantiene el buffer completo por compatibilidad con TinyDroid.
- Repetir la prueba de seek con una pista importada local y con una descarga larga para confirmar el comportamiento en todos los formatos (`.webm`, `.mp3`, `.m4a`).
