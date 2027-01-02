# Implementation Plan: Optimización integral de recursos para escritorio y móvil

**Branch**: `main` (feature slug: `007-optimizacion-recursos-desktop-movil`) | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)

**Note**: La rama git real es `main`; el slug de la feature vive en `.specify/feature.json`. No se crea ni se cambia de rama sin un hook `before_plan`.

## Summary

Reducir de forma profunda y medible el consumo de CPU, GPU y RAM de STEFANI en escritorio Windows y en móvil Android/mobile shell, sin eliminar, ocultar ni degradar ninguna función, tema, efecto ni calidad visible. La estrategia reutiliza la arquitectura existente: un estado único de actividad y ciclo de vida que coordina un scheduler de animación compartido, la suspensión de trabajo visual cuando la app está oculta, minimizada, en pausa o sin cambios, la ventana acotada de listas y recursos de imagen, la limitación de cachés/mapas de sesión y eventos del backend, y un arnés local de medición antes/después con contadores del sistema operativo y perfiles de ejecución. No se añaden dependencias, esquema SQLite, cuentas, telemetría ni un panel de diagnóstico visible; la validación móvil se hace en TinyDroid/emulador y las limitaciones de esa medición se documentan.

## Technical Context

**Language/Version**: TypeScript 5.9, React 19, Vite 8, Tailwind 4 y CSS de la app; Go 1.26 con Wails 3.1.0; Java/Gradle con WebView Android; Bun 1.5.0 como gestor y runtime del frontend y de las pruebas.

**Primary Dependencies**: Las dependencias existentes del frontend (React, Zustand, Testing Library, Playwright 1.65) y del backend (Wails 3.1, SQLite `modernc.org/sqlite`, `yt-dlp`/InnerTube); no se añaden librerías de virtualización, perfilado ni telemetría.

**Storage**: Sin cambios en SQLite (`user_version` = 7) ni en las claves de `localStorage`. Las mediciones se guardan como evidencia local en `specs/007-optimizacion-recursos-desktop-movil/evidence/` y se resumen en `validation.md`; nunca se envían a la red.

**Testing**: `bun run test` (runner nativo de Bun con APIs de Vitest + Testing Library), `bun run typecheck`, `bun run build`, Playwright E2E con `bun run e2e` y el build `server` real, `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go vet ./...`; pruebas Android con `./gradlew :app:testDebugUnitTest` y TinyDroid/emulador. Las comprobaciones deterministas de CI no dependen de hardware gráfico; las mediciones de CPU/GPU/RAM en hardware de referencia son locales y obligatorias para cerrar.

**Target Platform**: Escritorio Windows (Wails 3 / WebView2, plataforma probada); móvil Android con shell móvil compartida. La validación móvil se realiza en TinyDroid o emulador según la clarificación de la spec, documentando que no hay dispositivo Android físico.

**Project Type**: Aplicación de escritorio con backend Go y app móvil Android que comparten frontend React; feature transversal de rendimiento en ambas plataformas.

**Performance Goals**: Cumplir `SC-002` a `SC-008` de la spec: escritorio en reposo visible −50 % CPU/GPU y −30 % RAM; reproducción con letras/inmersivo ≥95 % de fotogramas en 16,7 ms y −30 % CPU/GPU, −20 % RAM; móvil en segundo plano pausado −70 % CPU/GPU sin fotogramas; móvil reproduciendo con letras/scroll ≥95 % de fotogramas en 16,7 ms y −30 % CPU/GPU, −20 % RAM; lista de 2 000 pistas −25 % RAM y memoria acotada; tareas simultáneas con 95 % de interacciones ≤100 ms; sesión de 4 h con crecimiento de memoria ≤10 % y apertura sin aumento.

**Constraints**: La apariencia y la calidad visible deben permanecer idénticas; no se permite bajar dinámicamente la calidad de efectos visibles en equipos de bajos recursos. La reproducción y las descargas deben continuar en segundo plano; no se introduce telemetría, panel visible de diagnóstico, cuentas ni llamadas a servicios nuevos. Las mediciones y evidencias son locales; cuando TinyDroid/emulador no permita medir una métrica (GPU, pantalla apagada o audio en segundo plano real), se registra la limitación. No se cambian rutas, contratos HTTP, columnas, esquema ni pipeline de release.

