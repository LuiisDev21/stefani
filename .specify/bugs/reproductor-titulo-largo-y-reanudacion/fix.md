# Bug Fix: Título largo con scrollbar y reproducción bloqueada tras reanudar

- **Slug**: reproductor-titulo-largo-y-reanudacion
- **Fixed**: 2026-12-31
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Se corrigió el layout del reproductor móvil para que una portada y un título largo compartan la altura disponible sin mostrar scrollbar, y se cambió la selección de audio a AAC/MP4 (`itag=140`) antes que Opus/WebM (`itag=251`) para que el WebView Android pueda reproducir streams recién resueltos. También se invalida la caché de streams del formato anterior y se muestra el error de reproducción en el reproductor móvil.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `frontend/src/features/mobile/mobile.css` | modified | `.m-now-body` oculta overflow horizontal; `.m-now-art` permite encogerse y usa container query en compacto; `.m-now-cover` se limita a `100cqh`; estilos `.m-now-error`. |
| `frontend/src/features/mobile/MobileNowPlaying.tsx` | modified | Renderiza `usePlayer.error` como `role="status"` en el reproductor inmersivo. |
| `internal/music/player.go` | modified | `pickAudioURL` ahora prefiere `140` (AAC-LC), luego `139`, luego `251` (Opus). |
| `internal/music/ytdlp.go` | modified | Selector de formato yt-dlp `bestaudio[ext=m4a]/bestaudio[acodec=aac]/bestaudio`; caché de streams versionada (`streamCacheVersion = 2`) para descartar URLs 251 antiguas. |
| `internal/music/player_test.go` | modified | Expectativas actualizadas a AAC; prueba de fallback a Opus si AAC no tiene URL. |
| `internal/music/ytdlp_test.go` | modified | Prueba del selector `-f` y de que la caché legacy no se reutiliza. |
| `frontend/src/features/mobile/MobileNowPlaying.test.tsx` | modified | Prueba de error visible en el reproductor. |
| `frontend/e2e/mobile.spec.ts` | modified | Prueba de layout con título largo sin scrollbar vertical/horizontal. |

## Diff Highlights

```css
.m-now-body { overflow-x: hidden; overflow-y: auto; }
.m-now-art { flex: 1 1 auto; min-height: 0; }

@media (max-width: 839px) {
  .m-now-art { container-type: size; overflow: hidden; }
  .m-now-cover { width: min(100%, 360px, 100cqh) !important; }
}
```

```go
for _, want := range []int{140, 139, 251} { ... }
```

```go
"-f", "bestaudio[ext=m4a]/bestaudio[acodec=aac]/bestaudio",
```

## Tests Added or Updated

- `internal/music/player_test.go::TestPlayerPicksAacFromTheVisionOSClient` — fija la preferencia AAC sobre Opus.
- `internal/music/player_test.go::TestPlayerFallsBackToOpusWhenAacIsMissing` — cubre el fallback cuando AAC no tiene URL.
- `internal/music/ytdlp_test.go::TestResolvePrefersAacAudioFormat` — verifica el selector `-f` de yt-dlp.
- `internal/music/ytdlp_test.go::TestLoadCacheIgnoresLegacyFormatCache` — impide reutilizar URLs 251 de la caché anterior.
- `frontend/src/features/mobile/MobileNowPlaying.test.tsx` — comprueba que `usePlayer.error` se muestra en el reproductor.
- `frontend/e2e/mobile.spec.ts` — mide `.m-now-body` con un título de 3 líneas y exige `scrollHeight <= clientHeight` y `scrollWidth <= clientWidth`.

## Local Verification

- `go test ./internal/music/... ./internal/app/...` → `ok internal/music`, `ok internal/app` (91 s).
- `pnpm exec tsc --noEmit` → sin errores.
- `pnpm test` → **63 archivos, 323 pruebas aprobadas**.
- `CI=1 pnpm exec playwright test` → **56 passed (2.5 m)**.
- APK Android reconstruido e instalado (`Success`).
- Dispositivo real Infinix X6881:
  - Búsqueda nueva de «Cinnamon Girl» y reproducción: `itag=140`, `paused=false`, `currentTime≈2.5 s`, `readyState=4`, sin error.
  - Relanzado con sesión restaurada y pulsado reproducir: reanudó en ≈12.5 s con `itag=140`.
  - Título largo en el reproductor: `.m-now-body` `scrollHeight=680/clientHeight=680`, `scrollWidth=360/clientWidth=360`; portada 336→293.9 px, cuadrada y centrada; captura `long-title-fixed.png`.

## Deviations from Assessment

Ninguna desviación funcional. Se eligió la opción global de preferir AAC (en lugar de un hint de plataforma Android) porque AAC/MP4 funciona también en escritorio; se añadió además el versionado de la caché de streams para que las URLs Opus ya guardadas no sigan sirviéndose tras el cambio.

## Follow-ups

- Considerar mostrar también el error en el mini reproductor para que sea visible sin abrir el reproductor completo.
- Revisar el layout de dos columnas (`min-width: 840px`) con títulos muy largos si se quiere cubrir tablet/escritorio.
- Valorar si las descargas que fallaban con «audio caducó y se refrescó» mejoran con la nueva preferencia AAC.
