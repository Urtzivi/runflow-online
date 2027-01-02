# RunFlow · Filosofía de análisis y aprendizaje del deportista

> Documento generado con `node scripts/informes-estimulos-doc.cjs` a partir de `public/js/training-stimuli.js`,
> `public/js/training-reports-model.js` y `public/js/athlete-lessons.js`. No editar a mano.

Versión de criterios: **estimulos-1.0.0** · validados por el equipo deportivo: **no (pendiente)** · algoritmo de informes **informes-1.2.0**.

## 1. Dos niveles: entrenador y deportista

| | Entrenador (anexo técnico) | Deportista (app) |
|---|---|---|
| Qué ve | Estímulo previsto y observado (nombre técnico, fuente, confianza, evidencias, lo que falta), las cinco dimensiones, la regla aplicada y su porqué, referencias, método y conflictos | Título, estado del objetivo (🟢🟠🔴🔵⚪) y cuatro preguntas en frases cortas; píldora opcional; detalles técnicos plegados |
| Lenguaje | Técnico (LT1/VT1, % FTP, desacople, banda) | Sencillo y personal («Tu primer umbral», «la 3.ª fue más rápida») |
| Cuando faltan datos | Lista exacta de lo que falta | «No tenemos datos suficientes…» sin inventar |
| Dónde | Modal de revisión (Para revisar) | Evolución › Mis informes (solo publicados) |

La vista del deportista sale por una lista cerrada de campos (`athleteView`): nunca lleva el anexo técnico ni la nota privada.

## 2. Las cuatro preguntas del informe de sesión

1. **¿Qué queríamos trabajar hoy?** Nombre del estímulo para el deportista y explicación simple (ficha del catálogo).
2. **¿Qué hemos trabajado realmente?** Lo observado con evidencia; si no hay evidencia de otro estímulo, solo se dice que la intensidad fue distinta.
3. **¿Hemos conseguido el objetivo?** Estado global y motivo.
4. **¿Qué puedo aprender de este entrenamiento?** Una idea práctica personalizada y, si aporta, una píldora de «Aprender».

Jerarquía móvil: 1 título · 2 estado · 3 qué queríamos · 4 qué hemos trabajado · 5 explicación breve · 6 qué hemos aprendido (+ píldora) · 7 «Ver detalles técnicos» (series, rango, cifras, referencias, comparación).

## 3. Estímulo previsto frente a estímulo realizado

**Previsto** (en este orden, sin clasificador nuevo): `runflow_meta.stimulus` del plan → indicador vinculado (`threshold_link`: LT1/LT2/VT1/VT2) → `RunflowInsights.classifySession` traducido al catálogo. «Umbral» a secas no se convierte en LT2.

**Observado/probable** (`observedStimulus`): series con banda del plan; si la intensidad no es la prevista, solo se nombra otro estímulo cuando todas las series caen en la zona aprobada que contiene esa referencia (p. ej. la zona de LT2). Sesiones continuas con techo: ritmo medio frente a LT1 medido. Bici: % de la FTP aceptada. Fuerza y fútbol: el estímulo lo define la tarea; el pulso no identifica umbrales y en menores no hay referencias de adultos. Trail con mucho desnivel: el ritmo no es representativo.

Nunca: solo pulso medio, título o zona; inferir LT2 por superar LT1; inferir VO₂máx por un pulso alto; confundir FTP, LT2, VT2, velocidad crítica o umbral estimado.

Cada lectura guarda: principal y secundarios previstos y observados, coincidencia, confianza (alta/media/baja), evidencias, datos que faltan y conflictos.

## 4. Cinco dimensiones y estado global

| Dimensión | Pregunta |
|---|---|
| Ejecución | ¿Cuánto se hizo de lo previsto? (series o sesión) |
| Intensidad | ¿Quedó en la intensidad buscada? (banda, referencia, % FTP o RPE si es lo único) |
| Dosis | ¿Cuánto trabajo quedó dentro de la banda? |
| Instrucciones | ¿Se siguió la instrucción vigente o la alternativa autorizada? |
| Objetivo deportivo | Resultado global |

| Estado | Regla (código) |
|---|---|
| 🟢 Objetivo conseguido | `intensidad_y_ejecucion` (objetivo de intensidad) · `completa_sin_pasarse` (sesión con techo) |
| 🟠 Objetivo parcialmente conseguido | `parte_del_objetivo`: parte de las series dentro y al menos el mínimo configurado |
| 🔴 Objetivo no conseguido | `estimulo_diferente` · `intensidad_fuera` · `poco_trabajo_en_intensidad` · `techo_superado` · `incompleta` |
| 🔵 Adaptación o interrupción correcta | `interrupcion_correcta` · `adaptacion_correcta` (con la instrucción o alternativa autorizada) |
| ⚪ Información insuficiente | `sin_datos` · `intensidad_sin_comprobar` · `datos_contradictorios` · `solo_esfuerzo_percibido` · `sin_comprobar` |

Principios: completar el 100 % no garantiza el objetivo (escenario 20); una sesión parcial puede cumplir lo indicado (21); más intenso nunca es automáticamente mejor (03, 08).

## 5. Criterios configurables (pendientes de validación deportiva)

| Criterio | Valor | Para qué |
|---|---|---|
| `band_sources` | plan → zona_aprobada | De dónde sale la banda que permite afirmar «dentro» |
| `short_rep_s` | 120 s | Por debajo, el pulso no sirve para juzgar la serie |
| `fade_rule` | monotona_y_ultima_fuera | Pérdida progresiva: cada serie más lenta y la última fuera por lenta |
| `drift_pct` | 5 % | Desacople ritmo:pulso a partir del que se menciona la deriva |
| `trail_gain_m_per_km` | 25 m/km | Desde aquí el ritmo de trail no es representativo |
| `ride_pct_ftp` | tempo 76–87 % · sweet_spot 88–94 % · umbral 95–105 % · potencia_aerobica 106–120 % | Franjas orientativas de bici (Allen y Coggan) |
| `partial_min_inside_share` | 0.5 | Mínimo de series dentro (sobre las previstas) para 🟠; por debajo 🔴 |
| `deload_tolerance_pts` | ±10 puntos | Descarga «bien hecha» si la reducción real está cerca de la prevista |
| `rpe_is_signal_only` | true | El RPE por sí solo nunca da 🔴 en una sesión con techo (da ⚪) |

Son reglas de trabajo razonadas, **no resultados científicos**: deben revisarlas el equipo deportivo antes de activar los informes.

## 6. Catálogo de estímulos

### Resistencia

#### `recuperacion_activa` · Recuperación activa

- **Para el deportista:** Recuperar moviéndote. Un esfuerzo muy suave para ayudar al cuerpo a recuperarse.
- **Para qué:** Facilitar la recuperación sin añadir fatiga.
- **Adaptaciones esperables a medio plazo:** Ninguna específica: su valor es no sumar fatiga.
- **Indicadores:** Ritmo o potencia claramente por debajo de LT1; RPE 1–3
- **Evidencia necesaria:** Ritmo o potencia frente a LT1 medido o zona 1 aprobada; RPE
- **Límites de interpretación:** Sin LT1 medido solo se valora con el RPE y la zona aprobada.
- **Errores frecuentes:** Correrlo más rápido «porque me encuentro bien».
- **Píldoras:** por-que-despacio
- **Aplicable a:** run, trail, ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador recovery · efecto rec
- **Referencias:** seiler2010

#### `base_aerobica` · Resistencia aeróbica de base

- **Para el deportista:** Base aeróbica. Correr cómodo, pudiendo hablar.
- **Para qué:** Construir la base que sostiene el resto del entrenamiento.
- **Adaptaciones esperables a medio plazo:** Más capilares y mitocondrias; Mejor uso de las grasas; Tolerancia al volumen
- **Indicadores:** Intensidad por debajo de LT1; Duración continua
- **Evidencia necesaria:** Ritmo/potencia frente a LT1 o zona aprobada; Pulso estable; RPE 2–4
- **Límites de interpretación:** El pulso sube con calor, desnivel o cansancio sin que cambie el estímulo.
- **Errores frecuentes:** Convertir cada rodaje en un tempo.
- **Píldoras:** por-que-despacio, que-es-lt1
- **Aplicable a:** run, trail, ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador easy/walkrun · efecto aer · referencia LT1
- **Referencias:** seiler2010, midgley2007

