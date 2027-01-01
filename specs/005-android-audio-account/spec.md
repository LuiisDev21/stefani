# Feature Specification: Audio Android, catálogo público y cuenta de Google opcional

**Feature Branch**: `005-android-audio-account`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "implementa el ajuste de audio en android investiga bien como adaptar las funciones que ya teniamos en la version de escritorio aca, tambien esta este problema que aparece al tratar de ver el perfil de un artista, este pide cuenta de yt, es realmente necesaria? tambien para cosas de recomendaciones, mixes de canciones vuelve a escucharlo y cosas asi, es necesario la cuenta? ya que aun no implementas el login con google pero si puedes implementarlo en este spec mejor"

## Clarifications

### Session 2026-12-31

- Q: ¿Cómo debe tratar esta feature el inicio de sesión de Google en Android si el proveedor bloquea el flujo dentro de la app? → A: Incluir el login en esta feature con flujo web embebido y un aviso claro si Google lo bloquea; la cuenta sigue siendo opcional.
- Q: ¿Qué nivel de paridad debe exigir esta feature para el audio espacial en Android? → A: Mismos modos y parámetros, con efecto equivalente y aviso claro si el dispositivo no puede aplicarlo.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ecualizador y salida de audio reales en Android (Priority: P1)

Como oyente en Android, quiero ajustar el sonido igual que en escritorio —ecualizador de diez bandas, presets, preamplificador, normalización, mono, balance y fundido entre canciones— y que los cambios se escuchen de inmediato en cualquier pista, también con la pantalla apagada o la app en segundo plano, para no depender de la salida plana del dispositivo.

**Why this priority**: Es la carencia funcional más visible de Android: Ajustes > Audio solo muestra un aviso de «audio nativo». Sin paridad de audio, la app pierde una función central que el usuario ya usa en escritorio.

**Independent Test**: En un Android real o emulador, abrir Ajustes > Audio, activar el ecualizador, recorrer los presets y mover bandas y preamplificador; activar normalización, mono, balance y fundido; reproducir una pista local, una descargada y una en línea; cambiar de pista, apagar/encender la pantalla y relanzar la app. Comprobar que el sonido cambia, que no hay silencios ni cortes y que los valores persisten.

**Acceptance Scenarios**:

1. **Given** una pista en reproducción en Android, **When** el usuario activa el ecualizador y cambia entre los presets disponibles, **Then** el sonido cambia de forma audible y sin cortes, y el preset queda seleccionado y persistido.
2. **Given** el ecualizador activo, **When** el usuario mueve una banda o el preamplificador, **Then** el ajuste se aplica en menos de un segundo, no hay clics ni silencios y el valor se conserva al salir y volver a abrir la app.
3. **Given** una pista local, descargada o en línea, **When** el usuario cambia normalización, mono, balance o fundido entre canciones, **Then** el cambio afecta a la reproducción actual o a la siguiente pista según corresponda y se mantiene tras reiniciar la app.
4. **Given** una reproducción en segundo plano o con la pantalla apagada, **When** el usuario desbloquea y vuelve a la app, **Then** el procesamiento sigue activo y la pista continúa sin reiniciarse ni quedar en silencio.
5. **Given** un dispositivo o una pista que no permite aplicar un efecto concreto, **When** el usuario lo activa, **Then** la app muestra un aviso comprensible y no bloqueante, mantiene la reproducción sonando y no oculta el resto de controles de audio.
6. **Given** una pista en reproducción, **When** el usuario hace un salto manual al final de la pista con el fundido activado, **Then** el fundido no se aplica al salto manual y la pista siguiente empieza limpia.

---

### User Story 2 - Perfil de artista y catálogo público sin cuenta (Priority: P1)

Como oyente, quiero abrir el perfil de un artista desde el reproductor, una fila o la búsqueda y ver sus canciones, álbumes, sencillos y playlists públicas sin que la app me pida una cuenta de YouTube Music ni muestre un error de cuenta, para explorar música aunque nunca haya iniciado sesión.

