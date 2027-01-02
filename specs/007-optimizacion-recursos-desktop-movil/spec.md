# Feature Specification: Optimización integral de recursos para escritorio y móvil

**Feature Branch**: `007-optimizacion-recursos-desktop-movil`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: "necesito que hagamos una optimizacion a fondo de todo el proyecto tanto de la version de escritorio como de la version movil con el fin de reducir al maximo el consumo de recursos gpu cpu y ram actual del programa sin perder ninguna de las caracteristicas y funcionalidades que tenemos actualmente"

## Clarifications

### Session 2027-01-01

- Q: ¿Con qué entorno se deben validar los objetivos de rendimiento de la app móvil para cerrar esta feature? → A: Solo TinyDroid/emulador, documentando la limitación.
- Q: ¿Se permite que la app reduzca dinámicamente la calidad de los efectos visuales visibles en equipos de bajos recursos para alcanzar los objetivos, o la apariencia visible debe permanecer idéntica? → A: Mantener la apariencia visible idéntica; optimizar solo trabajo innecesario, oculto, en pausa o sin cambios.
- Q: ¿Las comprobaciones de rendimiento deben bloquear automáticamente el CI en cada cambio, o ser evidencia reproducible local/manual complementaria a las pruebas existentes? → A: Chequeos deterministas en CI + mediciones locales obligatorias en hardware de referencia para cerrar.
- Q: ¿Debe la app mostrar un panel o modo de diagnóstico de rendimiento al usuario, o las mediciones deben hacerse solo desde fuera para verificar la optimización? → A: Sin panel visible; mediciones solo locales para verificación y documentación.
- Q: Si una optimización no alcanza uno de los porcentajes objetivo sin perder funciones o fidelidad visual, ¿cómo debe tratarse ese objetivo al cerrar la feature? → A: Priorizar la paridad funcional y visual; documentar con evidencia cualquier objetivo no alcanzado y no declararlo verificado.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consumo mínimo en reposo y en segundo plano (Priority: P1)

Como oyente de STEFANI en escritorio y en móvil, quiero que la app consuma el mínimo posible cuando está abierta sin reproducir, cuando la ventana está minimizada o cuando el teléfono está en segundo plano con la pantalla apagada, para no gastar batería, ventilación, energía ni memoria mientras no la estoy usando, y que al volver la app responda de inmediato en el mismo estado en que la dejé.

**Why this priority**: Es la optimización con mayor impacto cotidiano y la más fácil de comprobar con mediciones objetivas; además, si el reposo y el segundo plano no se optimizan primero, cualquier mejora en reproducción o navegación queda tapada por un gasto constante de recursos.

**Independent Test**: Abrir la app en escritorio sin reproducir, dejarla estática en Inicio durante un periodo medido y repetir con la ventana minimizada o en la bandeja; hacer lo mismo en móvil con la app en segundo plano y con la pantalla apagada, primero en pausa y después con reproducción activa. Registrar CPU, GPU y RAM antes y después, y comprobar que al restaurar la app el estado, la posición de reproducción y los controles siguen disponibles.

**Acceptance Scenarios**:

1. **Given** la app de escritorio abierta en Inicio, sin reproducción ni descargas activas y la interfaz visible sin cambios, **When** se observa durante un periodo representativo, **Then** el consumo medio de CPU, GPU y RAM cumple el presupuesto definido y no hay trabajo continuo de animación o dibujo cuando nada cambia en pantalla.
2. **Given** la app de escritorio minimizada o enviada a la bandeja del sistema, **When** permanece oculta durante un periodo representativo, **Then** el trabajo no necesario se suspende, el consumo de CPU y GPU baja respecto a la línea base y, al restaurar la ventana, la interfaz vuelve a su estado anterior sin recargar ni perder la reproducción.
3. **Given** la app móvil en segundo plano con la reproducción pausada y la pantalla apagada, **When** permanece así durante un periodo representativo, **Then** la actividad de CPU y GPU se reduce al mínimo, no se generan fotogramas ni animaciones innecesarias y al volver la interfaz está lista y en el mismo punto.
4. **Given** la app móvil reproduciendo en segundo plano con la pantalla apagada o en otra aplicación, **When** transcurre el tiempo, **Then** el audio continúa sin cortes, la notificación y los controles del sistema siguen funcionando y el trabajo ajeno a la reproducción se suspende.
5. **Given** la app de escritorio reproduciendo mientras está oculta en la bandeja, **When** se restaura la ventana, **Then** el audio no se interrumpe y la interfaz actualiza su estado sin iniciar cargas innecesarias.

---

