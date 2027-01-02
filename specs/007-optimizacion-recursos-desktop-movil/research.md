# Phase 0 Research: Optimización integral de recursos para escritorio y móvil

## Contexto

La spec 007 pide reducir al máximo CPU, GPU y RAM en escritorio y móvil sin perder ninguna característica ni calidad visible. Las clarificaciones fijan: validación móvil solo en TinyDroid/emulador con limitación documentada; apariencia visible idéntica sin reducción dinámica de calidad; comprobaciones deterministas en CI y mediciones locales obligatorias en hardware de referencia; sin panel visible de diagnóstico; y priorizar la paridad funcional/visual documentando cualquier objetivo no alcanzado. No quedan incógnitas de alcance; las decisiones siguientes resuelven el cómo técnico antes de diseñar los contratos y el modelo de datos.

## Hallazgos del código relevantes

- Existen varios bucles `requestAnimationFrame` independientes: el reloj de `playerStore.ts` (siempre activo mientras reproduce), `WavyProgress.tsx`, `AmbientBackdrop.tsx`, `useCoverPulse.ts`, el scroll de `LyricsView.tsx`, el espectro y el radar de `AudioPanel.tsx`. Algunos ya comprueban `document.hidden` o `prefers-reduced-motion`, pero no comparten señal, no siempre cancelan el frame oculto y duplican trabajo de render.
- `AmbientBackdrop.tsx` ya limita la resolución interna a 768×432, usa textura 64×64 y ~30 fps; `useCoverPulse` lee el analizador cada ~30 ms pero mantiene un rAF por frame; `AudioPanel` reserva frames aunque esté oculto y asigna `Uint8Array`/bandas nuevas, y su radar sigue activo mientras el efecto espacial esté activo aunque el panel no se vea.
- `TrackList` (escritorio) y `MobileTrackList` (móvil) renderizan todas las filas de la lista; el CSS `content-visibility` existente solo cubre `.record-tracks[data-long-list] > li` en escritorio. Cada fila suscrita usa selectores de `playerStore`/`appStore`, y los listados de 2 000+ pistas multiplican nodos, imágenes y trabajo de reconciliación.
- `audioEngine.startOrbit()` mantiene un `setInterval` de 50 ms para programar la órbita espacial; el trabajo es audio-crítico cuando el efecto espacial está activo, pero no debe mantenerse si no hay consumidor/efecto.
- `internal/app/playback_recording.go` guarda entradas en un `sync.Map` durante toda la sesión; las pistas reproducidas acumulan entradas sin cota. `music.YtDlp` ya tiene caché acotada a 256 entradas.
- `downloads:changed` se emite por progreso de cada pista; `downloadStore` agenda refrescos cada 250 ms y `App.Downloads()` llama a `Reconcile` en cada refresco, recorriendo y consultando el estado de archivos de todas las descargas completadas.
- Android ya emite `android:ForegroundChanged` desde `onResume`/`onPause` y `android:ScreenLocked`/`ScreenUnlocked` desde los receptores del sistema; `MainActivity` no pausa el WebView mientras hay audio y `PlaybackService` mantiene la reproducción. Solo existe `onLowMemory`/`onLowMemory` en el puente nativo, sin señal de presión de memoria al frontend.
- El escritorio Wails ya puede abrir un puerto de depuración opt-in con `STEFANI_DEBUG_WEBVIEW=1` y conserva la aceleración por hardware por defecto; la ventana expone estado visible/minimizado en `main.go`, pero no hay un evento de visibilidad hacia el frontend.

## Decisiones

### D1. Un estado de actividad único y un scheduler compartido, sin librerías nuevas

**Decision**: Crear `frontend/src/lib/activity.ts` (store externo ligero con señales de Page Visibility, evento de ventana de escritorio, eventos Android existentes y `prefers-reduced-motion`) y `frontend/src/lib/frameScheduler.ts` (un único rAF con suscriptores y categorías de cadencia). Todos los bucles visuales se registran en el scheduler; el reloj de audio y el crossfade conservan su lógica crítica fuera del rAF visual.

**Rationale**: Elimina bucles compitiendo y permite una única condición de pausa/reanudación; reutiliza el patrón de store externo de `clock.ts`, evita re-renders globales y no añade dependencias. La sincronización al reanudar evita deriva del reloj o de la letra.

**Alternatives considered**: (a) Añadir comprobaciones de `document.hidden` a cada bucle: no cubre minimizado/ventana oculta en escritorio ni coordina costes; (b) usar una librería de animación/visibilidad: dependencia nueva injustificada; (c) pausar el WebView completo en Android: cortaría el audio y cambiaría comportamiento existente.

### D2. Preservar la fidelidad visible y optimizar solo trabajo innecesario

**Decision**: No reducir dinámicamente calidad visible. Las optimizaciones consisten en no ejecutar trabajo oculto, pausado, fuera de pantalla, en pestañas/paneles cerrados o sin cambios, reutilizar memorias intermedias y compartir el scheduler. Los efectos, temas, colores, tiempos y resultado visual se mantienen idénticos.

**Rationale**: Es la clarificación explícita de la spec y protege SC-009/FR-010/FR-015. Las ganancias principales vienen de eliminar bucles ocultos, render de filas no visibles, asignaciones por frame y trabajo de backend redundante, sin tocar la apariencia.

**Alternatives considered**: (a) Bajar DPR o saltar frames de efectos visibles en equipos lentos: cambia la apariencia y contradice la spec; (b) modo de rendimiento manual: añade UI/estado nuevo fuera de alcance; (c) eliminar efectos: pierde características.

