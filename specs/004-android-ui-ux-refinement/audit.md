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
| AUD-008 | medium | Accesibilidad de estado | Sin anuncios de estado de reproducción/descargas en región viva. | `MobileMiniPlayer` y `DownloadsView` anuncian estado con `role="status"`/`aria-live`; pendiente verificación TalkBack manual. | partial |
| AUD-009 | low | Ajustes / apariencia | Miniaturas de tema no reflejaban el acento de portada en móvil. | `MobileThemePreview` recibe `accentMode`/`coverAccent` y se actualiza al cambiar tema; prueba unitaria y E2E. | fixed |

## Matriz de verificación

Leyenda: **A** = automatizado (Vitest/E2E), **M** = manual (TinyDroid/emulador), **P** = pendiente de dispositivo real.

| Tema | Compacto 360–432 | Mediano 720 | Expandido 1100 | Notas |
|---|---|---|---|---|
| Oscuro | A/M | A | A | E2E de temas y captura TinyDroid |
| Claro | A/M | A | A | E2E de temas |
| Medianoche | A | A | A | preview unitario |
| Vino | A/M | A | A | captura TinyDroid |
| Bosque | A | A | A | preview unitario |
| Niebla | A | A | A | preview unitario |
| ARTPOP | A | A | A | preview unitario |
| Joanne | A | A | A | preview unitario |
| Paradise | A | A | A | preview unitario |

- **Escala de texto/densidad**: pendiente la matriz completa 100/130/200 % y dos densidades en Android real; la verificación web de overflow se ejecutó en compacto/mediano/expandido.
- **Insets/IME/gestos**: capturas TinyDroid de Inicio/Ajustes/Apariencia; la verificación de cutout, gesto de navegación y háptica en dispositivo real queda **pendiente** (TinyDroid no dibuja barras reales ni vibración).
- **FPS**: pendiente medición formal con 95 % de fotogramas ≤16,7 ms en dispositivo de gama media; no se reporta como verificado.

## Comandos ejecutados

```text
pnpm exec tsc --noEmit                         → sin errores
pnpm test                                      → 56 archivos, 309 pruebas aprobadas
pnpm build                                     → build de producción correcto
CI=1 pnpm exec playwright test                 → 52 pruebas aprobadas (suite completa)
./gradlew :app:testDebugUnitTest               → BUILD SUCCESSFUL (MainActivityRangeTest + ThemeAppearanceTest)
wails3 task android:build ARCH=arm64           → compilación Android correcta
wails3 task android:assemble:apk               → APK generado
adb install -r bin/stefani.apk                 → Success
```

## Pendientes para cerrar la auditoría

- Completar la matriz visual 9 temas × 3 tamaños × 2 orientaciones × 3 escalas y adjuntar capturas antes/después.
- Verificar TalkBack, insets reales, gesto Atrás y háptica en dispositivo Android físico.
- Medir FPS en dispositivo de gama media y registrar evidencia.
- Revisar estados de Descargas en ancho compacto con datos reales de descarga en curso/fallida.
