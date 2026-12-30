# RunFlow v1.1 · P0 — Decision Engine y verificador deportivo

Fecha: 30-12-2026. Estado: rama de desarrollo, **sin desplegar**. Modo por defecto: `shadow`.

## Qué cambia

| Hallazgo | Causa encontrada en el código | Cambio |
|---|---|---|
| RF-01 fartlek aprobado tras interrupción y fuerza RPE 8–9 | `weekAdvice` (motor) solo mira las 2 últimas semanas: no conoce la interrupción de carrera; necesita 2 RPE con diferencia ≥ 1,5 o dolor ≥ 3 para «bajar», y aun así deja una sesión dura. `verifyWeek` es estructural. | Verificador deportivo separado (`decision-engine.js`): con varias señales a la vez (interrupción + RPE muy por encima + molestia) bloquea la intensidad, conserva las clases y no propone sustituto duro. |
| RF-02 plan de 140 min con historial escaso | El punto de partida venía solo de actividades del reloj; sin 3 semanas con datos, el motor usa su referencia. | El historial incluye registros manuales; el Decision Engine marca `SEASON_REVIEW_REQUIRED` y nunca recupera volumen perdido. |
| RF-03 33 días en vez de 29 | `lastConfirmed` contaba hasta el domingo de la semana revisada. | `days_since_last_run` = hasta hoy (Madrid). Campos nuevos `days_since_last_confirmed_as_of`, `..._at_target_start`, `convention`. |
| RF-04 50 min manuales → 0; 1/4 frente a 0/4 | `historyFromActivities` solo suma actividades del reloj. El consejo contaba sesiones de semanas en borrador y no reconocía una carrera sin vínculo. Las ventanas son distintas (2 semanas frente a la semana revisada): diferencia legítima que ahora se explica. | Historial = reloj + manual sin duplicar. Consejo: solo semanas publicadas, emparejamiento inequívoco (como el contexto semanal) y `advice.method` + `advice.data.window`. |
| RF-05 dominios de intensidad | Distintos métodos (zonas de pulso frente a propósito de la sesión). | `INTENSITY_METHODS_DIFFER`: se muestran por separado, no se suman. (Mapeo del análisis de sesión: pendiente P1.) |
| RF-06 dolor de fútbol no visible | El contexto semanal solo miraba 14 días. | `constraints.pain_history` (hasta 6 semanas) como `antecedent_to_confirm`. Menores: `MINOR_ATHLETE`, sin extrapolar dosis; exposición = minutos conocidos + unidades sin duración. |
| RF-07 perfil con programa ajeno | No había comprobación. | `PROFILE_MISMATCH` → `needs_confirmation`, hipótesis no confirmada, nada se borra ni se añade. |
| RF-08 perfiles sin mínimos | El motor planificaba por defecto. | `MISSING_MINIMUMS` → `needs_input` con preguntas; carga desconocida ≠ 0. |
| RF-09 «Opcional» como obligatoria; reservas `missing_from_plan` | `makeOptional` ponía `optional` en memoria, pero la tabla `workouts` no tiene esa columna: al guardar solo quedaba el título. | La marca va en `runflow_meta.optional`. Sesiones antiguas con «Opcional» solo en el título: `optional_state: legacy_title_only`, fuera del denominador y en `quality.contradictions`. Reservas: `gap_kind` (`not_planned_yet`…) y `attendance_failure: false`. |
| RF-15 series como bloque continuo | Sin comprobación semántica. | `BLOCK_SEMANTICS` y `BLOCK_DURATION_MISMATCH` en el verificador deportivo. |

## Archivos

- `decision-engine.js` (nuevo, puro): `decide`, `sportingCheck`, `blockSemanticIssues`, `signalsFromWeeklyContext`, `previewBatch`, `mode`.
- `decision-service.js` (nuevo): lee contexto + plan base + restricciones y devuelve la decisión. Nunca escribe.
- `coach-restrictions.js` (nuevo): restricciones del entrenador versionadas en `workout_templates` (categoría `__runflow_coach_restriction__`). Relajar exige `review_note`; no hay borrado.
- `assistant-api-hook.js`: herramienta `get_decision_preview` (lectura); `get_week_plan_base` añade `verification.sporting` y `structural_ok`; `create_week_proposal`, `propose_week_changes`, `apply_week_changes` y la ruta REST de propuestas pasan por el verificador deportivo; rutas de entrenador `GET/POST/PATCH /api/coach/assistant-restrictions/:athleteId[/:id]`. Versión del servicio 1.2.0.
- `assistant-weekly-context.js`: esquema 1.1.0 (solo campos añadidos).
- `assistant-planner.js`, `public/js/running-guided-plan.js`: correcciones de arriba.

