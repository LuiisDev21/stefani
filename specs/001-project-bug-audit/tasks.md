---
description: "Task list for the project-wide bug audit"
---

# Tasks: Auditoría integral de bugs del proyecto

**Input**: Design documents from `/specs/001-project-bug-audit/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/audit-report.md`, `quickstart.md`

**Tests**: Esta feature no añade código de producto ni tests nuevos de producto. Las tareas de verificación usan las suites existentes y validan el informe contra `contracts/audit-report.md` y `quickstart.md`.

**Organization**: Las tareas se agrupan por historia de usuario (US1, US2, US3) para que cada incremento sea verificable por separado. El entregable persistente es `specs/001-project-bug-audit/report.md`; la auditoría es de solo lectura sobre el resto del repositorio.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (sin editar los mismos archivos y sin dependencias pendientes).
- **[Story]**: Historia de usuario a la que pertenece (`US1`, `US2`, `US3`).
- Todas las tareas incluyen la ruta exacta del archivo o directorio afectado.

## Path Conventions

- **Artefactos de la feature**: `specs/001-project-bug-audit/`
- **Producto auditado (solo lectura)**: `internal/`, `cmd/`, `frontend/`, `build/`, `.github/`, `scripts/`, `docs/`, `README.md`, `main.go`, `platform*.go`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Preparar el espacio de trabajo y el esqueleto del informe sin tocar el producto.

- [ ] T001 Verificar prerrequisitos y herramientas de `specs/001-project-bug-audit/quickstart.md` (Go, pnpm/Node, Playwright, git; opcional SDK/NDK Android y TinyDroid) desde la raíz del repo, y registrar disponibilidad y limitaciones en `specs/001-project-bug-audit/report.md`.
- [ ] T002 Crear el esqueleto de `specs/001-project-bug-audit/report.md` con las siete secciones obligatorias de `specs/001-project-bug-audit/contracts/audit-report.md` y el encabezado de auditoría usando `data-model.md` → `AuditRun.id`, `AuditRun.date`, `AuditRun.baseline_revision`, `AuditRun.scope`, `AuditRun.status`, `AuditRun.report_path`, `AuditRun.summary`.
- [ ] T003 Capturar la línea base de solo lectura (`git rev-parse --short HEAD`, `git status --short` y hash de la base local si existe) y escribir la revisión base y el estado inicial en `specs/001-project-bug-audit/report.md` (ver `AuditRun.baseline_revision` en `data-model.md`).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Ejecutar la línea base automatizada y preparar la estructura de registro que necesitan todas las historias.

- [ ] T004 Ejecutar la línea base Go desde la raíz (`go vet ./...`, `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go test . -count=1`) y registrar cada resultado en `## Estado de las pruebas` de `specs/001-project-bug-audit/report.md` usando `data-model.md` → `VerificationRun.id`, `VerificationRun.command`, `VerificationRun.scope`, `VerificationRun.result`, `VerificationRun.preexisting`, `VerificationRun.notes`; marcar como previos los fallos que ya existían.
- [ ] T005 Limpiar `C:/Users/Luis/AppData/Local/Temp/stefani-e2e-playwright`, ejecutar la línea base frontend (`pnpm test`, `pnpm exec tsc --noEmit`, `pnpm exec playwright test` en `frontend/`) y añadir sus `VerificationRun` a `## Estado de las pruebas` de `specs/001-project-bug-audit/report.md` sin mezclar fallos previos con bugs nuevos.
- [ ] T006 Crear en `## Mapa de cobertura` de `specs/001-project-bug-audit/report.md` las filas iniciales de todas las áreas mínimas de FR-001 (escritorio/UI, reproducción/medios, letras/IA aplicable, biblioteca/playlists, persistencia/privacidad, Android, build/release/CI, documentación y pruebas) usando `data-model.md` → `CoverageArea.id`, `CoverageArea.name`, `CoverageArea.paths`, `CoverageArea.level`, `CoverageArea.checks`, `CoverageArea.finding_ids`, `CoverageArea.limitation_ids`, con `level` inicial `Parcial` hasta completar la inspección.
- [ ] T007 Registrar en `## Limitaciones` de `specs/001-project-bug-audit/report.md` las limitaciones ya conocidas del entorno (por ejemplo, dispositivo Android real, instalación firmada de Microsoft Store o cuenta de proveedor externo no disponibles) usando `data-model.md` → `Limitation.id`, `Limitation.area_id`, `Limitation.description`, `Limitation.reason`, `Limitation.needed_check`, `Limitation.impact_on_report`, y enlazarlas en el mapa de cobertura.
- [ ] T008 Fijar las convenciones de identificadores del informe en `specs/001-project-bug-audit/report.md` (`COV-XX`, `V-NNN`, `L-NNN`, `F-NNN`) y confirmar que las secciones `## Estado de las pruebas`, `## Mapa de cobertura`, `## Hallazgos priorizados`, `## Limitaciones` y `## Próximos pasos` existen antes de iniciar las historias.

