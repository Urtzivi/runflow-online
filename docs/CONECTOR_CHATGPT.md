# Conector de RunFlow para ChatGPT · revisión semanal

Fecha: 29 de diciembre de 2026. Herramienta nueva: `get_weekly_coaching_context` (esquema de salida `1.0.0`, servicio `1.1.0`).

## 1. Diagnóstico: por qué ChatGPT solo veía 3 herramientas

| Capa | Qué se comprobó | Resultado |
| --- | --- | --- |
| Repositorio (`main` en 19364fd) | `MCP_TOOLS` en `assistant-api-hook.js` | 25 herramientas |
| Arranque | `render.yaml` › `startCommand` precarga `-r ./assistant-api-hook.js`; el hook intercepta `http.createServer` y atiende `/mcp` | Se carga (probado con el arranque real en `scripts/test-assistant-weekly-e2e.cjs`) |
| Instancia publicada (`runflow-online-pilot`) | `tools/list` con la credencial del entorno de Claude, 29-12-2026 | 25 herramientas, mismos nombres y anotaciones que el repositorio |
| ChatGPT | Sesión examinada por Urtzi | 3 herramientas: `list_athletes`, `get_daily_report`, `create_week_proposal` |

Esas 3 son exactamente el catálogo de la primera versión del asistente. El servidor anuncia `listChanged:false` y la versión `1.0.0` no cambió nunca, así que ChatGPT se quedó con la lista que leyó al crear la conexión. No hay otra ruta, adaptador ni filtro en el servidor. **Causa más probable: catálogo guardado en ChatGPT sin refrescar.** Queda pendiente confirmarlo en ChatGPT (pulsar Refresh, ver apartado 5).

Hallazgos de permisos corregidos en este cambio:

- `send_questionnaire` (envía un cuestionario al móvil del atleta) se trataba como lectura. Ahora necesita permiso `draft`.
- Cualquier herramienta nueva sin clasificar se trataba como lectura. Ahora solo las de `READ_TOOLS` son lectura; el resto pide `draft` o `apply`.
- `tools/list` anunciaba todo el catálogo a cualquier credencial. Ahora una credencial sin `draft` solo ve lecturas, y una credencial con perfil solo ve su lista.
- Una credencial con `draft` recibía `apply` automáticamente. Se mantiene igual para Claude, pero no para credenciales con perfil.

## 2. Qué cambia

| Capacidad | Origen real | Implementado | Prueba superada | Verificado desde ChatGPT |
| --- | --- | --- | --- | --- |
| Lectura semanal completa por atleta | `assistant-weekly-context.js` (nuevo) | Sí | 01-16 | Pendiente |
| Clases dirigidas reservadas antes del resto (`gym` de la ficha, lunes = 1) | `athlete_profiles.availability` + `workouts` | Sí | 02, 03, 04, 05, 16 | Pendiente |
| Ejecución real y conciliación con registros manuales | `activities`, `manual_session_logs`, `workouts` | Sí | 06, 07, 09, 16 | Pendiente |
| Fútbol, partidos futuros y cuestionarios | programa de fútbol, `RF_FOOTBALL|`, cuestionarios | Sí | 08 | Pendiente |
| Recuperación 7 frente a 28 días con nº de observaciones | `daily_metrics`, chequeo diario, RPE y dolor | Sí | 10 | Pendiente |
| Referencias por deporte (D+/D−, FTP, zonas) | `activities.raw_summary`, `training_zones`, Intervals opcional | Sí | 11 | Pendiente |
| Objetivos y temporada conciliados | `goals`, temporada guiada | Sí | 12 | Pendiente |
| Credencial solo lectura «ChatGPT semanal» | `assistant-api-hook.js` + Coach › Conexiones | Sí | 13, 14, e2e | Pendiente |
| Detalle de sesión solo manual | `get_session_analysis` | Sí | MCP | Pendiente |
| `get_daily_report` ya no compara con la primera sesión del día | `assistant-api-hook.js` | Sí | indirecta (07) | No aplica |
| `get_week_review` cuenta clases confirmadas a mano y lee el sueño en segundos | `assistant-analyst.js` | Sí | 16 | No aplica |
| Motor: clase fija desaparece en semana de competición | `running-guided-plan.js` | Reproducido (03b); arreglo en un PR aparte | 03b | No aplica |

Archivos: `assistant-weekly-context.js` (nuevo), `assistant-api-hook.js`, `assistant-analyst.js`, `public/js/coach-assistant.js`, `public/coach.html` (versión del script), `scripts/validate-v9-batch.mjs` (versión), pruebas nuevas en `scripts/`.

