# Feature Specification: Descargas offline de canciones

**Feature Branch**: `003-offline-downloads`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "quiero agregar descarga offline de canciones tanto en la versión de Android como en la de escritorio; investiga a fondo cómo hacerlo de una manera correcta antes de empezar a planear."

## Clarifications

### Session 2026-12-31

- Q: Al cambiar la carpeta de descargas en escritorio, ¿qué debe pasar con las descargas que ya existen? → A: Las descargas existentes se quedan en su ubicación actual; solo las nuevas van a la nueva carpeta.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Descargar una canción y escucharla sin conexión (Priority: P1)

Como oyente, quiero guardar una canción que ya puedo reproducir en línea para escucharla después sin conexión, en escritorio y en Android, sin perder la calidad ni la información de la canción.

**Why this priority**: Es el valor central de la feature: sin una descarga completa y reproducible offline no existe la funcionalidad.

**Independent Test**: En cada plataforma, elegir una canción disponible en línea, descargarla, activar el modo avión o desconectar la red y reproducirla desde la lista de descargas; comprobar audio, búsqueda dentro de la pista, pausa, reanudación, portada, metadatos y letra disponible.

**Acceptance Scenarios**:

1. **Given** una canción disponible en línea y una conexión estable, **When** el usuario elige descargarla, **Then** la descarga aparece con estado y progreso visibles, termina correctamente y la canción queda marcada como disponible sin conexión.
2. **Given** una canción descargada y sin conexión, **When** el usuario la reproduce desde la lista de descargas o desde una lista que la contenga, **Then** suena desde la copia local, permite pausar, reanudar y buscar dentro de la pista, y muestra título, artista, portada y letra si estaban disponibles.
3. **Given** una descarga interrumpida por falta de red o cierre de la app, **When** la app vuelve a estar disponible, **Then** la descarga no aparece como completada, no se reproduce como si estuviera completa y puede reintentarse o reanudarse sin dejar un archivo corrupto.
4. **Given** una canción ya descargada, **When** el usuario vuelve a pedir su descarga, **Then** la app reutiliza la copia existente y no duplica el archivo ni el espacio ocupado.

---

### User Story 2 - Gestionar descargas y espacio de almacenamiento (Priority: P1)

Como oyente, quiero ver qué tengo descargado, cuánto ocupa, cancelar o reintentar descargas y eliminar copias que ya no necesito, sin afectar mis archivos importados ni mis listas.

**Why this priority**: Sin control de descargas y almacenamiento, el usuario no puede recuperar espacio ni distinguir una descarga completa de un archivo a medias.

**Independent Test**: Descargar varias canciones, comprobar la lista y el tamaño total, cancelar una descarga en curso, reintentar una fallida y eliminar una descarga completada; verificar que las demás siguen disponibles y que la canción eliminada permanece en el catálogo o las listas como pista en línea cuando sigue disponible.

**Acceptance Scenarios**:

1. **Given** una o más descargas, **When** el usuario abre la sección de descargas, **Then** ve cada canción con su estado, tamaño y acciones disponibles, y un resumen del espacio ocupado.
2. **Given** una descarga en curso, **When** el usuario la cancela, **Then** se detiene, desaparece de la lista de descargas y libera el espacio parcial; la acción de cancelar se refleja de inmediato en la lista.
3. **Given** una descarga fallida, **When** el usuario reintenta y la red está disponible, **Then** la descarga se reanuda o se repite y, al completarse, queda reproducible sin conexión.
4. **Given** una descarga completada, **When** el usuario la elimina y confirma, **Then** se borra la copia local y su registro de descarga, se libera su espacio y no se borran los archivos importados localmente ni las listas del usuario.
5. **Given** el espacio de almacenamiento está por agotarse, **When** el usuario inicia una descarga, **Then** la app avisa antes de fallar y, si falla la escritura, no deja una descarga marcada como completa ni un archivo corrupto.

---

### User Story 3 - Descargar un álbum o una lista completa (Priority: P2)

Como oyente, quiero descargar de una vez todas las canciones disponibles de un álbum o una lista, omitiendo las que ya tengo, para preparar música para un viaje o una zona sin cobertura.

**Why this priority**: Ahorra trabajo repetitivo y es el caso de uso natural después de la descarga individual; no es necesario para el MVP mínimo, pero completa la experiencia.

