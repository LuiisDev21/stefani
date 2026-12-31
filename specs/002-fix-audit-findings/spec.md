# Feature Specification: Corrección de los bugs encontrados en la auditoría

**Feature Branch**: `002-fix-audit-findings`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "corrige los bugs encontrados"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Búsqueda y reproducción consecuentes (Priority: P1)

Como oyente quiero que los resultados que veo correspondan siempre a la última
búsqueda que escribí y que una pista solo se ofrezca como reproducible si la app
realmente puede reproducirla en este equipo.

**Why this priority**: una búsqueda que muestra resultados de otra consulta o un
botón de reproducir que termina en error rompe la confianza en el reproductor y
desperdicia la acción principal de la app.

**Independent Test**: se puede probar sin red ni dispositivos: con dos búsquedas
cuyas respuestas llegan fuera de orden, la interfaz debe quedarse con la más
reciente; con la reproducción en línea deshabilitada, las tarjetas de colección
y recomendación no deben habilitar la reproducción ni entregar una URL de audio.

**Acceptance Scenarios**:

1. **Given** una búsqueda "A" en curso y luego otra "B", **When** la respuesta de
   "B" llega primero y la de "A" después, **Then** los resultados mostrados
   corresponden a "B" y la respuesta vieja de "A" no los reemplaza.
2. **Given** una búsqueda "A" en curso, **When** el usuario la reemplaza por "B"
   y la respuesta de "A" falla después, **Then** la interfaz no muestra un error
   de "A" ni borra el estado de "B".
3. **Given** la reproducción en línea deshabilitada o sin resolvedor disponible,
   **When** se abren una colección o una tarjeta de recomendación, **Then** sus
   pistas aparecen como no reproducibles y sin URL de audio, sin habilitar el
   botón de reproducir.
4. **Given** la reproducción en línea disponible, **When** se abre una colección
   o se pulsa una recomendación, **Then** la pista sigue siendo reproducible y
   conserva su URL de audio como hoy.

---

### User Story 2 - Entradas y archivos seguros (Priority: P1)

Como responsable de la app quiero que las URLs de playlists y los archivos
elegidos en Android se validen en todas las rutas, para que dominios o rutas no
confiables no entren al flujo de importación ni lleguen a la vista web.

**Why this priority**: son fronteras de entrada con impacto de seguridad y
privacidad; aceptar un host señuelo o un archivo local fuera del selector del
sistema debilita las garantías del producto.

**Independent Test**: se puede probar con casos de entrada: una URL de un dominio
que imita a YouTube debe rechazarse; las URLs válidas de YouTube/YouTube Music
deben seguir aceptándose; en Android, un resultado del selector que no sea un
documento del sistema debe rechazarse en la rama principal y en la de respaldo,
mientras un documento válido del sistema sigue funcionando.

**Acceptance Scenarios**:

1. **Given** una URL de playlist en un host que solo contiene "youtube.com" en
   el nombre (por ejemplo un subdominio de un dominio señuelo), **When** se
   intenta importar, **Then** la operación se rechaza con un mensaje claro y no
   se crea ninguna lista.
2. **Given** una URL válida de `youtube.com`, `music.youtube.com` o `youtu.be`
   con un identificador de lista, **When** se importa, **Then** se sigue
   aceptando y el comportamiento de importación no cambia.
3. **Given** un selector de archivos Android que devuelve una ruta local directa
   o un resultado no confiable, **When** se procesa el resultado por cualquier
   rama, **Then** la referencia se descarta antes de entregarla al campo de
   archivo de la vista web.
4. **Given** un selector de archivos Android normal que devuelve uno o varios
   documentos del sistema, **When** el usuario confirma la selección, **Then**
   los documentos válidos se siguen entregando y el flujo de importación funciona
   igual que antes.

---

### User Story 3 - Avisos y mensajes coherentes (Priority: P2)

Como oyente quiero que cada aviso permanezca visible el tiempo esperado y que los
textos de estado de YouTube Music describan lo que la app realmente puede hacer.

**Why this priority**: los avisos que desaparecen antes de tiempo y los mensajes
que niegan una función existente confunden al usuario y ocultan capacidad real
del producto.