#### `lt1` · Trabajo próximo al primer umbral (LT1/VT1)

- **Para el deportista:** Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.
- **Para qué:** Sostener esfuerzos aeróbicos largos con intensidad controlada.
- **Adaptaciones esperables a medio plazo:** Mayor ritmo sostenible sin acumular lactato; Economía a ritmos de fondo
- **Indicadores:** Series dentro de la banda aprobada para LT1
- **Evidencia necesaria:** LT1 o VT1 medido (con método); Banda del plan o zona aprobada; Ritmo por serie
- **Límites de interpretación:** LT1 por lactato y VT1 ventilatorio no son intercambiables.
- **Errores frecuentes:** Ir más rápido de lo previsto y acabar trabajando otro estímulo.
- **Píldoras:** que-es-lt1, no-todas-al-maximo
- **Aplicable a:** run, trail, ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador easy/long · efecto aer · referencia LT1
- **Referencias:** faude2009, seiler2010

#### `entre_umbrales` · Trabajo entre umbrales (LT1–LT2)

- **Para el deportista:** Entre tus dos umbrales. Más intenso que un rodaje y menos que un umbral.
- **Para qué:** Ritmo sostenido de medio fondo.
- **Adaptaciones esperables a medio plazo:** Tolerancia a ritmos sostenidos
- **Indicadores:** Ritmo entre LT1 y LT2 medidos
- **Evidencia necesaria:** LT1 y LT2 medidos con el mismo método
- **Límites de interpretación:** Sin las dos referencias no se puede situar entre umbrales.
- **Errores frecuentes:** Acumular demasiado tiempo aquí a costa de los rodajes suaves.
- **Píldoras:** lt2-o-vo2
- **Aplicable a:** run, trail, ride · desde 16 años · intermedio, avanzado
- **Enlaces con RunFlow:** clasificador tempo/progressive · efecto tempo
- **Referencias:** seiler2010

#### `tempo` · Tempo

- **Para el deportista:** Ritmo sostenido. Un ritmo «cómodamente duro» que se mantiene un buen rato.
- **Para qué:** Sostener ritmos de carrera larga.
- **Adaptaciones esperables a medio plazo:** Tolerancia a ritmos de media maratón y maratón
- **Indicadores:** Bloques continuos por debajo de LT2
- **Evidencia necesaria:** Ritmo frente a LT2 y LT1; Duración del bloque
- **Límites de interpretación:** El tempo se define por el plan; sin referencias solo se describe el ritmo.
- **Errores frecuentes:** Confundirlo con umbral.
- **Píldoras:** lt2-o-vo2
- **Aplicable a:** run, trail, ride · desde 16 años · intermedio, avanzado
- **Enlaces con RunFlow:** clasificador tempo · efecto tempo
- **Referencias:** midgley2007

#### `lt2` · Trabajo próximo al segundo umbral (LT2/VT2)

- **Para el deportista:** Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- **Para qué:** Elevar el ritmo sostenible máximo.
- **Adaptaciones esperables a medio plazo:** Umbral más alto; Mejor aclaramiento de lactato
- **Indicadores:** Series dentro de la banda aprobada para LT2
- **Evidencia necesaria:** LT2 o VT2 medido; Banda del plan o zona aprobada; Ritmo/potencia por serie
- **Límites de interpretación:** LT2, VT2, FTP, velocidad crítica y umbral estimado son indicadores distintos. Superar LT1 no demuestra trabajar LT2.
- **Errores frecuentes:** Hacer las series demasiado rápidas y convertirlas en VO₂ máx.
- **Píldoras:** que-es-lt2, no-todas-al-maximo, recuperar-entre-series
- **Aplicable a:** run, trail, ride · desde 16 años · intermedio, avanzado
- **Enlaces con RunFlow:** clasificador threshold · efecto thr · referencia LT2
- **Referencias:** faude2009, jones2019

#### `vo2max` · Potencia aeróbica máxima (VO₂ máx.)

- **Para el deportista:** Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.
- **Para qué:** Elevar el techo aeróbico.
- **Adaptaciones esperables a medio plazo:** VO₂ máx. más alto; Mayor velocidad aeróbica máxima
- **Indicadores:** Series de 2–6 min más rápidas que LT2; Recuperaciones incompletas; RPE 8–9
- **Evidencia necesaria:** Ritmo/potencia por serie frente a LT2 y a la banda del plan; Número de series completadas
- **Límites de interpretación:** Un pulso alto por sí solo no demuestra trabajo de VO₂ máx.; el pulso tarda en subir en series cortas.
- **Errores frecuentes:** Empezar demasiado rápido y perder ritmo en las últimas.
- **Píldoras:** lt2-o-vo2, recuperar-entre-series, no-todas-al-maximo
- **Aplicable a:** run, trail, ride · desde 16 años · intermedio, avanzado
- **Enlaces con RunFlow:** clasificador vo2 · efecto vo2
- **Referencias:** buchheit2013, midgley2007

#### `capacidad_anaerobica` · Capacidad anaeróbica

- **Para el deportista:** Aguantar esfuerzos muy intensos. Esfuerzos muy duros de menos de dos minutos.
- **Para qué:** Tolerar esfuerzos por encima del máximo aeróbico.
- **Adaptaciones esperables a medio plazo:** Tolerancia a la acidez; Capacidad glucolítica
- **Indicadores:** Esfuerzos de 30 s a 2 min por encima de VO₂ máx.
- **Evidencia necesaria:** Ritmo/potencia por serie; Duración de series
- **Límites de interpretación:** El pulso no es útil en esfuerzos tan cortos.
- **Errores frecuentes:** Recuperaciones demasiado cortas.
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** run, trail, ride · desde 16 años · intermedio, avanzado
- **Enlaces con RunFlow:** clasificador speed · efecto speed
- **Referencias:** buchheit2013

#### `potencia_anaerobica` · Potencia anaeróbica

- **Para el deportista:** Sprint. Esfuerzos máximos muy cortos con recuperación completa.
- **Para qué:** Velocidad y potencia máximas.
- **Adaptaciones esperables a medio plazo:** Reclutamiento neuromuscular
- **Indicadores:** Esfuerzos < 20 s; Recuperación completa
- **Evidencia necesaria:** Duración y velocidad por esfuerzo
- **Límites de interpretación:** El pulso no es útil.
- **Errores frecuentes:** Recuperar poco y convertirlo en resistencia.
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** run, trail, ride · desde 16 años · intermedio, avanzado
- **Enlaces con RunFlow:** clasificador speed · efecto speed
- **Referencias:** haugen2019

#### `durabilidad` · Durabilidad

- **Para el deportista:** Aguantar bien al final. Mantener el ritmo y el control cuando ya llevas mucho tiempo.
- **Para qué:** Que el cansancio afecte menos en la parte final.
- **Adaptaciones esperables a medio plazo:** Menor deriva fisiológica con la fatiga
- **Indicadores:** Sesiones largas; Desacople ritmo:pulso
- **Evidencia necesaria:** Desacople calculado por Intervals; Ritmo de la última parte
- **Límites de interpretación:** El calor y el desnivel también producen deriva.
- **Errores frecuentes:** Salir demasiado rápido en una tirada larga.
- **Píldoras:** deriva-cardiaca
- **Aplicable a:** run, trail, ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador long · efecto aer
- **Referencias:** maunder2021

#### `economia_carrera` · Economía de carrera

- **Para el deportista:** Correr gastando menos. Gastar menos energía al mismo ritmo.
- **Para qué:** Hacer más eficiente cada zancada.
- **Adaptaciones esperables a medio plazo:** Mejor rigidez tendinosa; Técnica más eficiente
- **Indicadores:** Rectas, técnica, fuerza
- **Evidencia necesaria:** Solo se evalúa con una prueba específica (consumo a ritmo fijo)
- **Límites de interpretación:** Una sesión no demuestra una mejora de economía.
- **Errores frecuentes:** Pensar que correr más rápido hoy es ser más económico.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** run, trail, ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador speed
- **Referencias:** barnes2015

