# Auditoría UI/UX Android — STEFANI

**Feature**: `004-android-ui-ux-refinement` | **Fecha**: 2026-12-31

## Inventario de superficies

Inicio, Biblioteca (Guardadas/Favoritas/Descargas), Buscar, Listas, Colección, Favoritos, Ajustes (hub y detalles), navegación inferior/rail, mini reproductor, reproductor inmersivo, hojas de letra/cola/acerca de, estados vacío/carga/error/sin conexión.

## Hallazgos y evidencia antes/después

| ID | Severidad | Superficie / contexto | Evidencia antes | Cambio / evidencia después | Estado |
|---|---|---|---|---|---|
| AUD-001 | high | Biblioteca, compacto 320–432 px | `mobile.css` definía `.m-segments` con 2 columnas para 3 segmentos; el tercero se desalineaba. | `.m-segments` usa 3 columnas, `min-height: 48px`, texto con wrap; verificado por `MobileLibraryView.test.tsx` y E2E compacto. | fixed |
| AUD-002 | high | Biblioteca/Listas/Reproductor en mediano/expandido | `MobileShell` solo tenía barra inferior; no existía rail ni dos paneles. | `useAdaptiveLayout`, `MobileNavRail`, `MobileSplitPane` y cola actual en Biblioteca; E2E `mobile-adaptive.spec.ts` (medium/expanded) pasa. | fixed |
| AUD-003 | high | Todos los componentes móviles | `MobileThemePreview` no existía; Ajustes mostraba solo miniaturas de escritorio. | `MobileThemePreview` viva para los 9 temas, `ThemeGallery variant="mobile"`; pruebas unitarias y E2E de temas pasan. | fixed |
| AUD-004 | medium | Tokens/colores | `mobile.css` contenía `#000` en la máscara del fondo del reproductor. | Sustituido por `var(--color-ink)`; prueba `mobileThemeCoverage.test.tsx` no encuentra hex/rgba en componentes/estilos móviles. | fixed |
| AUD-005 | medium | Tipografía y filas | Títulos/segmentos con `white-space: nowrap` y tamaños fijos en varios controles. | Títulos de pistas y segmentos con wrap/`overflow-wrap`, tamaños relativos/clamp, hero y now-playing adaptables; E2E sin overflow horizontal. | fixed |
| AUD-006 | medium | Reproductor inmersivo | Una sola columna con ancho máximo; controles podían quedar apretados a 320 px. | Grid de dos columnas en expandido; ajustes de padding/controles para ≤360 px; verificado por E2E de layout y captura Android. | fixed |
| AUD-007 | medium | Háptica y barras del sistema | `WailsBridge.haptic` no estaba expuesto al JS; los iconos de barras quedaban siempre oscuros. | `stefaniHaptic`/`stefaniSystemBars` expuestos; `themeStore` sincroniza apariencia; `ThemeAppearanceTest` pasa. | fixed |
| AUD-008 | medium | Accesibilidad de estado | Sin anuncios de estado de reproducción/descargas en región viva. | `MobileMiniPlayer` y `DownloadsView` anuncian estado con `role="status"`/`aria-live`; TalkBack activo en Infinix X6881: foco, nombres accesibles y síntesis TTS verificados con `logcat`/`uiautomator`. | fixed |
| AUD-009 | low | Ajustes / apariencia | Miniaturas de tema no reflejaban el acento de portada en móvil. | `MobileThemePreview` recibe `accentMode`/`coverAccent` y se actualiza al cambiar tema; prueba unitaria y E2E. | fixed |
| AUD-010 | high | Háptica Android | `Vibrator.vibrate` lanzaba `SecurityException` en dispositivo real porque faltaba `android.permission.VIBRATE`. | Permiso añadido al manifiesto; `dumpsys vibrator_manager` registra `TICK` de `app.stefani.mobile` al pulsar controles. | fixed |
| AUD-011 | medium | Reproductor inmersivo | Los controles principales quedaban demasiado arriba y el título/artista/progreso no estaban agrupados con la navegación inferior. | `.m-now-art` centra la portada con desplazamiento inferior leve; `.m-now-meta` usa `margin-top:auto` y agrupa título/artista/progreso/controles/acciones junto al borde inferior; acciones secundarias de 40 px con Letra a la izquierda e Info + Cola a la derecha (Cola al extremo). El botón de agregar a lista usa `Plus` en `PlaylistSongButton` y `MobileTrackList` (global). Captura `player_layout_final.png` y pruebas de orden/icono. | fixed |
| AUD-012 | medium | Navegación inferior a 200 % | Las etiquetas de los 5 destinos se solapaban con `font_scale=2.0`. | `.m-tab-label` limita el tamaño con `clamp(9px, 0.625rem, 12px)` y trunca con elipsis; sin solapamiento en Infinix, TalkBack conserva el nombre completo. | fixed |
| AUD-013 | medium | Ajustes con IME | El mini reproductor y la barra inferior quedaban encima del teclado y reducían el formulario. | `MobileShell` detecta el IME por altura reducida + campo enfocado y oculta `.m-dock` con `data-ime="open"`; campo URL visible en dispositivo real. | fixed |

