# Phase 0 Research: Auditoría integral de bugs

**Feature**: `001-project-bug-audit` | **Date**: 2026-12-31

Todas las incógnitas del contexto técnico quedaron resueltas con las reglas de
la constitución, la spec clarificada y las herramientas ya presentes en el
repositorio. No queda ningún `NEEDS CLARIFICATION`.

## 1. Método de auditoría

- **Decision**: auditoría por capas: (a) línea base automatizada con las suites
  existentes, (b) revisión estática dirigida de cada superficie del repo,
  (c) reproducción acotada de cada candidato a bug con evidencia propia y
  (d) consolidación, clasificación y priorización en el informe.
- **Rationale**: una sola capa no alcanza. Las suites pueden pasar y aun así
  dejar flujos rotos; la revisión estática encuentra condiciones que las pruebas
  no cubren; la reproducción separa bugs reales de falsos positivos.
- **Alternatives considered**:
  - Solo ejecutar escáneres y tests: rechazado porque la spec exige evidencia
    propia y prohibe presentar hits sin reproducir como confirmados.
  - Solo lectura de código: rechazado porque no verifica comportamiento real ni
    permite afirmar que un hallazgo es reproducible.
  - Pentest formal: fuera de alcance según la clarificación aceptada; los
    riesgos de seguridad observables se reportan con la misma disciplina que
    los bugs funcionales, sin explotación destructiva.

## 2. Ubicación y formato del entregable

- **Decision**: un informe Markdown en
  `specs/001-project-bug-audit/report.md`, siguiendo el contrato
  `contracts/audit-report.md`; la spec lo enlaza al finalizar la auditoría.
- **Rationale**: la spec pide que el informe se guarde en el repositorio como
  documentación; la carpeta de la feature mantiene spec, plan, tareas e informe
  juntos y evita ensuciar la documentación de producto.
- **Alternatives considered**:
  - Issues de GitHub: requieren red/cuenta y no dejan un documento único
    versionado junto a la spec.
  - `docs/AUDIT.md`: mezcla un entregable de una feature con la documentación
    permanente del producto.
  - JSON como formato principal: menos legible para el responsable; el contrato
    Markdown permite validar estructura sin añadir tooling.

## 3. Severidad, confianza y priorización

- **Decision**: usar cuatro niveles de severidad (`crítica`, `alta`, `media`,
  `baja`), cuatro de confianza (`confirmado`, `probable`, `posible`,
  `no reproducible`) y un campo `Finding.priority` en escala `P1`–`P5`
  calculado combinando impacto, probabilidad, facilidad de
  reproducción/explotación y esfuerzo de remediación. Rúbrica: `P1` = crítico
  confirmado o bloqueo sistémico; `P2` = alto confirmado o crítico probable;
  `P3` = medio confirmado o alto probable/posible; `P4` = bajo confirmado o
  medio posible/no reproducible; `P5` = cosmético/documentación o posible de
  bajo impacto. El orden desempata por severidad, confianza y esfuerzo de
  remediación. Los hallazgos de seguridad usan exactamente la misma escala y
  campos.
- **Rationale**: la constitución exige priorizar por impacto, probabilidad,
  explotabilidad y facilidad de remediación, y la spec exige una clasificación
  explícita de confianza. Una escala única evita dos criterios distintos para
  bugs funcionales y de seguridad.
- **Alternatives considered**:
  - CVSS como único criterio: no aplica bien a bugs de UI, documentación o
    build; se puede mencionar como referencia en seguridad, pero no reemplaza
    la priorización de producto.
  - Solo «alto/medio/bajo» sin confianza: no cumple FR-004/FR-005.

## 4. Herramientas y línea base

- **Decision**: usar exclusivamente lo instalado en el repo/host: `go vet`,
  suites Go, `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm exec playwright test`,
  revisión de Gradle/Java/Taskfiles y búsqueda de texto con las herramientas del
  entorno. No se añaden dependencias, escáneres externos ni servicios.
- **Rationale**: la constitución prohíbe dependencias nuevas sin justificar y la
  spec exige no modificar el producto; las suites actuales ya cubren backend,
  frontend y E2E. Las herramientas de búsqueda y `git` alcanzan para revisar
  workflows, documentación, secretos evidentes y contratos.
