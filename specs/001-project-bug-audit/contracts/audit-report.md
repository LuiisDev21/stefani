# Contract: Informe de auditoría de bugs

**Feature**: `001-project-bug-audit` | **Version**: 1.0.0 | **Date**: 2026-12-31

Este contrato define la estructura obligatoria de
`specs/001-project-bug-audit/report.md` y las reglas de ejecución de solo
lectura que debe cumplir la auditoría. Es la referencia para validar el
entregable en `quickstart.md` y para las tareas de implementación.

## 1. Reglas de ejecución (solo lectura)

- La auditoría **DEBE** ejecutarse desde la raíz del repositorio y registrar el
  hash corto de `main` como revisión base.
- La auditoría **NO DEBE** modificar archivos de producto (`internal/`, `cmd/`,
  `main*.go`, `platform*.go`, `frontend/src/`, `build/`, `.github/`, `scripts/`,
  `README.md`, `docs/`), dependencias, base de datos del usuario,
  `config.json` ni artefactos de release.
- Las pruebas **DEBEN** usar perfiles/directorios temporales aislados; los
  temporales y procesos creados para reproducir hallazgos se eliminan al
  terminar.
- Los únicos archivos persistidos por esta feature son los de
  `specs/001-project-bug-audit/` (informe y artefactos de la feature).
- No se usan credenciales reales, cuentas de terceros de pago ni acciones
  destructivas; si una verificación las requiere, se registra como limitación.
- Todo valor sensible (tokens, cookies, claves, correos, rutas de usuario) se
  sustituye por `[REDACTED]` antes de escribirlo en el informe.

## 2. Estructura obligatoria del informe

El informe **DEBE** estar en español, en Markdown, con estas secciones en este
orden:

1. `# Auditoría integral de bugs — STEFANI`
2. `## Resumen ejecutivo`
   - Encabezado de auditoría: id, fecha, revisión base (`main` + hash corto), estado (`draft`/`validated`/`final`) y alcance.
   - Conteo de hallazgos por severidad y por confianza.
   - Top 5 de hallazgos más graves por `priority`/`severity` con ID, título, prioridad, severidad y acción recomendada; legible en menos de 5 minutos.
3. `## Mapa de cobertura`
   - Tabla con encabezados:
     `| Área | Rutas | Nivel | Verificación | Hallazgos | Limitaciones |`
   - `Nivel` solo puede ser `Completa`, `Parcial` o `No verificada`.
   - Debe incluir al menos las áreas de FR-001: escritorio/UI, reproducción y
     medios, letras/IA aplicable, biblioteca/playlists, persistencia/privacidad,
     Android (nativa + puente + Gradle), build/release/CI, documentación y
     pruebas.
   - Cada fila debe referenciar al menos una verificación (`V-NNN`) o una
     limitación (`L-NNN`); las filas `No verificada` exigen `L-NNN`.
4. `## Estado de las pruebas`
   - Tabla de `VerificationRun`: `ID | Comando/prueba | Área | Resultado | ¿Previo? | Notas`.
   - Resultado en `Pasó`, `Falló`, `Omitido` o `Bloqueado`.
   - Los fallos previos o intermitentes se marcan `¿Previo? = Sí` y se separan
     de los bugs nuevos.
5. `## Hallazgos priorizados`
   - Ordenados por prioridad (`P1` primero), severidad y confianza; primero los confirmados más graves.
   - Cada hallazgo usa el bloque de la sección 3 de este contrato.
   - No puede haber dos hallazgos con la misma causa raíz.
6. `## Limitaciones`
   - Tabla `ID | Área | Qué no se verificó | Motivo | Verificación necesaria`.
   - Toda cobertura `Parcial` o `No verificada` debe tener al menos una fila.
7. `## Próximos pasos`
   - Lista priorizada con ID de hallazgo y acción (`spec`, `plan`, `hotfix` o
     `monitor`), sin implementar correcciones en esta auditoría.

## 3. Esquema obligatorio de un hallazgo

Cada hallazgo **DEBE** incluir todos los campos siguientes (un campo por
línea, en este orden):

```markdown
### F-001 — <título conciso>

- **Área / plataforma**: COV-XX · escritorio | android | shared | release | docs
- **Categoría**: funcional | seguridad | integridad | regresión | build | documentación
- **Severidad**: crítica | alta | media | baja
- **Confianza**: confirmado | probable | posible | no reproducible
- **Prioridad**: P1 | P2 | P3 | P4 | P5
- **Precondiciones**: <entorno, datos y estado necesarios>
- **Pasos de reproducción**:
  1. <paso>
  2. <paso>
- **Resultado esperado**: <qué debería pasar>
- **Resultado observado**: <qué pasa realmente>
- **Evidencia**: <resumen saneado + referencia V-NNN, archivo:línea o comando; si es intermitente, indicar intentos y frecuencia>
- **Impacto**: <consecuencia concreta>
- **Remediación sugerida**: <acción recomendada>
- **Causa raíz / duplicados**: <root_cause_key; IDs fusionados o «ninguno»>
- **Vigencia**: vigente | desactualizado (<motivo>)
- **Siguiente paso**: spec | plan | hotfix | monitor
```

Reglas del esquema:

- `F-NNN` es único y secuencial (tres dígitos).
- `COV-XX` debe existir en el mapa de cobertura.
- `Confirmado` exige pasos de reproducción completos y evidencia no vacía; no se
  acepta como confirmado un hallazgo sustentado solo en la salida de una
  herramienta.
- `Probable`, `Posible` y `No reproducible` deben explicar en la evidencia o en
  el impacto qué falta para confirmar o por qué no se reproduce.
- Un hallazgo de seguridad no incluye payloads destructivos ni datos sensibles;
  cualquier secreto se muestra como `[REDACTED]`.
- Los hallazgos con la misma causa raíz se consolidan en el ID más bajo y las
  demás ubicaciones se listan en «Causa raíz / duplicados».

## 4. Criterios de aceptación verificables

El informe se considera válido si cumple todo lo siguiente:

- [ ] Contiene las siete secciones de la sección 2 en el orden indicado.
- [ ] Todas las áreas mínimas de FR-001 aparecen en el mapa de cobertura.
- [ ] Cada fila del mapa tiene nivel válido y verificación o limitación asociada.
- [ ] Cada `F-NNN` tiene todos los campos del esquema y valores de enum válidos.
- [ ] Todo hallazgo `Confirmado` tiene reproducción y evidencia; ninguno se basa
      solo en un hit de herramienta.
- [ ] No hay dos hallazgos con la misma `root_cause_key`.
- [ ] Los hallazgos están ordenados por prioridad (`P1` primero), con los confirmados más graves primero.
- [ ] El resumen ejecutivo permite identificar el top 5 y su acción en menos de
      5 minutos.
- [ ] Toda limitación indica qué verificación falta para cerrarla.
- [ ] Los fallos previos de pruebas están separados de los bugs nuevos.
- [ ] El encabezado del informe refleja `AuditRun.status = final` tras la validación.
- [ ] No aparecen secretos, tokens, cookies, correos ni rutas personales sin
      redactar.
- [ ] Existe cero diff en archivos de producto y cero artefactos de release
      nuevos o modificados por la auditoría.
- [ ] El informe está en español y enlaza desde `spec.md` cuando se finaliza.

## 5. Fuera de contrato

- No incluye correcciones de código, parches, nuevas dependencias ni cambios de
  configuración.
- No incluye una prueba de penetración formal ni explotación de servicios de
  terceros.
- No reemplaza `docs/TESTING.md` ni `docs/SECURITY.md`; los complementa con el
  estado observado en esta auditoría.
