# Guía de estilo de STEFANI

Esta guía es la fuente de verdad del diseño de STEFANI. Describe la identidad,
los tokens reales de `frontend/src/styles/index.css`, los componentes base, la
barra de título integrada y los efectos de ventana. El origen externo antiguo
(la referencia de terceros que vivía en `DESIGN.md`) se retiró y ya no rige
ninguna decisión.

## 1. Identidad y propósito

STEFANI es un reproductor de música de escritorio para escuchar con la letra
sincronizada, la pronunciación y la traducción a la vista. La interfaz es un
instrumento de lectura: superficie oscura de bajo ruido, jerarquía por escalones
de color y hairlines de 1 px, una sola acción primaria (píldora blanca con texto
negro) y un único énfasis reservado para el texto que suena en el modo inmersivo:
la palabra enfatizada es blanco brillante con glow blanco y el resto de la letra
es gris.

La identidad de la ventana es una barra de título propia e integrada (42 px) con
la superficie neutra del tema activo y un único marco de 1 px con tinte vino
alrededor de todo el shell (`--color-window-frame`). La barra no va pintada de
vino: el color de marca queda como borde fino. El resto de la interfaz obedece
al tema activo; el acento puede venir del tema o de la portada, pero nunca cambia
la estructura, los radios ni la iconografía.

Principios:

1. **Silencio visual**: nada decora; cada línea, tarjeta y borde separa o indica
   estado.
2. **Un solo primario**: la acción principal es blanca (oscuro) o tinta (papel);
   el resto son superficies calladas.
3. **La letra manda**: los paneles de contenido no compiten con el verso activo.
4. **Tokens primero**: ningún componente escribe colores literales fuera de
   `index.css`/`theme.ts`; los fallbacks solo se aceptan si están justificados en
   el mismo archivo que los declara.
5. **Accesible por defecto**: foco visible, nombres accesibles obligatorios en
   iconos y contraste AA en texto y controles.


### Inicio: una entrada rápida a la música

- La sesión actual es una franja compacta con portada y una única acción principal.
- Las canciones del feed usan filas cortas en una rejilla que se adapta al ancho. Las colecciones conservan portadas grandes en un carrusel horizontal.
- El panel de letras aparece al cargar una pista. La cola y el panel de información mantienen sus accesos.


### Portadas y movimiento de la interfaz

- Inicio y Biblioteca usan portadas como focos y mantienen las filas de canciones compactas. La zona de lectura tiene una superficie ligeramente distinta de la navegación y el reproductor.
- El encabezado de álbumes, artistas y listas toma un pigmento local de su portada. Al dejarlo atrás en el scroll se conserva una barra compacta con la acción de reproducir. Sin una imagen utilizable se conserva el tono neutro.
- La barra de transporte intercambia portadas decodificadas y suaviza el cambio de color de la onda. Al abrir el inmersivo con portada disponible, una copia temporal enlaza visualmente ambas vistas.
- La cola entra lateralmente. Añadir una pista confirma la acción, y reordenar desplaza las filas afectadas sin cambiar el audio actual. En ventanas compactas, la cola se abre encima del contenido.
- Las transiciones de desplazamiento y la entrada de portada respetan `prefers-reduced-motion`. No se mantiene un bucle de animación para adornos.

## 2. Tokens

Los tokens viven en `@theme` de `frontend/src/styles/index.css` (tema oscuro por
defecto) y se duplican completos en `THEME_TOKENS` de
`frontend/src/lib/theme.ts` para todos los temas. `applyTheme` escribe todos los
tokens en `<html>` al cambiar de tema; un componente nunca necesita saber qué
tema está activo.

### 2.1 Superficie y texto