**Independent Test**: se puede probar encadenando dos avisos y comprobando que el
segundo no se cierre cuando vence el temporizador del primero; y comparando los
textos de estado/importación con una reproducción en línea disponible.

**Acceptance Scenarios**:

1. **Given** un aviso "primero" mostrado y, un segundo después, un aviso
   "segundo", **When** pasa el tiempo de vida del primer aviso, **Then** el
   segundo sigue visible hasta completar su propio tiempo de vida.
2. **Given** la reproducción en línea operativa, **When** se consulta el estado
   del proveedor de YouTube Music o se importa una lista, **Then** el texto
   indica que la búsqueda y reproducción en línea están disponibles en la app.
3. **Given** la reproducción en línea no disponible, **When** se consulta el
   estado del proveedor, **Then** el texto explica que la reproducción en línea
   no está disponible en ese momento sin contradecir el funcionamiento del
   catálogo.

---

### User Story 4 - Permiso de notificaciones Android sin repetición (Priority: P2)

Como usuario de Android quiero que la app pida el permiso de notificaciones una
sola vez en el momento adecuado, no en cada actualización de reproducción, para
poder escuchar música sin diálogos repetidos.

**Why this priority**: el reproductor envía actualizaciones periódicas; pedir el
permiso en cada actualización interrumpe la experiencia y puede reabrir el
diálogo aunque el usuario ya haya decidido.

**Independent Test**: se puede revisar con una prueba de comportamiento del
puente y, si hay dispositivo/emulador Android 13+, ejecutando la reproducción
sin permiso concedido y con permiso concedido/denegado: la solicitud aparece una
vez por sesión/acción y las actualizaciones posteriores no la repiten.

**Acceptance Scenarios**:

1. **Given** Android 13+ sin permiso de notificaciones, **When** comienza la
   reproducción, **Then** el permiso se solicita una sola vez y no se vuelve a
   pedir en las actualizaciones periódicas del estado del reproductor.
2. **Given** el permiso ya concedido, **When** se reproduce o pausa la música,
   **Then** no se muestra ninguna solicitud de permiso.
3. **Given** el usuario deniega el permiso, **When** continúa la reproducción,
   **Then** la app no falla, no entra en un bucle de solicitudes y puede seguir
   usándose (con las limitaciones de notificación que correspondan).
4. **Given** una nueva sesión de reproducción tras reiniciar la app, **When** el
   permiso sigue sin concederse, **Then** se permite una nueva solicitud sin
   repetirla en cada actualización de esa sesión.

---

### User Story 5 - Verificación continua de las pruebas de raíz (Priority: P3)

Como mantenedor quiero que la integración continua ejecute también las pruebas
del paquete raíz, para detectar regresiones de arranque, ventana y barra de
tareas antes de fusionar.

**Why this priority**: las pruebas existen y pasan en local, pero si el pipeline
no las ejecuta una regresión puede llegar a `main` sin aviso.

**Independent Test**: se puede probar ejecutando el pipeline (o inspeccionando
sus pasos) y comprobando que incluye la ejecución de las pruebas de raíz además
de las suites internas, de versión, frontend y E2E.

**Acceptance Scenarios**:

1. **Given** un cambio que rompe una prueba del paquete raíz, **When** se abre
   un pull request o se hace push, **Then** el job de Go falla y reporta la
   prueba rota.
2. **Given** el repositorio sin cambios pendientes, **When** corre la verificación
   continua, **Then** todas las suites existentes siguen pasando en Windows y
   Linux, incluidas las pruebas de raíz añadidas al pipeline.

---

### Edge Cases

- Búsquedas encadenadas A→B→C con respuestas fuera de orden, error de la primera
  después de la última, búsqueda vacía o limpiada mientras hay una petición en
  vuelo.
- Tarjeta de recomendación sin identificador de video, pista marcada como no
  disponible, cambio de la bandera de reproducción en línea entre dos aperturas
  de colección, o resolvedor de audio ausente.
- URLs de playlist con mayúsculas, subdominios válidos, puntos finales,
  `youtu.be`, identificador corto directo, parámetro `list` ausente, host señuelo
  con `youtube.com` como subcadena o esquema no web.
