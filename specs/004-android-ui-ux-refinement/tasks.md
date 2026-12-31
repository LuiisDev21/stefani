# Tasks: Refinamiento integral de UI/UX Android

**Input**: Design documents from `specs/004-android-ui-ux-refinement/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/mobile-ui-contract.md, quickstart.md

**Tests**: Incluidas porque el plan y la especificación exigen verificación medible, evidencia de auditoría y regresión de escritorio/Android.

**Organization**: Tareas agrupadas por historia de usuario para permitir implementación y prueba independientes. Las etiquetas `[P]` indican archivos distintos sin dependencias entre sí; las dependencias reales se indican en la descripción.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencias)
- **[Story]**: Historia de usuario (`US1`, `US2`, `US3`, `US4`)
- Cada tarea incluye una ruta de archivo concreta

## Path Conventions

- Frontend: `frontend/src/...`, pruebas `frontend/src/**/*.test.ts(x)`, E2E `frontend/e2e/`
- Android: `build/android/app/src/main/java/com/wails/app/...`, pruebas JVM `build/android/app/src/test/java/com/wails/app/...`
- Documentación: `docs/...`, artefactos de feature `specs/004-android-ui-ux-refinement/...`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inventario base de la auditoría y tipos/utilidades compartidas para la shell móvil.

- [x] T001 Crear `specs/004-android-ui-ux-refinement/audit.md` con el inventario de superficies, la matriz de verificación (9 temas × compacto/mediano/expandido × vertical/horizontal × 100/130/200 % de texto) y el esquema de hallazgos según `data-model.md` (`AuditFinding.id`, `AuditFinding.surface`, `AuditFinding.severity`, `AuditFinding.context`, `AuditFinding.evidenceBefore`, `AuditFinding.evidenceAfter`, `AuditFinding.status`); registrar evidencia "antes" de Inicio, Biblioteca, Descargas, Ajustes, navegación, mini reproductor, reproductor inmersivo y letras.
- [x] T002 [P] Crear los tipos y utilidades de prueba de la shell móvil en `frontend/src/features/mobile/mobileTypes.ts` y `frontend/src/features/mobile/testUtils.tsx`, incluyendo `WindowClass`, `MobileSurfaceId`, `MobileLayout` y `MobileSurface` según `data-model.md` (`MobileSurface.id`, `MobileSurface.layout`, `MobileSurface.states`, `MobileSurface.scrollOwner`, `MobileSurface.preservesOnResize`).
- [x] T003 [P] Verificar y documentar en `specs/004-android-ui-ux-refinement/quickstart.md` los comandos base de ejecución de frontend, E2E y Android antes de iniciar los cambios, sin duplicar implementación.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Tokens estructurales, contexto adaptativo, primitivas móviles, puente nativo y registro de superficies. Ninguna historia puede completarse sin esta base.

**⚠️ CRITICAL**: No comenzar las historias de usuario hasta completar T004–T011.

- [x] T004 [P] Definir los tokens estructurales móviles en `frontend/src/features/mobile/mobile.css` bajo `.mobile-shell` (objetivo táctil 48 px, espaciado, radios y alturas) y los tokens de color existentes en `frontend/src/styles/index.css`/`frontend/src/lib/theme.ts` según `data-model.md` (`DesignToken.name`, `DesignToken.category`, `DesignToken.value`, `DesignToken.themeScoped`); añadir prueba de que los tokens no cambian por tema en `frontend/src/features/mobile/mobileTokens.test.ts`.
- [x] T005 [P] Implementar `themeAppearance` en `frontend/src/lib/theme.ts` para derivar claro/oscuro de los tokens existentes sin cambiar paletas y añadir pruebas en `frontend/src/lib/theme.test.ts`; conservar `ThemePreset.id`, `ThemePreset.label`, `ThemePreset.tokens`, `ThemePreset.appearance` y `ThemePreset.accentMode` según `data-model.md` y verificar los nueve temas.
- [x] T006 [P] Implementar `useAdaptiveLayout` en `frontend/src/features/mobile/useAdaptiveLayout.ts` con clases compacto (<600), mediano (600–839) y expandido (≥840), orientación, dos paneles, escala de texto, reducción de movimiento e insets según `data-model.md` (`AdaptiveContext.windowClass`, `AdaptiveContext.width`, `AdaptiveContext.height`, `AdaptiveContext.orientation`, `AdaptiveContext.twoPane`, `AdaptiveContext.fontScale`, `AdaptiveContext.reducedMotion`, `AdaptiveContext.insets`); añadir pruebas en `frontend/src/features/mobile/useAdaptiveLayout.test.ts`.
- [x] T007 [P] Implementar `useReducedMotion` en `frontend/src/features/mobile/useReducedMotion.ts` y `useSwipeGesture` en `frontend/src/features/mobile/useSwipeGesture.ts` con umbral, dirección, cancelación y respeto a `prefers-reduced-motion`; añadir pruebas en `frontend/src/features/mobile/useSwipeGesture.test.ts`.
- [x] T008 [P] Crear las primitivas móviles reutilizables en `frontend/src/components/mobile/` (`MobileSurface.tsx`, `MobileListRow.tsx`, `MobileAction.tsx`, `MobileIconAction.tsx`, `MobilePill.tsx`, `MobileProgress.tsx`, `MobileSheetFrame.tsx`, `index.ts`) con variantes/estados, accesibilidad y región viva (`aria-live`/rol de estado) para progreso y errores según `data-model.md` (`MobileComponentSpec.name`, `MobileComponentSpec.variants`, `MobileComponentSpec.states`, `MobileComponentSpec.minTarget`, `MobileComponentSpec.accessibleName`, `MobileComponentSpec.themeAware`); añadir pruebas de objetivos ≥48 px, foco, estados, anuncios de estado y ausencia de colores literales en `frontend/src/components/mobile/mobilePrimitives.test.tsx`.
- [x] T009 [P] Crear `MobileSplitPane` en `frontend/src/components/mobile/MobileSplitPane.tsx` con slots principal/secundario, proporciones adaptables y colapso a una columna; añadir pruebas en `frontend/src/components/mobile/MobileSplitPane.test.tsx`.
- [x] T010 [P] Implementar el wrapper de háptica en `frontend/src/lib/haptics.ts` con tipos `selection|impact-light|impact-medium|success|warning|error`, no-op fuera de Android, throttle y llamada a `window.wails.stefaniHaptic`; añadir pruebas en `frontend/src/lib/haptics.test.ts` según `data-model.md` (`HapticEvent.action`, `HapticEvent.type`, `HapticEvent.systemGated`, `HapticEvent.throttleMs`).
- [x] T011 Exponer `stefaniHaptic` y `stefaniSystemBars` en `build/android/app/src/main/java/com/wails/app/WailsJSBridge.java`, `WailsBridge.java` y `MainActivity.java`; respetar `Settings.System.HAPTIC_FEEDBACK_ENABLED`/`hasVibrator()` y ajustar `WindowInsetsControllerCompat` con la apariencia del tema; añadir prueba JVM de la lógica pura de apariencia en `build/android/app/src/test/java/com/wails/app/ThemeAppearanceTest.java` y verificar compilación.
- [x] T012 Crear el registro de superficies y layouts en `frontend/src/features/mobile/surfaces.ts` (`home`, `library`, `downloads`, `settings`, `search`, `playlists`, `collection`, `favorites`, `mini-player`, `now-playing`, `lyrics`, `queue`, `about`) con layouts compacto/mediano/expandido, estados y dueño del scroll; añadir pruebas en `frontend/src/features/mobile/surfaces.test.ts`.

**Checkpoint**: Base de tokens, layout, primitivas, háptica y puente Android lista. Las historias pueden implementarse en orden P1 → P2.

---

## Phase 3: User Story 1 - Experiencia adaptable sin recortes ni superposiciones (Priority: P1) 🎯 MVP

**Goal**: Shell adaptativa con barra inferior en compacto, rail y dos paneles donde aporte en mediano/expandido, sin desbordes, superposiciones, problemas de scroll ni insets mal resueltos.

**Independent Test**: Recorrer Inicio, Biblioteca, Descargas, Ajustes, navegación, mini reproductor, reproductor y letras en 360×800, 720×1000, 1100×800, 800×360 y 1100×700, con 100/130/200 % de texto; comprobar `data-layout`, rail/tab, dos paneles, ausencia de scroll horizontal no intencional, objetivos ≥48 px y estado conservado al redimensionar.

### Tests for User Story 1

- [x] T013 [P] [US1] Añadir pruebas unitarias de `MobileNavRail` y de la selección tab/rail en `frontend/src/features/mobile/MobileNavRail.test.tsx` (5 destinos, `aria-current`, foco, objetivo ≥48 px).
- [x] T014 [P] [US1] Añadir pruebas de `MobileShell` para `data-layout`, alternancia tab/rail, preservación de ruta/scroll y cierre de capas con Atrás en `frontend/src/features/mobile/MobileShell.test.tsx`.
- [x] T015 [P] [US1] Crear `frontend/e2e/mobile-adaptive.spec.ts` con viewports compacto/mediano/expandido, vertical/horizontal, `data-layout`, tab/rail, dos paneles y ausencia de overflow horizontal; ejecutarlo contra `?mobile=1`.

### Implementation for User Story 1

- [x] T016 [P] [US1] Implementar `MobileNavRail` en `frontend/src/features/mobile/MobileNavRail.tsx` reutilizando los destinos y el contrato de accesibilidad de `MobileTabBar`, con indicador activo, etiquetas y objetivos ≥48 px.
- [x] T017 [US1] Integrar `useAdaptiveLayout` en `frontend/src/features/mobile/MobileShell.tsx`: `data-layout`/`data-orientation`, render de `MobileNavRail` en mediano/expandido y `MobileTabBar` en compacto, reubicación del dock/mini reproductor y conservación del enrutado Atrás (depende de T006, T016).
- [x] T018 [P] [US1] Adaptar `MobileLibraryView.tsx` y `MobileTrackList.tsx` a una columna en compacto y dos paneles en mediano/expandido (lista/segmentos + cola actual en el panel derecho) usando `MobileSplitPane`; añadir pruebas en `frontend/src/features/mobile/MobileLibraryView.test.tsx`.
- [x] T019 [P] [US1] Adaptar `PlaylistsView.tsx` y `CollectionView.tsx` dentro de `.mobile-shell` a dos paneles en mediano/expandido y una columna en compacto; los cambios de presentación viven solo en `.mobile-shell`/props móviles, no alteran el comportamiento por defecto de escritorio y ejecutan `frontend/e2e/app.spec.ts` como regresión; añadir pruebas en `frontend/src/features/mobile/MobileCollectionsLayout.test.tsx`.
- [x] T020 [P] [US1] Adaptar `MobileNowPlaying.tsx`, `MobileSheet.tsx` y `MobileMiniPlayer.tsx` a layout de una o dos columnas, alturas relativas y sin superposición con dock/insets; añadir pruebas en `frontend/src/features/mobile/MobileNowPlaying.test.tsx`.
- [x] T021 [US1] Refactorizar `frontend/src/features/mobile/mobile.css` para tipografía relativa/clamp, wrapping de textos esenciales, filas que crecen, scroll propio por superficie, container queries y eliminación de dimensiones rígidas; añadir pruebas de layout/overflow en `frontend/src/features/mobile/mobileLayout.test.tsx`.
- [x] T022 [US1] Auditar y completar edge-to-edge/insets/IME en `build/android/app/src/main/java/com/wails/app/MainActivity.java` y en `MobileShell.tsx`/`MobileSheetFrame.tsx`: barras, cutout, gesto de navegación, teclado y alturas de dock; verificar que el campo enfocado y la acción principal quedan visibles.
- [x] T023 [US1] Garantizar que rotación, redimensionado, pantalla dividida y cambio de postura conservan ruta, selección, scroll y reproducción en `MobileShell.tsx`/`appStore.ts`; añadir pruebas en `frontend/src/features/mobile/MobileShell.test.tsx`.
- [x] T024 [US1] Ejecutar la verificación Android/TinyDroid de insets, rotación, IME, scroll, `font_scale` 100/130/200 % y al menos dos densidades en `build/android` y registrar resultados/limitaciones en `specs/004-android-ui-ux-refinement/audit.md`.

**Checkpoint**: US1 funcional y verificable de forma independiente; la shell se adapta sin romper la navegación ni la reproducción.

---

## Phase 4: User Story 2 - Identidad visual y temas consistentes en todos los componentes (Priority: P1)

**Goal**: Los nueve temas se conservan y se aplican a todos los componentes móviles; las previsualizaciones móviles son vivas y el acento de portada respeta la configuración del tema.

**Independent Test**: Cambiar entre los nueve temas en Ajustes y recorrer todas las superficies; comprobar que cada componente usa la paleta/tipografía del tema, que las nueve previews móviles son correctas, que el modo «Del tema» no usa portada y que «De la portada» solo aplica el acento cuando corresponde con contraste AA.

### Tests for User Story 2

- [x] T025 [P] [US2] Añadir pruebas de `MobileThemePreview` para los nueve temas, el modo de acento y la no interactividad en `frontend/src/components/mobile/MobileThemePreview.test.tsx`.
- [x] T026 [P] [US2] Añadir pruebas de `ThemeGallery` en variante móvil y escritorio en `frontend/src/features/settings/ThemeGallery.test.tsx` (nueve previews, selección, preservación de la miniatura de escritorio).
- [x] T027 [P] [US2] Añadir una prueba de cobertura de tokens/contraste de los componentes móviles en los nueve temas en `frontend/src/features/mobile/mobileThemeCoverage.test.tsx` (sin literales de color en `components/mobile` y `features/mobile`).
- [x] T028 [P] [US2] Añadir E2E de galería móvil y cambio de tema en `frontend/e2e/mobile-themes.spec.ts` (nueve previews, tema aplicado a shell/mini/reproductor, acento de portada).

### Implementation for User Story 2

- [x] T029 [P] [US2] Crear `MobileThemePreview` en `frontend/src/components/mobile/MobileThemePreview.tsx` con `themeVars`, componentes reales en miniatura y props según `data-model.md` (`ThemePreview.themeId`, `ThemePreview.accentMode`, `ThemePreview.coverAccent`, `ThemePreview.interactive`, `ThemePreview.components`); `interactive` siempre `false` y `aria-hidden`/etiqueta accesible.
- [x] T030 [US2] Añadir la variante móvil a `frontend/src/features/settings/ThemeGallery.tsx` usando `MobileThemePreview` cuando `isAndroidPlatform()`/shell móvil y conservar la miniatura SVG de escritorio; integrarla en `MobileSettingsView.tsx`.
- [x] T031 [US2] Auditar y reemplazar colores/estilos hardcodeados en `frontend/src/features/mobile/mobile.css` y componentes móviles por tokens del tema o `color-mix` de tokens; conservar la paleta y personalidad de los nueve temas (depende de T004, T008).
- [x] T032 [US2] Conectar `themeStore.ts` con `stefaniSystemBars` para actualizar iconos de barras claros/oscuros al iniciar y cambiar de tema, usando `themeAppearance`; añadir prueba en `frontend/src/stores/themeStore.test.ts`.
- [x] T033 [US2] Verificar que `themeStore`/`applyTheme` respetan `accentMode` y `coverAccent` en todas las superficies móviles (incluido `WavyProgress` y previews), con prueba de contraste y fallback al acento del tema en `frontend/src/features/mobile/mobileThemeCoverage.test.tsx`.
- [x] T034 [US2] Actualizar `docs/DESIGN_SYSTEM.md` sección 8 con tokens estructurales, primitivas, reglas de previews móviles y contrato de temas; enlazar `specs/004-android-ui-ux-refinement/contracts/mobile-ui-contract.md`.

**Checkpoint**: US2 funcional; los nueve temas se ven coherentes en toda la shell y las previews móviles reflejan la configuración real.

---

## Phase 5: User Story 3 - Pantallas y reproducción pulidas para el uso diario (Priority: P2)

**Goal**: Inicio, Biblioteca, Descargas, Ajustes, navegación, mini reproductor, reproductor inmersivo y letras quedan claros, cómodos y coherentes en todos los estados.

**Independent Test**: Completar los recorridos de Inicio (hero/recientes/vacío), Biblioteca (Guardadas/Favoritas/Descargas), Descargas (estado/progreso/acciones), Ajustes (hub/detalle/guardado inmediato), mini reproductor, reproductor inmersivo y letras; incluir estados vacío/carga/error/sin conexión y comprobar ausencia de recortes/solapamientos.

### Tests for User Story 3

- [x] T035 [P] [US3] Añadir pruebas de Inicio (hero, recientes, estados vacío/restaurado) en `frontend/src/features/mobile/MobileHome.test.tsx`.
- [x] T036 [P] [US3] Añadir pruebas de Biblioteca/Descargas (segmentos, filas, estados de descarga, acciones) en `frontend/src/features/mobile/MobileLibraryView.test.tsx` y `frontend/src/features/downloads/DownloadsView.test.tsx`.
- [x] T037 [P] [US3] Añadir pruebas de Ajustes (hub/detalles, tema móvil, guardado inmediato, campos con IME) en `frontend/src/features/mobile/MobileSettingsView.test.tsx`.
- [x] T038 [P] [US3] Añadir pruebas de mini reproductor, reproductor inmersivo y letras sincronizadas en `frontend/src/features/mobile/MobileNowPlaying.test.tsx` y `frontend/src/features/mobile/MobileSheet.test.tsx`.
- [x] T039 [P] [US3] Actualizar `frontend/e2e/mobile.spec.ts` y `frontend/e2e/downloads.spec.ts` con los flujos pulidos y estados vacío/error/offline.

### Implementation for User Story 3

- [x] T040 [P] [US3] Pulir `MobileHome.tsx` (jerarquía, hero «seguir escuchando», rail, estados vacío/restaurado) usando primitivas móviles y tokens; mantener acciones reales de importar/buscar.
- [x] T041 [P] [US3] Pulir `MobileLibraryView.tsx`, `MobileTrackList.tsx` y `DownloadsView.tsx` (segmentos, filas que envuelven acciones, resumen/estado de descargas, avisos de espacio, sin recortes) en móvil.
- [x] T042 [P] [US3] Pulir `MobileSettingsView.tsx` (hub/detalle, resúmenes reales, galería móvil, guardado inmediato, campos/IME) con primitivas y tokens.
- [x] T043 [P] [US3] Pulir `MobileMiniPlayer.tsx` (portada, título/artista, progreso, controles, accesibilidad) y su relación con el dock/rail.
- [x] T044 [P] [US3] Pulir `MobileNowPlaying.tsx` (composición adaptativa, portada, metadatos, progreso, transporte, acciones secundarias, una mano).
- [x] T045 [P] [US3] Pulir `MobileSheet.tsx` y la presentación móvil de `StudyPanel`/`LyricsView` (letra activa, scroll manual vs automático, pronunciación/traducción, cola y «Acerca de»); los cambios de presentación viven solo en `.mobile-shell`/props móviles, no cambian el comportamiento por defecto de escritorio y ejecutan `frontend/e2e/app.spec.ts` como regresión.
- [x] T046 [US3] Pulir `MobileTabBar.tsx`/`MobileNavRail.tsx` (indicador activo, etiquetas, foco, objetivos táctiles) y unificar el estado activo entre ambos.
- [x] T047 [US3] Completar estados vacío, carga, error y sin conexión en `MobileHome.tsx`, `MobileLibraryView.tsx`, `MobileSettingsView.tsx`, `MobileNowPlaying.tsx` y `MobileSheet.tsx` con mensajes y acciones consistentes, incluyendo anuncios de cambios de estado de reproducción y descargas mediante región viva.

**Checkpoint**: US3 funcional; todas las superficies principales se sienten pulidas y mantienen sus funciones.

---

## Phase 6: User Story 4 - Movimiento, gestos y respuesta háptica fluidos (Priority: P2)

**Goal**: Transiciones naturales, gestos cancelables, háptica sutil y 60 FPS, respetando «Reducir movimiento» y las preferencias del sistema.

**Independent Test**: Navegar entre pestañas/rail, abrir/cerrar hojas, expandir/contraer mini reproductor, arrastrar progreso, usar Atrás; medir fluidez; activar «Reducir movimiento»; comprobar háptica en dispositivo real cuando esté disponible y ausencia de errores en dispositivos sin vibrador.

### Tests for User Story 4

- [x] T048 [P] [US4] Añadir pruebas de `useSwipeGesture`/mini reproductor para expandir/contraer, umbral, cancelación y no conflicto con scroll en `frontend/src/features/mobile/useSwipeGesture.test.ts` y `frontend/src/features/mobile/MobileMiniPlayer.test.tsx`.
- [x] T049 [P] [US4] Añadir pruebas de gesto de cierre de hojas/reproductor y de reducción de movimiento en `frontend/src/features/mobile/MobileSheet.test.tsx` y `frontend/src/features/mobile/useReducedMotion.test.ts`.
- [x] T050 [P] [US4] Añadir pruebas de háptica en acciones clave (play/pausa, seek, tab/rail, hoja, eliminar) y no-op fuera de Android en `frontend/src/lib/haptics.test.ts` y `frontend/src/features/mobile/mobileHaptics.test.tsx`.
- [x] T051 [P] [US4] Añadir una prueba/medición de fluidez de scroll y transiciones en `frontend/e2e/mobile-perf.spec.ts` (o script de medición documentado) y registrar la evidencia en `specs/004-android-ui-ux-refinement/audit.md`.

### Implementation for User Story 4

- [x] T052 [P] [US4] Definir y aplicar tokens de movimiento (`--m-motion-*`, curvas) y transiciones interrumpibles en `frontend/src/features/mobile/mobile.css` y `useReducedMotion.ts`; evitar animar layout.
- [x] T053 [P] [US4] Implementar gesto de arrastre del mini reproductor para abrir/cerrar el reproductor en `frontend/src/features/mobile/MobileMiniPlayer.tsx` usando `useSwipeGesture`, con estado de reproducción intacto.
- [x] T054 [P] [US4] Implementar arrastre para cerrar hojas y reproductor en `frontend/src/features/mobile/MobileSheet.tsx` y `MobileNowPlaying.tsx`, cancelable y respetuoso con `prefers-reduced-motion`.
- [x] T055 [US4] Conectar `haptic()` en `MobileNowPlaying.tsx`, `MobileMiniPlayer.tsx`, `MobileTabBar.tsx`, `MobileNavRail.tsx`, `MobileSheet.tsx` y `DownloadsView.tsx` para las acciones clave con throttle, sin añadir ajuste en Ajustes.
- [x] T056 [US4] Verificar en Android el puente `stefaniHaptic` y la preferencia del sistema (`HAPTIC_FEEDBACK_ENABLED`, `hasVibrator`) en `build/android/app/src/main/java/com/wails/app/WailsBridge.java`/`WailsJSBridge.java`; documentar en `docs/ANDROID.md` y registrar la limitación si TinyDroid no permite probar vibración.
- [x] T057 [US4] Auditar y optimizar el rendimiento de scroll/transiciones en `frontend/src/features/mobile/mobile.css` y componentes móviles (evitar reflows, listas pesadas, animaciones no compuestas) y registrar evidencia FPS en `specs/004-android-ui-ux-refinement/audit.md`.
- [x] T058 [US4] Verificar con «Reducir movimiento» activado que CSS/JS/gestos eliminan o acortan animaciones no esenciales en `MobileShell.tsx`, `MobileSheet.tsx`, `MobileNowPlaying.tsx` y `WavyProgress.tsx`; añadir pruebas de regresión.

**Checkpoint**: US4 funcional; movimiento, gestos y háptica se sienten nativos sin degradar accesibilidad ni rendimiento.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Auditoría final, documentación, regresión y cierre.

- [x] T059 Completar la matriz de auditoría en `specs/004-android-ui-ux-refinement/audit.md` con evidencia antes/después de los nueve temas en compacto/mediano/expandido, vertical/horizontal y 100/130/200 % de texto; cerrar hallazgos críticos/altos/medios, documentar los bajos como mejoras futuras y verificar con TalkBack nombres, foco y anuncios de estado.
- [x] T060 Ejecutar la suite completa: `go test ./internal/... -count=1`, `go test ./cmd/stampversion -count=1`, `go test . -count=1`, `go vet ./...`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build`, `CI=1 pnpm exec playwright test`, `./gradlew :app:testDebugUnitTest`; corregir regresiones y actualizar `docs/TESTING.md`.
- [x] T061 Reconstruir e instalar el APK en TinyDroid/emulador (`wails3 task android:build ARCH=arm64`, `wails3 task android:assemble:apk`, `adb install -r bin/stefani.apk`) y verificar edge-to-edge, Atrás, gestos, temas, descargas, reproducción, escalas de texto y densidad; registrar limitaciones reales en `docs/ANDROID.md` y `audit.md`.
- [x] T062 Actualizar `docs/ANDROID.md`, `docs/DESIGN_SYSTEM.md` y `specs/004-android-ui-ux-refinement/quickstart.md` con los comandos, tokens, componentes, matriz de verificación y límites ambientales finales.
- [x] T063 Revisar el cumplimiento final de la constitución y de los criterios de aceptación en `specs/004-android-ui-ux-refinement/audit.md`; comprobar que no hay cambios en escritorio, dependencias no justificadas, permisos nuevos, temporales ni artefactos sin limpiar (`git status`).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: T001–T003; T002/T003 pueden ir en paralelo. T001 debe iniciar antes de cualquier cambio visual para conservar evidencia "antes".
- **Phase 2 (Foundational)**: T004–T012; bloquea todas las historias. T004/T005/T006/T007/T008/T009/T010 pueden ejecutarse en paralelo entre sí (archivos distintos); T011 es nativo y puede ir en paralelo; T012 depende de T002.
- **Phase 3 (US1)**: T013–T024; depende de Fase 2. T013/T014/T015 pueden ir en paralelo; T017 depende de T006/T016; T018–T020 dependen de T008/T009; T021–T024 dependen de la shell adaptada.
- **Phase 4 (US2)**: T025–T034; depende de Fase 2 (T004/T005/T008) y puede avanzar en paralelo con US1 en archivos distintos; T030 depende de T029; T032 depende de T005/T011.
- **Phase 5 (US3)**: T035–T047; depende de Fase 2 y de la base de US1; puede ejecutarse en paralelo con US4 en archivos distintos; T040–T047 dependen de T008/T009.
- **Phase 6 (US4)**: T048–T058; depende de Fase 2 y de US1 (shell/gestos); T053–T055 dependen de T007/T010.
- **Phase 7 (Polish)**: T059–T063; depende de US1–US4.

