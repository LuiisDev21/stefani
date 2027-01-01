# Phase 0 Research: Tema Apple para escritorio

## Contexto

La spec 006 pide un tema de escritorio llamado **Apple**, basado en las tres
imágenes de referencia: una app de música oscura con fondo casi negro, paneles
superficies carbón, tipografía clara, tarjetas redondeadas, reproductor inferior
flotante tipo cápsula, encabezado de playlist con portada grande y una vista de
reproducción/letras en dos columnas con la línea activa brillante.

El repositorio ya tiene un sistema de temas declarativo:

- `frontend/src/lib/theme.ts` define los nueve temas actuales (`THEME_IDS`), sus
  etiquetas, descripciones y los 30 tokens de color; `applyTheme` los escribe
  sobre `document.documentElement`.
- `frontend/src/stores/themeStore.ts` persiste `stefani.theme`, aplica el tema y
  mantiene el modo de acento (`theme`/`cover`).
- `frontend/src/features/settings/ThemeGallery.tsx` muestra la galería; la
  variante móvil usa `MobileThemePreview` y hoy espera nueve tarjetas.
- `frontend/src/styles/index.css`, `listening-room.css` y `window-material.css`
  consumen los tokens; el layout de escritorio vive bajo `.app-shell`, mientras
  Android usa `.mobile-shell`.

## Decisiones

### D1. Reutilizar tokens + capa CSS acotada, sin nuevo motor de temas

**Decisión**: Apple será un set completo de los mismos 30 tokens en
`THEME_TOKENS`, más una hoja `frontend/src/styles/apple-theme.css` para los
aspectos que no son solo color (forma del reproductor flotante, radios de
tarjetas/encabezados, separadores y composición de letras).

**Rationale**: El sistema de tokens ya cubre toda la app y permite cambiar de
tema sin que los componentes conozcan el tema activo. Las referencias piden
algunas diferencias de forma y elevación que no se expresan solo con colores;
una hoja acotada evita modificar la lógica de negocio o duplicar componentes.

**Alternativas consideradas**:
- Añadir clases condicionales en cada componente: más cambios, más riesgo de
  regresiones y difícil de mantener.
- Crear un segundo sistema de variables: rompe la constitución de simplicidad y
  duplica la paleta.
- Cambiar solo los tokens: insuficiente para el reproductor flotante y la
  composición de las referencias.

### D2. Separar catálogo de escritorio y catálogo móvil

**Decisión**: Conservar `THEME_IDS` (los nueve temas actuales) como catálogo
móvil existente; añadir `APPLE_THEME_ID = "apple"` y `DESKTOP_THEME_IDS` (nueve
+ Apple). `ThemeId` reconoce ambos para tipos y tokens; `isThemeId` acepta Apple;
`ThemeGallery` usa la lista de escritorio en escritorio y la de nueve en móvil.
`themeStore` impide que Apple se aplique en Android y cae a `stefani` si una
preferencia guardada lo contiene en esa plataforma.

**Rationale**: La spec exige que Android/móvil conserve exactamente sus nueve
temas. Cambiar `THEME_IDS` globalmente haría que `MobileThemePreview` y la
galería móvil incorporaran Apple y romperían el aislamiento. La lista separada
mantiene compatibilidad con las pruebas y permite que el catálogo de escritorio
tenga diez temas.

**Alternativas consideradas**:
- Añadir Apple a `STANDARD_THEME_IDS`: la galería móvil lo mostraría; rechazado.
- Detectar móvil solo por ancho de ventana: frágil; la constitución pide usar
  `isAndroidPlatform()` y el aislamiento de shell; rechazado.
- Ocultar Apple en CSS: la tarjeta seguiría existiendo en el DOM móvil y sería
  accesible por teclado; rechazado.

### D3. Paleta carbón oscura con acento verde de control

**Decisión**: Usar la paleta de `data-model.md`: fondo `#0f0f10`, superficies
`#18181a`/`#212124`/`#2c2c30`, tinta `#f5f5f5`, texto secundario `#a1a1aa`,
bordes `#3a3a40`, acento primario neutro `#ffffff` y acento de control verde
`#1ed760`. El color de portada sigue funcionando mediante el modo de acento
existente y se refleja en los controles primarios, sliders, interruptores y
progreso.