**Scale/Scope**: 4 historias de usuario (P1/P1/P2/P2), 11 casos límite, 16 requisitos funcionales y 10 criterios de éxito; biblioteca de referencia ≥2 000 pistas (la base local actual tiene ~2 400), cola y listas de hasta miles de elementos, 9 temas móviles y Apple de escritorio, 17 paquetes Go y toda la superficie de vistas del frontend.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Evaluación | Estado |
|-----------|------------|--------|
| I. Local-first y privacidad por defecto | Sin red, cuentas, telemetría ni cambios de esquema; las mediciones viven en archivos locales de evidencia y no salen del equipo. | PASS |
| II. Escritorio primero, Android aislado | El diseño separa señales de escritorio (ventana Wails) y móvil (eventos Android existentes) y mantiene el aislamiento de plataforma; los cambios compartidos se documentan y prueban por plataforma. | PASS |
| III. Simplicidad y arquitectura existente | Se reutilizan stores externos, componentes, Playwright, Bun test, Wails y SQLite; sin librerías nuevas ni refactors fuera del alcance. El único módulo nuevo es un scheduler/estado de actividad y un hook de ventana de lista. | PASS |
| IV. Pruebas proporcionales y evidencia real | Cada optimización lleva prueba unitaria o E2E y medición local antes/después; las limitaciones de TinyDroid/emulador se registran sin declarar métricas no observadas. | PASS |
| V. Una sola versión y releases acotados | No se modifica `stampversion`, versiones, workflows de release ni assets publicados; la feature se valida localmente y no publica por sí sola. | PASS |
| VI. Producto en español, UI minimalista y accesible | Sin cambios de textos ni UI visible; se conservan temas, contraste, foco, teclado, lectores de pantalla y `prefers-reduced-motion`; no se añade panel de diagnóstico. | PASS |

Resultado: **sin violaciones**. No hay complejidad adicional que justificar ni enmienda de constitución. La comprobación se repite tras el diseño (ver `Post-Design Constitution Check`).

## Project Structure

### Documentation (this feature)

```text
specs/007-optimizacion-recursos-desktop-movil/
├── plan.md              # Este archivo
├── research.md          # Decisiones técnicas de Phase 0
├── data-model.md        # Entidades y reglas de medición/actividad
├── contracts/
│   ├── performance-contract.md   # Escenarios, métricas y presupuestos
│   ├── runtime-lifecycle-contract.md # Actividad, visibilidad y reanudación
│   └── rendering-contract.md     # Fidelidad visible, listas y recursos
├── quickstart.md        # Guía ejecutable de validación
├── evidence/            # Mediciones locales antes/después (se crea al validar)
├── screenshots/         # Línea base y resultado final (T005, T046)
├── checklists/          # Validación de requisitos de la spec
└── tasks.md             # Se genera después con /speckit-tasks
```

### Source Code (repository root)