### Story Completion Order

1. **US1** (P1) — layout adaptativo, insets, scroll y dos paneles.
2. **US2** (P1) — temas, previews móviles y tokens en todos los componentes.
3. **US3** (P2) — pulido de superficies y reproducción.
4. **US4** (P2) — movimiento, gestos y háptica.

### Parallel Opportunities

- **Setup**: T002 y T003.
- **Foundational**: T004, T005, T006, T007, T008, T009, T010 y T011 en paralelo (distintos archivos); T012 tras T002.
- **US1**: T013/T014/T015 en paralelo; T018/T019/T020 en paralelo; T016/T017 en secuencia.
- **US2**: T025/T026/T027/T028 en paralelo; T029→T030; T031/T032/T033 en paralelo.
- **US3**: T035–T039 en paralelo; T040–T045 en paralelo sobre archivos distintos; T046/T047 después.
- **US4**: T048–T052 en paralelo; T053/T054/T055 en paralelo; T056/T057/T058 después.
- **Polish**: T059–T062 pueden solaparse parcialmente; T063 al final.

### Parallel Example: Foundational

```text
T004 tokens CSS + test
T005 themeAppearance + test
T006 useAdaptiveLayout + test
T007 useReducedMotion/useSwipeGesture + test
T008 mobile primitives + test
T009 MobileSplitPane + test
T010 haptics wrapper + test
T011 Android bridge + JVM test
```

