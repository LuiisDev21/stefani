# Arquitectura

## Vista general

```
React 19 (frontend/src)
   │  bindings generados (frontend/bindings)
   ▼
internal/app  ── servicio Wails (DTOs, validacion de entrada, eventos)
   ├── internal/music      proveedores de catalogo e importacion
   ├── internal/lyrics     parseo LRC, LRCLIB, cache
   ├── internal/phonetics  prompts, validacion estricta, cache
   ├── internal/about      Wikipedia y Wikidata para "Acerca de esta cancion"
   ├── internal/ai         cliente OpenAI-compatible (timeout, retry, JSON)
   ├── internal/demo       fixture de tests: catalogo generado
   ├── internal/storage    SQLite, migraciones, repositorios
   ├── internal/config     ajustes tipados en JSON
   ├── internal/secret     almacen de credenciales del SO
   ├── internal/media      sintesis WAV y servidor loopback con Range
   └── internal/domain     tipos compartidos, sin dependencias
```

La direccion de dependencias es siempre hacia `domain` y `storage`; ningun
paquete de dominio importa Wails. `internal/app` es el unico que conoce el
contrato con el frontend (DTOs) y el unico que habla con todos los servicios.

## Por que un servidor loopback para el audio

El reproductor necesita `Range` para poder buscar dentro de una pista, y la misma
URL tiene que funcionar en `wails3 dev`, en la app empaquetada y en el build
`server` que usa Playwright. El asset server de Wails no cubre los tres casos con
la misma semantica, asi que `internal/media.Server` abre un listener en
`127.0.0.1:0`, exige un token aleatorio por sesion y sirve solo IDs de pista
resueltos en la base de datos. La URL no contiene rutas: un request manipulado no
puede leer archivos arbitrarios.

## Reloj de reproduccion

Hay un solo `HTMLAudioElement` (creado de forma perezosa en
`frontend/src/stores/playerStore.ts`). Un bucle `requestAnimationFrame` publica su
posicion en un store externo (`frontend/src/player/clock.ts`) y el resto de la UI
se suscribe por campo (`usePlaybackTime`, `useDuration`, `useIsPlaying`). Ningun
componente mantiene su propio temporizador: la letra y la barra de progreso
derivan todo del mismo valor, lo que elimina la deriva entre paneles.

## Modelo de datos

SQLite con migraciones embebidas y versionadas (`PRAGMA user_version`). Cada
migracion corre en su propia transaccion; una migracion fallida deja la base en el
ultimo paso completo.

- `tracks` guarda la ruta del audio local (`audio_path`) para los proveedores que
  lo tienen; el resto son entradas de catalogo.
- `lyrics_documents` / `lyrics_lines` / `lyrics_words` normalizan la letra. Los
  IDs de verso son direccionables por contenido (`lrc_<hash>-l000-<hash>`), de
  modo que una reconstruccion conserva las anotaciones de los versos que no
  cambiaron.
- `phonetic_annotations` tiene un indice unico por `(line_id, accent)`; la clave
  de cache incluye version de motor, modelo, prompt y formato de salida.
- `playback_history`, `settings` y `track_offsets` completan el estado local; el
  ultimo guarda el desfase manual de la letra por cancion, que se aplica encima
  del que declare el `.lrc`.
- `track_about_sources` cachea el material que dieron las fuentes (y tambien el
  "no hay nada", para no repetir la busqueda en cada apertura); `track_about`
  guarda el resumen de la IA con sus bloques. Los dos duran 30 dias y `refresh`
  los ignora.

## Acerca de esta cancion

`internal/about` resuelve primero las fuentes y despues, si hay proveedor de IA,
redacta. La busqueda intenta el articulo de la cancion en espanol y en ingles,
cae al del album y al del artista si no existe. Un candidato solo cuenta si el
titulo normalizado coincide y la descripcion o el arranque mencionan al artista,
asi que una cancion homonima de otro no se acepta. Del articulo aceptado se
guardan la entradilla y los apartados utiles (composicion, letra, historia,
recepcion, legado...), que es donde suele estar la historia. Si el articulo
aceptado es flaco (sin apartados utiles y con una entradilla de menos de 600
caracteres), se busca el tema en ingles y se le pasa solo al modelo como
contexto: la entradilla que ve el usuario sigue siendo la del idioma elegido y
las dos se acreditan como fuente.

El `wikibase_item` de la entradilla abre los hechos de Wikidata (ano, genero,
sello, compositor, letrista, productor, album) y se muestran como chips. Todo
eso es el `Material`: se cachea y es tambien lo que se muestra sin clave de IA
(la entradilla real con su enlace).

Con proveedor, el prompt recibe solo ese material en JSON y devuelve un resumen,
bloques `origin`, `meaning`, `trivia` o `legacy`, y hasta cuatro hechos.
`parseGeneration` valida largos y tipos, descarta cualquier `source` que no este
en la lista y exige al menos una fuente real por bloque; si el resumen falta, no
se muestra nada generado. Las secciones se titulan desde el codigo, no desde el
modelo.

Las peticiones a las wikis llevan un `User-Agent` con el nombre y el repo, y
pasan por un gate con medio segundo entre peticiones, en serie. Las licencias
van junto a cada fuente: Wikipedia CC BY-SA 4.0, Wikidata CC0.

El panel lee en dos pasos. `Source` devuelve el material y, si existe, el
resumen en cache sin llamar al modelo: la UI pinta la entradilla, los chips y
las fuentes de una. Si hay proveedor y el resumen no esta en cache, `AboutTrack`
lo genera y completa los bloques; un resultado disponible, sin resumen, sin
aviso y sin `needsSetup` es la senal de "pendiente" que usa la UI.

## Contratos del servicio

`internal/app` expone DTOs planos (nunca tipos de dominio) y sigue una regla:

- Estados previsibles (sin letra, sin clave de IA, proveedor deshabilitado) se
  devuelven como campos del DTO (`available`, `notice`, `needsSetup`).
- Errores de programacion o de infraestructura se devuelven como `error` de Go y
  la UI los muestra como aviso.

Asi la interfaz no depende de mensajes de excepcion para pintar estados.

## Concurrencia

- HTTP saliente con `context.WithTimeout` y reintentos con backoff exponencial y
  jitter, acotados por `maxRetries`.
- La base abre con `SetMaxOpenConns(1)` (SQLite tiene un solo escritor) y WAL.
- Las anotaciones se emiten por lotes y publican progreso por eventos
  (`annotate:progress`), sin bloquear el hilo de UI.

## Errores del proveedor de IA

`internal/ai` clasifica los fallos (`ErrAuth`, `ErrRateLimited`,
`ErrNoEndpoint`, `ErrEmptyAnswer`) para que `internal/phonetics` y `internal/app`
puedan reaccionar distinto: pedir configuracion, reintentar, o informar un error
real. Nunca se guarda una respuesta que no pase la validacion.
