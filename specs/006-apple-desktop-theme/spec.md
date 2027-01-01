# Feature Specification: Tema Apple para escritorio

**Feature Branch**: `006-apple-desktop-theme`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "quisiera que implementaramos un tema llamado Apple primeramente para la version de escritorio basado en el tema de las imagenes de referencia que te he adjuntado"

## Clarifications

### Session 2026-12-31

- Q: ¿El tema Apple debe ser solo oscuro, como las imágenes de referencia, o incluir también una variante clara? → A: Solo oscuro, como las referencias; no incluye variante clara en esta entrega.
- Q: ¿El tema Apple debe cambiar también la forma del reproductor flotante, el encabezado de playlist y la composición de letras, o solo la paleta de colores? → A: Tema visual completo: paleta, reproductor flotante, playlist y letras.
- Q: ¿Dónde debe aparecer Apple dentro de Ajustes > Apariencia? → A: En la sección normal de temas, junto a Oscuro/Claro/etc., no en «Selección del desarrollador».

### Session 2027-01-01

- Q: ¿Se mantiene la paleta azul-grafito inicial? → A: No; se adoptan los prototipos visuales aportados por el usuario: carbón oscuro `#0F0F10`/`#18181A`/`#212124`/`#2C2C30`, texto blanco/gris, acento de control verde `#1ED760`, superficies suaves y acento primario neutro claro.
- Q: ¿Inicio debe mostrar tarjetas de acceso a Biblioteca/Favoritos/Listas/Buscar? → A: No; esa navegación ya vive en la barra lateral y en la búsqueda global. Apple muestra la reproducción actual y la biblioteca real, sin accesos duplicados.
- Q: ¿Cómo deben comportarse el reproductor y las letras? → A: Reproductor inferior como píldora flotante real, centrada en la columna principal y sin fondo que tape la barra lateral o el panel de letras; letras con karaoke palabra por palabra y brillo de la palabra activa.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Elegir y conservar el tema Apple en escritorio (Priority: P1)

Como usuario de STEFANI en escritorio, quiero que el tema «Apple» aparezca en Apariencia, poder seleccionarlo y que la interfaz cambie de inmediato, para usar una apariencia oscura y refinada sin perder el resto de temas ni tener que configurar nada más.

**Why this priority**: Es el núcleo de la feature: sin un tema seleccionable y persistente no existe valor entregable, aunque después se refine la fidelidad visual.

**Independent Test**: Abrir Ajustes > Apariencia en escritorio, localizar «Apple», seleccionarlo y comprobar que la interfaz cambia al instante; cerrar y reabrir la app y verificar que sigue activo; cambiar a otro tema y volver a Apple; cambiar entre los temas existentes y comprobar que todos siguen funcionando.

**Acceptance Scenarios**:

1. **Given** la app de escritorio abierta, **When** el usuario entra en Ajustes > Apariencia, **Then** aparece el tema «Apple» con su nombre, descripción y vista previa, distinguible de los nueve temas existentes.
2. **Given** el tema Apple disponible, **When** el usuario lo selecciona, **Then** la apariencia de toda la interfaz de escritorio cambia de forma inmediata y el selector muestra Apple como tema activo.
3. **Given** el tema Apple activo, **When** el usuario cierra y vuelve a abrir la app, **Then** Apple sigue siendo el tema activo.
4. **Given** el tema Apple activo, **When** el usuario selecciona cualquiera de los temas existentes, **Then** la interfaz cambia correctamente y puede volver a Apple sin reiniciar ni perder otras preferencias de apariencia.
5. **Given** la app sin conexión y sin cuenta, **When** el usuario selecciona Apple, **Then** el tema se aplica igualmente porque es una preferencia local.

---

### User Story 2 - Reconocer la estética de referencia en Inicio, biblioteca y listas (Priority: P1)

Como usuario de escritorio, quiero que Inicio, la barra lateral, las tarjetas y las listas de reproducción tengan la estética oscura, limpia y de superficies carbón de las imágenes de referencia, para que Apple se sienta como un tema completo y no como un simple cambio de color.

