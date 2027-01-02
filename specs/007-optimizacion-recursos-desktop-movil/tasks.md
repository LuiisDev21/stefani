# Tasks: Optimización integral de recursos para escritorio y móvil

**Input**: Design documents from `/specs/007-optimizacion-recursos-desktop-movil/`
**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/
**Tests**: Sí. La spec exige pruebas proporcionales, medición local antes/después y evidencia reproducible (FR-014, FR-016, SC-001..SC-010); las tareas incluyen tests unitarios, de integración/E2E y de contrato.
**Organization**: Tareas agrupadas por historia de usuario para implementar y probar cada una de forma independiente.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencias de tareas incompletas)
- **[Story]**: Historia de usuario a la que pertenece la tarea (US1, US2, US3, US4); Setup, Foundational y Polish no llevan etiqueta de historia.
- Todas las descripciones incluyen rutas exactas de archivo.

## Path Conventions

- Escritorio/móvil comparten `frontend/src/`, `frontend/e2e/` y `frontend/scripts/`.
- Backend Go: `internal/`, `main.go`.
- Android nativo: `build/android/app/src/main/java/com/wails/app/`.
- Medición y evidencia: `scripts/perf/` y `specs/007-optimizacion-recursos-desktop-movil/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Preparar el arnés local de medición y la evidencia base antes de tocar código de rendimiento.

- [X] T001 Crear la estructura de evidencia local y documentar el entorno de medición (perfil aislado `STEFANI_HOME`, copia de base sin tocar la real, límites de TinyDroid/emulador) en `specs/007-optimizacion-recursos-desktop-movil/evidence/README.md`.
- [X] T002 Crear el esquema y validador TypeScript del informe local en `frontend/scripts/perf-report-schema.ts` con los campos `data-model.md` → `PerformanceScenario.id`, `PerformanceScenario.platform`, `PerformanceScenario.state`, `PerformanceScenario.dataset`, `PerformanceScenario.durationMs`, `PerformanceScenario.actions`, `PerformanceScenario.metrics`, `PerformanceScenario.environment`; `data-model.md` → `ResourceSample.scenarioId`, `ResourceSample.phase`, `ResourceSample.cpuPercent`, `ResourceSample.gpuPercent`, `ResourceSample.ramWorkingSetBytes`, `ResourceSample.ramPrivateBytes`, `ResourceSample.frameP95Ms`, `ResourceSample.frameSamples`, `ResourceSample.jsHeapBytes`, `ResourceSample.domNodes`, `ResourceSample.samples`, `ResourceSample.notes`; `data-model.md` → `PerformanceReport.feature`, `PerformanceReport.phase`, `PerformanceReport.capturedAt`, `PerformanceReport.version`, `PerformanceReport.environment`, `PerformanceReport.scenarios`, `PerformanceReport.samples`, `PerformanceReport.limitations`, `PerformanceReport.notes`; `data-model.md` → `PerformanceBudget.id`, `PerformanceBudget.scenarioId`, `PerformanceBudget.metric`, `PerformanceBudget.baselineValue`, `PerformanceBudget.targetReductionPercent`, `PerformanceBudget.maxValue`, `PerformanceBudget.status`, `PerformanceBudget.evidence`; `data-model.md` → `FunctionalParityItem.feature`, `FunctionalParityItem.platforms`, `FunctionalParityItem.evidence`, `FunctionalParityItem.status`; rechazar valores negativos, enums inválidos y `gpuPercent` nulo sin limitación registrada. La validación debe exigir: `PerformanceScenario.id` único dentro de `scenarios`; `PerformanceScenario.durationMs > 0`; `ResourceSample.samples >= 1`; que `ResourceSample.scenarioId` exista en `scenarios`; `phase` en `baseline|after`; que las muestras comparadas compartan `dataset` y `environment`; `PerformanceBudget.targetReductionPercent` entre 0 y 100; `PerformanceBudget.status=met` solo con muestra `after` válida y comparable (`not-met` exige evidencia; `not-measurable` exige limitación registrada); `gpuPercent` nulo solo si `limitations` contiene una entrada; y `FunctionalParityItem.feature` sin duplicados. Añadir pruebas del validador en `frontend/scripts/perf-report-schema.test.ts`.
- [X] T003 Implementar el arnés de escritorio en `scripts/perf/measure-windows.ps1` y `frontend/scripts/perf-scenarios.ts` (perfil aislado, `STEFANI_DEBUG_WEBVIEW=1`, CDP con Playwright/Bun, contadores de CPU/GPU/RAM del árbol de procesos, escenarios de `contracts/performance-contract.md` y salida JSON validada por el esquema de T002).
- [X] T004 Implementar el arnés móvil en `scripts/perf/measure-mobile.ps1` (ADB sobre TinyDroid/emulador para CPU/RAM, señales de ciclo de vida, límites documentados y salida JSON validada por T002).
- [ ] T005 Ejecutar la línea base con los arneses de T003/T004 antes de cualquier cambio de rendimiento y guardar `specs/007-optimizacion-recursos-desktop-movil/evidence/baseline-desktop.json`, `baseline-mobile.json` y el resumen inicial en `specs/007-optimizacion-recursos-desktop-movil/validation.md`; registrar cualquier métrica no observable como limitación. Además, guardar capturas de línea base de escritorio y móvil en `specs/007-optimizacion-recursos-desktop-movil/screenshots/baseline-desktop/` y `specs/007-optimizacion-recursos-desktop-movil/screenshots/baseline-mobile/` (Inicio, biblioteca/lista, reproducción, letras/inmersivo, ajustes y descargas), usando el mismo perfil aislado y `library-copy` de la medición.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Estado de actividad único, scheduler compartido y señales nativas de las que dependen todas las historias.

**⚠️ CRITICAL**: Ninguna historia de usuario puede empezar hasta completar esta fase.

- [X] T006 Implementar `frontend/src/lib/activity.ts` y sus pruebas en `frontend/src/lib/activity.test.ts` para `ActivityState` con `data-model.md` → `ActivityState.foreground`, `ActivityState.screenOn`, `ActivityState.reducedMotion`, `ActivityState.memoryPressure`, `ActivityState.source`, `ActivityState.updatedAt`; combinar Page Visibility, `window:visibility`, eventos Android existentes, `prefers-reduced-motion` y `android:MemoryPressure`, ignorar eventos desconocidos/duplicados y exponer suscripciones selectivas sin re-render global.
- [X] T007 Implementar el scheduler compartido en `frontend/src/lib/frameScheduler.ts` y sus pruebas en `frontend/src/lib/frameScheduler.test.ts` (un solo `requestAnimationFrame`, suscriptores con categoría/cadencia, pausa por `canAnimate`, cancelación real oculto, reanudación con sincronización y frame único para dibujado estático).
- [X] T008 Emitir `window:visibility` con `{visible, minimised, focused}` desde `main.go` usando los callbacks de ventana de Wails 3 y cubrir el fallback a Page Visibility en `main_test.go`.
- [X] T009 Añadir `android:MemoryPressure` desde `onTrimMemory`/`onLowMemory` de `build/android/app/src/main/java/com/wails/app/MainActivity.java` a través de `build/android/app/src/main/java/com/wails/app/WailsBridge.java`, conservando los eventos Android existentes y sin tocar `PlaybackService` ni pausar el WebView durante reproducción; verificar compilación con Gradle.

**Checkpoint**: Actividad, scheduler y señales nativas listos; las historias pueden comenzar en orden de prioridad.

---

## Phase 3: User Story 1 - Consumo mínimo en reposo y en segundo plano (Priority: P1) 🎯 MVP

**Goal**: La app deja de trabajar cuando está visible sin cambios, minimizada, en segundo plano o con pantalla apagada, y vuelve sincronizada sin perder audio, descargas ni estado.

**Independent Test**: Abrir escritorio en Inicio sin reproducción, minimizar/enviar a bandeja y restaurar; en móvil simular segundo plano/pausa y pantalla bloqueada; comprobar con unitarias/E2E que no hay frames visuales ocultos, que el reloj se resincroniza y que audio/descargas conservan su estado.

### Tests for User Story 1

- [X] T010 [P] [US1] Añadir pruebas de actividad del reproductor en `frontend/src/stores/playerStore.test.ts` (oculto detiene el rAF visual, crossfade sigue por `timeupdate`, al volver publica la posición real y mantiene la reproducción).
- [X] T011 [P] [US1] Cubrir la suspensión visual de `WavyProgress` y `LyricsView` en `frontend/src/components/ui/WavyProgress.test.tsx` y `frontend/src/components/lyrics/LyricsView.test.tsx` (sin frames ocultos, sin rAF tras cleanup, reanudación correcta).
- [X] T012 [P] [US1] Cubrir `AmbientBackdrop` y `useCoverPulse` en `frontend/src/features/immersive/AmbientBackdrop.test.tsx` y `frontend/src/features/immersive/useCoverPulse.test.ts` (contexto GL/listeners liberados, sin rAF oculto, misma animación al volver).
- [X] T013 [P] [US1] Cubrir `AudioPanel` oculto en `frontend/src/features/settings/AudioPanel.test.tsx` (espectro y radar sin frames en `document.hidden`/no visible ni al desmontar).
- [X] T014 [P] [US1] Cubrir el refresco diferido de descargas en `frontend/src/stores/downloadStore.test.ts` (sin consultas al backend en segundo plano, refresco al volver, contrato `window.__stefaniDownloadsForeground` intacto).

### Implementation for User Story 1

- [X] T015 [US1] Integrar actividad/scheduler en `frontend/src/stores/playerStore.ts`: detener el rAF del reloj cuando `canPublishClock` es falso, conservar crossfade con `timeupdate`/temporizador de audio y sincronizar al reanudar.
- [X] T016 [P] [US1] Integrar la pausa de actividad en `frontend/src/components/ui/WavyProgress.tsx` y `frontend/src/components/lyrics/LyricsView.tsx` (cancelar animaciones y limpiar listeners/temporizadores ocultos o desmontados).
- [X] T017 [P] [US1] Integrar la pausa de actividad en `frontend/src/features/immersive/AmbientBackdrop.tsx` y `frontend/src/features/immersive/useCoverPulse.ts` (sin `kick()` oculto, sin rAF propio, liberación de GL/listeners, animación intacta al reanudar).
- [X] T018 [P] [US1] Integrar la pausa de actividad en `frontend/src/features/settings/AudioPanel.tsx` (no reservar frames ocultos, radar solo con panel visible y audio espacial activo).
- [X] T019 [US1] Integrar `activity.ts` en `frontend/src/stores/downloadStore.ts`: marcar sucio y no consultar mientras `shouldRefreshUi` es falso, refrescar al volver a primer plano y conservar el estado de la cola.
- [X] T020 [US1] Añadir los escenarios E2E de ciclo de vida y reposo en `frontend/e2e/performance.spec.ts` y ampliar `frontend/e2e/mobile-perf.spec.ts` (visibilidad/minimizado simulado, eventos Android `ForegroundChanged`/`ScreenLocked`, ausencia de trabajo visual oculto, restauración de estado).

**Checkpoint**: US1 funciona y se prueba de forma independiente; el MVP de optimización de reposo/segundo plano queda listo.

---

## Phase 4: User Story 2 - Reproducción, letras y navegación fluidas sin perder la experiencia (Priority: P1)

**Goal**: La reproducción con letras, inmersivo, temas y navegación se mantiene igual de fluida y fiel mientras los bucles visibles comparten scheduler y reducen trabajo interno.

**Independent Test**: Reproducir una pista con letra/inmersivo/efectos en escritorio y shell móvil, recorrer Inicio/Biblioteca/Listas/Ajustes y comprobar fluidez, sincronización, apariencia y ausencia de trabajo redundante con las pruebas unitarias/E2E nuevas.

### Tests for User Story 2

- [X] T021 [P] [US2] Añadir pruebas de `audioEngine` en `frontend/src/audio/engine.test.ts` (orbitador activo solo con espacial/audio, sin intervalos huérfanos al pausar/desactivar, reproducción/crossfade intactos).
- [X] T022 [P] [US2] Añadir pruebas de reutilización de buffers y cadencia en `frontend/src/features/settings/AudioPanel.test.tsx` (sin asignaciones por frame, bandas recalculadas solo al cambiar sample rate/tamaño).
- [X] T023 [P] [US2] Añadir E2E de reproducción con letra/inmersivo y navegación en `frontend/e2e/performance.spec.ts` y `frontend/e2e/mobile-perf.spec.ts` (frames, DOM/heap acotados, sincronía de letra y ausencia de errores de página).

### Implementation for User Story 2

- [X] T024 [US2] Revisar y optimizar `frontend/src/audio/engine.ts`: temporizador de órbita solo mientras el audio espacial está activo, sin intervalos vivos sin consumidor y con presupuesto de audio intacto.
- [X] T025 [P] [US2] Mover el espectro/radar de `frontend/src/features/settings/AudioPanel.tsx` al scheduler compartido, reutilizar `Uint8Array`/bandas y evitar cálculos por frame cuando no cambian; mismo dibujo visible.
- [X] T026 [P] [US2] Optimizar `frontend/src/components/lyrics/LyricsView.tsx`: medir geometría solo al cambiar línea/ventana y ejecutar el scroll con el scheduler, conservando accesibilidad y `prefers-reduced-motion`.
- [X] T027 [P] [US2] Optimizar `frontend/src/features/immersive/AmbientBackdrop.tsx` y `frontend/src/features/immersive/useCoverPulse.ts`: compartir cadencia/scheduler, evitar redibujados sin cambios y mantener resolución, textura y efecto idénticos.
- [X] T028 [P] [US2] Optimizar `frontend/src/components/ui/WavyProgress.tsx`: evitar actualizar el path si ancho/borde/fase no cambian y usar el scheduler compartido sin cambiar la onda visible.
- [X] T029 [P] [US2] Aplicar contención CSS visualmente inocua en `frontend/src/styles/index.css` y `frontend/src/styles/mobile.css` para secciones fuera de pantalla y filas medianas, sin alterar medidas, colores, scroll ni accesibilidad.
- [X] T030 [US2] Añadir la verificación de fidelidad visible (comparación de tokens/estilos y capturas de reproducción/letras/inmersivo) en `frontend/e2e/performance.spec.ts` y `specs/007-optimizacion-recursos-desktop-movil/contracts/rendering-contract.md` como referencia de aceptación.

**Checkpoint**: US2 mantiene la experiencia visual/auditiva y reduce trabajo visible redundante; se prueba con las suites de reproducción y navegación.

---

## Phase 5: User Story 3 - Bibliotecas grandes y tareas simultáneas sin picos de memoria (Priority: P2)

**Goal**: Las listas de miles de pistas y las tareas concurrentes mantienen la interfaz fluida, la memoria acotada y las funciones completas.

**Independent Test**: Abrir una lista de 2 000 pistas y recorrerla/deplazarse; iniciar descarga/letras/IA mientras se reproduce y se navega; comprobar acciones en la última fila, DOM/heap acotados, respuesta de UI y continuidad de tareas.

### Tests for User Story 3

- [X] T031 [P] [US3] Añadir pruebas de ventana de lista en `frontend/src/lib/useWindowedList.test.tsx` (umbral 120, overscan, scroll al final, índice real, foco/ARIA, filtros y cambio de tamaño).
- [X] T032 [P] [US3] Añadir pruebas de listas largas y acciones en `frontend/src/components/track/TrackList.test.tsx`, `frontend/src/features/mobile/MobileTrackList.test.tsx`, `frontend/src/components/layout/QueuePanel.test.tsx`, `frontend/src/features/mobile/MobileQueuePane.test.tsx` y `frontend/src/features/downloads/DownloadsView.test.tsx` (orden, acciones de la última fila visible, DOM acotado sobre el umbral, ARIA/foco).
- [X] T033 [P] [US3] Añadir pruebas de caché acotada de portada y liberación en `frontend/src/lib/coverCache.test.ts` y `frontend/src/components/ui/Cover.test.tsx` (máximo 16, evicción, `memoryPressure`, revocación de recursos).
- [X] T034 [P] [US3] Añadir pruebas Go de cota de sesión y concurrencia en `internal/app/playback_recording_test.go` (máximo 256, entrada en vuelo protegida, pista activa conservada).
- [X] T035 [P] [US3] Añadir pruebas Go de coalescencia de progreso y refresco en `internal/downloads/manager_test.go` y `internal/app/downloads_test.go` (sin pérdida de progreso, cancelación ni reintento).
- [X] T036 [US3] Añadir E2E de lista grande y tareas simultáneas en `frontend/e2e/performance.spec.ts` y `frontend/e2e/mobile-perf.spec.ts` (2 000 pistas, nodos acotados, última fila accionable, concurrencia sin bloqueo).

### Implementation for User Story 3

- [X] T037 [US3] Implementar `frontend/src/lib/useWindowedList.ts` con umbral 120, overscan 8–10, espaciadores, índice activo, foco restaurado y contrato de accesibilidad de `contracts/rendering-contract.md`.
- [X] T038 [US3] Integrar la ventana en `frontend/src/components/track/TrackList.tsx` y `frontend/src/components/track/TrackRow.tsx`, memoizar props/suscripciones y conservar orden, cola, acciones y ARIA.
- [X] T039 [P] [US3] Integrar la ventana en `frontend/src/features/mobile/MobileTrackList.tsx` conservando objetivos táctiles, acciones y orden.
- [X] T040 [P] [US3] Aplicar ventana/contención a listas potencialmente largas en `frontend/src/components/layout/QueuePanel.tsx`, `frontend/src/features/mobile/MobileQueuePane.tsx` y `frontend/src/features/downloads/DownloadsView.tsx` sin cambiar su semántica.
- [X] T041 [US3] Implementar `frontend/src/lib/coverCache.ts` y modificar `frontend/src/lib/coverArt.ts`, `frontend/src/components/ui/Cover.tsx`, `frontend/src/components/home/MediaCard.tsx` y `frontend/src/features/immersive/ImmersiveView.tsx` para caché acotada de 16 entradas, carga diferida/decodificación y limpieza por `memoryPressure`.
- [X] T042 [P] [US3] Acotar `internal/app/playback_recording.go` a 256 entradas con evicción segura y proteger la resolución en vuelo; no cambiar contratos de reproducción.
- [X] T043 [P] [US3] Coalescer progreso y evitar `Reconcile` completo por evento en `internal/downloads/manager.go` y `internal/app/downloads.go`, manteniendo progreso, cancelación, reintento y reconciliación en arranque/apertura.

**Checkpoint**: US3 entrega listas grandes y tareas simultáneas con memoria acotada y sin perder acciones.

---

## Phase 6: User Story 4 - Paridad total de funciones y evidencia reproducible en ambas plataformas (Priority: P2)

**Goal**: Demostrar que todas las funciones/temas/efectos siguen intactos y que existe evidencia local reproducible de la reducción de CPU, GPU y RAM.

**Independent Test**: Recorrer la matriz de paridad, capturar antes/después, ejecutar la medición local final y revisar que cada SC tenga estado con evidencia o limitación documentada.

### Tests for User Story 4

- [X] T044 [US4] Implementar la comparación de presupuestos y paridad en `frontend/scripts/perf-budget.ts` usando `data-model.md` → `PerformanceBudget.id`, `PerformanceBudget.scenarioId`, `PerformanceBudget.metric`, `PerformanceBudget.baselineValue`, `PerformanceBudget.targetReductionPercent`, `PerformanceBudget.maxValue`, `PerformanceBudget.status`, `PerformanceBudget.evidence` y `FunctionalParityItem.feature`, `FunctionalParityItem.platforms`, `FunctionalParityItem.evidence`, `FunctionalParityItem.status`; marcar `not-measurable` cuando falte la métrica y no contarlo como cumplido. Añadir pruebas del comparador en `frontend/scripts/perf-budget.test.ts`.
- [X] T045 [US4] Crear y auditar la matriz de paridad funcional en `specs/007-optimizacion-recursos-desktop-movil/validation.md` siguiendo `contracts/rendering-contract.md` (escritorio y móvil, temas, inmersivo, karaoke, audio, descargas, ajustes, catálogo, cuenta opcional, accesibilidad).
- [ ] T046 [US4] Capturar las pantallas finales de escritorio y móvil en `specs/007-optimizacion-recursos-desktop-movil/screenshots/after-desktop/` y `specs/007-optimizacion-recursos-desktop-movil/screenshots/after-mobile/`, compararlas contra las líneas base de T005 y revisar que no haya cambios no intencionados en temas, layout, tipografía o estados.

### Implementation for User Story 4

- [X] T047 [US4] Ejecutar la medición final local con `scripts/perf/measure-windows.ps1 -Phase after` y `scripts/perf/measure-mobile.ps1 -Phase after`, guardar `specs/007-optimizacion-recursos-desktop-movil/evidence/after-desktop.json` y `after-mobile.json`, y actualizar estados/presupuestos en `specs/007-optimizacion-recursos-desktop-movil/validation.md` con limitaciones reales de GPU/TinyDroid.
- [X] T048 [US4] Actualizar `docs/ARCHITECTURE.md` (actividad, scheduler, ventana de listas, cachés y coalescencia), `docs/TESTING.md` (arnés, pruebas y evidencia), `docs/ANDROID.md` (señal de memoria y límites TinyDroid) y `docs/DECISIONS.md` (ADR de presupuesto de recursos y fidelidad visible).
- [X] T049 [US4] Ejecutar y registrar la regresión completa en `specs/007-optimizacion-recursos-desktop-movil/validation.md`: `bun run test`, `bun run typecheck`, `bun run build`, `bun run e2e`, `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go vet ./...` y `./gradlew :app:testDebugUnitTest`.

**Checkpoint**: US4 cierra la evidencia y la paridad; cada SC tiene estado verificable o limitación explícita.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Revisión final, limpieza y consistencia de la entrega.

- [X] T050 Revisar y eliminar timers, listeners, observadores, contextos GL y bucles rAF huérfanos en `frontend/src/`, `internal/` y `build/android/app/src/main/java/com/wails/app/`; retirar cualquier script temporal de perfilado y dejar solo los arneses documentados en `scripts/perf/`.
- [X] T051 Verificar ausencia de telemetría, cuentas nuevas, dependencias añadidas, cambios de esquema SQLite o cambios de versión/release en `frontend/package.json`, `go.mod`, `internal/storage/migrations/` y `.github/workflows/`; documentar la revisión en `specs/007-optimizacion-recursos-desktop-movil/validation.md`.
- [ ] T052 Ejecutar la validación de `specs/007-optimizacion-recursos-desktop-movil/quickstart.md` de extremo a extremo, completar la tabla final de SC/limitaciones en `specs/007-optimizacion-recursos-desktop-movil/validation.md` y confirmar que no se declaró ningún objetivo no observado como verificado.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; T002 antes de T003/T004; T005 depende de T003 y T004 y debe ejecutarse antes de cualquier tarea de optimización.
- **Foundational (Phase 2)**: depende de Setup; bloquea todas las historias. T006–T008 pueden avanzar en paralelo si no comparten archivos; T009 es Android independiente.
- **User Story 1 (Phase 3)**: depende de Foundational; es el MVP.
- **User Story 2 (Phase 4)**: depende de Foundational; integra y comparte archivos con US1 (WavyProgress, LyricsView, AmbientBackdrop, useCoverPulse, AudioPanel), por lo que en la práctica se ejecuta después de US1 para evitar conflictos.
- **User Story 3 (Phase 5)**: depende de Foundational; puede ejecutarse en paralelo con US1/US2 en archivos de listas/backend, pero T040 depende de T037 y T041 de T033.
- **User Story 4 (Phase 6)**: depende de US1, US2 y US3 completas (mediciones posteriores y paridad final).
- **Polish (Phase 7)**: depende de todas las historias completas.

### User Story Dependencies

- **US1**: sin dependencia de otras historias; su prueba independiente son las unitarias de actividad y E2E de ciclo de vida.
- **US2**: puede probarse con reproducción/letras/inmersivo; requiere el scheduler/actividad de Foundational y se integra con US1.
- **US3**: puede probarse con listas de 2 000 pistas y tareas concurrentes; no requiere US2.
- **US4**: requiere las mediciones `baseline` (Setup) y `after` (tras US1–US3) y la matriz de paridad.

### Within Each User Story

- Escribir primero las pruebas listadas y comprobar que fallan antes de la implementación correspondiente.
- Implementar los módulos base antes de integrarlos en componentes/backend.
- Mantener las pruebas existentes pasando tras cada tarea.
- Completar una historia y validarla antes de pasar a la siguiente prioridad.

### Parallel Opportunities

- T002–T004 (herramientas de medición) pueden desarrollarse en paralelo una vez definido el contrato; T006–T009 (actividad, scheduler y señales nativas) son archivos distintos y pueden avanzar en paralelo.
- Dentro de US1, T010–T014 y T016–T018 tocan archivos distintos y pueden ejecutarse en paralelo tras T006/T007.
- Dentro de US3, T031–T035, T039–T040 (tras T037), T042 y T043 pueden paralelizarse.
- T048 se ejecuta después de T047 y T049 para volcar la evidencia y los resultados finales; puede prepararse un borrador de arquitectura antes, pero la versión final no es paralela a las mediciones.

---

## Parallel Example: User Story 1

```bash
# Pruebas de US1 en paralelo (archivos distintos)
bun test --isolate=modules frontend/src/stores/playerStore.test.ts
bun test --isolate=modules frontend/src/components/ui/WavyProgress.test.tsx
bun test --isolate=modules frontend/src/features/settings/AudioPanel.test.tsx
bun test --isolate=modules frontend/src/stores/downloadStore.test.ts

