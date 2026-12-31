# Phase 1 Data Model: Corrección de los bugs encontrados

**Feature**: `002-fix-audit-findings` | **Date**: 2026-12-31

Modelo lógico de trazabilidad y de los estados en memoria que tocan las
correcciones. No define tablas ni migraciones de SQLite: la base local no cambia.

## Entidades

### AuditFix (Corrección de hallazgo)

Unidad de trabajo que resuelve un hallazgo de la auditoría.

| Campo | Tipo | Reglas |
|---|---|---|
| `finding_id` | texto | `F-001`…`F-008`; único y trazable al informe de auditoría. |
| `title` | texto | Título breve en español. |
| `requirement_refs` | lista | Debe incluir al menos un `FR-###` de `spec.md`; puede incluir `SC-###`. |
| `gap_type` | enum | `missing` \| `partial` \| `contradicts` \| `unrequested`; en esta feature todos los hallazgos son defectos existentes (`contradicts` o `partial`). |
| `status` | enum | `pending` → `implemented` → `verified`; no se marca `verified` sin evidencia de regresión. |
| `regression_case_ids` | lista | Al menos uno para cada `finding_id`. |
| `limitation_id` | texto o vacío | Obligatorio para F-006/F-007 si no se prueba en dispositivo. |

**Validaciones**:
- Debe existir exactamente un `AuditFix` por cada F-001…F-008 (8 en total).
- `status=verified` exige al menos un `RegressionCase` con evidencia `passed` o
  una limitación explícita para la parte no ejecutable.

### RegressionCase (Caso de regresión)

Prueba o verificación que demuestra que el hallazgo quedó corregido.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | `RC-001`, `RC-002`, … único. |
| `finding_id` | referencia | Debe existir en `AuditFix`. |
| `layer` | enum | `unit` \| `contract` \| `integration` \| `e2e` \| `static` \| `device`. |
| `given` / `when` / `then` | texto | Escenario observable; `then` debe ser medible. |
| `command` | texto | Comando reproducible o descripción de la verificación manual. |
| `result` | enum | `pending` \| `passed` \| `failed` \| `blocked`. |
| `evidence` | texto | Salida resumida, archivo:línea o referencia; saneada. |

**Reglas**:
- F-001, F-002, F-003 y F-004 requieren al menos un caso `unit` o `contract`
  ejecutable en Go/Vitest.
- F-005 requiere verificación `static` del workflow y ejecución local de
  `go test . -count=1`; la ejecución real en CI se comprueba en el PR/push.
- F-006 y F-007 requieren `static`/compilación Android y, si hay dispositivo,
  `device`; si no, `result=blocked` y `limitation_id` en `AuditFix`.

### SearchRequestState (Estado de búsqueda)

Estado en memoria del store para resolver F-001.

| Campo | Tipo | Reglas |
|---|---|---|
| `request_seq` | entero | Se incrementa antes de cada búsqueda; nunca decrece. |
| `active_seq` | entero | Último `request_seq` que puede escribir en el store. |
| `query` | texto | Última consulta mostrada (`searchQuery`). |
| `result` | objeto o nulo | Resultado de la última consulta vigente. |
| `searching` | booleano | Verdadero solo si la consulta vigente está pendiente. |
| `error` | texto o nulo | Error de la consulta vigente; un error obsoleto se descarta. |

**Transiciones**:
- `search(q)` incrementa `request_seq`, fija `active_seq`, pone `query=q` y
  `searching=true`.
- Al resolver una promesa: si `seq != active_seq`, no se escribe nada (ni éxito
  ni error).
- `clearSearch()` invalida la secuencia activa y limpia `query`, `result` y
  `searching`.

### PlaybackAvailability (Disponibilidad de reproducción)

Regla de decisión para F-003; se calcula en el backend, no se persiste.

| Campo | Tipo | Reglas |
|---|---|---|
| `track_kind` | enum | `local` \| `demo` \| `ytmusic` \| `other`. |
| `online_enabled` | booleano | Bandera de configuración `Features.YouTubeMusic`. |
| `resolver_available` | booleano | `streamer.Playable()` (o nil → falso). |
| `playable` | booleano | `true` para pista local/demo reproducible; para `ytmusic`, solo si `online_enabled && resolver_available`; `false` si `ProviderID` vacío/`na:`. |
| `audio_url` | texto | No vacío solo si `playable=true`; mismo formato que `Track()`/`Search()`. |

