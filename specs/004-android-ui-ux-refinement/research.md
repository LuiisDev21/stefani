# Research: Refinamiento integral de UI/UX Android

**Feature**: `004-android-ui-ux-refinement` | **Date**: 2026-12-31

## Decisions

### D-001 — Adaptación por clases de ventana sin dependencia de UI

- **Decision**: clasificar la ventana en `compact` (<600 CSS px), `medium` (600–839) y `expanded` (≥840) con `matchMedia`/`ResizeObserver` en `useAdaptiveLayout`; `MobileShell` publica `data-layout` y alterna `MobileTabBar` (compacto) con `MobileNavRail` (mediano/expandido). Los dos paneles se implementan con un `MobileSplitPane` propio que colapsa a una columna en compacto.
- **Rationale**: sigue los principios de Material 3 Adaptive (clases de tamaño de ventana, navegación adaptable) sin añadir una librería de layout; el proyecto ya usa React + CSS y `mobile.css` tiene container queries. Mantiene la barra inferior de 5 destinos en teléfono y la identidad STEFANI.
- **Alternatives considered**: (a) mantener siempre la barra inferior — rechazado por la clarificación y por desaprovechar tabletas/plegables; (b) usar una librería de layouts adaptativos — rechazada por la constitución (sin dependencias de UI nuevas); (c) duplicar la UI de escritorio con media queries — rechazada porque ya existe una shell móvil propia y el escritorio debe quedar aislado.

### D-002 — Sistema de componentes móvil sobre tokens existentes

- **Decision**: conservar `index.css`/`theme.ts` como fuente de tokens de color de los nueve temas; añadir tokens estructurales (objetivo táctil 48 px, espaciado, radios, duración/curva) bajo `.mobile-shell` y crear primitivas en `frontend/src/components/mobile/` que consuman esos tokens y los del tema activo. Refactorizar las superficies móviles para usarlas; no reescribir `components/ui` ni componentes de escritorio.
- **Rationale**: cumple «design tokens semánticos» y «sin colores hardcodeados» sin romper los temas existentes ni el aislamiento de escritorio. Los tokens de color ya son semánticos (`--color-bg`, `--color-ink`, etc.) y se aplican por `applyTheme`; los tokens estructurales no dependen del tema y no necesitan nueve variantes.
- **Alternatives considered**: (a) crear un conjunto completo de tokens de color nuevos por tema — rechazado porque duplicaría paletas y arriesgaría cambios visuales; (b) usar solo clases Tailwind en JSX — insuficiente para tipografía relativa, container queries y estados complejos; (c) adoptar una librería de componentes Material — rechazada por la identidad visual y la constitución.

### D-003 — Previsualizaciones móviles vivas

- **Decision**: `ThemeGallery` recibe una variante móvil que renderiza `MobileThemePreview` con `themeVars(id, accent)` y componentes reales de la shell (cabecera, portada, fila, mini reproductor, navegación) en miniatura no interactiva. En escritorio se mantiene la miniatura SVG actual.
- **Rationale**: la clarificación exige miniaturas vivas no interactivas con tokens reales y sensibles al modo de acento; reutilizar componentes y tokens evita capturas desactualizadas y permite probar los nueve temas con Testing Library.
- **Alternatives considered**: capturas estáticas por tema — rechazadas por quedarse obsoletas y no reflejar el acento; vista previa interactiva — rechazada por complejidad y riesgo de interacciones anidadas en Ajustes.

### D-004 — Acento de portada y contraste

- **Decision**: mantener `themeStore`/`applyTheme` como única fuente del acento; los componentes móviles consumen `--color-accent` y derivados. Auditar literales de color en `features/mobile` y `components/mobile` y sustituirlos por tokens o `color-mix` de tokens del tema. El modo «Del tema» no usa portada; el modo «De la portada» aplica el acento solo a los elementos previstos y vuelve al acento del tema cuando no hay portada o no cumple contraste (comportamiento existente que se conserva y se prueba).
- **Rationale**: evita dos caminos de color y respeta la configuración de cada tema; `theme.ts` ya calcula el contraste de tinta y `themeStore` maneja la carrera de portadas.
- **Alternatives considered**: derivar el acento dentro de cada componente — rechazado por duplicación y colores inconsistentes; fijar colores por tema en CSS móvil — rechazado por hardcodeo y ruptura de temas.

### D-005 — Edge-to-edge, insets y apariencia de barras