| Token | Oscuro (`stefani`) | Claro (`papel`) | Uso |
|---|---|---|---|
| `--color-bg` | `#07080a` | `#f5f1e8` | lienzo del shell y paneles |
| `--color-elevated` | `#0d0d0d` | `#fbf8f1` | tarjetas, hero, barra del reproductor |
| `--color-surface` | `#101111` | `#f0ebe0` | filas activas, hover de controles |
| `--color-card` | `#121212` | `#ebe5d8` | modales, tooltips, portada tipográfica |
| `--color-ink` | `#f4f4f6` | `#1d1b17` | texto principal |
| `--color-body` | `#cdcdcd` | `#3b3832` | texto de lectura |
| `--color-muted` | `#a9a9ab` | `#5f5a51` | metadatos |
| `--color-faint` | `#909193` | `#756e62` | metadatos menores |
| `--color-ash` | `#7c7d80` | `#8f8779` | iconos inactivos |
| `--color-line` | `#242728` | `#d8d0c1` | hairline de tarjetas, inputs y divisores |
| `--color-line-soft` | `rgba(255,255,255,0.07)` | `rgba(29,27,23,0.08)` | divisores interiores |
| `--color-line-strong` | `rgba(255,255,255,0.16)` | `rgba(29,27,23,0.2)` | bordes en foco/hover y pistas |
| `--color-accent` | `#ffffff` | `#1d1b17` | única acción primaria, enlace, foco |
| `--color-accent-focus` | `#e8e8e8` | `#3a362e` | hover de la acción primaria |
| `--color-on-accent` | `#000000` | `#fbf8f1` | texto sobre el acento |
| `--color-danger` | `#ff6161` | `#b63a2e` | errores |
| `--color-amber` | `#ffc000` | `#a96500` | favorito marcado en la barra; no se usa en letras |

Cuando el acento es "De la portada", `applyTheme` reemplaza `--color-accent` y
calcula `--color-on-accent` legible (`inkOn`). El resto de tokens no cambia.

### 2.2 Chrome de ventana (barra de título)

Familia propia del chrome; no se usa en el cuerpo de la app.

| Token | Oscuro (`stefani`) | Claro (`papel`) | Uso |
|---|---|---|---|
| `--color-titlebar` | `#0b0c0e` | `#f1ece2` | fondo neutro de la barra de título |
| `--color-titlebar-ink` | `#f4f4f6` | `#1d1b17` | marca, texto y campo de búsqueda |
| `--color-titlebar-muted` | `#9a9a9d` | `#6b655b` | iconos y placeholder |
| `--color-titlebar-line` | `#242728` | `#d8d0c1` | hairline inferior y bordes de campos |
| `--color-titlebar-field` | `rgba(255,255,255,0.06)` | `rgba(29,27,23,0.05)` | fondo del buscador y pill de actualización |
| `--color-titlebar-hover` | `rgba(255,255,255,0.08)` | `rgba(29,27,23,0.07)` | hover de botones y estado activo del engranaje |
| `--color-titlebar-close` | `#c42b1c` | `#c42b1c` | hover del botón cerrar |
| `--color-titlebar-on-close` | `#ffffff` | `#ffffff` | icono sobre el hover de cerrar |
| `--color-window-frame` | `rgba(178,92,106,0.34)` | `rgba(122,54,64,0.30)` | borde de 1 px alrededor del shell (tinte vino) |

La barra usa la superficie neutra del tema (no vino) y el texto mantiene
contraste alto; el único acento vino es el marco fino del shell.

### 2.3 Efectos de ventana

Solo se aplican cuando `<html data-window-effect="...">` es `mica`, `acrylic` o
`transparent`; en `solid` no existen reglas activas y el shell es opaco.

| Token | Oscuro (`stefani`) | Claro (`papel`) | Uso |
|---|---|---|---|
| `--color-window-shell` | `rgba(7,8,10,0.35)` | `rgba(245,241,232,0.55)` | fondo del shell en mica/acrílico |
| `--color-window-panel` | `rgba(13,13,13,0.66)` | `rgba(251,248,241,0.78)` | sidebar, playerbar y panel lateral |
| `--color-window-titlebar` | `rgba(11,12,14,0.86)` | `rgba(241,236,226,0.88)` | barra de título translúcida |
| `--color-window-border` | `rgba(255,255,255,0.14)` | `rgba(29,27,23,0.18)` | borde sutil de paneles |