### Fuerza y capacidades neuromusculares

#### `fuerza_general` · Fuerza general

- **Para el deportista:** Fuerza general. Ejercicios básicos para ser más fuerte y resistente.
- **Para qué:** Base de fuerza para entrenar y prevenir lesiones.
- **Adaptaciones esperables a medio plazo:** Más fuerza; Mejor tolerancia a la carga
- **Indicadores:** Sesión de fuerza guiada
- **Evidencia necesaria:** Ejercicios, series y esfuerzo
- **Límites de interpretación:** El pulso en fuerza no indica la intensidad.
- **Errores frecuentes:** Juzgar la sesión por el pulso.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** suchomel2016, ronnestad2014

#### `fuerza_maxima` · Fuerza máxima

- **Para el deportista:** Fuerza máxima. Pocas repeticiones con cargas altas.
- **Para qué:** Aumentar la fuerza que puedes producir.
- **Adaptaciones esperables a medio plazo:** Adaptaciones neurales; Mayor rigidez tendinosa
- **Indicadores:** Cargas altas, pocas repeticiones
- **Evidencia necesaria:** Carga y repeticiones registradas
- **Límites de interpretación:** Requiere técnica consolidada.
- **Errores frecuentes:** Cargar sin técnica.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 16 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** suchomel2016, balsalobre2016

#### `fuerza_resistencia` · Fuerza resistencia

- **Para el deportista:** Fuerza que aguanta. Muchas repeticiones con cargas moderadas.
- **Para qué:** Resistir la fatiga muscular.
- **Adaptaciones esperables a medio plazo:** Resistencia muscular local
- **Indicadores:** Muchas repeticiones, pausas cortas
- **Evidencia necesaria:** Repeticiones y esfuerzo
- **Límites de interpretación:** Poco efecto sobre la fuerza máxima.
- **Errores frecuentes:** Pensar que sustituye a la fuerza máxima.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** ronnestad2014

#### `fuerza_explosiva` · Fuerza explosiva

- **Para el deportista:** Fuerza rápida. Moverte rápido contra una carga ligera.
- **Para qué:** Producir fuerza en poco tiempo.
- **Adaptaciones esperables a medio plazo:** Tasa de desarrollo de fuerza
- **Indicadores:** Movimientos rápidos, cargas ligeras
- **Evidencia necesaria:** Tipo de ejercicio
- **Límites de interpretación:** Necesita buena base de fuerza.
- **Errores frecuentes:** Hacerlo cansado.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** suchomel2016

#### `potencia` · Potencia

- **Para el deportista:** Potencia. Fuerza y velocidad a la vez.
- **Para qué:** Mejorar saltos, arrancadas y cambios.
- **Adaptaciones esperables a medio plazo:** Potencia muscular
- **Indicadores:** Saltos, lanzamientos
- **Evidencia necesaria:** Tipo de ejercicio
- **Límites de interpretación:** Sin medición, se valora por el plan.
- **Errores frecuentes:** Demasiado volumen.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** suchomel2016

#### `pliometria` · Pliometría

- **Para el deportista:** Saltos. Saltos que aprovechan el rebote del músculo y el tendón.
- **Para qué:** Mejorar la reactividad y la economía.
- **Adaptaciones esperables a medio plazo:** Rigidez tendinosa; Reactividad
- **Indicadores:** Saltos y rebotes
- **Evidencia necesaria:** Número de contactos
- **Límites de interpretación:** Impacto alto: progresión cuidadosa.
- **Errores frecuentes:** Muchos saltos sin base.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** markovic2007, barnes2015

#### `velocidad_neuromuscular` · Velocidad neuromuscular

- **Para el deportista:** Rectas rápidas. Tramos cortos rápidos y relajados.
- **Para qué:** Técnica y coordinación a velocidad alta sin fatiga.
- **Adaptaciones esperables a medio plazo:** Coordinación; Economía
- **Indicadores:** Rectas de 10–20 s con recuperación completa
- **Evidencia necesaria:** Número y duración de rectas
- **Límites de interpretación:** El pulso no es útil.
- **Errores frecuentes:** Convertirlas en series.
- **Píldoras:** no-todas-al-maximo
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador speed · efecto speed
- **Referencias:** haugen2019

#### `estabilidad_control_motor` · Estabilidad y control motor

- **Para el deportista:** Control del cuerpo. Ejercicios para controlar bien tus movimientos.
- **Para qué:** Moverte mejor y con menos riesgo.
- **Adaptaciones esperables a medio plazo:** Control postural
- **Indicadores:** Ejercicios de estabilidad
- **Evidencia necesaria:** Sesión realizada
- **Límites de interpretación:** Sin medición objetiva.
- **Errores frecuentes:** Saltarlos por parecer fáciles.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** lauersen2014

#### `preventivo_estructural` · Trabajo preventivo y estructural

- **Para el deportista:** Prevención. Ejercicios para preparar músculos y tendones.
- **Para qué:** Reducir el riesgo de lesión.
- **Adaptaciones esperables a medio plazo:** Tolerancia de tejidos
- **Indicadores:** Ejercicios específicos
- **Evidencia necesaria:** Sesión realizada
- **Límites de interpretación:** La prevención se valora a largo plazo, no en una sesión.
- **Errores frecuentes:** Dejarlo cuando todo va bien.
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** strength, run, trail, ride, football · desde 10 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength
- **Referencias:** lauersen2014

### Trail running

#### `trail_resistencia_subida` · Resistencia en subida

- **Para el deportista:** Aguantar subiendo. Subir de forma continua y controlada.
- **Para qué:** Sostener subidas largas.
- **Adaptaciones esperables a medio plazo:** Resistencia específica en pendiente
- **Indicadores:** Desnivel positivo acumulado; Pulso y RPE en subida
- **Evidencia necesaria:** Desnivel, pulso, RPE, ritmo ajustado por pendiente si existe
- **Límites de interpretación:** El ritmo en pendiente no es comparable con el de llano.
- **Errores frecuentes:** Juzgar la subida por el ritmo.
- **Píldoras:** caminar-en-subida
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador hills/long
- **Referencias:** minetti2002, vernillo2017

#### `trail_potencia_subida` · Potencia aeróbica en subida

- **Para el deportista:** Subidas intensas. Series duras en subida.
- **Para qué:** Elevar el motor aeróbico con menos impacto.
- **Adaptaciones esperables a medio plazo:** VO₂ máx. en pendiente
- **Indicadores:** Series en subida de 2–6 min
- **Evidencia necesaria:** Duración, desnivel, pulso tras los primeros minutos, RPE
- **Límites de interpretación:** Sin ritmo ajustado por pendiente, la intensidad se valora con pulso y RPE.
- **Errores frecuentes:** Salir demasiado fuerte.
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** trail · desde 16 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador hills/vo2 · efecto vo2
- **Referencias:** vernillo2017, buchheit2013

#### `trail_fuerza_subida` · Fuerza específica en subida

- **Para el deportista:** Fuerza subiendo. Subidas cortas y muy empinadas.
- **Para qué:** Fuerza aplicada a la pendiente.
- **Adaptaciones esperables a medio plazo:** Fuerza de extensores
- **Indicadores:** Pendientes fuertes, tramos cortos
- **Evidencia necesaria:** Desnivel y duración
- **Límites de interpretación:** Sin medición de fuerza.
- **Errores frecuentes:** Hacerlo con prisa.
- **Píldoras:** caminar-en-subida
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador hills
- **Referencias:** vernillo2017

#### `trail_excentrica_bajada` · Resistencia muscular excéntrica en bajada