## Matriz de verificación

Leyenda: **A** = automatizado (Vitest/E2E), **M** = manual (TinyDroid/emulador), **R** = dispositivo real (Infinix X6881), **P** = pendiente de dispositivo real.

| Tema | Compacto 360–432 | Mediano 720 | Expandido 1100 | Notas |
|---|---|---|---|---|
| Oscuro | A/M/R | A/R | A/R | dispositivo 480/288/160 dpi |
| Claro | A/M/R | A/R | A/R | dispositivo 480/288/160 dpi |
| Medianoche | A/R | A/R | A/R | matriz web + captura TinyDroid |
| Vino | A/M/R | A/R | A/R | captura TinyDroid |
| Bosque | A/R | A/R | A/R | matriz web |
| Niebla | A/R | A/R | A/R | matriz web |
| ARTPOP | A/R | A/R | A/R | matriz web |
| Joanne | A/R | A/R | A/R | matriz web |
| Paradise | A/R | A/R | A/R | matriz web |

- **Matriz automatizada completa**: 9 temas × 3 clases de ventana × 2 orientaciones × 3 escalas de texto = **162/162** combinaciones sin overflow horizontal ni elementos fuera de viewport (Chromium, `mobile-matrix.tmp.spec.ts`; 135 combinaciones en la primera pasada y 27 de `medium-landscape` en la segunda). La matriz de dispositivo real se muestreó en 480/288/160 dpi y rotación horizontal.
- **Escala de texto**: `font_scale` 1.0, 1.3 y 2.0 en Infinix X6881 (capturas `phone_font100/13/20`). A 200 % se detectó y corrigió solapamiento de etiquetas de navegación (AUD-012); tras el ajuste no hay solapamiento, solo truncado con elipsis en “Biblioteca”/“Ajustes”.
- **Densidad**: 480 dpi (compacto 360 dp), 288 dpi (600 dp, rail lateral) y 160 dpi (1080 dp, layout expandido) verificados en dispositivo real; `wm density reset` restaura 480. La densidad no es un ajuste persistente del usuario, pero demuestra los tres puntos de corte.
- **Rotación**: `user_rotation=1` + `wm set-ignore-orientation-request true` muestra rail lateral y contenido sin overflow en horizontal; se restauró `user_rotation=0`, `accelerometer_rotation=1` y `set-ignore-orientation-request false`. TinyDroid no permitía cambiar densidad; resuelto en dispositivo físico.
- **Insets**: en 1080×2436, el encabezado empieza en `y=153` (cutout termina en 108) y la navegación de la app termina en `y=2304` (barra del sistema ocupa 2304–2436); sin solapamiento en Inicio/Ajustes/Reproductor. Capturas `phone_font100.png`, `phone_landscape.png`, `player_after.png`.
- **IME**: con teclado abierto en `Ajustes → Proveedor de IA → URL base`, `mInputShown=true`; tras ocultar `.m-dock` (AUD-013) el campo URL queda visible y el formulario puede desplazarse sin mini reproductor ni tab bar encima. Captura `phone_ime_after2.png`.
- **TalkBack**: servicio `com.google.android.marvin.talkback` activo; `uiautomator` confirma nombres accesibles (`Reproducir…`, `Abrir reproductor…`, `Siguiente`, pestañas, `Volver a ajustes`, campos); foco visible en campo de API y `GoogleTTSServiceImpl` sintetiza voz (`logcat`). Se desactivó al terminar. Capturas `phone_talkback_app.png`, `phone_talkback_focus.png`.
- **Háptica**: `haptic_feedback_enabled=1`; tras añadir `VIBRATE`, `dumpsys vibrator_manager` muestra vibración `TICK` de `app.stefani.mobile` (uid 10296). TinyDroid no tiene servicio de vibración; limitación documentada.
- **FPS en dispositivo real**: `dumpsys gfxinfo app.stefani.mobile` tras 8 swipes en Apariencia: **787 fotogramas, 4 janky (0.51 %), percentil 50 = 10 ms, p95 = 15 ms, p99 = 19 ms, 0 missed vsync**. En Chromium headless: 56 frames, p95 16.7–16.8 ms.
- **Reproductor**: controles principales movidos al tercio inferior con `margin-top:auto`; captura `player_after.png` y bounds `Anterior [240,1782][384,1926]`, `Siguiente [696,1782][840,1926]`.