**Why this priority**: Hoy tocar el artista del reproductor muestra «No se pudo abrir» y un error de cuenta de YouTube Music, aunque el catálogo del artista es público. Es un fallo de uso cotidiano que rompe una ruta básica de descubrimiento.

**Independent Test**: Sin cuenta conectada, abrir un artista desde el reproductor, desde una fila de canción y desde la búsqueda; abrir un álbum, una playlist pública y un mix público; reproducir una de sus canciones y volver atrás. Comprobar que no aparece ningún mensaje de cuenta ni de plataforma y que los datos del artista se muestran correctamente.

**Acceptance Scenarios**:

1. **Given** la app sin cuenta conectada, **When** el usuario toca el nombre del artista en el reproductor, **Then** se abre su perfil con nombre, imagen, canciones populares y secciones de álbumes o sencillos, sin pedir cuenta ni mostrar errores.
2. **Given** un artista abierto, **When** el usuario toca una canción, un álbum o un sencillo, **Then** el contenido se reproduce o se abre correctamente y el botón Atrás vuelve a la pantalla anterior conservando la reproducción.
3. **Given** un álbum, una playlist pública o un mix público, **When** el usuario lo abre desde Inicio, la búsqueda o el perfil de un artista, **Then** se muestra su contenido y se puede reproducir sin cuenta conectada.
4. **Given** un nombre de artista ambiguo o inexistente, **When** el usuario intenta abrirlo, **Then** la app muestra un mensaje claro de «no encontramos ese artista» con una acción para volver o buscar, sin mencionar cuentas ni plataformas.
5. **Given** un artista sin canciones populares o sin álbumes disponibles en la región, **When** se abre su perfil, **Then** se muestra el perfil con un estado vacío comprensible y las acciones disponibles, sin bloquear la app.
6. **Given** la app sin conexión, **When** el usuario intenta abrir un artista o una colección pública, **Then** se muestra un estado sin conexión comprensible y la biblioteca local sigue disponible.

---

### User Story 3 - Recomendaciones, mixes y «Escuchar de nuevo» sin cuenta (Priority: P2)

Como oyente, quiero que las recomendaciones, los mixes de canciones y «Escuchar de nuevo» funcionen sin tener que conectar una cuenta, usando mi historial local y el catálogo público, para seguir descubriendo música desde el primer uso.

**Why this priority**: La cuenta de YouTube Music puede enriquecer las recomendaciones, pero no debe ser un requisito para escuchar música ni para recuperar lo que ya se escuchó. Sin cuenta, la app debe seguir siendo útil y personal.

**Independent Test**: Sin cuenta, reproducir varias pistas, abrir Inicio y comprobar que «Escuchado hace poco» muestra el historial local; iniciar una radio o un mix desde una canción y comprobar que la cola se llena con canciones relacionadas; con cuenta conectada, comprobar que las recomendaciones y «Escuchar de nuevo» de la cuenta se suman sin duplicar las locales.

**Acceptance Scenarios**:

1. **Given** el usuario reprodujo al menos una canción sin cuenta, **When** abre Inicio, **Then** «Escuchado hace poco» muestra esas pistas locales en orden reciente y permite reproducirlas de nuevo.
2. **Given** una canción en reproducción sin cuenta, **When** el usuario elige escuchar recomendaciones o un mix desde esa canción, **Then** se crea una cola de canciones relacionadas y la reproducción continúa sin pedir cuenta.
3. **Given** una recomendación o un mix público, **When** el usuario lo abre, **Then** se muestra su lista de canciones y se puede reproducir, guardar o descargar según las capacidades existentes.
4. **Given** el usuario sin cuenta y sin conexión, **When** abre Inicio, **Then** ve su biblioteca local, su historial reciente y las descargas disponibles, con un estado comprensible para las recomendaciones no disponibles.
5. **Given** una cuenta conectada, **When** el usuario abre Inicio, **Then** las recomendaciones y «Escuchar de nuevo» de la cuenta se muestran junto a las locales, sin duplicar canciones y sin ocultar el historial local.
6. **Given** una cuenta conectada cuya sesión caducó, **When** el usuario abre Inicio o recomendaciones, **Then** las funciones públicas y locales siguen funcionando y se ofrece reconectar la cuenta sin bloquear la pantalla.

