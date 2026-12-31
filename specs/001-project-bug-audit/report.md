# Auditoría integral de bugs — STEFANI

## Resumen ejecutivo

- **Auditoría**: `2026-12-31-project-bug-audit` — 2026-12-31 — revisión base `9616867` en `main` — estado `final` — alcance: escritorio, Android, núcleo Go, frontend, biblioteca/playlists, persistencia/privacidad, build/release/CI, documentación y pruebas.
- **Conteo por severidad**: `crítica: 0` · `alta: 0` · `media: 5` · `baja: 3`.
- **Conteo por confianza**: `confirmado: 6` · `probable: 2` · `posible: 0` · `no reproducible: 0`.
- **Top 5 (por prioridad/severidad)**:
  1. **F-001** — Las búsquedas fuera de orden muestran resultados de una consulta anterior (`P3`, media, confirmado, `hotfix`).
  2. **F-003** — PlayShelfItem y OpenCollection marcan pistas como reproducibles sin comprobar el gate de reproducción en línea (`P3`, media, confirmado, `hotfix`).
  3. **F-005** — CI no ejecuta las pruebas del paquete raíz (`P3`, media, confirmado, `hotfix`).
  4. **F-006** — Android vuelve a pedir permiso de notificaciones en cada actualización del reproductor (`P4`, media, probable, `plan`).
  5. **F-007** — El fallback del selector de archivos Android puede saltarse la validación de URIs (`P4`, media, probable, `hotfix`).

No se modificó código de producto, datos del usuario ni artefactos de release durante la auditoría. Los únicos archivos del repositorio modificados por la feature son los de `specs/001-project-bug-audit/`.

## Mapa de cobertura

| Área | Rutas | Nivel | Verificación | Hallazgos | Limitaciones |
|---|---|---|---|---|---|
| COV-01 · Escritorio/UI y frontend compartido | `frontend/src/`, `frontend/src/styles/` | Parcial | V-005, V-006, V-007, V-009; revisión estática dirigida de flujos críticos; sin revisión línea por línea de los 157 archivos | F-002 | L-005 |
| COV-02 · Reproducción, medios, música y cuenta | `internal/media/`, `internal/music/`, `internal/ytaccount/`, `frontend/src/audio/`, `frontend/src/stores/playerStore.ts`, `platform*.go` | Parcial | V-002, V-004, V-007, V-008; revisión estática dirigida de streams, resolve y recuperación | F-003 | L-003 |
| COV-03 · Letras, fonética, traducción e IA | `internal/lyrics/`, `internal/phonetics/`, `internal/translator/`, `internal/ai/`, `frontend/src/components/lyrics/` | Parcial | V-002, V-005, V-007; revisión estática de proveedores, parseo LRC y fallbacks | ninguno | L-004 |
| COV-04 · Biblioteca, playlists y búsqueda | `internal/storage/`, `internal/app/app.go`, `internal/app/collection.go`, `frontend/src/features/library/`, `frontend/src/features/playlists/`, `frontend/src/stores/appStore.ts` | Parcial | V-002, V-005, V-007, V-009; revisión estática de búsqueda, importación y membresías | F-001, F-004 | — |
| COV-05 · Persistencia y privacidad | `internal/storage/migrations/`, `internal/secret/`, `internal/config/`, `docs/SECURITY.md` | Parcial | V-002, V-004; revisión estática de migraciones, consultas y almacenamiento de credenciales | ninguno | — |
| COV-06 · Android (nativa, puente y Gradle) | `build/android/`, `platform_android.go`, `frontend/src/features/mobile/` | Parcial | Revisión estática de Java/Gradle/manifiesto/Taskfile; V-005, V-007; V-011 | F-006, F-007 | L-001 |
| COV-07 · Build, release y CI | `.github/workflows/`, `build/`, `scripts/`, `cmd/stampversion/`, `cmd/fetchytdlp/` | Parcial | V-003, V-004; revisión estática de ambos workflows, firma, stamps y empaquetado | F-005 | L-002 |
| COV-08 · Documentación | `README.md`, `docs/` | Parcial | Revisión estática de README, arquitectura, pruebas, seguridad, decisiones y proveedores; contraste con código y tests | F-008 | — |
| COV-09 · Pruebas | `**/*_test.go`, `frontend/src/**/*.test.ts*`, `frontend/e2e/**` | Completa | V-001, V-002, V-003, V-004, V-005, V-006, V-007 | ninguno | — |