### User Story 2 - Reproducción, letras y navegación fluidas sin perder la experiencia (Priority: P1)

Como oyente, quiero reproducir música con letras sincronizadas, modo inmersivo, temas, efectos visuales y sonoros y desplazarme por toda la app con fluidez usando menos CPU, GPU y RAM, para que la experiencia se sienta igual de completa y atractiva que hoy pero sin calentar el equipo ni agotar la batería.

**Why this priority**: La reproducción y las vistas con más animaciones son el núcleo del producto y el punto donde más se notan los picos de recursos; optimizarlas sin degradar la experiencia es imprescindible para que la feature sea aceptable.

**Independent Test**: Reproducir una pista con letra sincronizada en escritorio y en móvil, activar el modo inmersivo y los efectos disponibles, recorrer Inicio, Biblioteca, Listas, Descargas, Ajustes y el reproductor completo, y medir fluidez, sincronización y consumo de recursos. Repetir con cada tema, con movimiento reducido y con distintos tamaños de ventana y orientaciones.

**Acceptance Scenarios**:

1. **Given** una pista con letra sincronizada reproduciéndose en escritorio con el modo inmersivo y sus efectos activos, **When** se observa la reproducción, **Then** la letra, el progreso y los efectos permanecen sincronizados y fluidos dentro del objetivo de fotogramas, con los niveles de CPU, GPU y RAM reducidos frente a la línea base.
2. **Given** una pista reproduciéndose en móvil con cualquiera de los nueve temas, el acento de portada y las vistas de letra o inmersiva, **When** el usuario interactúa y hace scroll, **Then** la reproducción no tiene cortes ni retrasos perceptibles y el consumo de recursos cumple el presupuesto móvil.
3. **Given** la app abierta en cualquier pantalla, **When** el usuario cambia de tema, abre y cierra paneles, alterna entre vistas o redimensiona la ventana repetidamente, **Then** la interfaz responde sin tirones y el trabajo de animación o dibujo de las vistas ocultas se detiene.
4. **Given** una pista en pausa, **When** el usuario permanece en la vista de letras o inmersiva sin interactuar, **Then** los efectos y animaciones innecesarias se suspenden sin cambiar la apariencia que se ve al reanudar.
5. **Given** movimiento reducido activado, un tema Apple en escritorio o cualquiera de los nueve temas móviles, **When** se usa la app, **Then** todas las funciones, temas y preferencias de accesibilidad siguen disponibles y fluidas, sin eliminar efectos ni opciones.

---

### User Story 3 - Bibliotecas grandes y tareas simultáneas sin picos de memoria (Priority: P2)

Como oyente con una biblioteca grande que descarga listas mientras escucha música, consulta letras o usa funciones de IA, quiero que la app siga respondiendo y mantenga la memoria acotada aunque haya miles de canciones, portadas y tareas en curso, para que no se vuelva lenta ni se cierre por falta de memoria.

**Why this priority**: Las bibliotecas y las tareas en segundo plano son los escenarios donde aparecen los picos de RAM y los bloqueos de interfaz; resolverlos completa la optimización profunda sin sacrificar funciones.

**Independent Test**: Abrir una biblioteca y una lista de al menos 2 000 pistas, recorrerlas de principio a fin varias veces, cambiar entre vistas y reproducir; después iniciar una descarga de lista junto con la carga de letras y una tarea de IA mientras se escucha y se hace scroll. Medir memoria, fluidez, respuesta de la interfaz y continuidad de las tareas.

**Acceptance Scenarios**:

1. **Given** una lista de al menos 2 000 pistas con portadas, **When** el usuario la recorre de arriba abajo y vuelve varias veces, **Then** el desplazamiento mantiene el objetivo de fluidez, la interfaz no se congela y el crecimiento de memoria queda acotado tras el primer recorrido.
2. **Given** una descarga de lista, la carga de letras y una tarea de IA activas mientras se reproduce música y se navega por la biblioteca, **When** el usuario interactúa con la app, **Then** la interfaz sigue respondiendo, la reproducción no se corta y las tareas conservan su progreso, cancelación y reintento.
3. **Given** la app después de navegar repetidamente entre Inicio, Biblioteca, Listas, Descargas, Ajustes y el reproductor, **When** se comparan ciclos consecutivos, **Then** la memoria liberada vuelve a un nivel cercano al inicial y no crece de forma sostenida.
4. **Given** una sesión larga con reproducción, navegación y descargas durante varias horas, **When** se observa el uso de recursos, **Then** no hay crecimiento ilimitado de memoria, degradación progresiva ni cierres inesperados.
5. **Given** una biblioteca con portadas faltantes, imágenes muy grandes, títulos largos o listas vacías, **When** se navega por ella, **Then** los estados vacíos y los recursos de imagen se comportan de forma acotada, sin picos de memoria ni errores visibles.