**Regla**: `PlayShelfItem`, `OpenCollection` y `trackDTO` deben usar la misma
función de decisión; no puede haber dos definiciones distintas de «reproducible».

### ToastState (Aviso temporal)

Estado en memoria para F-002.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | entero | Único por aviso; asignado al emitir. |
| `kind` | enum | `ok` \| `error` \| `info`. |
| `message` | texto | Mensaje visible. |
| `timer` | referencia | Temporizador de 5200 ms asociado a ese `id`; se cancela al emitir otro aviso o cerrar. |

**Regla**: el callback de vencimiento solo limpia si el `toast.id` actual es
igual al `id` local capturado; un temporizador viejo nunca limpia un aviso nuevo.

### PlaylistHostRule (Regla de host de playlist)

Regla de validación para F-004.

| Campo | Tipo | Reglas |
|---|---|---|
| `scheme` | enum | Solo `http` o `https`. |
| `host` | texto | `youtube.com`, `youtu.be` o subdominio que termine en `.youtube.com` (comparación en minúsculas, sin punto final). |
| `list_id` | texto | Parámetro `list` no vacío o identificador corto que cumpla `playlistIDRe`. |

**Regla**: cualquier host que no sea igual a `youtube.com`/`youtu.be` ni termine
en `.youtube.com` se rechaza; `youtube.com.evil.test` y `notyoutube.com` no pasan.

### AndroidFilePickerResult (Resultado del selector Android)

Resultado del selector para F-007.

| Campo | Tipo | Reglas |
|---|---|---|
| `source` | enum | `primary` \| `fallback`. |
| `scheme` | texto | Solo `content` es válido; `file`, `null` u otro se rechazan. |
| `uris` | lista | Lista vacía o nula si todas las entradas son inválidas; nunca se entrega una URI inválida al callback. |

**Regla**: tanto `ClipData`/`getData` como `FileChooserParams.parseResult` pasan
por el mismo filtro `isFileChooserUriSafe`.

### AndroidNotificationPermission (Permiso Android)

Estado en memoria de `WailsBridge` para F-006.

| Campo | Tipo | Reglas |
|---|---|---|
| `sdk_int` | entero | La solicitud solo aplica en API 33+. |
| `granted` | booleano | Comprobado antes de solicitar. |
| `requested_this_session` | booleano | `false` al crear la instancia; pasa a `true` antes de `requestPermissions`; no vuelve a `false` en la misma instancia. |
| `playback_active` | booleano | Solo se solicita al iniciar/estar en reproducción, no en `stopped`/pausa inicial sin reproducción. |

**Regla**: el número de solicitudes por instancia de `WailsBridge` es como máximo
1; una nueva sesión/actividad parte de `false` y puede solicitar de nuevo si el
permiso sigue sin concederse.

### ProviderCopyState (Texto de disponibilidad)

Estado de copy para F-008.

| Campo | Tipo | Reglas |
|---|---|---|
| `catalog_enabled` | booleano | Bandera de YouTube Music. |
| `playback_available` | booleano | Misma condición que `PlaybackAvailability` para YT Music. |
| `state_text` | texto | Desactivado: invita a activar catálogo; activo+disponible: indica búsqueda y reproducción en línea; activo+no disponible: explica que la reproducción en línea no está disponible. |
| `import_notice` | texto | Debe ser coherente con `playback_available`; nunca afirma que la reproducción queda solo en la app oficial cuando está disponible. |

## Relaciones

```text
AuditFix 1──* RegressionCase 1──* Evidence (referencia textual)
AuditFix 0..1──Limitation (solo F-006/F-007 sin dispositivo)
SearchRequestState, PlaybackAvailability, ToastState,
PlaylistHostRule, AndroidFilePickerResult,
AndroidNotificationPermission, ProviderCopyState
son estados/reglas de comportamiento, no datos persistidos.
```

## Reglas de salida

- Los ocho `AuditFix` deben quedar en `verified` al cerrar la feature.
- Cada `RegressionCase` debe tener comando reproducible y resultado `passed`
  (o `blocked` con limitación para dispositivo Android).
- No se modifica el esquema SQLite ni se añaden tablas/columnas.
- Toda evidencia se reporta saneada; no se incluyen rutas de usuario ni secretos.
