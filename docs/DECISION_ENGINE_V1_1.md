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

## Correcciones tras la simulación sintética P0 (ruleset `2026-12-30.p0-sim1`)

Batería: `scripts/sim-synthetic-p0.cjs` (10 perfiles sintéticos × 8 semanas). Pruebas: `scripts/test-v11-p0-sim-fixes.cjs`.
Los umbrales marcados con (C) son criterios deportivos provisionales: los decide el entrenador.

| # | Fallo | Corrección |
|---|-------|-----------|
| 1 | Cumplimiento bajo no frenaba la progresión | `LOW_ADHERENCE`: obligatorias cumplidas < 80 % (C) → mantener (ámbar). La sesión de hoy cuenta si ya está hecha o saltada. |
| 2 | Mala recuperación no era señal | `POOR_RECOVERY`: ≥ 2 marcadores (C) peor que su base (sueño −0,75 h, VFC −10 %, pulso +5) es señal de tolerancia: sola mantiene, con otra reevalúa. |
| 3 | Sin semana de transición tras reevaluar | `TRANSITION_WEEK`: si la semana anterior fue «reevaluar», esta no progresa y el volumen de carrera no pasa de lo confirmado × 1,1 (C). |
| 4 | Sin vuelta gradual tras levantar una restricción | `RETURN_AFTER_RESTRICTION`: 14 días (C) tras resolverla, sin intensidad y sin superar lo que ya tolera. |
| 5 | Dolor 3 permitía intensidad | `NO_INTENSITY_SYMPTOMS`: dolor reciente ≥ 3/10 (C) bloquea sesiones intensas. |
| 6 | No había forma de registrar «sin restricciones» | `POST /api/coach/assistant-restrictions/:athleteId/confirm-none` (solo entrenador). Vale 12 semanas (C) o hasta que se registre otra restricción. Resolver la última restricción con nota también cuenta como estado conocido. |
| 7 | Objetivo de ciclismo no detectado | Modalidad `bike` desde el objetivo (cicl, bici, bike, btt, gravel, gran fondo). Sigue sin plan de bici (P1). |
| 8 | Referencia de vuelta hundida por semanas a cero | `history.recent_run_minutes`: mayor entre la semana revisada y la media de semanas con carrera; en la vuelta, lo corrido la semana revisada (o media activa × 0,5 (C) si no corrió). |
| — | Una tirada larga de prioridad A contaba como «intensa» | Prioridad A/B solo es intensidad si el título no es de rodaje/tirada. |

## Borrador P0 · criterios provisionales de Urtzi (ruleset `2026-12-30.p0-sim2`)

Umbrales en `decision-rules.js` (un solo sitio, congelados y versionados; cada decisión lleva `ruleset_version` y `rules`).
Prueba independiente de límites: `scripts/test-runflow-p0-limites.cjs` (sin cambios; 3/13 → 13/13).
Criterios: `scripts/test-v11-p0-criterios.cjs` (motor) y `scripts/test-v11-p0-criterios-e2e.cjs` (ruta del entrenador, previewForAthlete, propuesta → /check → aprobar).

1. **Cumplimiento**: además del 80 % de obligatorias, minutos realizados ≥ 80 % y ninguna sesión clave (A/B, no fuerza) saltada. Si lo que falta es confirmar sesiones sin registro → `ADHERENCE_UNCONFIRMED` (pregunta, sin progresión), no `LOW_ADHERENCE`.
2. **Dolor**: ≥ 3/10 → sin intensidad, `NO_PROGRESSION` estricto y fuerza exigente adaptada (la clase se conserva). 1–2/10 → caso dudoso: sin progresión automática (aviso), sin bloquear intensidad.
3. **Volumen sin progresión**: el verificador calcula la exposición de carrera que el plan permite (obligatorias + opcionales). «Mantener» normal: margen ×1,1. Límite estricto (transición, vuelta, dolor ≥ 3, restricción, reevaluar): sin margen. `plan_check.enforcement` distingue `shadow_only` / `enforced` / `off`.
4. **Clases dirigidas**: día, hora (si consta) y duración exactos, también con participación adaptada y en descarga/competición; `RESERVATION_MADE_OPTIONAL`, `RESERVATION_DUPLICATED`. El programa de fútbol mantiene su tolerancia de ±10 min.
5. **Recuperación**: solo se valora con ≥ 4 mediciones en 7 días y ≥ 14 en la base de 28. Estados: `insufficient_data` / `good` / `mixed` / `poor`. Sin datos no hay visto bueno para progresar, pero tampoco señal de mala recuperación.
6. **Vuelta**: ventana 14 días (21 si la restricción/interrupción duró ≥ 28 días o nivel inicial); referencia = lo corrido la semana revisada, o media activa × 0,5 (× 0,7 si mantuvo actividad alternativa). `return_guidance` en la razón; nunca progresión automática.
7. **Zonas**: a los 28 días `ZONES_REVIEW_DUE` (informativo). Solo se pide confirmar (y no se usan ritmos exactos) si no hay evidencia reciente coherente, si el umbral estimado difiere > 5 % o si las fuentes no coinciden. Sin caducidad automática.
8. **«Sin restricciones»** en la web del entrenador (ficha › Salud y objetivos): fecha, autor, nota, caducidad (84 días), anulación por restricción nueva, historial. `public/js/coach-restrictions-status.js`.
9. **Umbrales** centralizados; la tirada larga suave sigue sin contar como sesión intensa.