```text
frontend/src/
├── lib/
│   ├── activity.ts                  # Estado de actividad/ciclo de vida (nuevo)
│   ├── activity.test.ts
│   ├── frameScheduler.ts            # Scheduler rAF compartido (nuevo)
│   ├── frameScheduler.test.ts
│   ├── useWindowedList.ts           # Ventana ligera para listas largas (nuevo)
│   ├── useWindowedList.test.tsx
│   ├── coverCache.ts                # Caché acotada de portada procesada (nuevo)
│   ├── coverCache.test.ts
│   ├── coverArt.ts                  # Reutiliza/limita processCover
│   └── artwork.ts
├── stores/
│   ├── playerStore.ts               # Reloj y crossfade con actividad
│   ├── playerStore.test.ts
│   ├── downloadStore.ts             # Refresco diferido en segundo plano
│   ├── downloadStore.test.ts
│   └── audioStore.ts                # Persistencia y grafo existentes
├── audio/engine.ts                  # Orbitador/análisis solo cuando corresponde
├── components/
│   ├── track/TrackList.tsx          # Ventana en listas largas, misma UX/ARIA
│   ├── track/TrackRow.tsx           # Menos suscripciones por fila
│   ├── ui/WavyProgress.tsx          # Scheduler compartido y pausa visible
│   ├── ui/Cover.tsx                 # Carga diferida/decodificación acotada
│   └── lyrics/LyricsView.tsx        # Scroll con scheduler y limpieza
├── features/
│   ├── immersive/AmbientBackdrop.tsx # Contexto GL y scheduler acotado
│   ├── immersive/useCoverPulse.ts    # Pulso con scheduler/actividad
│   ├── settings/AudioPanel.tsx      # Espectro/radar sin bucles ocultos
│   ├── mobile/MobileTrackList.tsx   # Ventana ligera móvil
│   └── mobile/MobileQueuePane.tsx   # Lista de cola acotada si es larga
├── styles/index.css                  # Contención sin cambio visual
└── styles/mobile.css                 # Reglas móviles equivalentes

frontend/e2e/
├── performance.spec.ts               # Escenarios deterministas y presupuesto blando
└── mobile-perf.spec.ts               # Se amplía el probe existente

frontend/scripts/
├── perf-scenarios.ts                 # Guion de escenarios vía CDP (nuevo)
├── perf-report-schema.ts             # Esquema/validador del informe local (nuevo)
├── perf-report-schema.test.ts        # Pruebas del validador (nuevo)
├── perf-budget.ts                    # Comparador de presupuestos y paridad (nuevo)
└── perf-budget.test.ts               # Pruebas del comparador (nuevo)

scripts/perf/
├── measure-windows.ps1               # Contadores + app de escritorio (nuevo)
└── measure-mobile.ps1                # ADB + TinyDroid/emulador (nuevo)

internal/app/
├── app.go                            # Ciclo de vida/eventos de ventana si aplica
├── playback_recording.go             # Caché de sesión acotada
├── downloads.go                      # Lista/refresco sin trabajo por evento
└── *_test.go                         # Pruebas de caché y coalescencia

internal/downloads/
├── manager.go                        # Emisión de progreso coalescida
└── *_test.go

main.go                               # Evento window:visibility para escritorio

build/android/app/src/main/java/com/wails/app/
├── MainActivity.java                 # onTrimMemory/onLowMemory -> evento
└── WailsBridge.java                  # Forward de memoria sin cambiar audio

docs/
├── ARCHITECTURE.md                   # Actividad, scheduler, límites y vida útil
├── TESTING.md                        # Pruebas y evidencia antes/después
├── ANDROID.md                        # Ciclo de vida y límites TinyDroid
└── DECISIONS.md                      # ADR de presupuesto de recursos
```

**Structure Decision**: Se mantiene la estructura real del proyecto (frontend React en `frontend/src`, backend Go en `internal/` y `main.go`, Android nativo en `build/android/`). La coordinación de rendimiento vive en el frontend como módulos pequeños y testeables (`activity.ts`, `frameScheduler.ts`, `useWindowedList.ts`), reutilizando los stores y componentes existentes; el backend solo acota cachés y coalesce eventos donde ya existen; la medición local se añade como scripts PowerShell + guion Playwright/Bun sin dependencias nuevas y con salida local.

## Design

### 1. Estado de actividad y scheduler único

- Crear `frontend/src/lib/activity.ts`, un store externo ligero (sin re-render global) que combine:
  - Page Visibility (`visibilitychange`, `pagehide`) como base universal;
  - un evento nativo de escritorio emitido desde `main.go` (`window:visibility` con `{visible, minimised, focused}`) usando los callbacks de ventana de Wails 3, para detectar minimizado/oculto que no siempre refleja `document.hidden`;
  - los eventos Android ya existentes `android:ForegroundChanged`, `android:ScreenLocked`/`android:ScreenUnlocked`, y un nuevo `android:MemoryPressure` emitido desde `onTrimMemory`/`onLowMemory` de `MainActivity` a través de `WailsBridge`;
  - la preferencia `prefers-reduced-motion`.
  El store deriva un estado de atención (`foreground`, `screenOn`, `reducedMotion`, `memoryPressure`) y notifica solo transiciones; los eventos desconocidos nunca lanzan ni vacían el estado.