- **Para el deportista:** Aguantar bajando. Bajadas que preparan los cuádriceps.
- **Para qué:** Tolerar el daño muscular de las bajadas.
- **Adaptaciones esperables a medio plazo:** Efecto protector frente al daño muscular
- **Indicadores:** Desnivel negativo acumulado
- **Evidencia necesaria:** Desnivel negativo, piernas cargadas al día siguiente
- **Límites de interpretación:** Se valora por el desnivel y las sensaciones, no por el ritmo.
- **Errores frecuentes:** Bajar mucho de golpe.
- **Píldoras:** caminar-en-subida
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador long
- **Referencias:** vernillo2017

#### `trail_tecnica_subida` · Técnica de subida

- **Para el deportista:** Técnica subiendo. Colocar el cuerpo y el paso para subir mejor.
- **Para qué:** Subir gastando menos.
- **Adaptaciones esperables a medio plazo:** Eficiencia en pendiente
- **Indicadores:** Tramos técnicos
- **Evidencia necesaria:** Sesión realizada
- **Límites de interpretación:** Sin medición objetiva.
- **Errores frecuentes:** —
- **Píldoras:** caminar-en-subida
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador hills
- **Referencias:** minetti2002

#### `trail_tecnica_bajada` · Técnica de bajada

- **Para el deportista:** Técnica bajando. Bajar con seguridad y soltura.
- **Para qué:** Bajar mejor y con menos impacto.
- **Adaptaciones esperables a medio plazo:** Confianza y coordinación
- **Indicadores:** Tramos de bajada técnicos
- **Evidencia necesaria:** Sesión realizada
- **Límites de interpretación:** Sin medición objetiva.
- **Errores frecuentes:** Bajar tenso.
- **Píldoras:** caminar-en-subida
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador long
- **Referencias:** vernillo2017

#### `trail_marcha_pendiente` · Marcha eficiente en pendiente

- **Para el deportista:** Caminar subiendo. Caminar rápido en las subidas empinadas.
- **Para qué:** Ahorrar energía donde correr no compensa.
- **Adaptaciones esperables a medio plazo:** Eficiencia en pendiente
- **Indicadores:** Tramos andando en pendiente fuerte
- **Evidencia necesaria:** Desnivel y ritmo vertical
- **Límites de interpretación:** A partir de cierta pendiente caminar puede ser tan eficiente como correr.
- **Errores frecuentes:** Correr todas las subidas por orgullo.
- **Píldoras:** caminar-en-subida
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador hills/long
- **Referencias:** minetti2002

#### `trail_durabilidad` · Durabilidad en montaña

- **Para el deportista:** Aguantar en montaña. Mantener el control en salidas largas con desnivel.
- **Para qué:** Llegar entero al final.
- **Adaptaciones esperables a medio plazo:** Menor deriva con la fatiga
- **Indicadores:** Duración larga con desnivel
- **Evidencia necesaria:** Duración, desnivel, desacople, RPE
- **Límites de interpretación:** El terreno cambia el pulso y el ritmo.
- **Errores frecuentes:** Empezar rápido.
- **Píldoras:** deriva-cardiaca
- **Aplicable a:** trail · desde 14 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador long
- **Referencias:** maunder2021

### Ciclismo

#### `bici_resistencia` · Resistencia aeróbica

- **Para el deportista:** Base en bici. Pedalear cómodo mucho tiempo.
- **Para qué:** Base aeróbica en bici.
- **Adaptaciones esperables a medio plazo:** Base aeróbica
- **Indicadores:** Potencia baja respecto a FTP
- **Evidencia necesaria:** Potencia frente a FTP aceptada o zona aprobada
- **Límites de interpretación:** La FTP no es LT2 ni VT2.
- **Errores frecuentes:** Subir de ritmo en cada repecho.
- **Píldoras:** por-que-despacio
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike · efecto aer · referencia FTP
- **Referencias:** seiler2010, allen2019

#### `bici_tempo` · Tempo

- **Para el deportista:** Tempo en bici. Ritmo sostenido moderado.
- **Para qué:** Resistencia a ritmo sostenido.
- **Adaptaciones esperables a medio plazo:** Tolerancia a ritmo sostenido
- **Indicadores:** Potencia 76–87 % FTP (orientativo)
- **Evidencia necesaria:** Potencia por bloque
- **Límites de interpretación:** Porcentajes orientativos, sin validar para cada atleta.
- **Errores frecuentes:** —
- **Píldoras:** lt2-o-vo2
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike · efecto tempo · referencia FTP
- **Referencias:** allen2019

#### `bici_sweet_spot` · Sweet spot

- **Para el deportista:** Sweet spot. Un poco por debajo de tu umbral de potencia.
- **Para qué:** Mucho trabajo útil con fatiga contenida.
- **Adaptaciones esperables a medio plazo:** Umbral de potencia
- **Indicadores:** Potencia 88–94 % FTP (orientativo)
- **Evidencia necesaria:** Potencia por bloque frente a FTP aceptada
- **Límites de interpretación:** Porcentajes orientativos.
- **Errores frecuentes:** Pasarse a umbral.
- **Píldoras:** no-todas-al-maximo
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike · efecto tempo · referencia FTP
- **Referencias:** allen2019

#### `bici_umbral` · Trabajo de umbral

- **Para el deportista:** Umbral en bici. La potencia más alta que sostienes un buen rato.
- **Para qué:** Elevar la FTP.
- **Adaptaciones esperables a medio plazo:** FTP más alta
- **Indicadores:** Potencia 95–105 % FTP (orientativo)
- **Evidencia necesaria:** Potencia por bloque frente a FTP aceptada
- **Límites de interpretación:** FTP, LT2 y VT2 no son lo mismo.
- **Errores frecuentes:** Ir por encima y no acabar.
- **Píldoras:** que-es-lt2
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike · efecto thr · referencia FTP
- **Referencias:** allen2019, jones2019

#### `bici_potencia_aerobica` · Potencia aeróbica

- **Para el deportista:** Motor aeróbico en bici. Series duras de pocos minutos.
- **Para qué:** Elevar el techo aeróbico.
- **Adaptaciones esperables a medio plazo:** VO₂ máx.
- **Indicadores:** Potencia 106–120 % FTP (orientativo)
- **Evidencia necesaria:** Potencia por serie
- **Límites de interpretación:** El pulso alto no basta.
- **Errores frecuentes:** Empezar demasiado fuerte.
- **Píldoras:** lt2-o-vo2
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike · efecto vo2 · referencia FTP
- **Referencias:** buchheit2013, allen2019

#### `bici_anaerobica` · Capacidad anaeróbica

- **Para el deportista:** Esfuerzos muy intensos en bici. Esfuerzos de menos de dos minutos muy por encima de la FTP.
- **Para qué:** Tolerar esfuerzos muy intensos.
- **Adaptaciones esperables a medio plazo:** Capacidad glucolítica
- **Indicadores:** Potencia > 120 % FTP
- **Evidencia necesaria:** Potencia por esfuerzo
- **Límites de interpretación:** El pulso no es útil.
- **Errores frecuentes:** —
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike · efecto speed · referencia FTP
- **Referencias:** allen2019

#### `bici_cadencia` · Cadencia y eficiencia de pedaleo

- **Para el deportista:** Pedaleo. Trabajar la forma de pedalear.
- **Para qué:** Pedalear mejor.
- **Adaptaciones esperables a medio plazo:** Coordinación
- **Indicadores:** Bloques de cadencia
- **Evidencia necesaria:** Cadencia registrada
- **Límites de interpretación:** Sin medición de eficiencia.
- **Errores frecuentes:** —
- **Píldoras:** no-todas-al-maximo
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike
- **Referencias:** allen2019

#### `bici_fuerza_especifica` · Fuerza específica

- **Para el deportista:** Fuerza en bici. Cadencia baja con carga alta.
- **Para qué:** Aplicar más fuerza por pedalada.
- **Adaptaciones esperables a medio plazo:** Fuerza específica
- **Indicadores:** Cadencia baja, potencia moderada
- **Evidencia necesaria:** Cadencia y potencia
- **Límites de interpretación:** Evidencia limitada sobre su efecto.
- **Errores frecuentes:** —
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** ride · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador bike
- **Referencias:** ronnestad2014

### Fútbol

#### `futbol_aceleracion` · Aceleración

