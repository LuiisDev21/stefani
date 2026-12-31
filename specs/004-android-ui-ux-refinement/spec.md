# Feature Specification: Refinamiento integral de UI/UX Android

**Feature Branch**: `004-android-ui-ux-refinement`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Realiza una auditoría y refinamiento integral de la UI/UX de Stefani para Android, adoptando un enfoque mobile-first y los principios de Material 3 Adaptive sin reemplazar su identidad visual.

- Implementa layouts adaptativos según el tamaño de ventana, orientación, densidad y escala tipográfica.
- Corrige desbordamientos, textos comprimidos, dimensiones rígidas, superposiciones y problemas de scroll.
- Integra correctamente edge-to-edge, Window Insets y navegación por gestos.
- Construye un Design System reutilizable mediante componentes y design tokens semánticos.
- Conserva todos los temas existentes, incluyendo sus paletas, tipografías, estilos y personalidad. Adapta sus componentes a Android y genera previsualizaciones específicas para móviles.
- Garantiza que todos los componentes respeten el tema activo, evitando colores y estilos hardcodeados. Los colores dinámicos de las portadas deben respetar la configuración de cada tema.
- Pule Inicio, Biblioteca, Descargas, Ajustes, navegación inferior, minirreproductor, reproductor inmersivo y letras sincronizadas.
- Incorpora animaciones naturales, feedback háptico, gestos y transiciones fluidas, con un objetivo mínimo de 60 FPS.

Evita el AI slop, los bordes innecesarios y la estética genérica de Material Design. Busca una experiencia premium, cohesiva y genuinamente nativa de Android.

Respeta el stack y la arquitectura existentes, conserva todas las funcionalidades y preferencias, y verifica cada tema en diferentes tamaños de pantalla antes de finalizar."

## Clarifications

### Session 2026-12-31

- Q: En ventanas medianas o expandidas (tabletas, plegables o pantalla dividida), ¿cómo debe adaptarse la navegación y la composición de la app? → A: Rail lateral en mediano/expandido con dos paneles donde aporte (Biblioteca, Listas y Reproductor), manteniendo la barra inferior de cinco destinos en compacto y la identidad STEFANI.
- Q: ¿En qué entorno debe medirse el objetivo de 60 FPS y la matriz visual de temas y tamaños para considerar aceptada la feature? → A: TinyDroid/emulador para layouts y temas; dispositivo Android real de gama media para FPS, insets y háptica cuando esté disponible, documentando la limitación si falta el dispositivo real.
- Q: ¿La respuesta háptica debe controlarse solo con la preferencia del sistema o añadirse como un ajuste propio de STEFANI? → A: Seguir solo la preferencia de háptica del sistema, sin añadir un interruptor nuevo; la vibración se aplica a acciones clave y se omite en dispositivos sin vibrador.
- Q: ¿Cómo deben ser las previsualizaciones móviles de los temas en Ajustes > Apariencia? → A: Miniaturas vivas no interactivas construidas con componentes reales y tokens del tema, que reflejen el modo de acento y se actualicen al cambiar de tema.
- Q: ¿Qué nivel de severidad de los hallazgos de la auditoría debe quedar resuelto antes de cerrar esta feature? → A: Resolver todos los hallazgos críticos, altos y medios con evidencia antes/después; los bajos se documentan como mejoras futuras si no afectan el uso.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Experiencia adaptable sin recortes ni superposiciones (Priority: P1)

Como oyente en Android, quiero que todas las pantallas se adapten a mi teléfono, tableta, orientación, tamaño de letra y densidad sin textos comprimidos, desbordamientos ni controles tapados, para usar la app con una mano y con cualquier configuración de accesibilidad.

**Why this priority**: Es la base de la calidad móvil. Sin un layout que respete el tamaño real de la ventana, los insets y la escala tipográfica, el resto de la experiencia no se puede usar de forma fiable.