**Independent Test**: Elegir un álbum o una lista con varias canciones, algunas ya descargadas y otras no, iniciar la descarga del conjunto y comprobar que las existentes se omiten, las nuevas se encolan y el progreso total refleja aciertos y fallos.

**Acceptance Scenarios**:

1. **Given** un álbum o una lista con canciones disponibles, **When** el usuario elige descargarlo completo, **Then** las canciones no descargadas se añaden a la cola y las ya descargadas no se duplican.
2. **Given** una descarga de álbum o lista en curso, **When** el usuario consulta el progreso, **Then** ve el avance total, las canciones completadas, las omitidas y las fallidas.
3. **Given** una descarga de álbum o lista con algunas canciones no disponibles, **When** termina el proceso, **Then** las disponibles quedan descargadas y las no disponibles se informan como fallidas o no disponibles sin impedir el resto.

---

### User Story 4 - Controlar dónde y cómo se guardan las descargas (Priority: P2)

Como oyente, quiero saber dónde se guardan las descargas y poder elegir la carpeta en escritorio, mientras en Android se guardan en el espacio propio de la app, para controlar el almacenamiento sin permisos innecesarios.

**Why this priority**: Es importante para la confianza y la gestión del espacio, pero puede añadirse después del flujo principal de descarga y reproducción offline.

**Independent Test**: Cambiar la carpeta de descargas en escritorio, descargar una canción nueva y comprobar que se guarda allí; en Android, descargar una canción y comprobar que sobrevive al reinicio de la app sin pedir permiso de almacenamiento externo.

**Acceptance Scenarios**:

1. **Given** la app en escritorio, **When** el usuario elige una carpeta de descargas válida, **Then** las descargas nuevas se guardan allí y la app muestra la ubicación actual.
2. **Given** una carpeta sin permisos de escritura o una ruta inválida en escritorio, **When** el usuario intenta usarla, **Then** la app muestra un error claro y conserva la carpeta anterior.
3. **Given** la app en Android, **When** el usuario descarga una canción y reinicia la app, **Then** la descarga sigue disponible sin haber solicitado permiso de almacenamiento externo.
4. **Given** una descarga completada en escritorio, **When** el usuario cambia la carpeta de descargas, **Then** la descarga existente permanece en su ubicación original y sigue disponible sin conexión, y las descargas nuevas se guardan en la nueva carpeta.

---

### Edge Cases

