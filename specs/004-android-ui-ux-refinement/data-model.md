# Data Model: Refinamiento integral de UI/UX Android

**Feature**: `004-android-ui-ux-refinement` | **Date**: 2026-12-31

Este feature es de interfaz y no añade tablas, columnas ni migraciones. Las entidades siguientes describen el modelo de diseño, estado efímero y evidencia de auditoría; las entidades persistentes existentes (temas en `localStorage`, ajustes, SQLite) no cambian.

## ThemePreset

Representa uno de los nueve temas existentes.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | `ThemeId` | Uno de `stefani`, `papel`, `medianoche`, `vino`, `bosque`, `niebla`, `artpop`, `joanne`, `paradise`; inmutable. |
| `label` | string | Etiqueta visible en español (`Oscuro`, `Claro`, …); se conserva. |
| `tokens` | `Record<string, string>` | Conjunto completo de tokens de color existente en `THEME_TOKENS`; no se alteran valores. |
| `appearance` | `"light" \| "dark"` | Derivado de la luminancia de los tokens del tema para sincronizar iconos de barras del sistema; no es un valor de paleta nuevo. |
| `accentMode` | `"theme" \| "cover"` | Preferencia existente `stefani.accent`; el tema no la sobreescribe. |

**Validación**: todo `ThemeId` debe tener exactamente el mismo conjunto de tokens que los demás; los tests de `theme.test.ts` verifican la lista completa. Cambiar de tema no crea ni migra datos.

## DesignToken

Token semántico consumido por componentes móviles.

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | Prefijo `--color-` para color (fuente: tema) o `--m-` para estructura/movimiento (fuente: `.mobile-shell`). |
| `category` | `"color" \| "spacing" \| "radius" \| "touch" \| "motion" \| "elevation"` | Determina dónde se declara. |
| `value` | string | Color: valor del tema activo; estructura: valor CSS global (p. ej. `48px`, `160ms`). Sin literales en componentes. |
| `themeScoped` | boolean | `true` solo para color; los tokens estructurales no varían por tema. |

**Reglas**: los componentes no leen valores crudos de color; usan `var(--color-*)` o `var(--m-*)`. Los tokens de color se mantienen en `index.css`/`theme.ts`; los estructurales viven bajo `.mobile-shell` y no afectan al escritorio.

## MobileComponentSpec

Contrato de una primitiva de `frontend/src/components/mobile/`.

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | `MobileSurface`, `MobileListRow`, `MobileAction`, `MobileIconAction`, `MobilePill`, `MobileSheetFrame`, `MobileProgress`, `MobileThemePreview`. |
| `variants` | string[] | Variantes visuales acotadas; por defecto una sola acción primaria. |
| `states` | string[] | `default`, `pressed`, `focus`, `disabled`, `loading`, `error`; todos usan tokens. |
| `minTarget` | number | ≥48 (dp/px CSS) para controles interactivos. |
| `accessibleName` | boolean | Obligatorio en acciones de icono; `aria-pressed`/`aria-current` donde aplique. |
| `themeAware` | boolean | `true`; no acepta colores literales como prop. |

## AdaptiveContext

Contexto derivado en tiempo de ejecución por `useAdaptiveLayout`; no se persiste.

| Campo | Tipo | Reglas |
|---|---|---|
| `windowClass` | `"compact" \| "medium" \| "expanded"` | `<600`, `600–839`, `≥840` CSS px. |
| `width` / `height` | number | Dimensiones actuales de la ventana; se actualizan con `ResizeObserver`. |
| `orientation` | `"portrait" \| "landscape"` | Derivada del ancho/alto. |
| `twoPane` | boolean | `true` en mediano/expandido cuando la superficie lo admite y el ancho lo permite. |
| `fontScale` | number | Escala de texto si el entorno la expone; `1` por defecto. |
| `reducedMotion` | boolean | Preferencia del sistema; `true` desactiva animaciones no esenciales. |
| `insets` | `{top,right,bottom,left}` | Área segura reportada por el contenedor/insets nativos; el layout reserva espacio. |

**Transiciones**: cambiar de clase de ventana u orientación conserva la ruta, la reproducción, la selección y el scroll; no reinicia la shell.

## MobileSurface

Superficie o capa de la app Android.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | `"home" \| "library" \| "downloads" \| "settings" \| "search" \| "playlists" \| "collection" \| "favorites" \| "mini-player" \| "now-playing" \| "lyrics" \| "queue" \| "about"` | Identificador estable para auditoría/pruebas. |
| `layout` | `Record<WindowClass, "single" \| "split">` | Compacto siempre `single`; mediano/expandido pueden ser `split` en Biblioteca, Listas, Colección y Reproductor. |
| `states` | `("empty" \| "loading" \| "error" \| "offline" \| "content")[]` | Toda superficie debe cubrir los estados aplicables. |
| `scrollOwner` | string | Contenedor con scroll propio; nunca comparte scroll con la shell. |
| `preservesOnResize` | boolean | `true` para ruta, selección, scroll y reproducción. |

## ThemePreview

Miniatura viva de un tema en Ajustes > Apariencia.

| Campo | Tipo | Reglas |
|---|---|---|
| `themeId` | `ThemeId` | Uno de los nueve temas. |
| `accentMode` | `"theme" \| "cover"` | Refleja la preferencia activa. |
| `coverAccent` | string \| null | Solo se usa si `accentMode === "cover"` y hay color válido. |
| `interactive` | boolean | Siempre `false`; es una miniatura no interactiva. |
| `components` | string[] | Cabecera, portada, fila, mini reproductor, navegación; reutiliza primitivas reales. |

## HapticEvent

Acción que solicita respuesta háptica.

| Campo | Tipo | Reglas |
|---|---|---|
| `action` | `"play-pause" \| "seek" \| "tab" \| "sheet-open" \| "delete-confirm"` | Solo acciones clave; no scroll ni información. |
| `type` | `"selection" \| "impact-light" \| "impact-medium" \| "success" \| "warning" \| "error"` | Mapea a efectos predefinidos de Android; `selection`/`impact-light` para seek/tab, `impact-medium` para play/pausa/hoja, `warning`/`error` para confirmación/error. |
| `systemGated` | boolean | `true`; respeta `HAPTIC_FEEDBACK_ENABLED` y `hasVibrator()`; no-op si no está disponible. |
| `throttleMs` | number | Ventana breve para evitar ráfagas en seek/gestos; no bloquea la acción. |

## AuditFinding

Hallazgo de la auditoría visual/táctil.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | `AUD-001`, … |
| `surface` | string | Superficie afectada. |
| `severity` | `"critical" \| "high" \| "medium" \| "low"` | Críticos/altos/medios se resuelven; bajos se documentan. |
| `context` | string | Tema, tamaño de ventana, orientación, escala de texto o densidad. |
| `evidenceBefore` / `evidenceAfter` | string | Captura/medición reproducible. |
| `status` | `"open" \| "fixed" \| "deferred"` | Solo `low` puede quedar `deferred`. |

## Relaciones y persistencia

- `ThemePreset` 1—N `DesignToken` de color; `DesignToken` estructural es global y no pertenece a un tema.
- `MobileComponentSpec` consume `DesignToken`; `ThemePreview` compone componentes reales para un `ThemePreset` y un modo de acento.
- `AdaptiveContext` determina el `layout` de cada `MobileSurface`; `HapticEvent` se dispara desde acciones de componentes/superficies.
- `AuditFinding` referencia una `MobileSurface` y un contexto de verificación.
- No hay cambios en `data/stefani.db`, migraciones, claves de `localStorage` ni contratos Go; no se requiere limpieza de datos.