- Selector Android que devuelve varias selecciones, resultado nulo/cancelado,
  ruta local directa, documento del sistema válido o una referencia malformada;
  la rama de respaldo del selector debe aplicar la misma validación que la rama
  principal.
- Permiso de notificaciones ya concedido, denegado, denegado permanentemente o
  Android anterior a 13; pausa/reanudación y actualizaciones periódicas mientras
  el permiso está pendiente.
- Dos avisos con el mismo texto o avisos encadenados mientras el primero sigue
  visible; cierre manual de un aviso antes de que venza su temporizador.
- Textos de proveedor cuando la reproducción en línea está activa, cuando el
  catálogo está activo pero el resolvedor no está disponible y al importar una
  lista existente.
- Pruebas de raíz con comportamiento específico de Windows/Linux; el pipeline no
  debe romper ninguna plataforma soportada ni publicar assets nuevos.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La búsqueda DEBE conservar únicamente la respuesta de la consulta
  más reciente; las respuestas viejas, exitosas o fallidas, no pueden reemplazar
  ni marcar como error el estado de una consulta posterior. (F-001)
- **FR-002**: Las tarjetas de colección y recomendación DEBEN marcar una pista
  como reproducible solo cuando la reproducción en línea esté realmente
  disponible según la configuración y el resolvedor; si no lo está, debe
  marcarse como no reproducible y no debe entregarse URL de audio. (F-003)
- **FR-003**: La importación de playlists DEBE aceptar únicamente URLs de hosts
  legítimos de YouTube/YouTube Music (incluidos sus subdominios válidos) o un
  identificador de lista válido; los hosts señuelo deben rechazarse con un error
  claro. (F-004)
- **FR-004**: En Android, toda referencia procedente del selector de archivos
  DEBE validarse antes de entregarse a la vista web, incluida la rama de
  respaldo; solo se aceptan documentos del sistema y las rutas locales no
  confiables se descartan. (F-007)
- **FR-005**: Cada aviso de la interfaz DEBE tener su propio ciclo de vida; el
  vencimiento de un aviso anterior no puede cerrar un aviso más nuevo. (F-002)
- **FR-006**: Los textos de estado del proveedor YouTube Music y los avisos de
  importación DEBEN reflejar la disponibilidad real de reproducción en línea:
  indicar que la app puede reproducir cuando el resolvedor está operativo y
  explicar la limitación cuando no lo está. (F-008)
- **FR-007**: En Android 13+, el permiso de notificaciones DEBE solicitarse como
  máximo una vez por sesión/acción de reproducción, no en cada actualización
  periódica del estado; si el usuario lo deniega, la reproducción no debe fallar
  ni entrar en un bucle de solicitudes. (F-006)
- **FR-008**: La integración continua DEBE ejecutar las pruebas del paquete raíz
  además de las suites internas, de versión, frontend y E2E existentes, sin
  romper Windows ni Linux. (F-005)
- **FR-009**: Cada corrección DEBE incluir una prueba de regresión en la capa
  adecuada (unitaria, de contrato o de integración) que falle antes del cambio y
  pase después, o evidencia equivalente cuando el entorno no permita ejecutarla.
- **FR-010**: Las correcciones NO DEBEN cambiar el comportamiento no relacionado,
  el esquema de datos, los formatos de importación/exportación, la privacidad,
  los assets de release ni las plataformas publicadas (Windows, MSIX y Android).
- **FR-011**: La documentación y los textos de usuario afectados por los cambios
  DEBEN actualizarse en el mismo cambio; el informe de auditoría
  `specs/001-project-bug-audit/report.md` se conserva como evidencia histórica.
- **FR-012**: Si una corrección de Android no puede verificarse en un dispositivo
  o emulador real, DEBE entregarse una prueba automatizada/estática reproducible
  y registrarse la verificación pendiente como limitación, sin presentarla como
  verificada en dispositivo.

### Key Entities

- **Hallazgo de auditoría (F-NNN)**: defecto documentado en
  `specs/001-project-bug-audit/report.md`; esta feature debe resolver los ocho
  hallazgos F-001 a F-008 con trazabilidad a requisitos, tareas y pruebas.
