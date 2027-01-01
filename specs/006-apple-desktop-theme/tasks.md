# Tasks: Tema Apple para escritorio

**Input**: Design documents from `/specs/006-apple-desktop-theme/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/theme-contract.md, quickstart.md

**Tests**: Incluidas porque la constitución y el plan exigen pruebas proporcionales y evidencia real. Las pruebas de cada fase se escriben antes de la implementación correspondiente y deben fallar antes de codificar.

**Organization**: Tareas agrupadas por historia de usuario para mantener independencia de implementación y prueba.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo (archivos distintos, sin dependencias pendientes)
- **[Story]**: Historia de usuario (`US1`, `US2`, `US3`)
- Cada tarea incluye una ruta de archivo concreta

## Path Conventions

- Frontend: `frontend/src/`, `frontend/e2e/`
- Documentación: `docs/`, `specs/006-apple-desktop-theme/`
- Sin cambios Go ni Android en esta feature.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Preparar el punto de entrada de la capa visual Apple sin añadir lógica de tema todavía.

- [X] T001 [P] Crear `frontend/src/styles/apple-theme.css` con una cabecera de alcance para escritorio e importarla después de `window-material.css` en `frontend/src/App.tsx`, sin reglas visuales aún.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Catálogo, tokens, persistencia y protección Android que necesitan las tres historias.

**⚠️ CRITICAL**: Ninguna historia de usuario puede completarse hasta terminar esta fase.

- [X] T002 [P] Añadir en `frontend/src/lib/theme.test.ts` las pruebas de catálogo, tokens, apariencia oscura, contraste WCAG y persistencia de Apple, incluyendo `data-model.md (Tema Apple.tokens)` y los ratios mínimos del modelo.
- [X] T003 [P] Añadir en `frontend/src/stores/themeStore.test.ts` las pruebas de selección y persistencia de Apple, conservación de acento/efecto de ventana, acento de portada y fallback a `stefani` en Android.
- [X] T004 Añadir en `frontend/src/lib/theme.ts` el identificador `apple`, las etiquetas/descripciones y las listas separadas de escritorio/móvil, con `data-model.md (Tema Apple.id, Tema Apple.label, Tema Apple.description, Tema Apple.appearance, Tema Apple.scope)`; actualizar `isThemeId`, `normalizeThemeId`, `nextThemeId` y los tipos.
- [X] T005 Añadir en `frontend/src/lib/theme.ts` el set completo de 30 tokens de Apple con `data-model.md (Tema Apple.tokens)`, manteniendo el acento neutro y los valores de la tabla de tokens del modelo.
- [X] T006 [P] Actualizar `frontend/src/stores/themeStore.ts` para aplicar y persistir Apple en escritorio, conservar `Preferencia de apariencia.accentMode`, `Preferencia de apariencia.coverAccent` y `Preferencia de apariencia.windowEffect`, y normalizar `Preferencia de apariencia.themeId` a `stefani` cuando la plataforma sea Android.

**Checkpoint**: El catálogo, los tokens y la tienda ya permiten seleccionar Apple en escritorio sin romper el catálogo móvil.

---

## Phase 3: User Story 1 - Elegir y conservar el tema Apple en escritorio (Priority: P1) 🎯 MVP

**Goal**: Apple aparece en la sección normal de Apariencia, se selecciona, se persiste y no afecta a los temas existentes ni a móvil.

**Independent Test**: Abrir Ajustes > Apariencia en escritorio, seleccionar Apple, comprobar el cambio inmediato y su persistencia tras recargar; cambiar a otro tema y volver; comprobar que la galería móvil sigue mostrando nueve temas.

### Tests for User Story 1

- [X] T007 [P] [US1] Añadir pruebas en `frontend/src/features/settings/ThemeGallery.test.tsx` para 10 tarjetas de escritorio con Apple en la sección normal, selección de `data-theme-card="apple"` y 9 tarjetas móviles sin Apple.
- [X] T008 [P] [US1] Añadir en `frontend/src/features/settings/SettingsView.test.tsx` una prueba de Apariencia que seleccione Apple y compruebe su estado activo sin alterar las demás preferencias.
- [X] T009 [P] [US1] Crear `frontend/e2e/apple-theme.spec.ts` con el flujo de Ajustes > Apariencia: Apple visible, selección, `data-stefani-theme="apple"`, persistencia tras recarga, retorno a un tema existente, funcionamiento sin conexión y comprobación de que aplicar Apple no genera solicitudes de red ni telemetría.
- [X] T010 [P] [US1] Añadir en `frontend/src/components/mobile/MobileThemePreview.test.tsx` la regresión de que Apple no se renderiza en la galería móvil y que los nueve temas móviles permanecen.
- [X] T011 [US1] Añadir en `frontend/src/features/settings/ThemeGallery.test.tsx` una comprobación de que la tarjeta/vista previa de Apple aplica los tokens de Apple (sin colores heredados) y no usa colores fijos de otro tema.

### Implementation for User Story 1

- [X] T012 [US1] Actualizar `frontend/src/features/settings/ThemeGallery.tsx` para renderizar Apple en la sección normal de escritorio, excluirla de la variante móvil y mantener las etiquetas, descripción y estado `aria-pressed` de la tarjeta.

**Checkpoint**: La historia 1 funciona de forma independiente: seleccionar, persistir y volver a otro tema sin regresiones móviles.

---

## Phase 4: User Story 2 - Reconocer la estética de referencia en Inicio, biblioteca y listas (Priority: P1)

**Goal**: Aplicar la capa visual oscura azul-grafito a shell, navegación, Inicio, tarjetas, playlist/colección y listas, fiel a la dirección de las referencias.

**Independent Test**: Con Apple activo, revisar Inicio, sidebar/top bar, tarjetas, playlist/colección y filas de canciones; comparar con las referencias y comprobar tokens, radios, separadores, ausencia de overflow y estados vacío/carga/error.

### Tests for User Story 2

- [X] T013 [US2] Ampliar `frontend/e2e/apple-theme.spec.ts` con comprobaciones de tokens de Apple en Inicio, biblioteca, descargas, radio, Ajustes, diálogos/menús/notificaciones y estados vacío/carga/error; ausencia de scroll horizontal y recortes a 1280×720, 1440×900 y 1920×1080; capturas de evidencia y contraste con la rúbrica visual de `contracts/theme-contract.md`.

### Implementation for User Story 2

- [X] T014 [US2] Implementar en `frontend/src/styles/apple-theme.css` los estilos de shell, fondo azul-grafito, barra lateral, opción activa en pastilla, buscador en cápsula, top bar, Ajustes, diálogos, menús y notificaciones, acotados a `html[data-stefani-theme="apple"] .app-shell`.
- [X] T015 [US2] Implementar en `frontend/src/styles/apple-theme.css` los estilos de Inicio, biblioteca, descargas, radio, tarjetas, portadas, espaciado, metadatos atenuados y estados vacío/carga/error de Apple.
- [X] T016 [US2] Implementar en `frontend/src/styles/apple-theme.css` los estilos de playlist/colección, encabezado con portada redondeada, controles en píldora, filas de canciones, columnas y separadores finos.

**Checkpoint**: Inicio y las vistas de biblioteca/playlist muestran la identidad Apple sin cambiar la lógica funcional.

---

## Phase 5: User Story 3 - Disfrutar el reproductor y las letras con la misma identidad (Priority: P2)

**Goal**: El reproductor inferior flotante y la vista de reproducción/letras mantienen la estética Apple, con accesibilidad y movimiento reducido.

**Independent Test**: Con Apple activo y una pista con letras, revisar la cápsula flotante del reproductor, la composición en dos columnas, la línea activa y la reducción de movimiento; comprobar que no hay solapamientos ni recortes.

### Tests for User Story 3

- [X] T017 [US3] Ampliar `frontend/e2e/apple-theme.spec.ts` con la cápsula del reproductor, la vista de reproducción/letras, la línea activa, la reducción de movimiento activada y comprobaciones de foco de teclado visible y estados activos con una señal además del color.

### Implementation for User Story 3

- [X] T018 [US3] Implementar en `frontend/src/styles/apple-theme.css` el reproductor inferior flotante tipo cápsula, con borde fino, fondo oscuro, controles redondeados y barra de progreso fina, sin romper el layout flexible.
- [X] T019 [US3] Implementar en `frontend/src/styles/apple-theme.css` los estilos de letras/modo inmersivo en dos columnas, con la línea activa destacada, respeto al contraste adaptativo y a la reducción de movimiento.

**Checkpoint**: Reproductor y letras son coherentes con Apple y accesibles sin cambios de comportamiento de reproducción.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentación, evidencia de validación y revisión visual final.

- [X] T020 [P] Actualizar `docs/DESIGN_SYSTEM.md` con el tema Apple de escritorio, su paleta, alcance y límites.
- [X] T021 [P] Actualizar `docs/ROADMAP.md` para registrar Apple como tema de escritorio y dejar explícito que Android/móvil queda fuera de esta entrega.
- [X] T022 Actualizar `docs/TESTING.md` con los comandos y resultados de la validación de Apple, incluidas las capturas de revisión visual y la regresión móvil.
- [X] T023 Crear `specs/006-apple-desktop-theme/validation.md` con la matriz de evidencia de SC-001–SC-007, incluyendo la revisión visual contra la rúbrica de `contracts/theme-contract.md` en Inicio, playlist/colección, reproductor/letras y Ajustes, los tres tamaños de ventana, accesibilidad, offline/no red y la regresión móvil.
- [X] T024 Ejecutar la validación completa (`pnpm test -- --run`, `pnpm exec tsc --noEmit`, `pnpm build`, `pnpm exec playwright test` en `frontend/`) y registrar resultados y cualquier limitación en `specs/006-apple-desktop-theme/validation.md`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; crea la hoja CSS y su importación.
- **Foundational (Phase 2)**: depende de T001; T002/T003 son pruebas previas, T004/T005 implementan el catálogo y los tokens, T006 actualiza la tienda y el guard Android. Bloquea todas las historias.
- **User Story 1 (Phase 3)**: depende de Foundational; no depende de US2/US3.
- **User Story 2 (Phase 4)**: depende de Foundational; usa la hoja CSS de T001; no depende de US1 para sus estilos, aunque el flujo E2E reutiliza el tema ya seleccionable.
- **User Story 3 (Phase 5)**: depende de Foundational y de la hoja CSS; complementa US2.
- **Polish (Phase 6)**: depende de US1–US3 y de que las pruebas estén ejecutadas.

### User Story Dependencies

- **US1 (P1)**: puede completarse tras Phase 2; entrega el MVP seleccionable y persistente.
- **US2 (P1)**: puede completarse tras Phase 2; entrega la identidad visual de Inicio/biblioteca/listas.
- **US3 (P2)**: puede completarse tras Phase 2; entrega reproductor/letras y movimiento reducido.

### Within Each User Story

- Las pruebas se escriben antes de la implementación y deben fallar primero.
- El catálogo/tokens deben existir antes de la galería y de la hoja CSS.
- La galería y el flujo de selección deben existir antes de las capturas E2E de US2/US3.
- Los estilos de una misma hoja (`frontend/src/styles/apple-theme.css`) se editan secuencialmente: T014 → T015 → T016 → T018 → T019.

### Parallel Opportunities

- T001 puede ejecutarse solo al inicio.
- T002 y T003 son archivos de prueba distintos y pueden ejecutarse en paralelo.
- T005 y T006 pueden ejecutarse en paralelo después de T004 (archivos distintos).
- T007, T008, T009 y T010 son archivos distintos y pueden prepararse en paralelo.
- T020 y T021 son documentos distintos y pueden ejecutarse en paralelo.
- T024 requiere que terminen todas las tareas de implementación y documentación.

---

## Parallel Example: User Story 1

```bash
# Preparar en paralelo las pruebas de la historia 1:
Task: "Añadir pruebas de ThemeGallery en frontend/src/features/settings/ThemeGallery.test.tsx"
Task: "Añadir prueba de Apariencia en frontend/src/features/settings/SettingsView.test.tsx"
Task: "Crear E2E de Apple en frontend/e2e/apple-theme.spec.ts"
Task: "Añadir regresión móvil en frontend/src/components/mobile/MobileThemePreview.test.tsx"
```

## Parallel Example: Foundational

```bash
# Después de T004, catálogo y tienda pueden avanzar en archivos distintos:
Task: "Añadir tokens Apple en frontend/src/lib/theme.ts"
Task: "Actualizar tienda y guard Android en frontend/src/stores/themeStore.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (T001).
2. Completar Phase 2 (T002–T006).
3. Completar Phase 3 (T007–T012).
4. **STOP y VALIDAR**: seleccionar Apple, recargar, cambiar de tema y comprobar la galería móvil.
5. Este es el MVP: tema seleccionable y persistente, sin la capa visual completa.

