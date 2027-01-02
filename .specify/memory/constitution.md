# Constitución de STEFANI

STEFANI es un reproductor de música local-first para escritorio (Windows como
plataforma probada) con una app Android en desarrollo. Esta constitución recoge
las reglas reales del repositorio y gobierna cualquier especificación, plan,
tarea o cambio de código.

## Core Principles

### I. Local-first y privacidad por defecto (NO NEGOCIABLE)

- La biblioteca, playlists, ajustes y caché viven en SQLite local
  (`data/stefani.db`, migraciones embebidas y versionadas con `PRAGMA user_version`);
  no existe cuenta propia de STEFANI ni telemetría.
- Las claves de IA, cookies y credenciales se guardan solo en el almacén del
  sistema operativo: `go-keyring` en escritorio y `EncryptedSharedPreferences`
  en Android. Nunca se escriben en SQLite, `config.json`, logs ni en la UI.
- El proyecto puede guardar audio para uso personal sin conexión desde las
  fuentes en línea que el usuario ya puede reproducir, siempre que no se evada
  DRM, no se redistribuya el contenido y no se sustituya una suscripción de
  YouTube Music. Las descargas se limitan a pistas accesibles mediante la
  sesión o el resolvedor existente; cualquier propuesta de evasión de DRM o
  redistribución se rechaza en la especificación, no en la implementación.
- Las claves y tokens nunca se imprimen en logs; los errores de proveedores se
  sanean antes de mostrarse.

### II. Escritorio primero, Android aislado

- Windows es la plataforma de escritorio probada. Los cambios de Android no
  pueden alterar el comportamiento de escritorio: la UI móvil se monta solo con
  `isAndroidPlatform()`, los archivos Go de Android usan `//go:build android` y
  el CSS móvil queda bajo `.mobile-shell` / `.m-*`.
- Las rutas nativas Android (`PlaybackService`, `WailsBridge`, Gradle, APK)
  viven en `build/android/`; las diferencias de reproductor (stream directo,
  Web Audio desactivado) se gatean por plataforma y se documentan en
  `docs/ANDROID.md`.
- Todo cambio compartido entre desktop y Android debe indicar en el plan qué
  efecto tiene en escritorio y cómo se verificó que no lo rompe.
- El APK es arm64 y se publica como firma de depuración hasta que existan los
  secretos `ANDROID_KEYSTORE_*`; no se promete Play Store sin keystore propia.

### III. Simplicidad y arquitectura existente

- Stack establecido: Go (Wails 3) en backend, React 19 + TypeScript estricto +
  Tailwind 4 + Vite en frontend, SQLite (`modernc.org/sqlite`) en persistencia,
  Bun como gestor de paquetes y runtime del frontend (Vite, Bun test y Playwright).
- No se introducen ORM, librería de estado, framework de UI ni dependencia nueva
  sin justificarlo en `plan.md` y sin demostrar que la solución existente no
  alcanza. YAGNI: el cambio más pequeño que resuelve el problema completo.
- Los repositorios y migraciones existentes se reutilizan; los cambios de
  esquema van en migraciones versionadas y probadas, nunca editando el esquema
  a mano en producción.
- En un proyecto existente el plan prohíbe refactors fuera del alcance de la
  feature; las rutas, contratos HTTP, nombres de columnas y archivos de datos
  actuales se mantienen salvo que la spec pida lo contrario.

### IV. Pruebas proporcionales y evidencia real

- Cada regla de negocio nueva o bug corregido lleva una prueba en la capa que
  corresponde; no se exige cobertura retroactiva de código ajeno.
- Go: `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`
  y `go vet ./...`. Frontend: `bun run test` (Bun test runner con APIs de Vitest), `bun run typecheck` y
  `bun run build`. Integración: `bun run e2e` contra el build `server`
  real; los cambios nativos de Android se validan además con TinyDroid/dispositivo
  o con las acciones del servicio (`PLAYBACK_*`, teclas multimedia) cuando la
  superficie no se dibuja en TinyDroid.
- Un hallazgo no es reportable sin activo, evidencia, reproducción fiable,
  impacto y remediación. Un hit de escáner o un log aislado es un lead, no una
  vulnerabilidad confirmada.
- No se afirma que algo funciona sin haberlo ejecutado y observado; si el
  entorno bloquea una verificación (p. ej. notificación real en TinyDroid), se
  dice explícitamente y se indica qué prueba falta.
- Las pruebas existentes deben seguir pasando; el CI de `.github/workflows/ci.yml`
  es la puerta mínima (Go en Windows/Linux, frontend, E2E) y un cambio no se
  publica con checks rojos.

### V. Una sola versión y releases acotados

- Todos los canales comparten el número de release (`v1.0.N`): el workflow
  manual `release.yml` usa `github.run_number` y `cmd/stampversion` escribe ese
  valor en `build/config.yml`, recursos Windows, MSIX, `package.json` y
  `build/android/app/build.gradle` (`versionName` y `versionCode` monótono).