**Independent Test**: Recorrer Inicio, Biblioteca, Descargas, Ajustes, navegación inferior, mini reproductor, reproductor inmersivo y letras en ventanas compactas, medianas y expandidas, en vertical y horizontal, con 100 %, 130 % y 200 % de escala de texto y con varias densidades; comprobar que no hay scroll horizontal no intencional, texto esencial recortado, solapamientos, controles inalcanzables ni contenido oculto bajo barras del sistema, dock o teclado.

**Acceptance Scenarios**:

1. **Given** un teléfono compacto en vertical, **When** el usuario recorre todas las superficies principales, **Then** no aparece scroll horizontal no intencional, los textos esenciales se leen completos o se envuelven de forma legible y todas las acciones están al alcance del pulgar.
2. **Given** una escala de texto de 200 %, **When** el usuario abre Inicio, Biblioteca, Descargas, Ajustes, el reproductor y las letras, **Then** las etiquetas y filas crecen, se reorganizan o hacen wrap sin recortarse, y el contenido sigue siendo desplazable.
3. **Given** una ventana en horizontal, plegable, tableta o dividida en pantalla, **When** el usuario gira, redimensiona o cambia de postura, **Then** la composición aprovecha el espacio disponible —con rail lateral y dos paneles donde aporte— sin estirar una sola columna vacía, sin superposiciones y conservando la pantalla, la reproducción y la selección actuales.
4. **Given** el teclado abierto en Ajustes o en una hoja, **When** el usuario escribe, **Then** el campo enfocado y su acción principal permanecen visibles por encima del teclado y el resto del contenido se puede desplazar.
5. **Given** una pantalla con cutout, navegación por gestos o botones del sistema, **When** el usuario abre cualquier superficie, **Then** el contenido, el dock y las hojas respetan las áreas seguras sin quedar tapados ni invadir las barras.
6. **Given** una ventana con densidad o tamaño de pantalla distinto, **When** se comparan las mismas pantallas, **Then** las proporciones, los espacios y los objetivos táctiles se mantienen cómodos y no aparecen dimensiones rígidas que rompan la composición.

---

### User Story 2 - Identidad visual y temas consistentes en todos los componentes (Priority: P1)

Como oyente, quiero que los nueve temas actuales conserven su paleta, tipografía y carácter en todos los componentes Android, y que las previsualizaciones móviles y el acento de portada respeten la configuración de cada tema, para que la app se sienta mía y coherente en cualquier pantalla.

**Why this priority**: Los temas son parte central de la identidad de STEFANI. Un componente con colores o estilos fijos rompe la confianza y hace que el refinamiento se perciba como una capa genérica encima de la app.

**Independent Test**: Cambiar entre Oscuro, Claro, Medianoche, Vino, Bosque, Niebla, ARTPOP, Joanne y Paradise; recorrer Inicio, Biblioteca, Descargas, Ajustes, navegación inferior, mini reproductor, reproductor inmersivo, letras, hojas y diálogos; comprobar que cada superficie usa la paleta y la tipografía del tema activo, que las previsualizaciones de Ajustes son específicas de móvil y que el acento de portada solo se aplica cuando la configuración del tema lo permite.

**Acceptance Scenarios**:

1. **Given** cualquiera de los nueve temas, **When** el usuario lo selecciona, **Then** todas las superficies móviles adoptan su paleta, tipografía y carácter de forma inmediata y persistente, sin recargar la app ni dejar componentes con el tema anterior.
2. **Given** la galería de temas de Ajustes, **When** el usuario la abre en Android, **Then** cada tema muestra una previsualización específica de móvil con componentes representativos —como mini reproductor, navegación, filas y controles— y no una miniatura pensada solo para escritorio.
3. **Given** el modo de acento «Del tema», **When** el usuario cambia de tema, **Then** los acentos, estados y énfasis usan los valores del tema activo y no un color derivado de la portada.
4. **Given** el modo de acento «De la portada» con una portada disponible, **When** el usuario reproduce una pista, **Then** el acento se deriva de la portada solo en los elementos configurados para ello, mantiene el contraste legible y vuelve al acento del tema cuando no hay portada o el color no cumple contraste.
5. **Given** cualquier componente interactivo, **When** se revisa en los nueve temas, **Then** no usa colores, sombras, bordes, radios o estilos hardcodeados; todos sus estados —normal, pulsado, enfocado, deshabilitado, cargando y error— respetan los tokens semánticos del tema activo.
6. **Given** una revisión visual de los nueve temas, **When** se comparan con la identidad actual de STEFANI, **Then** se conservan la jerarquía, la tipografía, el protagonismo de la portada, la acción primaria única y el marco de marca; no aparecen colores morados genéricos, tarjetas decorativas, bordes innecesarios ni la estética predeterminada de Material Design.

