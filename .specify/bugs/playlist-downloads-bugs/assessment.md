# Bug Assessment: Descargar lista sin respuesta, error de tabla downloads y alineación de búsqueda

- **Slug**: playlist-downloads-bugs
- **Created**: 2027-01-01T15:55:00-06:00
- **Source**: pasted text + 2 screenshots (`playlist-header.png`, `downloads-error.png`)
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

Reporte del usuario:

> al darle a descargar a una lista esta no hace ninguna animacion el boton ni nada, tambien sale este error en ajustes desgargas, adiciona la barra de busqueda en la lista deberia estar alineado con el dropdown de la lista

Capturas aportadas:

- `playlist-header.png`: lista «Luis» (196 canciones · 12:06:22) con la flecha roja sobre el botón **Descargar** y la zona de **Orden: Recientes primero** / **Buscar en esta lista**, apilados en vertical a la derecha de «Canciones».
- `downloads-error.png`: Ajustes > Descargas, carpeta actual `C:\Users\Luis\Music\STEFANI`, con el mensaje en rojo `list downloads: SQL logic error: no such table: downloads (1)`.

![Cabecera de la lista](playlist-header.png)

![Error en Ajustes > Descargas](downloads-error.png)

## Symptom

El reporte contiene tres síntomas relacionados con la lista de reproducción y las descargas:

1. **Descargar lista (botón sin respuesta)**: al pulsar **Descargar** en la cabecera de una lista no aparece spinner, cambio de estado, deshabilitado temporal ni aviso; el botón parece no hacer nada.
2. **Error de descargas en Ajustes**: Ajustes > Descargas muestra `list downloads: SQL logic error: no such table: downloads (1)`.
3. **Cabecera de la lista**: la barra **Buscar en esta lista** queda debajo del selector **Orden: Recientes primero** en vez de alineada a su lado; el usuario pide que la búsqueda esté alineada con el dropdown.

**Esperado:** el botón de descarga de la lista debe dar feedback inmediato y mostrar éxito/error; la base existente debe migrar sin error de tabla faltante; y en escritorio la búsqueda debe permanecer visible y alineada en la misma fila que el selector de orden.

### Severidad por síntoma

- **B1 — Botón Descargar sin feedback:** medium.
- **B2 — Error `no such table: downloads`:** high (bloquea toda la función de descargas en bases existentes afectadas).
- **B3 — Búsqueda apilada respecto al selector de orden:** low (defecto de alineación/UX; la búsqueda sigue funcionando).

## Reproduction

### B2 — Base existente con versión 6 pero sin tablas de descargas

1. Abrir la app con una base `%APPDATA%\stefani\data\stefani.db` que reporta `PRAGMA user_version = 6`.
2. Ir a Ajustes > Descargas.
3. Se muestra `list downloads: SQL logic error: no such table: downloads (1)`; la tabla `downloads` y `download_batches` no existen.

Evidencia leída en la base real del usuario (solo lectura):

- `PRAGMA user_version` = `6`.
- `sqlite_master` contiene 17 tablas, entre ellas `tracks`, `playlists`, `playlist_items`, `settings` y `youtube_saved_playlists`.
- **No existen** `downloads` ni `download_batches`.
- El respaldo `stefani.db.bak-2026-12-31` también está en versión 6 sin `downloads`.
- `youtube_saved_playlists` no aparece en ninguna migración embebida del repositorio ni en el código Go.

### B1 — Pulsar Descargar en una lista

1. Abrir una lista con canciones (por ejemplo «Luis», 196 canciones).
2. Pulsar **Descargar** en la cabecera.
3. El botón no cambia de texto/icono ni se deshabilita, no aparece spinner ni toast; en la base con B2 la llamada `DownloadTracks` falla y el fallo se descarta en silencio en la vista.

### B3 — Columna principal estrecha con panel de cola abierto

1. Abrir una lista en escritorio con el panel de cola visible (captura 1599×842; columna principal estrecha).
2. Observar la fila «Canciones»: `Orden: Recientes primero` queda arriba y `Buscar en esta lista` debajo, ambos apilados verticalmente en la zona derecha.
3. La barra de búsqueda existe, pero no está alineada horizontalmente con el dropdown.