---

### User Story 4 - Paridad total de funciones y evidencia reproducible en ambas plataformas (Priority: P2)

Como usuario y responsable del producto, quiero que la optimización cubra escritorio y móvil sin quitar, ocultar ni degradar ninguna característica, tema, efecto o flujo existente, y quiero contar con mediciones antes y después que demuestren la mejora y permitan repetir la comprobación.

**Why this priority**: La optimización solo es válida si no rompe nada; la paridad funcional y la evidencia reproducible son la condición de aceptación que protege todo lo ya construido.

**Independent Test**: Recorrer la matriz de funciones de escritorio y móvil antes y después de los cambios, comparar capturas y resultados de pruebas existentes, y revisar el informe de mediciones con el mismo equipo, datos y escenarios para la línea base y el resultado final.

**Acceptance Scenarios**:

1. **Given** la app de escritorio, **When** se recorre la matriz completa de funciones —reproducción local y en línea, letras, karaoke, inmersivo, temas incluido Apple, efectos de ventana, biblioteca, listas, descargas, ajustes, IA, cuenta opcional y bandeja—, **Then** todas siguen presentes y funcionando como antes de la optimización.
2. **Given** la app móvil, **When** se recorre la matriz completa —navegación, reproducción, los nueve temas, letras, audio, descargas, catálogo público, cuenta opcional y ajustes—, **Then** todas siguen presentes y funcionando como antes de la optimización, sin cambios de comportamiento en escritorio.
3. **Given** la línea base y el resultado final medidos en el mismo entorno, **When** se comparan por escenario y plataforma, **Then** existe evidencia verificable de la reducción de CPU, GPU y RAM, junto con las limitaciones ambientales encontradas.
4. **Given** una optimización que no pueda alcanzar un objetivo sin sacrificar una función, efecto o calidad visual o sonora, **When** se evalúa el conflicto, **Then** se conserva la función y se documenta la desviación con evidencia en lugar de eliminar o degradar la experiencia de forma silenciosa.
5. **Given** la app final, **When** se ejecutan las pruebas existentes y las nuevas comprobaciones de rendimiento, **Then** todas pasan y no se introduce telemetría, cuentas propias, dependencias de red ni recolección de datos del usuario.

---

### Edge Cases

