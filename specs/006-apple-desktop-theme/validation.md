# Validation: Tema Apple para escritorio

**Feature**: `006-apple-desktop-theme` | **Fecha**: 2027-01-01

## Aprobación de dirección visual

El usuario aportó prototipos visuales y pidió ajustar el tema a esa referencia:
paleta carbón `#0F0F10`/`#18181A`/`#212124`/`#2C2C30`, acento primario blanco,
acento de control verde `#1ED760`, Inicio sin accesos duplicados, píldora
flotante real, letra en dos columnas con karaoke/brillo y aplicación a toda la
app. `spec.md`, `plan.md`, `data-model.md`, `research.md`,
`contracts/theme-contract.md` y `quickstart.md` se reconciliaron con esta
dirección aprobada; la intención ya no es la paleta azul-grafito inicial.

## Resultado automatizado

- **Vitest**: `pnpm test -- --run` → **68 archivos / 365 pruebas pasadas**.
- **TypeScript y build**: `pnpm exec tsc --noEmit` y `pnpm build` → **ok**.
- **Playwright completo**: **75 passed (3.4 m)** contra el backend Go real y el
  perfil E2E aislado.
- **E2E específico**: `e2e/apple-theme.spec.ts` → **6/6 passed**:
  1. selección de Apple con tiempo medido `<1 s`, `data-stefani-theme="apple"`,
     tokens, foco visible, estado activo, disponibilidad offline/sin cuenta y
     persistencia tras recarga; retorno a un tema existente.
  2. Inicio, playlist, Ajustes e inmersivo en 1280×720, 1440×900 y 1920×1080:
     sin overflow horizontal, reproductor flotante fuera de sidebar/panel,
     píldora con sombra ≤48 px/0,35, icono play/pausa visible, álbum en
     `.transport-album`, tabla de playlist, menú contextual de pista (clic
     derecho) que abre el selector de listas, karaoke con halo activo, cápsulas
     y reducción de movimiento.
  3. Descargas con error de red y estado vacío, foco ≥2 px en el botón Cerrar
     del error, interruptor de reproducción automática (radio/autoplay) con
     señal activa además del color, menú Select (portal Radix) con superficie
     Apple, foco visible en trigger y opción resaltada, retorno de foco con
     Escape, carga de búsqueda con foco visible y estado sin resultados.
  4. acento de portada aplicado a controles primarios y de acento
     (`--apple-primary`/`--apple-accent`), restauración al acento del tema y
     efectos de ventana Mica/Acrílico/Transparente con shell transparente y
     píldora opaca; vuelta a Sólida.
  5. foco de teclado ≥2 px en búsqueda, navegación, transporte y botón «Listo»
     del diálogo de listas, estado activo no dependiente solo del color,
     reproducción deshabilitada antes de cargar pista y estados habilitados
     después.
  6. aislamiento móvil: con `stefani.theme=apple` guardado y `?mobile=1`, el
     shell móvil vuelve a `stefani`, no recibe tokens ni estilos Apple y no se
     borra la preferencia guardada.
- **Regresión móvil/escritorio**: `ThemeGallery` móvil conserva 9 tarjetas y
  `MobileThemePreview` 9 vistas; la suite móvil completa pasa. La suite de
  escritorio conserva los 7 temas de la sección normal (6 existentes + Apple) y
  3 en la sección del desarrollador.

## Matriz de criterios de éxito

| Criterio | Evidencia | Resultado |
|----------|-----------|-----------|
| **SC-001** | `apple-theme.spec.ts` mide la selección de Apple y su repintado en `<1 s`; `themeStore.test.ts` y `SettingsView.test.tsx` cubren la aplicación. | Cumple |
| **SC-002** | `apple-theme.spec.ts` mide ida/vuelta Apple ↔ Medianoche en `<1 s`, recarga y comprueba persistencia; `theme.test.ts`/`themeStore.test.ts` cubren almacenamiento. | Cumple |
| **SC-003** | Capturas por tamaño en `screenshots/apple-{home,playlist,immersive,settings}-{1280x720,1440x900,1920x1080}.png`, más capturas base; revisión visual frente a los prototipos y la rúbrica de `theme-contract.md`. | Cumple |
| **SC-004** | `theme.test.ts` verifica contraste ≥4.5:1 de tokens; `apple-theme.spec.ts` verifica foco ≥2 px, `aria-current`, `aria-pressed`, cambio de clase del interruptor, halos de palabra activa y reducción de movimiento. | Cumple |
| **SC-005** | E2E mide `documentElement`/`#main-content` sin overflow y caja del reproductor dentro de 1280×720, 1440×900 y 1920×1080; capturas de las cuatro superficies en los tres tamaños. | Cumple |
| **SC-006** | Pasan `ThemeGallery.test.tsx`, `MobileThemePreview.test.tsx`, `mobile-themes.spec.ts` y las 74 pruebas E2E, incluidas todas las móviles; Apple no está en el catálogo móvil. | Cumple |
| **SC-007** | `apple-theme.spec.ts` aplica el tema con contexto offline y comprueba que no hay solicitudes HTTP externas; la preferencia vive en `localStorage`. | Cumple |