## Suspected Code Paths

- `internal/storage/db.go:66-115` — `migrate()` solo ejecuta migraciones con `version > PRAGMA user_version`; si la base ya dice 6, `0006_offline_downloads.sql` se omite aunque las tablas no existan.
- `internal/storage/migrations/0006_offline_downloads.sql` — crea `download_batches`, `downloads` y sus índices.
- `internal/storage/repo_downloads.go:140-146` — `Downloads()` devuelve `list downloads: ...` al consultar una tabla inexistente.
- `internal/downloads/manager.go:360-437` — `QueueTracks()` guarda el lote y las descargas en `download_batches`/`downloads`; sin esas tablas falla antes de encolar.
- `frontend/src/stores/downloadStore.ts:61-72,123-133` — `refresh()` guarda `error`; `downloadTracks()` captura el error, guarda el mensaje en `error` y devuelve `null`.
- `frontend/src/features/playlists/PlaylistsView.tsx:125-133,148-155` — `downloadPlaylist()` no tiene estado `busy`/spinner y si `downloadTracks()` devuelve `null` hace `return` sin `notify`; el botón solo se deshabilita por `listLoading`/lista vacía.
- `frontend/src/features/collection/CollectionView.tsx:66-74,105-116` — el mismo patrón de descarga de colección sin estado de petición ni error visible.
- `frontend/src/features/settings/DownloadSettingsSection.tsx:8-52` — muestra el `error` global de `downloadStore`, que proviene del `refresh()` fallido de `initDownloads()`; `loadSettings()` no lo limpia.
- `frontend/src/features/playlists/PlaylistsView.tsx:166-184` — el grupo derecho usa `flex flex-wrap items-center gap-2`; al faltar ancho, el segundo control salta a otra línea.
- `frontend/src/styles/listening-room.css:124-126` — `.stage-playlist-filter` tiene `min-width: min(100%, 230px)`, lo que impide que la búsqueda se encoja para compartir fila con el selector.
- `frontend/src/styles/apple-theme.css:740-753` — estilos Apple de la búsqueda de lista (sin regla de alineación con el selector).

## Root Cause Hypothesis

**Confianza: alta (B2), alta (B1 como consecuencia + carencia de estado), media-alta (B3).**

**B2 — colisión de versión de esquema.** La base real del usuario tiene `PRAGMA user_version = 6` pero no tiene `downloads`/`download_batches`, y contiene una tabla `youtube_saved_playlists` que no existe en las migraciones actuales; esto indica que una compilación/desarrollo anterior dejó la base marcada en versión 6 con otro esquema. Como `migrate()` salta cualquier migración con versión `<= current`, la `0006_offline_downloads.sql` nunca se aplica en esa base. Al abrir la app, `initDownloads()` llama a `Downloads()`, `repo.Downloads()` falla con `no such table: downloads`, y ese error queda en `downloadStore.error`; Ajustes > Descargas lo renderiza. La causa directa del error está confirmada por la base; el origen exacto de la versión 6 con `youtube_saved_playlists` queda como pregunta abierta.

**B1 — fallo silencioso + falta de estado de petición.** En la base afectada, `DownloadTracks` falla por B2; `downloadStore.downloadTracks` captura el error y devuelve `null`, y `PlaylistsView.downloadPlaylist` retorna sin `notify`. Además, incluso con la base reparada, el botón de la cabecera de lista no tiene estado local de descarga en curso (`LoaderCircle`, texto «Descargando…» o `disabled` temporal): el único movimiento es el `active:scale` del `Button`, y no refleja el progreso/estado del lote. El botón individual de pista sí tiene spinner (`frontend/src/components/track/DownloadButton.tsx`), pero la acción de lista no.

**B3 — el grupo de controles permite wrap y la búsqueda no puede encogerse.** Con la cola abierta la columna principal se estrecha; el contenedor `flex-wrap` mete `Buscar en esta lista` debajo de `Orden:` y el `min-width: 230px` de `.stage-playlist-filter` impide que ambos compartan fila. La evidencia de la captura coincide con el layout del JSX/CSS.

