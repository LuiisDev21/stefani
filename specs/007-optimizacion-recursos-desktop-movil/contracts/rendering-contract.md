# Contract: rendering fidelity, bounded lists and media resources

## Propósito

Proteger la apariencia y todas las funciones existentes mientras se reduce el trabajo de render y memoria. Cualquier optimización de esta feature debe cumplir estas invariantes; no se permite una degradación visible para alcanzar un presupuesto de recursos.

## Invariantes de fidelidad visible

1. **Mismos temas y tokens**: los nueve temas móviles y el tema Apple de escritorio conservan colores, tipografías, radios, sombras, efectos de ventana y contraste; no se elimina ni oculta ninguna opción de Apariencia.
2. **Mismos efectos**: inmersivo, fondo ambiental, pulso de portada, onda de progreso, animaciones de letras, karaoke, acentos de portada y transiciones mantienen su apariencia y cadencia perceptible cuando están visibles y activos. El scheduler compartido puede reducir el coste interno, pero no saltar fotogramas visibles ni cambiar el resultado visual en condiciones normales.
3. **Sin calidad dinámica**: en equipos de bajos recursos, ahorro de batería o GPU integrada no se reduce dinámicamente la resolución, la nitidez, el detalle de efectos ni se desactivan funciones visiblemente. Las optimizaciones actúan sobre trabajo oculto, pausado, fuera de pantalla, sin cambios o innecesario.
4. **Audio intacto**: el grafo de audio, equalizer, espacial, normalización, mono, balance, crossfade, prueba de sonido y salida no cambian de comportamiento; no aparecen cortes, latencia ni alteraciones de tono.
5. **Accesibilidad**: foco visible, navegación por teclado, roles, etiquetas ARIA, lectores de pantalla, `prefers-reduced-motion`, contraste y tamaños táctiles (44–64 px) se conservan en todas las plataformas.
6. **Estados existentes**: carga, vacío, error, offline, sin cuenta y sin resultados mantienen sus textos y acciones en español.

## Listas largas y ventana de render

- **Umbral**: listas de hasta 120 filas se renderizan completas como hoy; por encima se usa `useWindowedList` con overscan de 8–10 filas visibles.
- **Semántica y orden**: la lista lógica contiene todas las filas; el orden, los índices y las acciones (reproducir, añadir a lista, descargar, favorito, abrir externo) son idénticos a la lista completa.
- **Accesibilidad**: se conservan el elemento `ol`/`ul`, `aria-label`, `aria-setsize`/`aria-posinset` por fila, el foco de teclado y la restauración del foco si la fila enfocada sale/entra en la ventana. El índice activo se desplaza a la vista igual que hoy.
- **Interacción**: hacer clic en una fila reproduce la pista correcta con el índice real y la cola completa; el lote de descarga y la selección de lista usan la lista completa, no solo la ventana visible.
- **Búsqueda/filtro**: los filtros y el conteo se aplican a la lista completa antes de la ventana; cambiar el filtro recalcula la ventana y reposiciona el scroll de forma coherente.
- **Filas**: `TrackList`, `MobileTrackList` y las listas que superen el umbral (`QueuePanel`, `MobileQueuePane`, `DownloadsView` si aplica) comparten el hook; las filas se memoizan con props estables y suscripciones acotadas para que un cambio de reproducción no reevalúe cientos de filas.
- **CSS**: `content-visibility`/`contain` se usan solo como contención de pintura/layout donde no cambie el resultado visible; no se ocultan filas con `display:none` ni se altera el tamaño de scroll total.

## Recursos de imagen y portadas

- Las imágenes fuera de la ventana no se montan; dentro de la ventana conservan `loading="lazy"` y `decoding="async"`.
- `coverCache` guarda como máximo 16 `CoverArt` procesados por URL/tamaño; evicta el menos usado, se vacía con `memoryPressure` y al desmontar inmersivo.
- Los object URLs temporales se revocan al terminar; las imágenes y buffers asociados se liberan al cerrar/ocultar vistas.
- Las portadas rotas o faltantes mantienen el fallback visual actual sin reintentos en bucle.

## Paridad funcional mínima a verificar

La matriz de paridad (`FunctionalParityItem` en `data-model.md`) debe cubrir como mínimo:

- **Escritorio**: Inicio, Biblioteca, Favoritos, Listas y selector de listas, Colecciones/álbumes/artistas, Búsqueda, Descargas, Ajustes (Apariencia, Audio, Letras, IA, Descargas, Acerca de), reproducción local/en línea, letra y karaoke, modo inmersivo, temas incluido Apple, efectos de ventana Mica/Acrílico/Transparente, reproductor inferior, cola, radio/autoplay, sesión multimedia, bandeja y fondo, actualizaciones/avisos, cuenta opcional.
- **Móvil**: shell móvil, navegación inferior/rail, Inicio, Biblioteca, Favoritos, Listas, Búsqueda, Descargas, Ajustes y subpáginas, reproducción local/en línea, letra, panel/hoja de cola, reproductor completo, los nueve temas, acento de portada, audio/efectos y fallback, catálogo público, cuenta opcional solo donde existe, gestos/atrás del sistema y objetivos táctiles.
- **Transversal**: accesibilidad por teclado/lector en escritorio, reducción de movimiento, estados vacío/carga/error/offline, textos en español, sin telemetría ni cuentas nuevas.

## Criterios de aceptación visual y de recursos

- Capturas antes/después en las superficies principales de escritorio y móvil sin diferencias no intencionadas (colores, tipografía, layout, iconos, estados).
- Pruebas unitarias y E2E existentes de temas, inmersivo, letras, descargas, ajustes, catálogo y móvil siguen pasando.
- En una lista de 2 000 pistas, el DOM contiene solo la ventana más overscan (más espaciadores) y el número de nodos no crece con el total; al hacer scroll al final se alcanza la última pista y sus acciones funcionan.
- No se detectan fugas de listeners/observadores/contextos GL al abrir y cerrar vistas repetidamente en las pruebas; la memoria vuelve a un nivel estable tras los ciclos.
