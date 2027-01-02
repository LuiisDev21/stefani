# Data Model: Optimización integral de recursos para escritorio y móvil

## Alcance

Esta feature no añade tablas ni columnas a SQLite (`user_version` = 7 se mantiene), no cambia claves de `localStorage` y no crea cuentas ni almacenamiento remoto. Los modelos de este documento describen:

1. las entidades de medición y evidencia que se guardan localmente en `specs/007-optimizacion-recursos-desktop-movil/evidence/` y `validation.md`;
2. el estado de actividad en memoria que comparten los componentes del frontend;
3. las reglas de recursos acotados (listas, cachés, mapas de sesión y eventos).

## Entidades de medición y verificación

### PerformanceScenario

Representa un escenario reproducible de medición.

| Campo | Tipo | Reglas |
|-------|------|--------|
| `id` | string | Único, estable, en minúsculas con guiones (por ejemplo `desktop-idle-visible`). |
| `platform` | enum | `desktop` o `mobile`. |
| `state` | enum | `idle`, `hidden`, `background-paused`, `background-playing`, `playing`, `navigating`, `concurrent`, `long-session`. |
| `dataset` | string | Identificador del conjunto: `demo`, `library-copy` (copia aislada de la biblioteca actual), `stress-2000` (lista sintética de al menos 2 000 pistas). |
| `durationMs` | integer | > 0; duración de la ventana de muestreo, con calentamiento previo registrado. |
| `actions` | string[] | Pasos reproducibles ejecutados por el arnés; vacío solo para estados pasivos. |
| `metrics` | string[] | Métricas recogidas; al menos `cpuPercent`, `ramWorkingSetBytes` y `frameP95Ms` cuando el entorno lo permita. |
| `environment` | string | Identificador del entorno de medición (equipo, sistema, GPU/emulador y versión). |

**Validación**: `id` no se repite dentro de un informe; `platform` y `state` pertenecen a sus enums; un escenario `mobile` puede no tener `gpuPercent` si el entorno no lo expone, pero la ausencia se registra en `limitations`.

### ResourceSample

Muestra puntual o agregada de un escenario.

| Campo | Tipo | Reglas |
|-------|------|--------|
| `scenarioId` | string | Debe existir en el informe padre. |
| `phase` | enum | `baseline` o `after`. |
| `cpuPercent` | number | ≥ 0; porcentaje medio del periodo de muestreo. |
| `gpuPercent` | number \| null | ≥ 0; `null` solo si el entorno no expone el contador y se documenta. |
| `ramWorkingSetBytes` | integer | ≥ 0; working set del proceso/árbol de procesos. |
| `ramPrivateBytes` | integer \| null | ≥ 0; opcional, útil para distinguir memoria compartida. |
| `frameP95Ms` | number \| null | ≥ 0; percentil 95 del intervalo entre fotogramas, cuando se mide. |
| `frameSamples` | integer | ≥ 0; número de intervalos observados. |
| `jsHeapBytes` | integer \| null | ≥ 0; opcional en perfiles web/WebView. |
| `domNodes` | integer \| null | ≥ 0; opcional, útil para listas grandes. |
| `samples` | integer | ≥ 1; número de muestras agregadas. |
| `notes` | string | Observaciones; nunca tokens, cookies, URLs firmadas ni datos personales. |

**Validación**: los porcentajes y bytes no pueden ser negativos; `gpuPercent` nulo implica una entrada en `limitations`; los valores se comparan solo entre fases medidas con el mismo `dataset` y `environment` (SC-001).

### PerformanceBudget

Objetivo mínimo por escenario y métrica, derivado de `spec.md` (SC-002 a SC-010).

| Campo | Tipo | Reglas |
|-------|------|--------|
| `id` | string | Corresponde a `SC-002`..`SC-010` o a un objetivo de escenario. |
| `scenarioId` | string | Escenario al que aplica. |
| `metric` | enum | `cpu`, `gpu`, `ram`, `frame-p95`, `interaction-p95`, `memory-growth`, `startup`. |
| `baselineValue` | number | Valor de línea base del mismo entorno. |
| `targetReductionPercent` | number | Reducción mínima exigida por la spec (0–100). |
| `maxValue` | number \| null | Límite absoluto cuando la spec lo define (por ejemplo `frame-p95` ≤ 16,7 ms o interacción ≤ 100 ms). |
| `status` | enum | `pending`, `met`, `not-met`, `not-measurable`. |
| `evidence` | string | Referencia a muestra/informe o razón de limitación. |

**Validación**: `met` exige una muestra `after` válida y comparable; `not-met` exige evidencia y no puede convertirse en `met` sin nueva medición; `not-measurable` exige una limitación registrada y no cuenta como objetivo verificado.

### PerformanceReport

Informe local de una captura completa.

| Campo | Tipo | Reglas |
|-------|------|--------|
| `feature` | string | `007-optimizacion-recursos-desktop-movil`. |
| `phase` | enum | `baseline` o `after`. |
| `capturedAt` | ISO 8601 string | Fecha y hora local con zona. |
| `version` | string | Versión del build o `dev`. |
| `environment` | string | Equipo/emulador, sistema, versión de GPU/WebView y límites conocidos. |
| `scenarios` | PerformanceScenario[] | Al menos los escenarios definidos en `contracts/performance-contract.md`. |
| `samples` | ResourceSample[] | Referencian escenarios existentes. |
| `limitations` | string[] | Limitaciones reales (GPU no observable, TinyDroid sin segundo plano real, etc.). |
| `notes` | string | Observaciones de ejecución; sin secretos ni datos personales. |

