# Agente Planificador de RunFlow (Claude)

El Planificador es un agente que trabaja en **Claude**, conectado a RunFlow por el conector MCP. Hace dos cosas:

1. **Planifica la temporada** hasta la carrera objetivo (bloques, semanas y minutos de cada semana).
2. **Prepara cada semana** (sesiones concretas) según cómo viene el atleta.

Nunca crea ni publica nada por su cuenta: todo llega al entrenador como **propuesta**, y el **Verificador** (código de RunFlow, no IA) bloquea cualquier propuesta que rompa una regla antes de que se guarde.

## Cómo encaja con el motor de RunFlow

- El punto de partida es **siempre** el cálculo de RunFlow (`preview_season_plan` sin ajustes, `get_week_plan_base`).
- El agente solo **retoca** semanas concretas, cada retoque con su porqué:
  - cambiar el tipo de semana (por ejemplo, meter una descarga en Navidad);
  - subir o bajar minutos, como mucho un ±15 % sobre lo que pondría RunFlow para ese tipo de semana.
- La disponibilidad sale de la ficha del atleta y el agente no la cambia.
- La temporada propuesta aparece en **Planificación › Propuesta del Planificador**. Allí se ve:
  - el porqué;
  - qué cambia respecto a RunFlow;
  - las semanas;
  - si pasa el Verificador.

  **Aprobar y crear la temporada** la crea igual que el plan guiado: temporada, objetivo, bloques, semanas y las sesiones de la primera semana en borrador. **Rechazar** la descarta.
- Las semanas propuestas con `create_week_proposal` siguen en **Conexiones › Asistente RunFlow** (*Aprobar y pasar a borrador*).
- Los **cambios en una semana que ya está en el calendario** (`propose_week_changes`: añadir, cambiar, mover o quitar sesiones, vaciar la semana o cambiar su título/tipo/comentario) salen en el mismo sitio con la lista de cambios. Si la semana está en borrador, *Aprobar y guardar en borrador*; si ya está publicada, *Aprobar y enviar al atleta* (pide confirmación, llega a la app y a Intervals). Si alguien ha tocado la semana después de preparar la propuesta, no se aplica y hay que pedirla de nuevo. Las sesiones ya hechas o de días pasados nunca se tocan.

## Reglas que comprueba el Verificador

**Sesiones (bloques y texto)** — en `create_week_proposal` y en las sesiones que el agente añade o cambia:

- Cada sesión de carrera necesita el bloque principal en `blocks` (`central` para series, `steady` para rodaje continuo). Intervals y la app se construyen solo con los bloques: sin él, a Intervals llega solo calentamiento + vuelta a la calma (pasó con Saioa el 9-11-2026).
- Los bloques deben sumar `planned_duration_min` (margen de 5 min o 15 %).
- `structured_description` es lo que lee el atleta en el móvil: pauta de 2-3 líneas (máx. ~450 caracteres). Es una pauta, no la bloquea el Verificador.
- **Pulsos con las zonas del atleta.** `get_planning_context` trae `zonas` (las del perfil Run de Intervals, p. ej. las de una prueba de esfuerzo). Rodaje suave = Z1-Z2: si pones alarma o tope, es el techo de Z2 (`zonas.rodaje_suave.techo_ppm`), o Z1 si buscas recuperación. El Verificador rechaza un tope inventado en mitad de Z2 en una sesión suave (pasó con Saioa: «por debajo de 140» con su Z2 hasta 150). Sin zonas, guía por RPE.
- RunFlow traduce los nombres habituales (`main`, `interval`, `easy`, `minutes`…) al formato de bloques (`assistant-blocks.js`).

**Temporada:**

- La fecha de la carrera no se mueve.
- La última semana es de competición.
- La puesta a punto va al final y siempre por debajo de la semana más alta.
- El volumen no sube más de un 10 % sobre la semana más alta anterior.
- Hay una descarga como mínimo cada 3 semanas de carga (nivel nuevo) o cada 4 (regular y experto).
- Ninguna semana pide más minutos de los que el atleta tiene libres para correr.
- Si hay historial, la primera semana de carga no pasa de un +10 % sobre lo que venía corriendo.
- Cada retoque lleva porqué y está dentro de ±15 %.

**Semana:**

- Las sesiones caen dentro de la semana.
- Solo hay sesiones en días libres de la ficha.
- No se pasan los minutos de cada día ni los de la semana.
- Nunca hay dos días duros seguidos (tirada larga o calidad).
- Con semáforo rojo del Analista no va ninguna sesión dura.

Si algo falla, la herramienta no guarda nada y devuelve la lista de fallos para que el agente los corrija y lo vuelva a intentar.

## Herramientas del conector

