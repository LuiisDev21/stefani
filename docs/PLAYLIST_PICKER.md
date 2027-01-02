# Selector universal de listas

- El selector usa las listas ya existentes en SQLite. No hay una lista “solo lectura” nueva, sincronización de cuentas ni cambios de reproducción.
- Abre desde los reproductores normal e inmersivo, resultados, álbumes, artistas, cola, historial, recomendaciones y filas de listas. En filas de canciones, clic derecho o Shift+F10 abre el mismo selector; Escape devuelve el foco.
- Busca nombres ignorando acentos y mayúsculas, muestra portadas y marca pertenencia con un botón pulsado. Añade y quita en varias listas sin cerrar. Crear añade la pista a la lista nueva; no cambia la vista actual.
- Altas idempotentes dentro de una transacción, bajas por ID estable y actualización de las posiciones manuales. No se modifican las listas antiguas ni su orden de forma masiva. El importador existente sigue respetando la semántica de una lista de origen, incluso si esa fuente incluyó varias ocurrencias de una pista.
- La interfaz revierte la marca visual si falla la escritura. Las vistas locales leen de nuevo sus listas al guardar.

## Rendimiento

No usa red ni sondeo de fondo. La primera apertura hace una consulta de pertenencias; una acción hace una transacción pequeña y refresca las listas que afectan la pantalla. No inicia decodificadores de vídeo ni altera la ruta del audio. No se midió CPU ni RAM en un benchmark de carga larga.

## Pruebas

- Go: idempotencia, retirada por ID, conservación de otras listas y reordenación después de retirar.
- Bun test (API de Vitest): cambios de pertenencia y reversión de estado.
- Playwright contra Go: alta en dos listas, filtro, baja, reapertura con estado persistente, atajo de teclado y regresiones de orden, aleatorio y portadas.
- Candidato Windows Wails en `bin`, sin fusionar ni publicar. Las pruebas usan una copia de prueba con pistas de demostración, sin acceder a la cuenta ni a las listas reales.

El Canvas se descartó por decisión del usuario y no forma parte de esta rama.

### Validaciones reforzadas

- Las altas manuales (selector y servicio anterior) son idempotentes por ID canonico de pista, no por titulo. Se validan ambos IDs y la existencia de la pista y la lista dentro de la transaccion; una baja sobre una pertenencia ausente es idempotente, pero no sobre una entidad inexistente. No se reescriben las listas importadas.
- Bloqueo inmediato de las pulsaciones durante el guardado. Pruebas de 12 altas concurrentes, IDs vacios o inexistentes, lista eliminada, dos pistas distintas con el mismo titulo, conservacion de orden/fecha y pulsaciones repetidas.
