# Implementation Plan: Tema Apple para escritorio

**Branch**: `main` (feature slug: `006-apple-desktop-theme`) | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)

## Summary

Añadir un tema oscuro llamado **Apple** al selector de Apariencia de la app de
escritorio, inspirado en los prototipos aportados: fondo casi negro (`#0F0F10`),
superficies carbón (`#18181A`/`#212124`/`#2C2C30`), acento primario blanco y
acento de control verde (`#1ED760`), portadas como fuente de color, tarjetas
redondeadas, bordes finos, reproductor inferior flotante tipo cápsula y una vista
de letras en dos columnas con karaoke y brillo por palabra. La solución reutiliza el sistema de tokens de temas existente
(`THEME_TOKENS` + `applyTheme`), añade una capa CSS acotada al shell de escritorio
(`.app-shell`) y mantiene los nueve temas actuales y Android/móvil intactos. No
se añaden dependencias, backend, permisos ni telemetría.

## Technical Context

**Language/Version**: TypeScript 5.9, React 19, Vite 8, Tailwind 4, CSS nativo de la app; sin cambios en Go.

**Primary Dependencies**: El sistema existente de temas (`frontend/src/lib/theme.ts`, `useThemeStore`) y los componentes de escritorio ya presentes (`App`, `Sidebar`, `TopNav`, `PlayerBar`, `CollectionHeader`, `HomeView`, `ImmersiveView`/`StudyPanel`). Sin librerías nuevas.

**Storage**: `localStorage` con las claves existentes `stefani.theme` y `stefani.accent`; no se toca SQLite, `config.json` ni el almacén de secretos.

**Testing**: Vitest + Testing Library para tokens, contraste, tienda de tema, galería y aislación móvil; Playwright para el flujo real de Apariencia, persistencia y capturas de escritorio; `pnpm exec tsc --noEmit` y `pnpm build`. No requiere pruebas Go ni dispositivo físico.

**Target Platform**: App de escritorio Wails 3 en Windows (plataforma probada); Android/móvil queda fuera de alcance y debe permanecer sin cambios.

**Project Type**: Aplicación de escritorio con frontend React y backend Go existente; esta feature es exclusivamente de presentación en el frontend.

**Performance Goals**: Aplicar Apple o volver a otro tema en < 1 s, sin recarga ni parpadeo perceptible; sin scroll horizontal no intencional en 1280×720, 1440×900 y 1920×1080; animaciones no esenciales desactivadas con reducción de movimiento.

**Constraints**: Solo escritorio en esta entrega; sin dependencias nuevas; sin cambios de comportamiento en reproducción, biblioteca, descargas, catálogo, cuentas ni Android; contraste WCAG AA (texto normal ≥4.5:1, grande/componentes ≥3:1); funciona sin conexión y sin cuenta; textos en español.

**Scale/Scope**: 1 tema nuevo de escritorio (10 temas de escritorio en total; 9 en móvil); 30 tokens de color existentes; 3 historias de usuario, 14 requisitos funcionales y 7 criterios de éxito de la spec; superficies principales: Inicio, barra lateral, búsqueda/top bar, biblioteca, playlists/colecciones, listas, descargas, radio/autoplay (panel de cola), Ajustes, reproductor inferior, reproducción/letras y estados auxiliares.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Evaluación | Estado |
|-----------|------------|--------|
| I. Local-first y privacidad por defecto | La preferencia vive en el `localStorage` existente; sin red, cuenta, telemetría ni secretos. | PASS |
| II. Escritorio primero, Android aislado | Apple es solo escritorio; la galería móvil conserva sus nueve temas y el CSS se acota a `.app-shell`; no se tocan rutas nativas Android. | PASS |
| III. Simplicidad y arquitectura existente | Se reutilizan tokens, tienda y galería; solo se añade un set de tokens, una hoja CSS acotada y la separación de listas desktop/mobile. Sin dependencias nuevas ni refactors fuera de alcance. | PASS |
| IV. Pruebas proporcionales y evidencia real | Pruebas unitarias de tokens/contraste/tienda/galería, Playwright del flujo de Apariencia y capturas de revisión visual; no se afirma nada sin ejecutarlo. | PASS |
| V. Una sola versión y releases acotados | No se modifica el pipeline de release ni versiones; el cambio se valida con build/pruebas y se publica solo cuando se decida. | PASS |
| VI. Producto en español, UI minimalista y accesible | Textos en español; contraste AA, foco visible, reducción de movimiento y navegación por teclado forman parte de los criterios de aceptación. | PASS |

Resultado: **sin violaciones**. No se necesita justificar complejidad adicional ni enmendar la constitución. La comprobación se repite tras el diseño (ver más abajo).

## Project Structure

### Documentation (this feature)

```text
specs/006-apple-desktop-theme/
├── plan.md              # Este archivo
├── research.md          # Decisiones técnicas de Phase 0
├── data-model.md        # Entidades, tokens y reglas de validación
├── contracts/
│   └── theme-contract.md # Contrato de UI/tema Apple
├── quickstart.md        # Escenarios de validación ejecutables
└── tasks.md             # Se genera después con /speckit-tasks
```

