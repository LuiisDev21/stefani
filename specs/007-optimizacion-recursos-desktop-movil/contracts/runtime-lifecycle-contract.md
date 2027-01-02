# Contract: runtime activity, lifecycle and resumption

## Propósito

Definir las señales de actividad de escritorio y móvil, el comportamiento obligatorio del scheduler y de los consumidores, y las garantías de reproducción, descargas y reanudación. Este contrato es interno de la app y no expone endpoints ni datos al exterior.

## Señales de entrada

| Señal | Origen | Payload | Obligatoria |
|-------|--------|---------|-------------|
| `visibilitychange` / `pagehide` | Navegador/WebView | Ninguno; se lee `document.hidden` | Sí, base universal |
| `window:visibility` | `main.go` (Wails 3) al cambiar visibilidad/minimizado/foco de la ventana | Objeto `{visible: boolean, minimised: boolean, focused: boolean}` | En escritorio; fallback a Page Visibility si la API no entrega algún cambio |
| `android:ForegroundChanged` | `MainActivity.onResume/onPause` (existente) | Objeto `{foreground: boolean}` | En Android; se conserva el contrato actual |
| `android:ScreenLocked` / `android:ScreenUnlocked` | Receptores del sistema (existentes) | Objeto vacío `{}` | En Android |
| `android:MemoryPressure` | `MainActivity.onTrimMemory/onLowMemory` vía `WailsBridge` (nuevo, aditivo) | Objeto `{level: string}`; nivel descriptivo, sin datos personales | En Android; opcional si el sistema no lo emite |
| `prefers-reduced-motion` | Media query del sistema | Cambios booleanos | Sí, en ambas plataformas |

Todos los eventos deben llegar como objeto JSON (convención existente de Wails/Android); un payload inesperado se ignora de forma segura y no deja el estado bloqueado.

## Estado y derivaciones

`ActivityState` (ver `data-model.md`) expone `foreground`, `screenOn`, `reducedMotion`, `memoryPressure`, `source` y `updatedAt`.

- `canAnimate = foreground && screenOn && !reducedMotion`.
- `canPublishClock = foreground && screenOn`.
- `shouldRefreshUi = foreground && screenOn`.

Reglas de transición:

1. Estado inicial seguro en escritorio: `foreground = !document.hidden`, `screenOn = true`, `reducedMotion` leído de la media query, `memoryPressure = false`.
2. En Android, `document.hidden` no es fiable: manda `android:ForegroundChanged`; `screenOn` inicia en `true` hasta recibir `ScreenLocked`/`ScreenUnlocked`.
3. `window:visibility` con `visible=false` o `minimised=true` equivale a `foreground=false`; un evento posterior con `visible=true` y `minimised=false` lo restaura.
4. Al pasar a `foreground=false`, el scheduler cancela el `requestAnimationFrame` activo y los stores visuales no publican; al volver, se ejecuta una sincronización inmediata y un único redibujado.
5. `memoryPressure=true` dispara limpieza de cachés no esenciales y se limpia tras la limpieza o al volver a primer plano; nunca borra datos persistidos ni detiene audio/descargas.
6. Eventos duplicados o fuera de orden con `updatedAt` menor se ignoran; los cambios de `source` no alteran el estado si los booleanos derivados no cambian.

## Obligaciones del scheduler y consumidores

- Un solo bucle `requestAnimationFrame` compartido (`frameScheduler.ts`) atiende a los suscriptores visuales; cada suscriptor declara categoría/cadencia y puede pausarse por motivo.
- El bucle no se agenda si no hay suscriptores activos o si `canAnimate` es falso. Los suscriptores que solo necesitan un dibujado estático pueden solicitar un frame único al cambiar datos o al volver a visible.
- El reloj de reproducción (`playerStore`) publica la posición en cada frame mientras hay reproducción y `canPublishClock` es verdadero; oculto se detiene y al volver publica `currentTime` real antes de reanudar.
- El crossfade y la órbita espacial son audio-crítico: siguen funcionando en segundo plano mediante `timeupdate`/temporizadores propios y no dependen del rAF visual ni del WebView visible.
- `WavyProgress`, `AmbientBackdrop`, `useCoverPulse`, `LyricsView`, `AudioPanel` (espectro/radar) y cualquier animación decorativa se detienen cuando `canAnimate` es falso o la vista no está visible; al reanudar conservan exactamente la apariencia y los valores actuales.
- `AmbientBackdrop` libera su contexto WebGL y listeners al desmontarse; los observadores `IntersectionObserver`/`ResizeObserver` se desconectan en cleanup.
- No se permite bajar resolución, saltar efectos visibles, reducir colores/calidad ni desactivar temas para cumplir presupuestos.

## Garantías de reproducción, descargas y datos

- Cambiar a segundo plano, minimizar u ocultar la ventana no detiene el audio si estaba reproduciendo; la sesión multimedia y los controles del sistema siguen disponibles.
- Las descargas mantienen cola, progreso, cancelación y reintento; mientras `shouldRefreshUi` es falso, la UI no consulta al backend por eventos de progreso y marca sucio para refrescar al volver.
- La base SQLite, las preferencias y las colas no se modifican en las transiciones de actividad; al restaurar la interfaz el estado visible coincide con el estado real del reproductor y la cola.
- En Android no se llama a `webView.onPause()` mientras haya audio activo ni se modifica `PlaybackService`; las limitaciones de TinyDroid (una app a la vez, sin segundo plano real) se documentan y no se presentan como verificadas en ese entorno.

## Pruebas de contrato

- Unitarias: transiciones de `activity.ts` (Page Visibility, ventana, Android, memoria, reducción de movimiento, eventos duplicados/desconocidos), `frameScheduler.ts` (no agenda oculto, un solo rAF, reanudación con sincronización, cancelación de suscriptores), stores y componentes visuales con mocks de rAF/tiempo.
- E2E: simulación de visibilidad/minimizado y de eventos Android en el shell móvil; comprobación de que no hay frames de trabajo visual oculto, que el estado se restaura al volver y que la UI no consulta descargas en segundo plano.
- Android: `./gradlew :app:testDebugUnitTest` y verificación de compilación/instalación en TinyDroid/emulador; documentar lo que no se puede medir.
