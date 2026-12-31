# Mobile UI Contract

**Feature**: `004-android-ui-ux-refinement` | **Version**: 1.0 | **Date**: 2026-12-31

Contrato de interfaz para la shell móvil Android. Aplica solo a `features/mobile`, `components/mobile` y el puente Android; no modifica la interfaz de escritorio.

## 1. Adaptive layout

| Ventana | Rango (CSS px) | Navegación | Composición |
|---|---|---|---|
| Compacta | `< 600` | `MobileTabBar` con 5 destinos: Inicio, Buscar, Biblioteca, Listas, Ajustes | Una columna; scroll propio; mini reproductor sobre la barra |
| Mediana | `600–839` | `MobileNavRail` con los mismos 5 destinos | Columna adaptable; dos paneles en superficies que lo admiten |
| Expandida | `≥ 840` | `MobileNavRail` | Dos paneles donde aporte: Biblioteca, Listas/Colección y Reproductor |

**Reglas**

- `MobileShell` expone `data-layout="compact|medium|expanded"` y `data-orientation="portrait|landscape"`.
- Cambiar de clase, orientación o postura conserva ruta, reproducción, selección y posición de scroll.
- En dos paneles, el panel principal conserva el scroll; el secundario es independiente y se colapsa/oculta en compacto.
- En Biblioteca (mediano/expandido), el panel izquierdo contiene segmentos + lista y el panel derecho la cola actual (`QueuePanel`); en compacto la cola sigue disponible desde la hoja de Cola. En Listas/Colección el panel derecho muestra el detalle de la lista/álbum; en Reproductor muestra letra/cola.
- Todo control interactivo mide ≥48 px en sus dimensiones táctiles; el contenido reserva espacio para dock/rail, barras del sistema, cutout e IME.
- No hay scroll horizontal no intencional; los textos esenciales hacen wrap y las etiquetas secundarias pueden usar elipsis solo con nombre accesible completo.

## 2. Tokens semánticos

**Color (fuente: tema activo, sin cambios de valores)**

`--color-bg`, `--color-elevated`, `--color-surface`, `--color-card`, `--color-ink`, `--color-body`, `--color-muted`, `--color-faint`, `--color-ash`, `--color-line`, `--color-line-soft`, `--color-line-strong`, `--color-accent`, `--color-accent-focus`, `--color-on-accent`, `--color-danger`, `--color-amber`, y los tokens de ventana/título existentes.

**Estructura (fuente: `.mobile-shell`, no varía por tema)**

`--m-touch-min: 48px`; `--m-gutter`; `--m-gap-xs/sm/md/lg`; `--m-radius-sm/md/lg`; `--m-header-height`; `--m-motion-fast` (120ms), `--m-motion-normal` (160ms), `--m-motion-slow` (260ms); curvas `--m-ease-standard`, `--m-ease-emphasized`.

**Reglas**

- Los componentes no usan colores, sombras, radios ni duraciones literales; consumen tokens del tema y estructurales.
- Los scrims/overlays se derivan con `color-mix` de tokens del tema; no se introduce una paleta paralela.
- El acento de portada solo se aplica si el modo de acento es «De la portada» y hay color válido; en «Del tema» o sin portada se usa `--color-accent` del tema.
- Todo texto/control cumple contraste AA en los nueve temas.

## 3. Componentes móviles

| Componente | Contrato mínimo |
|---|---|
| `MobileSurface` | Superficie con radio/fondo/ borde opcional por token; variantes `plain`, `card`, `sheet`; sin sombra arbitraria. |
| `MobileListRow` | Fila con avatar/portada, título, subtítulo y acción(es); `min-height` relativo; soporta wrap de acciones y estado seleccionado. |
| `MobileAction` | Acción textual; variantes `primary` (única por vista), `subtle`, `ghost`, `danger`; estados normal/pulsado/foco/deshabilitado/cargando. |
| `MobileIconAction` | Acción de icono con `aria-label` obligatorio; objetivo ≥48 px; `aria-pressed` cuando alterna. |
| `MobilePill` | Segmento/chip seleccionable con `aria-pressed`; estado activo por token, no solo por color. |
| `MobileSheetFrame` | Hoja/capa con cabecera, cierre accesible, gesto de arrastre cancelable, respeto de insets y foco inicial. |
| `MobileProgress` | Progreso/seek accesible por teclado y lector; conserva `WavyProgress` en el reproductor; no bloquea scroll. |
| `MobileThemePreview` | Miniatura viva no interactiva; `themeId`, `accentMode`, `coverAccent`; usa componentes reales y `themeVars`; `aria-hidden` o etiqueta del tema. |