**Why this priority**: La razón principal de la feature es visual: el tema debe reflejar de forma reconocible las referencias aportadas en las pantallas principales, no solo en Ajustes.

**Independent Test**: Con Apple activo, revisar Inicio, la barra lateral, la tarjeta de reproducción actual de «Escuchar ahora», una playlist/colección y una lista de canciones; comparar con las imágenes de referencia y comprobar la paleta, jerarquía, radios, separadores, portada y reproductor flotante sin elementos heredados de otro tema.

**Acceptance Scenarios**:

1. **Given** Apple activo, **When** el usuario abre Inicio, **Then** ve un fondo principal casi negro, una barra lateral y paneles en gris carbón oscuro, texto principal blanco, texto secundario gris frío y acento de control verde, con las portadas como principal fuente de color y sin tarjetas de acceso que dupliquen la barra lateral.
2. **Given** Apple activo, **When** el usuario recorre la barra lateral y el buscador superior, **Then** la opción activa se distingue con una pastilla redondeada gris, el buscador tiene forma de cápsula y los grupos de navegación mantienen una jerarquía compacta y legible.
3. **Given** Apple activo, **When** el usuario ve las tarjetas de Inicio y las recomendaciones, **Then** las tarjetas tienen esquinas redondeadas, separación amplia y metadatos atenuados, sin sombras pesadas ni bordes recargados.
4. **Given** Apple activo, **When** el usuario abre una playlist o colección, **Then** el encabezado muestra portada grande redondeada, título destacado, metadatos secundarios y controles de reproducción en píldora; la lista de canciones usa filas amplias con miniaturas, columnas alineadas y separadores finos.
5. **Given** Apple activo, **When** el usuario abre Ajustes, búsqueda, biblioteca, descargas, radio/autoplay o cualquier estado vacío/carga/error, **Then** todas esas superficies usan la misma paleta y jerarquía de Apple, sin colores heredados de otro tema.

---

### User Story 3 - Disfrutar el reproductor y las letras con la misma identidad (Priority: P2)

Como usuario de escritorio, quiero que el reproductor inferior y la vista de reproducción con letras sigan la estética de Apple, para que la experiencia sea coherente al escuchar música y leer la letra.

**Why this priority**: El reproductor es la superficie más visible después de Inicio y las referencias dedican una pantalla completa a la portada, los controles y la letra; sin esto el tema quedaría incompleto.

**Independent Test**: Con Apple activo, reproducir una pista con letras, revisar el reproductor inferior flotante y abrir la vista de reproducción/letras; comprobar el marco tipo cápsula, la barra de progreso fina, la jerarquía de la letra activa y que no hay solapamientos ni pérdida de contraste.

**Acceptance Scenarios**:

1. **Given** Apple activo y una pista en reproducción, **When** el usuario mira el reproductor inferior, **Then** se presenta como una cápsula flotante de gris oscuro con borde fino, controles redondeados, portada, título, artista, álbum y barra de progreso fina, sin ocupar todo el ancho de forma rígida.
2. **Given** Apple activo y una pista con letras, **When** el usuario abre la vista de reproducción/letras, **Then** la portada y los controles quedan a la izquierda y la letra a la derecha, con la línea activa en blanco brillante y las líneas vecinas atenuadas.
3. **Given** Apple activo en la vista de letras, **When** la pista avanza o el usuario hace scroll, **Then** la línea activa sigue siendo claramente distinguible y el texto no se solapa con la portada, los controles ni la barra de progreso.
4. **Given** Apple activo con la reducción de movimiento activada en el sistema, **When** el usuario cambia de pista o navega entre vistas, **Then** las animaciones no esenciales se reducen o desactivan y la interfaz sigue siendo comprensible.

---

### Edge Cases

