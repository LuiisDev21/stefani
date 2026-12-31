# Feature Specification: Auditoría integral de bugs del proyecto

**Feature Branch**: `001-project-bug-audit`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "analiza todo el proyecto en busca de bugs"

**Informe**: [report.md](./report.md) — auditoría ejecutada el 2026-12-31 sobre la revisión `9616867`.

## Clarifications

### Session 2026-12-31

- Q: ¿La auditoría debe incluir vulnerabilidades de seguridad dentro del mismo informe de bugs o limitarse a defectos funcionales y de estabilidad? → A: A — incluir bugs funcionales y riesgos de seguridad directamente observables en lo revisado, sin pentest formal.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Cobertura completa del proyecto (Priority: P1)

Como responsable del proyecto quiero una auditoría que revise todas las superficies
del producto y del repositorio, con un mapa explícito de qué se revisó y con qué
profundidad, para saber que no quedaron áreas importantes sin mirar.

**Why this priority**: Sin cobertura verificable, cualquier lista de bugs da una
falsa sensación de seguridad y deja defectos ocultos en plataformas o flujos que
no se tocaron.

**Independent Test**: Se puede probar entregando el mapa de cobertura y
comprobando que cada superficie declarada (escritorio, Android, núcleo
compartido, almacenamiento y privacidad, automatización de builds/releases,
documentación y pruebas) tiene al menos un hallazgo, una verificación sin
hallazgos o una limitación explícita.

**Acceptance Scenarios**:

1. **Given** el repositorio en su rama principal actual, **When** se ejecuta la
   auditoría, **Then** el informe enumera todas las superficies del producto y
   del repositorio y marca cada una como revisada, sin hallazgos o no revisada
   con el motivo.
2. **Given** una superficie que no puede verificarse en el entorno disponible,
   **When** se intenta cubrirla, **Then** queda registrada como limitación con
   lo que haría falta para completarla, sin presentarla como revisada.
3. **Given** una superficie con varios módulos o flujos, **When** se audita,
   **Then** el mapa distingue los módulos efectivamente inspeccionados de los
   que solo recibieron una revisión superficial.

---

### User Story 2 - Hallazgos confiables y reproducibles (Priority: P1)

Como responsable del proyecto quiero que cada bug reportado tenga evidencia,
reproducción, impacto y nivel de confianza, para poder decidir qué corregir sin
perder tiempo en falsos positivos ni en suposiciones.

**Why this priority**: Un reporte sin reproducción no es accionable y puede llevar
a cambios riesgosos o a descartar defectos reales; la confianza del informe es
el valor central de la auditoría.

**Independent Test**: Se puede probar revisando cualquier hallazgo del informe y
comprobando que incluye área afectada, plataforma, severidad, confianza,
precondiciones, pasos de reproducción, resultado esperado y observado,
evidencia, impacto y remediación sugerida; los marcados como no confirmados
indican explícitamente qué prueba falta.

**Acceptance Scenarios**:

1. **Given** un defecto confirmado, **When** se agrega al informe, **Then**
   incluye todos los campos obligatorios y una reproducción que falla tal como
   se describe.
2. **Given** una salida de herramienta o un indicio no reproducido, **When** no
   se puede confirmar, **Then** se clasifica como posible o no reproducible y
   no se presenta como bug confirmado.
3. **Given** dos reportes que describen la misma causa raíz, **When** se
   consolidan, **Then** aparece un solo hallazgo con toda la evidencia y una
   referencia a los reportes duplicados.
4. **Given** un hallazgo con credenciales, datos personales o rutas sensibles en
   su evidencia, **When** se publica el informe, **Then** esos valores aparecen
   redactados y no se expone ningún secreto.

---

### User Story 3 - Informe priorizado y sin efectos secundarios (Priority: P2)

Como responsable del proyecto quiero recibir un informe priorizado que pueda
revisarse rápido, sin que la auditoría modifique el comportamiento de la app,
los datos del usuario ni los artefactos de release.

**Why this priority**: La auditoría debe permitir decidir el siguiente paso sin
introducir riesgo operativo ni cambios de producto no solicitados.

**Independent Test**: Se puede probar comparando el estado del repositorio, la
base de datos local y los artefactos de release antes y después de la
auditoría: no hay cambios de comportamiento ni de datos, y el informe permite
identificar los hallazgos más graves en el resumen inicial.

**Acceptance Scenarios**:

1. **Given** la auditoría terminada, **When** se revisa el resumen, **Then**
   los hallazgos están ordenados por impacto, probabilidad y facilidad de
   confirmación, con los confirmados de mayor severidad primero.
2. **Given** una auditoría solicitada solo para analizar, **When** se completa,
   **Then** no se corrigen bugs, no se agregan dependencias, no se cambian
   ajustes del usuario y no se publica ningún release.