## Alcance visual implementado

- **Paleta**: `#0F0F10` de fondo, `#18181A` sidebar/elevated, `#212124`
  contenedor/búsqueda, `#2C2C30` contenedor alto, `#F5F5F5` texto, `#A1A1AA`
  Variant, `#3A3A40` borde, `#FFFFFF` primario, `#1ED760` acento de control.
- **Inicio**: sidebar carbón `#18181A` sin rótulo desbordado, barra superior de
  56 px con historial y búsqueda en píldora, título 36 px, sección «Escuchar
  ahora» con la tarjeta de reproducción actual y «Tu biblioteca» con pistas
  reales; sin tarjetas de acceso duplicadas con la sidebar; rail de portadas y
  píldora de reproducción flotante.
- **Playlist/colección**: degradado carbón/azul sutil superior, portada de
  192 px, título de 36 px, acciones en píldora, tabla integrada con encabezados
  y columnas, hover de fila `#212124`/70 %.
- **Modo inmersivo**: dos columnas 5/7 centradas en 1152 px, fondo degradado
  `#2C2C30 → #212124 → #0F0F10`, portada grande, título/metadatos de 15/13 px,
  scrubber, controles bajo la portada, letra de 36 px con barrido karaoke
  palabra por palabra y halo reforzado en la palabra activa; cápsula superior
  izquierda, volumen arriba a la derecha y cápsula inferior derecha.
- **Toda la app**: tokens y reglas aplicados a Inicio, Biblioteca, Favoritos,
  Listas (listado y detalle), Descargas, radio/autoplay del panel de cola,
  Ajustes (secciones, nav, tarjetas de temas, interruptores verdes, sliders,
  proveedor de IA, audio, letras), paneles laterales (letra, cola, acerca de),
  selectores (incluido el portal Radix), diálogos, modales, búsqueda, avisos,
  estados vacío/carga/error y foco de teclado. Se conservan las nueve vistas
  móviles.

## Ronda de pulido (feedback de uso real)

- Se eliminó el rótulo `STEFANI` de la barra lateral Apple que se desbordaba y
  competía con el título de la vista.
- Se quitaron en Apple las tarjetas «Biblioteca / Favoritos / Listas / Buscar»
  de Inicio por duplicar la navegación y la búsqueda global.
- El botón play/pausa del reproductor y del inmersivo tiene icono oscuro
  explícito (`--apple-on-primary`) en reposo, hover, foco y activo.
- La barra del reproductor es una píldora realmente flotante: el contenedor
  `footer.app-playerbar` es transparente, sin borde ni sombra, y la píldora vive
  en `.transport-layout`; se posiciona solo sobre la columna central con
  `--stage-sidebar-width` y `--stage-sidepanel-width`, no tapa sidebar/panel y
  el contenido reserva espacio inferior para hacer scroll hasta el final.
- En el inmersivo se restauró el karaoke: palabras no cantadas atenuadas,
  barrido a énfasis y halo blanco reforzado en la palabra activa.
- La sombra de la cápsula y superficies flotantes se ajustó a blur 48 px y
  opacidad 0,35; el E2E comprueba ambos valores.
- El reproductor Apple muestra álbum en `.transport-album` además de título y
  artista.

## Convergencia T025–T031

- **T025**: artefactos de la feature reconciliados con la paleta carbón/verde y
  el Inicio sin accesos duplicados; aprobación registrada arriba.