### Parallel Example: User Story 1

```text
T013 MobileNavRail tests
T014 MobileShell tests
T015 E2E mobile-adaptive
T018 Library two-pane
T019 Playlists/Collection two-pane
T020 NowPlaying/Sheet/MiniPlayer layout
```

## Implementation Strategy

### MVP First

1. Completar Fase 1 y Fase 2.
2. Implementar **US1** y **US2** (ambas P1): shell adaptativa, insets, primitivas, nueve temas y previews móviles.
3. Validar con `mobile-adaptive.spec.ts`, `mobile-themes.spec.ts`, `pnpm test`, `pnpm build` y TinyDroid.
4. Entregar incremento P1 sin romper escritorio ni funcionalidades existentes.

### Incremental Delivery

1. **MVP P1**: US1 + US2.
2. **Incremento P2**: US3 (pulido de pantallas) y US4 (movimiento/gestos/háptica).
3. **Cierre**: Fase 7 con matriz completa, suite de regresión, APK y documentación.

### Notes

- Cada tarea debe dejar el árbol compilando y las pruebas aplicables en verde.
- Las tareas `[P]` no deben compartir el mismo archivo; si se toca `mobile.css` o `MobileShell.tsx`, ejecutar en secuencia.
- Respetar `data-model.md` como fuente de campos/restricciones; no introducir entidades persistidas ni cambios de esquema.
- No modificar la interfaz de escritorio; cualquier cambio compartido debe conservar el comportamiento por defecto y pasar `e2e/app.spec.ts`.
- Registrar evidencia antes/después en `audit.md` y no declarar verificada una comprobación que el entorno no permitió ejecutar.

