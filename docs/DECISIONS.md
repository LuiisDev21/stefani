# Decisiones de arquitectura

Cada entrada registra el contexto, la decision y la consecuencia. Formato ADR
abreviado.

## ADR-001: Wails 3 en lugar de Wails 2 o Electron

**Contexto**: se necesita una app de escritorio con Go. Wails 3.0.0 salio estable
el 26 de octubre de 2026 y la 3.1.0 estaba disponible al iniciar el proyecto.
**Decision**: usar Wails 3.1.0 con React y TypeScript.
**Consecuencia**: bindings generados y ventana nativa con WebView2/WebKit; el
build `server` permite probar el backend real con Playwright sin emular nada.

## ADR-002: SQLite embebido con `modernc.org/sqlite`

**Contexto**: no se quiere un servidor externo ni cgo extra para la base.
**Decision**: `modernc.org/sqlite` (puro Go), WAL y una sola conexion de escritura.
**Consecuencia**: un unico archivo en el perfil del usuario; las migraciones se
versionan con `PRAGMA user_version`.

## ADR-003: Renderizador de letras propio

**Contexto**: Braccato (MIT) ofrece renderizado y sincronizacion.
**Decision**: se implemento un renderizador propio y se mantuvo la forma del
modelo (`Line`/`Word` con `timingSource`).
**Consecuencia**: control total de tipografia, estados vacios y accesibilidad, sin
atar el diseno a la API de un tercero. La integracion queda como opcion futura.

## ADR-004: Demo sintetizada en lugar de audio de terceros

**Contexto**: se necesita musica reproducible y con tiempos por palabra sin
problemas de derechos.
**Decision**: generar WAV con un sintetizador propio a partir de la misma
partitura que define los tiempos de cada palabra.
**Consecuencia**: audio y letra alineados por construccion, cero licencias de
terceros, ~20 MB en el perfil del usuario la primera vez.

## ADR-005: Sin eSpeak NG

**Contexto**: eSpeak NG puede generar IPA localmente, pero es GPLv3.
**Decision**: no incluirlo. El IPA lo produce el proveedor de IA configurado; la
demo trae valores precalculados.
**Consecuencia**: se evita la obligacion de liberar el binario completo. El costo
es que sin IA no hay IPA para canciones nuevas, y la UI lo dice explicitamente.

## ADR-006: Clave de API en el almacen del sistema

**Contexto**: el requisito prohibe claves en SQLite en texto plano.
**Decision**: `go-keyring`; la base solo guarda el resto de la configuracion.
**Consecuencia**: si el almacen no esta disponible, la app lo informa y no degrada
a texto plano. Los E2E usan un espacio de nombres distinto.

## ADR-007: Servidor loopback con token para el audio

**Contexto**: el elemento `<audio>` necesita `Range` para buscar y la misma URL
debe servir en dev, en produccion y en el build `server`.
**Decision**: listener en `127.0.0.1:0` con token por sesion y resolucion de IDs
en la base.
**Consecuencia**: busqueda precisa y paridad entre entornos; la superficie de red
se limita a loopback y se cierra al salir.

## ADR-008: Tema oscuro unico

**Contexto**: el producto es un reproductor con letras; la portada es el elemento
mas luminoso.
**Decision**: no ofrecer tema claro en el MVP.
**Consecuencia**: se evita un toggle a medias; queda registrado como mejora
futura si aparece demanda real.

## ADR-009: IDs de verso direccionables por contenido

**Contexto**: reconstruir la letra (por ejemplo al reimportar un `.lrc`) borraba
las anotaciones generadas.
**Decision**: el ID del verso combina documento, posicion y hash del texto, y
`SaveLyrics` hace upsert en vez de borrar todo.
**Consecuencia**: las anotaciones sobreviven si el texto no cambio; si cambia, la
anotacion vieja desaparece con el verso viejo, lo cual es correcto.

## ADR-010: La semilla de la demo no sobrescribe datos generados

**Contexto**: `demo.Ensure` corre en cada arranque y guardaba sus anotaciones
precalculadas con upsert, borrando las que el usuario habia generado con IA.
**Decision**: `SeedAnnotation` inserta solo si no existe anotacion para ese verso.
**Consecuencia**: hay una prueba de regresion que verifica que una anotacion
generada sobrevive a un segundo arranque.

## ADR-011: Estados previsibles como datos, no como errores

**Contexto**: "no hay letra" o "falta la clave" son estados normales, no fallos.
**Decision**: los DTOs llevan `available`, `notice`, `needsSetup`; los `error` de
Go se reservan para fallos reales.
**Consecuencia**: la UI no depende de mensajes de excepcion y los tests E2E pueden
afirmar estados, no cadenas de error.

## ADR-012: Sin `build/ios` en el pipeline

**Contexto**: la plantilla de Wails incluye un paquete iOS que no compila en
Windows/Linux con `go build ./...`.
**Decision**: la CI compila el paquete raiz (`go build .`) y ejecuta
`go vet ./...`; el target iOS queda fuera del alcance del MVP.
**Consecuencia**: pipeline determinista; si se retoma movil, se agrega un job con
`GOOS=ios` y Xcode.

## ADR-013: reproduccion no oficial de YouTube Music con yt-dlp

**Contexto**: el pliego inicial prohibia extraer audio. El producto necesita
musica en linea real: sin ella, la app solo reproduce archivos locales y el
estudio depende de que el usuario los tenga. Las apps de referencia resuelven
esto en un backend propio (Liner) o con un wrapper de la web oficial.

**Decision** (aprobada por el dueno del producto, uso personal y no comercial):
resolver la URL de audio con `yt-dlp` local y reproducirla en el `<audio>` de la
app mediante un proxy con `Range`. El flag `features.youtubeMusic` es la fuente
principal de musica en linea y viene activo; se degrada solo si falta la
herramienta.

**Alternativas descartadas**: iframe oficial (limitado a videos embebibles y sin
control de velocidad ni A-B), wrapper de `music.youtube.com` (exige sesion de
Google dentro de la app y rompe el reloj unico), backend propio tipo Liner
(infraestructura y responsabilidad legal que el MVP no necesita).

**Consecuencia**: la app depende de una herramienta externa y de un servicio que
puede cambiar sin aviso. Se mitiga con cache, validacion, mensajes claros y
fallback a local/demo. yt-dlp no se empaqueta. El riesgo de terminos de servicio
queda documentado y asumido.

## ADR-014: pronunciacion local con CMUdict en lugar de depender de la IA

**Contexto**: la demo traia IPA precalculado, pero cualquier otra cancion
mostraba el panel vacio hasta que el usuario configurara un proveedor de IA y
pulsara "Anotar". Eso convertia la funcion principal del producto en rehén de
una credencial externa.

**Decision**: embeber `cmudict.dict` (135k palabras, ARPAbet con acento) y
convertirlo a IPA y a lectura espanola en el proceso. La IA queda para
traduccion, notas de contexto y vocabulario.