Sin migraciones de base de datos.

## Modos (variable `RUNFLOW_DECISION_ENGINE` en Render)

- `shadow` (por defecto, también si falta o tiene otro valor): se calcula y se muestra. Las propuestas se guardan igual que antes y vuelven con `sporting_check` (`enforced: false`). No se añade ninguna escritura.
- `on`: un `block` deportivo impide guardar o aplicar la propuesta del asistente. Si el verificador no puede leer los datos, también bloquea (no se guarda nada sin comprobar).
- `off`: comportamiento anterior a v1.1 en las rutas de escritura (las correcciones de contexto siguen).

Rollback: `RUNFLOW_DECISION_ENGINE=off` o volver al commit anterior. Las restricciones guardadas se quedan (no se borran).

## Pruebas

`node --test scripts/test-v11-p0-regression.cjs scripts/test-decision-engine.cjs scripts/test-decision-engine-mcp.cjs` (datos sintéticos, reloj fijo). Más el resto de `scripts/test-*.cjs`.

## Revisión del PR #201 (bloqueos corregidos)

1. **Cambios de semana**: el verificador deportivo ya no pasa por `newFailures`. Se comprueba la semana
   resultante (desde hoy). Una propuesta solo se guarda si no añade ningún bloqueo y quita alguno; aplicar
   (modo directo) exige cero bloqueos. Al aprobar una propuesta guardada se revalida
   (`POST /api/coach/assistant-proposals/:id/check` antes de escribir; `PATCH … approved` en modo `on`
   devuelve 409 sin `sporting_review.note`). Restricciones y datos sin evaluar no se pueden saltar con nota.
   `create_season_proposal` y `apply_football_plan` pasan también por el Decision Engine.
2. **Restricciones fail-closed**: si no se pueden leer → `RESTRICTIONS_UNAVAILABLE` + `SOURCE_UNAVAILABLE`
   (bloquea en `on`). «No aumentar» por ámbito compara minutos previstos con los confirmados por disciplina;
   carga complementaria = todo lo que no es compromiso fijo ni deporte principal. Texto libre = no progresar.
3. **Opcional no es ligero**: una sesión intensa opcional se bloquea igual. Una clase reservada con la
   tolerancia en revisión necesita participación explícita (`runflow_meta.participation`: adapted,
   pending_review, not_recommended) o RPE previsto ≤ 6.
4. **RF-T06**: la modalidad confirmada no sale del programa sospechoso; `is_minor` desconocido sigue `null`
   (`AGE_UNKNOWN`, sin progresión).
5. **Fútbol**: la exposición sale de `target_week.days[].football` (entrenos, partidos y fuerza); RPE y dolor
   de las unidades registradas cuentan.
6. **Plan vacío / clear_week**: las clases reservadas se exigen siempre (tipo y duración ±10 min).

Prioridad alta: minutos de carrera = solo run/trail (resto por disciplina); carga real desde `load_observed`;
recuperación (sueño, VFC, pulso en reposo 7 d frente a 28 d); zonas Intervals frente a estimadas; mínimos de
decisión (sin historial no hay prescripción automática); modo desconocido nunca da verde ni progresión;
`get_decision_preview` en la credencial `weekly_read` (las credenciales creadas antes guardan su lista de
herramientas: hay que crear una nueva para verla).

### Piloto en sombra estrictamente de solo lectura

- `RUNFLOW_ASSISTANT_WRITES=off`: el conector rechaza toda herramienta que no sea de lectura y toda escritura
  REST del asistente (403). Leer sigue funcionando. Volver atrás = quitar la variable; no reabre nada que el
  modo `on` del Decision Engine bloquee.
- Usar la credencial `weekly_read` durante el piloto.
- Guardar/publicar desde la web del entrenador (server.js) **no** pasa por el verificador deportivo: es la ruta
  humana. Falta la interfaz para mostrar el resultado allí (pendiente, P1).

## Pendiente (no hecho)

- P1: catálogo científico (`get_science_evidence`), perfiles de capacidad, metadatos de biblioteca, trail/ciclismo (RF-T12, T13, T16, T19 quedan como `todo`).
- Mapear zonas/umbral del contexto a `STALE_ZONES` (la regla existe, el adaptador aún no la alimenta).
- Guardar/publicar desde la web del Coach no pasa por el verificador deportivo (es la decisión humana del entrenador).
- Pantalla del Coach para restricciones y para ver la decisión en sombra (hoy solo por API/MCP).
- Prueba con datos reales en modo sombra y revisión humana con la rúbrica (≥ 17/20).
- Los criterios iniciales (`DEFAULT_RULES`) deben revisarlos el entrenador.
