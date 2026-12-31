# Implementation Plan: Refinamiento integral de UI/UX Android

**Branch**: `004-android-ui-ux-refinement` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-android-ui-ux-refinement/spec.md`

## Summary

Auditar y refinar la interfaz Android de STEFANI sin reemplazar su identidad visual: introducir un sistema de componentes móviles reutilizable sobre tokens semánticos existentes, adaptar las superficies a clases de tamaño de ventana (barra inferior en compacto, rail lateral y dos paneles donde aporte en mediano/expandido), corregir desbordes/textos comprimidos/scroll/insets, conservar los nueve temas con previsualizaciones móviles vivas y añadir movimiento, gestos y háptica nativa con objetivo de 60 FPS. La implementación se mantiene dentro del stack actual (React 19 + TypeScript estricto + Tailwind 4/CSS + Wails 3/Go + Android WebView) sin dependencias nuevas de UI y sin tocar la interfaz de escritorio.

## Technical Context

**Language/Version**: TypeScript 5 (frontend React 19), Go 1.26 (Wails 3 backend), Java 11 (Android `MainActivity`/`WailsBridge`, compileSdk 36, minSdk 21, probado en TinyDroid Android 11).

**Primary Dependencies**: React 19, Zustand, `@radix-ui/react-tooltip`, `lucide-react` (iconos existentes), Vite, Tailwind 4 + CSS custom properties, Wails 3 runtime; Android `androidx.appcompat`, `androidx.webkit`, `androidx.core`. **No se añaden** librerías de UI, navegación, animación o diseño; JUnit ya existe como dependencia test-only del módulo Android.

**Storage**: Sin cambios de esquema ni migraciones. Se conservan `localStorage` (`stefani.theme`, `stefani.accent`, preferencias existentes) y SQLite; no se añaden permisos, cuentas ni telemetría. El estado nuevo de layout/gestos es efímero de UI.

**Testing**: Vitest + Testing Library (`pnpm test`), `pnpm exec tsc --noEmit`, Playwright E2E contra el build `server` real (`frontend/e2e`, con `?mobile=1` para la shell móvil), Gradle JVM (`./gradlew :app:testDebugUnitTest`), build/instalación Android (`wails3 task android:build/assemble:apk`, `adb`), verificación manual en TinyDroid/emulador y dispositivo Android real cuando esté disponible. Go (`go test ./internal/... -count=1`, `go vet ./...`) se mantiene como regresión aunque no cambie el backend.

**Target Platform**: Android (TinyDroid/Android 11+ y Android 15+ target 36); la app de escritorio Windows no debe cambiar de comportamiento ni de estilos.

**Project Type**: Aplicación móvil Android con shell WebView + backend Go/Wails y frontend React compartido con escritorio; la UI móvil se monta solo con `isAndroidPlatform()`.

**Performance Goals**: Objetivo mínimo de 60 FPS en scroll y transiciones (≥95 % de fotogramas dentro de 16,7 ms en dispositivo real de gama media; si no está disponible, medir en TinyDroid/emulador y documentar la limitación); animaciones interrumpibles sin bloqueo de entrada ni saltos de layout.

**Constraints**: Objetivos táctiles ≥48 dp; contraste AA en los nueve temas; escalas de texto 100–200 %; ventanas compactas/medianas/expandidas, vertical/horizontal, pantalla dividida/plegable; edge-to-edge con insets de barras/cutout/IME; conservar paletas, tipografías y personalidad de los nueve temas; sin hardcodear colores/estilos en componentes; sin cambios en escritorio; sin dependencias de UI nuevas; sin permisos nuevos; textos en español.

**Scale/Scope**: ~13 componentes móviles existentes (`frontend/src/features/mobile`), `mobile.css` de ~1792 líneas, 9 temas, 8 superficies principales (Inicio, Biblioteca, Descargas, Ajustes, navegación, mini reproductor, reproductor inmersivo, letras/hojas) y matriz de verificación de 9 temas × 3 tamaños de ventana × 2 orientaciones × 3 escalas de texto.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento | Evidencia / decisión |
|---|---|---|
| I. Local-first y privacidad por defecto | PASS | Sin cuentas, telemetría ni permisos nuevos; sin cambios de SQLite; el acento de portada sigue siendo local y la clave/ajustes no se tocan. |
| II. Escritorio primero, Android aislado | PASS | Todo el trabajo vive bajo `features/mobile`, `components/mobile`, `.mobile-shell`/`.m-*`, `isAndroidPlatform()` y `build/android`; los componentes compartidos solo reciben props/variantes opcionales con comportamiento por defecto intacto. Verificación explícita de regresión de escritorio. |
| III. Simplicidad y arquitectura existente | PASS | Se reutilizan React, Zustand, tokens CSS existentes, Wails y el puente Android; no se añaden frameworks de UI, navegación, animación ni dependencias nuevas. No hay cambios de esquema. |
| IV. Pruebas proporcionales y evidencia real | PASS | Pruebas unitarias de layout/tokens/háptica/previews, E2E de viewports/temas, unit test Android para lógica pura, build/instalación y matriz manual con evidencia; se ejecutan suites Go/frontend/E2E existentes. |
| V. Una sola versión y releases acotados | PASS | No se toca el pipeline de release ni los assets; el APK de depuración se reconstruye para validar, sin publicar release. |
| VI. Producto en español, UI minimalista y accesible | PASS | Textos en español; objetivos ≥48 dp; contraste AA; `prefers-reduced-motion`; nombres accesibles; sin emojis; se conservan tokens y temas existentes. |

**Gate result**: PASS. Sin violaciones que justificar; `Complexity Tracking` queda vacío.

## Project Structure

### Documentation (this feature)

```text
specs/004-android-ui-ux-refinement/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones y alternativas
├── data-model.md        # Fase 1: entidades de UI/tokens/auditoría
├── quickstart.md        # Fase 1: guía de validación ejecutable
├── contracts/
│   └── mobile-ui-contract.md  # Contrato de layout, tokens, componentes, puente nativo
├── audit.md             # Hallazgos antes/después y matriz de verificación (implementación)
├── spec.md              # Especificación
└── tasks.md             # Fase 2 (lo crea /speckit-tasks; no aquí)
```

### Source Code (repository root)

```text
frontend/src/
├── components/
│   ├── ui/                       # Primitivas compartidas existentes (no romper escritorio)
│   └── mobile/                   # NUEVO: primitivas móviles reutilizables
│       ├── MobileSurface.tsx
│       ├── MobileListRow.tsx
│       ├── MobileAction.tsx
│       ├── MobileIconAction.tsx
│       ├── MobilePill.tsx
│       ├── MobileSheetFrame.tsx
│       ├── MobileProgress.tsx
│       └── MobileThemePreview.tsx
├── features/mobile/
│   ├── MobileShell.tsx           # Shell adaptativo + slots de layout
│   ├── MobileNavRail.tsx         # NUEVO: rail para mediano/expandido
│   ├── MobileSplitPane.tsx       # NUEVO: dos paneles reutilizable
│   ├── MobileHome.tsx
│   ├── MobileLibraryView.tsx
│   ├── MobileSearchView.tsx
│   ├── MobileSettingsView.tsx
│   ├── MobileMiniPlayer.tsx
│   ├── MobileNowPlaying.tsx
│   ├── MobileSheet.tsx
│   ├── MobileTabBar.tsx
│   ├── MobileTrackList.tsx
│   ├── useAdaptiveLayout.ts      # NUEVO: clases de ventana/contexto
│   ├── useReducedMotion.ts       # NUEVO: preferencia del sistema
│   ├── useSwipeGesture.ts        # NUEVO: gestos cancelables
│   ├── mobile.css                # Tokens estructurales + reglas móviles adaptativas
├── lib/
│   ├── theme.ts                  # Tokens existentes; helper de apariencia claro/oscuro
│   ├── haptics.ts                # NUEVO: wrapper no-op + puente Android
│   └── platform.ts               # Existente
├── stores/
│   ├── themeStore.ts             # Sincroniza apariencia de barras del sistema
│   └── appStore.ts               # Sin cambios de contrato
└── styles/index.css              # Tokens globales; no duplicar paletas