---

### User Story 3 - Pantallas y reproducción pulidas para el uso diario (Priority: P2)

Como oyente, quiero que Inicio, Biblioteca, Descargas, Ajustes, la navegación inferior, el mini reproductor, el reproductor inmersivo y las letras sincronizadas sean claros, cómodos y coherentes, para navegar, descargar y escuchar sin fricción en el teléfono.

**Why this priority**: Es el recorrido que el usuario vive todos los días. La adaptación y los temas sientan la base, pero el valor se percibe cuando las pantallas concretas dejan de sentirse apretadas o heredadas de escritorio.

**Independent Test**: Completar los recorridos de Inicio (seguir escuchando y recientes), Biblioteca (Guardadas, Favoritas y Descargas), Descargas (estado, progreso, cancelar, reintentar y eliminar), Ajustes (hub y detalles), navegación inferior, mini reproductor, reproductor inmersivo y letras sincronizadas; incluir estados vacíos, de carga, de error y sin conexión.

**Acceptance Scenarios**:

1. **Given** la pantalla de Inicio, **When** el usuario la abre con y sin historial, **Then** la jerarquía muestra primero «seguir escuchando» y lo reciente, la acción principal es evidente, las tarjetas no se comprimen y el estado vacío ofrece importar o buscar música.
2. **Given** Biblioteca, **When** el usuario cambia entre Guardadas, Favoritas y Descargas, **Then** las filas, los filtros y las acciones se leen sin recortes, el resumen de descargas es claro y las acciones de descargar, cancelar, reintentar o eliminar están al alcance y anunciadas.
3. **Given** Ajustes, **When** el usuario entra en una categoría y cambia un valor, **Then** la lista de categorías y la pantalla de detalle mantienen una jerarquía clara, los controles se guardan al instante y no existe un botón «Guardar cambios» innecesario.
4. **Given** el mini reproductor visible, **When** el usuario navega entre pestañas o abre una hoja, **Then** el mini reproductor sigue legible, muestra título, artista, progreso y controles sin tapar el contenido ni chocar con el dock.
5. **Given** el reproductor inmersivo, **When** el usuario lo abre en vertical, horizontal o en una ventana más ancha, **Then** portada, metadatos, progreso, transporte y accesos a letra, cola y «Acerca de» se reorganizan sin recortes y los controles principales quedan al alcance de una mano.
6. **Given** letras sincronizadas, **When** la pista avanza o el usuario hace scroll manual, **Then** la línea activa se distingue con claridad, el desplazamiento automático no pelea con el gesto del usuario y el texto sigue legible en todos los temas y escalas.
7. **Given** un estado vacío, de carga, de error o sin conexión en cualquier superficie, **When** el usuario lo encuentra, **Then** ve un mensaje comprensible, una acción posible y ninguna superposición ni salto brusco de layout.

---

### User Story 4 - Movimiento, gestos y respuesta háptica fluidos (Priority: P2)

Como oyente, quiero transiciones naturales, gestos predecibles y una respuesta háptica sutil, manteniendo la interfaz fluida a 60 FPS y respetando la preferencia de reducir movimiento, para que la app se sienta nativa y rápida.