- Crear `frontend/src/lib/frameScheduler.ts`: un único `requestAnimationFrame` con suscriptores identificados, categorías de cadencia (reloj/letras, fondo ambiental ~30 fps, pulso de portada, espectro ~30 fps) y pausa por motivos (`hidden`, `minimised`, `background`, `locked`, `reduced-motion`, `paused`). El bucle solo existe mientras haya suscriptores activos y la app esté visible/despierta; al pausar cancela el frame y al reanudar ejecuta una sincronización inmediata y un redibujado. Los bucles de audio críticos (crossfade, órbita espacial) no dependen del rAF visual y usan `timeupdate`/temporizadores propios cuando la UI está oculta.
- Unificar en `activity.ts` la señal que ya consume `downloadStore` para Android y `visibilitychange`, sin romper el contrato existente de `window.__stefaniDownloadsForeground` ni los payloads objeto de los eventos.

### 2. Render visible sin degradar la apariencia

- `frontend/src/stores/playerStore.ts`: el reloj de reproducción se suscribe al scheduler; mientras hay reproducción y la app está visible sigue publicando cada frame como hoy. Oculto/minimizado se cancela el rAF del reloj y el crossfade se mantiene por `timeupdate`/temporizador de baja frecuencia; al volver se publica la posición real de inmediato. `stopFrames` cancela también cualquier suscriptor del scheduler.
- `frontend/src/components/ui/WavyProgress.tsx`: deja de crear su propio rAF; usa el scheduler compartido con la misma forma de onda y la misma apariencia; no actualiza el atributo `d` si el ancho, el borde o la fase no cambian; se detiene con pausa/oculto/movimiento reducido.
- `frontend/src/features/immersive/AmbientBackdrop.tsx`: conserva el límite actual de resolución `768×432`, textura 64×64 y ~30 fps; `active` incluye reproducción y primer plano, `kick()` no agenda frames estando oculto y el contexto WebGL se libera al desmontar; se integra al scheduler para que no compita con otros bucles.
- `frontend/src/features/immersive/useCoverPulse.ts`: mantiene el muestreo cada ~30 ms y la animación existente, pero lo ejecuta con el scheduler y se detiene con pausa/oculto/movimiento reducido; no crea un rAF propio.
- `frontend/src/features/settings/AudioPanel.tsx`: el espectro deja de reservar un frame nuevo cada vez que `document.hidden` es verdadero; solo se actualiza si el panel está intersectando, la app visible y hay reproducción; reutiliza `Uint8Array`/barras y calcula las bandas logarítmicas al cambiar la frecuencia de muestreo, no en cada frame. `SpatialRadar` se detiene si el panel no está visible o no hay audio espacial activo.
- `frontend/src/components/lyrics/LyricsView.tsx`: la animación de scroll usa el scheduler; mide geometría solo al cambiar de línea o tamaño, no en cada paso, y conserva la accesibilidad y la reducción de movimiento.
- `frontend/src/audio/engine.ts`: el temporizador de órbita espacial se mantiene solo cuando hay audio espacial reproduciendo (en primer o segundo plano, porque es audio crítico); se revisan los temporizadores/análisis sin consumidores para no dejar intervalos vivos al cerrar paneles o pausar. No se cambia el grafo ni el sonido.
- `frontend/src/styles/index.css` y `mobile.css`: se añaden `contain`/`content-visibility` solo donde no cambie el dibujo visible (filas fuera de pantalla, secciones no visibles) y se evita `backdrop-filter` adicional; no se introduce ninguna reducción dinámica de calidad ni cambio de tema.

### 3. Listas, imágenes y memoria acotada