frontend/src/features/settings/ThemeGallery.tsx  # Variante móvil con MobileThemePreview
frontend/src/features/downloads/DownloadsView.tsx # Ajustes móviles de layout (solo shell)

frontend/e2e/
├── mobile.spec.ts                # Existente; ampliar regresiones
└── mobile-adaptive.spec.ts       # NUEVO: viewports, temas, escalas, rail/dos paneles

frontend/src/**/*.test.ts(x)      # Pruebas unitarias nuevas junto a cada módulo

build/android/app/src/main/java/com/wails/app/
├── MainActivity.java             # Insets/edge-to-edge y apariencia de barras
├── WailsJSBridge.java            # Exponer stefaniHaptic/stefaniSystemBars
└── WailsBridge.java              # haptic existente; respetar preferencia del sistema

build/android/app/src/test/java/com/wails/app/
└── *Test.java                    # Pruebas JVM de lógica pura (apariencia/mapeos)

docs/
├── DESIGN_SYSTEM.md              # Sección 8: reglas móviles/tokens/componentes
├── ANDROID.md                    # Insets, háptica, barras, adaptabilidad
└── TESTING.md                    # Matriz y comandos nuevos
```

**Structure Decision**: Se mantiene el frontend único existente y la app Android en `build/android`. La UI móvil queda aislada en `features/mobile` y `components/mobile`; las primitivas compartidas (`components/ui`) no se reescriben. El único código nativo nuevo es el puente de háptica/apariencia de barras y ajustes de insets en `MainActivity`/`WailsJSBridge`, más pruebas JVM puras. No hay cambios en Go ni en SQLite.

## Design

### 1. Sistema de diseño móvil y tokens

- **Tokens de color**: se conservan los tokens semánticos existentes de `frontend/src/styles/index.css` y `THEME_TOKENS` de `frontend/src/lib/theme.ts` para los nueve temas. No se añade una paleta paralela ni se cambian valores de tema.
- **Tokens estructurales móviles**: se añaden variables semánticas bajo `.mobile-shell` en `mobile.css` para objetivo táctil (`--m-touch-min: 48px`), espaciado (`--m-gutter`, `--m-gap-*`), radios (`--m-radius-*`), alturas de cabecera/dock, duraciones y curvas (`--m-motion-*`), y scrims derivados con `color-mix` de tokens del tema. No se usan literales de color en componentes.
- **Primitivas reutilizables** en `frontend/src/components/mobile/`: `MobileSurface`, `MobileListRow`, `MobileAction`, `MobileIconAction`, `MobilePill`, `MobileSheetFrame`, `MobileProgress`, `MobileThemePreview`. Cada una acepta variantes/estados (normal, pulsado, enfocado, deshabilitado, cargando, error) y consume tokens del tema; las superficies existentes se migran de forma incremental sin cambiar su comportamiento.
- **Tema y apariencia**: `theme.ts` expone un helper de apariencia claro/oscuro derivado de la luminancia de tokens existentes (sin valores nuevos); `themeStore` lo usa para avisar al puente Android de los iconos de barras del sistema. El acento de portada sigue pasando por `themeStore`/`applyTheme`; ningún componente móvil lo recalcula ni lo fija.
- **Previsualizaciones móviles**: `ThemeGallery` acepta una variante móvil; en Android renderiza `MobileThemePreview` como miniatura viva no interactiva con componentes reales (cabecera, portada, fila, mini reproductor y tab bar/rail) y `themeVars(id, accent)`. En escritorio se conserva la miniatura SVG actual.

### 2. Layout adaptativo

- **Contexto**: `useAdaptiveLayout` combina `matchMedia`/`ResizeObserver` y orientación para clasificar la ventana en `compact` (<600 CSS px), `medium` (600–839) y `expanded` (≥840), y expone `windowClass`, `orientation`, `isTwoPane` y `fontScale` (si el sistema lo expone). `MobileShell` escribe `data-layout` en `.mobile-shell`.
- **Navegación**: en compacto se conserva `MobileTabBar` con 5 destinos; en mediano/expandido se renderiza `MobileNavRail` con los mismos destinos y el mismo contrato de accesibilidad. El dock mantiene el mini reproductor por encima de la navegación; en rail el mini reproductor se ancla al borde inferior del rail/área de contenido según layout.
- **Dos paneles**: `MobileSplitPane` define dos slots con proporciones adaptables y colapso a una columna en compacto. Se aplica en:
  - Biblioteca: segmentos + lista a la izquierda y la cola actual (`QueuePanel`) en el panel derecho cuando el ancho lo permite; en compacto la cola sigue disponible desde la hoja de Cola.
  - Listas/Colección: navegación de listas/álbum y detalle de pistas a la derecha; reutiliza las vistas existentes dentro de `.mobile-shell`.
  - Reproductor inmersivo: portada/metadatos/controles y letra/cola en dos columnas en expandido; una columna con scroll en compacto.
- **Tipografía y densidad**: sustituir tamaños fijos por unidades relativas/`clamp` en las superficies móviles; las filas crecen con la escala de texto, los textos esenciales hacen wrap y las etiquetas secundarias usan elipsis con nombre accesible completo. El scroll de cada superficie conserva su posición; el contenido reserva espacio para dock/rail/insets.
- **Sin regresiones de escritorio**: `MobileShell` y `components/mobile` solo se importan en la ruta Android/`?mobile=1`; `ThemeGallery` mantiene la salida de escritorio cuando no es móvil.

### 3. Edge-to-edge, insets y navegación

- Se conserva el enfoque actual de `MainActivity.applyEdgeToEdge`: dibujar detrás de barras y aplicar padding al contenedor raíz con `systemBars() | displayCutout()` e `ime()`. Se audita y completa si falta `systemGestures()`/`tappableElement()` o si el IME no reduce correctamente el área de scroll; las hojas y el dock deben respetar el área segura.
- Se añade `stefaniSystemBars("light"|"dark")` al puente JS para que `WindowInsetsControllerCompat` ajuste iconos claros/oscuros al tema activo (hoy se fijan oscuros). `themeStore` lo invoca al iniciar y al cambiar de tema; sin llamada nativa en escritorio.
- Se mantiene el enrutado de Atrás por `window.__stefaniAndroidBack`; se amplía la cobertura a rail, hojas y gestos sin alterar el orden de capas existente.
- `MobileSheet`/`MobileNowPlaying` pasan a usar `MobileSheetFrame`/gesto de arrastre cancelable; el gesto Atrás sigue teniendo prioridad y el gesto horizontal de la app no compite con el borde del sistema.

### 4. Movimiento, gestos y háptica

- **Movimiento**: tokens `--m-motion-fast/normal/slow` y curvas consistentes; animaciones con `transform`/`opacity` y `will-change` acotado; transiciones de pestaña/hoja/rail y expansión del mini reproductor interrumpibles. `useReducedMotion` y la media query existente desactivan animaciones no esenciales; `WavyProgress` conserva su rAF y su respeto a `prefers-reduced-motion`.
- **Gestos**: `useSwipeGesture` con umbral, cancelación y dirección; mini reproductor desliza arriba para abrir el reproductor y abajo para contraer; hojas deslizan abajo para cerrar; la barra de progreso conserva su arrastre y teclado. Los gestos no bloquean el scroll vertical ni el gesto Atrás.
- **Háptica**: `frontend/src/lib/haptics.ts` expone `haptic(type)` con tipos `selection|impact-light|impact-medium|success|warning|error`, no-op fuera de Android y llamada a `window.wails.stefaniHaptic(type)` en Android. `WailsJSBridge` expone el método y `WailsBridge.haptic` se usa respetando `Settings.System.HAPTIC_FEEDBACK_ENABLED` y `hasVibrator()`. Se dispara en acciones clave (play/pausa, seek, tab/rail, abrir hoja, confirmar eliminación), con throttling para evitar ráfagas; no se añade ajuste propio.

### 5. Superficies pulidas

- **Inicio**: hero de «seguir escuchando» con tamaño relativo y portada protagonista; tarjetas/rail adaptables; estados vacío/restaurado con acciones.
- **Biblioteca/Descargas**: segmentos y filas flexibles; `DownloadsView` móvil con filas que envuelven acciones, resumen legible, estados y avisos de espacio; sin scroll horizontal ni texto comprimido.
- **Ajustes**: hub/detalles con rail/columna adaptable; `ThemeGallery` móvil con previews vivas; campos y teclados respetan IME; guardado inmediato intacto.
- **Navegación/mini reproductor**: `MobileTabBar`/`MobileNavRail` con indicador activo y objetivos ≥48 dp; mini reproductor legible, gesto de expansión y progreso sin solaparse con el contenido.
- **Reproductor inmersivo/letras**: composición adaptable (vertical/horizontal/dos columnas en expandido), controles principales al alcance, letra activa con contraste y scroll que respeta el gesto manual; hojas de letra/cola/acerca de con cabecera e insets.

### 6. Auditoría y verificación

- Antes de implementar se crea `specs/004-android-ui-ux-refinement/audit.md` con inventario de superficies, hallazgos priorizados (crítico/alto/medio/bajo) y evidencia (capturas/mediciones) en los nueve temas y al menos tres tamaños. Al cerrar, se añade la evidencia después y la matriz tema × tamaño.
- Pruebas unitarias: `useAdaptiveLayout`, `haptics`, `MobileThemePreview` (9 temas y acento), primitivas móviles, reducción de movimiento y gestos.
- E2E: `mobile-adaptive.spec.ts` con viewports compacto/medio/expandido, vertical/horizontal, rail vs tab bar, dos paneles, temas representativos y ausencia de overflow horizontal; se conservan `mobile.spec.ts` y `downloads.spec.ts`.
- Android: JVM tests para lógica pura; `wails3 task android:build/assemble:apk`; instalación/inspección en TinyDroid; dispositivo real para FPS, insets reales y háptica cuando esté disponible, documentando la limitación si falta.
- Regresión: `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go test . -count=1`, `go vet ./...`, `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build`, `pnpm exec playwright test`.

## Post-Design Constitution Check

Re-evaluado después de la Fase 1 (research, data-model, contracts, quickstart): **PASS**.

- No se añaden dependencias de UI, permisos, telemetría ni cambios de esquema; el puente de háptica reutiliza `WailsBridge.haptic` y el de barras usa la API estándar de insets.
- Todo el código nuevo de interfaz queda aislado en `features/mobile`/`components/mobile` y `.mobile-shell`; las variantes compartidas (`ThemeGallery`, `WavyProgress`) conservan el comportamiento de escritorio por defecto.
- Las pruebas y la matriz de auditoría cubren los nueve temas, tres tamaños de ventana, escalas de texto, insets, movimiento reducido, háptica y regresión de escritorio.
- No hay violaciones ni seguimientos de complejidad pendientes.

## Complexity Tracking

> No hay violaciones de la constitución que justificar. El trabajo se mantiene en el frontend existente y el módulo Android existente, sin nuevos proyectos, dependencias de UI ni cambios de esquema.