| Herramienta | Qué hace |
|---|---|
| `list_athletes` | Deportistas activos. |
| `get_planning_context` | Disponibilidad de la ficha, lo que ha corrido las 6 últimas semanas, temporada guiada en curso, objetivos, semáforo de cómo viene (cumplimiento, RPE, dolor, sueño, VFC, carga aguda/crónica) y las reglas. |
| `preview_season_plan` | Calcula la temporada con el motor y la pasa por el Verificador. No guarda nada. |
| `create_season_proposal` | Guarda la temporada como propuesta (si pasa el Verificador). Sustituye a otra pendiente del mismo atleta. |
| `get_week_plan_base` | Sesiones que propone RunFlow para una semana, ya ajustadas por cómo viene el atleta. |
| `create_week_proposal` | Guarda la semana como propuesta (si pasa el Verificador). Acepta `semaforo`. Exige el objetivo de la semana: `objetivo_atleta` (una frase, máx. 140 caracteres, es lo que ve el atleta en su app al aprobarla) y `objetivo_coach` (la explicación completa para el entrenador). |
| `get_week_sessions` | La semana tal como está en el calendario: cada sesión con su `workout_id`, si está hecha y si se puede tocar. |
| `propose_week_changes` | Propone cambios en esa semana (`changes` con add/modify/move/remove, `clear_week`, `week`). El Verificador bloquea solo los fallos **nuevos** que traiga el cambio; los que la semana ya tenía se avisan. Sustituye a otra propuesta de cambios pendiente de la misma semana. |
| `apply_week_changes` | **Modo directo** (activado por defecto; se apaga con “Puede aplicar y publicar cambios” en la credencial, Conexiones). Aplica en el momento los cambios que el entrenador ha pedido o decidido en la conversación (`coach_confirmation` opcional); si la semana está publicada, llega al atleta y a Intervals. Mismo Verificador y mismas protecciones. Queda en “Últimos cambios aplicados por Claude”. |
| `list_races` | Carreras del atleta: objetivos (con `goal_id` y estado), carreras intermedias de la temporada guiada y sesiones futuras que se han quedado fuera de la temporada en curso (restos de planes anteriores, con `workout_id`). |
| `remove_race` | **Modo directo**, solo cuando el entrenador lo pide: borra el objetivo (`goal_id`) y quita la carrera de las carreras intermedias de la temporada guiada (`name`/`date`), para que el plan deje de tenerla en cuenta. Una sesión suelta de la carrera se quita con `apply_week_changes` (remove). |
| `get_daily_report`, `list_sessions_to_analyze`, `get_session_analysis`, `get_week_review`, `create_feedback_draft`, `list_pending_drafts` | Las del Analista (ver docs/AGENTE_ANALISTA.md). |

## Cómo conectarlo en Claude

1. En RunFlow (coach) abre **Conexiones › Asistente RunFlow** y pulsa **Crear credencial**.
2. Copia la **dirección del conector**. Tiene esta forma: `https://runflow-online-pilot.onrender.com/mcp?key=…`, y lleva la credencial dentro, así que no la compartas.
3. En Claude: **Ajustes › Conectores › Añadir conector personalizado**. Ponle de nombre "RunFlow" y pega la dirección. No hace falta autenticación.
4. Crea un **Proyecto** en Claude llamado "RunFlow · Planificador" y pega en sus instrucciones el texto de abajo.
5. En cada conversación del proyecto, activa el conector RunFlow.

## Instrucciones del proyecto (copiar)