---

### User Story 4 - Cuenta de Google opcional en Android (Priority: P2)

Como oyente en Android, quiero conectar mi cuenta de Google/YouTube Music desde Ajustes para ver mi biblioteca, mis playlists y mis recomendaciones personalizadas, y poder desconectarme cuando quiera, manteniendo la cuenta como una opción y no como un requisito.

**Why this priority**: El usuario pidió explícitamente incluir el inicio de sesión de Google si era posible. La cuenta desbloquea las funciones personalizadas que hoy solo existen en escritorio, pero debe seguir siendo opcional para no repetir el bloqueo del perfil de artista.

**Independent Test**: En Android, abrir Ajustes > Cuenta, conectar una cuenta de Google, verificar que aparecen nombre, correo, avatar y playlists; importar una playlist; relanzar la app y comprobar que la sesión sigue activa; cerrar sesión y comprobar que las funciones personalizadas desaparecen y las públicas siguen funcionando.

**Acceptance Scenarios**:

1. **Given** la app sin cuenta en Android, **When** el usuario abre Ajustes > Cuenta y elige conectar, **Then** se inicia un flujo de inicio de sesión comprensible y puede cancelarlo sin romper la app.
2. **Given** un inicio de sesión completado, **When** el usuario vuelve a la app, **Then** Ajustes > Cuenta muestra su nombre, correo, avatar y número de playlists, y la sesión persiste tras relanzar la app.
3. **Given** una cuenta conectada, **When** el usuario abre Inicio, **Then** aparecen las recomendaciones, mixes y «Escuchar de nuevo» de la cuenta, además de las funciones públicas y locales.
4. **Given** una cuenta conectada, **When** el usuario importa una playlist de la cuenta, **Then** la playlist queda en sus listas locales y se puede reproducir y descargar como cualquier lista existente.
5. **Given** una cuenta conectada, **When** el usuario cierra sesión, **Then** se eliminan la sesión y los datos personalizados de la cuenta de la app, la cuenta aparece como no conectada y las funciones públicas y locales siguen funcionando.
6. **Given** un fallo de inicio de sesión, cancelación, cierre de la ventana o sesión caducada, **When** el usuario vuelve a la app, **Then** ve un mensaje comprensible, puede reintentar y no se queda bloqueado en una pantalla de carga.
7. **Given** una cuenta conectada, **When** se revisan los datos guardados, **Then** las credenciales y cookies de la cuenta solo están en el almacén seguro del sistema y nunca en la base de datos local, archivos de configuración, registros ni interfaz.

---

### User Story 5 - Audio espacial en Android (Priority: P2)

Como oyente con auriculares, quiero usar los mismos modos y controles de audio espacial que en escritorio —suave, órbita, ancho, inmersivo y personalizado— en Android, con una degradación clara si el dispositivo no puede aplicarlos, para disfrutar de una experiencia de escucha envolvente.

**Why this priority**: El audio espacial forma parte del panel de Audio de escritorio. Para que la paridad de audio sea real debe estar disponible también en Android, aunque el dispositivo limite algunas variantes.

**Independent Test**: En Android con auriculares, activar el audio espacial, recorrer los modos, mover intensidad, mezcla, velocidad, distancia, reverberación, amplitud estéreo y dirección; cambiar de pista y relanzar la app. Comprobar que el efecto se percibe o que, si el dispositivo no lo soporta, se muestra un aviso claro sin dejar la reproducción en silencio.

**Acceptance Scenarios**:

