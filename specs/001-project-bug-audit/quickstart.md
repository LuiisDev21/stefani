# Quickstart: validar la auditoría integral de bugs

**Feature**: `001-project-bug-audit` | **Date**: 2026-12-31

Guía para comprobar que la auditoría se ejecutó y que su informe cumple la
spec, la constitución y el contrato `contracts/audit-report.md`. Todos los
comandos se ejecutan desde la raíz del repositorio en Git Bash, salvo los que
indican otro directorio.

## Prerrequisitos

- Repositorio STEFANI en `main` con la feature activa `001-project-bug-audit`.
- Go 1.26.0, Node 22 + pnpm 11 para las suites existentes.
- Opcional: SDK/NDK Android y TinyDroid/emulador para verificación móvil; si
  faltan, se registran como limitaciones (no bloquean la auditoría).
- No hacen falta credenciales reales, cuentas de proveedores ni acceso a la
  Store.

## 1. Comprobar los artefactos de la feature

```bash
test -f specs/001-project-bug-audit/spec.md
test -f specs/001-project-bug-audit/plan.md
test -f specs/001-project-bug-audit/research.md
test -f specs/001-project-bug-audit/data-model.md
test -f specs/001-project-bug-audit/contracts/audit-report.md
python3 .specify/scripts/python/check_prerequisites.py --json
```

**Esperado**: todos los archivos existen y el script devuelve `FEATURE_DIR`
apuntando a `specs/001-project-bug-audit` con los documentos disponibles. Si
falta `plan.md` o `research.md`, no se completó la fase de plan.

## 2. Capturar la línea base antes de auditar

```bash
git rev-parse --short HEAD
git status --short
sha256sum "$(cygpath -u "$APPDATA")/stefani/data/stefani.db" 2>/dev/null || true
```

**Esperado**: se obtiene el hash corto de `main`, el árbol está limpio o solo
tiene los artefactos de la feature, y (si existe) se registra el hash de la base
local para comprobar al final que no cambió. Anotar la revisión base en el
informe.

## 3. Ejecutar la línea base automatizada

Registrar cada comando y su resultado como `VerificationRun` en el informe. Si
un fallo ya existía antes de la auditoría, marcarlo como previo y no mezclarlo
con los bugs nuevos.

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

**Esperado**: los comandos terminan sin fallos nuevos; las suites existentes
pasan (los conteos exactos pueden variar con el código actual y deben
registrarse tal como se observaron). El E2E usa el build `server` real y el
directorio temporal indicado; si se ensucia entre corridas, limpiarlo antes de
repetir. Si algún comando no puede ejecutarse en el entorno, se registra como
`Omitido` o `Bloqueado` con su limitación.

## 4. Verificación opcional de Android

Revisar estáticamente `build/android/` (Java de `WailsBridge`, `PlaybackService`,
`MainActivity`, Gradle, Taskfile, manifiesto y `jniLibs`) y su relación con
`frontend/src/features/mobile/` y `platform_android.go`. Si están disponibles el
SDK/NDK local y TinyDroid o un emulador, ejecutar el smoke de la app y capturar
solo evidencia saneada; si no, registrar la limitación (`L-NNN`) con la prueba
necesaria.

No publicar ni adjuntar el APK como parte de esta auditoría: es solo lectura y
no genera artefactos de release.

## 5. Validar el informe contra el contrato

Cuando exista `specs/001-project-bug-audit/report.md`:

```bash
for s in "## Resumen ejecutivo" "## Mapa de cobertura" "## Estado de las pruebas" "## Hallazgos priorizados" "## Limitaciones" "## Próximos pasos"; do
  grep -qF "$s" specs/001-project-bug-audit/report.md || echo "FALTA: $s"
done
grep -c '^### F-[0-9][0-9][0-9] — ' specs/001-project-bug-audit/report.md || true
grep -c '^| COV-[0-9][0-9]' specs/001-project-bug-audit/report.md || true
```

**Esperado**:
- No aparece ningún `FALTA:`.
- El número de hallazgos `F-NNN` coincide con la lista del resumen.
- El mapa de cobertura incluye todas las áreas de FR-001 (escritorio/UI,
  reproducción/medios, letras/IA aplicable, biblioteca/playlists,
  persistencia/privacidad, Android, build/release/CI, documentación y pruebas).
- Cada `F-NNN` contiene todos los campos del esquema de
  `contracts/audit-report.md` y valores de enum válidos.
- Todo hallazgo `Confirmado` tiene pasos de reproducción y evidencia; ninguno se
  sustenta solo en la salida de una herramienta.
- No hay dos hallazgos con la misma `root_cause_key`.
- Los hallazgos están ordenados por `priority` (`P1` primero) y después por severidad, con los confirmados más graves primero.
- Cada hallazgo declara `Prioridad` (`P1`–`P5`) y `Vigencia` (`vigente` o `desactualizado` con motivo).
- Las limitaciones tienen `L-NNN`, motivo y verificación necesaria.
- Los fallos previos de las suites están marcados como previos y separados de
  los bugs nuevos.
- El informe está en español, no contiene secretos sin redactar y permite
  ubicar el top 5 en menos de 5 minutos.

## 6. Comprobar que la auditoría fue de solo lectura

```bash
git rev-parse --short HEAD
git diff --name-only -- internal cmd frontend build .github scripts docs README.md main.go login_lifecycle.go login_window.go media_identity_other.go media_identity_windows.go platform_android.go platform_other.go
git status --short
sha256sum "$(cygpath -u "$APPDATA")/stefani/data/stefani.db" 2>/dev/null || true
```

**Esperado**:
- El primer comando no imprime rutas (cero cambios en producto, build, CI,
  scripts o documentación de producto).
- `git status --short` solo muestra archivos bajo
  `specs/001-project-bug-audit/` (y `README.md`/`docs/` no aparecen).
- El hash de la base local, si existía al inicio, es idéntico al del paso 2.
- El `HEAD` actual coincide con la revisión base del paso 2; si cambió, los hallazgos afectados están marcados como `desactualizado` con el motivo.
- No hay artefactos nuevos en `bin/` por la auditoría ni releases publicados.

## 7. Limpieza y cierre

```bash
rm -rf "C:/Users/Luis/AppData/Local/Temp/stefani-e2e-playwright"
```

Eliminar también cualquier script, perfil temporal o archivo de evidencia que se
haya creado fuera del repo para reproducir un hallazgo. Revisar que no queden
procesos de prueba en segundo plano y que `specs/001-project-bug-audit/report.md`
esté enlazado desde `spec.md`.

## Resultado de la validación

La feature está lista cuando el informe existe, cumple el contrato y los
criterios de aceptación, las suites aplicables están registradas y la auditoría
no dejó cambios fuera de `specs/001-project-bug-audit/`.
