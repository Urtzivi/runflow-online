# RunFlow · Análisis del entrenamiento y evolución de los umbrales

Entrega del paquete «Informes» (00_ORDEN_CLAUDE, 01_EXPERIENCIA, 02_UMBRALES, 03_INTEGRACION_Y_PRUEBAS, 04_CASOS,
05_PRUEBA_MAQUETA y la maqueta RunFlow_Informes_Movil.html).

**Estado: para revisión. No se ha fusionado, desplegado, migrado ni publicado nada. No se ha tocado ningún dato real
ni se ha enviado nada a ningún deportista.**

## 0. Dependencia del PR 203

El PR 203 (`claude/atleta-movil`, último commit `88c1f63`) sigue abierto. Esta entrega usa su capa móvil
(`athlete-movil.js`, `athlete-movil-model.js`, reflexiones de sesión), así que la rama `claude/analisis-entrenamiento`
sale de ese commit y el PR apunta a `claude/atleta-movil`. El PR 203 no se ha modificado. Cuando se integre en `main`,
este PR se redirige a `main` sin más cambios.

## 1. Inventario de datos

| Dato | ¿Existe? | Dónde | Uso en los informes |
|---|---|---|---|
| Sesión planificada (título, bloques, objetivo, rango, RPE previsto, plan B/C) | Sí | `workouts` + `listCalendarWeeks` | Lo previsto, dosis, instrucción vigente |
| Actividad del reloj (duración, distancia, pulso, potencia, `icu_intervals`) | Sí | `activities.raw_summary` (Intervals) | Bloques por repetición, tiempo de trabajo, pausas |
| Serie temporal segundo a segundo | Solo bajo demanda a Intervals | API de Intervals | **No se usa**: sin ella, «segundos en zona» queda como «sin dato» |
| Valoración (RPE, sensaciones) | Sí | `manual_session_logs` | Esfuerzo registrado; si falta, «Sin valorar» (nunca 0) |
| Reflexión (piernas, plan seguido A/B/C, repeticiones) | Sí, con la migración del PR 203 | `athlete_session_reflections` | Plan B autorizado, interrupciones. **La nota privada no se lee nunca** (lista cerrada de columnas) |
| Umbral y pulso umbral configurados | Sí | Intervals (`threshold_pace`, `lthr`) | Referencia «configurada», nunca «medida» |
| Forma estimada (ritmo a pulso fijo, umbral estimado) | Sí | `form-metrics.js` | Series propias de eficiencia y estimación; no sustituyen a LT1/LT2 |
| Historial de zonas cargadas | Sí | «RunFlow · Zonas cargadas» | Contexto; los informes no cambian zonas |
| Mediciones LT1/LT2/VT1/VT2/FTP/CP/CS con método y protocolo | **No existía** | Nueva tabla `threshold_observations` | Evolución mensual de umbrales |
| Temporadas y mesociclos con objetivo y criterio | Sí | `seasons`, `macrocycles`, `mesocycles` | Cierre de mesociclo y temporada |
| Informes, revisiones, avisos | **No existía** | Nuevas tablas `training_reports`, `training_report_events`, `athlete_report_notices` | Ciclo de revisión y publicación |
| Metodología M03, M07, M17 y anexos A, B, D | **No están en el repositorio** | Solo se citan en pruebas y comentarios | Se aplican las reglas del paquete; hace falta revisión deportiva |

## 2. Rutas de acceso

Entrenador (rol coach y acceso verificado en el servidor a cada deportista):

- `GET /api/coach/reports/config` · `GET /api/coach/reports?status=pending|all&athlete_id=`
- `POST /api/coach/reports/generate` `{athlete_id, type: session|week|month|block|season, ref}` · `POST /api/coach/reports/close-periods`
- `GET /api/coach/reports/:id` · `POST /api/coach/reports/:id/(edit|approve|return|discard|publish|revoke)`
- `GET|POST /api/coach/athletes/:id/threshold-observations` · `POST …/:obsId/(accept|reject)`

Deportista (solo lo suyo y solo lo publicado):

- `GET /api/athlete/reports` · `GET /api/athlete/reports/:id` · `POST /api/athlete/report-notices/read`

Generación automática de borradores (solo si `RUNFLOW_REPORTS` ≠ `off`): al guardar una valoración manual y al
sincronizar actividades (últimos 2 días). Nunca publica.

## 3. Interruptores