## Estado de las pruebas

| ID | Comando/prueba | Área | Resultado | ¿Previo? | Notas |
|---|---|---|---|---|---|
| V-001 | `go vet ./...` | Global Go | Pasó | No | Sin hallazgos; ~7 s. |
| V-002 | `go test ./internal/... -count=1` | Go interno | Pasó | No | 12 paquetes con pruebas OK (4 sin archivos de prueba: brand, domain, executil, secret); ~70 s. |
| V-003 | `go test ./cmd/stampversion -count=1` | Versión | Pasó | No | OK; incluye sellado de `build/android/app/build.gradle`. |
| V-004 | `go test . -count=1` | Go raíz | Pasó | No | 6 pruebas; CI no las ejecuta (F-005). |
| V-005 | `pnpm test` | Frontend unitario | Pasó | No | 34 archivos, 247 pruebas; ~36 s. |
| V-006 | `pnpm exec tsc --noEmit` | Tipos | Pasó | No | Sin errores. |
| V-007 | `pnpm exec playwright test` | E2E | Pasó | No | 44 pruebas, 2.5 min; se limpió el perfil temporal antes de correr. |
| V-008 | `go test ./internal/app -run TestAuditPlayShelfItemRespectsPlayableGate -count=1` | Reproducción F-003 | Falló | No | Prueba temporal retirada; fallo esperado: `playable=true` y `audioURL=/media/ytmusic:dQw4w9WgXcQ` con reproducción online deshabilitada. |
| V-009 | `pnpm exec vitest run src/stores/__audit_tmp.test.ts` | Reproducción F-001/F-002 | Falló | No | Prueba temporal retirada; 2 fallos esperados: resultado `A` bajo consulta `B` y aviso nuevo cerrado antes de tiempo. |
| V-010 | `go test ./internal/app -run TestAuditParsePlaylistURLRejectsLookalikeHost -count=1` | Reproducción F-004 | Falló | No | Prueba temporal retirada; host señuelo aceptado y devuelto `PL1234567890`. |
| V-011 | `adb devices` | Android runtime | Omitido | No | Sin dispositivos, emulador ni TinyDroid conectados; ver L-001. |
| V-012 | Verificación de solo lectura (`git diff` de producto, hash de DB, `HEAD` vs revisión base, temporales) | Global | Pasó | No | Cero diff en producto; hash de `stefani.db` sin cambios (`4b1a683b…`); `HEAD` = `9616867`; temporales de Playwright y logs de reproducción retirados. |

No hubo fallos previos en la línea base. Los `Falló` de V-008 a V-010 son reproducciones controladas de defectos, no fallos de la línea base.

## Hallazgos priorizados

### F-001 — Las búsquedas fuera de orden muestran resultados de una consulta anterior

- **Área / plataforma**: COV-04 · shared
- **Categoría**: funcional
- **Severidad**: media
- **Confianza**: confirmado
- **Prioridad**: P3
- **Precondiciones**: el usuario inicia dos búsquedas sucesivas y la respuesta de la primera llega después de la segunda (latencia variable o red lenta).
- **Pasos de reproducción**:
  1. Invocar `useApp.getState().search("A")` y, sin esperar, `search("B")`.
  2. Resolver la promesa de `B` antes que la de `A`.
  3. Observar `searchQuery` y `searchResult` en el store.
- **Resultado esperado**: `searchQuery` y `searchResult.query` valen `B`; la respuesta vieja de `A` se ignora.
- **Resultado observado**: `searchQuery` queda en `B`, pero `searchResult.query` queda en `A` (`expected 'A' to be 'B'` en la prueba de reproducción). En móvil, `settled` pasa a `false` y se muestra el estado de error para una búsqueda que sí había respondido.
- **Evidencia**: prueba temporal con Vitest (`src/stores/__audit_tmp.test.ts`, retirada tras la reproducción): dos búsquedas, `B` resuelve primero y `A` después; aserción falla con `expected 'A' to be 'B'`. Referencia: `frontend/src/stores/appStore.ts:L411-424`.
- **Impacto**: el desplegable de búsqueda puede mostrar y reproducir pistas de una consulta anterior bajo el texto de la consulta actual; en móvil puede mostrar «No se pudo buscar» tras una respuesta válida.
- **Remediación sugerida**: añadir un contador de secuencia (`searchSeq`) en `appStore`: incrementarlo antes de cada búsqueda, guardar el valor local y descartar respuestas (éxito y error) cuyo `seq` ya no sea el actual; añadir una prueba unitaria de respuestas fuera de orden.
- **Causa raíz / duplicados**: `shared/appstore-search-race`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

