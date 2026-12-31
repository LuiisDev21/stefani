# Quickstart: Refinamiento integral de UI/UX Android

**Feature**: `004-android-ui-ux-refinement` | **Date**: 2026-12-31

Guía de validación ejecutable. El contrato de layout, tokens y componentes está en [contracts/mobile-ui-contract.md](./contracts/mobile-ui-contract.md); las entidades y reglas están en [data-model.md](./data-model.md). Esta guía no contiene la implementación completa.

## Prerrequisitos

- Node 22+ y pnpm; Go 1.26+; Wails CLI v3.1.0.
- Para Android: JDK 21, Android SDK 36, NDK `29.0.14206865` y `adb` con TinyDroid/emulador o dispositivo real.
- Datos de demo para no depender de la red: `STEFANI_DISABLE_ONLINE=1`, `STEFANI_DISABLE_AI=1`, `STEFANI_SEED_DEMO=1`.

```bash
export ANDROID_HOME="C:/Users/Luis/dev-tv/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
export JAVA_HOME="C:/Java/jdk-21.0.13+9"
export PATH="/c/Java/jdk-21.0.13+9/bin:$PATH"
```

## 1. Pruebas unitarias y tipos

```bash
cd frontend
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

**Esperado**: sin errores de tipos; Vitest en verde; build de producción correcto. Las pruebas nuevas deben cubrir `useAdaptiveLayout` (compacto/mediano/expandido, orientación, dos paneles), `MobileThemePreview` (9 temas y modo de acento), `haptics` (no-op fuera de Android, throttle, tipos) y las primitivas móviles (estados, objetivos táctiles, accesibilidad).

## 2. E2E de la shell móvil

```bash
cd frontend
CI=1 pnpm exec playwright test e2e/mobile-adaptive.spec.ts
CI=1 pnpm exec playwright test
```

El `webServer` de Playwright compila y arranca el build `server` real; `?mobile=1` monta `MobileShell` sin dispositivo. Para inspección manual:

```bash
cd frontend && pnpm run build && cd ..
STEFANI_HOME="$TMPDIR/stefani-ui-check" STEFANI_DISABLE_ONLINE=1 STEFANI_DISABLE_AI=1 STEFANI_SEED_DEMO=1 \
  go run -tags server,production .
# Abrir http://127.0.0.1:8080/?mobile=1
```

**Esperado**:

- `data-layout="compact"` en `360×800`, `data-layout="medium"` en `720×1000`, `data-layout="expanded"` en `1100×800`.
- Barra inferior de 5 destinos en compacto; rail lateral en mediano/expandido.
- Sin scroll horizontal no intencional (`document.documentElement.scrollWidth <= innerWidth` en la shell/contenido) y sin texto esencial recortado.
- Dos paneles en Biblioteca/Listas/Colección/Reproductor en expandido; una columna en compacto.
- Controles interactivos con caja ≥48 px; foco visible; estados vacío/carga/error/offline sin solapamientos.
- Los nueve temas se pueden seleccionar y las previsualizaciones móviles reflejan la paleta y el acento activo.

## 3. Verificación de temas y tamaños

Matriz mínima de la auditoría (`specs/004-android-ui-ux-refinement/audit.md`):

| Eje | Valores |
|---|---|
| Tema | Oscuro, Claro, Medianoche, Vino, Bosque, Niebla, ARTPOP, Joanne, Paradise |
| Ventana | compacto 360×800, mediano 720×1000, expandido 1100×800, horizontal 800×360 y 1100×700 |
| Escala de texto | 100 %, 130 %, 200 % (`html.style.fontSize` en navegador; `font_scale` en Android) |
| Superficies | Inicio, Biblioteca (Guardadas/Favoritas/Descargas), Ajustes, navegación, mini reproductor, reproductor inmersivo, letras/hoja |

Para cada combinación crítica: captura antes/después, comprobar overflow/clipping/overlap, objetivo táctil ≥48 px, contraste AA y que el acento de portada solo aparezca en modo «De la portada». Guardar hallazgos con severidad; los críticos/altos/medios deben quedar resueltos, los bajos documentados.

## 4. Android nativo

```bash
cd "C:/Users/Luis/Desktop/stefani"
wails3 task android:build ARCH=arm64
wails3 task android:assemble:apk
adb -s emulator-5554 install -r bin/stefani.apk
adb -s emulator-5554 shell am force-stop app.stefani.mobile
adb -s emulator-5554 shell am start -n app.stefani.mobile/com.wails.app.MainActivity
```

**Esperado**:

- La app abre edge-to-edge; el contenido y el dock respetan barras, cutout y gesto de navegación; el teclado no tapa el campo enfocado.
- Cambiar de tema actualiza la interfaz y los iconos de las barras del sistema (claro/oscuro) sin reiniciar.
- El gesto/botón Atrás cierra selector → hoja → reproductor → búsqueda → subpágina → pestaña/Inicio y conserva la reproducción.
- El mini reproductor se expande/contrae con gesto; las hojas se arrastran para cerrar; la barra de progreso sigue funcionando y respetando `Range`.
- En dispositivo con vibrador y háptica activa, play/pausa, seek, pestaña/rail, apertura de hoja y confirmación de eliminación dan una vibración breve; sin vibrador o con háptica del sistema apagada, todo funciona igual.
- Con «Reducir movimiento» activado, las animaciones no esenciales se eliminan o acortan; la reproducción y la navegación siguen funcionando.

Si TinyDroid no permite cambiar `font_scale`, `wm density` o apagar la red, usar el navegador con `?mobile=1` para la matriz de layout/temas y registrar la limitación para los insets/háptica/FPS en dispositivo real.

## 5. Rendimiento y regresión

```bash
cd "C:/Users/Luis/Desktop/stefani"
go test ./internal/... -count=1
go test ./cmd/stampversion -count=1
go test . -count=1
go vet ./...
cd frontend && pnpm exec tsc --noEmit && pnpm test && pnpm build && CI=1 pnpm exec playwright test
cd ../build/android && ./gradlew :app:testDebugUnitTest
```

**Esperado**:

- Suites Go, frontend, E2E y JVM Android en verde; el escritorio no cambia (revisar `e2e/app.spec.ts`, `mobile.spec.ts`, `downloads.spec.ts`).
- Scroll y transiciones fluidas: objetivo 60 FPS y ≥95 % de fotogramas ≤16,7 ms en dispositivo Android real de gama media; si solo hay TinyDroid/emulador, registrar la medición y la limitación.
- Sin credenciales, rutas firmadas, permisos nuevos ni telemetría en logs/UI.
- `git status` sin temporales; borrar `STEFANI_HOME` de prueba y capturas temporales al terminar.

## Criterio de cierre

La feature está lista cuando la matriz de temas/tamaños está documentada en `audit.md`, no quedan hallazgos críticos/altos/medios abiertos, las pruebas nuevas y existentes pasan, la shell móvil mantiene la identidad STEFANI en los nueve temas y la app de escritorio sigue sin cambios.
