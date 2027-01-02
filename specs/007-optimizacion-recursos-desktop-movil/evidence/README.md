# Evidencia de rendimiento — feature 007

Directorio local para guardar los informes JSON del arnés de medición (`baseline-*.json`, `after-*.json`) y `README.md` de entorno.

Reglas:

- Usar un perfil aislado `STEFANI_HOME`; nunca modificar la base real del usuario.
- Copiar la base actual aislada para `library-copy`; no incluir cookies, tokens ni rutas privadas en los informes.
- Registrar como `limitations` cualquier métrica no observable: GPU sin contador, TinyDroid sin segundo plano real, audio en pantalla apagada no verificable.
- Las mediciones se hacen en el mismo equipo, datos y escenarios antes y después de los cambios.
- Las capturas visuales de línea base y final viven en `../screenshots/` (T005/T046).