### 2.4 Forma, tipografía y espaciado

- **Radios**: `--radius-chip: 9999px` (píldoras y avatar), `8px`
  (`--radius-control`, botones e inputs), `10px` (tarjetas y portadas), `16px`
  (`--radius-panel`, paneles y modales), `6px` para filas, chips y controles de
  ventana. El foco usa `2px` de radio extra en el anillo.
- **Bordes**: siempre `1px` con `line`, `line-soft` o `line-strong`; nunca 2 px
  ni degradados decorativos.
- **Tipografía**: Inter variable local (`/inter-variable.woff2`, licencia OFL,
  sin CDN) con `font-feature-settings: "calt","kern","liga","ss03"`.
  - Título de vista (`TopBar`): 40 px / 600 / -0.035em.
  - Hero: 36–44 px / 600 / -0.04em.
  - Sección: 20 px / 500.
  - Cuerpo: 14 px / 400; cuerpo de lectura 15 px / 1.47.
  - Metadatos: 11.5–13 px / 400 en `muted` o `faint`.
  - Etiquetas y botones: 13–14 px / 500. Sin mayúsculas con tracking amplio.
- **Espaciado**: base de 4 px (escala Tailwind: `1`=4, `2`=8, `3`=12, `4`=16,
  `5`=20, `6`=24, `8`=32). Padding horizontal de vista 32 px (`px-8`), gap de
  rejillas 12–24 px, altura de control 32 px (`sm`), 36 px (`md`), 40 px (`lg`).
- **Z-index**: contenido 0–10; divisor de sidebar 10; velo móvil 30; sidebar
  móvil 40; tooltips, dropdown de búsqueda y modales 50. No se inventan valores
  fuera de esa escalera.
- **Sombras**: ninguna en la interfaz. Única excepción: `--shadow-product:
  3px 5px 30px rgba(0,0,0,0.18)` en la portada del modo inmersivo. La
  profundidad normal sale del escalón de superficies.
- **Motion**: transiciones de 120–200 ms en color, opacidad y transformación;
  entrada del inmersivo 260 ms `cubic-bezier(0.22,0.61,0.36,1)`; karaoke 166 ms;
  `active:scale-[0.98]` en botones. Sin bucles ni animaciones de entrada.
  `prefers-reduced-motion: reduce` reduce animaciones y transiciones a 0.001 ms
  y desactiva scroll suave; los switches de brillo/animación de letra respetan
  esa preferencia por defecto.
- **Foco**: `:focus-visible` con anillo de 2 px en `--color-accent` y offset de
  2 px, radio 6 px.

## 3. Componentes base

- **Botón primario** (`Button variant="primary"`): `bg-accent`,
  `text-on-accent`, radio 8 px, alto 32/36/40 px, peso 500. Es la única acción
  de acento en la pantalla (por ejemplo "Guardar cambios").
- **Botón secundario / callado** (`subtle`, `ghost`, `danger`): transparente
  con hairline o sin borde; hover sobre `surface` y `line-strong`; `danger` usa
  borde y texto `danger`.
- **Píldoras de opción**: `rounded-full border px-3.5 py-1.5 text-[13px]`; la
  activa lleva `border-accent bg-accent/6 text-accent` y `aria-pressed="true"`.
  Se usan en grupos con `role="group"` y `aria-label` (Tema, Acento, Efecto de
  ventana, presets de proveedor).
- **Iconos**: `lucide-react` importado como componente React, trazo 1.5–2 px,
  14–16 px en chrome y 16–18 px en contenido. Nada de CDN, fuentes de iconos ni
  SVG remotos. Todo botón solo-icono lleva `aria-label` (y `title` cuando
  aporta ayuda); los decorativos llevan `aria-hidden="true"`.