### Source Code (repository root)

```text
frontend/src/
├── lib/
│   ├── theme.ts                     # Catálogo, tokens, IDs y funciones de tema
│   └── theme.test.ts                # Tokens, contraste, IDs, persistencia
├── stores/
│   ├── themeStore.ts                # Selección, persistencia y aislamiento Android
│   └── themeStore.test.ts           # Cambio, persistencia, fallback y acento
├── features/settings/
│   ├── ThemeGallery.tsx             # Galería desktop/mobile y tarjeta Apple
│   ├── ThemeGallery.test.tsx        # 10 desktop / 9 mobile, selección de Apple
│   ├── theme-gallery.css            # Ajustes visuales de la tarjeta si hacen falta
│   └── SettingsView.test.tsx        # Apariencia con Apple
├── components/mobile/
│   └── MobileThemePreview.test.tsx  # Regresión: móvil sigue con nueve temas
├── styles/
│   └── apple-theme.css              # Capa visual Apple acotada a .app-shell
├── App.tsx                          # Importa la capa CSS desktop

frontend/e2e/
└── apple-theme.spec.ts              # Flujo real de Apariencia y capturas

docs/
├── DESIGN_SYSTEM.md                 # Documenta el tema desktop Apple
├── ROADMAP.md                       # Estado de la apariencia de escritorio
└── TESTING.md                       # Evidencia de pruebas de la feature
```

**Structure Decision**: Se mantiene la estructura real del frontend existente. La
lógica de catálogo/persistencia vive en `lib/theme.ts` y `stores/themeStore.ts`;
la galería en `features/settings/ThemeGallery.tsx`; los ajustes visuales que no
se expresan solo con tokens viven en una hoja nueva `styles/apple-theme.css`
importada desde `App.tsx`; la documentación de producto y validación se actualiza
en `docs/`. No se crean paquetes, módulos ni dependencias nuevas.

## Design

Antes de cerrar la implementación, la revisión visual de `SC-003` se contrasta
con la rúbrica medible de `contracts/theme-contract.md` (radios, bordes, sombras,
buscador, reproductor, playlist, letras y estados), además de revisar las
capturas de Inicio, playlist, letras y Ajustes en los tres tamaños de ventana
del plan.

### 1. Catálogo de temas y aislamiento desktop/mobile

- Mantener `THEME_IDS`/`STANDARD_THEME_IDS`/`DEVELOPER_THEME_IDS` como el
  catálogo existente de nueve temas que consume la vista móvil.
- Añadir `APPLE_THEME_ID = "apple"` y `DESKTOP_THEME_IDS` (los nueve existentes
  más Apple); `ThemeId` incluye Apple para tipos y tokens. `isThemeId`,
  `normalizeThemeId`, `themeVars`, `themeAppearance` y `THEME_LABELS`/
  `THEME_DESCRIPTIONS`/`THEME_TOKENS` reconocen Apple.
- `ThemeGallery` usa las listas separadas: en escritorio muestra los nueve
  temas actuales más Apple (7 estándar + 3 desarrollador, con Apple en la
  sección estándar) y en móvil sigue mostrando exactamente los nueve actuales.
- `themeStore` valida Apple en escritorio; si una preferencia `apple` aparece en
  Android/móvil, cae al tema por defecto sin romper la app. El guard usa la
  bandera de plataforma existente, no una suposición por ancho de ventana.
- `nextThemeId` y las pruebas asociadas se actualizan al catálogo de escritorio
  sin alterar el orden de los nueve temas móviles.

### 2. Paleta y tokens de Apple

- Definir el set completo de 30 tokens con la paleta carbón de
  `data-model.md`: fondo casi negro `#0F0F10`, superficies escalonadas
  `#18181A`/`#212124`/`#2C2C30`, tinta `#F5F5F5`, texto secundario gris
  `#A1A1AA` y bordes `#3A3A40`.
- Usar el acento primario neutro (`--color-accent: #ffffff`) y el acento de
  control verde (`#1ED760`) como valores del tema; dejar que el modo existente
  «Color de acento: De la portada» sobrescriba `--color-accent` y
  `--color-on-accent` con la lógica actual y que los controles Apple consuman
  esos tokens cuando el acento proviene de la portada, restaurando el acento
  neutro/verde al volver al acento del tema.
- Añadir Apple a las pruebas de contraste de tokens existentes: todos los textos
  de la paleta sobre `--color-card` y los pares acento/on-accent deben superar
  4.5:1; el fondo oscuro debe clasificarse como apariencia `dark`.
- La vista previa de la galería usa los mismos tokens; si el `ThemeThumbnail`
  necesita un matiz propio de Apple, se resuelve con tokens/color-mix, sin
  duplicar una paleta paralela.

### 3. Capa visual acotada para escritorio

