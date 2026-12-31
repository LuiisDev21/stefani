# Data Model: Descargas offline

## Resumen

La feature añade dos tablas a la base SQLite local (`user_version` 5 → 6) y reutiliza `tracks.audio_path` para que una descarga completada se comporte como una pista local ante el reproductor existente. Los archivos viven fuera de SQLite; la base guarda su ruta y su estado.

## Entidades

### `download_batches`

Representa una solicitud de descarga de una canción, un álbum, una lista o una selección.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | TEXT PK | Identificador aleatorio o estable generado por la app. |
| `title` | TEXT NOT NULL | Título visible del lote (título de la canción, álbum o lista). |
| `kind` | TEXT NOT NULL | `song`, `album`, `playlist` o `selection`. |
| `created_at` | INTEGER NOT NULL | Unix milisegundos. |

### `downloads`

Representa el estado de descarga de una pista y, cuando está completada, su archivo local.

| Campo | Tipo | Reglas |
|---|---|---|
| `track_id` | TEXT PK, FK → `tracks(id)` | Una fila por pista; la pista conserva su identidad de proveedor. |
| `batch_id` | TEXT NULL, FK → `download_batches(id)` | Nulo para descargas individuales sin lote explícito. |
| `status` | TEXT NOT NULL | `queued`, `downloading`, `paused`, `failed`, `completed` o `missing`. |
| `progress_bytes` | INTEGER NOT NULL DEFAULT 0 | 0 ≤ progreso ≤ `total_bytes` cuando `total_bytes` > 0. |
| `total_bytes` | INTEGER NOT NULL DEFAULT 0 | 0 si la fuente no declara tamaño. |
| `file_path` | TEXT NOT NULL DEFAULT '' | Ruta final del audio; solo no vacía cuando `status = completed` o `missing`. |
| `format` | TEXT NOT NULL DEFAULT '' | Extensión normalizada (`m4a`, `webm`, `ogg`, `opus`, `mp3`, etc.). |
| `size_bytes` | INTEGER NOT NULL DEFAULT 0 | Tamaño real del archivo completado. |
| `artwork_path` | TEXT NOT NULL DEFAULT '' | Ruta lateral de la portada, si se pudo guardar. |
| `error` | TEXT NOT NULL DEFAULT '' | Mensaje saneado para el usuario; vacío si no hay error. |
| `attempts` | INTEGER NOT NULL DEFAULT 0 | Número de intentos realizados. |
| `created_at` | INTEGER NOT NULL | Unix milisegundos. |
| `updated_at` | INTEGER NOT NULL | Unix milisegundos. |
| `completed_at` | INTEGER NOT NULL DEFAULT 0 | Unix milisegundos; 0 si no está completada. |

Índices: `(status)` para reanudar/consultar la cola y `(batch_id)` para el progreso de un lote.

### Vistas derivadas (no tablas)

- **Descarga activa**: fila con estado `queued`, `downloading` o `paused`.
- **Descarga completada**: fila con estado `completed` y archivo existente; `tracks.audio_path` apunta a `file_path`.
- **Descarga perdida**: fila `missing` cuando el archivo ya no existe o su tamaño no coincide; la pista deja de estar disponible sin conexión.
- **Resumen**: total de filas completadas, bytes ocupados, cantidad activa, cantidad fallida, espacio libre de la raíz (`freeBytes`) y aviso `lowSpace` cuando el espacio libre está por debajo del umbral.

## Estados y transiciones

```text
queued ──► downloading ──► completed
  │            │  │
  │            │  ├──► paused ──► queued / downloading
  │            │  └──► failed ──► queued (reintento)
  ├────────────┴──────────────► cancelled (terminal; se elimina el parcial y la fila)
  └───────────────────────────► failed
completed ──► missing ──► queued (reintento) / deleted
missing / failed / completed ──► deleted (se borra archivo, portada y fila; se limpia audio_path)
```

- `downloading` solo puede pasar a `completed` después de cerrar y renombrar el `.part`.
- Al arrancar, cualquier fila `downloading` de un proceso anterior pasa a `queued`; las filas `completed` se verifican contra el sistema de archivos y pasan a `missing` si faltan o están truncadas.
- `cancelled` no se persiste como estado visible: al cancelar se elimina el trabajo, se borra el `.part` y se emite el evento correspondiente.
- `deleted` es una operación, no un estado persistido: elimina la fila y los archivos asociados.

## Reglas de validación

- Solo se crean descargas para pistas con proveedor en línea y sin `audio_path` local previo; las pistas locales importadas no se descargan ni se modifican.
- `track_id` debe existir en `tracks`; `batch_id`, si existe, debe existir en `download_batches`.
- `file_path` y `artwork_path` deben resolver dentro de la raíz de descargas configurada; nunca se acepta una ruta absoluta externa, `..` ni un nombre reservado de Windows.
- `progress_bytes` y `size_bytes` no pueden ser negativos; `progress_bytes` no puede superar `total_bytes` cuando este es mayor que cero.
- El nombre final se deriva de título/artista saneados y de un hash corto del `track_id`; una colisión se resuelve con el hash completo.
- `tracks.audio_path` solo se limpia al eliminar una descarga si coincide con la ruta registrada en `downloads.file_path`; nunca se limpia la ruta de una importación local.

## Relaciones

- `tracks` 1 — 0..1 `downloads`: una pista puede tener una descarga; una descarga pertenece a una pista.
- `download_batches` 1 — 0..N `downloads`: un lote agrupa varias descargas; eliminarlo no borra las descargas, solo deja `batch_id` nulo si se decide conservar el historial.
- `tracks.audio_path` es la referencia de reproducción local; `downloads.file_path` es la referencia de gestión y borrado. Ambas deben coincidir en una descarga completada.

## Archivos y carpetas

```text
<downloads-root>/
├── <artista - título> [<hash>].<ext>       # audio final
├── <artista - título> [<hash>].<ext>.part  # parcial temporal
└── artwork/
    └── <hash>.<jpg|png|webp>               # portada lateral
```

- Escritorio: `<downloads-root>` es la carpeta configurada o `Music/STEFANI` por defecto.
- Android: `<downloads-root>` es `<getFilesDir()>/stefani/data/downloads`.
- No se usan subcarpetas por álbum o lista en esta iteración; el lote se conserva en la base y en la UI.
