# Data Model: Tema Apple para escritorio

## Entidades

### Tema Apple

Representa el tema de escritorio solicitado.

| Campo | Tipo | Regla |
|-------|------|-------|
| `id` | identificador de tema | Debe ser exactamente `apple`. |
| `label` | texto visible | Debe ser exactamente `Apple`. |
| `description` | texto en español | Descripción breve para la tarjeta de Apariencia. |
| `appearance` | `dark` o `light` | Debe ser `dark`, derivado de un fondo oscuro. |
| `scope` | plataforma | `desktop` en esta entrega; no se incluye en el catálogo móvil. |
| `tokens` | conjunto de 30 tokens | Todas las claves de color del sistema de temas, sin valores vacíos. |

**Descripción propuesta**: «Carbón oscuro con acentos verdes, superficies suaves y
reproductor flotante.»

### Preferencia de apariencia

Representa la selección del usuario.

| Campo | Tipo | Regla |
|-------|------|-------|
| `themeId` | identificador | Uno de los temas de escritorio; se guarda en `stefani.theme`. |
| `accentMode` | `theme` o `cover` | Se conserva tal como lo gestiona la app. |
| `coverAccent` | color hexadecimal o nulo | Lo calcula la app desde la portada; no se persiste como parte del tema. |
| `windowEffect` | efecto existente | No se modifica al cambiar de tema. |

**Transiciones**:

1. Seleccionar Apple en escritorio → aplicar los tokens al documento y
   persistir `stefani.theme = "apple"`.
2. Cambiar a otro tema → aplicar y persistir el nuevo identificador; Apple deja
   de estar activo y los demás temas conservan sus tokens.
3. Reiniciar → cargar `stefani.theme`; si es `apple` en escritorio, restaurarlo.
4. Cargar `apple` en Android/móvil o en un entorno donde no esté disponible →
   normalizar a `stefani` sin borrar otras preferencias.

### Superficie de referencia

Cada vista de escritorio donde Apple debe ser reconocible: Inicio, barra
lateral/top bar, búsqueda, biblioteca, playlist/colección, lista de canciones,
descargas, radio/autoplay (panel de cola), Ajustes, reproductor inferior,
reproducción/letras y estados auxiliares (vacío, carga, error, diálogo, menú,
toast). Todas comparten los mismos tokens; ninguna debe conservar colores
heredados de otro tema.

## Tokens de Apple

Las 30 claves deben existir con el mismo nombre que en el resto de temas. La
paleta aprobada es:

| Token | Valor | Uso |
|-------|-------|-----|
| `--color-bg` | `#0f0f10` | Fondo principal casi negro. |
| `--color-elevated` | `#18181a` | Superficie elevada / barras. |
| `--color-surface` | `#212124` | Superficie secundaria. |
| `--color-card` | `#2c2c30` | Tarjetas y superficies altas. |
| `--color-ink` | `#f5f5f5` | Texto principal y títulos. |
| `--color-body` | `#e4e4e7` | Texto de cuerpo. |
| `--color-muted` | `#a1a1aa` | Metadatos y texto secundario. |
| `--color-faint` | `#9898a1` | Texto auxiliar. |
| `--color-ash` | `#93939c` | Texto terciario. |
| `--color-line` | `#3a3a40` | Bordes y separadores. |
| `--color-line-soft` | `#27272b` | Separadores suaves. |
| `--color-line-strong` | `#3a3a40` | Bordes activos. |
| `--color-accent` | `#ffffff` | Acento primario neutro por defecto. |
| `--color-accent-focus` | `#e5e5e5` | Foco / hover del acento. |
| `--color-on-accent` | `#0f0f10` | Texto sobre acento. |
| `--color-danger` | `#f87171` | Errores. |
| `--color-amber` | `#fbbf24` | Advertencias. |
| `--color-titlebar` | `#0f0f10` | Barra de ventana. |
| `--color-titlebar-ink` | `#f5f5f5` | Texto de barra. |
| `--color-titlebar-muted` | `#a1a1aa` | Texto secundario de barra. |
| `--color-titlebar-line` | `#27272b` | Línea de barra. |
| `--color-titlebar-field` | `#212124` | Campo de búsqueda. |
| `--color-titlebar-hover` | `#2c2c30` | Hover de barra. |
| `--color-titlebar-close` | `#dc2626` | Cierre de ventana. |
| `--color-titlebar-on-close` | `#ffffff` | Icono de cierre. |
| `--color-window-shell` | `rgba(15, 15, 16, 0.50)` | Shell translúcido. |
| `--color-window-panel` | `rgba(24, 24, 26, 0.85)` | Paneles translúcidos. |
| `--color-window-titlebar` | `rgba(15, 15, 16, 0.96)` | Barra translúcida. |
| `--color-window-border` | `#3a3a40` | Borde de ventana. |
| `--color-window-frame` | `rgba(62, 62, 68, 0.50)` | Marco de ventana. |

El acento de control verde `#1ED760` se aplica en interruptores, sliders y
progreso mediante variables derivadas de la capa Apple; no sustituye a los 30
tokens del sistema. Cuando el modo de acento de portada está activo, los
controles primarios y de acento consumen `--color-accent`/`--color-on-accent` y
al volver al acento del tema restauran el blanco/verde propios de Apple.

## Reglas de validación

- `THEME_TOKENS.apple` debe tener exactamente las mismas claves que los otros
  temas (30 tokens).
- `themeAppearance("apple")` debe devolver `dark`.
- La relación de contraste de `ink`, `body`, `muted`, `faint`, `ash` y `accent`
  sobre `--color-card` debe ser ≥ 4.5:1; `--color-on-accent` sobre
  `--color-accent` y `--color-accent-focus` también ≥ 4.5:1; el gris de barra
  `--color-titlebar-muted` sobre `--color-titlebar` también ≥ 4.5:1.
- El acento de portada válido sustituye `--color-accent` y elige un
  `--color-on-accent` legible mediante la lógica existente; un color inválido o
  ausente conserva el acento neutro de Apple. El documento expone
  `data-stefani-accent="cover"` cuando el acento proviene de la portada y
  `data-stefani-accent="theme"` en caso contrario.
- El identificador `apple` nunca debe aparecer en la lista de temas móviles.
- El tema no crea datos persistidos nuevos: reutiliza las claves de apariencia
  existentes y no guarda información de red, cuenta ni telemetría.