- `frontend/src/lib/useWindowedList.ts`: hook ligero sin dependencias para listas largas. Por debajo del umbral (120 filas) se renderiza el DOM completo actual para conservar comportamiento y pruebas; por encima, renderiza una ventana con overscan de 8–10 filas, medidor de altura compatible con filas fijas/medidas, espaciadores superior/inferior y desplazamiento al índice activo. Mantiene el orden, los roles de lista, `aria-setsize`/`aria-posinset`, foco de teclado y acciones por fila; si una fila enfocada sale de la ventana, se conserva el foco o se restaura al volver.
- Aplicar el hook en `frontend/src/components/track/TrackList.tsx` (biblioteca, favoritos, colecciones y listas) y en `frontend/src/features/mobile/MobileTrackList.tsx`; en `QueuePanel`/`MobileQueuePane` y `DownloadsView` solo si la cola/lista puede superar el umbral, sin cambiar su orden ni acciones. `TrackRow` y la fila móvil se memoizan con props estables y selectores de store acotados para que el cambio de pista no recalcule cientos de filas.
- `Cover`/`MediaCard` conservan `loading="lazy"` y añaden `decoding="async"`; las imágenes fuera de la ventana no existen en el DOM. `frontend/src/lib/coverCache.ts` limita el `CoverArt` procesado (clave por URL/tamaño, máximo 16 entradas) y se vacía con presión de memoria; se revocan object URLs temporales y se liberan referencias al desmontar inmersivo/panel. No se cachean imágenes en memoria sin límite.
- El CSS existente `content-visibility` de filas de escritorio se conserva como respaldo para listas medianas; en móvil se aplica el mismo criterio de contención sin cambiar el layout.

### 4. Backend y ciclos de vida nativos

- **Sesión de reproducción (`internal/app/playback_recording.go`)**: `recordings` es hoy un `sync.Map` que crece con cada pista reproducida en la sesión. Se acota con una política de entrada máxima (256) y evicción de entradas ya resueltas, manteniendo la deduplicación en vuelo y la corrección de `ResolvePlaybackStream`; pruebas de concurrencia y de que la pista actual nunca pierde su entrada.
- **Descargas y eventos**: `downloads:changed` se emite por progreso de cada pista; `downloadStore` programa un refresco cada 250 ms y `App.Downloads()` llama a `Reconcile` en cada refresco, recorriendo y haciendo `stat` de todas las descargas completadas. Se coalescen las notificaciones de progreso en `internal/downloads/manager.go`/`internal/app/downloads.go`, se evita el `Reconcile` completo en cada evento de progreso (se mantiene en arranque, apertura explícita y reconciliación periódica acotada) y, con la app oculta, el frontend marca sucio sin consultar hasta volver a primer plano. No se pierde el estado ni la cancelación/reintento.
- **Escritorio (`main.go`)**: se emite `window:visibility` con los cambios de visibilidad/minimizado/foco de la ventana; si la API de eventos de Wails 3 no expone algún cambio, se mantiene Page Visibility como respaldo y se comprueba en la prueba nativa; no se cambian los flags de GPU por hardware ni `STEFANI_SOFTWARE_WEBVIEW`.
- **Android**: no se llama a `webView.onPause()` mientras haya reproducción (la actividad ya lo evita para no cortar el audio); el nuevo `android:MemoryPressure` desencadena la limpieza de cachés no esenciales; el servicio `PlaybackService` y la sesión multimedia no se modifican. `pauseFeaturesForBackground` sigue apagando sensores/linterna como hoy; los bucles visuales se suspenden por el evento de actividad, no por destruir el WebView.

### 5. Medición local y presupuesto de recursos