**Why this priority**: El movimiento y la respuesta táctil son lo que separa una interfaz correcta de una experiencia premium; deben añadirse sin comprometer la accesibilidad, la batería ni la claridad.

**Independent Test**: Navegar entre pestañas, abrir y cerrar hojas, expandir y contraer el mini reproductor, arrastrar la barra de progreso, cambiar de tema y usar el gesto Atrás; medir la fluidez durante scroll y transiciones; activar «Reducir movimiento» y comprobar que el contenido sigue siendo comprensible.

**Acceptance Scenarios**:

1. **Given** una transición entre pestañas, una hoja, el reproductor o un cambio de tema, **When** el usuario interactúa, **Then** la animación es interrumpible, no bloquea la entrada y no provoca saltos de layout ni parpadeos.
2. **Given** una lista larga o una transición, **When** el usuario hace scroll o navega en un dispositivo de referencia, **Then** la experiencia mantiene el objetivo de 60 FPS sin caídas perceptibles ni tirones.
3. **Given** el gesto Atrás del sistema, **When** hay una hoja, el reproductor, la búsqueda o una subpágina abiertos, **Then** se cierra primero la capa superior y se conserva el estado de la pantalla anterior; el gesto no entra en conflicto con gestos horizontales de la app.
4. **Given** el mini reproductor, **When** el usuario lo arrastra hacia arriba o hacia abajo, **Then** se expande o se contrae de forma continua, cancelable y con el estado de reproducción intacto.
5. **Given** una acción clave como reproducir o pausar, mover la barra, cambiar de pestaña, abrir una hoja o confirmar una eliminación, **When** el dispositivo lo permite y la respuesta háptica está activa, **Then** se percibe una vibración breve y coherente; no hay vibración en cada scroll ni en acciones informativas.
6. **Given** la preferencia del sistema «Reducir movimiento» activada, **When** el usuario navega o abre capas, **Then** las animaciones no esenciales se eliminan o se acortan drásticamente sin perder información ni funcionalidad.
7. **Given** un dispositivo sin vibración o con la respuesta háptica desactivada, **When** el usuario realiza las mismas acciones, **Then** la app funciona igual y no muestra errores ni depende de la vibración para comunicar estado.

---

### Edge Cases