---

## Phase 8: Convergence

**Purpose**: Cerrar brechas detectadas entre el estado actual del código, la especificación, el plan y las tareas pendientes de la Fase 7. Cada tarea es trazable a su fuente; no se reescriben tareas anteriores.

- [x] T064 Implementar los dos paneles de `PlaylistsView`/`CollectionView` dentro de `.mobile-shell` en mediano/expandido (una columna en compacto), con aislamiento de escritorio y regresión de `frontend/e2e/app.spec.ts`, y añadir `frontend/src/features/mobile/MobileCollectionsLayout.test.tsx` per FR-002 (missing).
- [x] T065 Añadir `frontend/src/features/mobile/MobileShell.test.tsx` y cubrir `data-layout`, alternancia tab/rail, cierre de capas con Atrás y preservación de ruta/selección/scroll/reproducción al rotar, redimensionar o cambiar de postura per FR-005, FR-007 (missing).
- [x] T066 Ejecutar y registrar en `specs/004-android-ui-ux-refinement/audit.md` la verificación Android de `font_scale` 100/130/200 %, dos densidades, rotación, IME, insets y scroll; documentar las limitaciones de TinyDroid per FR-003, SC-001 (partial).
- [x] T067 Añadir `frontend/e2e/mobile-perf.spec.ts` (o script documentado) para medir fluidez de scroll/transiciones, optimizar reflows/animaciones en `frontend/src/features/mobile/mobile.css` y componentes móviles, y registrar la evidencia FPS en `audit.md` per SC-005 (missing).
- [x] T068 Completar la matriz de `specs/004-android-ui-ux-refinement/audit.md` para los nueve temas × compacto/mediano/expandido × vertical/horizontal × 100/130/200 %, cerrar hallazgos críticos/altos/medios y verificar con TalkBack nombres, foco y anuncios de estado per SC-001, SC-008 (partial).
- [x] T069 Reconstruir e instalar el APK en TinyDroid/emulador y verificar edge-to-edge, Atrás, gestos, temas, descargas, reproducción, escalas de texto y densidad; registrar limitaciones reales en `docs/ANDROID.md` y `audit.md` per SC-006, SC-008 (partial).
- [x] T070 Añadir `frontend/src/features/mobile/MobileNowPlaying.test.tsx` y cubrir el layout de una/dos columnas de `MobileNowPlaying`, `MobileSheet` y `MobileMiniPlayer`, alturas relativas y ausencia de superposición con dock/insets per FR-021, FR-022, FR-023 (partial).
- [x] T071 Añadir `frontend/src/features/mobile/MobileSettingsView.test.tsx` con hub/detalles, tema móvil, guardado inmediato y campos con IME per FR-019 (missing).
- [x] T072 Actualizar `frontend/e2e/mobile.spec.ts` y `frontend/e2e/downloads.spec.ts` con los flujos pulidos y estados vacío/error/sin conexión per FR-024, SC-004 (partial).
- [x] T073 Migrar `MobileHome.tsx` a las primitivas móviles y tokens, manteniendo hero, rail, estados vacío/restaurado y acciones reales de importar/buscar per FR-016 (partial).
- [x] T074 Verificar en Android el puente `stefaniHaptic` y la preferencia del sistema (`HAPTIC_FEEDBACK_ENABLED`, `hasVibrator`) en `WailsBridge.java`/`WailsJSBridge.java`; registrar en `docs/ANDROID.md` la limitación de TinyDroid si no permite probar vibración per FR-026, SC-007 (partial).
- [x] T075 Añadir pruebas de regresión de «Reducir movimiento» en `MobileShell.tsx`, `MobileSheet.tsx`, `MobileNowPlaying.tsx` y `WavyProgress.tsx`, verificando que CSS/JS/gestos eliminan o acortan animaciones no esenciales per FR-027, SC-007 (partial).
- [x] T076 Revisar el cumplimiento final de la constitución y de los criterios de aceptación en `specs/004-android-ui-ux-refinement/audit.md`; comprobar ausencia de cambios de escritorio, dependencias no justificadas, permisos nuevos, temporales y artefactos sin limpiar (`git status`) per plan: cierre de feature (missing).