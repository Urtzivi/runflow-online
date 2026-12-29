# Planificador V2 · registro de avance

Encargo: paquete «RunFlow V2 · Instrucciones de desarrollo» (diciembre 2026). El paquete y su
carpeta `privado/` **no** están en el repositorio (es público): ver `.gitignore`.

## Punto de partida

- Versión de partida: `19364fd` (#191, 2026-12-28), la misma que cita el paquete.
- Pruebas iniciales: los 25 ficheros `scripts/test-*.cjs` pasan (46 pruebas en
  planificador, asistente y bloques).
- Fallo original reproducido con el motor actual: principiante, 7 huecos de 30 min, 10K a
  26 semanas → semana 1 con 6 rodajes de 30 min (2 «Opcional») y 2 de fuerza. Martes y
  jueves suman 30 + 27 min en un día de 30. El Verificador actual lo da por bueno.
- Causas en `public/js/running-guided-plan.js`: techo `Math.max(60, …)` (l. 318), rodajes
  `Math.max(25, …)` (l. 621), reserva que busca hasta nivel 5 (l. 646) y un `verifyWeek` que
  tolera +10 min/día y ×1,1/semana (l. 1461, 1477). En `assistant-planner.js` `cleanAnswers`
  pone `regular` si falta el nivel.
- El parche privado de iniciación (`entry` restart/active/review) **no** está aplicado. Se
  reutilizará su idea en la entrega 2, sin mantener dos sistemas.

## Mapa de llamadas (escrituras de semanas)

| Quién | Ruta | Pasa por |
|---|---|---|
| Coach · Planificación (guardar) | `PUT /api/coach/athletes/:id/week` | `saveWeek` |
| Coach · Publicar | `POST …/week/publish` | `publishWeekWithSync` → `saveWeek` |
| Asistente · modo directo | `apply_week_changes` | `__runflowWeekWriter` → `saveWeek` |
| Asistente · propuestas | `create_week_proposal`, `propose_week_changes` | `verifyWeekProposal` (no escribe calendario) |
| Coach · aprobar propuesta | Para revisar → publicar | `saveWeek` |

`saveWeek` es el único punto que escribe `workouts` de una semana: el auditor va ahí.

## Reglas duplicadas detectadas

- Duración de bloques: `structuredWorkoutDurationMin` (servidor), `compileIntervalsWorkoutDescription`
  (exportador), `parseMain`/`buildWeekSessions` (motor) y `blockFailures` (asistente). La pausa
  tras la última repetición se cuenta en servidor y exportador, no en la biblioteca: «3x6' rec 2'»
  declara 46 y el servidor calcula 49.
- Disponibilidad: `workoutAvailabilityError` (servidor, por sesión) y `verifyWeek` (motor, por día).
- «Sesión dura»: `isHardWorkout` mira título y prioridad; V2 lo calcula desde los bloques.

## Bandera

`RUNFLOW_PLANNER_V2` (variable de entorno del servidor):

- `off` (por defecto): nada cambia.
- `shadow`: el auditor corre al guardar/publicar y en las propuestas del asistente; lo deja en el
  log (`[planner-v2]`) y en la respuesta (`planner_v2_audit`), sin bloquear.
- `on`: un hallazgo de **bloqueo** impide guardar o publicar (409 `PLANNER_V2_BLOCKED`) y las
  propuestas del asistente lo reciben como fallo (`v2_P01`, …). Si no se pueden leer los datos
  del atleta, no se guarda (503): un fallo de lectura nunca es permiso.

Reversión: volver a `off` (o quitar la variable). No hay cambios de base de datos.

## Requisitos de V1

| Requisito V1 | Estado | Motivo |
|---|---|---|
| Verificador del asistente (`verifyWeek`, `verifySeason`) | Se conserva | V2 se suma; se retirará cuando V2 cubra todo |
| Tolerancias +10 min/día y ×1,1 semana | Cambia (con bandera) | V2: cero minutos sobre el máximo real |
| Opcionales fuera de los totales | Cambia (con bandera) | V2 cuenta la exposición máxima |
| Duro = título/prioridad | Cambia (con bandera) | V2 lo deduce de los bloques |
| Sesiones hechas/pasadas protegidas en el asistente | Se conserva y se extiende | G01 también para el Coach |
| Marcador `RUNFLOW_GUIDED_RUN_PLAN` y planes V1 | Se conserva | Sin reescribir planes guardados |

## Decisiones pendientes del entrenador

1. Modo directo del asistente: V2 dice que `publish`/`coach_confirmation` del modelo no bastan
   como aprobación. Hoy está en «siempre directo».
2. Reglas fijas de V1 (10 %/semana, 80/20, ACWR): V2 no las usa como límites.
3. Pausa tras la última repetición: decidir si las sesiones nuevas la quitan
   (`recovery_after_last: false`). Hoy servidor e Intervals la cuentan.
4. G01 en modo `on` impide corregir desde Planificación una sesión de un día pasado.

## Entregas

### Entrega 1 · Auditor común (M6 mínimo)

- Código: `public/js/planner-v2-audit.js` (funciones puras, Node y navegador), puerta en
  `saveWeek` (`server.js`), auditor en `verifyWeekProposal` (`assistant-planner.js`).
- Reglas: S01, P01, P02, D01, D02, G01, Q01. Política versionada `v2-piloto-2026-12-29`.
- Pruebas: `scripts/test-planner-v2-audit.cjs` (15, positivas y negativas): 44 min exactos,
  cero tolerancia, opcionales, fallo original, título «suave» con Z4, domingo previo, bajada,
  día de gimnasio con y sin doblar, pasado/futuro, restricción, bloque por km, ficha real.
- Duración de bloques: `structuredWorkoutDurationMin` y el exportador a Intervals respetan
  `recovery_after_last: false` (n − 1 pausas; la última repetición se exporta sola). Sin ese
  campo todo sigue igual. Comprobado en modo demo: 3 × 6 min con dos pausas de 2, 12 y 10 →
  44 min en el servidor y 44 min en la descripción de Intervals; sin el campo, 46 como antes.
- Puerta comprobada en modo demo con `RUNFLOW_PLANNER_V2=on`: una sesión con duración
  incoherente devuelve 409 `[D01]`, y tocar un día pasado devuelve 409 `[G01]`.
- Suite completa: pasa.
- Prueba en sombra (solo lectura, por el conector) con las semanas publicadas de Urtzi
  (30/11–10/01) y Saioa: sin hallazgos. Aviso: esa lectura no trae los bloques, así que solo
  comprueba días, tipos y minutos.
- Pendiente: S01 con las incidencias reales (`RUNFLOW_GUIDED_INCIDENTS`) y las respuestas a 24 h
  (entregas 2 y 4). Mostrar los hallazgos en la pantalla del Coach (entrega 6).
- Estado: código escrito y probado. Bandera apagada. Sin piloto ni despliegue.