- Teléfono muy estrecho (alrededor de 320 dp) con títulos, artistas o nombres de lista largos y caracteres especiales.
- Escala de texto del sistema al 200 % combinada con orientación horizontal o ventana dividida.
- Cambio de orientación, postura de plegable o tamaño de ventana mientras suena una pista, hay una hoja abierta o se está escribiendo en Ajustes.
- Cutout, barras de navegación por gestos, botones del sistema, teclado abierto y barras transparentes en Android 15 o superior.
- Cada uno de los nueve temas, en claro y oscuro, con portada sin color, portada muy clara, portada muy oscura o portada ausente.
- Modo de acento «Del tema» y «De la portada», cambio de tema durante la reproducción y cambio de pista con letras visibles.
- Lista de descargas con estados mezclados: en cola, descargando, pausada, completada, fallida, sin espacio o sin conexión.
- Biblioteca vacía, búsqueda sin resultados, lista vacía, cola vacía, letra ausente o letra no sincronizada.
- Mini reproductor visible sobre una hoja, sobre una lista desplazada o debajo de un teclado.
- Gesto Atrás durante una animación, una búsqueda activa, una hoja abierta o una confirmación de borrado.
- Rotación o redimensionado durante una descarga activa o una reproducción en curso.
- Preferencia «Reducir movimiento» activada, respuesta háptica desactivada o dispositivo sin vibrador.
- Notificación o control de reproducción del sistema con la app en segundo plano, sin alterar la experiencia móvil de primer plano.
- Pantallas con densidad alta o baja y escalas de visualización del sistema distintas.
- Contenido en español con acentos, signos de apertura y textos largos sin espacios.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Todas las superficies móviles de Android MUST adaptarse a ventanas compactas, medianas y expandidas, a orientación vertical y horizontal, a pantallas plegables y a ventanas divididas, sin desbordamientos, recortes ni superposiciones.
- **FR-002**: En ventanas medianas o expandidas, la navegación MUST cambiar a un rail lateral y el contenido MUST aprovechar el ancho con una composición de dos paneles donde aporte —Biblioteca, Listas y Reproductor—; en ventanas compactas MUST conservarse la barra inferior de cinco destinos y la identidad de STEFANI sin convertirse en la interfaz de escritorio ni estirar una sola columna vacía.
- **FR-003**: Los textos esenciales MUST permanecer legibles con escalas de texto del sistema de 100 % a 200 %; los textos secundarios pueden truncarse solo si el nombre accesible completo sigue disponible.
- **FR-004**: Los controles interactivos MUST tener objetivos táctiles de al menos 48 dp, con separación suficiente para evitar toques accidentales, en todas las densidades y escalas compatibles.
- **FR-005**: El scroll MUST ser propio de cada superficie y conservar la posición al cambiar de pestaña, abrir y cerrar una hoja o volver de una subpágina; el contenido MUST NOT quedar oculto bajo el dock, el mini reproductor, las barras del sistema o el teclado.
- **FR-006**: La app MUST integrarse de forma edge-to-edge con los insets de barras de estado, navegación, cutout y teclado; los iconos del sistema y el contenido MUST mantener contraste y visibilidad en los nueve temas.
- **FR-007**: El gesto y el botón Atrás del sistema MUST cerrar primero la capa superior —selector, hoja, reproductor, búsqueda o subpágina— antes de abandonar la pantalla o la app, sin perder reproducción ni selección.
- **FR-008**: Los gestos de la app MUST ser cancelables, descubribles y compatibles con la navegación por gestos del sistema; no MUST competir con el gesto Atrás ni provocar acciones accidentales.
- **FR-009**: La app MUST ofrecer un conjunto reutilizable de componentes móviles construido sobre tokens semánticos de diseño; todos los componentes MUST consumir el tema activo y MUST NOT usar colores, sombras, bordes, radios o estilos hardcodeados.
- **FR-010**: El sistema de diseño MUST definir tokens semánticos para superficies, texto, acento, estados, peligro, aviso, bordes, radios, espaciado, tipografía, movimiento y elevación; los componentes MUST cubrir sus estados normal, pulsado, enfocado, deshabilitado, cargando y error.
- **FR-011**: La app MUST conservar los nueve temas existentes —Oscuro, Claro, Medianoche, Vino, Bosque, Niebla, ARTPOP, Joanne y Paradise— con sus paletas, tipografías, estilos y personalidad; cambiar de tema MUST actualizar todas las superficies de inmediato y persistir la elección.
- **FR-012**: Ajustes > Apariencia MUST mostrar una previsualización específica de móvil para cada tema mediante miniaturas vivas no interactivas construidas con componentes reales y tokens del tema, con componentes representativos de la interfaz Android y la paleta y tipografía reales del tema; la previsualización MUST reflejar el modo de acento y actualizarse al cambiar de tema.
- **FR-013**: El acento derivado de la portada MUST respetar la configuración de acento del usuario y del tema: en modo «Del tema» no MUST aplicarse; en modo «De la portada» MUST aplicarse solo a los elementos previstos, mantener contraste AA y volver al acento del tema cuando no haya portada o el color no sea legible.
- **FR-014**: Todos los textos y controles MUST cumplir contraste AA en los nueve temas —al menos 4,5:1 para texto normal y 3:1 para texto grande y controles— y MUST ofrecer foco, pulsación y estado seleccionado visibles sin depender solo del color.
- **FR-015**: La identidad visual de STEFANI MUST conservarse: la portada como superficie protagonista, una sola acción primaria por vista, la tipografía y el marco de marca existentes, sin bordes decorativos innecesarios, tarjetas genéricas, sombras arbitrarias ni la estética predeterminada de Material Design.
- **FR-016**: Inicio MUST priorizar «seguir escuchando» y lo reciente, adaptar las tarjetas al ancho disponible y ofrecer estados vacíos con acciones reales de importar o buscar música.
- **FR-017**: Biblioteca MUST presentar Guardadas, Favoritas y Descargas con filas legibles, filtros y acciones alcanzables, sin recortes ni scroll horizontal; el resumen de descargas y el estado de cada descarga MUST ser claros.
- **FR-018**: Descargas MUST mostrar estado, progreso, tamaño y acciones de cancelar, reintentar y eliminar de forma legible y accesible, incluyendo avisos de espacio bajo, errores y contenido sin conexión.
- **FR-019**: Ajustes MUST mantener el patrón de categorías agrupadas y pantallas de detalle, con resúmenes reales, guardado inmediato al tocar y sin botón «Guardar cambios»; MUST incluir la galería de temas con previsualizaciones móviles.
- **FR-020**: La navegación inferior MUST conservar los cinco destinos actuales —Inicio, Buscar, Biblioteca, Listas y Ajustes— con indicador de destino activo, etiquetas legibles, objetivos táctiles cómodos y respeto de los insets; el mini reproductor MUST situarse por encima sin tapar contenido.
- **FR-021**: El mini reproductor MUST ser persistente, legible y operable con una mano, mostrar título, artista, progreso y controles de reproducción, y permitir expandirse al reproductor completo mediante toque y gesto.
- **FR-022**: El reproductor inmersivo MUST reorganizarse según orientación y tamaño de ventana sin recortes, mantener los controles principales al alcance de una mano y ofrecer acceso claro a letra, cola y «Acerca de».
- **FR-023**: Las letras sincronizadas MUST distinguir la línea activa con contraste suficiente, acompañar la reproducción sin pelear con el scroll manual, conservar pronunciación y traducción cuando estén activas y seguir legibles en todos los temas y escalas.
- **FR-024**: Todas las superficies MUST cubrir estados vacíos, de carga, de error y sin conexión con mensajes comprensibles, acciones posibles y sin saltos de layout ni superposiciones.
- **FR-025**: Las animaciones y transiciones MUST seguir un sistema coherente de duración y curva, ser interrumpibles, no bloquear la interacción y mantener el objetivo mínimo de 60 FPS durante scroll y transiciones.
- **FR-026**: La app MUST incorporar respuesta háptica sutil en acciones clave —reproducir o pausar, mover la barra, cambiar de pestaña, abrir una hoja y confirmar una eliminación— y MUST respetar la preferencia de háptica del sistema y los dispositivos sin vibración; MUST NOT añadir un interruptor propio de háptica en Ajustes.
- **FR-027**: La preferencia del sistema «Reducir movimiento» MUST eliminar o acortar drásticamente las animaciones no esenciales sin perder información, funcionalidad ni comprensión del estado.
- **FR-028**: Las superficies móviles MUST ser accesibles con lector de pantalla: nombres accesibles, roles, orden de foco lógico, anuncio de cambios de estado de reproducción y descargas, y objetivos táctiles y contraste suficientes.
- **FR-029**: La entrega MUST incluir una auditoría de las superficies móviles existentes con hallazgos priorizados y evidencia antes y después —capturas y mediciones—, MUST resolver todos los hallazgos críticos, altos y medios, y MUST verificar los nueve temas en diferentes tamaños de pantalla; los hallazgos bajos pueden documentarse como mejoras futuras si no afectan el uso.
- **FR-030**: Todas las funcionalidades, preferencias, temas, descargas, reproducción local y en línea, importación, listas, ajustes y flujos existentes MUST conservarse; la app de escritorio MUST NOT verse afectada y no MUST añadirse permisos, telemetría ni cuentas nuevas.
- **FR-031**: La documentación de diseño móvil, Android y pruebas MUST actualizarse con las reglas, tokens, componentes, previsualizaciones y matriz de verificación resultantes.

