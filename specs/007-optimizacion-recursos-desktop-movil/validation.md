# Validación: Optimización integral de recursos para escritorio y móvil

- **Feature**: `007-optimizacion-recursos-desktop-movil`
- **Fecha**: 2027-01-01
- **Estado**: optimización implementada y medida localmente; **varios objetivos SC no se alcanzan o no son medibles en este entorno** y deben reportarse como tales.

## Comparativa local antes/después

### Escritorio · Inicio en reposo (`desktop-idle-visible`, 30 s, `library-copy`, perfil aislado)

| Métrica | Línea base (binario v1.0.77 previo) | Después (build `dev`) | Variación |
|---|---:|---:|---:|
| CPU proceso (% total del sistema) | 0.09 % | 0.12 % | +0.03 pp (ruido) |
| GPU (% contador GPU Engine) | 3.31 % | 3.91 % | +0.60 pp |
| RAM residente (árbol de procesos) | 158.785.536 B (~151,4 MiB) | 148.852.736 B (~142,0 MiB) | **−9,47 MiB (−6,25 %)** |
| `frameP95Ms` / `jsHeapBytes` / `domNodes` | No medidos | No medidos | `null` |

Limitaciones registradas: el sondeo CDP no devolvió métricas web en ninguna de las dos fases; en la fase `after` la ventana principal no apareció en 45 s para la captura nativa, aunque el proceso sí se midió. Son métricas de proceso/contador, no una comparativa completa de renderizado. **SC-002 no se cumple** con estos valores (RAM −6,25 % frente al −30 % objetivo; CPU/GPU no bajan ≥50 %).

### Móvil · Inicio visible en reposo (`mobile-idle-visible`, 30 s, TinyDroid API 30, `emulator-5554`)

| Métrica | Línea base (APK previo) | Después (APK actual) | Variación |
|---|---:|---:|---:|
| CPU (logcat `tinydroid`, ventanas de ~5/10 s) | 0.43 % | 1.37 % | +0.94 pp (1 vs 2 ventanas; ruido) |
| RAM PSS (`dumpsys meminfo`) | 97.968.128 B (~93,4 MiB) | 91.987.968 B (~87,7 MiB) | **−5,69 MiB (−6,10 %)** |
| Overlay de diagnóstico en captura | 3 fps · 60 MB + caché 32 MB + web 114 MB | 3 fps · 54 MB + caché 29 MB + web 101 MB | Memoria visible menor; fps iguales |
| GPU / frameP95 / segundo plano real | No observable | No observable | Limitación TinyDroid |

Limitaciones registradas: TinyDroid no expone `dumpsys cpuinfo` y `/proc/<pid>/stat` resultó sintético (valores de CPU irreales), por lo que se usa la contabilidad `tinydroid` de `idle`. TinyDroid rechaza `input` en apps release y mata/oculta el proceso al ir a Home: no se pudo medir el escenario de segundo plano real (SC-004) ni audio con pantalla apagada. La CPU tiene solo 1–2 ventanas por fase y no permite concluir una mejora. **SC-005 no se cumple** con estos valores (RAM −6,1 % frente al −20 % objetivo; CPU/GPU/frames sin reducción demostrada).

### Fidelidad visual antes/después

Capturas 1440×900 en `screenshots/baseline-desktop/` (capturas Apple de la feature 006, tomadas antes de 007) y `screenshots/after-desktop/` (build actual, `e2e/visual-evidence.spec.ts`):

| Pantalla | Diferencia media absoluta | Píxeles con cambio >12/255 | Lectura |
|---|---:|---:|---|
| Inicio | 4,22/255 | 1,0 % | Prácticamente idéntica |
| Inmersivo | 0,90/255 | 2,4 % | Prácticamente idéntico |
| Ajustes/Apariencia | 25,45/255 | 33,4 % | Diferencia de estado/scroll/foco entre capturas; requiere revisión visual |
| Lista | 8,92/255 | 22,4 % | Nombre de lista distinto entre capturas; no es un fallo visual |

Móvil: `screenshots/baseline-mobile/home.png` (APK previo) y `screenshots/after-mobile/home.png` (APK actual), mismo tema y Inicio; el overlay de diagnóstico confirma memoria visible menor. Faltan capturas de biblioteca, reproducción, letras, ajustes y descargas en móvil (T046 parcial).