- **T026**: `applyTheme` expone `data-stefani-accent="theme|cover"`; Apple usa
  `--apple-primary: var(--color-accent)` y, con portada, `--apple-accent:
  var(--color-accent)`. Pruebas: `theme.test.ts` (atributo y tokens),
  `themeStore.test.ts` (portada/restauración) y E2E de controles + restauración.
- **T027**: E2E ampliado a Descargas, autoplay/radio, menús, toast, estados
  vacío/carga/error, capturas por tamaño y mediciones `<1 s`; se corrigió el
  estilo del portal Radix (`SelectMenu`) usando tokens globales.
- **T028**: E2E de foco ≥2 px y señales activas no cromáticas (`aria-current`,
  `aria-pressed`, clase de knob, estados habilitado/deshabilitado) sin fallos
  detectados en búsqueda, navegación y transporte.
- **T029**: álbum añadido a la información de pista Apple y verificado en E2E
  (`Demo Sessions`).
- **T030**: reglas Apple para Mica/Acrílico/Transparente dejan transparentes
  shell, sidebar, columna principal, topbar y panel, mantienen la píldora opaca;
  E2E verifica los tres materiales y el retorno a Sólida.
- **T031**: sombras flotantes reducidas a `0 24px 48px -12px rgb(0 0 0 / 0.35)`
  y aserción de sombra en E2E.

## Convergencia T032–T034

- **T032**: cobertura de foco/teclado ampliada al diálogo de listas, menú Select
  (trigger, opción resaltada con contorno de 2 px y retorno de foco con Escape),
  botón Cerrar del error de Descargas y estado de carga de búsqueda; se añadió
  contorno visible a `.stefani-select-item[data-highlighted]` en Apple.
- **T033**: `plan.md` §3 y `contracts/theme-contract.md` (Aislamiento) documentan
  las excepciones acotadas del portal Radix y `immersive-apple-*`; el arranque
  móvil/Android reaplica el fallback de tema tras conocer la plataforma
  (`appStore.init`) y el E2E confirma que `.mobile-shell` no recibe tokens,
  fondo ni estilos Apple y conserva `stefani.theme` guardado.
- **T034**: rúbrica de radios/márgenes actualizada a píldora completamente
  redondeada (≥20 px / `9999px`); la píldora queda a 16 px de sidebar/panel y
  12 px del borde inferior, con aserciones E2E de radio ≥9999 px y márgenes
  12–20 px en los tres tamaños.

## Revisión visual

Se revisaron capturas en 1280×720, 1440×900 y 1920×1080 con inspección visual:

- **Inicio**: sin rótulo desbordado ni tarjetas duplicadas; «Escuchar ahora» con
  tarjeta de reproducción y «Tu biblioteca» con pistas reales; botón de pausa con
  icono visible; píldora centrada en el área central, sidebar completa.
- **Playlist**: cabecera amplia con portada, título, tabla con encabezados y
  filas integradas; píldora sin invadir el panel de letras.
- **Modo inmersivo**: dos columnas con separación amplia; palabra ya cantada en
  blanco, palabra activa con halo visible y resto atenuado; sin recortes.
- **Ajustes**: Apariencia con tarjeta Apple seleccionada en verde, interruptores
  verdes, tarjetas sin deformaciones y controles en píldora; a 1280×720 el
  contenido hace scroll vertical con espacio inferior reservado.
- **Nota de diseño**: la píldora flotante se superpone al contenido inferior
  mientras se desplaza (comportamiento esperado de una barra flotante); el
  padding inferior permite revelar el final de cada vista y no hay recortes ni
  overflow horizontal.

## Límites de esta validación

- Las fuentes del sistema de diseño (`Red Hat Text`, `Instrument Sans`,
  `Spline Sans Mono`) se declaran en la pila CSS con `Inter`/sistema como
  respaldo; no se añadieron fuentes ni solicitudes de red nuevas.
- Las capturas usan pistas demo sin carátula real: el «PB» de la portada es el
  marcador de contenido de demostración, no un fallo del tema.
- La evidencia se ejecutó con el frontend real (`pnpm build`) y el servidor Go
  real en el entorno E2E; no se reconstruyó ni probó el instalador Windows
  empaquetado en esta sesión.
- No se modificó Android/móvil ni se añadieron dependencias, red, cuentas o
  telemetría.