## 3. Contrato

Entrada (servidor valida todo, sin redondeos silenciosos):

```json
{ "athlete_id": "11111111-1111-4111-8111-111111111111", "review_week_start": "2026-12-28", "history_weeks": 6 }
```

- `review_week_start` tiene que ser una fecha real y lunes. `history_weeks` entero de 4 a 12. Cualquier otro parámetro (por ejemplo `coach_id`) se rechaza.
- El entrenador sale de la credencial; se comprueba la asignación y que el atleta esté activo antes de leer nada.
- Semana revisada = 28-12 a 3-1; objetivo = 4-1 a 10-1 (lunes + 7 días naturales); historial = 6 semanas completas antes del 28-12. Los instantes se dan como intervalos semiabiertos en UTC calculados con `Europe/Madrid` (la semana del cambio de hora dura 167 o 169 h).

Salida: `structuredContent` con 13 secciones fijas (`meta`, `athlete`, `constraints`, `goals`, `season`, `availability`, `fixed_commitments`, `review`, `recovery`, `history`, `zones`, `target_week`, `quality`) y `content[0].text` con un resumen de 6 líneas más el mismo JSON (igual que el resto de herramientas, para Claude y ChatGPT). Ejemplo sintético completo y validado: `docs/conector-chatgpt/ejemplo-entrada.json` y `ejemplo-salida.json` (se regeneran con `node scripts/example-weekly-context.cjs`).

Reglas clave:

- **Reservas.** Una por día con `gym` en la ficha original. `duration_min` = `strength_minutes`; si falta, `null` y pregunta al entrenador (nunca los 60 min por defecto del motor). `start_local` es `null` mientras la ficha no tenga hora. Estado `covered` (con `matched_workout_id` y `plan_state`), `missing_from_plan`, `conflict` (movida, duplicada, acortada, opcional, ocupada, bloqueada por excepción) o `cancelled_by_coach` (solo con excepción confirmada). Ni cuota de fuerza cero, ni borrador, ni descarga, ni competición quitan una reserva. Doblar = solo complemento opcional dentro de `extra_minutes`.
- **Ejecución.** Vínculo explícito (`workout_id`) › registro manual de la sesión › inferencia solo si hay una sesión y una actividad del mismo deporte ese día (confianza media, con evidencia). Si no, `ambiguous` y sus minutos van aparte. Reloj + nota de la misma sesión = una unidad con la medida del reloj y la nota como feedback. Una confirmación manual sin minutos queda con minutos `null`. Chequeos diarios y cuestionarios no son ejercicio. Sin registro = `unconfirmed`, no incumplimiento.
- **Cumplimiento** = obligatorias, publicadas y vencidas. Borradores, opcionales y extras no cuentan.
- **Fuentes.** Principales (ficha, semanas, sesiones, actividades, registros): si fallan, error explícito para ese atleta. Opcionales (métricas, objetivos, temporada, zonas, fútbol, cuestionarios, propuestas, Intervals): siguen con estado `ok`, `empty`, `not_configured`, `stale`, `unavailable` o `partial`. Intervals solo se consulta para las zonas, con 4 s de límite; nunca se fuerza una sincronización.
- **Privacidad.** Sin correo, teléfono, fecha de nacimiento (solo edad y si es menor), GPS, audio ni comentarios libres. Los textos de ficha van recortados. La lectura solo escribe una línea de auditoría.

Medido con datos sintéticos (sin red): 13 consultas por atleta, unos 14 a 19 KB de JSON por atleta y 25 ms de cálculo; igual con 6 que con 30 atletas. Ruta normal para 6 atletas: 7 llamadas MCP (1 `list_athletes` + 6 contextos).

Fuentes que todavía no existen y se documentan sin inventar:

- **Hora de la clase**: la ficha no la guarda. Propuesta compatible: `availability.days[n].start_time` (`HH:MM`), sin migración (es JSON).
- **Excepciones por fecha**: se leen de `availability.exceptions` (`[{date, kind: 'cancel_guided_strength' | 'unavailable' | 'available', confirmed_by_coach, note}]`) si existen. Todavía no hay pantalla en el Coach para crearlas.
- **Versiones de la ficha**: no hay histórico. Se devuelve la vigente con `profile_validity` y aviso en consultas históricas.
- **Zona horaria del atleta**: no hay columna. Se usa la hora local del reloj (`start_date_local`) y, si falta, `Europe/Madrid`.