- **Controles de ventana** (`WindowControls`): Minimizar, Maximizar y Cerrar,
  cada uno de 32 × 42 px, radio 6 px, icono 14–16 px, `aria-label` en español.
  Usan `--color-titlebar-*`: hover neutro `titlebar-hover` y hover de cerrar
  `titlebar-close` con icono `titlebar-on-close`. Solo se renderizan cuando el
  backend informa `desktop: true`; el build de navegador conserva el chrome del
  sistema.
- **Barra del reproductor**: `footer` sólido con `bg-elevated` y hairline
  superior; sin blur en modo sólido.
- **Sidebar**: `aside` con `bg-bg`, hairline derecho, ancho 180–320 px y modo
  plegado de 64 px solo con iconos.
- **Panel de letra**: columna con `bg-bg` y hairline izquierdo; ancho
  arrastrable 320–1100 px.
- **Inmersivo**: superficie propia negra `#0b0b0c`, letra gris y palabra
  enfatizada en blanco brillante con glow blanco; contraste adaptado a la
  luminancia de la portada y la única sombra del sistema.

## 4. Barra de título integrada

`TopNav` es la barra de título de la ventana sin marco:

- Altura fija de **42 px**, fondo neutro `bg-titlebar` (mismo tono que la app,
  no vino), texto `titlebar-ink` y hairline inferior `titlebar-line`. El shell
  completo lleva un marco interior de 1 px con `--color-window-frame` (tinte
  vino sutil). Rejilla de tres columnas: marca a la izquierda, búsqueda global
  centrada (`minmax(0, 520px)`), acciones a la derecha.
- **Arrastre**: el `header` lleva `--wails-draggable: drag`. La marca, el menú
  móvil, el buscador y el bloque de acciones llevan `--wails-draggable:
  no-drag`, de modo que ningún botón ni campo mueve la ventana.
- **Búsqueda**: input de 32 px con fondo `titlebar-field`, borde
  `titlebar-line`, icono `Search` a la izquierda y `Ctrl K` a la derecha. Los
  resultados se abren debajo como `listbox` con los tokens del tema (no del
  chrome) para que se lean igual sobre cualquier superficie.
- **Acciones a la derecha**: pill de actualización (si existe), y a
  continuación el **engranaje de Ajustes inmediatamente pegado a los controles
  de ventana**, sin separador ni hueco visual: comparte altura (32 px), ancho
  (42 px), radio 6 px y tokens con ellos. El engranaje tiene
  `data-testid="titlebar-settings"`, `aria-label="Ajustes"`, `title="Ajustes"` y
  `aria-current="page"` cuando Ajustes está abierto. No hay foto de perfil en
  la ventana: la cuenta vive en Ajustes > Cuenta.
- Los controles de ventana son los propios (la ventana es sin marco); no se
  dibujan dobles controles nativos.

## 5. Efectos de ventana

El efecto se elige en **Ajustes > Apariencia > Efecto de ventana**, se guarda en
la configuración del backend (`SettingsDTO.windowEffect`) y el backend lo aplica
**al crear la ventana** (Mica/Acrílico/transparente). Cambiarlo requiere
reiniciar la aplicación; la interfaz lo avisa con una línea («Se aplica al
reiniciar.») y, mientras tanto, refleja la elección en
`<html data-window-effect="...">` como vista previa. En Ajustes > Apariencia no
se listan descripciones largas por efecto: cada grupo es un título corto y sus
píldoras (Tema, Acento, Efecto de ventana).