**Checkpoint**: El informe tiene esqueleto, línea base y mapa de cobertura inicial; las historias pueden comenzar.

---

## Phase 3: User Story 1 - Cobertura completa del proyecto (Priority: P1)

**Goal**: Revisar todas las superficies del proyecto y dejar en el mapa de cobertura qué se verificó, con qué profundidad y qué quedó limitado.

**Independent Test**: El `## Mapa de cobertura` de `specs/001-project-bug-audit/report.md` contiene todas las áreas de FR-001 con nivel válido y una verificación (`V-NNN`) o limitación (`L-NNN`) asociada; las áreas no verificables están marcadas como tales.

- [ ] T009 [P] [US1] Auditar la UI de escritorio y el frontend compartido en `frontend/src/` (componentes, features, stores, player, estilos) y `frontend/e2e/`: revisar flujos críticos, estados de error/vacío, cancelación de reproducción, accesibilidad y contratos con el backend; no editar el repo y devolver hallazgos candidatos a T016.
- [ ] T010 [P] [US1] Auditar reproducción, medios, música y cuenta en `internal/media/`, `internal/music/`, `internal/ytaccount/`, `internal/executil/`, `platform*.go`, `media_identity_*.go` y `main.go`: revisar streams locales/remotos, rangos HTTP, cache, resolución de URLs, manejo de errores y flujos de sesión; no editar el repo y devolver candidatos a T016.
- [ ] T011 [P] [US1] Auditar letras, fonética, traducción e IA en `internal/lyrics/`, `internal/phonetics/`, `internal/translator/` e `internal/ai/`: revisar sincronización, persistencia de anotaciones, proveedores, manejo de claves y errores; no editar el repo y devolver candidatos a T016.
- [ ] T012 [P] [US1] Auditar biblioteca, almacenamiento y privacidad en `internal/storage/`, `internal/secret/`, `internal/config/`, `internal/domain/`, `internal/app/`, `internal/brand/`, `internal/demo/` e `internal/about/`: revisar migraciones, consultas, colas/playlists, cifrado de credenciales, permisos y datos locales; no editar el repo y devolver candidatos a T016.
- [ ] T013 [P] [US1] Auditar Android en `build/android/` (Java, Gradle, Taskfile, manifiesto, `jniLibs`), `platform_android.go`, `frontend/src/features/mobile/` y `frontend/src/features/mobile/mobile.css`: revisar servicio de reproducción, puente de eventos, comandos de medios, ciclo de vida, permisos y back; no editar el repo y devolver candidatos a T016.
- [ ] T014 [P] [US1] Auditar build, releases y CI en `build/`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/`, `cmd/stampversion/` y `cmd/fetchytdlp/`: revisar secretos, versionado, assets permitidos, permisos, condiciones de ejecución y manejo de fallos; no editar el repo y devolver candidatos a T016.
- [ ] T015 [P] [US1] Auditar documentación y pruebas en `README.md`, `docs/`, `**/*_test.go`, `frontend/src/**/*.test.ts*` y `frontend/e2e/`: contrastar lo documentado con el comportamiento y los comandos reales, buscar contradicciones, enlaces o afirmaciones sin respaldo; no editar el repo y devolver candidatos a T016.
- [ ] T016 [US1] Consolidar los resultados de T009–T015 en `specs/001-project-bug-audit/report.md`: actualizar cada fila del mapa de cobertura con `CoverageArea.level`, `CoverageArea.checks`, `CoverageArea.finding_ids`, `CoverageArea.limitation_ids` y `CoverageArea.paths` según `data-model.md`; añadir áreas omitidas y enlazar cada hallazgo o limitación encontrado.
- [ ] T017 [US1] Verificar contra FR-001 y SC-001 en `specs/001-project-bug-audit/report.md` que el 100 % de las áreas mínimas tiene nivel `Completa`, `Parcial` o `No verificada` y al menos una verificación o limitación asociada; convertir cualquier área sin evidencia en limitación con `Limitation.needed_check` antes de pasar a US2.

**Checkpoint**: El mapa de cobertura está completo y es auditable de forma independiente.

---

## Phase 4: User Story 2 - Hallazgos confiables y reproducibles (Priority: P1)

**Goal**: Convertir los candidatos en hallazgos con evidencia propia, clasificación de confianza, deduplicación y redacción de datos sensibles.

**Independent Test**: Cada `F-NNN` de `specs/001-project-bug-audit/report.md` tiene todos los campos obligatorios de `contracts/audit-report.md`; todo `Confirmado` tiene reproducción y evidencia; no hay duplicados por causa raíz ni secretos sin redactar.

- [ ] T018 [US2] Triangular los hallazgos candidatos de `specs/001-project-bug-audit/report.md` y del mapa de cobertura de T016–T017: asignar `F-NNN` únicos, agrupar por causa raíz con `data-model.md` → `Finding.id`, `Finding.root_cause_key`, `Finding.duplicates`, y descartar lo que no sea un bug con nota en el informe.
- [ ] T019 [P] [US2] Reproducir de forma aislada los candidatos funcionales, de integridad, regresión o build usando perfiles temporales y las variables de aislamiento de `quickstart.md`; repetir al menos 3 veces los candidatos intermitentes o de carrera y registrar intentos y frecuencia en `Evidence.summary`; documentar para cada uno usando `specs/001-project-bug-audit/data-model.md` → `Finding.confidence`, `Finding.preconditions`, `Finding.repro_steps`, `Finding.expected`, `Finding.actual`, `Finding.evidence`, `Evidence.type`, `Evidence.summary`, `Evidence.reference`, `Evidence.redacted`; si no se sostiene, no marcar como confirmado; no editar producto y devolver la evidencia a T021.
- [ ] T020 [P] [US2] Revisar riesgos de seguridad directamente observables en `internal/`, `frontend/src/`, `build/android/`, `.github/workflows/`, `scripts/` y `docs/` (secretos o tokens expuestos, validación de entradas, permisos, logs y configuración) sin explotación destructiva ni acceso a terceros; clasificar candidatos con `Finding.category`, `Finding.severity`, `Finding.impact`, `Finding.remediation` y `Evidence.redacted` de `specs/001-project-bug-audit/data-model.md`; devolver resultados saneados a T021.
- [ ] T021 [US2] Redactar `## Hallazgos priorizados` en `specs/001-project-bug-audit/report.md` con un bloque por `F-NNN` que incluya todos los campos de `data-model.md` → `Finding.id`, `Finding.title`, `Finding.area_id`, `Finding.platform`, `Finding.category`, `Finding.severity`, `Finding.confidence`, `Finding.priority`, `Finding.preconditions`, `Finding.repro_steps`, `Finding.expected`, `Finding.actual`, `Finding.evidence`, `Finding.impact`, `Finding.remediation`, `Finding.root_cause_key`, `Finding.next_step`, `Finding.duplicates`, `Finding.stale`; calcular `Finding.priority` con la rúbrica de `research.md §3` y ordenar los bloques por `priority` (`P1` primero), desempatando por `severity` y `confidence`, respetando el esquema de `contracts/audit-report.md`.
- [ ] T022 [US2] Validar los hallazgos en `specs/001-project-bug-audit/report.md` contra `specs/001-project-bug-audit/contracts/audit-report.md`: IDs únicos, reglas de confianza (confirmado exige reproducción y evidencia), enums en español exigidos por el contrato (`Completa/Parcial/No verificada`, `escritorio|android|shared|release|docs`, `crítica|alta|media|baja`, `confirmado|probable|posible|no reproducible`, `Pasó|Falló|Omitido|Bloqueado`), coherencia de intentos/frecuencia con `Finding.confidence`, consolidación de duplicados, redacción de `Evidence.redacted`, vigencia declarada con `Finding.stale` y orden por `Finding.priority`; corregir desviaciones antes de US3.