### F-003 — PlayShelfItem y OpenCollection marcan pistas como reproducibles sin comprobar el gate de reproducción en línea

- **Área / plataforma**: COV-02 · shared
- **Categoría**: funcional
- **Severidad**: media
- **Confianza**: confirmado
- **Prioridad**: P3
- **Precondiciones**: la reproducción en línea está deshabilitada o `yt-dlp`/InnerTube no están disponibles; el usuario abre una tarjeta de colección o recomendación de YouTube Music.
- **Pasos de reproducción**:
  1. Crear una app con `Features.YouTubeMusic=false` y un `streamer` sin binario (`newTestEnv`).
  2. Llamar `PlayShelfItem("dQw4w9WgXcQ", "Song", "Artist", "")`.
  3. Revisar `Playable` y `AudioURL` en el DTO devuelto.
- **Resultado esperado**: `Playable=false` y `AudioURL=""`, igual que `Track()`/`Search()` cuando `streamable()` es falso.
- **Resultado observado**: devuelve `playable=true` y `audioURL="/media/ytmusic:dQw4w9WgXcQ"`; `OpenCollection` también usa `track.ProviderID != ""` como cuarto argumento de `toTrackDTO` en `L120`.
- **Evidencia**: prueba Go temporal (`TestAuditPlayShelfItemRespectsPlayableGate`, retirada): fallo con `playable=true` y audio URL cuando la reproducción online estaba deshabilitada. Referencia: `internal/app/collection.go:L114-120`, `L143-185`; `internal/app/dto.go:L346-371`.
- **Impacto**: la UI habilita el botón de reproducir y reproduce una pista que luego falla en `ResolvePlaybackURL`/`ResolveAudioSource`; el usuario recibe un error evitable y el estado `playable` deja de ser confiable.
- **Remediación sugerida**: usar `a.streamable(track)` (o `a.trackDTO(track, false, false)`) en `PlayShelfItem` y `OpenCollection` en lugar de `track.ProviderID != ""`; añadir pruebas con la bandera apagada y sin `yt-dlp`.
- **Causa raíz / duplicados**: `shared/online-playable-gate`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

### F-005 — CI no ejecuta las pruebas del paquete raíz

- **Área / plataforma**: COV-07 · release
- **Categoría**: build
- **Severidad**: media
- **Confianza**: confirmado
- **Prioridad**: P3
- **Precondiciones**: un cambio en los archivos Go de la raíz (`main.go`, `platform*.go`, `login_*`, `taskbar_*`) se envía a `main` o a un PR.
- **Pasos de reproducción**:
  1. Revisar los pasos del job `go` en `.github/workflows/ci.yml`.
  2. Comparar con `go test . -list .` en local.
- **Resultado esperado**: el CI ejecuta todas las pruebas Go, incluido el paquete raíz.
- **Resultado observado**: el job solo ejecuta `go vet ./...`, `go test ./internal/... -count=1` y `go test ./cmd/stampversion -count=1`; las 6 pruebas de la raíz (`TestLoginLifecycle`, `TestLoginWindowDisablesDeviceBoundSessions`, `TestWebviewArgsPreferHardwareAndAllowSoftwareFallback`, `TestCompactStartupSize`, `TestTaskbarThumbnailButtonsAreNativeSize`, `TestTaskbarThumbnailActionsRespectPlaybackState`) no corren.
- **Evidencia**: `.github/workflows/ci.yml:L43-50`; salida local de `go test . -list .` con las 6 pruebas; V-004 pasa localmente.
- **Impacto**: regresiones en flags de login/ventana, startup compacto o taskbar pueden fusionarse sin que CI las detecte.
- **Remediación sugerida**: añadir `go test . -count=1` al job `go` después de las pruebas internas (o cambiar a `go test ./... -count=1` con las pruebas `Live` ya omitidas por defecto).
- **Causa raíz / duplicados**: `ci/root-go-tests-missing`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