1. **Given** una pista en reproducción con auriculares, **When** el usuario activa el audio espacial y elige un modo, **Then** el efecto se aplica de forma inmediata y sin cortes, y el modo queda seleccionado.
2. **Given** el audio espacial activo, **When** el usuario ajusta intensidad, mezcla, velocidad, distancia, reverberación, amplitud estéreo o dirección, **Then** cada control se aplica en menos de un segundo y se conserva tras relanzar la app.
3. **Given** un dispositivo que no puede aplicar el audio espacial, **When** el usuario lo activa, **Then** la app lo explica claramente, mantiene la reproducción sonando y no bloquea el ecualizador ni la salida de audio.
4. **Given** el audio espacial activo, **When** el usuario cambia de pista o de salida de audio (auriculares a altavoz), **Then** el efecto se mantiene o se adapta sin silencios ni errores.

---

### Edge Cases

- Teléfono sin cuenta conectada que abre un artista, un álbum, una playlist pública o un mix desde Inicio, búsqueda, reproductor o cola.
- Artista con nombre ambiguo, sin canciones populares, sin álbumes en la región o con contenido restringido.
- Mix o playlist pública privada, vacía, eliminada o que requiere cuenta; la app debe explicar la diferencia sin mostrar errores técnicos.
- Recomendaciones sin conexión, con la cola vacía, con una pista semilla que no tiene radio o con el historial local vacío.
- «Escuchar de nuevo» con historial local vacío, con pistas repetidas, con canciones eliminadas o con una cuenta conectada que también trae su propio historial.
- Inicio de sesión de Google cancelado, cerrado a mitad, bloqueado por el proveedor dentro de la app, con error de red, con verificación en dos pasos, con sesión caducada o revocada, o con una cuenta que no tiene YouTube Music.
- Cierre de sesión mientras suena una pista, durante una descarga o con la app en segundo plano.
- Pista en línea que cambia de formato o caduca, pista local sin formato compatible, pista descargada corrupta o pista que termina durante un cambio de audio.
- Ecualizador o audio espacial activados al mismo tiempo, cambios rápidos mientras suena música, o valores extremos de bandas, preamplificador, balance y mezcla.
- Pantalla apagada/encendida, app cerrada y reabierta sin matar el proceso, llamada entrante, desconexión de auriculares Bluetooth, cambio a altavoz y modo vibración.
- Dispositivo de gama baja con el procesamiento de audio activo; la reproducción debe seguir siendo fluida y no debe haber silencios.
- Escala de texto de 200 %, pantalla compacta, orientación horizontal y los nueve temas existentes en Ajustes > Audio y Ajustes > Cuenta.
- Función de YouTube Music desactivada en Ajustes: la app debe seguir reproduciendo la biblioteca local sin errores de cuenta ni de audio.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: En Android, Ajustes > Audio MUST ofrecer el ecualizador completo: activar/desactivar, los presets existentes de escritorio (Plano, Graves, Graves profundos, Agudos, Voz clara, Pop, Rock, Electrónica, Hip-hop, Clásica, Jazz y Acústica), modo personalizado, diez bandas de 31 Hz a 16 kHz con ganancia de -12 a +12 dB y preamplificador, con los mismos valores y semántica que en escritorio.
- **FR-002**: Los cambios del ecualizador MUST aplicarse en menos de un segundo a la reproducción actual —local, descargada o en línea— sin cortes, clics ni silencios, y MUST conservarse al salir de Ajustes, reiniciar la app o actualizar la app.
- **FR-003**: En Android, Ajustes > Audio MUST ofrecer los controles de salida de escritorio: normalizar volumen, audio mono, balance izquierda/derecha y fundido entre canciones; el fundido MUST aplicarse solo entre pistas locales o descargadas consecutivas y MUST NOT aplicarse al saltar manualmente una canción.
- **FR-004**: El procesamiento de audio Android MUST seguir activo con la pantalla apagada, la app en segundo plano y los controles de reproducción del sistema, y MUST sobrevivir a apagar/encender la pantalla y a cerrar y reabrir la app sin dejar la pista en silencio ni reiniciar la reproducción.
- **FR-005**: Si un dispositivo, una pista o un formato no permite aplicar un efecto de audio, la app MUST explicarlo con un mensaje comprensible y no bloqueante, MUST mantener la reproducción sonando y MUST conservar disponibles los demás controles.
- **FR-006**: En Android, Ajustes > Audio MUST ofrecer el audio espacial con los mismos modos y controles de escritorio —Apagado, Suave, Órbita, Ancho, Inmersivo, Personalizado; intensidad, mezcla, velocidad, distancia, reverberación, amplitud estéreo y dirección— con un efecto equivalente al de escritorio, aplicación inmediata, persistencia y degradación clara si el dispositivo no lo soporta. No se exige una implementación idéntica, pero los parámetros MUST producir un cambio perceptible y la reproducción MUST NOT quedar en silencio.
- **FR-007**: Los ajustes de audio Android MUST guardarse al instante, sin botón «Guardar cambios», y MUST usar el esquema de ajustes existente de forma compatible con escritorio; los valores por defecto y los límites MUST coincidir con los de escritorio.
- **FR-008**: Abrir un artista desde el reproductor, una fila, la búsqueda o una colección MUST funcionar sin cuenta de Google conectada y MUST mostrar nombre, imagen, canciones populares y secciones de álbumes, sencillos o playlists públicas cuando estén disponibles.
- **FR-009**: Los álbumes, playlists públicas, mixes públicos y canciones del catálogo público MUST poder abrirse, reproducirse y guardarse sin cuenta conectada; la app MUST NOT mostrar mensajes de «solo disponible en Windows», errores de binding ni avisos de cuenta en esas rutas.
- **FR-010**: Si un artista o una colección pública no existe, es ambiguo, está restringido o no tiene contenido, la app MUST mostrar un estado vacío o de error comprensible con una acción para volver o buscar, sin mencionar cuentas ni plataformas.
- **FR-011**: «Escuchar de nuevo» o «Escuchado hace poco» MUST funcionar sin cuenta usando el historial local de reproducción, en orden reciente y sin duplicados; MUST conservarse al reiniciar la app y MUST seguir disponible sin conexión para las pistas locales o descargadas.
- **FR-012**: Las recomendaciones y mixes de canciones MUST poder iniciarse sin cuenta a partir de la pista actual o del historial local, y MUST llenar la cola con canciones relacionadas reproducibles; si la fuente pública no está disponible, la app MUST explicarlo y conservar la cola local.
- **FR-013**: Con una cuenta conectada, Inicio MUST mostrar las recomendaciones, mixes y «Escuchar de nuevo» de la cuenta junto a los locales, sin duplicar canciones ni ocultar el historial local; la cuenta MUST enriquecer la experiencia, no bloquearla.
- **FR-014**: Sin cuenta conectada, la app MUST NOT pedir inicio de sesión para buscar, reproducir, abrir artistas, abrir colecciones públicas, usar recomendaciones públicas, usar el historial local, gestionar la biblioteca local, descargar o ajustar el audio; Ajustes > Cuenta MUST explicar que la cuenta es opcional y qué beneficios aporta.
- **FR-015**: En Android, el usuario MUST poder conectar una cuenta de Google/YouTube Music desde Ajustes > Cuenta mediante un flujo web embebido comprensible; tras conectar MUST ver nombre, correo, avatar y playlists de la cuenta, y la sesión MUST persistir tras reiniciar la app. Si el proveedor bloquea el flujo embebido, la app MUST mostrar un aviso claro, dejar la cuenta como no conectada y conservar todas las funciones públicas y locales.
- **FR-016**: El usuario MUST poder cerrar sesión en Android; al hacerlo se MUST eliminar la sesión y los datos personalizados de la cuenta de la app, la cuenta MUST aparecer como no conectada y las funciones públicas y locales MUST seguir funcionando.
- **FR-017**: Las credenciales, cookies y tokens de la cuenta MUST guardarse únicamente en el almacén seguro del sistema operativo Android; MUST NOT escribirse en la base de datos local, archivos de configuración, registros, respuestas de error ni interfaz.
- **FR-018**: Los errores de cuenta —inicio cancelado, ventana cerrada, error de red, verificación en dos pasos, bloqueo del flujo embebido, sesión caducada o revocada— MUST mostrarse con un mensaje comprensible y una acción para reintentar o volver, sin dejar la app bloqueada ni afectar la reproducción local.
- **FR-019**: Con una cuenta conectada, el usuario MUST poder ver e importar sus playlists de la cuenta como listas locales, y MUST poder reproducirlas y descargarlas con las capacidades existentes.
- **FR-020**: La app MUST mantener la cuenta como opcional en todo el producto: cerrar sesión o no tener cuenta MUST dejar la búsqueda, la reproducción, los artistas, las colecciones públicas, las recomendaciones públicas, el historial local, las descargas y los ajustes de audio plenamente utilizables.
- **FR-021**: Los cambios compartidos entre escritorio y Android MUST conservar el comportamiento de escritorio; las diferencias de Android MUST quedar aisladas por plataforma y documentadas, sin añadir permisos, telemetría ni cuentas propias de STEFANI.
- **FR-022**: La interfaz Android de Ajustes > Audio y Ajustes > Cuenta MUST ser mobile-first, accesible, compatible con los nueve temas existentes, con objetivos táctiles de al menos 44 px, sin desbordamientos a 200 % de escala de texto y con guardado inmediato.
- **FR-023**: La documentación de Android, arquitectura, decisiones y pruebas MUST actualizarse con el alcance, las diferencias respecto a escritorio, las limitaciones de dispositivo y la matriz de verificación de esta feature.
- **FR-024**: La entrega MUST incluir pruebas automatizadas de la lógica de audio, del catálogo público, del historial local, de la cuenta y de la interfaz móvil, además de verificación en un Android real o emulador para reproducción, audio, artistas, recomendaciones y cuenta.