| Variable | Producción por defecto | Efecto |
|---|---|---|
| `RUNFLOW_REPORTS` | `off` | `off`: todo apagado, la app queda como antes. `draft`: solo bandeja del entrenador. `on`: además, el deportista ve lo publicado |
| `RUNFLOW_REPORTS_PUBLISH` | `off` | Permite publicar |
| `RUNFLOW_REPORTS_PILOT` | vacío = nadie | Lista de ids o correos que pueden recibir informes publicados |
| `RUNFLOW_REPORTS_SCHEDULE` | `off` (también en demo) | Cierres programados dentro del servidor: semana, mes por disciplina con datos, mesociclo y temporada. Solo crean o actualizan **borradores**; nunca publican |
| `RUNFLOW_REPORTS_SCHEDULE_HOUR` | `4` | Hora local (Europe/Madrid) a partir de la que se ejecuta una vez al día |

**Programador.** No había un programador externo para informes (ni cron de Render ni rutina de Claude). Se usa un
`setInterval` de 30 minutos dentro de `server.js`, igual que el refresco diario de rendimiento; la ejecución es
idempotente (huella de fuentes, una vez al día, una sola ejecución a la vez, reintento de fallos temporales).

**Apagar sin borrar el historial.** 1) `RUNFLOW_REPORTS_SCHEDULE=off` detiene los cierres. 2) `RUNFLOW_REPORTS_PUBLISH=off`
impide publicar. 3) `RUNFLOW_REPORTS=draft` oculta todo al deportista; `off` lo oculta también al entrenador. Ninguno
borra filas: los informes, revisiones, eventos y avisos quedan en sus tablas y reaparecen al volver a activar.

En demostración (`DEMO_MODE`) todo está activo para probar.

## 4. Cómo se usa (entrenador)

1. **Revisar una sesión.** «Para revisar» → tarjeta «Informes de entrenamiento» → «Revisar». Arriba, hechos con su fuente;
   luego alertas, datos que faltan («Pendiente de sensaciones» si el deportista no ha valorado), conflictos, método y
   qué revisar. A la derecha, la vista previa del móvil del deportista.
2. **Editar el mensaje.** «Editar el mensaje»: titular, resumen y «Qué se lleva». «Guardar edición». Si luego llegan
   datos nuevos, la edición se conserva y aparece «Datos nuevos tras tu edición».
3. **Aprobar y publicar.** «Aprobar» y después «Publicar al atleta». Crea un único aviso dentro de la app. No hay correo,
   WhatsApp ni notificaciones externas.
4. **Revocar.** «Retirar publicación» (pide confirmación). El informe desaparece del móvil y el aviso se retira.
   Corregir un informe publicado crea una revisión nueva; la anterior se conserva en el historial.
5. **Desactivar la entrega.** `RUNFLOW_REPORTS_PUBLISH=off` detiene nuevas publicaciones; `RUNFLOW_REPORTS=off` lo apaga
   todo sin borrar nada. Ver `docs/migrations/2027-01-02-INSTRUCCIONES-INFORMES.md`.
6. **Registrar un umbral.** «Preparar un informe o registrar un umbral» → indicador, disciplina, valor, método, protocolo,
   fecha y fuente. Queda como observación hasta que el entrenador la acepta. Un informe nunca cambia una referencia.

## 5. Afirmaciones: datos, inferencias y validación deportiva

**Respaldadas por datos** (se muestran como hechos): duración, distancia, pulso y potencia del reloj; repeticiones y
tiempo de trabajo leídos de `icu_intervals`; cuántas repeticiones quedaron dentro del rango (rango inclusivo); sesiones
hechas frente a previstas; diferencias entre dos mediciones del mismo indicador, disciplina, método, protocolo,
versión, terreno y pulso de referencia; RPE registrado.

**Inferencias** (marcadas «inferencia» en la revisión): «el ritmo es compatible con trabajar cerca de LT2» (solo con la
referencia vigente en la fecha de la sesión); ritmo a pulso fijo y umbral estimado (modelo de campo, ventanas que se
solapan); equilibrio semanal; estado del objetivo del mesociclo.

**Requieren validación deportiva** (el informe no lo afirma): que una sesión cambie un umbral (siempre
`confirmed: false`); cuánta diferencia supera la variación habitual del protocolo; umbrales de alerta (RPE alto en
menores, piernas cargadas tras clase); la regla de dosis con repeticiones desiguales; correspondencia con M03/M07/M17.

**Método real de cada referencia de umbral**

