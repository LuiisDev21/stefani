# Bug Verification: Título largo con scrollbar y reproducción bloqueada tras reanudar

- **Slug**: reproductor-titulo-largo-y-reanudacion
- **Tested**: 2026-12-31
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

Ambos síntomas quedaron corregidos: el reproductor con un título de tres líneas ya no desborda ni muestra scrollbar, y una pista restaurada tras relanzar la app vuelve a reproducirse usando AAC/MP4 (`itag=140`) sin error. Las pruebas nuevas, la suite de regresión y la verificación en el Infinix X6881 pasaron.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction bug 1 (post-fix) | Infinix X6881: abrir reproductor, sustituir título por uno largo de 3 líneas y medir `.m-now-body` | pass | `scrollHeight=680`, `clientHeight=680`, `scrollWidth=360`, `clientWidth=360`; portada `294×294`; sin scrollbar. |
| Reproduction bug 1 (automatizada) | `CI=1 pnpm exec playwright test e2e/mobile.spec.ts -g "long player title"` | pass | Prueba E2E que exige `scrollHeight <= clientHeight` y `scrollWidth <= clientWidth`. |
| Reproduction bug 2 (post-fix) | Infinix X6881: pausar, cerrar, relanzar con sesión restaurada y pulsar reproducir | pass | Estado restaurado `Reproducir Cinnamon Girl`; tras pulsar: `paused=false`, `currentTime=12.0`, `error=null`, `itag=140`. |
| Reproduction bug 2 (stream nuevo) | Búsqueda nueva de «Cinnamon Girl» y reproducción | pass | `paused=false`, `currentTime≈2.5 s`, `readyState=4`, `itag=140`, sin error. |
| New / updated tests (Go) | `go test -count=1 ./internal/music/...` | pass | `ok github.com/LuiisDev21/stefani/internal/music 0.081s`. |
| Regression suite (Go) | `go test ./internal/music/... ./internal/app/...` | pass | `ok internal/music`, `ok internal/app` (cached en esta pasada; ejecución completa previa tras el fix: 91 s). |
| Regression suite (frontend) | `pnpm test` | pass | **63 archivos, 323 pruebas aprobadas**. |
| Regression suite (E2E) | `CI=1 pnpm exec playwright test` | pass | **56 passed (2.5 m)**. |
| Type-check | `pnpm exec tsc --noEmit` | pass | Sin errores. |
| Error visible en reproductor móvil | `MobileNowPlaying.test.tsx` | pass | `usePlayer.error` se renderiza como `role="status"`. |

## Output Excerpts

```text
go test -count=1 ./internal/music/...
ok  github.com/LuiisDev21/stefani/internal/music  0.081s

pnpm test
Test Files  63 passed (63)
Tests       323 passed (323)

CI=1 pnpm exec playwright test
56 passed (2.5m)
```

Medición en dispositivo con título largo:

```json
{"sh":680,"ch":680,"sw":360,"cw":360,"coverW":294,"coverH":294}
```

Reproducción tras relanzar con sesión restaurada:

```json
{"mini":"Pausar Cinnamon Girl","paused":false,"ct":12,"err":null,"itag":"itag=140"}
```

## Residual Risks

- La preferencia global por AAC/MP4 también aplica a escritorio; funciona en todos los objetivos, pero cambia el formato respecto a Opus 251. Si un video no ofreciera AAC/HE-AAC, el fallback sigue siendo Opus y podría fallar en el WebView Android.
- El mensaje de error del reproductor móvil está cubierto por prueba unitaria; no se forzó manualmente un fallo de audio en el dispositivo durante esta verificación.
- El layout con título largo se verificó en compacto de teléfono (390–432 px); el layout de dos columnas (`min-width: 840px`) no se cubrió con un título largo real.
- La prueba E2E inyecta el texto largo en `.m-now-title` para medir el layout; no reproduce una pista real con ese título, pero ejercita el mismo camino de renderizado.

## Recommendation

Cerrar el bug: ambos síntomas quedaron verificados end-to-end en el dispositivo real y las suites de regresión pasan. Los riesgos residuales son de cobertura y de formato en casos extremos, no bloquean el cierre.