# Implementaciones paralelas tras T006/T007
Task: "T016 Integrar pausa en WavyProgress y LyricsView"
Task: "T017 Integrar pausa en AmbientBackdrop y useCoverPulse"
Task: "T018 Integrar pausa en AudioPanel"
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (arnés + línea base).
2. Completar Phase 2 (actividad, scheduler, señales nativas).
3. Completar Phase 3 (US1: reposo/segundo plano).
4. **STOP and VALIDATE**: ejecutar unitarias/E2E de US1 y comparar la medición local de reposo/segundo plano.
5. Continuar con US2/US3 si se quiere el alcance completo.

### Incremental Delivery

1. Setup + Foundational → línea base y coordinación de actividad listas.
2. US1 → suspensión visual en reposo/segundo plano, sin perder audio/descargas.
3. US2 → reproducción/letras/inmersivo/navegación fluidos con menos trabajo redundante.
4. US3 → listas grandes y tareas concurrentes con memoria acotada.
5. US4 → paridad auditada y evidencia local antes/después completa.
6. Polish → limpieza y validación quickstart final.

### Parallel Team Strategy

1. Un responsable completa Setup + Foundational.
2. Después: responsable A para US1, responsable B para US3 en archivos de listas/backend; US2 se integra tras US1 por archivos compartidos.
3. US4 y Polish los completa quien integra, con revisión cruzada de evidencia y paridad.

---

## Notes

- `[P]` indica archivos distintos y sin dependencia de tareas incompletas.
- Las historias se mantienen independientes en valor y prueba; los archivos compartidos entre US1/US2 se secuencian para evitar conflictos.
- Las pruebas listadas deben fallar antes de la implementación correspondiente.
- No se modifica SQLite, `stampversion`, versiones, workflows de release ni se añade telemetría.
- Las limitaciones de TinyDroid/emulador y cualquier presupuesto `not-met` deben quedar registrados en `specs/007-optimizacion-recursos-desktop-movil/validation.md`.