| Referencia | Método | Qué se puede decir |
|---|---|---|
| LT1 / LT2 | Lactato en sangre, protocolo escalonado (en las pruebas, datos ficticios) | Medida; comparable solo con el mismo protocolo |
| VT1 / VT2 | Análisis de gases (no hay datos todavía) | Medida |
| FTP | Test de 20 min × 0,95 (Nerea, ficticio) | Estimación de campo; comparable con el mismo test |
| CP / CS | Modelo de potencia o velocidad crítica (no hay datos) | Estimación de modelo |
| Umbral configurado / pulso umbral | Valor escrito en Intervals por el entrenador | Configuración, no medición |
| Ritmo umbral estimado | `form-metrics.js` (ritmo en carreras recientes, modelo de campo) | Estimación; no es LT2 |
| Ritmo a pulso fijo | `form-metrics.js`, rodajes similares a pulso de referencia fijo | Eficiencia; no indica dónde está LT1 |

## 5 bis. Filosofía de análisis y aprendizaje

Detalle completo, catálogo de estímulos, criterios y los 25 escenarios con su mensaje exacto en
[`docs/INFORMES_ESTIMULOS.md`](INFORMES_ESTIMULOS.md) (generado desde el código con `scripts/informes-estimulos-doc.cjs`).
Resumen: informe de sesión con cuatro preguntas; estímulo previsto frente a observado con confianza y evidencias;
cinco dimensiones (ejecución, intensidad, dosis, instrucciones, objetivo) y estado 🟢🟠🔴🔵⚪; píldora opcional que no
se repite y sube de nivel; «¿Qué hemos trabajado?» en semana y mes sin sumar categorías solapadas; ninguna mejora
fisiológica atribuida a una sola sesión. No cambia la planificación, las zonas ni el asistente.

## 5 ter. Revisión independiente del PR 204: ocho errores

| # | Caso | Antes (36c0fdb) | Después |
|---|---|---|---|
| 1 | Series lejos de LT2 | Se decía «cerca de LT2» con margen propio | Solo se afirma con banda del plan vinculada y todas las series dentro; series mixtas se describen una a una |
| 2 | LT1 frente a LT2 | Sesión de LT1 leída como segundo umbral | Indicador concreto del plan; «umbral» a secas queda ambiguo |
| 3 | Igualdad (también potencia) | «por encima/debajo» con valores iguales | «coincidió con tu LT2 (4:16/km)» y «230 W» sin signo |
| 4 | Cabecera del primer mes | Resta sin prueba anterior | «Primera prueba de LT2» / «Nueva prueba» / «Comparación no mensual» según las tarjetas |
| 5 | Protocolos desconocidos | Se comparaban | Sin método o protocolo en ambas: no comparable |
| 6 | Sin evidencia nueva | Se repetía el dato como nuevo | «Sin datos nuevos»; cobertura desconocida si faltan las carreras |
| 7 | Comentario compartido editado | La huella no cambiaba | El comentario y la reflexión tardía actualizan el borrador (la nota privada no) |
| 8 | Sesión movida y husos horarios | Referencias del día previsto | Fecha local real de inicio; referencias de ese día; las del día previsto se guardan aparte |

Cambio de contrato documentado: las series mensuales de eficiencia y estimación llevan ahora `runs` (ids de carreras)
para saber si hay evidencia nueva; los adaptadores M02/M04 de `test-informes-casos.cjs` los pasan (contrato 1.1).

**Permisos comprobados** (`test-informes-servicio.cjs`, «historial y permisos»): un entrenador sin el atleta recibe 403;
un deportista en rutas de entrenador recibe 403; el deportista solo ve su historial publicado.

## 6. Seis ejemplos completos

En `docs/INFORMES_EJEMPLOS.md` (revisión del entrenador + vista del deportista, cada periodo). Casos: Aitor (plan B),
Marta (umbrales medidos comparables: 7 s/km en LT1 y 4 s/km en LT2), Iker (datos insuficientes: sin prueba, sin resta),
Nerea (FTP), Laura (fuerza dirigida), Jon (fútbol, menor de edad).

## 7. Pruebas