### D3. Medición local con arnés reproducible; CI con guardias deterministas

**Decision**: Medir escritorio con un perfil aislado (`STEFANI_HOME`) copiado de la base actual, la app real con `STEFANI_DEBUG_WEBVIEW=1`, Playwright/Bun conectado por CDP y contadores de Windows para el árbol de procesos; medir móvil con `adb` sobre TinyDroid/emulador y el probe Playwright móvil. Guardar JSON locales y resumen en `validation.md`. En CI solo entran pruebas deterministas de comportamiento (sin umbrales de GPU/hardware); las mediciones porcentuales reales son locales y obligatorias para cerrar.

**Rationale**: Cumple las clarificaciones (CI determinista + hardware local; sin panel visible; TinyDroid documentado). Usa herramientas ya disponibles (PowerShell, adb, Playwright, Bun) sin instalar dependencias ni añadir telemetría. Evita falsos negativos por variabilidad de runners compartidos.

**Alternatives considered**: (a) umbrales de CPU/GPU en CI: ruidosos y no reproducibles en runners sin GPU; (b) panel de diagnóstico en la app: contradice la clarificación y añade UI/telemetría; (c) confiar solo en pruebas funcionales: no demuestra la reducción de recursos.

### D4. Listas largas con ventana ligera y caché de portada acotada

**Decision**: Añadir `useWindowedList` con umbral (120 filas), overscan 8–10 y render completo por debajo del umbral; conservar orden, roles, ARIA (`aria-setsize`/`aria-posinset`), foco y acciones. Aplicarlo a `TrackList` y `MobileTrackList`, y a colas/descargas si superan el umbral. Mantener carga diferida de imágenes y añadir una caché LRU acotada (16 entradas) para `CoverArt` procesado, liberando al recibir presión de memoria.

**Rationale**: Reduce drásticamente nodos DOM, imágenes y suscripciones para bibliotecas de 2 000+ pistas, que es el mayor pico de RAM identificado. Mantener el render completo en listas pequeñas conserva las pruebas y evita riesgos de accesibilidad en casos comunes; la virtualización solo se activa donde hace falta y respeta el contrato de accesibilidad.

**Alternatives considered**: (a) `content-visibility` solo: reduce pintura pero mantiene todos los nodos, imágenes y suscripciones; (b) paginación visible: cambia UX y funcionalidad; (c) librería de virtualización: dependencia nueva no justificada.

### D5. Acotar cachés y coalescer eventos del backend

**Decision**: Limitar el mapa de sesión `recordings` a 256 entradas con evicción segura tras resolverse; coalescer notificaciones de progreso de descargas y evitar `Reconcile` completo en cada evento de progreso (mantenerlo en arranque, apertura y reconciliación acotada), y evitar consultas/UI refreshes mientras la app está oculta marcando sucio para el retorno.

**Rationale**: El mapa de sesión y el refresco de descargas crecen con el uso y pueden dominar el consumo en sesiones largas o con muchas descargas; la corrección es pequeña, no cambia contratos funcionales y se prueba con Go/stores.

**Alternatives considered**: (a) dejar los mapas sin cota: no cumple SC-008; (b) eliminar la caché de recording: aumenta latencia y llamadas a proveedores; (c) deshabilitar eventos de descargas: rompe progreso/UX.

### D6. Ciclo de vida nativo sin tocar audio ni servicio Android

**Decision**: En escritorio emitir `window:visibility` desde `main.go` con los callbacks de ventana de Wails 3 y Page Visibility como respaldo. En Android usar los eventos ya existentes y añadir `android:MemoryPressure` desde `onTrimMemory`/`onLowMemory`; no llamar a `webView.onPause()` durante reproducción ni modificar `PlaybackService`/sesión multimedia. El scheduler visual se suspende por señales de actividad; el audio crítico y la órbita espacial siguen su curso.

**Rationale**: Respeta la arquitectura Android existente y la limitación conocida de que WebView mantiene el `<audio>` vivo; evita regresiones de reproducción en segundo plano. Las señales existentes ya están probadas en Android y el nuevo evento de memoria es aditivo y no rompe payloads.

**Alternatives considered**: (a) pausar el WebView en `onPause`: riesgo de cortar audio; (b) matar el proceso/aislar servicio: fuera de alcance; (c) polling de estado de ventana: añade trabajo evitable.

### D7. Formato de evidencia y contrato de aceptación

**Decision**: Definir escenarios y métricas en `contracts/performance-contract.md`, estados de actividad en `contracts/runtime-lifecycle-contract.md`, invariantes de render/listas en `contracts/rendering-contract.md`, y el esquema de muestras/informes en `data-model.md`. Guardar los JSON locales en `specs/007-optimizacion-recursos-desktop-movil/evidence/` y resumir en `validation.md` con entorno, versión, limitaciones y comparación antes/después.

**Rationale**: Permite repetir la validación y auditar cualquier objetivo declarado; cumple FR-014/SC-010 y evita presentar métricas no observadas (especialmente GPU/segundo plano en TinyDroid) como verificadas.

**Alternatives considered**: (a) solo cifras narrativas: no reproducibles; (b) reportes en la base o en la nube: viola local-first/privacidad; (c) umbrales absolutos sin línea base: dependen demasiado del hardware.

## Incógnitas

Sin incógnitas de alcance. Las únicas incertidumbres de implementación son la API exacta de eventos de ventana de Wails 3.1 disponible en este repositorio y las capacidades reales de TinyDroid/emulador para medir GPU o pantalla apagada; se resuelven durante la implementación con verificación real y se registran como limitaciones si el entorno no las permite, sin bloquear el plan.