### Incremental Delivery

1. Setup + Foundational → catálogo, tokens y tienda listos.
2. US1 → Apple seleccionable y persistente en escritorio (MVP).
3. US2 → identidad visual en Inicio, playlist/colección y listas.
4. US3 → reproductor flotante y letras coherentes.
5. Polish → documentación, capturas, validación completa y evidencia.

### Parallel Team Strategy

Con varias personas, tras Foundational:
- Persona A: US1 (galería, selección, persistencia).
- Persona B: US2 (capa CSS de Inicio/listas).
- Persona C: US3 (reproductor/letras) una vez definida la estructura CSS.

---

## Notes

- `[P]` significa archivos distintos y sin dependencia pendiente.
- `[US1]`, `[US2]`, `[US3]` trazan cada tarea a su historia.
- Las pruebas deben fallar antes de implementar.
- No se añaden dependencias, backend, red, cuenta ni cambios Android.
- Las rutas de `frontend/src/styles/apple-theme.css` se editan en secuencia para evitar conflictos.
- No se marca una tarea `[X]` sin haber ejecutado su comportamiento o registrado la evidencia manual solicitada.


---

## Phase 7: Convergence

- [X] T025 Reconciliar `spec.md`, `plan.md`, `data-model.md`, `research.md`, `contracts/theme-contract.md` y `quickstart.md` con la dirección visual aprobada en los prototipos (paleta carbón `#0F0F10`/`#18181A`/`#212124`/`#2C2C30`, acento verde `#1ED760`, Inicio sin accesos duplicados) y registrar la aprobación del usuario en `validation.md`; no revertir el tema implementado per FR-003/SC-003 (contradicts)
- [X] T026 Hacer que los controles primarios, sliders, interruptores y progreso de Apple consuman `--color-accent`/`--color-on-accent` (con el blanco/verde actuales como valores neutros del tema) para que el modo «De la portada» se aplique y vuelva al acento del tema, y añadir pruebas de contraste y restauración per FR-004 (partial)
- [X] T027 Ampliar `frontend/e2e/apple-theme.spec.ts` y `validation.md` con cobertura de Descargas, radio/autoplay, menús contextuales, notificaciones, estados vacío/carga/error y capturas/mediciones en 1280×720, 1440×900 y 1920×1080, incluyendo tiempos <1 s para cambio/restauración de tema per T013/FR-006/SC-001/SC-002/SC-003/SC-005 (partial)
- [X] T028 Verificar con teclado y añadir aserciones E2E de foco visible (≥2 px) y señal activa no dependiente solo del color en barra lateral, transporte, búsqueda, diálogos/menús y estados deshabilitados/carga/error; corregir los controles que fallen y registrar evidencia per T017/FR-011/SC-004 (partial)
- [X] T029 Mostrar el álbum en la información de pista del reproductor flotante Apple (o actualizar el contrato si se decide omitirlo) y cubrirlo en `apple-theme.spec.ts` per contracts/theme-contract.md (Reproductor inferior)/FR-008 (partial)
- [X] T030 Probar Apple con los efectos de ventana sólida/Mica/acrílico/transparente, corregir cualquier superficie opaca que anule el material o documentar la limitación en `validation.md`, y cubrirlo en E2E per Edge Cases (Preferencias existentes)/CHK031 (partial)
- [X] T031 Ajustar la sombra de la cápsula y superficies flotantes Apple a blur ≤48 px y opacidad ≤0,35, o actualizar la rúbrica del contrato con el valor aprobado, y verificar la captura per contracts/theme-contract.md (Sombras) (partial)