- **Para el deportista:** Arrancar rápido. Salir rápido desde parado o caminando.
- **Para qué:** Ganar los primeros metros.
- **Adaptaciones esperables a medio plazo:** Potencia horizontal
- **Indicadores:** Esfuerzos de 5–20 m
- **Evidencia necesaria:** Tipo de tarea y número de esfuerzos
- **Límites de interpretación:** Sin GPS no se mide la velocidad.
- **Errores frecuentes:** —
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** haugen2019, lloyd2012

#### `futbol_velocidad_maxima` · Velocidad máxima

- **Para el deportista:** Velocidad punta. Correr lo más rápido posible unos segundos.
- **Para qué:** Ser más rápido.
- **Adaptaciones esperables a medio plazo:** Velocidad máxima
- **Indicadores:** Esfuerzos de 20–40 m con recuperación completa
- **Evidencia necesaria:** Tarea y número de esfuerzos
- **Límites de interpretación:** Sin GPS no se mide.
- **Errores frecuentes:** Hacerlo cansado.
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** haugen2019

#### `futbol_frenada` · Frenada

- **Para el deportista:** Frenar bien. Detenerte con control.
- **Para qué:** Cambiar de acción con seguridad.
- **Adaptaciones esperables a medio plazo:** Fuerza excéntrica
- **Indicadores:** Tareas de frenada
- **Evidencia necesaria:** Tarea realizada
- **Límites de interpretación:** Sin medición.
- **Errores frecuentes:** —
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** lloyd2012

#### `futbol_cambios_direccion` · Cambios de dirección

- **Para el deportista:** Cambiar de dirección. Girar y salir rápido.
- **Para qué:** Moverte mejor en el campo.
- **Adaptaciones esperables a medio plazo:** Coordinación y fuerza
- **Indicadores:** Tareas con cambios planificados
- **Evidencia necesaria:** Tarea realizada
- **Límites de interpretación:** Sin medición.
- **Errores frecuentes:** —
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** sheppard2006

#### `futbol_agilidad_reactiva` · Agilidad reactiva

- **Para el deportista:** Reaccionar rápido. Moverte en respuesta a lo que pasa.
- **Para qué:** Decidir y moverte a la vez.
- **Adaptaciones esperables a medio plazo:** Percepción y decisión
- **Indicadores:** Tareas con estímulo
- **Evidencia necesaria:** Tarea realizada
- **Límites de interpretación:** Sin medición.
- **Errores frecuentes:** —
- **Píldoras:** no-todas-al-maximo
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** sheppard2006

#### `futbol_rsa` · Capacidad de repetir esprints

- **Para el deportista:** Repetir esprints. Hacer varios esprints seguidos con poca pausa.
- **Para qué:** Mantener la velocidad durante el partido.
- **Adaptaciones esperables a medio plazo:** Recuperación entre esfuerzos
- **Indicadores:** Esprints repetidos con pausas cortas
- **Evidencia necesaria:** Tarea, RPE
- **Límites de interpretación:** Sin GPS, se valora por la tarea y el RPE.
- **Errores frecuentes:** —
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** football · desde 12 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** bishop2011

#### `futbol_resistencia_intermitente` · Resistencia intermitente

- **Para el deportista:** Aguantar el partido. Esfuerzos cortos repetidos con pausas.
- **Para qué:** Aguantar el ritmo del juego.
- **Adaptaciones esperables a medio plazo:** Capacidad aeróbica intermitente
- **Indicadores:** Partido o juegos reducidos
- **Evidencia necesaria:** Minutos, RPE (carga = minutos × RPE)
- **Límites de interpretación:** El pulso de un partido no indica un umbral; en menores no se usan referencias de adultos.
- **Errores frecuentes:** —
- **Píldoras:** recuperar-entre-series
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador football
- **Referencias:** foster2001, lloyd2012

#### `futbol_fuerza_potencia` · Fuerza y potencia específica

- **Para el deportista:** Fuerza para el fútbol. Fuerza aplicada a saltar, chutar y arrancar.
- **Para qué:** Ser más potente en el juego.
- **Adaptaciones esperables a medio plazo:** Potencia
- **Indicadores:** Sesión de fuerza específica
- **Evidencia necesaria:** Tarea realizada
- **Límites de interpretación:** Sin medición.
- **Errores frecuentes:** —
- **Píldoras:** fuerza-para-correr
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador strength/football
- **Referencias:** lloyd2012, suchomel2016

#### `futbol_recuperacion` · Recuperación

- **Para el deportista:** Recuperar. Sesión suave para recuperar tras el partido.
- **Para qué:** Llegar fresco al siguiente.
- **Adaptaciones esperables a medio plazo:** —
- **Indicadores:** Baja intensidad
- **Evidencia necesaria:** RPE bajo
- **Límites de interpretación:** —
- **Errores frecuentes:** Convertirla en un entrenamiento más.
- **Píldoras:** por-que-descarga
- **Aplicable a:** football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador recovery/football · efecto rec
- **Referencias:** foster2001

### Planificación

#### `descarga` · Semana de descarga

- **Para el deportista:** Semana de descarga. Menos carga para asimilar lo entrenado.
- **Para qué:** Recuperarse y consolidar.
- **Adaptaciones esperables a medio plazo:** Asimilación de la carga previa
- **Indicadores:** Carga semanal inferior a la previa
- **Evidencia necesaria:** Carga prevista y realizada
- **Límites de interpretación:** La mejora se valora después, no en la semana.
- **Errores frecuentes:** Añadir trabajo porque «me siento bien».
- **Píldoras:** por-que-descarga
- **Aplicable a:** run, trail, ride, strength, football · desde 8 años · principiante, intermedio, avanzado
- **Enlaces con RunFlow:** clasificador 
- **Referencias:** bosquet2007

### Referencias

- `seiler2010`: Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform. 2010;5(3):276-291.
- `faude2009`: Faude O, Kindermann W, Meyer T. Lactate threshold concepts: how valid are they? Sports Med. 2009;39(6):469-490.
- `jones2019`: Jones AM, Burnley M, Black MI, Poole DC, Vanhatalo A. The maximal metabolic steady state: redefining the gold standard. Physiol Rep. 2019;7(10):e14098.
- `jones2017`: Jones AM, Vanhatalo A. The critical power concept: applications to sports performance with a focus on intermittent high-intensity exercise. Sports Med. 2017;47(Suppl 1):65-78.
- `buchheit2013`: Buchheit M, Laursen PB. High-intensity interval training, solutions to the programming puzzle. Part I. Sports Med. 2013;43(5):313-338.
- `midgley2007`: Midgley AW, McNaughton LR, Jones AM. Training to enhance the physiological determinants of long-distance running performance. Sports Med. 2007;37(10):857-880.
- `maunder2021`: Maunder E, Seiler S, Mildenhall MJ, Kilding AE, Plews DJ. The importance of durability in the physiological profiling of endurance athletes. Sports Med. 2021;51(8):1619-1628.
- `barnes2015`: Barnes KR, Kilding AE. Running economy: measurement, norms, and determining factors. Sports Med Open. 2015;1:8.
- `ronnestad2014`: Rønnestad BR, Mujika I. Optimizing strength training for running and cycling endurance performance: a review. Scand J Med Sci Sports. 2014;24(4):603-612.
- `balsalobre2016`: Balsalobre-Fernández C, Santos-Concejero J, Grivas GV. Effects of strength training on running economy in highly trained runners: a systematic review with meta-analysis. J Strength Cond Res. 2016;30(8):2361-2368.
- `suchomel2016`: Suchomel TJ, Nimphius S, Stone MH. The importance of muscular strength in athletic performance. Sports Med. 2016;46(10):1419-1449.
- `markovic2007`: Markovic G. Does plyometric training improve vertical jump height? A meta-analytical review. Br J Sports Med. 2007;41(6):349-355.
- `lauersen2014`: Lauersen JB, Bertelsen DM, Andersen LB. The effectiveness of exercise interventions to prevent sports injuries: a systematic review and meta-analysis of randomised controlled trials. Br J Sports Med. 2014;48(11):871-877.
- `minetti2002`: Minetti AE, Moia C, Roi GS, Susta D, Ferretti G. Energy cost of walking and running at extreme uphill and downhill slopes. J Appl Physiol. 2002;93(3):1039-1046.
- `vernillo2017`: Vernillo G, Giandolini M, Edwards WB, et al. Biomechanics and physiology of uphill and downhill running. Sports Med. 2017;47(4):615-629.
- `allen2019`: Allen H, Coggan AR, McGregor S. Training and Racing with a Power Meter. 3.ª ed. VeloPress; 2019.
- `bishop2011`: Bishop D, Girard O, Mendez-Villanueva A. Repeated-sprint ability — part II: recommendations for training. Sports Med. 2011;41(9):741-756.
- `haugen2019`: Haugen T, Seiler S, Sandbakk Ø, Tønnessen E. The training and development of elite sprint performance: an integration of scientific and best practice literature. Sports Med Open. 2019;5:44.
- `sheppard2006`: Sheppard JM, Young WB. Agility literature review: classifications, training and testing. J Sports Sci. 2006;24(9):919-932.
- `lloyd2012`: Lloyd RS, Oliver JL. The youth physical development model: a new approach to long-term athletic development. Strength Cond J. 2012;34(3):61-72.
- `bosquet2007`: Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc. 2007;39(8):1358-1365.
- `foster2001`: Foster C, Florhaug JA, Franklin J, et al. A new approach to monitoring exercise training. J Strength Cond Res. 2001;15(1):109-115.