3. **Given** una ejecución con pruebas automatizadas, **When** aparecen fallos
   existentes o intermitentes, **Then** se reportan como estado previo de las
   pruebas y se separan de los bugs nuevos encontrados en la revisión.
4. **Given** el informe final, **When** se consulta la sección de próximos
   pasos, **Then** cada hallazgo priorizado tiene una acción recomendada y una
   indicación de si requiere spec, plan o corrección directa.
5. **Given** un riesgo de seguridad observable en el código o los flujos
   revisados (por ejemplo, un secreto expuesto o una validación faltante),
   **When** se confirma de forma segura y reproducible, **Then** se reporta con
   la misma evidencia, confianza e impacto que un bug funcional, sin ejecutar
   ataques destructivos ni comprometer datos.

### Edge Cases

- Un defecto solo se manifiesta en escritorio y otro solo en Android: el
  informe debe indicar la plataforma afectada y no generalizar al resto.
- Una superficie depende de un dispositivo real, una cuenta externa o una
  instalación firmada no disponible: se registra como no verificada y se indica
  la prueba necesaria, sin inventar resultados.
- Las pruebas existentes pasan pero el flujo sigue roto en un caso límite: el
  hallazgo se reporta con reproducción manual y se explica por qué la suite no
  lo detecta.
- Un fallo es intermitente o depende de una condición de carrera: se intenta
  reproducir más de una vez y se registra la frecuencia observada y la
  confianza, sin convertirlo en confirmado si no se sostiene.
- Un hallazgo aparece en código compartido y en una variante de plataforma: se
  consolida una sola causa raíz y se listan todos los lugares afectados.
- El informe encuentra un secreto real o un dato personal: se redacta el valor
  y se recomienda rotarlo o eliminarlo sin copiarlo al documento.
- El repositorio cambia durante la auditoría: se fija la revisión base y se
  indica explícitamente si algún hallazgo quedó desactualizado.
- La auditoría no encuentra bugs confirmados: se entrega el mapa de cobertura,
  las verificaciones ejecutadas y las limitaciones, sin inventar hallazgos.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La auditoría DEBE cubrir todas las superficies declaradas del
  producto y del repositorio: aplicación de escritorio, aplicación Android,
  núcleo compartido de reproducción/letras/biblioteca, persistencia y
  privacidad, automatización de builds y releases, documentación y pruebas.
- **FR-002**: El informe DEBE incluir un mapa de cobertura que indique, para
  cada superficie, qué se revisó, cómo se verificó y si se encontraron
  hallazgos o limitaciones.
- **FR-003**: La auditoría DEBE inspeccionar tanto el comportamiento estático
  como los flujos ejecutables disponibles, usando las pruebas y verificaciones
  del proyecto sin modificar el código de producto.
- **FR-004**: Cada hallazgo DEBE contener como mínimo: identificador, título,
  área y plataforma afectadas, severidad, nivel de confianza, precondiciones,
  pasos de reproducción, resultado esperado, resultado observado, evidencia,
  impacto y remediación sugerida.
- **FR-005**: Cada hallazgo DEBE clasificarse como confirmado, probable, posible
  o no reproducible; la salida de una herramienta o un indicio aislado solo
  puede ascender a confirmado si se reproduce con evidencia propia.
- **FR-006**: Los hallazgos duplicados DEBEN consolidarse en uno solo con la
  causa raíz común y las ubicaciones afectadas; el informe no debe repetir el
  mismo problema con títulos distintos.
- **FR-007**: Los hallazgos DEBEN ordenarse por impacto, probabilidad de
  ocurrencia, facilidad de explotación o reproducción y esfuerzo de remediación,
  con los confirmados más graves primero.
- **FR-008**: La auditoría DEBE registrar explícitamente las superficies y
  casos que no pudo verificar, con el motivo y la prueba que faltaría, en lugar
  de afirmar una cobertura total.
- **FR-009**: La auditoría DEBE ser de solo lectura sobre el producto: no
  corrige bugs, no cambia el comportamiento, no agrega dependencias, no altera
  la base de datos del usuario, no modifica la configuración local y no
  publica artefactos de release.
- **FR-010**: La auditoría DEBE fijar la revisión base sobre la que trabaja e
  indicar si algún hallazgo quedó desactualizado por cambios posteriores.
- **FR-011**: El informe DEBE separar los fallos previos o intermitentes de la
  suite de pruebas de los defectos nuevos encontrados durante la revisión.
- **FR-012**: El informe NO DEBE contener credenciales, tokens, cookies, datos
  personales ni rutas sensibles sin redactar; cualquier evidencia sensible DEBE
  mostrarse como valor redactado.
