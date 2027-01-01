# Contrato: UI móvil de Audio y Cuenta

**Feature**: `005-android-audio-account` | **Alcance**: `MobileSettingsView`, `MobileHome`, reutilización de `AudioPanel` y estados de cuenta.

## 1. Ajustes > Audio (`MobileAudioSection`)

- Reutiliza `AudioPanel` dentro de `.m-settings-detail`; oculta su `SectionTitle` de escritorio para que la cabecera móvil sea el único título.
- Muestra, en este orden:
  1. Salida: normalizar volumen, mono, balance, fundido entre canciones.
  2. Ecualizador: interruptor, preset (12 presets + Personalizado), curva, 10 bandas (31 Hz–16 kHz), preamplificador y restablecer.
  3. Audio espacial: interruptor, 6 modos (Apagado, Suave, Órbita, Ancho, Inmersivo, Personalizado), intensidad, mezcla, velocidad, distancia, reverberación, amplitud estéreo, dirección y restablecer.
- **Guardado inmediato**: cada cambio aplica y persiste; no hay botón «Guardar cambios» ni aviso de cambios sin guardar.
- **Estados**:
  - `loading`: esqueleto/espacio reservado, sin saltos.
  - `ready` (`processingEnabled=true`): controles activos; el resumen del hub muestra «Ecualizador y audio espacial».
  - `unsupported` (`processingEnabled=false`): aviso visible «Este entorno no permite procesar el audio; la reproducción sigue sin efectos», controles deshabilitados o aviso, sin ocultar el resto de Ajustes.
- **Accesibilidad**: objetivos táctiles ≥44 px (los controles existentes de `Slider`/`Switch` se adaptan), etiquetas accesibles, contraste AA en los nueve temas, sin scroll horizontal a 360 px y 200 % de escala de texto, textos en español.
- El panel no bloquea la reproducción al abrirse; si el grafo no estaba adjunto y el procesamiento está disponible, se adjunta al abrir.

## 2. Ajustes > Cuenta (`MobileAccountSection`)

Estados visibles y acciones:

| Estado | Texto/acción |
|---|---|
| Sin cuenta (`connected=false`, `connecting=false`) | «Cuenta de Google»; explicación: «Opcional. Conéctala para ver tus playlists, recomendaciones y “Escuchar de nuevo” de tu cuenta. La búsqueda, los artistas y el audio local funcionan sin cuenta.» Botón **Conectar**. |
| Conectando (`connecting=true`) | Botón deshabilitado «Inicié, estoy conectando» / «Conectando…»; sin botón de cancelar obligatorio; el WebView de login se cierra y vuelve al estado anterior si se cancela. |
| Conectada | Avatar circular, nombre, correo, número de playlists; botón **Cerrar sesión**; lista de playlists de la cuenta con acción **Importar**. |
| Bloqueada (`loginIssue=blocked`) | Aviso: «Google no permite iniciar sesión dentro de la app en este dispositivo. Puedes seguir usando la búsqueda, tus listas y el audio local sin cuenta.» Botón **Conectar** disponible para reintentar; cuenta no conectada. |
| Cancelada/cerrada/red | Aviso breve («No se completó el inicio de sesión. Puedes intentarlo de nuevo.»); botón **Conectar** habilitado. |
| Caducada (`expired=true`) | «La sesión caducó. Vuelve a conectar tu cuenta.» Botón **Conectar**; las funciones públicas y locales siguen. |

- Nunca mostrar cookies, tokens, contraseñas, URLs de login ni detalles técnicos.
- La sección no es un formulario: no hay campos de correo/contraseña en la app; el login ocurre en el WebView nativo.
- Al cerrar sesión se limpian playlists/feed de cuenta de la UI; la biblioteca local, descargas e historial permanecen.
- Objetivos táctiles ≥44 px, temas existentes, 200 % de texto, sin desbordes; la tarjeta de cuenta en escritorio no cambia.

## 3. Inicio móvil (`MobileHome`)

- Sin cuenta: «Escuchado hace poco» se muestra desde `recently` local (aunque no haya red para pistas locales/descargadas); no aparece ningún aviso de cuenta.
- Con cuenta: se muestran las filas de `homeFeed`; la fila «Escuchar de nuevo» se fusiona con `recently` por `provider:providerId`, primero las de cuenta y luego las locales que falten.
- Acción de mix desde una pista (menú contextual o acción de la cola/reproductor): llama a `AutoplayTracks` y añade/inicia las canciones relacionadas; no exige cuenta. Si no hay radio, muestra «No hay un mix disponible para esta canción» y conserva la cola.
- Las tarjetas de artista/álbum/playlist/mix abren `OpenArtist`/`OpenCollection`; un fallo público muestra estado vacío/error comprensible, nunca «cuenta» ni «Windows».

## 4. Pruebas de UI

- Vitest: `MobileAudioSection` renderiza `AudioPanel` en `ready` y aviso en `unsupported`; no hay botón Guardar; cambios llaman a `useAudio` y persisten; `MobileAccountSection` cubre todos los estados y textos; `MobileHome` fusiona/deduplica historial.
- Playwright (`?mobile=1`): abrir Ajustes > Audio, ver controles; simular `AudioCapabilities` falso y ver aviso; Ajustes > Cuenta estados sin cuenta/bloqueada/conectada; artista público desde búsqueda/reproductor sin error de cuenta; «Escuchado hace poco» sin cuenta.
- Regresión: `SettingsView.test.tsx` y E2E de escritorio siguen pasando sin cambios de copy/estructura.