### F-006 — Android vuelve a pedir permiso de notificaciones en cada actualización del reproductor

- **Área / plataforma**: COV-06 · android
- **Categoría**: funcional
- **Severidad**: media
- **Confianza**: probable
- **Prioridad**: P4
- **Precondiciones**: Android 13+ (API 33), permiso `POST_NOTIFICATIONS` no concedido y reproducción en curso.
- **Pasos de reproducción**:
  1. En un dispositivo/emulador Android 13+, reproducir una pista sin conceder el permiso de notificaciones.
  2. Observar las llamadas de `MediaSessionBridge` a `sendAndroidPlayback` (metadata/estado inmediato y refresco cada 5 s).
  3. Observar que `WailsBridge.updatePlayback` ejecuta `activity.requestPermissions(...)` en cada llamada mientras el permiso siga denegado.
- **Resultado esperado**: el permiso se solicita una sola vez (o cuando el usuario activa la reproducción), no en cada actualización de estado.
- **Resultado observado**: no hay bandera de «solicitado»; cada `updatePlayback` con el permiso no concedido vuelve a llamar a `requestPermissions` (`WailsBridge.java:L186-189`), mientras `MediaSessionBridge.tsx:L68-121` envía actualizaciones cada 5 s durante la reproducción.
- **Evidencia**: referencia estática `build/android/app/src/main/java/com/wails/app/WailsBridge.java:L181-209` y `frontend/src/player/MediaSessionBridge.tsx:L68-121`; revisión estática sin dispositivo (L-001).
- **Impacto**: solicitudes de permiso repetidas, ruido en la actividad y posible reaparición del diálogo tras cada actualización; experiencia deficiente en el primer uso.
- **Remediación sugerida**: registrar una bandera por actividad/sesión (o usar Activity Result API) y solicitar el permiso una vez al iniciar la primera reproducción; no solicitar desde cada `updatePlayback`. Validar en Android 13+ (L-001).
- **Causa raíz / duplicados**: `android/notification-permission-repeat`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: plan

### F-007 — El fallback del selector de archivos Android puede saltarse la validación de URIs

- **Área / plataforma**: COV-06 · android
- **Categoría**: seguridad
- **Severidad**: media
- **Confianza**: probable
- **Prioridad**: P4
- **Precondiciones**: un selector de documentos de terceros devuelve un resultado que no supera la validación de `content://` o devuelve una URI `file://` en el resultado.
- **Pasos de reproducción**:
  1. Revisar `MainActivity.onActivityResult` para `WEBVIEW_FILE_CHOOSER_REQUEST` (`L619-650`).
  2. Observar que cuando `results == null` se llama a `FileChooserParams.parseResult(resultCode, data)` sin volver a aplicar `isFileChooserUriSafe`.
- **Resultado esperado**: cualquier URI devuelta al callback del WebView pasa por `isFileChooserUriSafe` y solo se aceptan `content://`.
- **Resultado observado**: el fallback puede devolver URIs sin validar (por ejemplo `file://`) directamente a `webViewFileChooserCallback.onReceiveValue(results)`; la comprobación de `content://` solo cubre la rama principal.
- **Evidencia**: revisión estática `build/android/app/src/main/java/com/wails/app/MainActivity.java:L619-650` y `L692-701`; sin prueba en dispositivo (L-001).
- **Impacto**: un selector malicioso podría hacer que la WebView reciba una URI `file://` apuntando a datos privados de la app; el riesgo queda acotado porque la página es local y el flujo de importación valida el contenido, pero rompe la frontera de seguridad declarada.
- **Remediación sugerida**: validar cada URI también en el resultado de `FileChooserParams.parseResult` (filtrar con `isFileChooserUriSafe` y descartar el resto), o eliminar el fallback inseguro; añadir prueba instrumental con un picker que devuelva `file://`.
- **Causa raíz / duplicados**: `android/file-chooser-fallback-validation`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

### F-002 — Un aviso anterior puede cerrar antes de tiempo un aviso nuevo

