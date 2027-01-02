# Spec Kit en STEFANI

STEFANI usa [Spec Kit](https://github.com/github/spec-kit) (`specify` 1.5.1)
para trabajar features, bugs e ideas con especificaciones antes de tocar código.
La integración está instalada en el repo y lista para usarse desde Hermes.

## Qué quedó instalado

- `.specify/`: plantillas, memoria, scripts Python y manifiestos de integración.
  - `.specify/memory/constitution.md`: constitución del proyecto (v1.0.0).
  - `.specify/templates/`: plantillas de `spec`, `plan`, `tasks`, `checklist` y
    `constitution`.
  - `.specify/scripts/python/`: `create_new_feature.py`, `setup_plan.py`,
    `setup_tasks.py`, `check_prerequisites.py`, `resolve_template.py`.
  - `.specify/integration.json`: integración `hermes` con scripts `py`.
  - `.specify/extensions/bug/` y `.specify/extensions/assess/`: extensiones
    `bug` (v1.0.2) y `assess` (v1.0.3).
- Las skills `speckit-*` viven en el perfil de Hermes
  (`profiles/hacker-ai/skills/speckit/`); se invocan por nombre, porque Hermes
  no tiene slash commands.
- `.specify/feature.json` es estado local de la feature activa y está ignorado
  por git; no se commitea.

## Inicio rápido

El flujo normal es una skill por turno. El texto después del nombre de la skill
es el argumento:

```text
speckit-specify: <qué se quiere y por qué, sin elegir stack>
speckit-plan: <stack y decisiones, reutilizando la arquitectura existente>
speckit-tasks
speckit-implement
speckit-converge
```

Flujo completo, con pasos opcionales:

| Paso | Skill | Artefacto |
|---|---|---|
| 0 | `speckit-constitution` (solo para enmendar) | `.specify/memory/constitution.md` |
| 1 | `speckit-specify: ...` | `specs/NNN-<slug>/spec.md` y `checklists/requirements.md` |
| 2 | `speckit-clarify` (opcional) | edita `spec.md` |
| 3 | `speckit-plan: ...` | `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` |
| 4 | `speckit-checklist: <dominio>` (opcional) | `specs/NNN-<slug>/checklists/<dominio>.md` |
| 5 | `speckit-tasks` | `specs/NNN-<slug>/tasks.md` |
| 6 | `speckit-analyze` (opcional) | reporte de consistencia |
| 7 | `speckit-implement` | código y tareas `[x]` |
| 8 | `speckit-converge` | tareas restantes o `Converged` |

Para un cambio existente, `spec.md` describe solo el cambio acotado; no es una
spec retroactiva de toda la app. El plan debe indicar cómo se reutiliza la
arquitectura y qué efecto tiene el cambio en escritorio y Android.

## Bugs e ideas

```text
speckit-bug-assess: "<reporte o URL>" slug=<slug>
speckit-bug-fix slug=<slug>
speckit-bug-test slug=<slug>
```

Los reportes quedan en `.specify/bugs/<slug>/` (`assessment.md`, `fix.md`,
`test.md`; el marcador final es `verified`, `partial` o `failed`).

Las ideas nuevas usan el flujo de evaluación:

```text
speckit-assess-intake "<idea>" slug=<slug>
speckit-assess-research
speckit-assess-define
speckit-assess-shape
speckit-assess-decide
```

Los artefactos quedan en `.specify/assessments/<slug>/` (`intake.md`,
`research.md`, `problem.md`, `concept.md`, `decision.md`). Un veredicto `go`
entrega el handoff a `speckit-specify`; `kill` cierra la idea.

## Scripts y verificación

Ejecutar siempre desde la raíz del repo:

```bash
python3 .specify/scripts/python/check_prerequisites.py --json
python3 .specify/scripts/python/create_new_feature.py --json "<título>"
python3 .specify/scripts/python/setup_plan.py --json
python3 .specify/scripts/python/setup_tasks.py --json
```

`check_prerequisites.py --json` devuelve `FEATURE_DIR` y `AVAILABLE_DOCS`; el
script falla de forma esperada si aún no hay feature activa. El andamiaje se
probó en un proyecto temporal con `create_new_feature.py` → `setup_plan.py` →
`check_prerequisites.py`.

Si alguna vez hay que reinstalar el andamiaje en este repo:

```bash
specify init --here --integration hermes --script py --non-interactive --force
specify extension add bug
specify extension add assess
```

`--script py` es obligatorio en este host: los scripts bash de Spec Kit pasan
rutas MSYS a Python nativo y fallan con el `MSYS_NO_PATHCONV=1` de Hermes.
Revisar `git status` después de reinstalar: solo deben aparecer cambios bajo
`.specify/` (más los archivos de documentación que se editen a propósito).

## Constitución y reglas del proyecto

`.specify/memory/constitution.md` es la fuente de verdad para cualquier
`/speckit-plan` o `/speckit-tasks`. Resume las reglas reales de STEFANI:

- local-first, SQLite con migraciones versionadas, secretos solo en el almacén
  del sistema, sin telemetría ni descarga de audio de terceros;
- escritorio primero y Android aislado por `isAndroidPlatform()`, build tags
  `//go:build android` y CSS `.mobile-shell`;
- Go + Wails 3 + React 19/TypeScript/Tailwind 4 + SQLite + Bun, sin
  dependencias nuevas sin justificar;
- pruebas proporcionales con Go, Bun test (APIs de Vitest), TypeScript, Playwright y validación
  real en dispositivo/TinyDroid cuando aplique;
- una sola versión de release (`v1.0.N`) sellada por `cmd/stampversion` y assets
  publicados solo para Windows, Microsoft Store y Android;
- UI y documentación de producto en español, mobile-first y con los tokens del
  design system.

Cualquier enmienda a la constitución se hace en el archivo, con bump de versión
SemVer y registro en `docs/DECISIONS.md` si afecta arquitectura, release o
plataforma.