- Biblioteca o lista con más de 2 000 pistas, listas muy largas, muchas portadas o títulos extensos.
- Reproducción de varias horas seguidas, pistas muy largas, cambios repetidos de pista, pausa, búsqueda y reanudación.
- Ventana minimizada, oculta en la bandeja, restaurada, movida entre monitores o redimensionada repetidamente.
- App móvil en segundo plano, pantalla apagada, bloqueo, rotación, ventanas divididas, cambio de tamaño de letra al 200 % y cambio de tema.
- Llamadas, notificaciones u otras interrupciones de audio en móvil y reanudación posterior.
- Equipos con poca memoria, GPU integrada o renderizado por software, y pantallas de 60 Hz, 120 Hz o superiores.
- Movimiento reducido activado, modo de contraste alto o uso con teclado y lector de pantalla.
- Descargas, carga de letras, traducción o tareas de IA simultáneas con reproducción y navegación.
- Fallos de red, pistas no disponibles, portadas rotas o archivos descargados ausentes.
- Sesiones largas con cambios repetidos entre Inicio, Biblioteca, Listas, Descargas, Ajustes e inmersivo.
- Dispositivos o sistemas donde no exista un contador de GPU por aplicación o no haya un dispositivo Android físico disponible para medir.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La entrega MUST establecer y registrar una línea base de consumo de CPU, GPU y RAM para escritorio y móvil en los escenarios representativos —reposo visible, ventana oculta, segundo plano con y sin reproducción, reproducción con letras e inmersivo, navegación, lista grande, tareas simultáneas y sesión prolongada— antes de aplicar optimizaciones.
- **FR-002**: La app MUST reducir el consumo de CPU, GPU y RAM en los escenarios medidas respecto a la línea base, cumpliendo los objetivos cuantitativos de Success Criteria tanto en escritorio como en móvil.
- **FR-003**: Cuando no haya reproducción ni actividad visible, la app MUST detener todo trabajo continuo de animación, dibujo o actualización que no sea necesario para la interfaz mostrada.
- **FR-004**: La app MUST suspender el trabajo no necesario cuando la ventana esté minimizada u oculta, cuando esté en segundo plano o cuando la pantalla del móvil esté apagada; al volver a primer plano MUST reanudar el estado y la interfaz sin pérdida de datos ni recarga completa.
- **FR-005**: La reproducción en segundo plano MUST conservar audio, controles del sistema, progreso y continuidad; las tareas de descarga y red MUST conservar su estado, progreso, cancelación y reintento mientras la interfaz está suspendida.
- **FR-006**: La reproducción con letras sincronizadas, karaoke, modo inmersivo, temas, efectos visuales y procesamiento de audio MUST mantenerse sincronizada y fluida, actualizando solo lo que está visible y sin perder ninguna capacidad ni calidad perceptible; la calidad visible MUST NOT reducirse dinámicamente en equipos de bajos recursos.
- **FR-007**: Las bibliotecas, listas y rejillas grandes MUST cargar, mostrar y liberar recursos de forma acotada, sin bloquear la interfaz y sin crecimiento sostenido de memoria durante recorridos o ciclos repetidos.
- **FR-008**: Los recursos de imagen, portadas y datos auxiliares MUST tener un uso acotado y liberarse cuando dejan de ser necesarios, evitando picos y acumulación ilimitada en sesiones largas.
- **FR-009**: Las tareas costosas —descargas, carga y traducción de letras, consultas de IA, importación, búsqueda y actualización de catálogo— MUST ejecutarse sin congelar la interfaz ni saturar CPU o RAM, manteniendo su comportamiento y controles actuales.
- **FR-010**: La optimización MUST conservar el 100 % de las características y funcionalidades actuales de escritorio y móvil, incluidos los nueve temas móviles, el tema Apple de escritorio, los efectos visuales y sonoros, la accesibilidad, el movimiento reducido, la reproducción en segundo plano y los flujos de cuenta opcional y catálogo público.
- **FR-011**: Los cambios compartidos entre escritorio y móvil MUST documentar su efecto en cada plataforma y MUST NOT alterar el comportamiento de la otra; las rutas nativas y el aislamiento de plataforma existentes se conservan.
- **FR-012**: La entrega MUST NOT introducir telemetría, cuentas propias, llamadas a servicios adicionales, recolección de datos del usuario ni un panel o modo de diagnóstico visible en la interfaz; las mediciones y evidencias se generan y conservan localmente para verificación y documentación.
- **FR-013**: El uso de memoria y la fluidez MUST mantenerse estables durante sesiones prolongadas y tras ciclos repetidos de navegación, cambios de tema y apertura de paneles o vistas.
- **FR-014**: La entrega MUST incluir comprobaciones deterministas aptas para integración continua que detecten regresiones de recursos sin depender de hardware gráfico, y mediciones locales obligatorias en el hardware de referencia antes de cerrar la validación, con evidencia antes/después por plataforma y escenario, entorno, metodología y limitaciones reales; no se declarará una mejora sin medición observada.
- **FR-015**: Si un objetivo de recursos entra en conflicto con la paridad funcional, visual o sonora, MUST preservarse la característica; si un objetivo no se alcanza por una limitación técnica demostrada, MUST documentarse la desviación con evidencia y MUST NOT declararse ese objetivo como verificado, sin eliminar, ocultar ni degradar opciones de forma silenciosa.
- **FR-016**: Las pruebas y flujos existentes de escritorio, móvil y extremo a extremo MUST seguir pasando; la documentación de arquitectura, pruebas, Android y decisiones afectada MUST actualizarse con los resultados y reglas de rendimiento resultantes.

### Key Entities *(include if feature involves data)*