**Alternativas descartadas**: g2p por reglas (precision ~70 %, inaceptable para
ensenar), eSpeak NG (GPL y proceso externo), exigir clave para ver fonetica.

**Consecuencia**: el binario crece ~3,5 MB y el diccionario se parsea en el
primer uso (~150 ms). La pronunciacion funciona offline desde el primer arranque
y la IA pasa a ser una mejora, no un requisito.

## ADR-015: rediseno sobre apple.design.md (tema claro, un solo azul)

**Contexto**: el MVP nacio con un tema oscuro propio. El dueno del producto
aporto `apple.design.md` como referencia y pidio redisenar toda la interfaz sobre
ese sistema: lienzo claro, Parchment, tipografia SF Pro, Action Blue unico,
tiles full-bleed, una sola sombra reservada al artwork y navegacion superior en
lugar de barra lateral.

**Decision**: adoptar la spec como fuente de tokens y estructura. La navegacion
pasa a una barra negra de 44 px; el panel de estudio queda como columna de
400 px; la barra de reproduccion es la sticky bar frosted; el modo inmersivo
invierte a negro puro. El violeta y los degradados decorativos desaparecen.

**Desviaciones conscientes** (documentadas porque se apartan de la letra de la
spec):
1. El cuerpo de la app usa 14-15 px, no 17: es una superficie de listas densas.
   La lectura (letra, hero) si mantiene los pasos editoriales.
2. La spec es de marketing; una app necesita estados vacios, loading y error.
   Se resolvieron con superficie y hairlines, sin tarjetas de relleno.
3. El placeholder de portada es un sleeve tipografico, no una imagen fingida.

**Consecuencia**: el tema oscuro unico (ADR-008) queda superado para la
interfaz; el modo inmersivo sigue siendo oscuro por funcion, no por defecto.

## ADR-016: cliente LRCLIB sobre v2 y tolerancia al 400

**Contexto**: con la busqueda de YouTube devolviendo filas sin artista, el panel
mostraba «LRCLIB answered 400». El endpoint `/api/get` exige `track_name` y
`artist_name`; sin artista el framework responde 400 en texto plano y el error
abortaba el fallback.

**Decision**: el flujo pasa a `/api/v2/search` (solo metadatos y flags) y
`/api/get/{id}` para el registro elegido. El 400 se trata como "sin letra", el
cliente limpia titulos y artistas de YouTube antes de consultar, y respeta
`Retry-After` en 429/503 con un maximo de 5 s para no bloquear la UI.

**Consecuencia**: una consulta ya no descarga 20 letras completas, el panel cae
a "sin letra" en vez de error, y un catalogo con metadatos incompletos se
corrige al primer resultado (la fila local se refresca).

## ADR-017: presets de IA con descubrimiento real y OpenCode Go

**Contexto**: ajustar la IA exigia conocer de memoria la URL y el modelo de cada
proveedor, y OpenCode Go no funcionaba porque su API pide un header de sesion
(`x-opencode-session`) y un User-Agent identificable.

**Decision**: los presets son datos del frontend que rellenan endpoint y modelo;
la lista definitiva de modelos se pide al proveedor con `GET /models` dentro de
la accion "Probar y buscar modelos" (guardar + ping + descubrimiento). El
backend gana `ai.Client.Models`, `LLM.Provider` y un `client-id` de instalacion
persistido aparte; el cliente envia `x-opencode-session` solo para
`opencode-go` y siempre manda su User-Agent.

**Consecuencia**: no hay modelos hardcodeados en la UI (los presets son solo un
punto de partida editable), un proveedor sin `/models` sigue siendo usable, y el
session id sobrevive a cambios de configuracion sin exponerse en config.json.

## ADR-018: inmersivo de dos columnas y sesion de medios del sistema

**Contexto**: el modo inmersivo centraba la letra y no mostraba la portada, y la
app no aparecia en el widget de medios de Windows.

**Decision**: el inmersivo adopta la composicion de referencia (portada y
creditos a la izquierda, letra a la derecha, activa en ambar). La integracion con
el sistema va por la **Media Session API** del renderer: metadatos, caratula de
544 px, estado de reproduccion, posicion y handlers de play/pausa/siguiente/
anterior/seek. No se implementa SMTC por COM porque WebView2 ya publica la
sesion.

**Evidencia**: con el WebView2 de la app reproduciendo, PowerShell enumera
`msedgewebview2.exe | Friend, Please | Twenty One Pilots | Playing`, y
`TryTogglePlayPauseAsync` sobre esa sesion pausa y reanuda el `<audio>` real
(`paused` cambia en el renderer).

**Consecuencia**: el widget de Windows y las teclas multimedia controlan la app
sin codigo nativo por plataforma. En macOS/Linux el equivalente depende del
soporte de Media Session del WebView del sistema y no se ha verificado.

## ADR-020: rediseno sobre DESIGN.md (Raycast) y inicio como reproductor web

**Contexto**: el sistema claro de apple.design.md daba una app correcta pero de
documento; el usuario pidio el sistema de DESIGN.md y un inicio con la
consistencia de un reproductor web.