## 4. Pruebas

```
node --test scripts/test-assistant-weekly-context.cjs   # casos 01-16 + 03b + rendimiento
node --test scripts/test-assistant-weekly-mcp.cjs       # permisos (13, 14), catálogo de Claude intacto
node --test scripts/test-assistant-weekly-e2e.cjs       # arranque real de render.yaml + initialize → tools/list → tools/call
for f in scripts/test-*.cjs; do node --test "$f"; done  # todo
```

`scripts/validate-v9-batch.mjs` ya fallaba en `main` antes de este cambio (marcador `athlete-nueva-cara.js?v=1.3.0`); falla igual.

## 5. Activación en ChatGPT

1. Fusionar el PR. Render despliega solo (`autoDeploy`). Para volver atrás: revertir el commit del PR en GitHub y Render vuelve a desplegar la versión anterior. La conexión de Claude no cambia.
2. En RunFlow Coach › Ajustes › Conexiones, pulsar **Crear credencial solo lectura (ChatGPT semanal)** y copiar la dirección del conector que aparece (lleva la credencial dentro: no pegarla en conversaciones). Caduca a los 90 días; para renovarla se crea otra igual y se revoca la vieja.
3. En ChatGPT, en la configuración de la conexión RunFlow (Apps / Conectores, modo desarrollador), cambiar la URL por la nueva y pulsar **Refresh**. Comprobar en una conversación nueva que aparecen exactamente `list_athletes`, `get_weekly_coaching_context`, `get_session_analysis` y `get_daily_report`.
4. Revocar en Conexiones la credencial antigua que usaba ChatGPT (la que permitía `create_week_proposal`) cuando la nueva funcione.
5. Probar en ChatGPT con esta petición:

> Usa RunFlow en modo lectura. Comprueba qué herramientas tienes disponibles y consulta el contexto de la semana del 28 de diciembre de 2026 de un atleta de prueba autorizado. Muéstrame los objetivos, las restricciones, la cobertura de datos, las sesiones previstas frente a las realizadas y las clases dirigidas del 4 al 10 de enero. Distingue qué estaba ya en el calendario y qué procede de la ficha. Indica qué falta por confirmar. No guardes ni envíes nada.

6. Comprobar también que la tarea programada «Entrenador semanal de RunFlow» ve las mismas herramientas (no solo el chat manual).

### Texto para la tarea semanal (solo el apartado de obtención de datos)

> Consulta `list_athletes` al inicio de cada revisión. Para cada atleta activo, incluso sin Intervals, llama a `get_weekly_coaching_context` con su `athlete_id`, el lunes de la semana que cierras en `review_week_start` y `history_weeks: 6`. Verifica que `target_week.start` es el lunes siguiente al domingo que cierras. Lee primero `constraints`, `fixed_commitments` (clases dirigidas: `missing_from_plan` o `conflict` hay que resolverlos) y `target_week.days`. Después contrasta `review.sessions` (plan) con `review.executed_units` (lo hecho), `recovery`, `history` y `goals`. Usa `get_session_analysis` (con el `detail_ref` que trae cada unidad) solo para sesiones clave o discrepancias justificadas, y `get_daily_report` para lagunas puntuales. Si `review_open` es true, trata la revisión como provisional. Si la herramienta no está disponible, conserva la revisión diaria anterior e indica la limitación. No recurras a otra vía ante una falta de autorización. Si falla un atleta, continúa con los demás. Contrasta la propuesta con cada reserva antes de mostrarla. Expón los datos que falten (`quality.missing_critical`, `quality.questions_for_coach`) y qué decisiones condicionan. Devuelve únicamente mi propuesta privada en ChatGPT. No guardes borradores, no apliques cambios ni envíes mensajes.

## 6. Pendiente de verificar

| Fase | Estado |
| --- | --- |
| Implementación local y pruebas sintéticas | Superada (ver apartado 4) |
| Disponibilidad en el servidor | Pendiente: tras fusionar, `tools/list` en la instancia debe dar 26 herramientas a Claude y 4 a la credencial de solo lectura |
| Visibilidad en ChatGPT | Pendiente: Refresh + conversación nueva |
| Ejecución de la tarea programada | Pendiente: primer domingo tras activarla |
| Datos reales | Pendiente: ninguna prueba ha usado datos reales; la primera lectura real conviene compararla con el Coach para un atleta con clases fijas |