- **Escenario de rendimiento**: combinación de plataforma, estado de la app y acciones representativas que se mide de forma reproducible.
- **Línea base de recursos**: valores registrados de CPU, GPU, RAM y fluidez para cada escenario antes de la optimización, junto con el entorno y la versión de referencia.
- **Presupuesto de recursos**: objetivos máximos o de reducción por plataforma y escenario que debe cumplir la entrega.
- **Matriz de paridad funcional**: inventario de características de escritorio y móvil con su estado y evidencia de no regresión.
- **Informe de verificación de rendimiento**: comparación antes/después, metodología, entorno, limitaciones y conclusión por escenario.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: La línea base y el resultado final se miden en las mismas condiciones de equipo, datos y escenarios para escritorio y móvil, con resultados repetibles y desviación documentada cuando el entorno varíe.
- **SC-002**: En escritorio, con la ventana visible en una pantalla estática sin reproducción ni tareas activas, el uso medio de CPU y la actividad de GPU se reducen al menos un 50 % y la RAM residente al menos un 30 % respecto a la línea base, sin trabajo continuo de dibujo o animación cuando nada cambia.
- **SC-003**: En escritorio durante reproducción con letra sincronizada, modo inmersivo, tema activo y efectos encendidos, al menos el 95 % de los fotogramas se mantiene dentro de 16,7 ms, la sincronización de audio y letra no cambia y el consumo medio de CPU y GPU baja al menos un 30 % y la RAM al menos un 20 % frente a la línea base.
- **SC-004**: En móvil con la reproducción pausada y la app en segundo plano o con la pantalla apagada, la actividad de CPU y GPU se reduce al menos un 70 % respecto a la línea base y no se generan fotogramas innecesarios; con reproducción en segundo plano activa, el audio continúa sin interrupciones y la actividad no relacionada con el audio también se reduce.
- **SC-005**: En móvil durante reproducción con letra, tema activo y scroll, al menos el 95 % de los fotogramas se mantiene dentro de 16,7 ms cuando el entorno móvil de referencia —TinyDroid o emulador— permite medirlo, sin cortes de audio, y el consumo medio de CPU, GPU y RAM cumple una reducción mínima del 30 %, 30 % y 20 % respectivamente frente a la línea base; cualquier métrica no observable en ese entorno se documenta como limitación.
- **SC-006**: En una lista de al menos 2 000 pistas, el desplazamiento y la navegación mantienen al menos el 95 % de los fotogramas dentro de 16,7 ms, la RAM en esa vista se reduce al menos un 25 % respecto a la línea base y el crecimiento de memoria tras diez ciclos de navegación no supera el 10 % sobre el nivel estabilizado.
- **SC-007**: Con descarga de lista, letras e IA activas a la vez que la reproducción y el scroll, al menos el 95 % de las interacciones se refleja en la interfaz en 100 ms o menos, la reproducción no se corta y las tareas mantienen progreso, cancelación y reintento.
- **SC-008**: Tras una sesión continua de al menos cuatro horas con reproducción, navegación, cambios de tema y descargas, el crecimiento de memoria no supera el 10 % sobre el nivel estabilizado y no aparece degradación progresiva ni cierres inesperados.
- **SC-009**: El 100 % de las funciones y temas existentes en escritorio y móvil sigue disponible y el 100 % de las pruebas y escenarios de aceptación existentes pasan; la revisión visual antes/después no muestra cambios no intencionados y no se introduce telemetría ni recolección de datos.
- **SC-010**: El tiempo de apertura de la app no aumenta respecto a la línea base y el informe de verificación documenta, por plataforma y escenario, los valores antes/después, la metodología reproducible y las limitaciones reales de medición.

## Assumptions

- La plataforma de escritorio de referencia es Windows, la plataforma probada del proyecto; móvil incluye la app Android y la shell móvil, y los objetivos móviles se validan en TinyDroid/emulador, documentando explícitamente la limitación de no medir en un dispositivo Android físico.
- La línea base se toma del estado actual del proyecto antes de esta feature, en el mismo equipo y con el mismo conjunto de datos; los objetivos porcentuales son mínimos y cualquier reducción adicional sin pérdida de funciones es bienvenida.
- «Sin perder ninguna característica ni funcionalidad» incluye todos los temas y efectos visuales, el procesamiento de audio, las descargas, la biblioteca y listas, las letras y traducción, la IA, la cuenta opcional, el catálogo público, los ajustes, la bandeja del sistema, la reproducción en segundo plano y la accesibilidad; la apariencia y el comportamiento visibles se conservan.
- Las optimizaciones pueden adaptar trabajo interno cuando la app está oculta, minimizada, en segundo plano, pausada o sin cambios visibles; no pueden cambiar la experiencia ni la calidad visible cuando el usuario está viendo o usando una función, ni siquiera en equipos de bajos recursos.
- Algunos equipos o dispositivos pueden no exponer contadores de GPU por aplicación; en ese caso se usan métricas objetivas disponibles de fluidez, CPU y memoria y se documenta la limitación, sin presentar una medición no realizada como verificada.
- La optimización se centra en el consumo de recursos del cliente y no cambia la velocidad o disponibilidad de servicios externos, proveedores de audio o redes; las funciones y contratos de datos existentes se conservan.
- No se añaden dependencias, cuentas, telemetría ni servicios externos sin justificarlo conforme a la constitución del proyecto; las mediciones se mantienen locales.
- La entrega incluye documentación y evidencias de verificación proporcionadas al alcance de cada plataforma; cuando falte un dispositivo físico o una capacidad de medición, se registra como limitación pendiente en lugar de afirmar que está verificada.