| Efecto | Valor | Qué hace | Cuándo usarlo |
|---|---|---|---|
| Sólida | `solid` | Shell opaco con los tokens `bg`/`elevated`; comportamiento por defecto | Uso diario, máximo contraste, menor consumo; único modo garantizado en cualquier SO |
| Mica | `mica` | El backend pinta el fondo Mica de Windows; el shell usa `--color-window-shell` (rgba bajo) y paneles `--color-window-panel`, **sin** `backdrop-filter` | Quien quiere ver el tema del escritorio sin renunciar a legibilidad |
| Acrílico | `acrylic` | El backend pinta Acrylic nativo de Windows (DWM); mismo tinte y paneles que Mica, **sin** `backdrop-filter` CSS (el blur lo hace el compositor) | Profundidad tipo cristal con coste GPU nativo |
| Transparente | `transparent` | Ventana transparente; shell sin fondo y paneles semitransparentes con borde `--color-window-border` | Escritorios con fondo propio o widgets; puede reducir el contraste del contenido |

Reglas CSS (en `frontend/src/styles/index.css`, sin capa para vencer a las
utilidades de Tailwind):

- `mica`/`acrylic`/`transparent` hacen transparente el fondo de `html` y `body`;
  el resto de tokens no cambia.
- `mica` no usa blur CSS; deja ver el material del sistema.
- `acrylic` tampoco usa `backdrop-filter`: el desenfoque lo hace DWM detrás de
  la ventana (`DWMWA_SYSTEMBACKDROP_TYPE`). El CSS solo aplica tintes rgbs; así
  el WebView2 no recalcula blur en cada frame de letra.
- `transparent` no usa blur y marca los bordes de los paneles con
  `--color-window-border`.
- El tema claro (`papel`) usa sus propios tokens de efecto, así que las reglas
  no asumen fondo oscuro.
- `solid` no activa ninguna regla: el DOM y los estilos quedan como antes.

### 5.1 Letras y karaoke

- **Reloj de letra**: se muestra adelantado respecto al audio: +150 ms con
  timings por palabra (`hasWords`) y +115 ms con timings por línea; además el
  offset manual positivo suma («Adelantar la letra»). Constantes en
  `frontend/src/lib/timeline.ts`.
- **Barrido**: ratio 1.6× la duración de la palabra, empezando un 10 % antes y
  recorriendo -20 % a 140 %; borde suave (feather) de 15 puntos con precisión
  decimal, sin redondeo a porcentajes enteros. Para letras sin tiempos por
  palabra, el tiempo se reparte por caracteres entre el inicio de la línea y la
  siguiente (con tope en silencios largos).
- **Énfasis y colores**: el texto base es siempre gris (`--lyric-dim`) y el
  énfasis es blanco (`--lyric-emphasis`) con glow blanco (`--lyric-glow-rgb`);
  no se usa ámbar en las letras. El barrido es un pseudo-elemento
  `::after { content: attr(data-word) }` recortado a texto con un degradado
  blanco→transparente, de modo que cada palabra existe una sola vez en el DOM.
  Al dejar de estar activa la línea, el overlay se desvanece en 420 ms
  conservando su última posición de barrido (`lastActiveTime`).
- **Líneas**: todas usan el mismo componente (`LiveLyricLine`) para que React
  conserve el nodo y las transiciones CSS se animen: opacidad/blur/traslación de
  300 ms al entrar y 560 ms al salir, escala 0.95→1 en 280 ms con curva
  `cubic-bezier(0.22,0.61,0.36,1)`; sin salto vertical por palabra.
- **Scroll**: animación propia por `requestAnimationFrame` con
  `scrollEase` cúbica in-out y duración `scrollDurationMs` entre 420 y 1100 ms
  según la distancia; empieza 500 ms antes de la línea y re-apunta desde la
  posición actual si llega otro cambio. Un wheel/touch/teclado/scrollbar la
  cancela y ofrece «Seguir la letra».
- **Contraste**: `lyricContrast.ts` calcula el pico de brillo de la portada
  procesada × `AMBIENT_DIM`; si supera 0.16 de luminancia sRGB sube el scrim
  negro lo justo para volver a 0.16, y deriva grises con margen AA (≥4.5:1) y
  ≥3.5:1 para notas. El mismo scrim y las variables CSS se comparten entre
  fondo y letras.
