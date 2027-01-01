# Contract: Tema Apple de escritorio

## Alcance

Contrato de interfaz y comportamiento para el tema de escritorio **Apple** de
STEFANI. Aplica solo a la app de escritorio; Android/móvil queda fuera.

## Identidad

| Propiedad | Valor |
|-----------|-------|
| `id` | `apple` |
| Etiqueta visible | `Apple` |
| Descripción | `Carbón oscuro con acentos verdes, superficies suaves y reproductor flotante.` |
| Apariencia | `dark` |
| Plataforma | Solo escritorio (`app-shell`); excluido del catálogo móvil |
| Acento primario | Neutro claro (`#ffffff`); acento de control verde (`#1ed760`); el modo «De la portada» sobrescribe `--color-accent`/`--color-on-accent` |
| Atributo de acento | `data-stefani-accent="cover"` con color de portada válido; `"theme"` en caso contrario |

## Contrato de catálogo y galería

- El catálogo de escritorio contiene los nueve temas actuales más Apple
  (`DESKTOP_THEME_IDS`), y Apple se ofrece en la sección estándar de la galería.
- El catálogo móvil conserva exactamente los nueve temas existentes; la
  variante móvil de la galería no renderiza la tarjeta Apple ni acepta `apple`
  como tema seleccionado.
- La tarjeta Apple tiene `data-theme-card="apple"`, `aria-label="Apple"` y
  `aria-pressed="true"` cuando está seleccionada; muestra su descripción y una
  vista previa con los tokens Apple.
- Al seleccionar Apple, el documento debe exponer
  `data-stefani-theme="apple"` y aplicar los 30 tokens del contrato de datos
  (`data-model.md`). Al seleccionar otro tema, el atributo y los tokens deben
  cambiar de vuelta en menos de 1 segundo.

## Contrato de persistencia

- La selección se guarda en `stefani.theme` con el valor `apple`.
- Tras recargar o reiniciar la app de escritorio, Apple debe restaurarse y
  pintarse antes de que el usuario interactúe con la interfaz.
- Cambiar de tema no debe alterar `stefani.accent`, el efecto de ventana ni
  ninguna preferencia de audio, biblioteca o reproducción.
- En Android/móvil, si `stefani.theme` contiene `apple`, la app debe caer al
  tema por defecto (`stefani`) sin borrar el resto de preferencias.
- Apple debe funcionar sin conexión y sin cuenta; no debe producir solicitudes
  de red ni eventos de telemetría.

## Contrato visual

| Superficie | Requisito observable |
|------------|----------------------|
| Shell / fondo | Fondo casi negro `#0f0f10` con superficie carbón y brillo sutil; superficies elevadas `#18181a`/`#212124`/`#2c2c30`; bordes finos `#3a3a40`. Con Mica/Acrílico/Transparente, sidebar y columna principal dejan ver el material. |
| Barra lateral / top bar | Sidebar `#18181a` con borde discreto y sin rótulo que desborde; opción activa en pastilla redondeada; buscador en cápsula; grupos de navegación con jerarquía compacta. |
| Inicio / tarjetas | Sin accesos que dupliquen la barra lateral o la búsqueda global; «Escuchar ahora» muestra la reproducción actual y la biblioteca real, con tarjetas y carátulas redondeadas, separación amplia, metadatos atenuados, sin sombras pesadas; las portadas aportan el color. |
| Playlist / colección | Portada grande redondeada; título destacado; metadatos secundarios; controles de reproducción en píldora; filas con miniatura, columnas alineadas y separadores hairline. |
| Reproductor inferior | Cápsula flotante oscura centrada en la columna principal, con contenedor transparente, borde fino, controles redondeados, portada, título/artista/álbum y barra de progreso fina; no ocupa todo el ancho ni tapa sidebar/panel. |
| Letras / reproducción | Composición en dos columnas: portada/controles a la izquierda, letra a la derecha; barrido karaoke palabra por palabra, palabra activa en blanco brillante con halo y líneas vecinas atenuadas; sin solapamientos. |
| Ajustes / estados auxiliares | Selector, diálogos, menús, notificaciones, estados vacío/carga/error y foco visible usan la misma paleta y contraste; descargas y autoplay/radio del panel de cola incluidos. |
| Movimiento | Con reducción de movimiento activada en el sistema no hay animaciones no esenciales; la interfaz sigue siendo comprensible. |

## Contrato de tokens y accesibilidad