`frontend/src/styles/apple-theme.css` se importa después de
`listening-room.css`/`window-material.css`. Todos sus selectores quedan bajo
`html[data-stefani-theme="apple"] .app-shell` y descendientes, con dos
excepciones acotadas al mismo atributo de tema: el contenido del portal Radix
de `SelectMenu` (`.stefani-select-content`/`.stefani-select-item`, que se monta
fuera de `.app-shell`) y las clases `immersive-apple-*` del diálogo inmersivo,
que solo existen en escritorio. `.mobile-shell` nunca recibe estas reglas
porque Android/móvil no aplica el tema Apple (fallback a `stefani`).

Ajustes previstos, siempre partiendo de los tokens y sin duplicar la paleta:

- **Shell y navegación**: fondo del shell y `stage-workspace` casi negro con
  superficie carbón y brillo sutil; sidebar en `#18181A` con borde fino; opción
  activa en pastilla redondeada; buscador superior en forma de cápsula con borde
  y fondo elevados; grupos de navegación con la jerarquía existente. Con Mica,
  Acrílico o Transparente, sidebar y columna principal dejan pasar el material
  del sistema.
- **Inicio y tarjetas**: sin tarjetas de acceso que dupliquen la barra lateral o
  la búsqueda global; la sección «Escuchar ahora» muestra la reproducción actual
  y la biblioteca real, con tarjetas y carátulas de radios suaves, separación
  amplia, metadatos atenuados y sin sombras pesadas; las portadas aportan el
  color; estados vacío/carga/error usan la misma superficie y tipografía.
- **Playlist/colección y listas**: encabezado con portada redondeada, título
  grande, metadatos secundarios y acciones en píldora; filas de canciones con
  miniatura, columnas alineadas, aire vertical y separadores hairline; hover y
  selección coherentes.
- **Reproductor inferior**: convertir el `PlayerBar` en una cápsula flotante
  real centrada en la columna principal, con contenedor transparente y márgenes
  respecto a sidebar/panel lateral, borde fino, fondo oscuro, sombra discreta
  (blur ≤48 px, opacidad ≤0,35) y título/artista/álbum, sin romper el layout
  flexible ni la barra de progreso.
- **Letras y modo inmersivo**: aplicar la paleta/estructura de dos columnas de
  las referencias en `StudyPanel`/`ImmersiveView`, con karaoke palabra por
  palabra, la palabra activa en blanco brillante con halo y las vecinas
  atenuadas; respetar los estilos de contraste adaptativo ya existentes cuando
  la letra se calcula desde la portada.
- **Estados y controles**: foco visible, `select`/menús/diálogos/toasts,
  sliders, switches y botones deshabilitados deben seguir usando los tokens y
  mantener contraste; no se sobrescriben animaciones ni comportamiento funcional.
- **Reducción de movimiento**: la hoja no introduce animaciones nuevas; las
  existentes siguen cubiertas por la media query global y se comprueba que
  Apple no añade transiciones no deseadas.

### 4. Verificación, accesibilidad y documentación

- Unitarias: tokens completos para Apple, contraste, `isThemeId`, carga/
  persistencia, acento de portada, guard Android y galería (10 desktop / 9
  mobile, tarjeta Apple seleccionable, sin Apple en móvil).
- E2E de escritorio: abrir Ajustes > Apariencia, seleccionar Apple, comprobar
  `data-stefani-theme="apple"` y tokens aplicados; recargar y verificar
  persistencia; volver a un tema existente; revisar Inicio, una playlist y
  reproducción/letras con capturas; medir ausencia de scroll horizontal en
  1440×900 (y comprobar los otros tamaños en el mismo flujo o capturas).
- Revisión visual manual de las cuatro superficies principales frente a las
  imágenes de referencia, registrando capturas y cualquier desviación en
  `validation.md`/`docs/TESTING.md`.
- Documentar Apple en `docs/DESIGN_SYSTEM.md` y `docs/ROADMAP.md`; registrar
  comandos y evidencia en `docs/TESTING.md`.
- No se requiere dispositivo físico ni cambios Go/Android; la regresión móvil se
  cubre con las pruebas existentes de `ThemeGallery`/`MobileThemePreview` y los
  E2E móviles.

## Complexity Tracking

No hay violaciones de la constitución que justificar; no se añade complejidad
arquitectónica ni dependencias.

## Post-Design Constitution Check

- **I. Local-first/privacidad**: PASS — preferencia local existente, sin red ni secretos.
- **II. Escritorio primero/Android aislado**: PASS — listas separadas, guard Android y CSS bajo `.app-shell`.
- **III. Simplicidad/arquitectura existente**: PASS — tokens + hoja CSS + galería; sin dependencias.
- **IV. Pruebas proporcionales/evidencia real**: PASS — Vitest, Playwright y revisión visual registrada.
- **V. Una sola versión/releases**: PASS — sin cambios de versión ni pipeline.
- **VI. Producto en español/UI accesible**: PASS — textos en español, contraste AA, foco y reducción de movimiento.

Sin infracciones; el diseño puede pasar a `/speckit-tasks`.