- **Materiales**: la transparencia la da DWM; nunca se usa `backdrop-filter`
  sobre paneles o shell (coste alto en WebView2).

### 5.2 Fondo del reproductor inmersivo

**Portada** es la escena predeterminada: la imagen ocupa el lateral y se
desvanece bajo un degradado fijo antes de la letra. No usa WebGL. Conserva
la portada anterior mientras se decodifica la siguiente y solo anima la
transición entre imágenes (240 ms, sin animación con movimiento reducido).
El selector del inmersivo permite volver a **Clásico** sin reiniciar la
pista ni alterar la sincronía. La preferencia se guarda en ese perfil.


- La portada se procesa una vez por pista en `coverArt.ts`: recorte cuadrado a
  64×64, extracción del acento vívido por sectores de tono (con umbral de
  presencia y grises neutros), tinte del 45 % en zonas oscuras hacia ese acento
  y tres pasadas de desenfoque de caja.
- WebGL dibuja una rejilla de 48×48 celdas en una sola llamada; el vertex shader
  aplica un warp de dos octavas de ruido simplex y el fragment shader muestrea
  la textura 64×64, añade viñeta, saturación, contraste, atenuación y dithering.
- En **Clásico**, el lienzo interno se limita a 768×432, sin multiplicar por DPR.
  El fondo dibuja a un objetivo de 30 FPS como máximo aproximado para dejar
  margen a la letra y al transporte, que no están sujetos a ese límite. La
  animación continua del fondo se detiene en pausa, con la ventana oculta o
  con `prefers-reduced-motion`. El fundido de textura dura 1,4 s.
- El dither es espacial y estático (sin parpadeo temporal) y el shader sólo
  actualiza el tiempo y el cruce de textura por frame; sin WebGL queda el
  respaldo 2D de 12×12 (lavado de color suave); en ambos casos los
  degradados/oscurecido son estáticos y no hay desenfoque CSS.

## 6. Qué puede personalizar el usuario y qué no

**Sí es personalizable (Ajustes):**

- Tema: Oscuro y Claro conservan los identificadores `stefani` y `papel` para no perder preferencias. Medianoche (azul), Vino (burdeos), Bosque (verde salvia) y Niebla (claro frío) son paletas adicionales. **Apple** (carbón oscuro `#0F0F10`, superficies `#18181A`/`#212124`/`#2C2C30`, acento primario blanco y acento de control verde `#1ED760`, superficies suaves, píldora flotante con álbum y letras con brillo por palabra) es un tema exclusivo de escritorio en la sección normal de temas; el modo «De la portada» adapta los controles de acento y al volver restaura blanco/verde; Android/móvil conserva sus nueve temas.
- Acento: del tema o calculado de la portada actual.
- Efecto de ventana: sólida, mica, acrílico o transparente (se aplica al
  reiniciar).
- Preferencias de letras (`stefani.lyrics`): tamaño 90–130 %, brillo,
  animación, pronunciación y traducción.
- Catálogo de Fuentes de letras: las 15 fuentes integradas (stream público de
  Better Lyrics, BiniLyrics, QQ Music y KuGou; Unison; NetEase Cloud Music; y
  LRCLib línea/plana/por palabra) se activan, desactivan y ordenan por formato
  (`stefani.lyricSources`). Las dos restantes quedan como disponibles.
- Preferencias de audio, proveedor de IA y cuenta.
- Ancho/plegado de paneles (localStorage) y exportación/importación portátil de
  ajustes.

**No es personalizable:**

- Los tokens estructurales de superficie, tinta, línea, peligro y ámbar.
- El contraste mínimo AA de texto y controles.
- La iconografía (Lucide inline, sin CDN ni fuentes de iconos).
- Los radios, la altura de controles y la escalera de z-index.
- El chrome de la ventana: altura de la barra de título (42 px), marco vino fino,
  posición del engranaje junto a los controles y ausencia de controles nativos
  duplicados.
