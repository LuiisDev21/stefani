# Implementation Plan: Auditoría integral de bugs del proyecto

**Branch**: `001-project-bug-audit` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

Auditoría transversal de solo lectura sobre la revisión base de `main` para
detectar bugs funcionales, regresiones, problemas de integridad y riesgos de
seguridad directamente observables en STEFANI. La auditoría combina revisión
estática, ejecución de las suites existentes y reproducción acotada de cada
hallazgo, sin modificar código de producto, datos del usuario ni artefactos de
release. El entregable es un informe en español con mapa de cobertura, hallazgos
priorizados y deduplicados, limitaciones explícitas y próximos pasos, guardado
en `specs/001-project-bug-audit/report.md`.

## Technical Context

**Language/Version**: Go 1.26.0; TypeScript + React 19 (Vite); Java/Gradle para
Android (JDK 21, Android SDK 36, NDK 29); Python 3 para scripts de Spec Kit; YAML
para GitHub Actions.

**Primary Dependencies**: Solo las herramientas y dependencias ya presentes en
el repositorio: `go test`/`go vet`; pnpm + Vitest + Playwright + TypeScript;
Gradle wrapper + Android SDK/NDK (si el entorno local los tiene); git, `gh` y
búsqueda de texto del repo. No se añaden dependencias ni servicios nuevos.

**Storage**: Ninguno nuevo. La auditoría es de solo lectura sobre el repo y los
datos locales; el único entregable persistente es Markdown en
`specs/001-project-bug-audit/report.md`. Las pruebas y reproducciones usan
perfiles y directorios temporales aislados, que se limpian al terminar.

**Testing**: Suites existentes como línea base: `go vet ./...`,
`go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`,
`go test . -count=1`, `pnpm test`, `pnpm exec tsc --noEmit` y
`pnpm exec playwright test` desde `frontend/`; reproducciones puntuales con
comandos/observaciones y, si está disponible, TinyDroid/emulador Android. No se
modifican las pruebas de producto.

**Target Platform**: Host Windows 11 con Git Bash/MSYS; producto auditado:
escritorio Windows (primario), Android arm64 (TinyDroid/emulador/dispositivo si
está disponible) y pipeline de GitHub Actions (Windows y Ubuntu).

**Project Type**: Aplicación de escritorio con companion Android y backend Go;
esta feature es una auditoría transversal de solo lectura, sin cambios en el
código de producto.

**Performance Goals**: Cubrir el 100 % de las áreas declaradas y permitir que el
responsable ubique los cinco hallazgos más graves en menos de 5 minutos desde el
inicio del informe; no se añade trabajo ni latencia en runtime a la aplicación.

**Constraints**: Solo lectura (cero cambios de producto, datos de usuario,
configuración o releases), sin credenciales reales ni acciones destructivas;
informe en español y secretos redactados; usar herramientas existentes; registrar
lo no verificable como limitación; limpiar temporales; respetar el sandbox de
pruebas (`STEFANI_HOME`, `STEFANI_DISABLE_ONLINE=1`, `STEFANI_DISABLE_AI=1`,
`STEFANI_DISABLE_UPDATES=1`).

**Scale/Scope**: 22 paquetes Go (incluye `internal/*`, `cmd/*`, raíz y scripts
Android/iOS), 157 archivos en `frontend/src`, 2 specs E2E (`app.spec.ts` y
`mobile.spec.ts`), 6 fuentes Java Android más Gradle/Taskfile/NDK, 2 workflows
de GitHub Actions (`ci.yml` y `release.yml`), 15 documentos en `docs/`, más
`scripts/` y configuración de build.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio / restricción | Cumplimiento en el plan | Resultado |
|---|---|---|
| I. Local-first y privacidad | La auditoría no escribe SQLite/config; usa perfiles aislados para pruebas; FR-012 exige redactar secretos y datos personales en el informe. | PASS |
| II. Escritorio primero, Android aislado | Escritorio y Android se auditan como áreas separadas; no se modifica código compartido ni Android. | PASS |
| III. Simplicidad y arquitectura existente | No hay dependencias ni módulos nuevos; se usan las suites y herramientas ya presentes y un informe Markdown. | PASS |
| IV. Pruebas proporcionales y evidencia real | Cada hallazgo confirmado exige reproducción y evidencia; se ejecutan las suites existentes; los fallos previos se separan; no se afirma nada sin observar. | PASS |
| V. Versión única y releases acotados | No se sellan versiones, no se publican releases ni se tocan assets; el pipeline solo se revisa estáticamente. | PASS |
| VI. Producto en español y UI | El entregable es un informe en español; no se toca la UI ni el design system. | PASS |
| Restricciones y seguridad | Alcance limitado al repo propio; sin pentest formal ni explotación destructiva; sin ataques a terceros; limpieza de temporales. | PASS |

Resultado: **sin violaciones**. No se requiere justificar complejidad adicional.

## Project Structure

### Documentation (this feature)

```text
specs/001-project-bug-audit/
├── spec.md                    # Especificación y clarificaciones
├── plan.md                    # Este archivo
├── research.md                # Decisiones de auditoría y alternativas (Phase 0)
├── data-model.md              # Entidades y reglas del informe (Phase 1)
├── quickstart.md              # Guía de validación ejecutable (Phase 1)
├── contracts/
│   └── audit-report.md        # Contrato del informe y de cada hallazgo
├── checklists/
│   └── requirements.md        # Checklist de calidad de la spec
└── report.md                  # Entregable de la auditoría (se crea al implementar)
```

### Source Code (repository root)

```text
internal/                      # 19 paquetes de dominio, storage, medios, letras, IA, etc.
cmd/                           # fetchytdlp, stampversion
main.go, platform*.go, ...     # Entrada de escritorio/Android y pruebas raíz
frontend/
├── src/                       # 157 archivos React/TypeScript
└── e2e/                       # app.spec.ts, mobile.spec.ts
build/
├── android/                   # Java de Wails/PlaybackService, Gradle y Taskfile
├── windows/, linux/, darwin/  # Metadatos y empaquetado (solo lectura)
.github/workflows/             # ci.yml y release.yml
scripts/                       # Firma, empaquetado y scripts de build
docs/                          # Arquitectura, pruebas, seguridad, decisiones, etc.
README.md
```

**Structure Decision**: esta feature no añade código de producto ni módulos
nuevos. Todos sus artefactos viven bajo `specs/001-project-bug-audit/`; el
informe final se escribe en `report.md` dentro de esa misma carpeta. Las
reproducciones temporales se ejecutan en el directorio de scratch de Hermes o en
un perfil temporal fuera del repo y se eliminan al terminar; no se crean
paquetes, dependencias ni archivos de build nuevos en el repositorio.

## Complexity Tracking

No hay violaciones de la constitución ni complejidad adicional que justificar.
La única complejidad del alcance (cubrir escritorio, Android, backend Go,
frontend y releases) es inherente a la petición «analiza todo el proyecto» y se
resuelve con una matriz de cobertura y un solo informe, no con código nuevo.