**Checkpoint**: Todos los hallazgos son reproducibles, están clasificados con honestidad y cumplen el esquema.

---

## Phase 5: User Story 3 - Informe priorizado y sin efectos secundarios (Priority: P2)

**Goal**: Entregar un informe priorizado, legible y verificado como de solo lectura, con limitaciones y próximos pasos claros.

**Independent Test**: El informe contiene resumen ejecutivo con top 5 y acciones, limitaciones con verificación necesaria, próximos pasos por hallazgo, y el estado del repo/datos confirma que la auditoría no cambió producto ni releases.

- [ ] T023 [US3] Construir/actualizar `## Resumen ejecutivo` en `specs/001-project-bug-audit/report.md` con revisión base, fecha, alcance, conteos por `Finding.severity` y `Finding.confidence`, y los cinco hallazgos más graves por `Finding.priority`/`Finding.severity` con `Finding.title` y `Finding.next_step`; verificar que la acción recomendada se identifica en menos de 5 minutos (`AuditRun.summary`).
- [ ] T024 [US3] Completar `## Limitaciones` y `## Próximos pasos` en `specs/001-project-bug-audit/report.md`: toda cobertura `Parcial` o `No verificada` debe tener `Limitation.id`, `Limitation.area_id`, `Limitation.description`, `Limitation.reason`, `Limitation.needed_check`, `Limitation.impact_on_report`, y cada hallazgo debe terminar con `Finding.next_step` (`spec`, `plan`, `hotfix` o `monitor`).
- [ ] T025 [US3] Verificar y registrar las invariantes de solo lectura en `specs/001-project-bug-audit/report.md` según `quickstart.md`: `git diff --name-only` sobre producto debe estar vacío, el hash de la base local no debe cambiar, no debe haber artefactos de release nuevos y los temporales deben estar limpios; comparar `git rev-parse --short HEAD` con `AuditRun.baseline_revision` y, si difiere, marcar `Finding.stale=true` en los hallazgos no revalidados con el motivo; registrar el resultado con `VerificationRun.result`, `VerificationRun.preexisting`, `VerificationRun.notes` y pasar `AuditRun.status` a `validated`.
- [ ] T026 [US3] Revisar el cumplimiento final de `specs/001-project-bug-audit/contracts/audit-report.md` en `specs/001-project-bug-audit/report.md`, confirmar `AuditRun.report_path` y el enlace desde `specs/001-project-bug-audit/spec.md`; verificar informe en español, secciones en orden, todos los campos, vigencia declarada con `Finding.stale`, `Evidence.redacted` sin secretos y ausencia de cambios de producto; tras superar la revisión final, actualizar `data-model.md` → `AuditRun.status` de `validated` a `final`.

