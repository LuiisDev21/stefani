# Bug Verification: Descargas de lista, error de tabla y alineación de búsqueda

- **Slug**: playlist-downloads-bugs
- **Tested**: 2027-01-01T16:58:00-06:00
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

El error `no such table: downloads` ya no aparece al abrir Ajustes > Descargas con una copia de la base real del usuario (versión 6 sin tablas de descargas): la app la migró a versión 7 y creó `downloads`/`download_batches` conservando los datos. En la lista real «Luis» (196 canciones, copia aislada) el botón Descargar mostró estado ocupado accesible y toast al resolver, y la búsqueda quedó alineada con el selector de orden; las suites unitarias, Go y E2E completas pasan sin regresiones.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction B2 (post-fix, app real + copia de base del usuario) | `go build -tags server,production` + arranque con `STEFANI_HOME=<copia>` + Playwright: Ajustes > Descargas | pass | `Carpeta actual` visible; `no such table: downloads` ausente; copia pasó de `user_version` 6 a 7 con `downloads`/`download_batches` creadas. |
| Reproduction B1 (post-fix, lista real «Luis» en copia aislada) | Playwright sobre la copia: clic en **Descargar** con `DownloadTracks` (methodID 1980213554) interceptado y retrasado | pass | Botón «Descargando…» visible, `disabled`, `aria-busy=true`; al resolver mostró toast `Lote "Luis": 1 en cola, 195 omitidas, 0 fallidas` y volvió a habilitarse. Sin descargas reales ni escritura en la carpeta del usuario. |
| Reproduction B3 (post-fix, lista real «Luis» en copia aislada) | Playwright sobre la copia: medición de `Orden de la lista` y `.stage-playlist-filter` | pass | Delta centro Y = 0 px, delta altura = 0 px, búsqueda a la derecha del selector. |
| New / updated Go regression | `go test ./internal/storage -run TestMigrationRepairsVersion6WithoutDownloadTables -v -count=1` | pass | Prueba de reparación de base versión 6 sin tablas; también cubre conservación de `youtube_saved_playlists`. |
| Changed Go packages | `go test ./internal/storage ./internal/downloads -count=1` | pass | `storage` 0.506 s; `downloads` 7.629 s. |
| New / updated frontend unit tests | `bun test --isolate=modules src/features/playlists/PlaylistsView.test.tsx src/features/collection/CollectionView.test.tsx` | pass | 2 archivos / 6 pruebas. |
| Targeted E2E | `bun run e2e e2e/downloads.spec.ts` | pass | 6 passed (23.3 s): alineación, botón ocupado con respuesta diferida, error visible. |
| Regression suite (frontend unit) | `bun run test` | pass | 69 archivos / 369 pruebas, 14.64 s. |
| Regression suite (E2E) | `bun run e2e` | pass | 77 passed (3.6 m), incluido móvil y escritorio. |
| Lint / type-check | `bun run typecheck` | pass | `tsc --noEmit` sin errores. |

## Output Excerpts

```text
=== RUN   TestMigrationRepairsVersion6WithoutDownloadTables
--- PASS: TestMigrationRepairsVersion6WithoutDownloadTables (0.10s)
PASS
ok   github.com/LuiisDev21/stefani/internal/storage  0.139s
```

```text
SETTINGS_DOWNLOADS_VISIBLE true
SETTINGS_NO_TABLE_ERROR false
LUIS_SHORTCUT_COUNT 1
LUIS_SORT_BAR_CENTER_DELTA 0
LUIS_SORT_BAR_HEIGHT_DELTA 0
LUIS_SEARCH_RIGHT_OF_SORT true
LUIS_DOWNLOAD_BUTTON_COUNT 1
PAGE_ERRORS []
```

```text
LUIS_DOWNLOAD_BUTTONS 1
BUSY_VISIBLE true
BUSY_DISABLED true
BUSY_ARIA_BUSY true
DOWNLOAD_TRACKS_CALLS 1
TOAST_SUCCESS_VISIBLE true
BUTTON_RESTORED true
```

```text
 369 pass
 0 fail
 2032 expect() calls
Ran 369 tests across 69 files. [14.64s]

 6 passed (23.3s)
 77 passed (3.6m)
```

Copia de la base real tras la reparación (servidor aislado):

```text
copy_before_version 6
has_downloads_before False
copy_after_version 7
has_downloads_after True
has_download_batches_after True
youtube_saved_playlists_kept True
counts_after {'tracks': 2402, 'playlists': 2, 'playlist_items': 569}
downloads_rows 0
```

## Residual Risks

- La base real del usuario no fue modificada por la verificación; la reparación ocurrirá en el próximo arranque del binario nuevo. Conviene conservar un respaldo antes de actualizar.
- La prueba de B1 en la copia aislada interceptó `DownloadTracks` para no escribir en la carpeta real de descargas ni lanzar descargas de red; el flujo real de transferencia de 196 canciones no se ejecutó (la descarga completa individual se cubre en las suites Go de `internal/downloads`, no contra YouTube en vivo).
- La suite Go completa `go test ./internal/...` no se re-ejecutó en esta verificación; se ejecutaron los paquetes afectados (`storage`, `downloads`) y `stampversion`; la corrida completa había pasado en la fase de fix.
- En la copia de la base del usuario persisten 4 filas huérfanas preexistentes en `lyrics_documents` (detectadas por `PRAGMA foreign_key_check`) y la tabla ajena `youtube_saved_playlists`, no relacionadas con esta corrección; la migración las conserva.
- El layout se verificó con la cola abierta en E2E a 1024 px y en la copia real a 1440 px; el resto de anchos móviles queda cubierto por la suite E2E completa.

## Recommendation

Cerrar el bug como verificado: la reproducción equivalente en la app real sobre una copia aislada de la base del usuario confirma que el error de tabla desapareció, la reparación conserva los datos, el botón de descarga da feedback accesible y la búsqueda queda alineada con el selector; todas las suites relevantes pasan. Antes de desplegar, respaldar la base del usuario y conservar los seguimientos ya anotados en `fix.md`.
