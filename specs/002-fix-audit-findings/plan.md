# Implementation Plan: Corrección de los bugs encontrados en la auditoría

**Branch**: `002-fix-audit-findings` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

Corregir los ocho hallazgos F-001 a F-008 documentados en
`specs/001-project-bug-audit/report.md` con cambios acotados y pruebas de
regresión: búsqueda fuera de orden y estado de reproducción en frontend/Go
(F-001, F-003), validación de hosts de playlists y de archivos Android
(F-004, F-007), temporizadores de avisos y textos de proveedor (F-002, F-008),
permiso de notificaciones Android (F-006) y pruebas de raíz en CI (F-005). No se
añaden dependencias, no se cambia el esquema de datos ni los assets de release.

## Technical Context

**Language/Version**: Go 1.27.x en CI (`go.mod` declara 1.26.0); TypeScript +
React 19 + Vite; Java 11 (Android, compileSdk/targetSdk 36); pnpm 11 / Node 22;
GitHub Actions YAML.

**Primary Dependencies**: Solo las herramientas ya presentes: Go stdlib y
dependencias del repo; Zustand/React/Vitest/Testing Library/Playwright; AndroidX,
Gradle y SDK/NDK locales; `gh`/git para inspección. No se añaden dependencias ni
servicios.

**Storage**: Ninguno nuevo. No hay cambios de esquema SQLite ni migraciones; la
base local del usuario no se toca. Los estados nuevos (secuencia de búsqueda,
temporizador de aviso, permiso solicitado) viven en memoria durante la sesión.

**Testing**: Pruebas Go unitarias/de contrato en `internal/app` y raíz; pruebas
Vitest de `appStore` y componentes afectados; `tsc --noEmit`; Playwright E2E
existente; verificación estática/compilación Java Android y, si hay
dispositivo/emulador Android 13+, prueba manual de permiso y selector; inspección
del workflow CI. No se añaden frameworks de test nuevos.

**Target Platform**: Host Windows 11 con Git Bash; escritorio Windows; Android
arm64/Android 13+ (API 33+) para F-006/F-007; CI en Windows y Linux.

**Project Type**: Aplicación de escritorio Wails con backend Go y frontend React,
más companion Android; esta feature es una corrección transversal de bugs.

**Performance Goals**: Sin regresión de rendimiento en reproducción, búsqueda ni
UI; la búsqueda descarta respuestas obsoletas sin bloquear; el permiso Android se
solicita como máximo una vez por sesión/acción; no se añaden llamadas de red
nuevas.

**Constraints**: Corregir solo F-001 a F-008; sin dependencias nuevas, sin
migraciones de datos, sin cambios de assets de release/versionado, sin refactors
fuera de alcance; conservar `specs/001-project-bug-audit/report.md` sin
reescribir; todas las suites existentes deben permanecer en verde; si no hay
dispositivo Android, dejar evidencia automatizada/estática y limitación explícita.

**Scale/Scope**: 8 hallazgos en 6 superficies de código:
`frontend/src/stores/appStore.ts`, `internal/app/collection.go`,
`internal/app/app.go`, `internal/music/ytmusic.go`,
`build/android/app/src/main/java/com/wails/app/WailsBridge.java`,
`build/android/app/src/main/java/com/wails/app/MainActivity.java`,
`.github/workflows/ci.yml`, más pruebas y documentación asociada.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio / restricción | Cumplimiento del plan | Resultado |
|---|---|---|
| I. Local-first y privacidad | Sin cambios de esquema/secretos; se endurecen validaciones de hosts y archivos Android; no se envían datos nuevos. | PASS |
| II. Escritorio primero, Android aislado | Cambios Android confinados a Java Android; cambios de escritorio/Go acotados a `internal/app` y store frontend; no se rompe ninguna plataforma. | PASS |
| III. Simplicidad y arquitectura existente | Cambios pequeños en archivos existentes, sin dependencias ni módulos nuevos; sin refactors fuera de alcance. | PASS |
| IV. Pruebas proporcionales y evidencia real | Cada hallazgo tiene prueba de regresión en la capa adecuada; Android sin dispositivo se documenta como limitación y se valida por compilación/revisión estática. | PASS |
| V. Versión única y releases acotados | No se tocan versiones, firmas, assets ni pipeline de publicación; CI solo añade ejecución de pruebas de raíz. | PASS |
| VI. Producto en español y UI | Los textos corregidos se mantienen en español; no se rediseña UI ni se añaden emojis. | PASS |
| Restricciones y seguridad | Validación de hosts/URIs más estricta; alcance acotado al repo propio; sin acciones destructivas ni credenciales reales. | PASS |

Resultado: **sin violaciones**. No se requiere justificar complejidad adicional.

## Project Structure

### Documentation (this feature)

```text
specs/002-fix-audit-findings/
├── spec.md                    # Especificación y alcance de los 8 hallazgos
├── plan.md                    # Este archivo
├── research.md                # Decisiones de corrección y alternativas (Phase 0)
├── data-model.md              # Entidades de trazabilidad y estado (Phase 1)
├── quickstart.md              # Validación ejecutable (Phase 1)
├── contracts/
│   └── fix-regression.md      # Contrato observable y capa de prueba por hallazgo
├── checklists/
│   └── requirements.md        # Checklist de calidad de la spec
└── tasks.md                   # Se crea en /speckit-tasks (no aquí)
```

### Source Code (repository root)

```text
frontend/src/stores/appStore.ts                  # F-001 (secuencia de búsqueda), F-002 (toast)
frontend/src/stores/appStore.test.ts             # Nuevas pruebas de regresión F-001/F-002
internal/app/collection.go                       # F-003 (gate streamable en shelf/colección)
internal/app/collection_test.go                  # Pruebas F-003 (ampliar)
internal/app/app.go                              # F-004 (hosts de playlist), F-008 (textos)
internal/app/app_test.go                         # Pruebas F-004/F-008 (ampliar)
internal/music/ytmusic.go                        # F-008 (nota de catálogo)
build/android/app/src/main/java/com/wails/app/
├── WailsBridge.java                             # F-006 (permiso de notificaciones una vez)
└── MainActivity.java                            # F-007 (validar fallback del selector)
.github/workflows/ci.yml                         # F-005 (go test . -count=1)
docs/TESTING.md, docs/PROVIDERS.md (si aplica)   # F-005/F-008 documentación
specs/001-project-bug-audit/report.md            # Evidencia histórica: solo lectura
```

**Structure Decision**: no se crean paquetes, módulos ni dependencias nuevos. Las
correcciones se aplican en los archivos existentes identificados por la auditoría;
las pruebas nuevas se colocan junto a los módulos que cubren (`appStore.test.ts`,
`collection_test.go`, `app_test.go`). Los cambios Android quedan dentro de
`build/android/app/src/main/java/com/wails/app/` y no modifican código compartido
de escritorio. La documentación de la feature vive en
`specs/002-fix-audit-findings/`; `specs/001-project-bug-audit/report.md` no se
edita.

## Complexity Tracking

No hay violaciones de la constitución ni complejidad adicional que justificar.
Cada hallazgo se resuelve con el cambio más pequeño en su capa y una prueba de
regresión; no se introducen abstracciones ni dependencias nuevas.