**Checkpoint**: El informe es legible, está priorizado y la auditoría demuestra que no tuvo efectos secundarios.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Validación final y cierre del entregable.

- [ ] T027 Ejecutar los escenarios de `specs/001-project-bug-audit/quickstart.md` (pasos 1–7) y registrar el resultado final en `specs/001-project-bug-audit/report.md`; corregir cualquier incumplimiento del contrato antes de cerrar.
- [ ] T028 Revisar de forma independiente `specs/001-project-bug-audit/report.md` contra `specs/001-project-bug-audit/spec.md` y `specs/001-project-bug-audit/plan.md` para detectar contradicciones, terminología inconsistente, afirmaciones sin evidencia, tareas de fix fuera de alcance o lenguaje ambiguo; devolver correcciones a T029.
- [ ] T029 Aplicar las correcciones de T028, dejar `specs/001-project-bug-audit/report.md` en estado final, confirmar `data-model.md` → `AuditRun.status = final` y que no quedan temporales ni cambios fuera de `specs/001-project-bug-audit/`, y cerrar el informe con el resumen de limitaciones y próximos pasos.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no tiene dependencias; T001 → T002 → T003.
- **Foundational (Phase 2)**: depende de Setup; T004 → T005 → T006 → T007 → T008. Bloquea las historias.
- **User Story 1 (Phase 3)**: depende de T008. T009–T015 son inspecciones paralelas; T016 depende de T009–T015; T017 depende de T016.
- **User Story 2 (Phase 4)**: depende de T017. T018 es la entrada; T019 y T020 pueden ejecutarse en paralelo; T021 depende de T019–T020; T022 depende de T021.
- **User Story 3 (Phase 5)**: depende de T022. T023 → T024 → T025 → T026.
- **Polish (Phase 6)**: depende de T026. T027 → T028 → T029.

