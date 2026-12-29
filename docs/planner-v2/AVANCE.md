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

### Entrega 2 · Perfil del atleta (M1) y carrera (M2)

- Código: `public/js/planner-v2-profile.js` (puro, Node y navegador).
  - `assessAthlete(snapshot)`: 7 perfiles (marcha, reinicio, activo, principiante, regular,
    avanzado, alto rendimiento) y «por valorar» si faltan datos. Capacidades por separado
    (impacto, continuidad, calidad, bajada, fuerza, recuperación) con estado y evidencias.
    Seguridad primero: dolor, marcha alterada, dolor al día siguiente o menor de edad → bloqueo
    y preguntas. Sin respuesta del día siguiente no se sube. Nunca «regular» por falta de datos.
  - `analyseDemands(snapshot, profile)`: familia (6 de compatibilidad, conservando la distancia
    real), D+ y D− por separado (D− desconocido se pregunta, no se deduce), viabilidad
    (viable / condicionada / revisar) con semanas mínimas de piloto por perfil, brechas de
    terreno y bajada, B cerca de A, C como carga.
  - `entryPrescription(profile)`: dosis de entrada del piloto. Reinicio: 2 × 25 min
    (5 andar + 6 × (30 s trote + 2 min andar) + 5 andar) = 3 min de trote por salida.
    Activo: hasta 3 × 25 min con 6 × (1 min + 1 min 30 s). Sin opcionales.
- Auditor: S01 lee la incidencia abierta real («Ha pasado algo», `RUNFLOW_GUIDED_INCIDENTS`):
  en «parado» o «sin correr» bloquea la carrera de esa semana.
- Pruebas: `scripts/test-planner-v2-profile.cjs` (16) y una más en el auditor. Pasan todas.
- Contra los 60 casos sintéticos del paquete (fuera del repo): perfiles y viabilidad
  coherentes; los demás criterios dependen de la semana (entrega 3).
- Estado: código escrito y probado. La dosis de entrada aún no se coloca en el calendario:
  eso lo hace la entrega 3. Bandera apagada.

### Entrega 3 · Método (M3), semana (M4) y respuesta básica (M5)

- Código:
  - `public/js/planner-v2-week.js`: `chooseMethods`, `buildSeason` (temporada provisional hasta A,
    fases que se pasan por respuesta y no por fecha), `buildNextWeek` y la ruta común
    `planPreview(snapshot)` → perfil, carrera, revisión, método, temporada, semana y auditoría.
  - `public/js/planner-v2-response.js`: `reviewResponse` (mantener, progresar, consolidar,
    reducir, revisar) y la escalera de caminar y trotar del piloto.
  - `scripts/planner-v2-adapter.cjs`: adaptador para la aceptación del paquete. Solo traduce.
- Cómo se construye la semana: primero las citas fijas (gimnasio), después los días bloqueados
  (domingo con carrera, carreras C), luego la carrera desde la última dosis tolerada: en
  iniciación dos salidas separadas al menos dos días; si ya corre, su frecuencia y su volumen,
  con la larga en el día con más tiempo y la calidad solo con historial y lejos de la larga.
  Más días libres no suben la dosis. La fuerza va en días sin carrera y no antes de un día duro.
- Pruebas: `scripts/test-planner-v2-week.cjs` (14), incluidas las 128 combinaciones de días.
- Aceptación del paquete: **60/60** con `node pruebas/aceptacion.cjs scripts/planner-v2-adapter.cjs`.
  Ojo: eso prueba el motor con datos sintéticos, no la app ni atletas reales.
- Estado: código escrito y probado. Aún no conectado a la pantalla ni a datos reales
  (lectura del snapshot desde Supabase e Intervals: entrega 6). Bandera apagada.

### Entrega 4 · Respuesta (M5): pregunta del día siguiente, comparativa y revisión semanal

- Código (`public/js/planner-v2-response.js`, puro):
  - `dailyState`: estado 1-5 con media de 7 días, cobertura, ventana anterior sin solapar y
    tendencia solo con cobertura suficiente. Los días sin dato no cuentan.
  - `aerobicDrift`: `100 × (E1 − E2) / E1` con E = m/s ÷ FC (o potencia ÷ FC). Nada sin FC
    válida, con poca cobertura o con series o terreno variable.
  - `compareSessions`: progresa / mantiene / cae / insuficiente. Pulso más bajo con ritmo más
    lento y más esfuerzo no es progreso. El calor se menciona sin atribuirle la causa.
  - `followUpsDue`: qué sesiones necesitan la pregunta de 24 h (y de 48 h tras bajada o fuerza
    nueva): sesiones V2 hechas, o cualquiera si hay una incidencia abierta.
  - `weekReview`: tarjeta para el coach con hechos, lo que falta, propuesta y riesgos, con
    texto de plantilla (sin IA). `validateNarrative` rechaza un texto de IA con cifras inventadas.
- Servidor (solo con la bandera en `shadow` u `on`):
  - `GET/POST /api/athlete/v2/followups`: preguntas pendientes y respuesta (dolor 0-10,
    función normal, rigidez). Se guarda con fecha, autor y la sesión original en una fila
    interna `__runflow_v2_followups__` de `workout_templates` (no sale en la biblioteca).
  - `GET /api/coach/athletes/:id/v2/followups`: respuestas para el coach.
  - Con la bandera en `off` la app no enseña nada y el POST devuelve 404.
- App del atleta: `public/js/athlete-followup-v2.js`, tarjeta «¿Cómo estás hoy?» en Hoy (tres
  toques y enviar). Captura con datos ficticios: `planificador-v2/app-como-estas-hoy.png` en los
  archivos del proyecto.
