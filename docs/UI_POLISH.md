# Pulido visual de Stefani

## Dirección

Impeccable (product / polish) y Antislop (during). El control de la música y la
lectura de letras tienen prioridad; las portadas son el elemento expresivo.
Personalidad musical, íntima y precisa. Utilizar los tokens y la guía de
`docs/DESIGN_SYSTEM.md` como fuente de verdad; `DESIGN.md` es una referencia
histórica de terceros. No se cambian las rutas de audio, la cola, los datos,
la navegación, la autenticación ni la geometría de la barra de reproducción.

Lectura de diseño: reproductor de escritorio para oyentes, lenguaje visual
musical e íntimo. ENERGY 2 (equilibrado), RHYTHM 2 (composición consistente
con filas, portadas y paneles), MOTION 2 (transiciones de estado y las
animaciones funcionales de reproducción existentes). Sin nuevas
imágenes, dependencias de UI, efectos de pintura continua ni animaciones de fondo.

## Correcciones

- Filas de canciones: portada de 40 px y texto de 14/12.5 px, estado activo
  con peso y fondo, controles visibles en hover, al enfocar la fila o en
  superficies táctiles. Mantener explícito el estado no disponible.
- Listas y cola: jerarquía coherente, eliminar pseudo-icono II, dar espacio
  al título en ventanas compactas mediante una segunda línea para acciones.
- Búsqueda: aprovechar el ancho real cuando no se muestra Ctrl K; resultados
  legibles y mensaje de cero resultados con una acción posible.
- Ajustes, menús y diálogos: bordes y radios del sistema, selección por fondo
  y contorno, controles deshabilitados claramente, diálogo desplazable en
  pantallas pequeñas y títulos sin desbordamiento. El selector universal
  mantiene todas sus validaciones y la selección múltiple.
- Superficies: estados vacíos integrados en la vista (sin tarjetas innecesarias),
  barras de desplazamiento y selección de texto que se leen también en claro.
  El inmersivo mantiene su contraste adaptativo y el pulso configurable.

## Evidencia

Las comprobaciones de interfaz se realizan con la biblioteca de demostración
y perfil temporal. No sustituir una captura de Chromium por una medición
de FPS o una prueba de audio audible en hardware. No se publica sin aprobación.

## Revisión de entrega

- Jerarquía, radios y colores: revisados en las capturas de Inicio, Biblioteca,
  listas y cola; los temas de desarrollador conservan su propia identidad.
- Estados y teclado: selector con Tab, Shift+F10, Escape, confirmación y
  retorno de foco; carga de búsqueda antes de mostrar resultados.
- Tamaño de ventana: validado a 1440×900, 420×800 y diálogo a 420×480;
  portada tipográfica limitada a dos líneas según el ancho disponible.
- Contraste: los interruptores usan la tinta de contraste del tema; el
  tema Paradise pasa el cálculo AA de texto y controles básicos. Revisadas
  las capturas en Claro, Oscuro y Paradise. No se declara una auditoría
  WCAG exhaustiva de todos los estados.
- Movimiento: la transición de los interruptores usa transform; no se
  añadió ningún bucle ni se alteraron la onda, el latido o la ruta de audio.
- Función: las pruebas de navegación, lista aleatoria, cola, selector
  universal y búsqueda ejercitan las operaciones reales sobre los datos
  de demostración. Sin cambios del backend, sin estadísticas inventadas,
  sin formularios de adorno y sin nuevos destinos de navegación.

Una pasada visual no es una medición de 60 FPS ni una garantía de cada
combinación de tema, dispositivo, proveedor y estado. No se realizaron
envíos a GitHub ni a la Store.