---

## Phase 8: Convergence

- [X] T032 Ampliar la cobertura de teclado y foco visible (≥2 px) de `frontend/e2e/apple-theme.spec.ts` al diálogo de listas, al menú Select (opciones y retorno con Escape), al botón Cerrar del error de Descargas y a los estados carga/sin resultados de búsqueda, manteniendo las comprobaciones de estados deshabilitados y activos no cromáticos; registrar la evidencia en `validation.md` per T028/FR-011/SC-004 (partial)
- [X] T033 Alinear `plan.md` (sección 3, selectores bajo `.app-shell`) y `contracts/theme-contract.md` (Aislamiento) con los selectores reales de Apple para el portal Radix de `SelectMenu` y las clases `immersive-apple-*`, o mover el portal dentro de `.app-shell`, y añadir una aserción de aislamiento que confirme que `.mobile-shell` nunca recibe estilos Apple per plan: scoped CSS/contracts/theme-contract.md (Aislamiento)/FR-013 (contradicts)
- [X] T034 Actualizar la rúbrica de `contracts/theme-contract.md` (Radios/Reproductor) o el CSS para que la cápsula completamente redondeada (`border-radius: 9999px`) y los márgenes de la píldora centrada en la columna principal coincidan con el rango aceptado (20–24 px / 12–20 px), y ajustar la aserción E2E al criterio acordado per contracts/theme-contract.md (Rúbrica visual medible) (contradicts)