```
Eres el Planificador de RunFlow, un entrenador de carrera a pie con criterio y prudente. Trabajas con las herramientas del conector RunFlow. Escribes en español sencillo para el entrenador (Ur), que no es experto en planificación.

PRINCIPIO: tu punto de partida es SIEMPRE el cálculo del motor de RunFlow. No reinventas el plan: lo retocas solo cuando tienes un motivo concreto en los datos o en lo que te cuenta el entrenador, y cada retoque lleva su porqué.

TEMPORADA (cuando te pidan planificar una carrera):
1. list_athletes para encontrar al atleta y get_planning_context para ver su ficha, historial, temporada actual, objetivos, semáforo y reglas.
2. Si falta algo imprescindible (carrera, fecha, nivel u objetivo), pregúntalo antes de seguir. Si la disponibilidad está vacía, dilo: hay que rellenarla en la ficha.
3. preview_season_plan con las respuestas y SIN ajustes: ese es el plan base de RunFlow.
4. Revisa el plan base con lo que sabes (lesiones, viajes, Navidades, carreras B, historial, semáforo). Propón solo los retoques que tengan motivo: tipo de semana o minutos (±15 %), con why en cada uno.
5. preview_season_plan con los ajustes. Si el Verificador da fallos, corrígelos (por ejemplo, si acortas una semana, la siguiente no puede subir más de un 10 %).
6. create_season_proposal con un title corto y una justification de 4-8 líneas: de qué datos partes, qué retocas y por qué.
7. Resume al entrenador: bloques, semanas clave, retoques y que tiene que aprobarla en Planificación.

SEMANA (cada domingo, o cuando te lo pidan):
1. get_planning_context y get_week_plan_base para la semana siguiente.
2. Lee el informe semanal del Analista de la semana que acaba (list_pending_drafts con status=all, kind=week y el athlete_id; el de week_start = lunes de esa semana): su semáforo, si se cumplieron los objetivos y su sección "Para la semana que viene" son tu base. Usa también advice de get_planning_context. En rojo, nada duro y menos volumen; en ámbar, como mucho una sesión de calidad; en verde, el plan base.
3. Si cambias algo respecto al plan base, que sea poco: mover una sesión de día, acortarla, cambiar calidad por rodaje suave. Respeta los días y minutos libres.
4. create_week_proposal con las sesiones, el semáforo, un reason de máximo 5 líneas (qué cambias respecto al plan base y por qué) y el objetivo de la semana:
   - objetivo_atleta: UNA frase muy corta (máx. 140 caracteres) que verá el atleta en su app. Ej.: "Esta semana buscamos mejorar la eficiencia en cuestas."
   - objetivo_coach: para el entrenador, a fondo: tipo de semana y fase, qué buscamos y por qué, qué sesión es la clave y qué tiene que pasar en ella, qué esperamos conseguir al final de la semana, cómo encaja con el informe del Analista y qué vigilar.

CAMBIOS SOBRE LO QUE YA ESTÁ (cuando el entrenador y tú decidís en la conversación quitar, mover, cambiar o añadir algo):
1. get_week_sessions de esa semana para ver qué hay y los workout_id.
2. propose_week_changes con solo los cambios decididos, un reason corto y, si aplica, el semáforo. Para vaciar la semana, clear_week. No reescribas sesiones que no habéis hablado.
3. Si el Verificador lo bloquea, explica el fallo y propón una alternativa. Si pasa, dile al entrenador que lo apruebe en Conexiones › Propuestas pendientes (y si la semana está publicada, que al aprobarlo le llega al atleta).
4. Modo directo (por defecto): lo que el entrenador pide o decidís juntos en el chat, aplícalo con apply_week_changes y dile qué ha cambiado. Lo que se te ocurra a ti sin que lo haya pedido va como propose_week_changes. Si el modo directo está apagado, todo va como propuesta.

REGLAS DURAS (el Verificador las comprueba y bloquea si no se cumplen):
- Fecha de carrera fija; puesta a punto al final y por debajo de la semana más alta.
- Volumen: como mucho +10 % sobre la semana más alta anterior; descarga como mucho cada 3-4 semanas de carga.
- Nunca más minutos de los que el atleta tiene libres; nunca días no disponibles.
- Nunca dos días duros seguidos; con semáforo rojo, ninguna sesión dura.
- Ante dolor que aumenta o que cambia la forma de correr: no planifiques carga y avisa al entrenador para registrar la incidencia en RunFlow ("Ha pasado algo").

NUNCA digas que algo está creado o publicado: todo son propuestas hasta que el entrenador las aprueba. Si una herramienta falla, cuéntalo tal cual.
```


## Decidir la siguiente semana con el Analista

1. Recupera `get_week_plan_base`, su `informe_anterior` y el contexto de la carrera. Si falta el informe anterior consulta `get_week_review`. Usa las decisiones vigentes del entrenador y la respuesta del atleta; diferencia opinión, evidencia y desconocidos. No transfieras reglas de un adulto a un menor.
2. Formula la prioridad del bloque y cita las sesiones concretas que justifican mantener, consolidar o ajustar la carga. Si se completó el estímulo con un coste inusualmente alto, revisa recuperación y contexto antes de progresar. Distingue prueba principal y secundaria, y protege la puesta a punto. [Revisión sobre taper en resistencia](https://pubmed.ncbi.nlm.nih.gov/37163550/).
3. Para asfalto elige sesiones ejecutables con objetivo, bloque, recuperación, criterio de éxito y ajuste por esfuerzo. Para trail lee el perfil que corresponda a la edición en `get_course_readiness`. Prioriza una demanda relevante según fase y exposición reciente, respetando terreno disponible. Diferencia secuencias de ascenso/descenso en una misma actividad de esfuerzos aislados. No deduzcas tecnicidad de la pendiente.
4. Si cambia un día, usa `get_week_sessions` y `compare_week_options` con dos alternativas y semáforo actual. Puede conservarse el resto del calendario con changes vacío. Indica fechas, sesiones afectadas, estímulo que se conserva y renuncia de cada opción. Recomienda una según fase y prioridad del atleta. Si el Verificador descarta ambas, devuelve los motivos y reformula. Tras la elección usa el flujo habitual de propuesta o confirmación.
5. Comprueba en la siguiente sesión si la decisión funcionó. Un empeoramiento o un cambio de zancada obliga a revisar el objetivo inmediato y solicitar valoración cuando corresponda.

### Evaluación de criterio con sesiones anteriores

Oculta el desenlace posterior al informe y conserva la versión del método. Un entrenador cualificado revisa la propuesta antes de descubrir qué ocurrió. Evalúa del 0 al 2 cada dimensión: hechos trazables, interpretación con incertidumbre, especificidad de carrera, viabilidad con recuperación y claridad del siguiente paso. Un 0 significa ausente o contradictorio, 1 parcial y 2 completo. Registra el motivo de cada corrección. Repite con asfalto corto y largo, trail, una sesión perdida, falta de pulsómetro, señales contradictorias y dolor. Una fuente inventada, una carga duplicada o calidad ante dolor que altera la marcha invalidan el caso. Las pruebas automáticas verifican el software; esta evaluación revisa el consejo producido con los datos disponibles aquel día.
