# Contract: performance measurement and resource budgets

## Propósito

Definir cómo se mide, registra y acepta la reducción de CPU, GPU y RAM de la feature 007, de modo que cualquier resultado pueda repetirse y auditarse sin telemetría ni servicios externos. Los datos del usuario no se envían a la red; las evidencias se guardan en `specs/007-optimizacion-recursos-desktop-movil/evidence/` y se resumen en `validation.md`.

## Entorno y datos de referencia

| Elemento | Regla |
|----------|-------|
| Escritorio | Windows de referencia con la app Wails/WebView2 real; perfil aislado `STEFANI_HOME` con una copia de la base actual (no se modifica la base original). |
| Móvil | TinyDroid o emulador Android conectado por `adb`, con la app arm64 instalada; sin dispositivo físico según la clarificación de la spec. |
| Datos de biblioteca | `library-copy` para escenarios de biblioteca/navegación; `stress-2000` con una lista sintética de al menos 2 000 pistas para el escenario de lista grande; `demo` para escenarios offline deterministas. |
| Fases | `baseline` antes de cambiar código de rendimiento y `after` al finalizar, con el mismo equipo, datos, escenario y versión de sistema. |
| Calentamiento | Al menos 10 s o una interacción completa antes de muestrear; se registra en el escenario y no cuenta para el presupuesto. |
| Duración mínima | 30 s por escenario pasivo/activo; 4 h para `long-session`; para `concurrent` al menos 60 s con tareas reales o simuladas de forma determinista. |

## Definiciones de métricas

- **cpuPercent**: porcentaje medio de CPU del árbol de procesos de la app durante la ventana de muestreo, tomado de contadores del sistema operativo; no incluye procesos ajenos.
- **gpuPercent**: porcentaje medio de actividad GPU del proceso/árbol de la app cuando el sistema expone contadores; si no existe el contador se registra `null` y la limitación, nunca se inventa.
- **ramWorkingSetBytes**: working set/residente del árbol de procesos, muestreado al inicio y al final de la ventana y promediado; se informa también `ramPrivateBytes` cuando esté disponible.
- **frameP95Ms**: percentil 95 de los intervalos entre fotogramas del bucle de animación de la interfaz durante la ventana; `≥95 %` de los fotogramas dentro de 16,7 ms equivale a `frameP95Ms ≤ 16,7`.
- **interactionP95Ms**: percentil 95 del tiempo entre una interacción del usuario y el siguiente pintado/confirmación visible; debe ser ≤100 ms en el escenario concurrente.
- **memoryGrowthPercent**: crecimiento porcentual de RAM sobre el nivel estabilizado tras calentamiento y diez ciclos o 4 h de sesión.
- **startupMs**: tiempo desde el lanzamiento hasta la interfaz utilizable/visible; no debe superar la línea base.

## Escenarios obligatorios

| ID | Plataforma | Estado | Acciones representativas | Presupuesto principal |
|----|------------|--------|--------------------------|-----------------------|
| `desktop-idle-visible` | desktop | `idle` | Inicio visible, sin reproducción, descargas ni tareas; interfaz estática | CPU −50 %, GPU −50 %, RAM −30 %, sin dibujo/animación continua |
| `desktop-hidden` | desktop | `hidden` | Ventana minimizada o en bandeja sin reproducción; restaurar | CPU/GPU bajan al nivel de reposo; estado intacto al volver |
| `desktop-playing-lyrics` | desktop | `playing` | Pista con letra sincronizada, inmersivo, tema activo y efectos; scroll de letra | ≥95 % fotogramas ≤16,7 ms; CPU/GPU −30 %, RAM −20 % |
| `desktop-library-scroll` | desktop | `navigating` | Lista `stress-2000` de arriba abajo y diez ciclos de navegación | ≥95 % fotogramas ≤16,7 ms; RAM −25 %; crecimiento ≤10 % |
| `desktop-concurrent` | desktop | `concurrent` | Descarga de lista + letras + IA + reproducción + scroll | `interactionP95` ≤100 ms; sin corte de audio; tareas con progreso/cancelación |
| `desktop-long-session` | desktop | `long-session` | 4 h de reproducción, navegación, cambios de tema y descargas | Crecimiento de RAM ≤10 % sobre nivel estabilizado; sin degradación ni cierres |
| `mobile-idle-background` | mobile | `background-paused` | Reproducción pausada, app en segundo plano/pantalla apagada | CPU/GPU −70 %; sin fotogramas; estado intacto al volver |
| `mobile-background-playing` | mobile | `background-playing` | Audio activo en segundo plano/pantalla apagada; restaurar | Audio continuo sin cortes; trabajo no relacionado reducido; limitaciones de TinyDroid documentadas |
| `mobile-playing-lyrics` | mobile | `playing` | Reproducción con letra, tema activo y scroll en shell móvil | ≥95 % fotogramas ≤16,7 ms cuando se mida; CPU/GPU −30 %, RAM −20 % |
| `mobile-library-scroll` | mobile | `navigating` | Lista de 2 000 pistas en shell móvil/TinyDroid; scroll | ≥95 % fotogramas ≤16,7 ms cuando se mida; RAM −25 %; memoria acotada |
| `mobile-concurrent` | mobile | `concurrent` | Descarga/letras/IA + reproducción + scroll | Interacciones ≤100 ms; audio continuo; tareas conservadas |
| `startup` | desktop/mobile | `idle` | Apertura en frío hasta interfaz usable | `startupMs` no supera la línea base |

## Criterios de aceptación

1. Cada `SC-002` a `SC-010` de la spec tiene al menos una fila de presupuesto con estado `met`, `not-met` o `not-measurable`; `not-measurable` no cuenta como cumplido y debe incluir limitación.
2. Todos los escenarios se ejecutan en fase `baseline` y `after` con el mismo `environment`/`dataset`; los informes usan el esquema de `data-model.md`.
3. Las pruebas deterministas de CI (`bun run test`, `go test`, E2E con umbrales holgados) pasan sin depender de GPU ni de hardware real; no sustituyen la medición local de hardware.
4. La revisión de paridad visual y funcional (`contracts/rendering-contract.md`) no muestra funciones eliminadas, ocultas ni cambios visuales no intencionados.
5. Si un presupuesto no se alcanza por una limitación técnica demostrada, se conserva la función, se marca `not-met`, se documenta la desviación con evidencia y no se presenta como verificado (FR-015).

## Evidencia y reproducibilidad

- Cada informe guarda fecha, versión, entorno, dataset, comandos, muestras y limitaciones; los datos sensibles se omiten.
- Los scripts de medición son locales (`scripts/perf/measure-windows.ps1`, `scripts/perf/measure-mobile.ps1`, `frontend/scripts/perf-scenarios.ts`) y no se ejecutan en el arranque de la app ni en CI con hardware real.
- El resumen final en `validation.md` enlaza los informes y separa claramente lo medido de lo no medible (por ejemplo GPU o audio en pantalla apagada en TinyDroid).