## Proposed Remediation

### B2 — Reparar la migración sin perder datos (preferido)

1. Añadir una migración nueva e idempotente `internal/storage/migrations/0007_repair_offline_downloads.sql` con `CREATE TABLE IF NOT EXISTS download_batches (...)` (mismo esquema que 0006), `CREATE TABLE IF NOT EXISTS downloads (...)`, `CREATE INDEX IF NOT EXISTS idx_downloads_status ...` e `idx_downloads_batch ...`. Con esto:
   - una base en versión 5 aplica 0006 y luego 0007 sin daño;
   - una base en versión 6 con las tablas creadas no cambia nada;
   - la base enferma en versión 6 las crea y sube a versión 7.
2. No tocar ni borrar `youtube_saved_playlists` ni otras tablas ajenas al problema; la migración no debe hacer `DROP`.
3. Actualizar las expectativas de versión de esquema en `internal/storage/storage_test.go`, `internal/storage/repo_downloads_test.go` y documentación (`docs/ARCHITECTURE.md` ya estaba en 5; actualizar a 7, `docs/TESTING.md`).
4. Añadir una prueba de regresión que cree una base con `user_version = 6` sin `downloads`/`download_batches` (y con una tabla extra como `youtube_saved_playlists`), llame a `storage.Open`, verifique que las tablas existen, que `PRAGMA user_version` es 7 y que `Downloads()` devuelve lista vacía sin error. Añadir una prueba de `App.Downloads()`/`DownloadTracks()` sobre esa base reparada si el entorno lo permite.
5. Alternativa/defensa adicional: verificar en `migrate()` la presencia de tablas críticas o mantener un registro de migraciones aplicadas aparte de `user_version`; tiene más alcance y riesgo que la migración 0007 idempotente, así que se recomienda 0007 como arreglo principal y dejar la verificación como endurecimiento posterior.

### B1 — Feedback inmediato y errores visibles en Descargar lista/colección

1. En `PlaylistsView` (y compartir lógica con `CollectionView`) añadir estado `downloading`/`pending`; al pulsar **Descargar**:
   - deshabilitar el botón mientras la petición está en curso y mostrar `LoaderCircle` con animación (`animate-spin` solo si no hay reducción de movimiento o usando el patrón accesible existente) y texto «Descargando…» o «Encolando…»;
   - usar `aria-busy`/`aria-live` o el `notify` existente al terminar con éxito y al fallar;
   - si `downloadTracks` devuelve `null`, leer/notificar el error del store o cambiar el contrato del store para devolver `{ ok, error }` y mostrar `notify("error", error)` en lugar de `return` silencioso;
   - si hay un lote activo, reflejar el estado/progreso del lote en la cabecera o al menos mantener el botón en estado «Descargando…» hasta que termine la llamada de encolado.
2. Aplicar el mismo patrón al botón de descarga de `CollectionView` para que álbumes/listas públicas no tengan el mismo hueco.
3. Pruebas:
   - Vitest de `PlaylistsView` y `CollectionView` con `downloadTracks` pendiente (verificar spinner, texto y `disabled`), resuelto con éxito (toast con resumen) y rechazado (toast de error, botón vuelve a estado normal).
   - E2E que intercepte `DownloadTracks` con retraso y compruebe el estado del botón y el toast; otro caso que devuelva error y compruebe que el usuario lo ve.
   - Revisar el E2E móvil `mobile-account.spec.ts:125` que pulsa `Descargar`: su nombre accesible debe seguir siendo localizable o actualizar la aserción si cambia a «Descargando…».

### B3 — Alinear búsqueda y selector de orden

1. Cambiar la cabecera de canciones de `PlaylistsView` para que el selector y la búsqueda formen una fila alineada:
   - contenedor de controles sin `flex-wrap` para el par orden+búsqueda (o `display:flex; flex-wrap:nowrap; align-items:center; gap:8px`);
   - búsqueda con `flex:1 1 180px; min-width:0; max-width` razonable para compartir el ancho restante;
   - el `SelectMenu` con `flex:0 0 auto` y sin forzar `min-width` mayor que su contenido;
   - si la fila completa «Canciones + controles» no cabe, dejar que los controles ocupen una fila propia debajo de «Canciones», pero manteniendo orden y búsqueda lado a lado.