## 7. Píldoras de aprendizaje e integración con «Aprender»

Las 11 píldoras viven en `athlete-lessons.js` (`REPORT_LESSONS`) y aparecen en «Aprender» junto a las 4 lecciones del PR 203, con su pregunta. El informe elige la primera pertinente que no se haya mostrado en los 3 últimos informes publicados; el nivel (1–3) sube con las veces vistas y con la lección aprendida en «Aprender» (`athlete_lesson_progress`). No es obligatoria ni penaliza. El botón «Ver en Aprender» abre la lección.

| Píldora | Nivel 1 |
|---|---|
| `que-es-lt1` · ¿Qué es el LT1? | El LT1 es el punto en el que tu esfuerzo deja de ser del todo cómodo. Por debajo puedes correr mucho tiempo y hablar con facilidad. |
| `que-es-lt2` · ¿Qué es el LT2? | El LT2 es el ritmo más alto que puedes sostener un buen rato sin que el esfuerzo se dispare. |
| `por-que-despacio` · ¿Por qué entrenamos despacio? | La mayor parte del entrenamiento se hace suave. Así sumas tiempo de trabajo sin acumular fatiga. |
| `no-todas-al-maximo` · ¿Por qué no hacer todas las series al máximo? | Cada serie tiene un ritmo previsto. Ir más rápido no es entrenar mejor: cambia lo que trabajas. |
| `deriva-cardiaca` · ¿Qué es la deriva cardiaca? | En las salidas largas el pulso puede subir poco a poco aunque mantengas el ritmo. |
| `recuperar-entre-series` · ¿Por qué recuperamos entre series? | La recuperación entre series te permite hacer la siguiente a la intensidad prevista. |
| `lt2-o-vo2` · ¿Umbral o VO₂ máx.? | El umbral es lo que puedes sostener mucho rato. El VO₂ máx. es tu techo aeróbico. |
| `fuerza-para-correr` · ¿Por qué fuerza si quiero correr más rápido? | La fuerza ayuda a aguantar la carga del entrenamiento y a correr mejor. |
| `por-que-descarga` · ¿Por qué semanas de descarga? | Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado. |
| `caminar-en-subida` · ¿Por qué caminar en algunas subidas? | En subidas muy empinadas caminar rápido puede costar lo mismo o menos que correr. |
| `saber-parar` · ¿Por qué es importante saber parar? | Si aparece una señal de alarma, parar es lo correcto y no hay que recuperar lo que falta. |

## 8. Estímulo no es mejora

Un informe de sesión nunca atribuye una mejora fisiológica a una sola sesión. Las pruebas rechazan frases como «Hoy has mejorado tu VO₂ máx. un 2 %», «Hoy has aumentado tu LT1», «Has ganado un 5 % de resistencia» o «Has mejorado tu economía de carrera». Las mejoras se muestran solo en el mes (evolución de umbrales con mediciones comparables, sin cambios), el mesociclo y la temporada.

## 9. «¿Qué hemos trabajado?» en semana y mes

Cada sesión cuenta **una vez**, por su estímulo principal, en un grupo (base y recuperación, LT1, entre umbrales, LT2, VO₂máx, anaeróbico, fuerza, neuromuscular, específico). Los secundarios se listan aparte («Además: …») y no se suman. Se distinguen: número de sesiones, duración de las sesiones («no es tiempo en zona»), tiempo medido por zona (solo con tiempo en zonas de Intervals o registro continuo) y estímulo probable (solo si hay informe de sesión con evidencia). Las desviaciones se explican en una frase. El mes muestra solo su disciplina (en carrera, también la fuerza) y conserva la evolución mensual de umbrales y el historial de 3/6/12 meses.

Ejemplo (escenario 24, semana de descarga):

```
🟢 Descarga bien hecha
Base y recuperación: 3 de 3 sesiones (2 h 20 min de sesión (no es tiempo en zona))
Fuerza: 1 de 1 sesión (30 min de sesión (no es tiempo en zona))
Además: rectas rápidas: 1 vez (Dentro de sesiones ya contadas arriba)
Semana de descarga: 170 min frente a 260 la semana anterior (35 % menos; previsto 35 % menos). Bajar la carga a propósito ayuda a asimilar el trabajo, no es perder forma. Cada sesión se cuenta por lo que estaba previsto: todavía no hay análisis de estímulo de estas sesiones. Sin registro continuo no mostramos minutos en cada zona: la duración de una sesión no es tiempo en zona.
Idea: Bajar la carga a propósito es parte del plan: el cuerpo asimila el trabajo de las semanas anteriores.
```

## 10. Los 25 escenarios: cálculo y mensaje exacto

Probados en `scripts/test-informes-escenarios.cjs` (cálculo y texto literal). Datos ficticios en `scripts/fixtures/informes-escenarios.cjs`.

### 01 · LT1 correcto

**Entrenador:** previsto `lt1` · observado `lt1` · intensidad prevista · confianza alta · ejecucion ok · intensidad ok · dosis ok · instrucciones ok · objetivo ok · regla `intensidad_y_ejecucion`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.
- *¿Qué hemos trabajado realmente?* Las tres series quedaron dentro de la intensidad prevista.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Qué es el LT1?» (nivel 1)

### 02 · LT1 realizado cerca de LT2 con evidencia

**Entrenador:** previsto `lt1` · observado `lt2` · intensidad superior · confianza media · ejecucion ok · intensidad no · dosis no · instrucciones ok · objetivo no · regla `estimulo_diferente`

**Deportista:** 🔴 Objetivo no conseguido

- *¿Qué queríamos trabajar hoy?* Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.
- *¿Qué hemos trabajado realmente?* Fuiste más rápido de lo previsto. Todas las series quedaron en tu zona de LT2: el estímulo se pareció más al de tu segundo umbral que al que buscábamos.
- *¿Hemos conseguido el objetivo?* Objetivo no conseguido. El trabajo se hizo, pero en otra intensidad: el estímulo fue distinto del buscado. Completar la sesión no basta si la intensidad no fue la buscada.
- *¿Qué puedo aprender de este entrenamiento?* En una sesión de primer umbral, ir más rápido no suma más: cambia el estímulo y añade fatiga. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Por qué entrenamos despacio?» (nivel 1)

### 03 · LT1 demasiado intenso sin evidencia de otro umbral

**Entrenador:** previsto `lt1` · observado `—` · intensidad superior · confianza media · ejecucion ok · intensidad no · dosis no · instrucciones ok · objetivo no · regla `intensidad_fuera`

**Deportista:** 🔴 Objetivo no conseguido

