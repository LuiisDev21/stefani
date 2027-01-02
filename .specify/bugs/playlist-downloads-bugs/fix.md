# Bug Fix: Reparación de migración de descargas, feedback del botón y alineación de búsqueda

- **Slug**: playlist-downloads-bugs
- **Fixed**: 2027-01-01T16:12:00-06:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Se añadió la migración idempotente `0007_repair_offline_downloads.sql` para recrear `download_batches`/`downloads` en bases marcadas como versión 6 sin esas tablas; los botones de descarga de lista/colección ahora muestran estado ocupado, spinner accesible y errores visibles; y la barra de búsqueda de la lista quedó alineada en una fila flexible junto al selector de orden.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `internal/storage/migrations/0007_repair_offline_downloads.sql` | added | Migración idempotente con `CREATE TABLE IF NOT EXISTS` e índices `IF NOT EXISTS` para reparar bases en versión 6 sin tablas de descargas. |
| `internal/storage/storage_test.go` | modified | Versión esperada 7 y nueva prueba de regresión que simula una base versión 6 sin tablas + tabla ajena `youtube_saved_playlists`, abre con `Open` y verifica reparación y `Downloads()` vacío. |
| `internal/storage/repo_downloads_test.go` | modified | Expectativa de versión de esquema 6 → 7. |
| `frontend/src/features/playlists/PlaylistsView.tsx` | modified | Estado `downloading`, botón con spinner `LoaderCircle`, texto «Descargando…», `disabled`, `aria-busy`, aviso de éxito y `notify("error", …)` si el lote falla. Grupo de controles pasa a `.stage-playlist-toolbar`. |
| `frontend/src/features/collection/CollectionView.tsx` | modified | Mismo patrón de estado ocupado, spinner, `aria-busy`, botón deshabilitado y error visible para descargas de colecciones. |
| `frontend/src/styles/listening-room.css` | modified | `.stage-playlist-filter` deja de imponer `min-width: 230px`; nueva `.stage-playlist-toolbar` sin wrap, con controles de 36 px y búsqueda flexible (`flex: 1 1 180px; max-width: 280px; min-width: 0`). |
| `frontend/src/styles/apple-theme.css` | modified | Ajuste Apple de padding/radio para la búsqueda dentro de `.stage-playlist-toolbar`. |
| `frontend/src/features/playlists/PlaylistsView.test.tsx` | added | Pruebas de feedback de descarga de lista (estado ocupado + toast de éxito y error notificado). |
| `frontend/src/features/collection/CollectionView.test.tsx` | modified | Pruebas equivalentes para descarga de colección. |
| `frontend/e2e/downloads.spec.ts` | modified | Pruebas E2E de alineación con cola abierta, botón bloqueado/spinner durante `DownloadTracks` y error visible; helper para crear lista. |
| `docs/ARCHITECTURE.md` | modified | Esquema actual `user_version` = 7 y nota de la migración reparadora. |
| `docs/TESTING.md` | modified | Esquema 7, cobertura de reparación y conteos actualizados de frontend/E2E. |

## Diff Highlights (optional)

```sql
-- 0007_repair_offline_downloads.sql
CREATE TABLE IF NOT EXISTS download_batches ( ... );
CREATE TABLE IF NOT EXISTS downloads ( ... );
CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
CREATE INDEX IF NOT EXISTS idx_downloads_batch ON downloads(batch_id);
```

```tsx
// PlaylistsView.tsx
const [downloading, setDownloading] = useState(false);
const result = await downloadTracks(queue.map((track) => track.id), active.name);
if (!result) {
  notify("error", useDownloadStore.getState().error || "No se pudo descargar la lista.");
  return;
}
```

```css
.stage-playlist-toolbar { display:flex; flex:1 1 320px; flex-wrap:nowrap; min-width:0; align-items:center; justify-content:flex-end; gap:8px; }
.stage-playlist-toolbar .stefani-select-trigger { flex:0 0 auto; height:36px; min-height:36px; }
.stage-playlist-toolbar .stage-playlist-filter { flex:1 1 180px; min-width:0; max-width:280px; height:36px; min-height:36px; padding-block:0; }
```