- **FR-013**: La auditoría DEBE limpiar los archivos temporales y procesos que
  haya creado para reproducir o verificar hallazgos, sin tocar archivos ajenos
  a la tarea.
- **FR-014**: El informe final DEBE entregarse en español e incluir un resumen
  ejecutivo, el mapa de cobertura, los hallazgos priorizados, las limitaciones
  y los próximos pasos recomendados.
- **FR-015**: La auditoría DEBE detenerse y avisar si una verificación requiere
  acceso, datos o una acción destructiva que no están disponibles, en lugar de
  simular o inventar resultados.
- **FR-016**: La auditoría DEBE incluir los riesgos de seguridad directamente
  observables en el código y los flujos revisados (como secretos expuestos,
  validación de entradas ausente o permisos excesivos), reportados con la misma
  evidencia y confianza que los bugs funcionales; no incluye pentest formal ni
  explotación destructiva.

### Key Entities *(include if feature involves data)*

- **Auditoría**: ejecución acotada sobre una revisión del repositorio, con
  fecha, alcance, revisión base y responsable; agrupa cobertura, hallazgos y
  limitaciones.
- **Área de cobertura**: superficie o módulo del producto/repositorio con su
  nivel de revisión (completa, parcial o no verificada) y evidencia asociada.
- **Hallazgo**: bug o riesgo observado con identificador, severidad, confianza,
  reproducción, evidencia, impacto, remediación y referencias duplicadas.
- **Limitación**: caso que no pudo verificarse, con motivo, superficie afectada
  y prueba necesaria para completarlo.
- **Evidencia**: salida, captura, traza o pasos observados que sustentan un
  hallazgo, saneados de datos sensibles.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100 % de las superficies declaradas en el alcance tiene una
  entrada en el mapa de cobertura con nivel de revisión y motivo si quedó
  parcial o no verificada.
- **SC-002**: El 100 % de los hallazgos reportados incluye todos los campos
  obligatorios y una reproducción o una explicación explícita de por qué no se
  pudo reproducir.
- **SC-003**: Cero hallazgos se presentan como confirmados sin evidencia de
  reproducción propia; cero hallazgos se presentan como bugs confirmados a
  partir únicamente de la salida de una herramienta.
- **SC-004**: Cero hallazgos duplicados por causa raíz en el informe final.
- **SC-005**: El responsable del proyecto puede identificar los cinco
  hallazgos más graves y la acción recomendada para cada uno en menos de cinco
  minutos desde el inicio del informe.
- **SC-006**: La auditoría deja cero cambios en el código de producto, cero
  cambios en los datos del usuario y cero artefactos de release nuevos o
  modificados.
- **SC-007**: Cero credenciales, tokens, cookies, datos personales o rutas
  sensibles sin redactar aparecen en el informe final.
- **SC-008**: El 100 % de las limitaciones registradas indica qué verificación
  falta para convertirla en cobertura completa.
- **SC-009**: El informe final está en español y contiene resumen ejecutivo,
  cobertura, hallazgos priorizados, limitaciones y próximos pasos.

## Assumptions

- La solicitud es una auditoría de solo lectura; las correcciones de los bugs
  encontrados se planifican y ejecutan en iteraciones posteriores, salvo que el
  usuario pida lo contrario.
- La revisión base es la rama principal actual del repositorio; si cambia
  durante la auditoría, se documenta la revisión usada y se marca lo que pueda
  haber quedado desactualizado.
- El entorno local permite ejecutar las suites y comprobaciones existentes,
  pero no necesariamente un dispositivo Android real, una cuenta de proveedor
  externo ni una instalación firmada de la Store; esos casos se reportarán como
  limitaciones si no están disponibles.
- No se usarán credenciales reales, datos personales ni servicios de terceros
  de pago para reproducir problemas; cuando haga falta una cuenta o una compra,
  se documentará como precondición no verificada.
- El informe se guarda en el repositorio como documentación de la auditoría,
  sin incluir secretos ni datos de usuario, y se puede enlazar desde la spec.
- Los bugs confirmados se priorizan con la misma lógica de impacto de la
  constitución del proyecto: impacto, probabilidad, explotabilidad y facilidad
  de remediación.
- No se consideran bugs de producto los fallos provocados por servicios
  externos caídos, falta de red o cambios de una API de terceros; si afectan la
  experiencia, se reportan como riesgos con evidencia y confianza adecuadas.
- La auditoría incluye bugs funcionales y riesgos de seguridad directamente
  observables en el código y los flujos revisados (por ejemplo, secretos
  expuestos, validación de entradas faltante o permisos excesivos), pero no es
  una revisión de seguridad formal ni una prueba de penetración completa; los
  hallazgos de seguridad siguen las mismas reglas de evidencia y confianza que
  los bugs funcionales.