- Deben existir los 30 tokens listados en `data-model.md` con los nombres
  existentes del sistema de temas; no se crean nombres paralelos.
- Los tokens de texto y acento deben cumplir los umbrales de contraste de
  `data-model.md` (≥4.5:1 para texto normal y pares de acento; ≥3:1 para
  componentes y texto grande).
- El foco de teclado debe ser visible en todos los controles; los estados
  activos no deben depender solo del color.
- El modo de acento de portada debe aplicar `--color-accent` y
  `--color-on-accent` a controles primarios, sliders, interruptores y progreso,
  conservar la legibilidad y volver al acento neutro/verde de Apple cuando no
  hay portada o el color no es válido.

## Aislamiento y no regresión

- Los selectores CSS de Apple deben quedar bajo
  `html[data-stefani-theme="apple"] .app-shell` o descendientes, salvo los
  portales Radix de menús (`.stefani-select-content`/`.stefani-select-item`) y
  las clases `immersive-apple-*` del diálogo inmersivo, que se acotan por
  `html[data-stefani-theme="apple"]` y solo existen en escritorio. `.mobile-shell`
  no debe recibir estilos ni tokens Apple: si una preferencia guardada apunta a
  Apple en Android/móvil, la app vuelve a `stefani` sin borrar el resto de
  preferencias.
- Los nueve temas existentes conservan sus tokens, etiquetas, descripciones y
  comportamiento; sus pruebas deben seguir pasando.
- No se modifica backend, almacenamiento SQLite, contratos HTTP, reproducción,
  descargas, catálogo ni cuentas.
- No se añaden dependencias, permisos, telemetría ni recursos externos.

## Rúbrica visual medible

Para que `SC-003` no dependa de una apreciación subjetiva, la revisión visual de
las cuatro superficies principales debe comprobar estas propiedades observables
en las capturas de escritorio:

| Propiedad | Criterio de aceptación |
|-----------|-------------------------|
| Radios | Tarjetas y portadas de playlist: 12–16 px; controles y selección de sidebar: forma de píldora; cápsula del reproductor: píldora completamente redondeada (radio ≥ 20 px / `9999px`). |
| Bordes | 1 px visible y de bajo contraste en tarjetas, buscador, panel y reproductor; sin bordes dobles ni cajas con contorno pesado. |
| Sombras | Como máximo una sombra suave en el reproductor flotante (`blur` ≤ 48 px, opacidad ≤ 0,35); tarjetas y filas sin sombras decorativas. |
| Buscador | Forma de cápsula, con fondo `--color-titlebar-field` y separación horizontal respecto a la barra lateral; no debe verse como un input rectangular plano. |
| Reproductor | Cápsula separada de la barra lateral y del panel lateral por 12–20 px visibles y del borde inferior por 12–20 px, borde de 1 px, controles redondeados, título/artista/álbum y barra de progreso fina visible; no debe ocupar todo el ancho como una barra rígida ni tapar sidebar/panel. |
| Playlist/colección | Portada redondeada, título y metadatos en jerarquía distinta, acciones en píldora, filas de al menos 48 px con miniatura y separadores de 1 px. |
| Letras | Dos columnas en escritorio; línea activa en `--color-ink` con peso ≥ 600; líneas inactivas atenuadas con contraste legible; sin solapamiento con portada, controles o barra de progreso. |
| Estados | Foco visible de 2 px; estado activo con señal además del color (píldora, marca, peso o icono); estados vacío/carga/error con la misma paleta. |
| Revisión | Las cuatro superficies (Inicio, playlist/colección, reproductor/letras y Ajustes) se revisan en 1280×720, 1440×900 y 1920×1080; cualquier desviación se registra como limitación. |

## Criterios de aceptación trazables

- `FR-001`–`FR-002`: tarjeta Apple en escritorio, selección inmediata.
- `FR-003`–`FR-005`: paleta, acento neutro, formas y bordes.
- `FR-006`–`FR-008`: cobertura de superficies, playlist y reproductor/letras.
- `FR-009`–`FR-010`: persistencia, sin conexión y sin cuenta.
- `FR-011`–`FR-012`: contraste, foco y reducción de movimiento.
- `FR-013`–`FR-014`: aislamiento de Android, temas existentes intactos y
  documentación.
- `SC-001`–`SC-007`: tiempos, persistencia, revisión visual, contraste,
  tamaños de ventana, no regresión y funcionamiento local.