- La tipografía base (Inter local con `ss03`).

## 7. Reglas de extensión

**Añadir un token**

1. Declara el valor por defecto en `@theme` de `frontend/src/styles/index.css`
   con el prefijo `--color-`, `--radius-`, `--font-` o `--shadow-`.
2. Añade el mismo nombre con su valor a **ambos** presets de `THEME_TOKENS` en
   `frontend/src/lib/theme.ts` (`stefani` y `papel`) y a la lista `TOKEN_NAMES`
   de `theme.test.ts`.
3. Úsalo por la utilidad de Tailwind (`bg-*`, `text-*`, `border-*`) o con
   `var(--token)` en CSS. No escribas literales en componentes.
4. Si el token es de chrome (solo barra de título o ventana), prefíjalo
   `titlebar-`/`window-` y documéntalo en esta guía.

**Añadir una sección de Ajustes**

1. Añade la entrada a `SETTINGS_SECTIONS` en
   `frontend/src/features/settings/catalog.ts` con `id`, `title` y `terms`
   (sinónimos en minúsculas para la búsqueda).
2. Crea un componente de sección con `SectionTitle` y campos con los tokens del
   tema; los controles de opción usan el patrón de píldoras con
   `aria-pressed`.
3. Persiste en `Settings`/`SettingsInput` (`lib/types.ts`) si es configuración
   del backend, o en `localStorage` con clave `stefani.*` si es preferencia del
   equipo (documenta cuál y por qué).
4. Si requiere reinicio, dilo en la propia sección, como hace Efecto de ventana.
5. Añade pruebas en `SettingsView.test.tsx` y actualiza los mocks de
   `Settings`; si tocas tokens o el DOM, actualiza también los tests de
   `lib/theme.test.ts`.

**Añadir un componente**

- Reutiliza `Button`, `IconButton`, `Switch`, `SectionTitle`, `Cover`, `TopBar`
  y los tokens existentes antes de crear uno nuevo.
- Todo control interactivo debe tener nombre accesible y foco visible; los
  `data-testid` estables se conservan si ya los usa el e2e.


## 8. Superficie móvil (Android)

La versión Android no es la interfaz de escritorio encogida: es una composición
propia dentro del mismo mundo visual (`features/mobile/`, `mobile.css`). La
investigación de referencia (mini reproductor sobre barra de pestañas de
Spotify y Apple Music; guía de fondo y MediaSession de Android; Material 3:
3–5 destinos, 48 dp y edge-to-edge) fijó estas reglas:

- **Design Read**: reproductor Android para escucha diaria, lenguaje de sala de
  escucha nocturna, dial `ENERGY 2 / RHYTHM 2 / MOTION 1`. La ambición está en
  la portada y el reproductor completo; el resto se queda callado.
- **Estructura**: cabecera compacta de 56 px solo con el título de la pantalla
  (21 px/640) y botón Volver en subpáginas; sin logo, sin corazón y sin línea
  divisora. Favoritos se alcanza desde el segmento «Favoritas» de Biblioteca.
  Contenido con scroll propio; dock inferior con mini reproductor (portada
  42 px, título/artista, play/pausa, siguiente, línea de progreso de 2 px)
  sobre una barra de 5 pestañas (Inicio, Buscar, Biblioteca, Listas, Ajustes)
  con indicador de píldora en la activa. El contenido nunca queda debajo del
  dock.
- **Reutilización**: Listas, Colección y Favoritos usan sus vistas de escritorio
  dentro de `.mobile-shell`; la capa móvil oculta `.stage-heading` y compacta
  las filas de pistas. Inicio, Buscar, Biblioteca, Ajustes, el mini reproductor,
  el reproductor completo y la hoja son componentes propios.