### Key Entities

- **Ajustes de audio**: configuración persistente del oyente con ecualizador (estado, preset, diez bandas, preamplificador), salida (normalizar, mono, balance, fundido) y audio espacial (estado, modo, intensidad, mezcla, velocidad, dirección, distancia, reverberación, amplitud estéreo); compartida semánticamente con escritorio.
- **Perfil de artista**: página pública con nombre, imagen, canciones populares, álbumes, sencillos y playlists o mixes relacionados; puede abrirse sin cuenta.
- **Colección pública**: álbum, playlist pública o mix público con título, portada, metadatos y lista de canciones; puede abrirse y reproducirse sin cuenta.
- **Recomendación o mix**: lista de canciones relacionadas generada a partir de una pista, un historial o una fuente pública; puede requerir cuenta solo cuando la fuente sea personalizada de la cuenta.
- **Historial local**: pistas reproducidas recientemente en el dispositivo, usado para «Escuchar de nuevo» sin cuenta.
- **Cuenta de Google**: estado opcional de conexión con nombre, correo, avatar y playlists; puede estar no conectada, conectada, caducada o con error.
- **Sesión de cuenta**: credenciales y cookies de la cuenta; viven solo en el almacén seguro del sistema y se eliminan al cerrar sesión.
- **Estado de reproducción de audio**: combinación de pista actual, procesamiento activo, dispositivo de salida y estado de reproducción que debe mantenerse coherente al cambiar ajustes, pistas o ciclo de vida de la app.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En Android, el 100 % de los presets de ecualizador de escritorio, las diez bandas y el preamplificador están disponibles en Ajustes > Audio y sus valores persisten tras reiniciar la app.
- **SC-002**: Un cambio de ecualizador, salida o audio espacial se aplica en menos de 1 segundo y no provoca silencios, cortes ni reinicios de la pista en al menos el 95 % de los cambios realizados en una sesión de prueba en dispositivo real.
- **SC-003**: El 100 % de los enlaces de artista desde el reproductor, las filas y la búsqueda abren un perfil o muestran un estado «no encontrado» comprensible; ninguno muestra un error de cuenta o de plataforma cuando no hay cuenta conectada.
- **SC-004**: Sin cuenta conectada, el 100 % de los flujos de artista, álbum, playlist pública, mix público, búsqueda, reproducción, historial local, descargas y ajustes de audio completan su tarea sin pedir inicio de sesión.
- **SC-005**: Tras reproducir al menos una canción sin cuenta, «Escuchado hace poco» muestra esa pista en el 100 % de los casos y la conserva tras reiniciar la app.
- **SC-006**: Iniciar una recomendación o un mix desde una canción sin cuenta llena la cola con al menos una canción reproducible en el 90 % de los intentos con conexión; si no hay conexión, la app muestra un estado comprensible en el 100 % de los casos.
- **SC-007**: Un usuario puede conectar una cuenta de Google en Android, ver su nombre, correo, avatar y playlists, y conservar la sesión tras reiniciar la app en menos de 2 minutos en una conexión normal.
- **SC-008**: Cerrar sesión elimina la sesión y los datos personalizados de la cuenta; después de cerrar sesión, el 100 % de las funciones públicas y locales siguen funcionando.
- **SC-009**: Una revisión de los datos guardados confirma que ninguna credencial, cookie o token de la cuenta aparece en la base de datos local, archivos de configuración, registros ni interfaz.
- **SC-010**: Las pruebas de regresión de escritorio y Android pasan; no se añaden permisos, telemetría ni cuentas propias de STEFANI, y el comportamiento de escritorio no cambia.
- **SC-011**: Ajustes > Audio y Ajustes > Cuenta se pueden recorrer completos en una pantalla compacta de 360 px de ancho y al 200 % de escala de texto, con todos los controles alcanzables y sin scroll horizontal no intencional.