## Presupuestos SC (estado real)

| Criterio | Estado | Evidencia / motivo |
|---|---|---|
| SC-001 (mismas condiciones, repetible) | **Parcial** | Mismo equipo/emulador y perfil aislado; escritorio sin métricas web y `after` sin ventana capturada; móvil solo primer plano |
| SC-002 (escritorio idle CPU/GPU −50 %, RAM −30 %) | **No cumplido** | −6,25 % RAM; CPU/GPU sin reducción |
| SC-003 (reproducción/letras/inmersivo −30 % CPU/GPU, −20 % RAM) | **No medido** | Sin captura de métricas durante reproducción |
| SC-004 (móvil segundo plano −70 % CPU/GPU) | **No medible** | TinyDroid no permite segundo plano/GPU; limitación documentada |
| SC-005 (móvil reproducción/letras −30/30/20 %) | **No cumplido / parcial** | Solo idle primer plano: RAM −6,1 %, CPU no concluyente, GPU/frames no observables |
| SC-006 (lista 2 000 pistas) | **No medido** | Pruebas unitarias de ventana pasan; sin E2E de 2 000 pistas |
| SC-007 (tareas concurrentes) | **No medido** | Sin E2E de concurrencia |
| SC-008 (sesión de 4 h) | **No medido** | No ejecutada |
| SC-009 (paridad 100 % y pruebas) | **Parcial** | 402 unitarias frontend (80 archivos), Go completo, `go vet`, 10 E2E de rendimiento/ciclo de vida (performance + mobile-perf), 79/80 E2E en la corrida anterior (flake Apple pasó 6/6 al repetir); capturas desktop comparadas en 4 pantallas, móvil incompleto |
| SC-010 (apertura y informe) | **Parcial** | Informes JSON y tabla de limitaciones existen; tiempo de apertura no medido; métricas web de escritorio ausentes |

## Matriz de paridad funcional

| Función / superficie | Plataformas | Evidencia | Estado |
|---|---|---|---|
| Inicio, biblioteca, listas, cola, descargas | desktop/mobile | 385 unitarias; E2E 79 + apple 6/6; capturas 1440×900 | pass en pruebas; capturas móviles parciales |
| Temas (incluido Apple solo escritorio) y 9 móviles | desktop/mobile | `ThemeGallery.test.tsx`, `apple-theme.spec.ts`, `mobile-themes.spec.ts` | pass |
| Reproducción, letras/karaoke, inmersivo, órbita espacial | desktop/mobile | `app.spec.ts`, `mobile-audio.spec.ts`, unitarias de player/lyrics/immersion | pass en pruebas; sin medición de frames |
| Audio en segundo plano / pantalla apagada | mobile | `PlaybackService` intacto; TinyDroid no medible | **blocked** para evidencia real |
| Actividad/scheduler y pausa visual | desktop/mobile | `activity.test.ts`, `frameScheduler.test.ts`, `performance.spec.ts` (3 passed) | pass |
| Listas largas y ventana | desktop/mobile | `useWindowedList.test.tsx`; integración TrackList/MobileTrackList | pass unitario; E2E 2 000 pendiente |
| Caché de portada/memoria | desktop/mobile | `coverCache.test.ts`; overlay móvil 60→54 MB | pass; `Cover.test.tsx` pendiente (T033) |
| Descargas y backend | desktop/mobile | `go test ./internal/...`; `TestDownloadsReconcilesDeletedFile` | pass |
| Ajustes, catálogo, cuenta opcional, accesibilidad | desktop/mobile | suites existentes (`mobile-account`, `mobile-settings-matrix`, `app.spec.ts`) | pass en pruebas |
| Medición local antes/después | desktop/mobile | `evidence/baseline-*.json`, `after-*.json` | parcial (ver limitaciones) |

## Regresión ejecutada