## Revisión independiente del PR #202 (ruleset `2026-12-30.p0-sim3`)

Prueba independiente: `scripts/test-runflow-pr202-revision.cjs` (sin cambios; 3/12 → 12/12). Integración: `scripts/test-v11-p0-pr202-e2e.cjs`.

1. **Hora de la clase**: ficha (`strength_start`, campo «Hora de la clase» con gimnasio guiado) → días del motor → clase generada (`start_time` + `runflow_meta.start_local`) → contexto (`fixed_commitments[].start_local`, conflictos `time_changed` / `time_missing`) → señales → verificador. Sin hora en la ficha no se inventa.
2. Reserva con hora y sesión sin hora: `FIXED_COMMITMENT_TIME_UNVERIFIED` (no pasa como verificada).
3. Solo una clase dirigida (`runflow_meta.guided_gym`) cubre la reserva; la fuerza libre o en casa no (queda `FIXED_COMMITMENT_MISSING`). Datos antiguos sin marca: solo por título de clase/gimnasio, nunca «libre»/«casa».
4. Cualquier `NO_PROGRESSION` (también el aviso por cumplimiento) elimina el margen del 10 %.
5. Obligatorias sin confirmar: `ADHERENCE_UNCONFIRMED` aunque se llegue al 80 %.
6. Con dolor ≥ 3, la fuerza exigente fuera de la clase (RPE ≥ 7 o sin esfuerzo previsto) pide revisión: `STRENGTH_EFFORT_REVIEW`.
7. Prohibición global de aumentar: exposición por disciplina (bici, paseo, fuerza no reservada…) frente a lo confirmado.
8. **Debut**: nivel inicial con < 90 min/semana de base → protocolo de caminar y correr (`WALK_RUN_STEPS`, 3 días no seguidos, calentamiento y vuelta andando, minutos corriendo y andando separados en `runflow_meta`). Paso de partida según la base (0 → 6 × 1'/2'; 45 min → 5 × 3'/2'), un paso por semana de construcción, en descarga se repite. El verificador cuenta solo los minutos corriendo; en debut (sin carrera previa) la referencia es el primer paso del protocolo y la carrera continua se bloquea (`DEBUT_CONTINUOUS_RUN`).
9. **Vuelta, debut e historial desconocido**: ≥ 14 días sin correr con carrera previa → vuelta (sin intensidad, sin progresión, referencia de vuelta) aunque no haya restricción formal; nivel inicial sin carrera → `DEBUT`; sin carrera en el periodo y sin indicio de debut → se pregunta y no hay intensidad.

## Segunda auditoría independiente del PR #202 (ruleset `2026-12-30.p0-sim4`)

Pruebas: `scripts/test-v11-p0-auditoria2.cjs` (1/13 en f35429a → 13/13). Nuevo módulo común `workout-facts.js`.