- **Ajustes**: hub nativo de filas agrupadas con icono, resumen real y chevron
  (patrón de Ajustes de Android y Spotify) que abre pantallas de detalle con
  cabecera y Volver. Cada control guarda al tocarse, sin botón «Guardar
  cambios»; Proveedor de IA guarda presets/modelos al tocar y campos al perder
  el foco. Las tarjetas de tema se apilan a una columna y los objetivos son de
  44–64 px. Los interruptores de Fuentes de letras usan el mismo track de
  44×26 px con knob de 20 px a 3 px del borde (se resetea la propiedad
  `translate` de Tailwind v4 para que no se sume al desplazamiento móvil), se
  oculta la píldora «Integrada» para dar ancho al nombre y las flechas de orden
  suben a 36 px.
- **Reproductor completo**: overlay fijo a pantalla completa, cabecera con
  chevron abajo y contexto «Reproduciendo», portada centrada de hasta 340 px
  (40 dvh), título 24 px, artista en botón, corazón y añadir a lista de 48 px,
  progreso ondulado de la casa, fila shuffle/anterior/play 72 px/siguiente/
  repetir y, debajo, tres iconos sin texto ni borde (Letra, Cola y Acerca de
  con Sparkles) al mismo peso que los controles de transporte. Sin selector de
  volumen. Fondo: la portada al 34 % con máscara degradada y un scrim al color
  del lienzo; sin blur decorativo. El modal de añadir a lista vive por encima
  del reproductor (z-index 40/50 frente a 28/30 de las capas móviles).
- **Hoja**: Letra, Cola y Acerca de se abren como hoja a pantalla completa
  (`role="dialog"`) con cabecera propia; se oculta la cabecera interna de
  `SidePanel` para no duplicar títulos y se desactiva el separador de ancho.
- **Tokens y forma**: solo tokens del tema activo; radios 8–16 px; una sola
  acción primaria blanca (píldora del hero y botón de play); el único borde de
  marca es el marco vino del shell; sin sombras salvo `--shadow-product` en la
  portada del reproductor. Transiciones 120–160 ms, hoja/overlay 260 ms
  `cubic-bezier(.22,.61,.36,1)`; `prefers-reduced-motion` las elimina.
- **Estado vacío de Inicio**: si hay pista restaurada pero aún no hay
  biblioteca, el hero muestra la portada y debajo «Tu biblioteca» con Importar
  audio / Buscar música reales.
- **Design system móvil (004)**: tokens estructurales `--m-*` bajo `.mobile-shell`
  (objetivo táctil 48 px, espaciado, radios, duración/curva), primitivas en
  `frontend/src/components/mobile/` y registro de superficies en
  `frontend/src/features/mobile/surfaces.ts`. Los componentes móviles no usan
  colores literales; el color viene de los tokens del tema y del acento de
  portada cuando el modo es «De la portada».
- **Layout adaptativo**: `useAdaptiveLayout` clasifica compacto (<600), mediano
  (600–839) y expandido (≥840). En compacto se usa la barra inferior de 5
  destinos; en mediano/expandido aparece `MobileNavRail` y Biblioteca/Listas/
  Reproductor pueden usar dos paneles (`MobileSplitPane`); Biblioteca muestra la
  cola actual en el panel derecho.
- **Previsualizaciones móviles**: `ThemeGallery variant="mobile"` usa `MobileThemePreview` (miniatura viva no interactiva con componentes reales y `themeVars`) para los nueve temas; escritorio conserva la miniatura SVG y añade Apple en la sección normal (siete estándar + tres de desarrollador).
- **Movimiento, gestos y háptica**: `useReducedMotion` y
  `prefers-reduced-motion` eliminan animaciones no esenciales; mini reproductor
  y hojas aceptan gesto de arrastre cancelable; `haptic()` usa el puente Android
  `stefaniHaptic` solo en acciones clave y respeta la preferencia del sistema.