### Key Entities

- **Tema**: conjunto completo de decisiones visuales de STEFANI —paleta, tipografía, superficies, acentos, estados y personalidad— identificado por uno de los nueve temas existentes; el acento puede provenir del tema o de la portada según la preferencia del usuario.
- **Token semántico de diseño**: valor con un propósito de interfaz —superficie, texto, acento, peligro, aviso, borde, radio, espaciado, movimiento, elevación— que los componentes consumen en lugar de valores literales.
- **Componente del sistema**: elemento reutilizable de la interfaz móvil —botón, botón de icono, píldora, fila, campo, interruptor, tarjeta, hoja, barra de progreso, navegación o reproductor— con variantes y estados definidos por los tokens del tema activo.
- **Contexto adaptable**: combinación de tamaño de ventana, orientación, postura de plegable, densidad, escala de texto e insets del sistema que determina cómo se organiza una superficie.
- **Superficie móvil**: cada pantalla o capa de la app Android —Inicio, Biblioteca, Descargas, Ajustes, navegación inferior, mini reproductor, reproductor inmersivo, letras, búsqueda, listas, hojas, diálogos y estados vacíos o de error—.
- **Previsualización móvil de tema**: miniatura viva no interactiva construida con componentes reales y tokens del tema que muestra la composición y la paleta de un tema dentro de Ajustes > Apariencia y refleja el modo de acento.
- **Hallazgo de auditoría**: problema de UI/UX con superficie afectada, contexto de dispositivo o tema, evidencia, severidad y estado de resolución antes y después del refinamiento.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de las superficies móviles auditadas se renderiza sin desbordamientos, recortes de texto esencial, superposiciones ni scroll horizontal no intencional en al menos tres tamaños de ventana —compacto, mediano y expandido—, dos orientaciones, dos densidades y escalas de texto de 100 %, 130 % y 200 %.
- **SC-002**: El 100 % de los controles interactivos mide al menos 48 dp en sus dimensiones táctiles y el 100 % de los textos y controles cumple contraste AA en los nueve temas.
- **SC-003**: Los nueve temas se conservan y se aplican al 100 % de las superficies y componentes; las nueve previsualizaciones móviles de Ajustes muestran la paleta y los componentes correctos, y no se detecta ningún color o estilo hardcodeado en los componentes auditados.
- **SC-004**: El 100 % de los recorridos clave —Inicio, Biblioteca, Descargas, Ajustes, navegación inferior, mini reproductor, reproductor inmersivo y letras— se completa sin bloqueos de layout; el estado de reproducción, selección y scroll se conserva al girar, redimensionar o cambiar de postura en al menos el 100 % de los casos probados.
- **SC-005**: El scroll y las transiciones mantienen el objetivo de 60 FPS en un dispositivo Android real de gama media cuando esté disponible —o en el emulador/TinyDroid documentando la limitación si no hay dispositivo real—, con al menos el 95 % de los fotogramas dentro de 16,7 ms y sin caídas perceptibles; las animaciones no bloquean la entrada.
- **SC-006**: El 100 % de las pantallas respeta los insets de barras, cutout, navegación por gestos y teclado; ningún campo enfocado ni acción principal queda oculto por el teclado, y el gesto Atrás cierra la capa superior en el 100 % de los casos.
- **SC-007**: Con «Reducir movimiento» activado, el 100 % de las animaciones no esenciales desaparece o se acorta drásticamente sin pérdida de información; la respuesta háptica funciona en acciones clave cuando el dispositivo la permite y no es requisito para completar ninguna tarea.
- **SC-008**: El 100 % de los hallazgos críticos, altos y medios de la auditoría queda resuelto con evidencia antes y después; los hallazgos bajos se documentan como mejoras futuras; la matriz de nueve temas por tamaños de pantalla está documentada y todas las pruebas existentes de Android, frontend y escritorio siguen pasando.
- **SC-009**: No se añaden permisos, telemetría, cuentas ni dependencias de interfaz no justificadas; todas las preferencias y funcionalidades existentes —incluidas las descargas offline, la reproducción, la importación y los ajustes— siguen funcionando igual o mejor.
- **SC-010**: En una revisión guiada de los nueve temas, el 100 % de las superficies cumple la rúbrica de identidad STEFANI: portada protagonista, una sola acción primaria por vista, marco visual y tipografía conservados, ausencia de patrones genéricos de Material Design y cero hallazgos críticos o altos de identidad.