- **P0.1 Bloques reales.** La exposición (minutos corriendo / andando / totales) y la intensidad salen de los bloques efectivos (`blockExposure`, `runExposureOf`). Un metadato `walk_run` ya no rebaja minutos ni esconde intensidad: carrera continua, series Z5 o minutos distintos con metadatos de caminar y correr → `BLOCK_META_CONFLICT` (bloquea). El debut usa la estructura de los bloques, no la marca.
- **P0.2 Exposición efectiva.** El contexto separa `running_minutes` (corriendo), `running_duration_minutes` y `running_walk_minutes`, también por semana de historial y por unidad (`run_minutes`, `walk_minutes`, `exposure_source`). Una salida vinculada a caminar y correr cuenta en proporción a sus bloques; sin vínculo en una semana de caminar y correr es «desconocida»: no cuenta y activa `EXPOSURE_UNCERTAIN` + `NO_PROGRESSION`. En el protocolo, sin orden de no progresar, se permite el paso siguiente del protocolo (no un margen). Generador: la duración prevista coincide con los bloques (cada repetición con su recuperación andando).
- **Simulador.** La semana revisada de k=1 ya no se siembra y ejecuta dos veces; el hueco de la vuelta incluye esa semana; `history_minutes` solo cuenta carrera y trail. Perfiles permanentes: P01 (45 min previos) y P11 (debut desde cero, 10K en 6 meses, clases L y X 60 min 18:00).
- **P0.3 Integridad.** `cleanWorkout` conserva `is_strength`, `start_time`, `rpe_target`, `participation`, `optional`, objetivo y adaptación, y los copia a `runflow_meta` (`foldDecisionFields`, también en `normaliseWorkout` del servidor, porque solo se guardan los bloques). La vista del planificador ya no pierde esos campos. Campo y metadato distintos → `FIELD_META_CONFLICT`. Generador, vista previa, propuesta guardada y /check dan el mismo veredicto.
- **P0.4 Clase dirigida.** Un único criterio (`guidedClassKind`: guided / free / unknown) en contexto y verificador; el generador marca `guided_gym`. La fuerza libre o en casa nunca cubre la reserva, aunque sea la única fuerza del día (antes, `fuerza_unica_ese_dia`); fuerza sin marca → conflicto y pregunta.

## Tercera auditoría independiente del PR #202 (ruleset `2026-12-30.p0-sim5`)

Pruebas: `scripts/test-v11-p0-auditoria3.cjs` (2/21 en 27119fe → 21/21). Las pruebas independientes anteriores no se tocan.

- **Intensidad por componentes (`workout-facts.js` `intensityProfile`)**: calentamiento, vuelta a la calma, activación, principal, recuperación (andando o corriendo), `rpe_target` y RPE en texto. Contradicciones: `WALK_TARGET_INCOMPATIBLE` (tramo andando con objetivo Z4–Z5/RPE ≥ 7), `INTENSITY_COMPONENT_CONFLICT` (calentamiento/vuelta a la calma intensos), `INTENSITY_CLASS_CONFLICT` (caminar y correr, regenerativa o «suave» con componente intenso). Una recuperación andando a Z5 cuenta como intensa. Series, cuestas y progresivos legítimos no generan contradicción (toda la biblioteca: 0).
- **Exposición por calidad (`executedExposure`)**: `measured` (reloj), `confirmed` (declarado por el atleta), `estimated` (deducido del plan, confianza media o baja), `unknown`. Guarda minutos totales, corriendo, andando y desconocidos, fuente, confianza y motivo. No extrapola: más largo de lo previsto → la carrera queda en lo previsto y el exceso es desconocido; parcial → se cuenta el prefijo de bloques posible; sin duración → desconocido, nunca 0 confirmado. `EXPOSURE_UNCERTAIN` (aviso + pregunta al atleta) añade `NO_PROGRESSION` en carrera. Tolerancia técnica `exposure_match_tolerance` = 10 %. Ampliable a otras disciplinas (la calidad no depende del deporte).
- **Protocolo de caminar y correr único (`running-guided-plan.js` `walkRunProtocolCheck`)**: lo usan generador y verificador. Comprueba nº de sesiones, separación mínima de 2 días (también domingo → lunes con la semana anterior), disponibilidad, tramo continuo, recuperaciones andando, minutos por sesión y por semana, intensidad y paso (`WALK_RUN_PROTOCOL_*`). El paso permitido es el último completado con evidencia suficiente + 1 (el mismo con `NO_PROGRESSION`); cada sesión se valida contra su propio paso si es anterior o igual.
- **Representación canónica (`canonical`, `storedForm`, `foldDecisionFields`)**: `start_time`/`time_local`/`runflow_meta.start_local` distintos → `FIELD_META_CONFLICT` y sin hora decidida; `guided_gym=true` con texto de fuerza libre → `GUIDED_CLASS_CONFLICT`. Las contradicciones sobreviven a guardar y releer. Preview y `/check` dan el mismo veredicto.
- **Exportación a Intervals (`intervals-export.js`, sacado de `server.js`)**: andar se exporta como «Andar Xm» sin ritmo; sesiones con contradicciones no se exportan (409 `INTERVALS_EXPORT_CONTRADICTION`); la hora va en `start_date_local` (sin hora, `T00:00:00`). **Sin verificar en la documentación oficial** (foro de Intervals bloqueado en esta red): que Intervals acepte pasos sin objetivo y que respete la hora en `start_date_local`. Sesiones antiguas con contradicciones dejarán de exportarse hasta corregirlas.
- **Biblioteca**: `node scripts/audit-library.cjs <carpeta>` → 307 sesiones, 100 fuerza, 176 calculables por tiempo, 72 no coinciden exactamente, 31 por distancia/ritmo. No se ha modificado ningún dato de la biblioteca (ningún error inequívoco que corregir sin criterio deportivo).
- **Simulación**: `SIM_RESPECT_BLOCKS=1` no ejecuta planes bloqueados (repite la última semana aceptada). P11-01..P11-10 cubren debut perfecto, irregular, dolor, mala recuperación, día perdido, parcial, más largo, sin duración, sin vincular y combinado.