**Decision**: se sustituyen los tokens por la paleta Raycast (lienzo #07080a,
escalera de cuatro superficies, hairlines #242728, CTA blanca) con Inter y ss03.
El inicio pasa a ser un dashboard: hero con la portada de lo que suena (o de la
sesion lista), tres contadores reales, accesos rapidos, canciones, listas y una
estanteria de lo escuchado. El modo inmersivo queda intacto, incluido su ambar.

**Consecuencia**: cero sombras fuera del inmersivo, un solo color de accion y
un unico momento cromatico. Los metadatos suben a `#a9a9ab`/`#8b8c8d` para
cumplir AA sobre negro. Cualquier vista nueva hereda el tema usando los tokens.

## ADR-021: el producto es un reproductor, no una herramienta de estudio

**Contexto**: la app acumulo vocabulario, progreso de practica, repeticion A-B y
un catalogo generado de tres canciones. El uso real es escuchar con la letra
sincronizada, la pronunciacion y la traduccion.

**Decision**: se elimina la capa de aprendizaje (vista Aprendizaje, vocabulario,
progreso, repeticion de versos y su dominio en Go) y el catalogo generado deja de
sembrarse en produccion. Se conservan letra, IPA + aproximacion local, traduccion
por IA, desfase, busqueda, biblioteca, listas, favoritos y modo inmersivo. La
migracion `0002_player_only.sql` borra las pistas demo y las tablas de
aprendizaje; `internal/demo` queda solo como fixture (`STEFANI_SEED_DEMO=1`).

**Consecuencia**: la app arranca vacia y se llena con el usuario. El boton del
panel pasa a "Generar" para no confundirse con el chip "Traduccion", y el chip de
pronunciacion se llama "Pronunciacion". Los tests usan `STEFANI_DISABLE_AI=1`
para no llamar a un proveedor real.

## ADR-022: "Acerca de esta cancion" con fuentes reales y la IA solo como redaccion

**Contexto**: el panel que se queria imitar muestra una o dos ideas por bloque
(que se sabe de la cancion, su historia, un dato curioso) con una fuente citada,
no una ficha de metadatos. La app ya tiene un proveedor de IA configurable para
traduccion y fonetica, pero no tenia fuentes de tercera parte.

**Decision**: se agrega `internal/about` con Wikipedia (es/en) y Wikidata como
fuentes sin clave ni cuota, y la IA solo redacta a partir del material. El modelo
recibe unicamente el material en JSON; cada bloque tiene que citar al menos un
id real (validado, como los `lineId` de fonetica); sin fuentes no se genera
resumen; sin clave se muestra la entradilla real con su enlace. El material (con
su "no hay nada") y el resumen se cachean por separado 30 dias. Se descartan
Last.fm (solo no comercial, con registro), Genius (token y texto de usuarios),
TheAudioDB (licencia opaca) y MusicBrainz (estaba caido; queda como opcional).

**Consecuencia**: el panel tiene siempre algo que mostrar y la IA nunca es la
fuente de un dato. Las noticias recientes no entran, porque las wikis son
enciclopedicas; para eso haria falta una fuente nueva. Atribucion visible:
Wikipedia CC BY-SA 4.0 y Wikidata CC0 junto a cada fuente.

## ADR-023: audio por InnerTube visionOS antes de yt-dlp

**Contexto**: resolver cada canción arrancando `yt-dlp` cuesta entre uno y dos
segundos en frío y obliga a depender del binario. El cliente InnerTube `VISIONOS`
servir URLs progresivas de audio sin cifra `n`/`sig` ni PO token, así que una
petición HTTP puede resolver lo mismo. El protocolo público se estudió a partir
de documentación independiente y se implementó desde cero.

**Decisión**: añadir `music.Player` como ruta rápida dentro de `YtDlp.Resolve`:
`POST youtubei/v1/player` con los headers 101 / 1.02, `visitorData` cacheado 24
horas y selección de `itag` 251, 140 o 139. La URL se valida contra
`googlevideo.com` y se cachea con la expiración existente. Si el cliente falla,
el video no es reproducible o no hay formato, `Resolve` cae a `yt-dlp`. El
fallback recibe la sesión iniciada mediante `SetCookieSource` /
`NetscapeCookies` en un archivo temporal `0600` que solo se pasa con `--cookies`
a `yt-dlp` y se borra siempre al terminar. `YtDlp.Playable()` y
`OnlineDTO.Playable` reflejan que la ruta rápida puede reproducir aunque falte
el binario.

**Consecuencia**: la reproducción en línea arranca en una sola petición y
funciona sin `yt-dlp` mientras el cliente `VISIONOS` siga respondiendo; el
binario y la sesión quedan como red de seguridad. Es un protocolo no oficial que
puede cambiar o exigir PO token, y los tests con `httptest` fijan el contrato
para detectarlo.

## ADR-024: traducción de letras sin proveedor de IA con Unison y Google

**Contexto**: el chip de traducción del panel dependía de configurar una clave
de IA y gastaba cuota; sin proveedor la letra se quedaba sin traducir. Unison
ofrece una traducción por lotes sin clave y Google Translate tiene su endpoint
`translate_a/single` sin clave (no oficial). La caché debía sobrevivir a la
reapertura sin mezclar versos editados con traducciones viejas.

**Decisión**: crear `internal/translator` con cascada Unison
(`/translate`), Google `client=gtx` y respaldo `dict-chrome-ex`. El cliente
deduplica líneas, trocea la respuesta de Google por el separador del lote y
falla si no puede dividirla en el número exacto de líneas pedido. La migración
`0005_line_translations.sql` crea `line_translations` con PK `(line_id, target)`
y FK en cascada a `tracks`; `DB.SaveTranslations` guarda solo respuestas
completas y `App.TranslateLyrics(trackID)` reintenta las pendientes. En la UI,
`translation` es respaldo de `annotation.translation`, `StudyPanel` consulta
solo con la traducción visible y sin anotaciones de IA, y se muestra
«Traducción automática» o el aviso del DTO.

**Consecuencia**: hay traducción sin clave ni tokens, y nunca pisa la de un
modelo. Como los `line_id` derivan del contenido, editar un verso deja la
traducción vieja huérfana hasta que se borre la pista. Los endpoints sin clave
pueden limitar o cambiar y la traducción es más plana; la privacidad queda
explícita: mostrar esa traducción envía las líneas a Unison y Google.

## ADR-025: ajustes con temas por tokens, acento de portada y exportación portátil

**Contexto**: el tema oscuro estaba fijado en CSS y ajustar preferencias
obligaba a recorrer una pantalla larga sin búsqueda. Tampoco había forma de
llevar preferencias a otro equipo sin copiar configuraciones a mano, ni de
hacerlo sin arrastrar la clave de API y la geometría de ventana.

**Decisión**: convertir los temas en presets de tokens CSS (`stefani` y `papel`)
aplicados por `applyTheme` desde `themeStore`, con acento del tema o calculado
de la portada con `dominantAccent` sobre un canvas de 16 x 16. Ajustes pasa a
un catálogo (`SETTINGS_SECTIONS`, `filterSections`) con búsqueda, secciones
Cuenta, Proveedor de IA, Música en línea, Letras, Apariencia y Acerca de y
`aria-current` en la activa. Las preferencias de letra (tamaño 90 % a 130 %,
brillo y animación, con `prefers-reduced-motion` por defecto) viven en
localStorage `stefani.lyrics` porque son de cada equipo. `ExportSettings` e
`ImportSettings` mueven `{app:"stefani-settings", version:1, llm, features,
accent}` en `stefani-ajustes.json`; el documento excluye la clave de API, el
ClientID y la ventana, la importación ignora campos desconocidos y no toca la
clave guardada.

**Consecuencia**: cambiar de tema o de acento no requiere tocar componentes y
la configuración portátil no filtra secretos ni estado de la máquina. La tienda
de temas instalables y la paleta de comandos quedan fuera de este alcance.

## ADR-026: panel de letras sobrio, controles en Ajustes y paneles redimensionables

**Contexto**: el panel de letras acumulaba botones de estudio (recargar, importar
.lrc, Generar con IA, Pronunciación, Traducción, Acerca de y Desfase) en una
columna fija de 400 px. La traducción ya no depende de la IA, pronunciación y
traducción son preferencias de vista y el desfase pertenece a cada canción; el
modo inmersivo además no recibía la traducción automática. El ancho fijo
desaprovechaba ventanas anchas.

**Decisión**: el panel de letras solo muestra el título, el aviso de traducción
automática y la letra; su ancho se arrastra entre 320 y 1100 px (divisor con
teclado y doble clic para volver a 400), se recuerda en localStorage y la
columna se centra en 860 px cuando sobra espacio. La importación de .lrc y la
generación de anotaciones con IA salen de la interfaz. Pronunciación, traducción,
tamaño, brillo, animación y desfase por canción pasan a Ajustes > Letras
(`LyricPrefs` en `stefani.lyrics`); "Acerca de esta canción" se abre desde un
botón de información en la barra del reproductor (`sidePanel: "about"`). El
sidebar se pliega a una barra de 64 px solo con iconos y su ancho se ajusta
entre 180 y 320 px. `useMachineTranslations` comparte la traducción automática
entre el panel y el inmersivo, con una caché de sesión que evita pedirla dos
veces. La barra de progreso toma `--color-ink` y `--color-line-strong` en tema
claro.

**Consecuencia**: la letra queda como lectura y el resto se configura una vez;
el bug de traducción en inmersivo desaparece; el tema papel muestra una barra de
progreso legible. El binding `ImportLyrics` del backend queda sin uso en la UI.

## ADR-027: «Acerca de» honesto cuando no hay articulo de la cancion, inmersivo fluido y Ajustes de musica sin resolvedor

**Contexto**: muchas canciones no tienen articulo propio en Wikipedia, asi que
`about.resolve` cae al album o al artista; el panel lo presentaba igual que la
historia de la cancion. En el inmersivo, `ImmersiveView` y la barra del
reproductor se suscribian al reloj completo y se re-renderizaban 60 veces por
segundo (portada, fondo y todas las lineas incluidas). Ajustes > Musica en linea
ofrecia desactivar YouTube Music (que ya es la fuente permanente) y mostraba el
estado de `yt-dlp` con un boton de actualizar que no aportaba al usuario.

**Decision**: `about.Result` y `AboutDTO` llevan `subject` (song, album o
artist); el prompt lo recibe y el panel avisa cuando el texto trata del album o
del artista. El reloj se publica en cada frame de animación (60 fps+); solo
`ActiveLine`, `ImmersiveProgress` y `PlayerProgress` lo consumen, y
`MediaSessionBridge` escucha el reloj en
segundos. El inmersivo agranda letras (`clamp(24px, 2.7vw, 39px)`) y portada
(`clamp(240px, 31vw, 560px)`) y desplaza la columna de letra a la derecha. La
seccion Musica en linea queda solo con el panel de audio; el formulario fuerza
`features.youtubeMusic` a verdadero al cargar y guardar.

**Consecuencia**: el lector entiende cuando la fuente habla del artista o del
album; el inmersivo y la barra dejan de recalcular decenas de nodos por frame;
Ajustes no promete opciones que ya no existen. El flag interno
`features.youtubeMusic` se conserva para pruebas y compatibilidad de config.

## ADR-028: barra de título integrada con Ajustes junto a los controles

**Contexto**: la ventana sin marco usaba una barra de 52 px del color del lienzo
(`bg-bg`) con el engranaje separado de los controles de ventana. El usuario pidió
una barra de título delgada y propia (vino oscuro),
con el engranaje de Ajustes inmediato a minimizar/maximizar/cerrar y sin foto de
perfil en la ventana; la foto no existía en esa barra, así que no hubo nada que
quitar y la cuenta sigue en Ajustes > Cuenta.

**Decisión**: `TopNav` pasa a ser una barra de título de 42 px con una familia
de tokens `--color-titlebar-*` (vino oscuro y tinta clara en ambos temas; valores
distintos para `stefani` y `papel`). Mantiene el arrastre Wails
(`--wails-draggable: drag`) y marca como `no-drag` marca, buscador y acciones. A
la derecha se conserva el pill de actualización y el engranaje de Ajustes se
coloca pegado a `WindowControls`, compartiendo 32 px de alto, 42 px de ancho,
radio 6 px y estilos hover/activo; el engranaje gana
`data-testid="titlebar-settings"` y conserva `aria-label="Ajustes"`. No se
añade foto de perfil al chrome. `WindowControls` adopta los mismos tokens y
conserva sus nombres accesibles.

**Consecuencia**: los controles del chrome se leen como un solo bloque y la
barra tiene identidad propia sin hardcodear colores en los componentes; el mismo
look funciona en oscuro y claro porque el texto de la barra ya no depende de
`text-ink`. Los e2e que buscan el botón «Ajustes» por nombre accesible siguen
funcionando.

## ADR-029: efecto de ventana en la configuración y aplicado al reiniciar

**Contexto**: el usuario quiere saber qué es modificable en Apariencia y poder
elegir entre opaco, Mica, acrílico o ventana transparente. El backend ya expone
`windowEffect` (`solid` | `mica` | `acrylic` | `transparent`) en `SettingsDTO` y
`SettingsInput`, y crea la ventana con el material nativo correspondiente; no lo
cambia en caliente.

**Decisión**: `Settings` y `SettingsInput` del frontend llevan `windowEffect`
(tipo `WindowEffect`, default `solid`). Ajustes > Apariencia añade un selector
de píldoras con las cuatro opciones, la descripción de cada una y el aviso de
que se aplica al reiniciar. El valor se persiste al guardar; `applyWindowEffect`
en `lib/theme.ts` escribe `<html data-window-effect="...">` al cargar el
bootstrap, al guardar/importar y como vista previa al cambiar la opción.
`index.css` añade reglas sin capa para `mica` (tinte rgba bajo, sin blur CSS),
`acrylic` (blur + saturación) y `transparent` (paneles semitransparentes con
borde sutil), usando tokens `--color-window-*` propios de cada tema; `solid` no
activa ninguna regla.

**Consecuencia**: el usuario previsualiza el efecto en el acto y la ventana
nativa lo adopta completo tras reiniciar. Los fondos de `html`, `body`, shell,
sidebar, barra de título, playerbar y panel lateral respetan tema oscuro/claro
sin componer colores en el renderer. Los tests de `SettingsView` y `theme`
cubren la persistencia y el atributo del documento.

## ADR-030: guía de estilo propia de STEFANI

**Contexto**: `docs/DESIGN_SYSTEM.md` se declaraba derivada de `DESIGN.md`, la
referencia externa antigua, que además llevaba el nombre de un tercero y no
describía la app ni su chrome ni los efectos de ventana.

**Decisión**: reescribir `docs/DESIGN_SYSTEM.md` como guía propia: identidad y
principios, tokens reales de `index.css`/`theme.ts` para oscuro y papel (incluida
la familia de barra de título y efectos de ventana), forma, tipografía,
espaciado, z-index, sombras, motion y `prefers-reduced-motion`, componentes
base, barra de título integrada, los cuatro efectos de ventana y cuándo usarlos,
qué es personalizable por el usuario frente a qué es estructural y las reglas
para añadir tokens o secciones de Ajustes. Se deja una línea indicando que el
origen externo antiguo se retiró; `DESIGN.md` deja de ser fuente de diseño.

**Consecuencia**: cualquier vista nueva tiene una referencia única y en español,
alineada con el código; las decisiones de tema, chrome y efecto de ventana se
documentan sin depender de especificaciones de terceros.

## ADR-031: barra de título neutra y marco vino fino

**Contexto**: el usuario aclaró que quería el borde de la ventana al estilo de
referencia, con los controles y el engranaje integrados, no la barra de título
entera pintada de rojo vino. También pidió quitar el exceso de descripciones en
Ajustes > Apariencia.

**Decisión**: la barra de título usa la superficie neutra del tema
(`--color-titlebar` = `#0b0c0e` en oscuro, `#f1ece2` en papel) con tinta del
tema; el único color vino es `--color-window-frame`, un hairline interior de
1 px en `.app-shell`. `WindowControls` y el engranaje conservan sus tokens
neutros. En Apariencia quedan tres grupos (Tema, Acento, Efecto de ventana) con
píldoras y una sola nota «Se aplica al reiniciar.»; se retiran
`WINDOW_EFFECT_DESCRIPTIONS` y las listas explicativas.

**Consecuencia**: la ventana se siente integrada sin un bloque rojo dominante y
Ajustes queda más limpio; el efecto de ventana sigue disponible.

## ADR-032: karaoke con adelanto, barrido suave y materiales nativos

**Contexto**: el usuario reportó que el karaoke seguía ligeramente atrasado y
poco pulido, y que Mica/Acrílico iban muy lentos. El estilo de referencia
adelanta el reloj 150 ms (palabras) o 115 ms (líneas), barre a 1.6× con 10 % de
lead y borde suave, escala la línea activa 0.95→1 en 166 ms, anima
opacidad/blur de las líneas y hace scroll 500 ms por delante. Los materiales de
ventana se resuelven en Windows con `DWMWA_SYSTEMBACKDROP_TYPE`, sin blur CSS.

**Decisión**: se fijan esas constantes y el pipeline en el frontend
(`timeline.ts`, `LyricsView`, `LyricLine`), se unifica el componente de línea
para conservar el nodo entre estados, se corrige el signo del desfase manual
positivo (adelanta) y se aplica también en el inmersivo. En CSS se elimina todo
`backdrop-filter`: Mica y Acrílico confían en el material nativo de Wails/DWM y
solo aplican tintes rgbs. El scroll usa `scrollTo` suave nativo con 500 ms de
lead para no escribir `scrollTop` por frame.

**Consecuencia**: letras percibidas al día y transiciones suaves; los efectos de
ventana dejan de repintar blurs de WebView2 cada frame.

## ADR-033: fuentes de letras reales y ordenables

**Contexto**: el catalogo de Fuentes de letras era solo visual; el backend
consultaba unicamente LRCLIB. El usuario tiene Better Lyrics y Unison como
primeras fuentes en su otro reproductor y pide integrar el catalogo.

**Decisión**: `internal/lyrics/providers.go` consulta el stream publico de
letras (Better Lyrics, BiniLyrics, QQ Music/Portato, KuGou/Legato), Unison
(TTML/LRC) y NetEase Cloud Music (YRC/LRC, busqueda por titulo y artista con
puntuacion por duracion). LRCLIB tambien lee `lyricsfile` (palabras). El orden y
los interruptores viven en `stefani.lyricSources`; `LyricsWithSources` recibe
los IDs habilitados y `ForTrackSources` consulta los grupos de forma perezosa en
ese orden, leyendo antes el `.lrc` local. La cache solo se reutiliza si su
proveedor sigue habilitado.

**Consecuencia**: las 15 fuentes integradas se pueden ordenar y desactivar; las
dos no integradas siguen listadas como disponibles. El karaoke usa los tiempos
por palabra/silaba cuando la fuente elegida los trae.

## ADR-034: fondo inmersivo animado con textura mínima

**Contexto**: el fondo inmersivo era un canvas 2D de 12×12 escalado (lavado de
color estático) más degradados; el usuario pide colores de la portada en
movimiento y menor coste que un blur de portada.

**Decisión**: procesar la portada una vez por pista (`coverArt.ts`) a 64×64 con
acento por sectores de tono, tinte de zonas oscuras y blur de caja; subirla como
textura y animarla en WebGL con un warp de ruido simplex por vértice sobre una
rejilla 48×48, sampling en un solo draw, fundido cruzado entre pistas,
resolución interna limitada a 1280×720, geometría medida solo al redimensionar
y un dibujo por frame mientras la música suena (ADR-038 sube la tasa de 30 fps a
la del monitor). El movimiento se pausa con la reproducción, la pestaña oculta o
`prefers-reduced-motion`; si WebGL falla se conserva el respaldo 2D 12×12. El
scrim y los degradados siguen siendo estáticos y sin `backdrop-filter`.

**Consecuencia**: fondo fluido con los colores reales de la carátula sin
repintar blurs de CSS ni gastar GPU a resolución retina; se prueba en Chromium
real (shader compilado y fotogramas distintos en el tiempo).

## ADR-035: énfasis blanco, contraste adaptativo y animaciones suaves de letras

**Contexto**: el karaoke usaba ámbar en el inmersivo, el barrido redondeaba a
porcentajes enteros, el cambio de línea quitaba el gradiente de golpe y el
scroll delegaba en `scrollTo({ behavior: "smooth" })`, con saltos al cambiar de
verso. En portadas claras el texto blanco/gris podía perder contraste.

**Decisión**: el texto base es gris y el énfasis blanco con glow blanco. El
barrido vive en un pseudo-elemento `::after` con `content: attr(data-word)` y
un degradado blanco→transparente de 15 puntos de feather a precisión decimal;
al desactivarse la línea el overlay se desvanece en 420 ms conservando su
última posición (`lastActiveTime`). El scroll usa un bucle propio
`requestAnimationFrame` con `scrollEase` cúbica in-out y duración 420–1100 ms
según la distancia, re-apunta desde la posición actual y se cancela con
wheel/touch/teclado/scrollbar. `lyricContrast.ts` calcula el pico de brillo de
la carátula procesada, sube el scrim si excede 0.16 de luminancia sRGB y deriva
grises con margen AA; el mismo scrim y las variables CSS alimentan fondo y
letras. El fondo baja su resolución interna a 1280×720 y solo mide geometría al
redimensionar.

**Consecuencia**: cambio de estrofa y consumo de palabra suaves, sin ámbar y con
contraste garantizado sobre carátulas claras; menos lecturas de layout y menos
fragmentos por cuadro en el fondo.

## ADR-036: una sola versión de release para todos los artefactos

**Contexto**: el release `v0.1.60` publicó Linux y macOS con `0.1.0` interno, el
instalador NSIS con `0.1.0`, el `.exe` con `1.0.2.0` y un MSIX `1.0.2.0` que la
Store rechazaba por repetir la versión ya publicada. Cada canal tenía su propia
fuente (`info.json`, `store.json`, `config.yml`, defaults del Taskfile), así que
los números se desincronizaban.

**Decisión**: la versión del release es la única fuente. El workflow usa
`VERSION: v1.0.<run_number>` (arranca en `v1.0.61`, por encima de
`1.0.2.0` ya en la Store y sube en cada release) y `cmd/stampversion` la escribe
en `build/config.yml`, `build/windows/info.json`, `Info.plist`, `nfpm.yaml`, el
NSIS y `frontend/package.json`; los tres Taskfiles nativos la inyectan además en
`brand.Version` vía `-ldflags`. El MSIX usa `X.Y.Z.0`, el cuarto dígito que
Windows exige, y `scripts/build-msix-store.ps1` recibe `-Version`; `store.json`
solo guarda identidad. El script verifica que el manifiesto y `stefani.exe`
dentro del paquete anuncian el mismo número.

**Consecuencia**: un solo número (`v1.0.N` / `1.0.N.0` en MSIX y recursos Win32)
para About, binarios, instalador, paquetes y MSIX; ningún archivo editado a mano
en cada envío.

**Actualización Android**: `cmd/stampversion` también escribe `versionName`
(`1.0.N`) y un `versionCode` monótono (`major × 1.000.000 + minor × 1.000 +
patch`) en `build/android/app/build.gradle`. El job `android` del workflow
construye el APK arm64 con `wails3 task android:package ARCH=arm64`; los assets
publicados son Windows, MSIX y Android (sin builds de Linux ni macOS).

## ADR-037: login de Google de vuelta en YouTube Music y captura automática

**Contexto**: la ventana de inicio apuntaba `continue` a
`myaccount.google.com`; el flujo no dejaba las cookies de `.youtube.com`
(SAPISID) necesarias para InnerTube, así que cerrar y pulsar «Listo» no
conectaba la cuenta en el MSIX. Además la interfaz marcaba `locked` en cuanto
abría la ventana y mostraba «Listo» al instante, sin comprobar que la sesión
existiera.

**Decisión**: el `continue` del `ServiceLogin` es `https://music.youtube.com/`,
igual que en el reproductor de referencia. El backend sondea cada 500 ms la
copia del perfil mientras la ventana está abierta: primero busca el cookie
`SAPISID` de `.youtube.com` (`Client.HasSessionCookie`) y sólo entonces prueba la
sesión con `SignedIn` (InnerTube); cuando responde con nombre, cierra la ventana
y emite `account:closed`, y el frontend refresca y muestra «Cerrar sesión». El
DTO añade `connecting`; con la ventana abierta el botón queda deshabilitado como
«Inicié, estoy conectando» y no existe el paso manual «Listo». Cerrar la ventana
sin iniciar sesión vuelve a «Conectar».

**Consecuencia**: la sesión de YouTube Music se captura en el mismo proceso
(también dentro del MSIX) sin helper externo; el clic «Conectar» ya no finge
éxito y el estado conectado sólo aparece con cookies verificadas.

## ADR-038: inmersivo a 60 fps con render por hardware

**Contexto**: el fondo limitaba sus dibujos a 30 fps, el reloj de reproducción a
30 fps y la onda de progreso a 24 fps. Además `webviewArgs()` pasaba
`--disable-gpu --disable-gpu-compositing`, forzando WARP (Microsoft Basic Render
Driver): medido en el WebView2 real con Intel HD 530 daba 51.7 fps, p95 33.4 ms
y 29 frames > 20 ms en 3.5 s.

**Decisión**: WebView2 usa GPU por hardware por defecto (`STEFANI_SOFTWARE_WEBVIEW=1`
mantiene el modo software como escape). El fondo WebGL se redibuja en cada
`requestAnimationFrame` mientras suena (sin límite de 30 fps), con
`powerPreference: "high-performance"`, dither espacial estático y un solo draw
llamada; el reloj de reproducción publica en cada frame y la onda de progreso se
reconstruye a 60 fps con menos decimales. Siguen pausándose con reproducción en
pausa, pestaña oculta o `prefers-reduced-motion`.

**Consecuencia**: medido en la app real con Intel HD 530: **60.3 fps, media
16.65 ms, p95 16.8 ms, máximo 17 ms, 0 frames > 20 ms** durante 3.5 s con el
inmersivo, el fondo, el reloj y la onda activos; el texto karaoke y el pie
avanzan a la tasa del monitor.

## ADR-039: «Acerca de» con retrato del artista, galería y Songfacts

**Contexto**: la ficha del artista mostraba solo iniciales (la «R» de Radiohead)
y el panel dependía de Wikipedia y Wikidata, que muchas veces no traen el
significado ni curiosidades de la canción.

**Decisión**: `Wikipedia.Summary` guarda la miniatura de la página; el bloque del
artista la pinta como retrato circular con iniciales de respaldo. Commons
(`photos.go`) busca hasta cuatro fotos bitmap del artista con `extmetadata` y las
expone como `photos` en el `AboutDTO`; la galería del panel muestra una foto
grande, tres miniaturas y el crédito de licencia, enlazando a la página de cada
imagen. Songfacts (`songfacts.go`) busca `/facts/<artista>/<canción>` (con
búsqueda por título como respaldo), extrae los datos de `songfacts-results` y se
añade como fuente `songfacts` al prompt; si no hay artículo de Wikipedia puede
ser la fuente primaria. `Material.version = 2` refresca de forma perezosa las
pistas ya cacheadas y regenera el resumen una vez.

**Consecuencia**: la pista de Radiohead muestra su foto, cuatro fotos de gira en
la galería y datos de significado en español; la fuente y la licencia de cada
foto quedan enlazadas y verificadas contra las APIs reales.

## ADR-041: importación de listas de la cuenta con todas sus páginas

**Contexto**: la importación desde Listas > De tu cuenta se quedaba en unas 100
pistas aunque YouTube Music mostrara 195 o 373. `music.browsePages` ya seguía
continuaciones para el catálogo anónimo, pero `ytaccount.Client.PlaylistTracks`
(llamado primero cuando hay sesión) hacía un solo `browse` y devolvía solo la
primera página.

**Decisión**: `PlaylistTracks` sigue cada `continuationCommand.token` (o
`nextContinuationData.continuation`) con `{"continuation": token}` en el mismo
endpoint autenticado, deduplica tokens para no ciclar y limita a 1000 pistas. No
deduplica canciones dentro de la lista: una playlist es una secuencia y YouTube
puede repetir una canción; `SaveTrack` reutiliza la pista y `AddToPlaylist`
guarda cada posición. Un fallo en una continuación devuelve error en vez de
importar silenciosamente solo la primera página.

**Consecuencia**: verificado en vivo contra la cuenta: «Luis» importa 195/195 y
«Library Songs» 373/373 posiciones (355 canciones únicas + 18 repetidas).

## ADR-042: panel lateral único y redimensionable para letras, About y cola

**Contexto**: solo el panel de letras (`StudyPanel`) tenía borde arrastrable y
ancho persistido; About y Cola tenían anchos fijos (400 y 340 px) y repetían su
propio `<aside>`, así que cambiar de pestaña movía el layout.

**Decisión**: `SidePanel` (`components/layout/SidePanel.tsx`) concentra el
`<aside>`, el separador accesible (`role="separator"`, flechas, Inicio y doble
clic), los límites 320–1100 px y la persistencia en `stefani.lyrics.width`. Los
tres paneles lo usan como hijo directo de `.app-side-panel` (los efectos de
ventana siguen aplicando a `> aside`) y conservan solo su contenido y cabecera.
El ancho es compartido: estirar cualquiera deja el mismo ancho para los otros
dos al cambiar de pestaña.

**Consecuencia**: se eliminó la lógica de arrastre duplicada de `StudyPanel` y
los anchos fijos de About/Cola; tests de `SidePanel` y `QueuePanel` cubren
persistencia, reutilización, reset y límites.

## ADR-043: reintento transparente ante URLs de audio rechazadas

**Contexto**: una URL de googlevideo recién resuelta puede responder 403 aunque
`expire` siga vigente (edge o firma invalidada). El reproductor mostraba
«No se pudo cargar esta canción…» en pistas de álbumes aunque el resolvedor
devolvía una URL válida al instante.

**Decisión**: `media.Source` lleva un `Refresh` opcional (oculto a JSON y a los
bindings con `json:"-"`); `proxyRemote` detecta 403/410 del upstream, llama a
`Refresh` una vez y reintenta el mismo `Range`.
`App.ResolveAudioSource` implementa `Refresh` con `streamer.Recover` (yt-dlp
primero, luego InnerTube), que además actualiza la caché. El proxy no entrega
un 403 del edge al `<audio>` si el refresco puede resolverlo.

**Consecuencia**: verificado en la app real con una URL 403 en caché: el primer
`fetch('/media/...')` devolvió 206 tras refrescar y la URL de `streams.json` se
renovó.

## ADR-044: inicio de sesión en proceso ayudante con perfil liberado

**Contexto**: con el login dentro del proceso principal, WebView2 mantiene la
base de cookies bloqueada y las cookies de la sesión solo en memoria hasta que
sale el proceso del navegador; el vigilante no las veía y al cerrar la ventana
la sesión se perdía. El proceso separado anterior fallaba en MSIX porque se
lanzaba con `HideWindow`/`CREATE_NO_WINDOW`.

**Decisión**: `run()` acepta `--login <perfil> <url> <puerto>` y abre la ventana
con `webview-login/EBWebView` y `--remote-debugging-port=<puerto efímero>`. El
ayudante consulta `/json/list` y `Network.getAllCookies` por loopback hasta ver
`SAPISID` de `.youtube.com`, cierra la ventana y sale; el padre espera
`WaitProfileReleased` y llama a `account:closed` vía `eventSink` (el `Emitter`
ahora sí está conectado a `wailsApp.Event`). Al arrancar se migra una vez la
sesión de `webview` a `webview-login` si es más reciente. El lanzamiento no usa
`HideWindow` ni `CREATE_NO_WINDOW`; el ejecutable es GUI y la ventana aparece.

**Consecuencia**: verificado localmente: el ayudante detectó una sesión
existente en ~2 s, salió y liberó el perfil; cerrar la ventana a mano vuelve a
«Conectar» en Ajustes.

## ADR-045: artista real en tarjetas de Inicio

**Contexto**: las tarjetas de «Vuelve a escucharlo» traen
`Canción • Kevin Kaarl`; el frontend guardaba el primer segmento (`Canción`)
como artista. `SaveTrack` sobrescribía el artista y al pulsar el artista se
buscaba «Canción», cayendo en un artista equivocado.

**Decisión**: `ytaccount.ShelfItem`/`ShelfItemDTO` añaden `Artist` limpio
(descartando `Canción`, `Álbum`, `Single`… y la cola de visualizaciones);
`PlayShelfItem` limpia el artista y conserva los metadatos existentes si el
nuevo valor es genérico o vacío; `OpenArtist` rechaza placeholders. El frontend
usa `item.artist` en vez de trocear `subtitle`. Además, al arrancar,
`RepairPlaceholderArtists` corrige en segundo plano las filas antiguas con
artista `Canción` consultando el oEmbed público de YouTube (quita el sufijo
` - Topic`), sin tocar filas correctas.

## ADR-046: icono opaco de borde a borde

**Contexto**: el icono tenía esquinas redondeadas transparentes; en la barra de
tareas el acento azul de Windows se veía a través de ellas como un borde/halo.

**Decisión**: `build/appicon.png` se compone sobre el fondo `#0B0B0E` (sin
transparencia); `wails3 generate icons` regenera `build/windows/icon.ico` y los
assets del MSIX. Todos los fotogramas y logos quedan al 100 % opacos.

**Consecuencia**: comprobado que `icon.ico` (16–256 px), `appicon.png` y
`Square44x44Logo.png` / `Square150x150Logo.png` del MSIX tienen 0 píxeles
transparentes y ningún píxel azulado.

## ADR-047: volver al contorno redondeado de Stefani

ADR-046 queda reemplazada para el icono de la aplicación. `build/icon.svg` es
la fuente del icono redondeado, con alfa en las cuatro esquinas. La ventana, la
bandeja, el ejecutable, los paquetes y los iconos web usan el mismo símbolo.
El recurso PWA `maskable` conserva su fondo completo para que el sistema pueda
aplicar su propia máscara. Windows sigue decidiendo el fondo de su barra de tareas.

## ADR-048: MVP de Android sobre Wails 3 y WebView

**Contexto**: el proyecto ya incluía el esqueleto Android de Wails 3
(`build/android`). Reutilizar el backend Go y el frontend React evita portar a
Kotlin toda la lógica de música, cola, letras y almacenamiento. Las pruebas se
hacen con TinyDroid en Windows (Android 11, API 30), que ejecuta el APK en el
equipo anfitrión y usa Chrome/Chromium para las páginas web.

**Decisión**:

- Un solo `main.go` compila para Android como `libwails.so` (`arm64-v8a`) y
  registra `main` mediante el overlay de Wails. El paquete es
  `app.stefani.mobile`, la etiqueta `STEFANI` y los iconos salen de
  `build/appicon.png`.
- Los paths de configuración/datos van a `getFilesDir()/stefani`
  (`platform_android.go`); las claves de API usan el almacén seguro de Wails
  (`EncryptedSharedPreferences`) en lugar del keyring de escritorio.
- La importación de audio copia el archivo a una carpeta persistente
  content-addressed antes de importarlo, lo añade a la biblioteca y evita
  duplicados al reimportar el mismo archivo.
- El audio local se sirve por el puente de assets de Android con MIME detectado
  por bytes. El audio en línea no se proxya desde Go en Android: el backend
  devuelve una URL firmada fresca (`ResolvePlaybackURL`) y el `WebView` la carga
  directamente; así funciona el streaming/seek y no se bloquea el puente JNI.
- El grafo de Web Audio se omite en Android porque googlevideo no envía CORS y
  el audio saldría silenciado; se usa el `<audio>` nativo.
- En pantallas estrechas el panel compartido de letra/cola/info se abre como
  hoja a pantalla completa. La cuenta de Google y el actualizador de escritorio
  se ocultan en Android.
- Los tasks Android admiten Windows en el NDK (`windows-x86_64`, `.cmd`) y
  llaman al wrapper con `sh ./gradlew`.

**Consecuencia**: APK debug arm64 funcional en TinyDroid con búsqueda,
reproducción local y en línea, importación persistente, ajustes y panel móvil.
Quedan para siguientes iteraciones la reproducción en segundo plano, la cuenta
de Google, el botón Atrás y la firma/CI de release.

## ADR-049: Spec Driven Development con Spec Kit

**Contexto**: STEFANI ya tiene una arquitectura y convenciones estables (Go +
Wails 3, React 19 + TypeScript + Tailwind 4, SQLite, escritorio Windows, MSIX
y Android) y necesita que las features nuevas y los bugs se especifiquen antes
de codificar sin perder esas reglas.

**Decisión**:

- Integrar Spec Kit (`specify` 1.5.1) con `specify init --here --integration
  hermes --script py --non-interactive --force`; los scripts Python son los
  únicos compatibles con el entorno MSYS/Python de este host.
- Instalar las extensiones `bug` y `assess` y dejar la constitución del proyecto
  en `.specify/memory/constitution.md` (v1.0.0), basada en las reglas reales
  del repo, no en ideales genéricos.
- Las features usan `speckit-specify` → `speckit-plan` → `speckit-tasks` →
  `speckit-implement` → `speckit-converge`; los bugs usan `speckit-bug-*` y las
  ideas `speckit-assess-*`. La guía operativa está en `docs/SPEC_KIT.md`.
- `.specify/feature.json` es estado local de la feature activa y queda fuera de
  git; `.specify/` (plantillas, memoria, scripts y extensiones) sí se versiona.

**Consecuencia**: las especificaciones, planes, tareas y reportes de bug viven
en el repo y cualquier plan debe comprobar la constitución antes de ejecutarse.
No se añadió ninguna dependencia de runtime a la app.

## ADR-050: descargas offline de audio para uso personal

**Contexto**: STEFANI ya reproduce audio en línea de YouTube Music y tiene
importación local persistente en Android, pero la constitución v1.0.0 prohibía
descargar audio de plataformas externas. El usuario pidió paridad con un
reproductor de escritorio de código abierto que guarda el stream de audio de
YouTube etiquetado en disco para escucharlo sin conexión. Ese proyecto es un
cliente de escritorio no oficial, GPL-3.0, y no resuelve las obligaciones de
términos de servicio; STEFANI necesita una decisión explícita para su propio
alcance.

**Decisión**:

- Enmendar la constitución a v2.0.0 para permitir descargas offline de audio
  desde las fuentes en línea que el usuario ya puede reproducir, solo para uso
  personal, sin evadir DRM, sin redistribuir contenido y sin sustituir una
  suscripción de YouTube Music.
- Mantener la prohibición de evasión de DRM, redistribución y descarga de video;
  las descargas se limitan al audio accesible por la sesión o el resolvedor
  existente en cada plataforma.
- Tratar las descargas como una feature nueva (`003-offline-downloads`) que
  cubre escritorio y Android, con archivos parciales que nunca cuentan como
  descarga, metadatos/portada/letra disponibles sin red, gestión de espacio y
  reproducción offline.
- No copiar código del proyecto de referencia: su licencia GPL-3.0 impondría
  obligaciones al proyecto; se estudia su comportamiento y se implementa desde
  la arquitectura de STEFANI.
- Actualizar `LICENSES.md`, `STORE.md`, `README.md` y la documentación de
  plataforma cuando la feature se implemente, para no anunciar antes de que
  exista.

**Consecuencia**: la descarga offline deja de estar prohibida por constitución,
pero sigue siendo una decisión de producto con riesgo de términos de servicio y
de certificación de la Microsoft Store; el plan y las tareas deben incluir esa
revisión. La importación local existente no cambia y sigue siendo la vía
compatible para audio propio.

## ADR-051: audio Android por loopback y catálogo público sin cuenta

**Contexto**: Android reproducía audio directo desde `googlevideo` sin CORS y
por eso Web Audio estaba desactivado; además `OpenArtist`/`OpenCollection`
dependían de `ytaccount`, que en Android devolvía `ErrUnsupported`. El usuario
pidió paridad de audio y que artistas, mixes y recomendaciones funcionaran sin
cuenta, con login de Google opcional.

**Decisión**:

- Arrancar el servidor loopback de `internal/media` también en Android, exponer
  `/health` con token y usar `ResolvePlaybackURL(..., processed)` para entregar
  URL loopback con CORS cuando el sondeo funciona; si falla, mantener el fallback
  directo/asset sin adjuntar Web Audio.
- Leer artistas, álbumes, playlists públicas y mixes con `internal/catalog` e
  InnerTube anónimo; `ytaccount` conserva solo lo personal y el fallback de
  playlists privadas.
- Mantener la cuenta como opcional: `GoogleLoginActivity` captura la sesión en
  un WebView dedicado y la guarda en `EncryptedSharedPreferences` bajo
  `stefani:ytaccount.session`; si Google bloquea el flujo, se avisa y las
  funciones públicas/locales siguen disponibles.
- Reutilizar `AudioPanel`, `audioStore`, `playback_history` y el esquema de
  `audio.settings`; sin migraciones, permisos ni dependencias nuevas.

**Consecuencia**: el procesamiento de audio depende de que el loopback sea
alcanzable (TinyDroid no lo es y usa fallback); el login real de Google en
Android debe validarse en dispositivo físico y puede ser bloqueado por el
proveedor. La spec `005-android-audio-account` y su `validation.md` documentan
ambas limitaciones.


## ADR-052: presupuesto de recursos, actividad compartida y fidelidad visible

**Contexto**: la app tenía varios bucles `requestAnimationFrame` independientes, listas que montaban todas las filas y un refresco de descargas que reconciliaba archivos en cada evento; la spec 007 exige reducir CPU, GPU y RAM en escritorio y móvil sin perder funciones ni calidad visible.

**Decisión**: un store de actividad y un scheduler rAF compartido; pausa de trabajo visual en reposo/oculto/segundo plano/bloqueo con reanudación sincronizada; ventana ligera para listas largas; caché de portada acotada; cota de la caché de sesión de grabaciones y reconciliación de descargas solo con cola inactiva; señales nativas `window:visibility` y `android:MemoryPressure`; medición local con presupuestos comparables. No se reduce dinámicamente la calidad visible.

**Consecuencia**: la apariencia y las funciones se conservan; las mejoras reales se demuestran con el arnés local y las pruebas deterministas. Las métricas de GPU/TinyDroid y la línea base móvil pueden quedar como limitaciones documentadas si el entorno no las permite.