**Rationale**: Los prototipos aportados muestran una interfaz de superficies
carbón neutras, texto blanco/gris, acento verde reservado para controles y
portadas como principal color. Un acento primario neutro evita competir con las
carátulas y conserva la lógica de contraste del tema oscuro. Las pruebas de
tokens verifican los umbrales WCAG AA; cuando hay acento de portada, el texto
sobre el acento se elige con la lógica existente (`inkOn`) y al volver al tema
se restauran los valores propios de Apple.

**Alternativas consideradas**:
- Mantener la paleta azul-grafito inicial: fue descartada por el usuario al
  aportar los prototipos de referencia; los artefactos se actualizan para no
  dejar intención duplicada.
- Copiar colores exactos de una captura: las imágenes tienen compresión y
  variación por portada; se elige una paleta semántica coherente y comprobable.

### D4. Acotar todos los estilos Apple al shell de escritorio

**Decisión**: Selectores bajo `html[data-stefani-theme="apple"] .app-shell` (y
descendientes dentro de `.app-shell`), con la hoja importada después de
`listening-room.css` y `window-material.css` en `App.tsx`. No se usan selectores
globales sobre `body`, `.mobile-shell` ni `html` que afecten a Android.

**Rationale**: `App.tsx` devuelve `<MobileShell />` antes de montar `.app-shell`;
por tanto, cualquier selector que exija `.app-shell` queda inactivo en Android.
La capa `window-material.css` tiene selectores `html[data-window-effect]` y debe
quedar por debajo de la capa Apple para que el reproductor flotante y las
superficies mantengan su tratamiento cuando el usuario elige Mica/Acrílico; la
capa Apple deja transparentes sidebar y columna principal cuando el efecto no es
sólido, y conserva la píldora flotante opaca para no perder legibilidad.

**Alternativas consideradas**:
- Estilos sin scope con `data-stefani-theme`: afectarían al shell móvil si el
  valor `apple` llegara a Android; rechazado.
- Modificar `window-material.css` con reglas Apple: mezcla responsabilidades y
  dificulta el mantenimiento; rechazado.

### D5. Verificación proporcionada a una feature visual

**Decisión**: Combinar pruebas automáticas y revisión visual:
- Vitest: paleta completa, contraste, `isThemeId`, persistencia, fallback
  Android, acento de portada, galería 10/9 y selección de Apple.
- Playwright: flujo real en Apariencia, persistencia tras recarga, cambio a otro
  tema, ausencia de overflow en 1280×720, 1440×900 y 1920×1080, capturas de
  Inicio/playlist/letras/Ajustes en los tres tamaños y cobertura de descargas,
  autoplay/radio, menús, notificaciones, estados vacío/carga/error, foco y
  efectos de ventana.
- Revisión manual: comparar las capturas con las referencias y con la rúbrica
  visual medible de `contracts/theme-contract.md`; registrar evidencia y
  desviaciones en `validation.md`/`docs/TESTING.md`.

**Rationale**: El criterio visual de la spec no se satisface solo con un test de
tokens; la revisión de capturas es la evidencia adecuada. No se necesita
dispositivo físico ni backend porque el alcance es escritorio y el tema es
local.

**Alternativas consideradas**:
- Solo snapshot de tokens: no detecta un reproductor mal posicionado o texto
  ilegible; rechazado.
- Solo revisión manual: no protege persistencia, aislamiento móvil ni
  regresiones de temas existentes; rechazado.

### D6. Documentación y límites de alcance

**Decisión**: Actualizar `docs/DESIGN_SYSTEM.md` y `docs/ROADMAP.md`, y registrar
la evidencia en `docs/TESTING.md`. Apple es solo escritorio en esta entrega; no
se anuncia como tema móvil ni se modifica Android.

**Rationale**: La constitución exige actualizar la documentación afectada en el
mismo cambio y la spec incluye FR-014. Mantener el límite explícito evita que
una futura convergencia lo interprete como funcionalidad faltante.

## Incógnitas

Sin incógnitas pendientes: la spec fija el nombre, el alcance de escritorio, la
referencia visual y el aislamiento de Android; las decisiones de paleta y
estructura se resuelven en este documento y en `data-model.md`.