- Los assets publicados son solo Windows (`stefani-windows-amd64.zip`),
  Microsoft Store (`STEFANI-<versión>.0-amd64.msix`) y Android
  (`stefani-android-arm64.apk`). No se publican binarios de Linux ni macOS.
- Cada release incluye `NOTAS-DE-VERSION.md` y `SHA256SUMS.txt`; el actualizador
  de escritorio verifica el hash del instalador contra esa lista. Un release no
  se publica si `HEAD` ya no es `origin/main`.
- Un release es una decisión manual, no un efecto colateral de un push. Los
  cambios que alteran el pipeline de release se validan con un run real antes de
  darlos por buenos.

### VI. Producto en español, UI minimalista y accesible

- Los textos de la interfaz y la documentación de producto se escriben en
  español neutro; los nombres de código, rutas y artefactos siguen las
  convenciones existentes en inglés.
- La UI móvil es mobile-first, táctil (objetivos de 44–64 px), sin emojis y con
  los tokens y temas de `frontend/src/styles/index.css` y `mobile.css`; no se
  crean estilos paralelos que rompan el design system.
- Se respeta `prefers-reduced-motion` y la accesibilidad de teclado/lectores en
  escritorio. Los ajustes de una pantalla móvil guardan al instante, sin botón
  «Guardar cambios», salvo que la spec justifique lo contrario.

## Restricciones y seguridad

- El alcance de seguridad y pentesting es solo lo que el usuario declara como
  propio o autorizado; no se atacan activos de terceros. Los detalles viven en
  `docs/SECURITY.md`.
- La base SQLite abre con un solo escritor y WAL; cualquier consulta nueva debe
  respetar ese modelo y usar parámetros, nunca SQL interpolado con entrada de
  usuario.
- Las dependencias externas de reproducción (`yt-dlp`, InnerTube) se tratan como
  no confiables: se validan hosts, IDs y respuestas, y los errores se sanean.
- Los artefactos temporales, scripts de prueba y credenciales de prueba se
  eliminan al terminar la tarea; los archivos del usuario no se tocan sin
  pedirlo.

## Flujo de desarrollo

1. **Constitución** (una vez por proyecto, o al enmendar): este archivo.
2. **Spec Kit** gobierna features nuevas y cambios acotados:
   `speckit-specify` → (`speckit-clarify` opcional) → `speckit-plan` →
   (`speckit-checklist` opcional) → `speckit-tasks` → (`speckit-analyze`
   opcional) → `speckit-implement` → `speckit-converge` hasta `Converged`.
   En Hermes se invoca la skill por nombre; no hay slash commands.
3. Los bugs usan `speckit-bug-assess` → `speckit-bug-fix` → `speckit-bug-test`
   y las ideas nuevas usan el flujo `speckit-assess-*`. Los artefactos viven en
   `.specify/bugs/<slug>/` y `.specify/assessments/<slug>/`.
4. Antes de codificar una feature, `spec.md` describe qué y por qué; `plan.md`
   elige el stack y cómo se reutiliza la arquitectura existente; `tasks.md` es
   la lista ordenada y verificable. La feature activa se registra en
   `.specify/feature.json` (estado local, no se commitea).
5. Cualquier cambio de comportamiento actualiza la documentación afectada
   (`README.md`, `docs/ANDROID.md`, `docs/TESTING.md`, `docs/DECISIONS.md`,
   `docs/ROADMAP.md`) en el mismo cambio.
6. Los commits siguen el estilo convencional del repo (`feat`, `fix`, `ci`,
   `docs`, `style`, `refactor`); antes de cerrar una tarea se ejecutan las
   pruebas aplicables y se revisa `git status` para no dejar temporales.

## Governance

- Esta constitución prevalece sobre hábitos y atajos; si un plan o tarea la
  contradice, se corrige el plan o se enmienda la constitución, nunca se ignora.
- Las enmiendas requieren un cambio explícito en este archivo, actualizar la
  fecha y la versión con SemVer (MAJOR si cambia un principio, MINOR si añade
  reglas, PATCH si aclara texto), y registrar la decisión en
  `docs/DECISIONS.md` cuando afecte arquitectura, release o plataforma.
- `plan.md` incluye una comprobación de cumplimiento de esta constitución antes
  de generar tareas; `tasks.md` y la revisión final deben reflejar esa
  comprobación.
- La guía operativa de Spec Kit en este repo es `docs/SPEC_KIT.md`; las reglas
  de pruebas están en `docs/TESTING.md` y las de seguridad en `docs/SECURITY.md`.
- Las reglas de este documento se revisan cuando cambie el stack, se añada una
  plataforma o se modifique el pipeline de release; si una regla queda obsoleta,
  se enmienda con evidencia, no se deja como excepción informal.

**Version**: 2.0.0 | **Ratified**: 2026-12-31 | **Last Amended**: 2026-12-31