Todos los componentes aceptan `data-testid` estables cuando los tests existentes los usan; ningún componente móvil importa componentes de escritorio que alteren su layout.

## 4. Puente nativo Android

```text
window.wails.stefaniHaptic(type: "selection" | "impact-light" | "impact-medium" | "success" | "warning" | "error"): void
window.wails.stefaniSystemBars(appearance: "light" | "dark"): void
```

- `stefaniHaptic`: no-op si no existe el puente, si el dispositivo no tiene vibrador o si `Settings.System.HAPTIC_FEEDBACK_ENABLED` está desactivado. No añade permisos. No hay ajuste propio en Ajustes.
- `stefaniSystemBars`: actualiza `WindowInsetsControllerCompat.setAppearanceLightStatusBars/NavigationBars`; `themeStore` lo llama al iniciar y al cambiar de tema. En escritorio no se invoca.
- `MainActivity.applyEdgeToEdge` mantiene `systemBars() | displayCutout()` + `ime()` en el contenedor raíz; cualquier insets adicional (`systemGestures()`/`tappableElement()`) se añade solo si la validación demuestra que hace falta.
- El gesto/botón Atrás sigue llamando a `window.__stefaniAndroidBack()` y cierra en orden: selector → hoja → reproductor → búsqueda → subpágina → pestaña/Inicio.

## 5. Movimiento y háptica

- Duraciones: fast 120 ms, normal 160 ms, slow 260 ms; curvas estándar/énfasis; animaciones de `transform`/`opacity`, interrumpibles y sin bloquear la entrada.
- `prefers-reduced-motion: reduce` elimina o acorta animaciones no esenciales; `WavyProgress` deja de animar la onda.
- Háptica solo en: play/pausa, seek, cambio de pestaña/rail, apertura de hoja y confirmación de eliminación; throttle breve; nunca en scroll ni información.
- Objetivo de rendimiento: 60 FPS en scroll/transiciones; ≥95 % de fotogramas ≤16,7 ms en dispositivo real de gama media (o evidencia documentada en TinyDroid/emulador si falta).

## 6. Temas y previsualizaciones

- Nueve temas obligatorios: Oscuro, Claro, Medianoche, Vino, Bosque, Niebla, ARTPOP, Joanne y Paradise; mismas paletas, tipografías y carácter.
- `ThemeGallery` en Android usa `MobileThemePreview` para los nueve temas; la miniatura refleja el modo de acento activo y no es interactiva.
- En escritorio `ThemeGallery` conserva la miniatura SVG actual; no se cambia su contrato visual.
- Cambiar de tema actualiza todas las superficies y la apariencia de barras del sistema; persiste la elección existente.

## 7. Verificación mínima

- Viewports: `360×800` (compacto), `720×1000` (mediano), `1100×800` (expandido), `800×360` (horizontal compacto/medio), `1100×700` (horizontal expandido).
- Escalas de texto: 100 %, 130 %, 200 % (navegador con `html { font-size }` y Android con `font_scale`).
- Temas: los nueve; como mínimo un tema claro, uno oscuro y uno de desarrollador en cada viewport, y la matriz completa en la auditoría.
- Criterios: sin overflow horizontal no intencional, sin texto esencial recortado, sin solapamiento con dock/barras/IME, objetivos ≥48 px, foco visible, `data-layout` correcto, rail en mediano/expandido y tab bar en compacto.