## Tests Added or Updated

- `internal/storage/storage_test.go::TestMigrationRepairsVersion6WithoutDownloadTables` — crea una base versión 6 sin `downloads`/`download_batches` con `youtube_saved_playlists`, abre con `storage.Open`, verifica versión 7, presencia de las tablas, conservación de la tabla ajena y lista de descargas vacía.
- `internal/storage/storage_test.go::TestMigrationsApplyOnce` / `internal/storage/repo_downloads_test.go::TestDownloadRepositoryLifecycle` — expectativas de versión actualizadas a 7.
- `frontend/src/features/playlists/PlaylistsView.test.tsx` — botón bloqueado con «Descargando…», `aria-busy`, spinner y toast de éxito; error de backend notificado en lugar de silencio.
- `frontend/src/features/collection/CollectionView.test.tsx` — mismas comprobaciones para colecciones.
- `frontend/e2e/downloads.spec.ts` — alineación de selector/búsqueda a 1024 px con cola abierta, descarga de lista con respuesta diferida (botón ocupado y toast) y error visible al fallar `DownloadTracks`.

## Local Verification

- `go test ./internal/storage -count=1` → `ok github.com/LuiisDev21/stefani/internal/storage 0.689s`.
- `go test ./internal/... -count=1` → todos los paquetes `ok` (17 paquetes; `internal/app` 123.3 s, `internal/downloads` 9.9 s).
- `pnpm exec tsc --noEmit` (frontend) → exit 0.
- `go test` de storage incluido en la corrida completa → verde.
- `pnpm test -- --run` → **69 archivos / 369 pruebas pasadas**.
- `pnpm exec vitest run src/features/playlists/PlaylistsView.test.tsx src/features/collection/CollectionView.test.tsx` → **2 archivos / 6 pruebas pasadas**.
- `pnpm exec playwright test e2e/downloads.spec.ts` → **6 passed (30.1s)**.
- `pnpm exec playwright test e2e/apple-theme.spec.ts` → **6 passed (43.1s)**.
- `pnpm exec playwright test` (suite completa) → primer intento **76 passed, 1 failed** en `e2e/apple-theme.spec.ts:251` (halo de palabra activa, timing); `apple-theme.spec.ts` re-ejecutado **6/6**; segundo intento completo **77 passed (3.5 m)**.
- `impeccable detect --json --changed` → `[]`.
- **Verificación sobre copia de la base real del usuario (solo lectura del original):** se copió `stefani.db` + WAL/SHM a scratch, se aplicó `0007` y `PRAGMA user_version = 7`; resultado: versión 6 → 7, `downloads` y `download_batches` creadas, 0 filas iniciales, conteos de `tracks`/`playlists`/`playlist_items`/`youtube_saved_playlists` preservados y tabla ajena conservada. La base original no se modificó.
- **Observación de la copia:** `PRAGMA foreign_key_check` reportó 4 filas huérfanas preexistentes en `lyrics_documents` (referencias a `tracks`); no están relacionadas con esta corrección y no fueron introducidas por la migración.

## Deviations from Assessment

Ninguna desviación en el alcance preferido. No se implementó la defensa opcional de verificar tablas críticas en `migrate()` ni la separación de `downloadError`/`settingsError` en `DownloadSettingsSection`, que el assessment dejó como alternativas/follow-ups.

## Follow-ups

- Ejecutar `/speckit-bug-test slug=playlist-downloads-bugs` para validar el arreglo en la app y cerrar la evidencia.
- Antes de desplegar, hacer respaldo de la base del usuario; la migración 7 es no destructiva pero conviene conservar la copia.
- Considerar limpiar el error global de `downloadStore` al cargar Ajustes con éxito o separar `listError`/`settingsError` para no mezclar el error de la lista de descargas con la pantalla de carpeta.
- Investigar las 4 referencias huérfanas de `lyrics_documents` detectadas en la base del usuario (preexistentes, ajenas a descargas).
- Mantener como follow-up el endurecimiento de `migrate()` con verificación de tablas críticas o ledger de migraciones si aparecen más colisiones de versión.
