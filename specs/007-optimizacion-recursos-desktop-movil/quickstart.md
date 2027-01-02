# Quickstart: validación de la optimización de recursos

Guía para reproducir la validez de la feature 007 en escritorio y móvil. Los presupuestos, escenarios y formatos de evidencia están en `contracts/performance-contract.md`, `contracts/runtime-lifecycle-contract.md`, `contracts/rendering-contract.md` y `data-model.md`.

## Prerrequisitos

- Windows con la app de escritorio compilada; Bun 1.5.0, Go 1.26 y `wails3` disponibles.
- Playwright instalado (`bun --bun playwright install chromium` si hace falta).
- TinyDroid o emulador Android conectado por `adb`; no se requiere dispositivo físico (la limitación se documenta).
- Perfil aislado para mediciones: copiar la base actual a un `STEFANI_HOME` temporal; nunca usar ni modificar la base real del usuario.
- Base de comparación: ejecutar la fase `baseline` **antes** de cambiar código de rendimiento y la fase `after` con el mismo equipo, datos y sistema.

## 1. Línea base (antes de optimizar)

```powershell
bun install --frozen-lockfile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/perf/measure-windows.ps1 -Phase baseline -Dataset library-copy
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/perf/measure-mobile.ps1 -Phase baseline -Dataset library-copy
```

Los scripts guardan informes locales en `specs/007-optimizacion-recursos-desktop-movil/evidence/` con el esquema de `data-model.md`; no envían datos a la red. Si el contador de GPU no existe, el informe debe llevar `gpuPercent: null` y la limitación en `limitations`.

## 2. Pruebas deterministas (aptas para CI)

```powershell
# Frontend
cd frontend
bun run typecheck
bun run test
bun run build
cd ..

# Backend y sello
go test ./internal/... -count=1
go test ./cmd/stampversion -count=1
go vet ./...

# Android (unitarias Gradle)
cd build/android
./gradlew :app:testDebugUnitTest
cd ../..
```

Resultado esperado: todas las pruebas pasan, incluidas las nuevas de actividad, scheduler, ventana de listas, caché de portada, stores, backend y coalescencia. Las pruebas deterministas no exigen GPU ni hardware real y no usan umbrales porcentuales de hardware.

## 3. E2E y regresión funcional

```powershell
cd frontend
bun run e2e e2e/performance.spec.ts e2e/mobile-perf.spec.ts
bun run e2e
```

Resultado esperado: pasan los escenarios nuevos y toda la suite E2E existente (77+ pruebas). Las mediciones E2E son guardias de regresión con umbrales holgados; no sustituyen la medición local de hardware.

## 4. Medición final y comparación

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/perf/measure-windows.ps1 -Phase after -Dataset library-copy
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/perf/measure-mobile.ps1 -Phase after -Dataset library-copy
```

Comparar `baseline` y `after` por escenario y plataforma:

- Escritorio en reposo: CPU y GPU −50 %, RAM −30 %, sin trabajo continuo de dibujo/animación.
- Escritorio reproduciendo con letras/inmersivo: ≥95 % de fotogramas ≤16,7 ms; CPU/GPU −30 %, RAM −20 %.
- Móvil en segundo plano pausado: CPU/GPU −70 %, sin fotogramas; con audio en segundo plano el audio continúa y el trabajo no relacionado se reduce.
- Móvil reproduciendo con letras/scroll: ≥95 % de fotogramas ≤16,7 ms cuando se pueda medir; CPU/GPU −30 %, RAM −20 %.
- Lista de 2 000 pistas: ≥95 % de fotogramas ≤16,7 ms; RAM −25 %; crecimiento ≤10 % tras 10 ciclos.
- Concurrente: 95 % de interacciones ≤100 ms; reproducción sin cortes; tareas con progreso/cancelación/reintento.
- Sesión larga (4 h): crecimiento de memoria ≤10 % sobre el nivel estabilizado, sin cierres.
- Apertura: `startupMs` no supera la línea base.

## 5. Ciclo de vida y paridad

- En escritorio: minimizar/enviar a bandeja, pausar/reanudar, ocultar/mostrar y comprobar que no hay frames de trabajo visual oculto y que al volver el reloj y la interfaz coinciden con el audio.
- En móvil (TinyDroid/emulador): emitir o provocar `android:ForegroundChanged`, `android:ScreenLocked/Unlocked` y `android:MemoryPressure`; comprobar suspensión visual, limpieza de cachés y restauración. Registrar como limitación lo que TinyDroid no permita medir (GPU, audio real en pantalla apagada, notificación).
- Revisar la matriz de `contracts/rendering-contract.md`: capturas antes/después sin diferencias no intencionadas; nueve temas móviles y Apple de escritorio; inmersivo, karaoke, cola, descargas, ajustes, búsqueda, catálogo, cuenta opcional y accesibilidad.

## 6. Evidencia a conservar

- Informes JSON locales en `specs/007-optimizacion-recursos-desktop-movil/evidence/`.
- Resumen en `specs/007-optimizacion-recursos-desktop-movil/validation.md`: comandos, entorno, phase baseline/after, estado por SC, limitaciones y desviaciones.
- Actualización de `docs/TESTING.md`, `docs/ARCHITECTURE.md`, `docs/ANDROID.md` y `docs/DECISIONS.md`.
- Si un objetivo no se alcanza por una limitación demostrada, registrar `not-met` con evidencia; conservar la función y no presentar el objetivo como verificado.
