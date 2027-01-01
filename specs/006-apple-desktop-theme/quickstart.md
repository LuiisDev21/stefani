# Quickstart: validación del tema Apple de escritorio

## Prerrequisitos

- Repo en `C:/Users/Luis/Desktop/stefani` (o ruta equivalente) con dependencias
  instaladas; `pnpm` disponible.
- App de escritorio o build `server` del frontend; no se requiere cuenta,
  conexión a internet ni dispositivo Android.
- Las referencias visuales y los prototipos aportados están en el contexto de la
  feature; se comparan cualitativamente, sin copiar recursos ajenos.

## 1. Pruebas automáticas focalizadas

```bash
cd frontend
pnpm test -- --run \
  src/lib/theme.test.ts \
  src/stores/themeStore.test.ts \
  src/features/settings/ThemeGallery.test.tsx \
  src/features/settings/SettingsView.test.tsx \
  src/components/mobile/MobileThemePreview.test.tsx
```

**Esperado**:

- `theme.test.ts`: Apple tiene los 30 tokens, `isThemeId("apple")` es verdadero,
  `themeAppearance("apple")` es `dark`, la paleta cumple contraste ≥4.5:1 y la
  persistencia conserva `apple`.
- `themeStore.test.ts`: seleccionar Apple persiste `stefani.theme = "apple"` y
  aplica el tema; el modo de acento de portada sigue funcionando; en Android el
  tema Apple no se aplica y cae a `stefani`.
- `ThemeGallery.test.tsx`: la galería de escritorio muestra 10 tarjetas con
  `[data-theme-card="apple"]`; la galería móvil muestra 9 y ninguna Apple.
- `SettingsView.test.tsx`: Apariencia permite seleccionar Apple y muestra su
  estado activo.
- `MobileThemePreview.test.tsx`: siguen existiendo nueve vistas previas móviles
  y ninguna es Apple.

## 2. Typecheck y build

```bash
cd frontend
pnpm exec tsc --noEmit
pnpm build
```

**Esperado**: sin errores de TypeScript ni de build.

## 3. E2E de escritorio

```bash
cd frontend
pnpm build
pnpm exec playwright test e2e/apple-theme.spec.ts
```

**Esperado**:

- Abrir Ajustes > Apariencia muestra la tarjeta **Apple** con descripción.
- Al pulsarla, `document.documentElement.dataset.stefaniTheme` es `apple` y los
  tokens principales (`--color-bg`, `--color-card`, `--color-ink`) coinciden con
  `data-model.md`.
- Recargar conserva Apple; cambiar a otro tema y volver a Apple funciona en
  menos de 1 segundo.
- En 1280×720, 1440×900 y 1920×1080, Inicio, una playlist/colección, la vista
  de reproducción/letras y Ajustes no tienen scroll horizontal no intencional ni
  recortes del reproductor; se guardan capturas de evidencia por tamaño.
- El reproductor inferior se ve como cápsula flotante con borde fino,
  contenedor transparente, título/artista/álbum y barra de progreso visible; no
  tapa la barra lateral ni el panel de letras.
- Las capturas de Inicio, playlist, letras y Ajustes se guardan como evidencia
  para la revisión visual; se cubren también descargas, autoplay/radio, menús,
  notificaciones, estados vacío/carga/error, foco de teclado, acento de portada
  y efectos de ventana.
- La variante móvil/E2E existente sigue mostrando nueve temas y no aparece Apple.

## 4. Revisión manual de las referencias

Con Apple activo en escritorio:

1. **Inicio**: comprobar fondo casi negro `#0F0F10`, sidebar carbón `#18181A`,
   selección en pastilla, buscador en cápsula, tarjetas redondeadas, portadas
   como color y ausencia de accesos duplicados.
2. **Playlist/colección**: comprobar portada redondeada, título y metadatos,
   controles en píldora, filas con miniatura y separadores finos.
3. **Reproductor/letras**: comprobar cápsula flotante, controles, barra fina,
   composición en dos columnas y barrido karaoke con brillo de la palabra activa
   y líneas vecinas atenuadas.
4. **Ajustes**: comprobar tarjeta Apple, descripción, estado activo, foco de
   teclado visible y que los demás temas siguen funcionando.
5. **Reducción de movimiento**: activar la preferencia del sistema y comprobar
   que no hay animaciones no esenciales.
6. **Acento y ventana**: probar «De la portada» y volver a «Del tema»; probar
   Sólida, Mica, Acrílico y Transparente manteniendo el tema Apple.
7. **Ventanas**: repetir la revisión en 1280×720, 1440×900 y 1920×1080; no debe
   haber scroll horizontal no intencional ni solapamientos.

Registrar capturas y cualquier desviación en `validation.md` y
`docs/TESTING.md`; no declarar la revisión visual completada sin haber visto las
capturas.

## 5. Regresión de escritorio y móvil

```bash
cd frontend
pnpm test -- --run
pnpm exec tsc --noEmit
pnpm build
pnpm exec playwright test
```

**Esperado**: todas las pruebas existentes siguen pasando; los nueve temas
anteriores y la interfaz móvil no cambian; no se introducen dependencias ni
llamadas de red/telemetría para el tema.

## Evidencia a conservar

- Salida de los comandos de prueba y build.
- Capturas de Apple en Inicio, playlist/colección, reproductor/letras y Ajustes.
- Captura o comprobación de la galería móvil con nueve temas.
- Nota de limitaciones si alguna superficie no se pudo revisar; no se afirma lo
  no observado.