| Comprobación | Resultado |
|---|---|
| `bun run test` | **402 pass, 0 fail, 80 archivos** |
| `bun run typecheck` / `bun run build` | OK (E2E compiló `tsc --noEmit` + Vite) |
| `bun run e2e e2e/performance.spec.ts e2e/mobile-perf.spec.ts` | **10 passed (32.5 s)** |
| `bun run e2e e2e/visual-evidence.spec.ts` | **1 passed (20.2 s)**; capturas `after-desktop/` |
| `bun run e2e` | **87 passed (4.1 m), 0 failed** — incluye performance, mobile-perf y visual-evidence |
| `go test ./internal/... -count=1` | todos los paquetes `ok` (`internal/app` 181 s, `internal/downloads` 5.9 s) |
| `go test ./cmd/stampversion -count=1` / `go vet ./...` | OK |
| `./gradlew :app:testDebugUnitTest --offline` | **BUILD SUCCESSFUL** (23 tasks) con `JAVA_HOME=C:/Users/Luis/dev-tv/jdk-17.0.20.1+1` y `ANDROID_HOME=C:/Users/Luis/dev-tv/sdk` |
| `wails3 task android:package ARCH=arm64` + `adb install -r` | **BUILD SUCCESSFUL**, APK instalado en `emulator-5554` (`lastUpdateTime 2027-01-01 19:08:59`) |
| `wails3 build` | OK; binario `bin/stefani.exe` actualizado (23 MB) |

## Cobertura añadida en la pasada de cierre

- **US1 (T010–T014, T020)**: `playerStore.test.ts` verifica ocultamiento y resincronización del reloj; `WavyProgress.test.tsx` y `LyricsView.test.tsx` cubren pausa/reanudación y limpieza; `AmbientBackdrop.test.tsx` y `useCoverPulse.test.tsx` cubren listeners/GL y frames ocultos; `AudioPanel.test.tsx` cubre espectro/radar ocultos y reutilización de buffer a ~30 fps; `downloadStore.test.ts` cubre refresco diferido y `window.__stefaniDownloadsForeground`; `performance.spec.ts` y `mobile-perf.spec.ts` cubren ciclo de vida, ausencia de rAF oculto y restauración.
- **US2 (T021–T023, T030)**: `audio/engine.test.ts` verifica el temporizador de órbita solo en `orbit/immersive`, su limpieza y crossfade; `AudioPanel.test.tsx` verifica cadencia/buffer; los E2E reproducen con letras/inmersivo, navegan sin errores de página y validan tokens Apple + captura de fidelidad.
- **US3 (T032, T033, T035, T036)**: pruebas de `TrackList`, `MobileTrackList`, `QueuePanel`, `MobileQueuePane`, `DownloadsView` y `Cover`; pruebas Go de coalescencia de progreso (`TestProgressCoalescesWithoutLosingFinalBytes`) y de refresco diferido (`TestDownloadsSkipsReconcileWhileQueueIsActive`); E2E de 2 000 pistas en escritorio y móvil con DOM acotado y última fila accionable.
- **Limpieza (T050)**: revisados los nuevos ciclos de vida (activity, scheduler, GL, listeners, timers de órbita, descargas) con pruebas de desmontaje; retirado `frontend/scripts/perf-screenshots.ts` y artefactos temporales de perfilado; solo quedan los arneses documentados en `scripts/perf/` y `frontend/scripts/perf-*`.

## Limitaciones y tareas que siguen abiertas

- `T005` (3/52 abiertas junto a T046 y T052): faltan capturas de línea base adicionales (biblioteca, descargas, reproducción/letras y varias pantallas móviles); la optimización se implementó antes de capturar toda la línea base, aunque se conservaron y midieron el binario/APK previos.
- `T046`: faltan capturas finales completas (biblioteca/descargas/reproducción y pantallas móviles) y la comparación visual formal de todas las superficies; las 4 pantallas desktop comparadas no muestran cambios no intencionados en Inicio/Inmersivo.
- `T052`: falta ejecutar de extremo a extremo el resto de `quickstart.md` (sesión de 4 h, concurrencia y línea base completa) y cerrar la tabla final de SC; no se declaró ningún objetivo no observado como verificado.
- **Ningún SC se declara cumplido si no tiene medición reproducible**; SC-002 y SC-005 están explícitamente por debajo de sus objetivos con los datos actuales.
- Estado de tareas: **49/52 completadas** (`T005`, `T046`, `T052` abiertas).
