# Quickstart: validar las correcciones F-001 a F-008

**Feature**: `002-fix-audit-findings` | **Date**: 2026-12-31

Guía para comprobar que las ocho correcciones cumplen el contrato
`contracts/fix-regression.md` y que no se introdujeron regresiones. Todos los
comandos se ejecutan desde la raíz del repo en Git Bash, salvo los que indican
otro directorio.

## Prerrequisitos

- Go 1.26+/1.27, Node 22 + pnpm 11, Playwright Chromium instalado.
- Opcional para F-006/F-007: JDK 21, Android SDK/NDK locales y TinyDroid,
  emulador o dispositivo Android 13+ (API 33+).
- No se necesitan credenciales reales, cuentas de YouTube ni claves de IA.

## 1. Comprobar artefactos y estado base

```bash
test -f specs/002-fix-audit-findings/spec.md
test -f specs/002-fix-audit-findings/plan.md
test -f specs/002-fix-audit-findings/contracts/fix-regression.md
python3 .specify/scripts/python/check_prerequisites.py --json
git status --short
```

**Esperado**: los archivos existen y el script devuelve `FEATURE_DIR`
apuntando a `specs/002-fix-audit-findings`. El árbol solo muestra cambios de
código/pruebas esperados por la feature.

## 2. Suite base completa

```bash
go vet ./...
go test ./internal/... -count=1
go test ./cmd/stampversion -count=1
go test . -count=1
```

```bash
rm -rf "C:/Users/Luis/AppData/Local/Temp/stefani-e2e-playwright"
cd frontend
pnpm test
pnpm exec tsc --noEmit
pnpm exec playwright test
cd ..
```

**Esperado**: todo en verde, igual que la línea base de la auditoría. Si un
comando falla, revisar primero si la prueba nueva del hallazgo correspondiente
está fallando por una corrección incompleta.

## 3. Verificación dirigida por hallazgo

```bash
# F-001 y F-002 (Vitest; archivo nuevo appStore.test.ts)
cd frontend && pnpm exec vitest run src/stores/appStore.test.ts && cd ..

# F-003, F-004 y F-008 (Go; pruebas en internal/app)
go test ./internal/app -run 'Test.*(PlayShelf|Collection|PlaylistURL|Online|Provider|Copy)' -count=1

# F-005 (el workflow debe incluir el paso de pruebas de raíz)
grep -n 'go test \. -count=1' .github/workflows/ci.yml
```

**Esperado**:
- `appStore.test.ts` pasa: búsqueda A→B con B resolviendo primero deja `B`; el
  error viejo no contamina; aviso nuevo sobrevive al temporizador del anterior.
- Las pruebas de `internal/app` pasan: `PlayShelfItem`/`OpenCollection` no
  marcan `Playable` ni entregan `AudioURL` cuando la reproducción en línea no
  está disponible; `parsePlaylistURL` rechaza hosts señuelo y acepta hosts
  válidos; los textos de proveedor/importación reflejan la disponibilidad real.
- `grep` encuentra el paso `go test . -count=1` en el job `go` de CI.

## 4. Android (F-006 y F-007)

Si el SDK/NDK y Java están configurados:

```bash
export ANDROID_HOME="${ANDROID_HOME:-C:/Users/Luis/dev-tv/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
cd build/android && sh ./gradlew compileDebugJavaWithJavac
cd ../..
```

**Esperado**: compilación Java sin errores. Si el entorno no tiene SDK/NDK,
registrar el comando como `blocked` y no afirmar verificación Android.

Si hay TinyDroid/emulador/dispositivo Android 13+:
1. Instalar el APK y reproducir una pista sin conceder permiso de notificaciones;
   comprobar que el diálogo aparece como máximo una vez y no se repite en las
   actualizaciones periódicas; repetir con permiso concedido y denegado.
2. Abrir el selector de archivos; comprobar que un documento normal se importa y
   que un resultado `file://` de un picker de prueba se rechaza en la rama
   principal y en el fallback.
3. Si no hay dispositivo, dejar ambos casos como `blocked` con limitación
   explícita en la evidencia de la tarea.

## 5. Comprobar alcance y no regresiones

```bash
git diff --name-only -- internal/storage/migrations build/windows build/android/app/src/main/jniLibs bin
git diff --name-only -- .github/workflows/release.yml
grep -n "go test \. -count=1" .github/workflows/ci.yml
```

**Esperado**:
- Sin cambios en migraciones SQLite, assets de release, `release.yml` ni
  `bin/`; solo cambios en los archivos enumerados en `plan.md` y sus pruebas.
- `report.md` de la auditoría `001` sin modificar.
- El workflow de CI solo añade la ejecución de pruebas de raíz, sin jobs ni
  plataformas nuevas.

## 6. Cierre

Actualizar `specs/002-fix-audit-findings/tasks.md` marcando las tareas
completadas; registrar en la evidencia final los comandos ejecutados, sus
resultados y las limitaciones Android si aplican. No se publica ningún release
ni se sellan versiones durante esta feature.

## Resultados de la ejecución (2026-12-31)

| Verificación | Resultado |
|---|---|
| `go vet ./...` | Pasó, sin hallazgos. |
| `go test ./internal/... -count=1` | Pasó; 12 paquetes con pruebas, 4 sin archivos de prueba; `Live` omitidas. |
| `go test ./cmd/stampversion -count=1` | Pasó. |
| `go test . -count=1` | Pasó; 6 pruebas de raíz. |
| `pnpm test` | Pasó; 35 archivos, 252 pruebas. |
| `pnpm exec tsc --noEmit` | Pasó, sin errores. |
| `pnpm exec playwright test` | Pasó; 44 pruebas (2.3 min). |
| `sh ./gradlew compileDebugJavaWithJavac` en `build/android` | BUILD SUCCESSFUL; compilación Java Android sin errores. |
| `adb devices` | Sin dispositivos/emulador conectados; F-006/F-007 quedan con verificación en dispositivo `blocked` (limitación L-001). |
| CI en GitHub Actions (run `53001687131`) | Pasó; jobs Go Windows/Linux, Frontend y E2E (44 pruebas) en verde, incluido `go test . -count=1` en ambos sistemas. |
| `git diff` de alcance | Sin cambios en migraciones, assets de release, `release.yml` ni `report.md` de la auditoría 001. |

La verificación real del workflow de CI en GitHub Actions quedó confirmada en el
run `53001687131` sobre `a5d1079`. El E2E móvil selecciona explícitamente la
pista demo `Paper Boats` (artista `Stefani Studio`) para no depender de resultados
remotos cuando no hay `yt-dlp`; el workflow limpia `STEFANI_E2E_HOME` antes de
correr Playwright.