- *¿Qué queríamos trabajar hoy?* Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.
- *¿Qué hemos trabajado realmente?* Fuiste más rápido de lo previsto. Con estos datos solo podemos decir que la intensidad fue mayor, no qué otro estímulo trabajaste.
- *¿Hemos conseguido el objetivo?* Objetivo no conseguido. El trabajo no quedó en la intensidad buscada. Completar la sesión no basta si la intensidad no fue la buscada.
- *¿Qué puedo aprender de este entrenamiento?* En una sesión de primer umbral, ir más rápido no suma más: cambia el estímulo y añade fatiga. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Por qué entrenamos despacio?» (nivel 1)

### 04 · LT2 demasiado lento

**Entrenador:** previsto `lt2` · observado `—` · intensidad inferior · confianza media · ejecucion ok · intensidad no · dosis no · instrucciones ok · objetivo no · regla `intensidad_fuera`

**Deportista:** 🔴 Objetivo no conseguido

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Fuiste más despacio de lo previsto: la intensidad fue menor que la buscada.
- *¿Hemos conseguido el objetivo?* Objetivo no conseguido. El trabajo no quedó en la intensidad buscada. Completar la sesión no basta si la intensidad no fue la buscada.
- *¿Qué puedo aprender de este entrenamiento?* Si el ritmo previsto se te hace muy difícil, coméntalo: quizá tu referencia necesite una revisión. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Qué es el LT2?» (nivel 1)

### 05 · VO2máx correcto

**Entrenador:** previsto `vo2max` · observado `vo2max` · intensidad prevista · confianza alta · ejecucion ok · intensidad ok · dosis ok · instrucciones ok · objetivo ok · regla `intensidad_y_ejecucion`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.
- *¿Qué hemos trabajado realmente?* Las seis series quedaron dentro de la intensidad prevista.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Umbral o VO₂ máx.?» (nivel 1)

### 06 · VO2máx con pérdida progresiva

**Entrenador:** previsto `vo2max` · observado `vo2max` · intensidad mixta · confianza baja · ejecucion parcial · intensidad parcial · dosis parcial · instrucciones desconocido · objetivo no · regla `poco_trabajo_en_intensidad`

**Deportista:** 🔴 Objetivo no conseguido

- *¿Qué queríamos trabajar hoy?* Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.
- *¿Qué hemos trabajado realmente?* Dos de tres series quedaron dentro de la intensidad prevista; la 3.ª fue más lenta. Hiciste tres de seis series y el ritmo fue cayendo serie a serie.
- *¿Hemos conseguido el objetivo?* Objetivo no conseguido. Solo una parte pequeña del trabajo previsto quedó en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Empezar un poco más controlado ayuda a mantener el ritmo hasta la última serie. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Por qué no hacer todas las series al máximo?» (nivel 1)

### 07 · Repeticiones cortas con retraso del pulso

**Entrenador:** previsto `vo2max` · observado `vo2max` · intensidad prevista · confianza alta · ejecucion ok · intensidad ok · dosis ok · instrucciones ok · objetivo ok · regla `intensidad_y_ejecucion`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.
- *¿Qué hemos trabajado realmente?* Las diez series quedaron dentro de la intensidad prevista. En series tan cortas el pulso no llega a subir: no lo usamos para juzgarlas.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Umbral o VO₂ máx.?» (nivel 1)

### 08 · Regenerativo demasiado intenso

**Entrenador:** previsto `recuperacion_activa` · observado `—` · intensidad superior · confianza media · ejecucion ok · intensidad no · dosis desconocido · instrucciones ok · objetivo no · regla `techo_superado`

**Deportista:** 🔴 Objetivo no conseguido

- *¿Qué queríamos trabajar hoy?* Recuperar moviéndote. Un esfuerzo muy suave para ayudar al cuerpo a recuperarse.
- *¿Qué hemos trabajado realmente?* Fuiste más rápido de lo previsto para este día: la intensidad fue mayor que la buscada.
- *¿Hemos conseguido el objetivo?* Objetivo no conseguido. La sesión pedía ir suave y la intensidad fue mayor.
- *¿Qué puedo aprender de este entrenamiento?* En los días suaves, ir más rápido no suma más: cambia el estímulo y añade fatiga.
- Píldora: «¿Por qué entrenamos despacio?» (nivel 1)

### 09 · Tirada larga con deriva cardiaca

**Entrenador:** previsto `base_aerobica` · observado `base_aerobica` · intensidad prevista · confianza media · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `completa_sin_pasarse`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Base aeróbica. Correr cómodo, pudiendo hablar. Además: aguantar bien al final.
- *¿Qué hemos trabajado realmente?* Rodaste dentro de lo previsto, por debajo de tu primer umbral. Al final el pulso subió aunque el ritmo se mantuvo (deriva cardiaca del 7,4 %).
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista.
- *¿Qué puedo aprender de este entrenamiento?* En las tiradas largas, beber y empezar tranquilo ayuda a que el pulso no se dispare al final.
- Píldora: «¿Qué es la deriva cardiaca?» (nivel 1)

### 10 · Sesión interrumpida siguiendo instrucciones

**Entrenador:** previsto `lt2` · observado `lt2` · intensidad prevista · confianza alta · ejecucion parcial · intensidad ok · dosis parcial · instrucciones ok · objetivo adaptado · regla `interrupcion_correcta`

**Deportista:** 🔵 Adaptación o interrupción correcta

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Hiciste una de tres series y paraste. La serie que hiciste quedó dentro de la intensidad prevista.
- *¿Hemos conseguido el objetivo?* Adaptación o interrupción correcta. Parar era lo indicado. No hay que recuperar lo que faltó.
- *¿Qué puedo aprender de este entrenamiento?* Saber parar a tiempo también es entrenar bien.
- Píldora: «¿Por qué es importante saber parar?» (nivel 1)

### 11 · Plan B autorizado y ejecutado

**Entrenador:** previsto `lt2` · observado `—` · intensidad desconocida · confianza — · ejecucion parcial · intensidad desconocido · dosis desconocido · instrucciones ok · objetivo adaptado · regla `adaptacion_correcta` · falta: Una referencia individual válida (LT2)

**Deportista:** 🔵 Adaptación o interrupción correcta

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Hiciste la alternativa autorizada en lugar de la sesión original.
- *¿Hemos conseguido el objetivo?* Adaptación o interrupción correcta. Cambiar a la alternativa autorizada era una opción válida y la cumpliste.
- *¿Qué puedo aprender de este entrenamiento?* Adaptar la sesión con la alternativa prevista protege la semana.
- Píldora: «¿Qué es el LT2?» (nivel 1)

### 12 · Sesión sin frecuencia cardiaca

**Entrenador:** previsto `lt2` · observado `lt2` · intensidad prevista · confianza alta · ejecucion ok · intensidad ok · dosis ok · instrucciones ok · objetivo ok · regla `intensidad_y_ejecucion` · falta: Frecuencia cardiaca

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Las tres series quedaron dentro de la intensidad prevista. No había pulso: lo hemos leído con el ritmo de cada serie.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Qué es el LT2?» (nivel 1)

### 13 · Sin referencias individuales válidas

**Entrenador:** previsto `lt2` · observado `—` · intensidad desconocida · confianza — · ejecucion ok · intensidad desconocido · dosis desconocido · instrucciones ok · objetivo desconocido · regla `intensidad_sin_comprobar` · falta: Ritmo comparable por serie; Una referencia individual válida (LT2)

**Deportista:** ⚪ Información insuficiente

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* No tenemos datos suficientes para saber qué intensidad trabajaste (falta: ritmo comparable por serie y una referencia individual válida (LT2)).
- *¿Hemos conseguido el objetivo?* Información insuficiente. Sin datos de intensidad no podemos comprobarlo.
- *¿Qué puedo aprender de este entrenamiento?* Cuantos más datos registres (reloj, esfuerzo y sensaciones), mejor podremos leer tus sesiones. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Sin píldora (no aporta en este caso).

### 14 · Trail con gran desnivel y ritmo no representativo