- **Tema guardado no disponible**: si una preferencia guardada apunta a Apple en un entorno donde la feature no está disponible, la app debe usar el tema por defecto sin romperse y sin perder el resto de ajustes.
- **Cambio con reproducción activa**: cambiar entre Apple y otro tema durante la reproducción no debe pausar, reiniciar ni alterar la cola;
- **Portada sin color dominante o sin portada**: Apple debe seguir siendo legible usando su acento neutro y sin depender del color de la carátula.
- **Modo de acento de portada**: con el acento de portada activo, los textos y controles sobre el acento deben conservar contraste legible; al volver al acento del tema se restaura el acento neutro de Apple.
- **Tamaños de ventana de escritorio**: en ventanas estrechas, medianas y grandes, el reproductor, las tablas y las letras no deben provocar scroll horizontal no intencional ni recortes.
- **Estados de la interfaz**: cargando, vacío, error, diálogo, menú contextual, notificación y foco de teclado deben verse correctamente con Apple.
- **Aislamiento de Android**: la app móvil debe conservar sus nueve temas y su apariencia actual; Apple no debe aparecer ni alterar el flujo móvil en esta feature.
- **Preferencias existentes**: el modo de acento, el efecto de ventana y las preferencias de audio no deben restablecerse al cambiar a Apple.
- **Efectos de ventana**: al usar Apple con Mica, Acrílico o Transparente, el material de la ventana debe seguir siendo visible en el shell y el contenido debe conservar contraste; las superficies flotantes pueden mantener su propio fondo opaco para no perder legibilidad.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La app de escritorio MUST mostrar el tema **Apple** en Ajustes > Apariencia, en la sección normal de temas junto a Oscuro/Claro/etc., con una descripción en español y una vista previa representativa.
- **FR-002**: El tema Apple MUST ser seleccionable mediante el control existente de selección de temas y MUST aplicar su apariencia a toda la interfaz de escritorio de forma inmediata.
- **FR-003**: Apple MUST ser un tema exclusivamente oscuro, sin variante clara en esta entrega, y MUST usar la paleta aprobada de los prototipos: fondo principal `#0F0F10`, superficies `#18181A`/`#212124`/`#2C2C30`, texto principal `#F5F5F5`, texto secundario gris `#A1A1AA` y bordes finos `#3A3A40`.
- **FR-004**: Apple MUST usar un acento primario neutro claro (`#FFFFFF`) y un acento de control verde (`#1ED760`) por defecto y MUST permitir que las portadas aporten el color dominante cuando el usuario elige el modo de acento de portada existente, aplicándolo a los controles primarios, sliders, interruptores y progreso con contraste legible y restaurando el acento del tema al volver.
- **FR-005**: Apple MUST ser un tema visual completo —no se limita a recolorear— y las tarjetas, portadas, botones, campos de búsqueda, opciones de navegación seleccionadas y controles MUST usar esquinas redondeadas o formas de píldora coherentes con las referencias; las sombras MUST ser discretas y los bordes suficientes para separar superficies.
- **FR-006**: Apple MUST cubrir las superficies de escritorio: Inicio, barra lateral, navegación superior, búsqueda, biblioteca, playlists/colecciones, listas de canciones, descargas, radio/autoplay (panel de cola), Ajustes, reproductor inferior, vista de reproducción/letras, diálogos, menús, notificaciones y estados vacíos/carga/error.
- **FR-007**: El encabezado de playlist/colección MUST mostrar portada redondeada, título destacado, metadatos atenuados y controles de reproducción en píldora; las filas de canciones MUST mostrar miniatura, título, artista, columnas alineadas y separadores finos.
- **FR-008**: El reproductor inferior MUST presentarse como una cápsula flotante oscura con borde fino, controles redondeados, información de pista y barra de progreso fina; la vista de reproducción/letras MUST mantener portada y controles a la izquierda y letra a la derecha, con la línea activa claramente destacada.
- **FR-009**: La selección de Apple MUST persistir entre reinicios de la app y MUST convivir con el modo de acento y el efecto de ventana existentes sin restablecerlos.
- **FR-010**: Apple MUST funcionar sin conexión, sin cuenta y sin telemetría; no MUST requerir recursos externos para mostrar su apariencia.
- **FR-011**: Apple MUST cumplir contraste accesible: texto normal al menos 4.5:1, texto grande al menos 3:1 y componentes de interfaz al menos 3:1; el foco de teclado MUST ser visible y los estados activos no MUST depender solo del color.
- **FR-012**: Con la reducción de movimiento activada en el sistema, las animaciones no esenciales de Apple MUST reducirse o desactivarse sin perder información ni funcionalidad.
- **FR-013**: La implementación de Apple MUST dejar intactos los nueve temas existentes y la apariencia de Android/móvil; Apple MUST estar disponible únicamente en la versión de escritorio en esta feature.
- **FR-014**: La documentación de producto MUST registrar Apple como tema de escritorio y describir sus límites (sin tema móvil en esta entrega).