- La red se corta o se vuelve inestable a mitad de una descarga.
- La dirección temporal del audio caduca o la fuente responde con un rechazo temporal antes de terminar.
- La canción no está disponible en la región, requiere una cuenta que no está iniciada o deja de estar disponible durante la descarga.
- La pista solo existe como contenido protegido que no puede guardarse como archivo de audio reproducible.
- La app se cierra, se reinicia o es terminada por el sistema a mitad de una descarga.
- El almacenamiento se llena, la carpeta de destino desaparece o no tiene permisos de escritura.
- Un archivo descargado se borra o se mueve fuera de la app.
- El título o el artista contienen caracteres especiales, barras o nombres muy largos.
- Se solicita descargar dos veces la misma canción o se descarga una canción mientras se reproduce.
- Una lista contiene canciones descargadas, canciones en línea y canciones no disponibles.
- El usuario elimina una descarga mientras suena o mientras otra descarga está en curso.
- La sesión de la cuenta caduca o la fuente cambia su disponibilidad entre la búsqueda y la descarga.
- El usuario abre la app sin conexión teniendo descargas completas y también pistas solo en línea.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El usuario MUST poder descargar cualquier canción que la app pueda reproducir en línea en ese dispositivo, desde la canción o desde una lista, y la descarga MUST limitarse al audio.
- **FR-002**: La disponibilidad para descargar MUST coincidir con la disponibilidad real de reproducción en línea; si la canción no se puede obtener, la app MUST informar el motivo y no marcarla como descargada.
- **FR-003**: Cada descarga MUST mostrar al menos los estados en cola, descargando, pausada, completada y fallida, con progreso visible y acciones de cancelar y reintentar cuando correspondan. Cancelar MUST retirar el trabajo de la lista y borrar sus datos parciales de inmediato.
- **FR-004**: Los archivos parciales MUST NOT contarse como descargados, MUST NOT reproducirse como si estuvieran completos y MUST escribirse de forma que una interrupción no deje un archivo final corrupto.
- **FR-005**: Una canción descargada MUST reproducirse sin conexión desde su copia local, con pausa, reanudación, búsqueda dentro de la pista y cola, y MUST aparecer en una sección de descargas accesible desde la biblioteca.
- **FR-006**: Una descarga completada MUST conservar título, artista, álbum, duración, portada y letra disponible para mostrarlos sin conexión; si la letra no está disponible, la reproducción MUST seguir funcionando y la ausencia MUST ser visible.
- **FR-007**: La app MUST deduplicar descargas por canción: una canción ya descargada MUST reutilizarse y no MUST ocupar espacio dos veces.
- **FR-008**: Cancelar una descarga MUST eliminar sus datos parciales; eliminar una descarga completada MUST borrar su copia local y su registro, conservar la canción en el catálogo o las listas como pista en línea si sigue disponible y no MUST borrar archivos importados localmente.
- **FR-009**: Las descargas MUST tener un límite de trabajos simultáneos que no degrade la reproducción en curso; la cola MUST sobrevivir a reinicios y reanudar o reintentar lo que corresponda.
- **FR-010**: La app MUST reintentar automáticamente fallos transitorios con un límite acotado y refrescar una dirección caducada cuando sea posible; los fallos permanentes MUST mostrar un error claro y no entrar en un bucle infinito.
- **FR-011**: La app MUST mostrar el tamaño de cada descarga y el total ocupado, avisar cuando el espacio esté por agotarse y manejar errores de escritura sin dejar una descarga completa falsa.
- **FR-012**: En escritorio, el usuario MUST poder elegir la carpeta de descargas; debe existir una carpeta por defecto, los cambios de carpeta MUST conservar las descargas existentes en su ubicación original y disponibles, MUST enviar solo las descargas nuevas a la carpeta elegida y MUST rechazar una ruta inválida sin perder la configuración anterior.
- **FR-013**: En Android, las descargas MUST guardarse en el almacenamiento propio de la app y sobrevivir a reinicios sin pedir permiso de almacenamiento externo; si la app deja de estar en primer plano, las descargas en curso MUST pausarse y reanudarse automáticamente al volver, sin perder progreso.
- **FR-014**: La descarga MUST usar solo la sesión o el mecanismo de reproducción ya disponible en la plataforma; no MUST pedir una cuenta nueva ni prometer una calidad que la cuenta o la región no permitan.
- **FR-015**: La app MUST validar la identidad de la canción, las direcciones y los nombres de archivo; MUST impedir rutas fuera de la carpeta de descargas y MUST no escribir credenciales, cookies ni direcciones firmadas en registros o archivos de la biblioteca.
- **FR-016**: Las descargas MUST ser para uso personal: MUST NOT incluir video, MUST NOT evadir DRM, MUST NOT redistribuir ni compartir archivos y MUST NOT sustituir una suscripción de la fuente.
- **FR-017**: Una descarga fallida o una canción no disponible MUST NOT bloquear otras descargas, la reproducción en línea ni la biblioteca local existente.
- **FR-018**: Escritorio y Android MUST ofrecer las mismas capacidades de usuario para descargar, consultar estado, reproducir sin conexión y eliminar; las diferencias MUST limitarse al sistema de archivos y a los permisos de cada plataforma.
- **FR-019**: La interfaz MUST estar en español, ser accesible por teclado y lector de pantalla en escritorio, mantener objetivos táctiles cómodos en Android y anunciar los cambios de estado de las descargas.
- **FR-020**: Al iniciar la app, las descargas completadas MUST reconocerse y las que falten o estén dañadas MUST marcarse como no disponibles sin perder el resto de la biblioteca.

### Key Entities