**Entrenador:** previsto `trail_resistencia_subida` · observado `trail_resistencia_subida` · intensidad prevista_por_rpe · confianza baja · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `completa_sin_pasarse` · falta: Ritmo ajustado por pendiente; LT1 medido para situar el rodaje

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Aguantar subiendo. Subir de forma continua y controlada.
- *¿Qué hemos trabajado realmente?* Con tanto desnivel el ritmo no sirve para saber la intensidad. Nos fijamos en el esfuerzo que anotaste.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.
- *¿Qué puedo aprender de este entrenamiento?* En subida, caminar a tiempo puede ser la forma más eficaz de avanzar.
- Píldora: «¿Por qué caminar en algunas subidas?» (nivel 1)

### 15 · Ciclismo con potencia y referencias propias

**Entrenador:** previsto `bici_sweet_spot` · observado `bici_sweet_spot` · intensidad prevista · confianza media · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `intensidad_y_ejecucion`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Sweet spot. Un poco por debajo de tu umbral de potencia.
- *¿Qué hemos trabajado realmente?* La potencia de trabajo fue el 91 % de tu FTP: dentro de la franja de sweet spot.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Por qué no hacer todas las series al máximo?» (nivel 1)

### 16 · Fuerza con frecuencia cardiaca elevada

**Entrenador:** previsto `fuerza_general` · observado `fuerza_general` · intensidad prevista · confianza baja · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `completa_sin_pasarse`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Fuerza general. Ejercicios básicos para ser más fuerte y resistente.
- *¿Qué hemos trabajado realmente?* Hiciste la sesión de fuerza. En fuerza el pulso alto es normal y no indica el estímulo: lo definen el ejercicio, la carga y la técnica.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.
- *¿Qué puedo aprender de este entrenamiento?* La fuerza te ayuda a correr mejor y a lesionarte menos, aunque el reloj no lo muestre el mismo día.
- Píldora: «¿Por qué fuerza si quiero correr más rápido?» (nivel 1)

### 17 · Fútbol juvenil intermitente

**Entrenador:** previsto `futbol_resistencia_intermitente` · observado `futbol_resistencia_intermitente` · intensidad prevista · confianza baja · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `completa_sin_pasarse`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Aguantar el partido. Esfuerzos cortos repetidos con pausas.
- *¿Qué hemos trabajado realmente?* Hiciste la sesión con esfuerzos intermitentes. Aquí no usamos umbrales de carrera: contamos los minutos y cómo lo notaste.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora.
- Píldora: «¿Por qué recuperamos entre series?» (nivel 1)

### 18 · Principiante caminar-correr

**Entrenador:** previsto `base_aerobica` · observado `base_aerobica` · intensidad prevista_por_rpe · confianza baja · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `completa_sin_pasarse` · falta: LT1 medido para situar el rodaje

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Base aeróbica. Correr cómodo, pudiendo hablar.
- *¿Qué hemos trabajado realmente?* Lo hiciste con el esfuerzo previsto, según tu valoración.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora.
- Píldora: «¿Por qué entrenamos despacio?» (nivel 1)

### 19 · Sesión con varios estímulos

**Entrenador:** previsto `base_aerobica` · observado `base_aerobica` · intensidad prevista · confianza alta · ejecucion ok · intensidad ok · dosis desconocido · instrucciones ok · objetivo ok · regla `completa_sin_pasarse`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Base aeróbica. Correr cómodo, pudiendo hablar. Además: rectas rápidas.
- *¿Qué hemos trabajado realmente?* Rodaste dentro de lo previsto, por debajo de tu primer umbral. También hiciste las rectas: un estímulo corto de velocidad.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora.
- Píldora: «¿Por qué entrenamos despacio?» (nivel 1)

### 20 · Sesión completa que no cumple el objetivo

**Entrenador:** previsto `lt2` · observado `—` · intensidad superior · confianza media · ejecucion ok · intensidad no · dosis no · instrucciones ok · objetivo no · regla `intensidad_fuera`

**Deportista:** 🔴 Objetivo no conseguido

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Fuiste más rápido de lo previsto. Con estos datos solo podemos decir que la intensidad fue mayor, no qué otro estímulo trabajaste.
- *¿Hemos conseguido el objetivo?* Objetivo no conseguido. El trabajo no quedó en la intensidad buscada. Completar la sesión no basta si la intensidad no fue la buscada.
- *¿Qué puedo aprender de este entrenamiento?* Más intenso no es mejor: cada sesión busca un estímulo concreto. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Qué es el LT2?» (nivel 1)

### 21 · Sesión parcial que cumple el objetivo adaptado

**Entrenador:** previsto `lt2` · observado `lt2` · intensidad prevista · confianza alta · ejecucion parcial · intensidad ok · dosis parcial · instrucciones ok · objetivo adaptado · regla `adaptacion_correcta`

**Deportista:** 🔵 Adaptación o interrupción correcta

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Hiciste la alternativa autorizada: dos de tres series. Las dos series que hiciste quedaron dentro de la intensidad prevista.
- *¿Hemos conseguido el objetivo?* Adaptación o interrupción correcta. Cambiar a la alternativa autorizada era una opción válida y la cumpliste.
- *¿Qué puedo aprender de este entrenamiento?* Adaptar la sesión con la alternativa prevista protege la semana.
- Píldora: «¿Qué es el LT2?» (nivel 1)

### 22 · Pulso, ritmo y RPE contradictorios

**Entrenador:** previsto `base_aerobica` · observado `—` · intensidad prevista · confianza baja · ejecucion ok · intensidad desconocido · dosis desconocido · instrucciones ok · objetivo desconocido · regla `datos_contradictorios`

**Deportista:** ⚪ Información insuficiente

- *¿Qué queríamos trabajar hoy?* Base aeróbica. Correr cómodo, pudiendo hablar.
- *¿Qué hemos trabajado realmente?* Los datos no cuadran entre sí. El ritmo fue más lento que tu LT1, pero el pulso medio (162 ppm) superó el de esa referencia (150 ppm). Por eso no sacamos conclusiones sobre la intensidad.
- *¿Hemos conseguido el objetivo?* Información insuficiente. Los datos se contradicen y no permiten saberlo.
- *¿Qué puedo aprender de este entrenamiento?* Si el ritmo y tus sensaciones no coinciden, anótalo: tu entrenador lo tendrá en cuenta.
- Sin píldora (no aporta en este caso).

### 23 · Sesión comparable con mejora aparente en otras condiciones

**Entrenador:** previsto `lt2` · observado `lt2` · intensidad prevista · confianza alta · ejecucion ok · intensidad ok · dosis ok · instrucciones ok · objetivo ok · regla `intensidad_y_ejecucion`

**Deportista:** 🟢 Objetivo conseguido

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* Las tres series quedaron dentro de la intensidad prevista. Frente a la sesión del 10 nov parece mejor, pero las condiciones fueron distintas (temperatura 24 °C frente a 8 °C): no es una mejora comprobada.
- *¿Hemos conseguido el objetivo?* Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.
- *¿Qué puedo aprender de este entrenamiento?* Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Píldora: «¿Qué es el LT2?» (nivel 1)

### 25 · Información insuficiente

**Entrenador:** previsto `lt2` · observado `—` · intensidad desconocida · confianza — · ejecucion desconocido · intensidad desconocido · dosis desconocido · instrucciones desconocido · objetivo desconocido · regla `sin_datos` · falta: Valoración del esfuerzo (RPE); Actividad del reloj

**Deportista:** ⚪ Información insuficiente

- *¿Qué queríamos trabajar hoy?* Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.
- *¿Qué hemos trabajado realmente?* No tenemos datos suficientes para saber qué intensidad trabajaste (falta: valoración del esfuerzo (RPE) y actividad del reloj).
- *¿Hemos conseguido el objetivo?* Información insuficiente. Todavía no hay actividad ni valoración.
- *¿Qué puedo aprender de este entrenamiento?* Cuantos más datos registres (reloj, esfuerzo y sensaciones), mejor podremos leer tus sesiones. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.
- Sin píldora (no aporta en este caso).

Escenario 24 (semana de descarga) en el apartado 9.