- Pruebas: `scripts/test-planner-v2-response.cjs` (6). Flujo comprobado en modo demo: sesión V2
  hecha ayer → aparece la pregunta → respuesta guardada → deja de aparecer → el coach la ve.
- Pendiente: avisar al coach de una respuesta con dolor (hoy solo queda guardada) y pintar la
  tarjeta semanal en el Coach (entrega 6).

### Entrega 5 · Biblioteca nueva en espera (importador)

- Código:
  - `public/js/planner-v2-library.js` (puro): `validateRows` informa por ID (existente, nuevo
    válido en espera, conflicto, inválido). Valida campos obligatorios, formato de ID, IDs
    repetidos, nivel 1-5, tiempo, «No usar si», progresiones que no existen y ciclos. Suma el
    texto del bloque principal (con y sin la última pausa) y lo compara con el tiempo declarado,
    sin cambiar la sesión. Conserva recuperación, material, compatibilidad, exclusiones,
    comparabilidad y ajuste. Las celdas vacías quedan en null. Mapeo versionado.
  - `scripts/planner-v2-library-import.cjs`: simula por defecto. Con `--out` guarda un catálogo
    privado **fuera del repositorio** (se niega a escribir dentro). Importar dos veces no duplica.
    Ninguna fila queda activa (`eligible: false`) y las de fatiga quedan bloqueadas en iniciación.
- Resultado con el Excel privado (70 filas, fuera del repo): 40 con conflicto de duración
  (entre ellas RUN-FR-5K-01: declara 55, suma 62 o 61) y 30 válidas en espera, de las que 29
  no se pueden sumar solas y hay que revisarlas a mano. Ninguna activa.
- Hallazgo en la biblioteca actual (307): con la misma regla, 101 sesiones declaran un tiempo
  distinto de lo que suman sus partes (p. ej. RUN-THR-01 declara 46 y suma 47-49), 163 no se
  pueden sumar solas y 43 cuadran. Algunas pueden ser solo una forma distinta de escribir el
  bloque principal (que ya incluya el calentamiento). El motor V1 usa el tiempo declarado para
  encajar los días: es una de las causas de que se pase de los minutos de la ficha.
- Pruebas: `scripts/test-planner-v2-library.cjs` (6), con filas sintéticas.
- Pendiente: que el motor V2 elija sesiones de la biblioteca (hoy usa sus propias plantillas
  de bloques) y la pantalla de revisión de filas para el coach (entrega 6).

### Entrega 6 · Pantalla del Coach con la propuesta V2 a partir de datos reales

- Código:
  - `planner-v2-snapshot.js` (puro): convierte lo guardado en RunFlow en el «snapshot» del motor.
    Historial = mediana de las 4 semanas completas anteriores (salidas, minutos y la larga
    habitual, no el récord) + racha de semanas seguidas. Si no se pueden leer las actividades
    queda `dataStatus.activities = 'error'` y el historial en null: **un fallo de lectura no es
    historial vacío**. Sin reloj manda la entrevista del entrenador. La prueba sale de la
    temporada guiada; en asfalto la bajada es 0, en trail se pregunta. Semana anterior: salidas
    hechas, RPE, dolor y respuesta del día siguiente (entrega 4). Incidencia abierta → dolor.
  - `server.js`:
    - Entrevista del entrenador en `workout_templates` (categoría interna
      `__runflow_v2_profile__`, oculta de la biblioteca; en demo también se oculta ahora).
    - `GET /api/coach/athletes/:id/v2/preview` (solo lectura), `PUT …/v2/interview`,
      `POST …/v2/draft` y `GET /api/coach/planner-v2/status`. Con la bandera en `off` todas
      responden `{ enabled: false }` y no leen nada más.
    - «Guardar como borrador» pasa por `saveWeek` (mismo guardado y mismo auditor), solo si el
      auditor no bloquea, y **nunca pisa** una semana que ya tenga sesiones o esté publicada.
      Se guarda como borrador: el entrenador lo revisa y lo publica como siempre.
  - `public/js/coach-planner-v2.js` (cargado en `coach.html`): tarjeta «Propuesta V2 · PILOTO»
    arriba de Planificación, solo si la bandera está en `shadow` u `on`. Enseña perfil e
    historial, prueba y viabilidad, decisión de la semana con motivos, auditor, preguntas
    pendientes, cada sesión con para qué / sale bien si / si hay que acortar / por qué, las
    respuestas «¿Cómo estás hoy?» y el formulario de entrevista.
- Probado en demo (datos ficticios: Ibon con 3 salidas/semana, gimnasio el martes y un 10K):
  propuesta de 4 sesiones (gimnasio 60, rodajes 40 y 40, larga 65), auditor sin bloqueos,
  borrador guardado y visible en Planificación; segundo guardado rechazado. Con la bandera
  apagada no aparece nada. Capturas: `coach-propuesta-v2.png` y
  `coach-propuesta-v2-guardada.png` en los archivos del proyecto (carpeta planificador-v2).
- Pruebas: `scripts/test-planner-v2-snapshot.cjs` (6), incluido el caso del fallo original
  (nuevo, 7×30, 10K) construido como lo leería RunFlow: como mucho 2 salidas y ningún día
  pasa de 30 min. Todas las suites (31) y la aceptación del paquete (60/60) pasan.
- No probado: contra datos reales de Supabase (solo demo y sintéticos). La primera prueba real
  debería ser con la bandera en `shadow` y solo mirando la tarjeta, sin guardar.
- Pendiente: elegir sesiones de la biblioteca en vez de las plantillas propias, revisión de las
  70 filas nuevas desde pantalla, y aviso al entrenador cuando una respuesta trae dolor.