| Prueba | Resultado |
|---|---|
| 21 casos de aceptación (`scripts/test-informes-casos.cjs`) | 22/22 (21 casos + recuento) |
| Revisión independiente (`scripts/test-informes-revision-pr204.cjs`, archivo de ChatGPT sin cambios) | Antes 1/9 · después 9/9 |
| Regresiones de la revisión (`scripts/test-informes-regresiones.cjs`) | 19/19 |
| Cierres programados e historial (`scripts/test-informes-cierres.cjs`) | 5/5 |
| 25 escenarios de la filosofía + catálogo, píldoras, semana y mes (`scripts/test-informes-escenarios.cjs`) | 37/37 |
| Integración en entorno aislado (`scripts/test-informes-servicio.cjs`) | 15/15 |
| Revisión piloto de solo lectura (`scripts/test-informes-piloto.cjs`) | 2/2 |
| Simulación de seis perfiles en navegador + estados 🟢🟠🔴🔵⚪, 360/390/412 (`scripts/e2e-informes.cjs`) | 615/615 comprobaciones |
| Experiencia móvil del PR 203 (`scripts/e2e-athlete-movil.cjs`) tras tocar «Aprender» | 181/181 |
| Maqueta del paquete, `05_PRUEBA_MAQUETA.py` sin cambios, Chrome del sistema | 360/390/412: los 6 casos correctos |
| SQL en Postgres 16 desechable (esquema mínimo) | Aplica, es idempotente, la unicidad y el indicador se respetan, la reversión conserva filas |
| `validate-v9-batch.mjs`, `validate-v10-calendar-planner.mjs` | OK |
| Suite completa en serie (`node --test --test-concurrency=1 scripts/test-*.cjs`) | Antes del PR: 389 pruebas, 384 correctas, 1 fallo. Ahora: 498 pruebas, 493 correctas, el mismo fallo (las 4 restantes son pruebas «todo» que ya existían) |

Fallo previo conocido, no relacionado: `scripts/test-v11-p0-pr202-e2e.cjs` prueba 6 («Vuelta tras 36 días…») falla
igual sin estos cambios.

## 8. Ejecutado, simulado y pendiente

- **Ejecutado:** pruebas automáticas, simulación en navegador con seis perfiles ficticios, maqueta del paquete, SQL
  en una base desechable local.
- **Simulado:** todo lo de los deportistas (datos inventados), el chequeo diario (simulado en la prueba de navegador),
  la bandeja del entrenador en modo demostración.
- **No se pudo ejecutar aquí:** la migración contra la base real, Intervals real (segundos en zona por serie), el
  programador en Render (apagado por defecto) y la revisión deportiva de los criterios (`validated: false`).
- **Capturas de estados:** los informes 🟢🟠🔴🔵⚪ se construyen con el modelo real y la misma lista cerrada de campos
  del servidor (`athleteView`) y se sirven a la app real; los de los seis perfiles pasan por el servidor completo.
- **Pendiente (necesita autorización de Ur):** aplicar la migración, activar `draft` en producción, la revisión
  piloto con los seis atletas reales, publicar a cualquier deportista, fusionar y desplegar.

## 9. Revisión piloto de solo lectura (no ejecutada)

1. Con autorización, exportar por cada deportista del piloto: calendario con
   `GET /api/coach/athletes/:id/calendar?oldest=…&newest=…` (solo lectura) y, en el editor SQL, solo `SELECT` de
   `activities` (con `raw_summary`), `athlete_session_reflections` (sin `private_note`), `training_zones`, `seasons`,
   `macrocycles`, `mesocycles`. Formato en la cabecera del script.
2. `node scripts/informes-revision-piloto.cjs exportacion.json salida/ 2027-01-05`
3. El script bloquea cualquier acceso a la red, no escribe en la base de datos, no publica ni crea avisos, y quita
   la nota privada aunque venga en la exportación. Deja un JSON por borrador y `resumen.md`.
4. Borrar la exportación al terminar: contiene datos personales.

## 10. Diferencias frente al guion

| Guion | Implementado | Motivo |
|---|---|---|
| Segundos en zona por repetición | «Sin dato» y se explica | Necesita la serie temporal de Intervals; no se descarga en esta entrega |
| Historial de 3, 6 y 12 meses | Hecho: solo cierres publicados, huecos sin rellenar, cortes por cambio de método; pruebas, eficiencia y estimación separadas | — |
| Metodología M03/M07/M17 y anexos A, B, D | Reglas del paquete | Los documentos no están en el repositorio |
| Vista de carga del club para fútbol | Prueba con Jon (menor) en modo demostración | No hay datos de club reales |
| Maqueta con Chromium de Playwright | Chrome del sistema | La descarga de Chromium está bloqueada aquí |
| Aviso dentro de la app | Una tarjeta en «Hoy» con un enlace por informe | Igual que el guion; sin notificaciones externas |
| Cabecera común de la app | Con texto al 130 % a 360 px, el botón de perfil sobresale unos píxeles | Viene del PR 203; no se toca aquí |

Las capturas a página completa muestran la cabecera y la barra inferior fijas en mitad de la imagen: es un efecto de la
captura, no de la app.