- **Área / plataforma**: COV-01 · shared
- **Categoría**: funcional
- **Severidad**: baja
- **Confianza**: confirmado
- **Prioridad**: P4
- **Precondiciones**: dos notificaciones (`notify`) se emiten con menos de 5,2 s de diferencia.
- **Pasos de reproducción**:
  1. Llamar `useApp.getState().notify("ok", "first")`.
  2. Avanzar 1 s y llamar `notify("ok", "second")`.
  3. Avanzar 4,3 s (el temporizador de `first` dispara a los 5,2 s totales) y leer `toast`.
- **Resultado esperado**: el toast `second` permanece visible hasta 5,2 s después de su propia emisión.
- **Resultado observado**: el temporizador de `first` compara contra la variable global `toastId` ya actualizada y borra el toast `second` (`expected undefined to be 'second'`).
- **Evidencia**: prueba temporal con Vitest (`src/stores/__audit_tmp.test.ts`, retirada) con temporizadores falsos; aserción falla. Referencia: `frontend/src/stores/appStore.ts:L735-741`.
- **Impacto**: avisos de error o confirmación desaparecen antes de lo previsto cuando hay notificaciones encadenadas.
- **Remediación sugerida**: capturar el id local (`const id = ++toastId`) y comprobar `get().toast?.id === id` dentro del temporizador; opcionalmente guardar el timer y cancelarlo al mostrar un aviso nuevo.
- **Causa raíz / duplicados**: `shared/toast-timer-id`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

### F-004 — parsePlaylistURL acepta hosts que solo contienen «youtube.com» en el nombre

- **Área / plataforma**: COV-04 · escritorio
- **Categoría**: seguridad
- **Severidad**: baja
- **Confianza**: confirmado
- **Prioridad**: P4
- **Precondiciones**: el usuario pega una URL de un dominio señuelo con el parámetro `list`.
- **Pasos de reproducción**:
  1. Llamar `parsePlaylistURL("https://youtube.com.evil.test/playlist?list=PL1234567890")`.
  2. Observar el resultado.
- **Resultado esperado**: error de validación por host ajeno a YouTube/YouTube Music.
- **Resultado observado**: devuelve `PL1234567890` sin error porque `strings.Contains(host, "youtube.com")` acepta cualquier host que contenga la subcadena.
- **Evidencia**: prueba Go temporal (`TestAuditParsePlaylistURLRejectsLookalikeHost`, retirada): fallo con id `PL1234567890`. Referencia: `internal/app/app.go:L763-781` (validación de host en `L772-775`).
- **Impacto**: la validación de URL de playlist es evadible y acepta dominios que el usuario no pretendía; el impacto real está acotado porque solo se extrae el parámetro `list` y la petición se hace a YouTube, pero debilita la frontera de entrada y confunde el diagnóstico.
- **Remediación sugerida**: validar `parsed.Hostname()` con igualdad exacta para `youtube.com`/`youtu.be` y sufijo con punto para subdominios (`music.youtube.com`, `www.youtube.com`, `m.youtube.com`); rechazar el resto.
- **Causa raíz / duplicados**: `desktop/playlist-url-host-validation`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

### F-008 — Textos de proveedor y aviso de importación niegan la reproducción en la app

- **Área / plataforma**: COV-08 · shared
- **Categoría**: documentación
- **Severidad**: baja
- **Confianza**: confirmado
- **Prioridad**: P5
- **Precondiciones**: reproducción en línea disponible (`yt-dlp` o InnerTube).
- **Pasos de reproducción**:
  1. Abrir Ajustes/estado de proveedores o importar una playlist de YouTube Music.
  2. Leer los mensajes de estado/aviso.
  3. Comparar con el comportamiento real: `TestOnlinePlaybackStreamsWithYtDlp` reproduce una pista YT Music dentro de la app mediante `/media/<id>`.