- **Resultado de búsqueda vigente**: resultado asociado al texto de búsqueda más
  reciente; una respuesta asociada a una consulta anterior es obsoleta y se
  descarta.
- **Estado de reproducibilidad**: indica si una pista puede reproducirse en este
  equipo; depende de la disponibilidad efectiva del resolvedor y de la bandera
  de reproducción en línea, no solo de tener un identificador remoto.
- **Documento seleccionado válido**: resultado del selector de archivos que
  apunta a un documento entregado por el sistema; las rutas locales directas no
  son válidas.
- **Aviso temporal**: mensaje temporal con identidad propia y tiempo de vida
  independiente de otros avisos.
- **Solicitud de permiso Android**: evento único por sesión/acción de
  reproducción para notificaciones en Android 13+.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Los 8 hallazgos F-001 a F-008 del informe de auditoría tienen una
  corrección trazable y una prueba/evidencia de regresión asociada (8/8).
- **SC-002**: Con dos o más búsquedas sucesivas cuyas respuestas llegan fuera de
  orden, el 100 % de las veces los resultados mostrados corresponden a la última
  consulta; ninguna respuesta vieja genera un falso estado de error.
- **SC-003**: Con la reproducción en línea deshabilitada o sin resolvedor, 0
  pistas de colección o recomendación se muestran como reproducibles o con URL
  de audio; con reproducción disponible, las pistas siguen siendo reproducibles.
- **SC-004**: El 100 % de los hosts señuelo probados se rechazan y las URLs
  válidas de YouTube/YouTube Music siguen aceptándose sin cambios de flujo.
- **SC-005**: En las pruebas de Android, 0 resultados no confiables del selector
  llegan a la vista web, mientras las selecciones válidas del sistema siguen
  funcionando.
- **SC-006**: En avisos encadenados, el aviso nuevo permanece visible durante su
  propio tiempo de vida en el 100 % de los casos probados.
- **SC-007**: Los textos de estado/importación no contienen afirmaciones falsas
  sobre la reproducción en la app oficial cuando la reproducción en línea está
  disponible; cuando no lo está, explican la limitación.
- **SC-008**: En Android 13+, el número de solicitudes de permiso de
  notificaciones por sesión/acción de reproducción es como máximo 1; las
  actualizaciones periódicas no repiten la solicitud y una denegación no rompe
  la reproducción.
- **SC-009**: El pipeline de integración continua ejecuta las pruebas del paquete
  raíz y el 100 % de las suites existentes sigue pasando en Windows y Linux.
- **SC-010**: La suite base existente (Go, frontend, tipos y E2E) permanece en
  verde y no hay cambios en esquema de datos, assets de release ni plataformas
  publicadas.

## Assumptions

- El alcance son los ocho hallazgos F-001 a F-008 documentados en
  `specs/001-project-bug-audit/report.md`; no se añaden features nuevas ni se
  corrigen problemas fuera de ese inventario.
- Se incluyen los dos hallazgos Android clasificados como `probable` (F-006 y
  F-007); si no hay dispositivo/emulador disponible, su validación se hará con
  pruebas automatizadas/estáticas y la verificación en dispositivo quedará
  registrada como limitación.
- Las correcciones son cambios acotados sobre el comportamiento existente; no
  se introducen dependencias nuevas ni se reemplaza la arquitectura actual.
- La auditoría de origen es de solo lectura; `report.md` se mantiene como
  evidencia histórica y no se reescribe para ocultar o cambiar sus resultados.
- La corrección de F-008 alinea los textos con el comportamiento real de
  reproducción en línea; no se elimina ni se deshabilita la reproducción en la
  app para hacer que el texto viejo sea cierto.
- Los cambios que afecten a Android se validarán contra Android 13+ (API 33+)
  cuando el entorno lo permita, además de las pruebas unitarias/de contrato.
- El repositorio sigue publicando solo Windows, MSIX y Android; el pipeline no
  debe añadir assets de release nuevos ni modificar los existentes.
- No se requiere migración de datos ni reclasificación de la base local para
  esta corrección.
