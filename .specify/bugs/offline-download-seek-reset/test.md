# Bug Verification: Las descargas offline no permiten adelantar con la barra de progreso

- **Slug**: offline-download-seek-reset
- **Tested**: 2026-12-31
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

El bug ya no se reproduce en Android: al arrastrar la barra de progreso de una descarga en reproducción, la pista salta a la nueva posición y sigue avanzando en lugar de reiniciar en `0:00`. Las pruebas del parser de rangos pasan y las pruebas existentes del servidor de medios/escritorio siguen verdes.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | Emulador `emulator-5554` (TinyDroid): Biblioteca > Descargas > `Green Hills` > Reproducir; en el reproductor completo, arrastrar la barra de `0:05` a ~`1:42` | pass | Tiempo mostrado `1:42` y luego `1:46` de `3:17`, con la pista aún reproduciendo; no volvió a `0:00`. |
| New / updated tests | `cd build/android && ./gradlew :app:testDebugUnitTest --rerun-tasks` | pass | `MainActivityRangeTest`: 5 pruebas, 0 fallos, 0 errores; `BUILD SUCCESSFUL`. |
| Regression suite | `go test ./internal/media -count=1` y `go test ./internal/app -count=1 -run 'TestResolvePlaybackURL|TestResolveAudioSource'` | pass | Ambos paquetes `ok`; la ruta de escritorio con `http.ServeContent` sigue cubierta. |
| Build / install Android | APK compilado e instalado en `emulator-5554` antes de la reproducción | pass | `adb install -r bin/stefani.apk` → `Success`. |
| Lint / type-check | `./gradlew :app:testDebugUnitTest` compila `compileDebugJavaWithJavac` | pass | Sin errores de compilación; no se ejecutó `lint` de Android. |

## Output Excerpts

```text
> Task :app:testDebugUnitTest
BUILD SUCCESSFUL in 31s
tests="5" skipped="0" failures="0" errors="0"  (TEST-com.wails.app.MainActivityRangeTest.xml)
ok  github.com/LuiisDev21/stefani/internal/media  0.212s
ok  github.com/LuiisDev21/stefani/internal/app    3.485s
```

Reproducción manual en el emulador:

```text
Green Hills — Ten Towers
Antes: 0:05 / 3:17
Después de arrastrar: 1:42 / 3:17
3 s después: 1:46 / 3:17 (reproduciendo, handle en ~54 %)
```

## Residual Risks

- La verificación manual se hizo en el emulador TinyDroid (`emulator-5554`), no en un dispositivo Android físico.
- El puente sigue cargando el audio completo en memoria por petición `Range`; el seek funciona, pero el costo de memoria en pistas grandes permanece como mejora posterior.
- No se probaron manualmente todos los contenedores (`.mp3`, `.m4a`, pistas importadas); el fix opera a nivel HTTP y el MIME sniffing existente no cambió.
- La prueba JVM cubre el parser de rangos; la respuesta `206` real se validó indirectamente mediante el seek del `HTMLAudioElement` en el emulador, no con una aserción HTTP directa.

## Recommendation

Cerrar el bug como **verificado**: la reproducción post-fix mantiene la posición solicitada y avanza, las pruebas nuevas pasan y la ruta de escritorio no muestra regresiones. El riesgo residual es acotado al rendimiento de memoria y a la falta de prueba en dispositivo físico.