- **Decision**: mantener el padding del contenedor raíz de `MainActivity.applyEdgeToEdge` con `systemBars() | displayCutout()` + `ime()`, y auditar si hace falta incluir `systemGestures()`/`tappableElement()` y el comportamiento de hojas/IME. Añadir al puente JS `stefaniSystemBars("light"|"dark")` para que `WindowInsetsControllerCompat` ajuste los iconos de barras al tema activo; `themeStore` lo invoca al iniciar/cambiar tema. No se cambia el mecanismo de Atrás (`window.__stefaniAndroidBack`).
- **Rationale**: el edge-to-edge ya existe y funciona en TinyDroid; el problema real es la apariencia de iconos fija y la cobertura de insets en estados concretos. Mantener el padding nativo evita introducir CSS `env(safe-area-inset-*)` duplicado en WebView.
- **Alternatives considered**: resolver insets solo con CSS `env()` — no fiable en WebView/TinyDroid; dibujar contenido detrás de barras sin padding — rompería legibilidad y scroll; cambiar a `WindowCompat` con `decorFitsSystemWindows(true)` — perdería edge-to-edge.

### D-006 — Háptica nativa sin ajuste propio

- **Decision**: exponer `stefaniHaptic(type)` en `WailsJSBridge` y usarlo desde `frontend/src/lib/haptics.ts`; reutilizar `WailsBridge.haptic` respetando `Settings.System.HAPTIC_FEEDBACK_ENABLED` y `hasVibrator()`. En escritorio y entornos sin puente es no-op. Disparar solo en acciones clave con un throttle breve; sin interruptor en Ajustes.
- **Rationale**: el proyecto ya tiene `WailsBridge.haptic` y efectos predefinidos de Android; solo falta exponerlo al JS y respetar la preferencia del sistema. La clarificación descarta un ajuste propio.
- **Alternatives considered**: `navigator.vibrate` — poco fiable en WebView y sin control fino; añadir preferencia en Ajustes — rechazada por la clarificación; vibración en cada interacción — rechazada por ruido y batería.

### D-007 — Movimiento y gestos

- **Decision**: tokens de movimiento en `mobile.css` (`--m-motion-fast/normal/slow`, curvas), `useReducedMotion` y la media query existente; animar `transform`/`opacity`; `useSwipeGesture` para mini reproductor/hojas con umbral y cancelación; conservar `WavyProgress` y su rAF. El gesto Atrás del sistema sigue siendo la prioridad; los gestos horizontales no se añaden si compiten con el borde.
- **Rationale**: logra fluidez y sensación nativa sin dependencias de animación; respeta `prefers-reduced-motion` y la accesibilidad; evita animar layout.
- **Alternatives considered**: librería de animaciones (Framer Motion) — dependencia nueva no justificada; transiciones CSS en todas las propiedades — riesgo de jank; gestos globales de swipe entre pestañas — conflicto con Atrás/scroll.

### D-008 — Estrategia de verificación

- **Decision**: Vitest/Testing Library para lógica y componentes; Playwright con `?mobile=1` para viewports compacto/medio/expandido, orientaciones, rail vs tab bar, dos paneles, temas y overflow; Gradle JVM para lógica Android pura; build/instalación en TinyDroid; dispositivo Android real para FPS, insets reales y háptica cuando esté disponible. La matriz manual y las capturas antes/después se guardan en `specs/004-android-ui-ux-refinement/audit.md`.
- **Rationale**: el repo ya usa Vitest/Playwright contra el build `server` real; `?mobile=1` permite montar la shell móvil sin dispositivo. TinyDroid no dibuja barras reales ni háptica, por lo que esas comprobaciones se marcan como limitadas si no hay dispositivo físico.
- **Alternatives considered**: solo pruebas manuales — no previene regresiones; solo Playwright — no cubre háptica/insets nativos; exigir dispositivo real para todo — bloquea el entorno actual y contradice la clarificación.

### D-009 — Aislamiento de escritorio

- **Decision**: todo cambio de UI móvil vive en `features/mobile`, `components/mobile`, `.mobile-shell`/`.m-*` y `isAndroidPlatform()`. Los cambios en componentes compartidos se limitan a props/variantes opcionales (`ThemeGallery variant`, `WavyProgress` sin cambios de comportamiento por defecto) y se prueban con la suite de escritorio. Los cambios nativos se limitan a `build/android`.
- **Rationale**: la constitución exige que Android no altere escritorio; la shell móvil ya está separada y el `?mobile=1` permite probar sin tocar la ruta de escritorio.
- **Alternatives considered**: unificar la UI móvil y escritorio — fuera de alcance y riesgo alto; cambiar `App.tsx` para ambos — ya existe el gate `isAndroidPlatform()`.

## Open Questions

Ninguna. Las cinco decisiones de alcance se resolvieron en `/speckit-clarify` y están integradas en `spec.md`; las decisiones técnicas restantes son de implementación y se documentan arriba.