2. Ajustar `.stage-playlist-filter` en `listening-room.css` (y Apple si hace falta) para que `min-width` sea `0` o un valor pequeño y su `flex` permita encogerse; verificar que el placeholder y el icono no se corten.
3. Añadir E2E en `frontend/e2e/app.spec.ts` (lista con cola abierta y viewport estrecho, por ejemplo 1280×720/1440×900): comprobar que `Orden de la lista` y `Buscar en esta lista` están en la misma fila (misma coordenada Y central y altura compatible), que la búsqueda queda a la derecha del selector o alineada en la misma fila, y que no hay scroll horizontal. Mantener la prueba de filtrado existente.

### Archivos probablemente a cambiar

- `internal/storage/migrations/0007_repair_offline_downloads.sql` (nuevo)
- `internal/storage/db.go` (si se añade verificación de tablas)
- `internal/storage/storage_test.go`
- `internal/storage/repo_downloads_test.go`
- `docs/ARCHITECTURE.md`
- `docs/TESTING.md`
- `frontend/src/features/playlists/PlaylistsView.tsx`
- `frontend/src/features/collection/CollectionView.tsx`
- `frontend/src/stores/downloadStore.ts`
- `frontend/src/styles/listening-room.css`
- `frontend/src/styles/apple-theme.css`
- `frontend/e2e/downloads.spec.ts`
- `frontend/e2e/app.spec.ts`
- `frontend/e2e/mobile-account.spec.ts`
- pruebas nuevas/actualizadas de `PlaylistsView`, `CollectionView` y `downloadStore`

## Risks & Considerations

- **Migración:** la 0007 debe ser idempotente y no destructiva; no debe tocar `youtube_saved_playlists` ni otras tablas. Probar bases en versión 5, versión 6 completa y versión 6 sin tablas. Hacer copia de seguridad de la base del usuario antes de la reparación (la app ya tiene respaldos `.bak`).
- **Descargas huérfanas:** la base actual no tiene índice de descargas; si existen archivos ya descargados en disco, la reparación no los reindexa automáticamente. Verificar si hay archivos en `C:\Users\Luis\Music\STEFANI` y decidir si hace falta reconciliación manual.
- **Error global en Ajustes:** `DownloadSettingsSection` muestra cualquier `downloadStore.error`, incluso proveniente de `refresh()`; además de reparar la base, convendría limpiar el error al cargar ajustes con éxito o separar `listError` de `settingsError` para no mezclar contextos.
- **Feedback del botón:** si se cambia el texto accesible a «Descargando…», actualizar las pruebas que buscan `Descargar` por nombre exacto; conservar `aria-label` estable o roles adecuados.
- **Layout:** la alineación debe probarse con la cola abierta y anchos estrechos, y en móvil (`?mobile=1`) para no romper la navegación táctil; no introducir scroll horizontal.
- **Datos del usuario:** las operaciones de assessment solo leyeron la base; cualquier reparación debe ejecutarse en `/speckit-bug-fix` y con respaldo previo.

## Open Questions

- [NEEDS CLARIFICATION] ¿Qué compilación o script creó `youtube_saved_playlists` y dejó `user_version = 6` en la base del usuario? No está en el repositorio actual; sirve para descartar que existan otras bases afectadas con el mismo esquema y para comprobar si hay más tablas huérfanas.
- [NEEDS CLARIFICATION] Para B1, ¿se espera solo spinner mientras se encola el lote o también progreso/estado continuo en la cabecera de la lista mientras se descargan las 196 canciones?
- [NEEDS CLARIFICATION] Para B3, ¿la búsqueda debe estar siempre en la misma fila que el selector de orden en todos los anchos de escritorio, o se permite apilar en ventanas muy estrechas/móvil siempre que en escritorio con cola abierta queden alineados?
