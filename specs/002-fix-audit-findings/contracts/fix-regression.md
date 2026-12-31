# Contract: Regresión de las correcciones F-001 a F-008

**Feature**: `002-fix-audit-findings` | **Version**: 1.0.0 | **Date**: 2026-12-31

Este contrato define el comportamiento observable que debe cumplir cada
corrección y la evidencia mínima para considerarla terminada. No define APIs
nuevas: los contratos existentes (`TrackDTO`, `PlaylistDTO`, eventos de UI,
flujo del selector Android y workflow de CI) se mantienen y se corrigen sus
casos límite.

## Reglas generales

- Cada hallazgo F-001…F-008 debe tener al menos un `RegressionCase` asociado en
  la matriz de verificación (`quickstart.md`) o en las pruebas del repositorio.
- Un caso `unit`/`contract` debe fallar antes de la corrección y pasar después.
- Un caso Android puede ser `static` (compilación + revisión) o `device`; si no
  hay dispositivo/emulador, se registra `blocked` con limitación y no se presenta
  como verificado en runtime.
- No se cambia el esquema SQLite, los assets de release ni el versionado.
- No se añaden dependencias nuevas de runtime ni de test.

## F-001 — Búsqueda fuera de orden

**Contrato observable**
- Tras `search("A")` y `search("B")`, si la respuesta de `B` llega antes que la
  de `A`, `searchQuery` y `searchResult.query` deben ser `B`.
- Si la respuesta de `A` falla después de `B`, no se muestra error de `A` ni se
  cambia `searching` de `B`.
- `clearSearch()` mientras hay una petición en vuelo invalida esa petición: al
  resolver no repuebla `searchResult`.

**Evidencia mínima**: prueba Vitest en `frontend/src/stores/appStore.test.ts`
con promesas diferidas y `vi.useFakeTimers` si aplica; `pnpm test` verde.

## F-002 — Temporizador de avisos

**Contrato observable**
- Dos avisos consecutivos: el segundo sigue visible hasta 5200 ms desde su
  emisión, aunque venza el temporizador del primero.
- Un aviso nuevo reemplaza al anterior sin que el temporizador viejo lo cierre.
- `dismissToast()` limpia el aviso y su temporizador.

**Evidencia mínima**: prueba Vitest en `appStore.test.ts` con temporizadores
falsos; `pnpm test` verde.

## F-003 — Gate de reproducción en colecciones y recomendaciones

**Contrato observable**
- `PlayShelfItem` y `OpenCollection` devuelven `Playable=true` y `AudioURL` no
  vacía solo cuando `streamable(track)` es verdadero.
- Con `Features.YouTubeMusic=false` o sin `streamer` disponible, las pistas YT
  Music devuelven `Playable=false` y `AudioURL=""`.
- Con `Features.YouTubeMusic=true` y `streamer` fake disponible, devuelven
  `Playable=true` y `AudioURL` igual al patrón de `Track()`/`Search()`.
- Las pistas locales/demo reproducibles no cambian.

**Evidencia mínima**: pruebas Go en `internal/app/collection_test.go` usando
`newTestEnv`, `newTestEnvWith` y `fakeStreamer`; `go test ./internal/app` verde.

## F-004 — Validación de hosts de playlist

**Contrato observable**
- `parsePlaylistURL` acepta `youtube.com`, `www.youtube.com`,
  `music.youtube.com`, `m.youtube.com` y `youtu.be` con `http`/`https` y un
  `list` no vacío, y acepta un identificador corto que cumpla el patrón actual.
- Rechaza hosts señuelo como `youtube.com.evil.test`, `notyoutube.com`,
  `youtu.be.evil.test`, esquemas no web y URLs sin `list`.
- El mensaje de error sigue siendo claro y en español.

**Evidencia mínima**: ampliar `TestParsePlaylistURL` en
`internal/app/app_test.go`; `go test ./internal/app` verde.

## F-005 — Pruebas de raíz en CI

**Contrato observable**
- El job `go` de `.github/workflows/ci.yml` ejecuta `go vet ./...`,
  `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1` y
  `go test . -count=1` antes de `go build`.
- No se añaden jobs, plataformas ni assets nuevos.
- En local `go test . -count=1` sigue pasando.

**Evidencia mínima**: inspección del YAML y ejecución local de `go test . -count=1`;
la ejecución en CI se confirma en el push/PR.

## F-006 — Permiso de notificaciones Android

**Contrato observable**
- En API 33+, `updatePlayback` solicita `POST_NOTIFICATIONS` como máximo una vez
  por instancia de `WailsBridge`/sesión, y solo al iniciar/estar en reproducción
  si el permiso no está concedido.
- Las actualizaciones periódicas posteriores no repiten la solicitud.
- Si el permiso está concedido, no se solicita; si se deniega, no hay crash ni
  bucle de solicitudes.
- Una nueva actividad/sesión parte de estado no solicitado.

**Evidencia mínima**: compilación Java Android y revisión estática del diff;
prueba manual en Android 13+ si hay dispositivo/emulador; si no, `blocked` y
limitación explícita.

## F-007 — Fallback del selector de archivos Android

**Contrato observable**
- Toda URI entregada a `webViewFileChooserCallback` es `content://` y pasó por
  `isFileChooserUriSafe`, tanto en la rama principal como en el fallback de
  `FileChooserParams.parseResult`.
- Si el fallback solo devuelve URIs no seguras, se entrega `null`.
- Un selector normal con uno o varios documentos `content://` sigue funcionando.

**Evidencia mínima**: compilación Java Android y revisión estática del helper de
filtrado; prueba manual en dispositivo si está disponible; si no, `blocked` con
limitación.

## F-008 — Textos de disponibilidad de YouTube Music

**Contrato observable**
- Estado de proveedor:
  - catálogo desactivado → invita a activarlo;
  - catálogo activo y reproducción disponible → indica búsqueda y reproducción
    en línea disponibles en la app;
  - catálogo activo sin resolvedor → explica que la reproducción en línea no está
    disponible en ese momento.
- Aviso de importación de playlist usa la misma distinción y no afirma que la
  reproducción queda solo en la app oficial cuando está disponible.
- La nota por defecto de resultados de catálogo no contradice la disponibilidad.

**Evidencia mínima**: pruebas Go en `internal/app/app_test.go` para los tres
estados de copy y revisión de textos; `go test ./internal/app` verde.

## Matriz de comandos de validación

```bash
go vet ./...
go test ./internal/... -count=1
go test ./cmd/stampversion -count=1
go test . -count=1
cd frontend && pnpm test && pnpm exec tsc --noEmit && pnpm exec playwright test
```

La compilación Android y la prueba en dispositivo son opcionales según el
entorno; su ausencia se registra como limitación, nunca como éxito implícito.