- **Resultado esperado**: el texto indica que la búsqueda y reproducción en línea están disponibles cuando el streamer está operativo, o explica la condición si no lo está.
- **Resultado observado**: `app.go:L275` dice «La reproduccion queda en la app oficial», `app.go:L751` repite «La reproduccion sigue en la app oficial» al importar y `ytmusic.go:L234` etiqueta las pistas como «Catalogo solamente: abre la pista en YouTube Music para escucharla». Son mensajes obsoletos frente a la reproducción en línea actual.
- **Evidencia**: referencias anteriores y `internal/app/app_test.go` (`TestOnlinePlaybackStreamsWithYtDlp`), que prueba la reproducción en línea en la app; V-002 pasa.
- **Impacto**: el usuario puede creer que la app no reproduce YouTube Music y no usar la función; los mensajes contradicen el comportamiento real y la documentación de reproducción en línea.
- **Remediación sugerida**: actualizar los textos para distinguir «catálogo activo, reproducción en línea disponible/no disponible» y retirar «la reproducción sigue en la app oficial» cuando el streamer esté operativo; ajustar pruebas de copy si existe alguna.
- **Causa raíz / duplicados**: `copy/ytmusic-playback-official-only`; ninguno.
- **Vigencia**: vigente (revisión `9616867`).
- **Siguiente paso**: hotfix

## Limitaciones

| ID | Área | Qué no se verificó | Motivo | Verificación necesaria |
|---|---|---|---|---|
| L-001 | COV-06 | Ejecución del APK en Android real/TinyDroid/emulador; permiso de notificaciones y selector de archivos en runtime. | `adb devices` no mostró dispositivos/emulador y la auditoría no compiló/instaló APK para no generar artefactos. Motivo/impacto: F-006 y F-007 quedan `probable` y el runtime Android no está cubierto. | Instalar `stefani-android-arm64.apk` en TinyDroid/Android 13+ y ejecutar los pasos de F-006 y F-007. |
| L-002 | COV-07 | Ejecución real de `release.yml`, firma MSIX y publicación de assets. | La auditoría es de solo lectura y no dispara releases ni usa certificados; el pipeline se revisó estáticamente. Impacto: F-005 está confirmado, pero la integración de release/MSIX no se ejecutó en esta sesión. | Disparar `release.yml` en una rama de prueba y validar assets/checksums/MSIX; repetir solo si se cambia el pipeline. |
| L-003 | COV-02 | Reproducción con cuenta real de YouTube Music, `yt-dlp`/InnerTube en vivo y red real. | No se usaron credenciales/cuentas reales; las pruebas `Live` están omitidas por defecto. Impacto: los flujos en línea se verificaron con fakes/tests, no end-to-end contra Google. | Probar con una cuenta de prueba y `yt-dlp`/red reales; incluir F-003/F-004 en la matriz. |
| L-004 | COV-03 | Llamadas reales a proveedores de IA y traducción en vivo. | `STEFANI_DISABLE_AI=1`/sin clave en el entorno de pruebas. Impacto: se verificó lógica, parseo y fallbacks locales, no respuestas reales de proveedores. | Configurar una clave de prueba y ejecutar anotación/traducción con los proveedores soportados. |
| L-005 | COV-01 | Ejecución de la app nativa Wails (ventana, tray, efectos de ventana) y smoke manual de escritorio. | La validación se hizo con build `server`, Playwright y pruebas Go; no se abrió una sesión gráfica nativa. Impacto: la UI nativa y los efectos de ventana no se verificaron en runtime. | Ejecutar el binario nativo y el smoke de escritorio (ventana, tray, material de ventana) en una sesión Windows interactiva. |

## Próximos pasos

1. **F-001** — `hotfix`: aplicar token de secuencia a `appStore.search` y cubrir con test de respuestas fuera de orden.
2. **F-003** — `hotfix`: usar `streamable()` en `PlayShelfItem` y `OpenCollection`; añadir tests con reproducción online desactivada.
3. **F-005** — `hotfix`: agregar `go test . -count=1` al job Go de CI.
4. **F-006** — `plan`: rediseñar la solicitud de `POST_NOTIFICATIONS` para que ocurra una sola vez por sesión/acción y validarla en dispositivo.
5. **F-007** — `hotfix`: revalidar el resultado del fallback de `FileChooserParams.parseResult` o eliminarlo; probar con un picker que devuelva `file://`.
6. **F-002, F-004 y F-008** — `hotfix`/documentación: corregir el id del temporizador de toast, la validación de host de playlists y los textos obsoletos de reproducción en línea.

La auditoría no aplicó ninguna de estas correcciones; cada hallazgo queda documentado con su acción recomendada para la siguiente iteración.
