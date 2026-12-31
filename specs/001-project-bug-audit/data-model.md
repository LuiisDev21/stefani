# Phase 1 Data Model: Auditoría integral de bugs

**Feature**: `001-project-bug-audit` | **Date**: 2026-12-31

Modelo lógico del entregable de la auditoría. No define tablas de base de datos
ni cambios de persistencia de la app: todos los datos viven en el informe
Markdown de la feature y en la memoria de trabajo durante la revisión.

## Entidades

### AuditRun (Auditoría)

Ejecución acotada de la revisión sobre una revisión del repositorio.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | Slug corto, p. ej. `2026-12-31-project-bug-audit`. |
| `date` | fecha ISO | Fecha de ejecución (`YYYY-MM-DD`). |
| `baseline_revision` | texto | Hash corto de `main` al iniciar; obligatorio. |
| `scope` | lista de `CoverageArea` | Debe incluir todas las áreas de FR-001. |
| `status` | enum | Tokens internos `draft` → `validated` → `final`; solo una transición hacia adelante; el informe entregado debe quedar en `final`. |
| `report_path` | ruta | `specs/001-project-bug-audit/report.md`. |
| `summary` | texto | Resumen ejecutivo en español; máximo 10 hallazgos top. |

**Validaciones**:
- No puede pasar a `validated` mientras exista un `CoverageArea` sin nivel, un
  `Finding` sin campos obligatorios o una `Limitation` sin prueba necesaria.
- No puede pasar a `final` hasta superar la revisión final contra
  `contracts/audit-report.md`; el informe entregado debe quedar en `final`.
- `baseline_revision` debe corresponder a la rama principal registrada al
  iniciar; si el árbol cambió, se anota en `summary` y en las limitaciones, y
  se marcan como `Finding.stale` los hallazgos no revalidados.

### CoverageArea (Área de cobertura)

Superficie o módulo del producto/repositorio revisado.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | `COV-01`, `COV-02`, … único. |
| `name` | texto | Nombre legible en español. |
| `paths` | lista de rutas | Rutas o globs representativos del repo. |
| `level` | enum | `Completa` \| `Parcial` \| `No verificada`. |
| `checks` | lista de texto | Verificaciones realizadas o `VerificationRun` asociados. |
| `finding_ids` | lista de texto | IDs de hallazgos del área; puede estar vacía si no hay hallazgos. |
| `limitation_ids` | lista de texto | IDs de limitaciones del área; puede estar vacía. |

**Reglas**:
- `level=No verificada` exige al menos una `Limitation` asociada.
- `level=Parcial` exige indicar qué quedó fuera en la limitación o en `checks`.
- `level=Completa` no puede tener `limitation_ids` abiertas sobre la misma
  superficie.
- Áreas mínimas (FR-001): escritorio/UI, reproducción y medios, letras e IA
  (si aplica), biblioteca/playlists, persistencia/privacidad, Android (nativa +
  puente + Gradle), build/release/CI, documentación y pruebas.

### Finding (Hallazgo)

Bug funcional, regresión, problema de integridad o riesgo de seguridad
directamente observable.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | `F-001`, `F-002`, … único, asignado al confirmar o registrar el hallazgo. |
| `title` | texto | Conciso y específico; no usar adjetivos vagos. |
| `area_id` | referencia | Debe existir en `CoverageArea`. |
| `platform` | enum | `escritorio` \| `android` \| `shared` \| `release` \| `docs`; uno o varios separados por coma si aplica. |
| `category` | enum | `funcional` \| `seguridad` \| `integridad` \| `regresión` \| `build` \| `documentación`. |
| `severity` | enum | `crítica` \| `alta` \| `media` \| `baja`. |
| `confidence` | enum | `confirmado` \| `probable` \| `posible` \| `no reproducible`. |
| `priority` | enum | `P1` \| `P2` \| `P3` \| `P4` \| `P5`; calculada con la rúbrica de `research.md §3` (impacto, probabilidad, facilidad de reproducción/explotación y esfuerzo de remediación); `P1` es la más urgente. |
| `preconditions` | texto | Entorno, datos y estado necesarios. |
| `repro_steps` | lista ordenada | Pasos mínimos reproducibles. |
| `expected` | texto | Comportamiento esperado según spec, contrato, documentación o estándar. |
| `actual` | texto | Comportamiento observado. |
| `evidence` | lista de `Evidence` | Al menos una para `confirmado` y `probable`; vacía solo si `posible`/`no reproducible` con explicación. |
| `impact` | texto | Consecuencia concreta para el usuario o el sistema. |
| `remediation` | texto | Sugerencia accionable; no obliga a implementarla en esta feature. |
| `root_cause_key` | texto | Normalizado para deduplicar (p. ej. `android/media-command-json`). |
| `next_step` | texto | `spec`, `plan`, `hotfix` o `monitor`. |
| `duplicates` | lista de IDs | Referencias a reportes fusionados; no crea hallazgos nuevos. |
| `stale` | booleano | `false` por defecto; `true` si `HEAD` cambió respecto a `AuditRun.baseline_revision` y el hallazgo no se revalidó; se indica en el informe. |