## Auditoría de arquitectura · entrega 1 «Sesiones y clases» (ruleset `2026-12-31.p0-sim6`)

Pruebas: `scripts/test-arquitectura-entrega1.cjs` (1/8 en ea2e2dc → 8/8). El archivo de pruebas del auditor (`RunFlow_Auditoria_Arquitectura.cjs`) no estaba disponible: los casos A–G se reconstruyeron del informe.

- **Secuencia común** `public/js/session-sequence.js` (navegador y servidor): duración, gesto (correr/andar) y pausas de una sesión. Cada repetición lleva su recuperación, también la última y también con una sola repetición (es lo que ejecuta el reloj con el «Nx» de Intervals). La usan `workout-facts.js` (exposición, estructura de tramos, sesión parcial), `intervals-export.js` (duración del evento y gesto de andar) y `athlete-insights.js` (gráfico, paso a paso, tipo de sesión). Antes, el gráfico del atleta contaba una recuperación menos (26 de 28) y una sesión de una sola repetición perdía su recuperación en la exportación y el verificador.
- **App del atleta**: tipo «Caminar y correr» (RPE 3-4, como el generador) por la estructura, no «Paseo» por la palabra «caminar»; el título solo es respaldo. Andar sin ritmo ni pulso; la etiqueta de zonas no cuenta andar. Tarjeta, detalle y gráfico muestran la misma cifra (`sessionMinutes`).
- **Generador**: la sesión mínima de un paso (5' + 1 repetición + 5') tiene que caber en el día; si no cabe, ese día no lleva sesión y queda anotado para revisión (`sessions.review`, `WALK_RUN_SESSION_DOES_NOT_FIT`, `WALK_RUN_NO_VALID_SESSION`), visible en la vista previa (aviso con pregunta) y en la vista previa de temporada del entrenador. Sin días de carrera ya no se sale antes de poner las clases fijas.
- **Protocolo compartido**: también comprueba que la sesión quepa en los minutos del día (`WALK_RUN_PROTOCOL_AVAILABILITY`).
- `scripts/test-athlete-insights.cjs`: la duración esperada del gráfico de una sesión 6 × 3' pasa de 53 a 55 min (regla común). Es el cambio de comportamiento que pedía la auditoría, no una aserción rebajada.

## Entrega 1 · casos I, J y K de la auditoría independiente (ruleset `2026-12-31.p0-sim6b`)

El criterio H (límite estricto de bici, a5d8225) se ha revertido (ebf86be) para la entrega 2, sin reescribir historial. Copia sin cambios de la prueba independiente en `scripts/auditorias-independientes/RunFlow_Entrega1_v2.cjs` (fuera de la suite: H falla a propósito hasta la entrega 2).

- **I**: 6 × 2' Z5 con pausa andando ya no es «caminar y correr» (RPE 3-4) en la app ni en el verificador: la secuencia común exige tramos de carrera no intensos. El nivel de un objetivo (`targetLevel`, `HARD_ZONE`, `HARD_RPE`) vive ahora en `session-sequence.js` y lo usan workout-facts y la app.
- **J**: con tramos en km (duración desconocida) la pausa andando conserva el gesto: sin ritmo ni pulso en la app; la exportación sigue diciendo «Andar 2m» y no inventa duración.
- **K**: la secuencia guarda minutos exactos por tramo y redondea solo el total: 12 × (20" + 20") = 480 s en la exportación y en el gráfico (antes 475).