## Out of Scope

- Rediseñar la interfaz de escritorio o cambiar su comportamiento visual o funcional.
- Sustituir la identidad visual de STEFANI por Material Design, Material You o un lenguaje visual genérico.
- Añadir temas nuevos, eliminar temas existentes o cambiar las paletas y tipografías actuales.
- Adoptar colores dinámicos del fondo de pantalla del sistema; los colores dinámicos de portada son el acento existente y siguen sujetos a la configuración del tema.
- Añadir funciones nuevas de producto, proveedores, cuentas, pagos o sincronización.
- Cambiar el comportamiento de reproducción, descargas, biblioteca, búsqueda, letras o ajustes más allá de su presentación y respuesta táctil.
- Publicar en Play Store, cambiar la firma del APK o modificar el pipeline de releases.
- Internacionalizar la interfaz a idiomas distintos del español.
- Reemplazar el stack, la arquitectura o los gestores de estado existentes.

## Assumptions

- El alcance es la app Android; la interfaz y el comportamiento de escritorio se conservan sin cambios.
- Los nueve temas existentes —Oscuro, Claro, Medianoche, Vino, Bosque, Niebla, ARTPOP, Joanne y Paradise— y el modo de acento «Del tema» / «De la portada» son la base visual que se debe preservar y adaptar, no reemplazar.
- «Colores dinámicos de las portadas» se refiere al acento derivado de la portada que ya existe en la app, no a los colores dinámicos del sistema Android; el acento de portada solo se usa cuando la preferencia de acento lo indica.
- Material 3 Adaptive se adopta como guía estructural —clases de tamaño de ventana, insets, navegación adaptable, patrones de interacción y movimiento—, no como una capa visual que sustituya la identidad de STEFANI. La navegación usa barra inferior de cinco destinos en ventanas compactas y rail lateral en medianas/expandidas, con dos paneles donde aporte (Biblioteca, Listas y Reproductor).
- El stack, la arquitectura, los componentes y las preferencias existentes se reutilizan; cualquier dependencia nueva debe justificarse en el plan y no puede introducir permisos, telemetría ni cambios de comportamiento no solicitados.
- La respuesta háptica usa las capacidades del dispositivo y las preferencias del sistema, sin un interruptor nuevo en Ajustes; en dispositivos sin vibrador o en entornos de prueba que no la expongan, la app funciona igual y la verificación se documenta como limitada.
- La preferencia «Reducir movimiento» se toma del sistema; no se añade una preferencia nueva de movimiento salvo que el plan lo justifique.
- Los tamaños de referencia son teléfonos compactos de aproximadamente 320–412 dp, ventanas medianas de 600–840 dp y ventanas expandidas de 840 dp o más; las pruebas incluyen vertical, horizontal, pantalla dividida y plegables cuando el entorno lo permita.
- La verificación visual de layouts y temas se hace en TinyDroid/emulador; los FPS, insets reales, la navegación por gestos y la respuesta háptica se verifican en un dispositivo Android real de gama media cuando esté disponible. Si el entorno no permite una comprobación, se registra la limitación con evidencia y no se presenta como verificada.
- El contenido sigue en español y la app mantiene su enfoque local-first y privacidad por defecto; no se añaden cuentas propias, telemetría ni permisos nuevos.
- La auditoría y las previsualizaciones forman parte del entregable y deben quedar documentadas junto con la matriz de verificación de temas y tamaños.