**Reglas de validación**:
- `confidence=confirmado` exige `repro_steps` completos, `evidence` no vacía y una
  reproducción que falle tal como se describe.
- `confidence=probable` exige evidencia suficiente y explica qué falta para
  confirmarlo; los estados `posible` y `no reproducible` no pueden presentarse
  como bugs confirmados.
- En fallos intermitentes o condiciones de carrera, `Finding.evidence` y
  `Evidence.summary` registran los intentos realizados y la frecuencia
  observada; si no se sostiene tras varios intentos, no se marca `confirmado`.
- `confidence=confirmado` y `severity=crítica` se revisan dos veces antes de la
  entrega final.
- Si `HEAD` actual difiere de `AuditRun.baseline_revision`, se comparan los
  hallazgos afectados, se marca `Finding.stale=true` en los no revalidados y se
  indica en el resumen y las limitaciones.
- Dos hallazgos con el mismo `root_cause_key` se fusionan en el de menor `id`;
  las ubicaciones adicionales van en `duplicates`/evidencia.
- `category=seguridad` con `severity=crítica` o `alta` debe redactar cualquier
  valor sensible y no incluir pasos de explotación destructivos.
- El orden de `## Hallazgos priorizados` se determina por `priority` (`P1`
  primero), desempatando por `severity` y `confidence`; los `confirmado` de
  mayor impacto van primero.
- Todos los campos son obligatorios salvo `duplicates`; `category`, `platform`
  y severidad deben ser valores del enum en español definido en este modelo.

### Limitation (Limitación)

Caso que no pudo verificarse en el entorno de ejecución.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | `L-001`, `L-002`, … único. |
| `area_id` | referencia | Obligatoria; debe existir en `CoverageArea`. |
| `description` | texto | Qué no se pudo verificar. |
| `reason` | texto | Motivo concreto (sin dispositivo, sin cuenta, sin SDK, tiempo, etc.). |
| `needed_check` | texto | Verificación necesaria para cerrarla (FR-008/SC-008). |
| `impact_on_report` | texto | Cómo limita la conclusión del informe. |

### VerificationRun (Ejecución de verificación)

Registro de una suite, comando o prueba manual ejecutada.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | `V-001`, `V-002`, … único. |
| `command` | texto | Comando reproducible o descripción de la prueba manual. |
| `scope` | texto | Área/módulo que cubre. |
| `result` | enum | `Pasó` \| `Falló` \| `Omitido` \| `Bloqueado`. |
| `preexisting` | booleano | `true` si el fallo ya existía en la línea base y se separa de los bugs nuevos. |
| `notes` | texto | Salida resumida y saneada; nunca log crudo con secretos. |

### Evidence (Evidencia)

Prueba que sustenta un hallazgo.

| Campo | Tipo | Reglas |
|---|---|---|
| `type` | enum | `salida_comando` \| `traza_prueba` \| `log` \| `captura` \| `observacion_manual` \| `referencia_estatica`. |
| `summary` | texto | Qué demuestra; sin datos sensibles. |
| `reference` | texto | Comando, archivo:línea o ruta local de la evidencia; si es sensible, se redacta. |
| `redacted` | booleano | `true` si se eliminaron secretos, cookies, correos o rutas de usuario. |

## Relaciones

```text
AuditRun 1──* CoverageArea 1──* Finding 1──* Evidence
                       │            └──* Finding (duplicates / root_cause_key)
                       └──* Limitation
AuditRun 1──* VerificationRun
```

- Un `Finding` pertenece a un `CoverageArea` principal; sus ubicaciones
  secundarias se listan en la evidencia.
- Un `VerificationRun` puede alimentar cero o más `Finding`/`CoverageArea`.
- Una `Limitation` pertenece a un `CoverageArea`.
- Los informes finales ordenan los `Finding` por `priority` (`P1` primero),
  desempatando por `severity` y `confidence`; los `confirmado` de mayor impacto
  van primero.

## Estados de un hallazgo

```text
posible ──(más evidencia)──▶ probable ──(reproducción propia)──▶ confirmado
    │                              │                                  │
    └──(no se reproduce)──▶ no reproducible ◀──────────────────────────┘
```

- `confirmado` puede bajar a `probable` o `no reproducible` si una reproducción
  posterior no se sostiene; en ese caso se actualiza el informe y se registra el
  motivo.
- Un hallazgo confirmado no se elimina al corregirse en otra iteración: en esta
  auditoría solo se documenta y se recomienda el siguiente paso.

## Reglas de salida del informe

- IDs de hallazgos, áreas, limitaciones y verificaciones son únicos.
- El resumen ejecutivo lista como máximo los cinco hallazgos de mayor `priority`
  y su acción recomendada.
- Las tablas y secciones siguen el contrato `contracts/audit-report.md`.
- Ningún campo contiene credenciales, tokens, cookies, correos ni rutas
  personales sin redactar; los valores sensibles se reemplazan por
  `[REDACTED]`.