### Key Entities *(include if feature involves data)*

- **Tema Apple**: conjunto de decisiones visuales de escritorio (paleta semántica oscura, jerarquía tipográfica, formas, bordes, superficies y tratamiento del reproductor/letras); tiene nombre visible «Apple», descripción en español, apariencia oscura y alcance exclusivo de escritorio.
- **Preferencia de apariencia**: elección persistente del tema activo y del modo de acento; Apple debe guardarse y restaurarse como cualquier tema existente sin afectar otras preferencias.
- **Superficie de referencia**: cada vista de escritorio que debe recibir el tema (Inicio, biblioteca, playlist/colección, búsqueda, reproductor/letras, Ajustes y estados auxiliares); todas comparten la misma identidad visual.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de los usuarios de escritorio puede seleccionar Apple desde Ajustes > Apariencia y ver la interfaz actualizada en menos de 1 segundo, sin reiniciar la app.
- **SC-002**: La preferencia de Apple persiste en el 100 % de los reinicios de la app; cambiar entre Apple y cualquiera de los otros temas restaura la apariencia correcta en menos de 1 segundo.
- **SC-003**: La revisión visual de las cuatro superficies principales (Inicio, playlist/colección, reproductor/letras y Ajustes) coincide con la dirección de las referencias y con la rúbrica visual medible de `contracts/theme-contract.md` en paleta carbón oscura con acento verde, jerarquía tipográfica, radios, bordes, sombras y reproductor flotante, sin colores heredados de otro tema.
- **SC-004**: El 100 % de los textos y componentes interactivos de Apple cumple los umbrales de contraste indicados; el foco de teclado es visible en el 100 % de los controles y la reducción de movimiento del sistema elimina las animaciones no esenciales.
- **SC-005**: En ventanas de escritorio de 1280×720, 1440×900 y 1920×1080, las vistas principales no presentan scroll horizontal no intencional ni recortes en el reproductor, las tablas o las letras.
- **SC-006**: Los nueve temas existentes y la interfaz Android/móvil mantienen su comportamiento y apariencia; no se introducen regresiones en las pruebas existentes.
- **SC-007**: El tema Apple se aplica correctamente sin conexión y sin cuenta, sin solicitudes de red ni telemetría asociadas a la apariencia.

## Assumptions

- La feature es **solo para escritorio** en esta primera entrega; Android/móvil queda fuera de alcance y se conserva sin cambios.
- El nombre visible solicitado es exactamente **«Apple»**; las imágenes adjuntas son la referencia estética y no se copian logos, marcas, portadas ni textos ajenos.
- Se reutilizan el selector de temas, la persistencia de apariencia y el sistema de vista previa existentes; no se añade un flujo de configuración paralelo.
- El tema es oscuro y no incluye una variante clara en esta entrega, según la clarificación confirmada.
- La tipografía declara la pila de los prototipos (`Red Hat Text`, `Instrument Sans`, `Spline Sans Mono`) con `Inter`/sistema como respaldo local; no se descargan fuentes externas.
- Windows es la plataforma de escritorio probada; no se prometen binarios para Linux ni macOS.
- El cambio de tema no altera reproducción, biblioteca, descargas, cuentas, catálogo ni ninguna función funcional existente.