## Assumptions

- La cuenta de Google/YouTube Music es opcional por diseño: el catálogo público, el historial local, las recomendaciones basadas en la pista actual y el audio funcionan sin iniciar sesión; la cuenta solo añade personalización, biblioteca y playlists de la cuenta.
- El catálogo público de YouTube Music puede leerse sin cookies de cuenta para artistas, álbumes, playlists y mixes públicos; el contenido privado, regional o que exija sesión seguirá requiriendo cuenta y se explicará con un estado comprensible.
- «Escuchar de nuevo» se resuelve por defecto con el historial local de reproducción; cuando haya cuenta conectada, se combinará con el historial de la cuenta sin duplicados.
- El inicio de sesión de Google en Android se realizará mediante un flujo web embebido y la sesión se guardará en el almacén seguro del sistema; si el proveedor bloquea el inicio de sesión embebido, la app lo comunicará claramente, dejará la cuenta como no conectada y mantendrá todas las funciones públicas y locales disponibles. La cuenta sigue siendo opcional.
- El audio de Android se procesará de forma que siga funcionando con reproducción en segundo plano, controles del sistema, pistas locales, descargadas y en línea; la solución técnica concreta se decidirá en el plan y no podrá romper la reproducción ni el comportamiento de escritorio.
- El audio espacial puede degradarse según el dispositivo o la salida (altavoz, auriculares, Bluetooth); la app debe explicar la limitación y nunca dejar la reproducción en silencio. Se exige un efecto equivalente con los mismos modos y parámetros de escritorio, no una implementación idéntica en todos los dispositivos.
- Los ajustes de audio se guardan por dispositivo, no se sincronizan en la nube, y conservan el esquema y los límites actuales de escritorio.
- La función de YouTube Music sigue controlada por el ajuste existente de la app; si está desactivada, la app funciona solo con la biblioteca local y no muestra errores de cuenta.
- No se añaden cuentas propias de STEFANI, telemetría, permisos nuevos ni sincronización en la nube; la única cuenta es la de Google/YouTube Music que el usuario decida conectar.