### User Story Dependencies

- **US1 (P1)**: cobertura completa; no depende de US2/US3.
- **US2 (P1)**: depende de US1 porque necesita los candidatos y el mapa de cobertura.
- **US3 (P2)**: depende de US1 y US2 porque resume y valida el informe completo.

### Within Each User Story

- Primero se recolectan/verifican los datos; luego se redactan las secciones del informe; al final se valida el contrato antes de avanzar.
- Las tareas [P] no editan el mismo archivo ni dependen de resultados aún no producidos.
- No se modifica código de producto en ninguna fase; las correcciones de bugs quedan como `Finding.next_step`.

### Parallel Opportunities

- **US1**: T009, T010, T011, T012, T013, T014 y T015 pueden ejecutarse en paralelo porque inspeccionan árboles distintos y no editan el repo; sus resultados se consolidan en T016.
- **US2**: T019 (reproducción funcional/integridad/regresión/build) y T020 (riesgos de seguridad observables) pueden ejecutarse en paralelo después de T018; ambas devuelven evidencia saneada a T021.

---

## Parallel Example: User Story 1

```bash
# Lanzar en paralelo las inspecciones de solo lectura de US1:
Task: "T009 Auditar frontend/src y frontend/e2e"
Task: "T010 Auditar internal/media, internal/music, internal/ytaccount, internal/executil, platform*.go, main.go"
Task: "T011 Auditar internal/lyrics, internal/phonetics, internal/translator, internal/ai"
Task: "T012 Auditar internal/storage, secret, config, domain, app, brand, demo, about"
Task: "T013 Auditar build/android, platform_android.go, features/mobile y mobile.css"
Task: "T014 Auditar build, .github/workflows, scripts, cmd/stampversion y cmd/fetchytdlp"
Task: "T015 Auditar README, docs, pruebas Go y frontend"
```

## Parallel Example: User Story 2

```bash
# Después de T018, ejecutar en paralelo:
Task: "T019 Reproducir candidatos funcionales/integridad/regresión/build con perfiles aislados"
Task: "T020 Revisar riesgos de seguridad directamente observables sin explotación destructiva"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (Setup).
2. Completar Phase 2 (Foundational): línea base y mapa de cobertura inicial.
3. Completar Phase 3 (US1): mapa de cobertura completo y verificado.
4. **STOP y VALIDAR**: comprobar SC-001 y las áreas FR-001 antes de continuar.
5. Continuar con US2 y US3 para entregar el informe completo.

### Incremental Delivery

1. Setup + Foundational → esqueleto del informe y línea base automatizada.
2. US1 → mapa de cobertura completo y limitaciones identificadas.
3. US2 → hallazgos reproducibles, deduplicados y clasificados.
4. US3 → resumen priorizado, verificación read-only y enlace final.
5. Polish → quickstart completo y revisión independiente.

### Parallel Team Strategy

1. Un responsable completa Setup + Foundational.
2. Tras T008, repartir las inspecciones T009–T015 entre varios revisores.
3. Un responsable integra T016–T017; luego T019 y T020 en paralelo y T021–T022 integran.
4. Un responsable cierra US3 y Polish; la revisión T028 debe hacerla alguien distinto de quien redactó el informe si es posible.

---

## Notes

- [P] = no edita el mismo archivo y no depende de una tarea incompleta.
- [Story] = trazabilidad con `spec.md`.
- Cada tarea de auditoría es de solo lectura; el único archivo de producto que se crea/edita es `specs/001-project-bug-audit/report.md` (y el enlace en `spec.md`).
- Las citas `Entity.field` se refieren a `specs/001-project-bug-audit/data-model.md`; no duplicar reglas ya definidas allí.
- No se implementan correcciones de bugs en esta feature: cada uno queda con `Finding.next_step`.
- Evitar afirmaciones sin evidencia, duplicados por causa raíz y cualquier dato sensible sin `[REDACTED]`.