## Verificación final en dispositivo real (31 dic 2026)

- **Atrás**: con el reproductor inmersivo abierto, `adb shell input keyevent 4` cerró el reproductor y volvió a Inicio manteniendo la reproducción en el mini reproductor (captura `after_back.png`).
- **Gesto descendente**: la primera prueba en el Infinix falló. Con WebView DevTools se comprobó que Chromium emite `pointerdown`/`pointermove` y después `pointercancel` al reclamar el scroll `.m-now-body`, por lo que `useSwipeGesture` nunca recibía `pointerup`. Se añadió un fallback de eventos táctiles (`touchstart/move/end/cancel`) con `allowStart` para no robar el scroll cuando `.m-now-body` está desplazado; prueba unitaria añadida. APK reconstruido e instalado; el gesto descendente cierra el reproductor y deja Inicio con mini reproductor (captura `swipe_fixed.png`).
- **Descargas con datos reales**: búsqueda de «Lana Del Rey» en el dispositivo devolvió pistas de YouTube Music con botón de descarga; al descargar «Sad Girl» y «Cinnamon Girl» la app mostró `Fallida · el audio caducó y se refrescó` (0 MB, 165.9 GB libres), con acciones `Reintentar` y `Eliminar`. El reintento devolvió el mismo error. `Eliminar → Confirmar` borró ambas entradas y dejó el estado vacío `Todavía no descargaste canciones`. La ruta de descarga completada **no pudo verificarse** porque el backend no logró refrescar el audio de YouTube en esta sesión; queda registrada como limitación real, no como fallo de la UI.
- **E2E de estados**: `mobile.spec.ts` cubre búsqueda sin resultados, error/offline con `Reintentar` y recuperación; `downloads.spec.ts` cubre error/offline de descargas y estado vacío en móvil. `CI=1 pnpm exec playwright test e2e/mobile.spec.ts e2e/downloads.spec.ts` → **7 passed**.

## Comandos ejecutados

```text
pnpm exec tsc --noEmit                         → sin errores
pnpm test                                      → 63 archivos, 322 pruebas aprobadas
pnpm build                                     → build de producción correcto
CI=1 pnpm exec playwright test                 → 55 pruebas aprobadas (suite completa, 2.5m)
./gradlew :app:testDebugUnitTest               → BUILD SUCCESSFUL (MainActivityRangeTest + ThemeAppearanceTest)
wails3 task android:build ARCH=arm64           → compilación Android correcta
wails3 task android:assemble:apk               → APK generado
adb install -r bin/stefani.apk                 → Success
```

## Cierre de la auditoría

- Verificación manual en dispositivo **completa** (Atrás, gesto descendente, descargas con datos reales en estado de error/eliminación/vacío). Limitación registrada: la ruta de descarga completada no se pudo comprobar porque el audio de YouTube caducó y el reintento no lo refrescó.
- **T063/T076**: revisión final completada; `git status` limpio tras el commit, sin dependencias nuevas ni temporales; único permiso añadido `VIBRATE`, justificado en `docs/ANDROID.md` y en AUD-010. Los cambios compartidos se limitan al icono global de añadir a lista pedido; el comportamiento de escritorio no cambió.