- **Descarga**: canción identificada por su origen y su identificador, estado, progreso, tamaño, referencia a la copia local, metadatos disponibles (título, artista, álbum, duración, portada y letra) y fechas de creación y finalización.
- **Trabajo de descarga**: solicitud de una canción o de un conjunto (álbum o lista), con su estado, elementos pendientes, completados, omitidos y fallidos, y reintentos.
- **Colección de descargas**: conjunto de descargas completadas de la biblioteca, con resumen de espacio y acciones de reproducción y eliminación; es independiente de los archivos importados localmente.
- **Preferencias de descarga**: carpeta elegida en escritorio para las descargas nuevas (las descargas existentes conservan su ruta original), límite de trabajos simultáneos y comportamiento de reanudación; en Android, ubicación propia de la app.
- **Canción**: pista del catálogo o de la biblioteca local con sus datos de origen y su disponibilidad en línea o sin conexión.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En una prueba con al menos cinco canciones descargadas en escritorio y cinco en Android, el 100 % se reproduce sin conexión desde la copia local, con pausa, reanudación y búsqueda dentro de la pista, y muestra título, artista y portada.
- **SC-002**: El 100 % de las descargas interrumpidas o fallidas permanece fuera de la lista de descargas completadas; tras reintentar con éxito, el 100 % se reproduce sin conexión sin archivos parciales visibles.
- **SC-003**: Solicitar dos veces la misma canción ocupa una sola copia y no aumenta el espacio ocupado; una descarga de álbum o lista omite el 100 % de las canciones ya descargadas.
- **SC-004**: Cancelar o eliminar una descarga libera su espacio en un plazo de 5 segundos y no afecta a las demás descargas ni a los archivos importados localmente.
- **SC-005**: En una conexión estable, al menos el 95 % de las descargas individuales termina sin intervención manual; todos los fallos transitorios se reintentan al menos una vez y los permanentes muestran un mensaje comprensible.
- **SC-006**: El progreso de una descarga se actualiza al menos una vez por segundo y el resumen de espacio mostrado coincide con el tamaño real de los archivos descargados con una tolerancia del 1 %.
- **SC-007**: En una descarga de álbum o lista de al menos diez canciones, el 100 % de las disponibles se encola, las ya descargadas se omiten y el progreso total refleja correctamente completadas, omitidas y fallidas.
- **SC-008**: En Android, una descarga interrumpida por el paso a segundo plano o por un reinicio se reanuda o queda disponible para reintentar sin dejar un archivo corrupto ni pedir permiso de almacenamiento externo.
- **SC-009**: En escritorio, cambiar a una carpeta válida guarda las descargas nuevas allí, conserva las existentes en su ubicación original y disponibles, y una carpeta inválida se rechaza sin perder la carpeta anterior ni las descargas existentes.
- **SC-010**: Las pruebas existentes de reproducción en línea, importación local, biblioteca y búsqueda siguen pasando; no aparece ninguna credencial ni dirección firmada en registros o archivos de la biblioteca.

## Out of Scope

- Descargar video, portadas en video o contenido visual de la canción.
- Convertir el audio a formatos adicionales o recodificarlo para otras calidades.
- Sincronizar descargas entre dispositivos o subirlas a un servicio.
- Compartir, redistribuir o reproducir descargas fuera de la app.
- Evadir DRM o descargar contenido que la cuenta o el dispositivo no pueden reproducir.
- Integrar catálogos o proveedores de música distintos a los que la app ya ofrece.
- Descargas en segundo plano con un servicio persistente en Android; esta iteración pausa y reanuda al volver a primer plano.
- Cuentas propias de STEFANI, pagos o suscripciones.

## Assumptions

- El catálogo en línea disponible es el que la app ya integra; no se añaden proveedores nuevos.
- La descarga solo se ofrece para pistas que la app puede reproducir en línea en ese dispositivo; la calidad depende de la cuenta, la región y la fuente, y no se garantiza una calidad concreta.
- Se guarda el audio en el formato que entrega la fuente, sin recodificar; la conversión a otros formatos queda fuera de alcance.
- No se requiere una cuenta nueva de STEFANI; se reutiliza la sesión o el mecanismo de reproducción existente, y la descarga funciona para pistas accesibles sin iniciar sesión cuando la plataforma lo permita.
- En Android, las descargas viven en el almacenamiento propio de la app y no requieren permiso de almacenamiento externo; en escritorio, la carpeta por defecto es una carpeta de música del usuario y puede cambiarse. Cambiar la carpeta de escritorio no mueve las descargas existentes: solo afecta a las descargas nuevas.
- La biblioteca local actual de archivos importados no se modifica: las descargas son una colección separada y eliminarlas no borra archivos propios.
- Las descargas son para uso personal; el usuario tiene derecho a guardar el contenido que descarga y la app no redistribuye ni comparte los archivos.
- La app ya dispone de reproducción local, búsqueda dentro de una pista, metadatos, portadas y letras en caché; esta feature reutiliza esas capacidades en lugar de crear un reproductor paralelo.
- Las pruebas de escritorio y Android pueden ejecutarse en entornos sin conexión después de completar la descarga, y la disponibilidad de la fuente puede cambiar con el tiempo.