**Validación**: el informe es local, versionable y no contiene telemetría ni datos del usuario; los informes `baseline` y `after` deben compartir `environment`/`dataset` para compararse.

### FunctionalParityItem

Elemento de la matriz de paridad funcional (FR-010, SC-009).

| Campo | Tipo | Reglas |
|-------|------|--------|
| `feature` | string | Función o superficie (por ejemplo «Inmersivo y karaoke», «Descargas offline», «Nueve temas móviles», «Tema Apple escritorio»). |
| `platforms` | enum[] | Al menos `desktop` o `mobile`; debe reflejar dónde existe hoy. |
| `evidence` | string[] | Pruebas/observaciones que demuestran que sigue funcionando y se ve igual. |
| `status` | enum | `pass`, `fail`, `blocked` (con limitación documentada). |

**Validación**: todas las funciones del inventario actual de `contracts/rendering-contract.md` deben estar presentes una sola vez; `fail` bloquea el cierre; `blocked` solo se admite con limitación ambiental explícita.

## Estado de actividad en memoria

### ActivityState

No se persiste; vive en `frontend/src/lib/activity.ts` y se consume con suscripción selectiva.

| Campo | Tipo | Reglas |
|-------|------|--------|
| `foreground` | boolean | `true` con app visible/primer plano; `false` al minimizar, ocultar, pasar a segundo plano o cerrar sesión de pantalla. |
| `screenOn` | boolean | En escritorio siempre `true`; en móvil refleja `android:ScreenLocked`/`ScreenUnlocked`, con valor inicial seguro `true`. |
| `reducedMotion` | boolean | Refleja `prefers-reduced-motion: reduce`. |
| `memoryPressure` | boolean | Se activa con `android:MemoryPressure`; se limpia al volver a primer plano o tras la limpieza. |
| `source` | enum | `visibility`, `desktop-window`, `android-lifecycle`, `reduced-motion`, `memory-pressure`, `initial`. |
| `updatedAt` | number | Milisegundos monótonos del último cambio; sirve para pruebas y para ignorar eventos viejos. |

**Estado derivado**:

- `canAnimate = foreground && screenOn && !reducedMotion`.
- `canPublishClock = foreground && screenOn`.
- `shouldRefreshUi = foreground && screenOn`.

**Transiciones**:

- `foreground: true → false`: el scheduler cancela su rAF; los stores visuales dejan de publicar; las tareas de audio críticas continúan; las descargas mantienen su estado y la UI marca sucio.
- `foreground: false → true`: se resincroniza el reloj desde el audio real, se agenda un único frame de redibujado y se refresca la UI si estaba sucia.
- `screenOn: false`: equivale a suspensión visual en móvil; no altera el servicio de reproducción ni el audio.
- `memoryPressure: true`: se vacían cachés no esenciales (`coverCache`, recursos procesados, estados temporales de UI); no se borran datos persistidos ni se cancela la reproducción/descarga.
- `reducedMotion`: los suscriptores visuales no animan, pero reciben un redibujado estático cuando cambia el estado visible.

## Reglas de recursos acotados

- **Listas**: por debajo de 120 filas se renderiza el DOM completo; a partir del umbral se mantiene una ventana de filas visibles más overscan de 8–10. La lista lógica, el índice de la pista activa, la cola y las acciones no cambian.
- **Caché de portada procesada (`CoverArt`)**: máximo 16 entradas por URL/tamaño; al superar el límite se evicta la entrada menos usada; se vacía con `memoryPressure` y al desmontar el inmersivo.
- **Recursos de imagen**: las imágenes fuera de la ventana no se montan; `loading="lazy"` y `decoding="async"` se conservan; los object URLs temporales se revocan al terminar.
- **Caché de sesión de reproducción (`internal/app`)**: máximo 256 entradas en `recordings`; una entrada en vuelo no se evicta hasta publicar su resultado; la pista actual se conserva mientras su reproducción o resolución esté activa.
- **Eventos y refrescos**: `downloads:changed` se coalesce por ventana (mínimo ~1 s por lote/pista); el frontend refresca como máximo cada 250 ms y nunca consulta mientras `shouldRefreshUi` es falso; `Reconcile` completo se reserva a arranque/apertura explícita y reconciliación periódica acotada.
- **Temporizadores de audio**: la órbita espacial y el crossfade pueden seguir en segundo plano porque producen audio; los visualizadores, el pulso de portada, el espectro y el radar solo existen mientras su vista está visible y hay señal de reproducción.

## Relaciones

- `PerformanceReport` 1→N `PerformanceScenario` 1→N `ResourceSample`.
- `PerformanceBudget` N→1 `PerformanceScenario` y referencia 0..N `ResourceSample` como evidencia.
- `FunctionalParityItem` es independiente de las mediciones y se cruza con los escenarios por `platform`.
- `ActivityState` es estado transitorio en memoria; no se relaciona con tablas SQLite ni se persiste entre sesiones.