- **Arnés de escritorio**: `scripts/perf/measure-windows.ps1` prepara un `STEFANI_HOME` aislado con una copia de la base actual (sin tocar la base real), arranca el binario de escritorio con `STEFANI_DEBUG_WEBVIEW=1` (puerto CDP ya existente, solo opt-in local), muestrea el árbol de procesos con contadores de Windows (CPU, working set/private bytes y GPU Engine cuando exista) y ejecuta `frontend/scripts/perf-scenarios.ts` con Playwright/Bun conectado por CDP. Los escenarios son los de `contracts/performance-contract.md`: reposo visible, minimizado/bandeja, reproducción con letras/inmersivo, lista de 2 000 pistas, tareas simultáneas y sesión larga. Guarda JSON locales con el esquema de `data-model.md` y un resumen en `specs/007-optimizacion-recursos-desktop-movil/validation.md`; se ejecuta igual antes y después.
- **Arnés móvil**: `scripts/perf/measure-mobile.ps1` usa `adb` sobre TinyDroid o el emulador para CPU/RAM (`dumpsys`, `top`) y señales de ciclo de vida; el rendimiento de scroll/fotogramas se mide con el probe Playwright móvil existente y uno nuevo determinista. No se finge una medición de GPU ni de audio en pantalla apagada si TinyDroid no la permite: se registra como limitación y se cubre con pruebas de contrato/eventos y con la documentación ya existente de `docs/ANDROID.md`.
- **Pruebas deterministas para CI**: unitarias de `activity.ts`, `frameScheduler.ts`, `useWindowedList.ts`, `coverCache.ts`, stores y AudioPanel; Go de límites de caché y coalescencia; E2E de visibilidad, no-frames-oculta, scroll de lista grande y apertura de inmersivo con métricas de DOM/heap y umbrales holgados para no depender del runner. Las mediciones porcentuales reales se validan localmente en hardware de referencia antes de cerrar.

### 6. Verificación, paridad y documentación

- Capturar la línea base **antes** de tocar código de rendimiento y repetir el mismo arnés/datos al final; si un objetivo no se cumple por una limitación técnica demostrada, conservar la función y documentar la desviación sin declarar el objetivo como verificado (FR-015).
- Matriz de paridad en `data-model.md`/`contracts/` y regresión con todas las suites existentes: Go, frontend (`bun run test`), typecheck/build, E2E completo, `go test ./cmd/stampversion -count=1`, Gradle Android y revisión visual antes/después en escritorio y móvil.
- Actualizar `docs/ARCHITECTURE.md` (estado de actividad, scheduler, límites de listas/cachés y eventos), `docs/TESTING.md` (arnés, comandos y evidencia), `docs/ANDROID.md` (señal de memoria y límites de TinyDroid) y `docs/DECISIONS.md` (ADR de presupuesto de recursos y política de no degradación visible). No se toca el pipeline de release ni se añade telemetría.

## Complexity Tracking

No hay violaciones de la constitución que justificar. La feature no añade dependencias, no cambia el esquema de datos ni crea servicios nuevos; los módulos nuevos (`activity.ts`, `frameScheduler.ts`, `useWindowedList.ts`, `coverCache.ts`) son acotados y tienen pruebas propias.

## Post-Design Constitution Check

- **I. Local-first/privacidad**: PASS — solo métricas locales en archivos de evidencia; sin red, cuentas, telemetría ni claves.
- **II. Escritorio primero/Android aislado**: PASS — estado de actividad con señales separadas por plataforma, sin tocar `PlaybackService` ni romper el aislamiento; cambios compartidos documentados por plataforma.
- **III. Simplicidad/arquitectura existente**: PASS — reutiliza stores, componentes, Wails, SQLite, Playwright y Bun test; sin librerías nuevas.
- **IV. Pruebas proporcionales/evidencia real**: PASS — pruebas unitarias/E2E/Go para cada cambio y medición local antes/después; limitaciones de TinyDroid registradas.
- **V. Una sola versión/releases**: PASS — sin cambios en versión, `stampversion`, workflows ni assets.
- **VI. Producto en español/UI accesible**: PASS — sin cambios de textos ni UI visible; fidelidad visual intacta, foco/teclado/ARIA/reducción de movimiento conservados; sin panel de diagnóstico visible.

Sin infracciones; el diseño puede pasar a `/speckit-tasks`.