- **Alternatives considered**:
  - Añadir SAST/SCA (Semgrep, Snyk, gitleaks) o `govulncheck`: implicaría
    instalar y/o configurar herramientas y en algunos casos red/credenciales;
    además la clarificación acota seguridad a riesgos observables, no a un
    escaneo de vulnerabilidades de dependencias.
  - Ejecutar `go test -race` de forma obligatoria: en Windows puede requerir
    CGO/compilador no garantizado; se puede intentar como verificación extra si
    el entorno lo permite, sin convertirlo en puerta bloqueante.

## 5. Límites del entorno y casos no verificables

- **Decision**: si no hay dispositivo Android real, cuenta de proveedor externo
  ni instalación firmada de Microsoft Store, esos casos se registran como
  limitaciones con la prueba necesaria. TinyDroid/emulador local y las suites de
  escritorio son las verificaciones preferentes; el APK se puede compilar solo
  si el SDK/NDK local está disponible y sin publicar artefactos.
- **Rationale**: la spec FR-008/FR-015 prohíbe afirmar cobertura total o simular
  resultados; la constitución exige distinguir lo verificado de lo pendiente.
- **Alternatives considered**:
  - Omitir superficies no verificables: dejaría el mapa de cobertura incompleto.
  - Simular una instalación o una cuenta: violaría la regla de evidencia real.

## 6. Solo lectura, aislamiento y sanitización

- **Decision**: ejecutar pruebas con perfiles temporales y las variables de
  aislamiento existentes (`STEFANI_HOME`, `STEFANI_DISABLE_ONLINE=1`,
  `STEFANI_DISABLE_AI=1`, `STEFANI_DISABLE_UPDATES=1`); limpiar el directorio
  temporal de Playwright antes/después; no escribir en la base del usuario ni en
  `config.json`. Redactar secretos, cookies, tokens, correos y rutas de usuario
  como `[REDACTED]` en el informe.
- **Rationale**: cumple FR-009, FR-012 y FR-013, y la constitución de privacidad
  local-first. El repo ya tiene patrones de prueba aislada y el E2E de Playwright
  usa un directorio temporal que puede quedar sucio entre corridas.
- **Alternatives considered**:
  - Usar la base real del usuario para reproducir: riesgo de corrupción y
    exposición de datos; rechazado.
  - Copiar logs crudos al informe: puede filtrar tokens o rutas personales;
    rechazado frente a resúmenes sanitizados con referencia al archivo local.

## 7. Cobertura, deduplicación y trazabilidad

- **Decision**: matriz de cobertura con las áreas mínimas de FR-001 (escritorio,
  Android, núcleo compartido, persistencia/privacidad, build/release,
  documentación, pruebas) más las subáreas reales del repo; cada hallazgo tiene
  ID `F-NNN`, causa raíz y ubicaciones; los duplicados se consolidan bajo el
  hallazgo de menor ID. La revisión base se registra con el hash corto de
  `main` al iniciar.
- **Rationale**: permite verificar el 100 % de cobertura (SC-001), evitar
  duplicados (SC-004) y detectar si el repo cambió durante la auditoría (FR-010).
- **Alternatives considered**:
  - Lista plana de bugs sin mapa: no demuestra cobertura ni limitaciones.
  - Un hallazgo por archivo: multiplica duplicados de una misma causa raíz.

## 8. Validación del entregable

- **Decision**: validar el informe contra `contracts/audit-report.md` y los
  escenarios de `quickstart.md`: secciones obligatorias, campos por hallazgo,
  reproducibilidad de confirmados, orden de prioridad, separación de fallos
  previos de tests, limitaciones con prueba necesaria, redacción de secretos y
  ausencia de cambios de producto.
- **Rationale**: la spec tiene criterios medibles (SC-001 a SC-009) y la
  constitución exige revisar que no haya afirmaciones sin evidencia.
- **Alternatives considered**:
  - Revisión informal sin checklist: difícil de verificar que se cumplieron
    todos los campos y reglas de read-only/sanitización.
