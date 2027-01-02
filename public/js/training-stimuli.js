/* RunFlow · Catálogo de estímulos deportivos y criterios de identificación (ene 2027). Datos puros, sin DOM ni red.
 *
 * Una ficha por estímulo con identificador estable. No es un clasificador nuevo: cada ficha se enlaza con los
 * sistemas que ya existen en RunFlow y no los sustituye:
 *   - classifier: claves de RunflowInsights.classifySession (athlete-insights.js), que ya clasifica la sesión prevista.
 *   - effect: dominio de RunflowTrainingEffect (training-effect.js: rec, aer, tempo, thr, vo2, speed).
 *   - threshold: indicador de referencia (LT1, LT2, FTP…) de training-reports-model.js.
 *   - lessons: píldoras de «Aprender» (athlete-lessons.js, PR 203).
 * Las referencias bibliográficas son orientativas y verificables; el equipo deportivo debe revisarlas.
 * Los CRITERIA son configurables y están pendientes de validación deportiva (validated: false).
 *
 * Navegador: window.RunflowStimuli · Node: require('./public/js/training-stimuli.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowStimuli = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- Referencias (cita corta → cita completa) ----------
  const REFS = {
    seiler2010: 'Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform. 2010;5(3):276-291.',
    faude2009: 'Faude O, Kindermann W, Meyer T. Lactate threshold concepts: how valid are they? Sports Med. 2009;39(6):469-490.',
    jones2019: 'Jones AM, Burnley M, Black MI, Poole DC, Vanhatalo A. The maximal metabolic steady state: redefining the gold standard. Physiol Rep. 2019;7(10):e14098.',
    jones2017: 'Jones AM, Vanhatalo A. The critical power concept: applications to sports performance with a focus on intermittent high-intensity exercise. Sports Med. 2017;47(Suppl 1):65-78.',
    buchheit2013: 'Buchheit M, Laursen PB. High-intensity interval training, solutions to the programming puzzle. Part I. Sports Med. 2013;43(5):313-338.',
    midgley2007: 'Midgley AW, McNaughton LR, Jones AM. Training to enhance the physiological determinants of long-distance running performance. Sports Med. 2007;37(10):857-880.',
    maunder2021: 'Maunder E, Seiler S, Mildenhall MJ, Kilding AE, Plews DJ. The importance of durability in the physiological profiling of endurance athletes. Sports Med. 2021;51(8):1619-1628.',
    barnes2015: 'Barnes KR, Kilding AE. Running economy: measurement, norms, and determining factors. Sports Med Open. 2015;1:8.',
    ronnestad2014: 'Rønnestad BR, Mujika I. Optimizing strength training for running and cycling endurance performance: a review. Scand J Med Sci Sports. 2014;24(4):603-612.',
    balsalobre2016: 'Balsalobre-Fernández C, Santos-Concejero J, Grivas GV. Effects of strength training on running economy in highly trained runners: a systematic review with meta-analysis. J Strength Cond Res. 2016;30(8):2361-2368.',
    suchomel2016: 'Suchomel TJ, Nimphius S, Stone MH. The importance of muscular strength in athletic performance. Sports Med. 2016;46(10):1419-1449.',
    markovic2007: 'Markovic G. Does plyometric training improve vertical jump height? A meta-analytical review. Br J Sports Med. 2007;41(6):349-355.',
    lauersen2014: 'Lauersen JB, Bertelsen DM, Andersen LB. The effectiveness of exercise interventions to prevent sports injuries: a systematic review and meta-analysis of randomised controlled trials. Br J Sports Med. 2014;48(11):871-877.',
    minetti2002: 'Minetti AE, Moia C, Roi GS, Susta D, Ferretti G. Energy cost of walking and running at extreme uphill and downhill slopes. J Appl Physiol. 2002;93(3):1039-1046.',
    vernillo2017: 'Vernillo G, Giandolini M, Edwards WB, et al. Biomechanics and physiology of uphill and downhill running. Sports Med. 2017;47(4):615-629.',
    allen2019: 'Allen H, Coggan AR, McGregor S. Training and Racing with a Power Meter. 3.ª ed. VeloPress; 2019.',
    bishop2011: 'Bishop D, Girard O, Mendez-Villanueva A. Repeated-sprint ability — part II: recommendations for training. Sports Med. 2011;41(9):741-756.',
    haugen2019: 'Haugen T, Seiler S, Sandbakk Ø, Tønnessen E. The training and development of elite sprint performance: an integration of scientific and best practice literature. Sports Med Open. 2019;5:44.',
    sheppard2006: 'Sheppard JM, Young WB. Agility literature review: classifications, training and testing. J Sports Sci. 2006;24(9):919-932.',
    lloyd2012: 'Lloyd RS, Oliver JL. The youth physical development model: a new approach to long-term athletic development. Strength Cond J. 2012;34(3):61-72.',
    bosquet2007: 'Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc. 2007;39(8):1358-1365.',
    foster2001: 'Foster C, Florhaug JA, Franklin J, et al. A new approach to monitoring exercise training. J Strength Cond Res. 2001;15(1):109-115.',
  };

  // ---------- Criterios de identificación (configurables, pendientes de validación deportiva) ----------
  const CRITERIA = {
    version: 'estimulos-1.0.0',
    validated: false,
    // Banda de intensidad: primero la del plan aprobado por el entrenador; después la zona aprobada del atleta que
    // contiene la referencia. Sin banda aprobada no se afirma «cerca de» ningún umbral (no hay margen inventado).
    band_sources: ['plan', 'zona_aprobada'],
    // Repeticiones más cortas que esto: el pulso no sirve para juzgar su intensidad (tarda 1–2 min en subir).
    short_rep_s: 120,
    // Pérdida progresiva: cada repetición más lenta que la anterior y la última fuera de la banda por lento.
    fade_rule: 'monotona_y_ultima_fuera',
    // Deriva cardiovascular (desacople ritmo:pulso que calcula Intervals) a partir de la cual se menciona.
    drift_pct: 5,
    // Trail: desnivel positivo por km a partir del cual el ritmo no sirve para juzgar la intensidad.
    trail_gain_m_per_km: 25,
    // Objetivo de intensidad con parte de las series dentro: 🟠 si las series dentro son al menos esta parte de las
    // previstas; por debajo, 🔴. Es una regla de trabajo, no un resultado científico.
    partial_min_inside_share: 0.5,
    // Semana de descarga «bien hecha»: la reducción real de minutos queda a ±10 puntos de la prevista.
    deload_tolerance_pts: 10,
    // Potencia en bici en % de la FTP aceptada (Allen y Coggan). Solo orienta; no es LT2 ni VT2.
    ride_pct_ftp: { tempo: [76, 87], sweet_spot: [88, 94], umbral: [95, 105], potencia_aerobica: [106, 120] },
    // Esfuerzo percibido por encima del máximo previsto: señal de «más duro de lo previsto». Por sí sola no
    // identifica otro estímulo.
    rpe_is_signal_only: true,
    // Estados globales. Sin porcentajes: cada regla depende de la naturaleza del entrenamiento (ver statusRules).
  };

  // ---------- Ficha ----------
  // f(id, familia, técnico, atleta, sencilla, finalidad, adaptaciones, indicadores, evidencias, limitaciones, errores,
  //   enseñanzas (ids de lección), aplicabilidad, referencias, enlaces con sistemas existentes)
  const S = [];
  const f = (id, family, technical, athlete, simple, purpose, adaptations, indicators, evidence, limits, errors, lessons, applies, refs, links = {}) =>
    S.push({ id, family, technical, athlete, simple, purpose, adaptations, indicators, evidence, limits, errors, lessons, applies, refs, ...links });
  const ALL = { disciplines: ['run', 'trail', 'ride'], min_age: 12, levels: ['principiante', 'intermedio', 'avanzado'] };
  const ADULT = { disciplines: ['run', 'trail', 'ride'], min_age: 16, levels: ['intermedio', 'avanzado'] };

  // Resistencia
  f('recuperacion_activa', 'resistencia', 'Recuperación activa', 'Recuperar moviéndote', 'Un esfuerzo muy suave para ayudar al cuerpo a recuperarse.', 'Facilitar la recuperación sin añadir fatiga.', ['Ninguna específica: su valor es no sumar fatiga.'], ['Ritmo o potencia claramente por debajo de LT1', 'RPE 1–3'], ['Ritmo o potencia frente a LT1 medido o zona 1 aprobada', 'RPE'], ['Sin LT1 medido solo se valora con el RPE y la zona aprobada.'], ['Correrlo más rápido «porque me encuentro bien».'], ['por-que-despacio'], ALL, ['seiler2010'], { classifier: ['recovery'], effect: 'rec' });
  f('base_aerobica', 'resistencia', 'Resistencia aeróbica de base', 'Base aeróbica', 'Correr cómodo, pudiendo hablar.', 'Construir la base que sostiene el resto del entrenamiento.', ['Más capilares y mitocondrias', 'Mejor uso de las grasas', 'Tolerancia al volumen'], ['Intensidad por debajo de LT1', 'Duración continua'], ['Ritmo/potencia frente a LT1 o zona aprobada', 'Pulso estable', 'RPE 2–4'], ['El pulso sube con calor, desnivel o cansancio sin que cambie el estímulo.'], ['Convertir cada rodaje en un tempo.'], ['por-que-despacio', 'que-es-lt1'], ALL, ['seiler2010', 'midgley2007'], { classifier: ['easy', 'walkrun'], effect: 'aer', threshold: 'LT1' });
  f('lt1', 'resistencia', 'Trabajo próximo al primer umbral (LT1/VT1)', 'Tu primer umbral', 'Un ritmo controlado, en el límite de lo cómodo.', 'Sostener esfuerzos aeróbicos largos con intensidad controlada.', ['Mayor ritmo sostenible sin acumular lactato', 'Economía a ritmos de fondo'], ['Series dentro de la banda aprobada para LT1'], ['LT1 o VT1 medido (con método)', 'Banda del plan o zona aprobada', 'Ritmo por serie'], ['LT1 por lactato y VT1 ventilatorio no son intercambiables.'], ['Ir más rápido de lo previsto y acabar trabajando otro estímulo.'], ['que-es-lt1', 'no-todas-al-maximo'], ALL, ['faude2009', 'seiler2010'], { classifier: ['easy', 'long'], effect: 'aer', threshold: 'LT1' });
  f('entre_umbrales', 'resistencia', 'Trabajo entre umbrales (LT1–LT2)', 'Entre tus dos umbrales', 'Más intenso que un rodaje y menos que un umbral.', 'Ritmo sostenido de medio fondo.', ['Tolerancia a ritmos sostenidos'], ['Ritmo entre LT1 y LT2 medidos'], ['LT1 y LT2 medidos con el mismo método'], ['Sin las dos referencias no se puede situar entre umbrales.'], ['Acumular demasiado tiempo aquí a costa de los rodajes suaves.'], ['lt2-o-vo2'], ADULT, ['seiler2010'], { classifier: ['tempo', 'progressive'], effect: 'tempo' });
  f('tempo', 'resistencia', 'Tempo', 'Ritmo sostenido', 'Un ritmo «cómodamente duro» que se mantiene un buen rato.', 'Sostener ritmos de carrera larga.', ['Tolerancia a ritmos de media maratón y maratón'], ['Bloques continuos por debajo de LT2'], ['Ritmo frente a LT2 y LT1', 'Duración del bloque'], ['El tempo se define por el plan; sin referencias solo se describe el ritmo.'], ['Confundirlo con umbral.'], ['lt2-o-vo2'], ADULT, ['midgley2007'], { classifier: ['tempo'], effect: 'tempo' });
  f('lt2', 'resistencia', 'Trabajo próximo al segundo umbral (LT2/VT2)', 'Tu segundo umbral', 'El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.', 'Elevar el ritmo sostenible máximo.', ['Umbral más alto', 'Mejor aclaramiento de lactato'], ['Series dentro de la banda aprobada para LT2'], ['LT2 o VT2 medido', 'Banda del plan o zona aprobada', 'Ritmo/potencia por serie'], ['LT2, VT2, FTP, velocidad crítica y umbral estimado son indicadores distintos. Superar LT1 no demuestra trabajar LT2.'], ['Hacer las series demasiado rápidas y convertirlas en VO₂ máx.'], ['que-es-lt2', 'no-todas-al-maximo', 'recuperar-entre-series'], ADULT, ['faude2009', 'jones2019'], { classifier: ['threshold'], effect: 'thr', threshold: 'LT2' });
  f('vo2max', 'resistencia', 'Potencia aeróbica máxima (VO₂ máx.)', 'Tu motor aeróbico', 'Series duras de pocos minutos muy cerca de tu máximo aeróbico.', 'Elevar el techo aeróbico.', ['VO₂ máx. más alto', 'Mayor velocidad aeróbica máxima'], ['Series de 2–6 min más rápidas que LT2', 'Recuperaciones incompletas', 'RPE 8–9'], ['Ritmo/potencia por serie frente a LT2 y a la banda del plan', 'Número de series completadas'], ['Un pulso alto por sí solo no demuestra trabajo de VO₂ máx.; el pulso tarda en subir en series cortas.'], ['Empezar demasiado rápido y perder ritmo en las últimas.'], ['lt2-o-vo2', 'recuperar-entre-series', 'no-todas-al-maximo'], ADULT, ['buchheit2013', 'midgley2007'], { classifier: ['vo2'], effect: 'vo2' });
  f('capacidad_anaerobica', 'resistencia', 'Capacidad anaeróbica', 'Aguantar esfuerzos muy intensos', 'Esfuerzos muy duros de menos de dos minutos.', 'Tolerar esfuerzos por encima del máximo aeróbico.', ['Tolerancia a la acidez', 'Capacidad glucolítica'], ['Esfuerzos de 30 s a 2 min por encima de VO₂ máx.'], ['Ritmo/potencia por serie', 'Duración de series'], ['El pulso no es útil en esfuerzos tan cortos.'], ['Recuperaciones demasiado cortas.'], ['recuperar-entre-series'], ADULT, ['buchheit2013'], { classifier: ['speed'], effect: 'speed' });
  f('potencia_anaerobica', 'resistencia', 'Potencia anaeróbica', 'Sprint', 'Esfuerzos máximos muy cortos con recuperación completa.', 'Velocidad y potencia máximas.', ['Reclutamiento neuromuscular'], ['Esfuerzos < 20 s', 'Recuperación completa'], ['Duración y velocidad por esfuerzo'], ['El pulso no es útil.'], ['Recuperar poco y convertirlo en resistencia.'], ['recuperar-entre-series'], ADULT, ['haugen2019'], { classifier: ['speed'], effect: 'speed' });
  f('durabilidad', 'resistencia', 'Durabilidad', 'Aguantar bien al final', 'Mantener el ritmo y el control cuando ya llevas mucho tiempo.', 'Que el cansancio afecte menos en la parte final.', ['Menor deriva fisiológica con la fatiga'], ['Sesiones largas', 'Desacople ritmo:pulso'], ['Desacople calculado por Intervals', 'Ritmo de la última parte'], ['El calor y el desnivel también producen deriva.'], ['Salir demasiado rápido en una tirada larga.'], ['deriva-cardiaca'], ALL, ['maunder2021'], { classifier: ['long'], effect: 'aer' });
  f('economia_carrera', 'resistencia', 'Economía de carrera', 'Correr gastando menos', 'Gastar menos energía al mismo ritmo.', 'Hacer más eficiente cada zancada.', ['Mejor rigidez tendinosa', 'Técnica más eficiente'], ['Rectas, técnica, fuerza'], ['Solo se evalúa con una prueba específica (consumo a ritmo fijo)'], ['Una sesión no demuestra una mejora de economía.'], ['Pensar que correr más rápido hoy es ser más económico.'], ['fuerza-para-correr'], ALL, ['barnes2015'], { classifier: ['speed'], effect: null });

  // Fuerza y capacidades neuromusculares
  const STR = { disciplines: ['strength', 'run', 'trail', 'ride', 'football'], min_age: 10, levels: ['principiante', 'intermedio', 'avanzado'] };
  f('fuerza_general', 'fuerza', 'Fuerza general', 'Fuerza general', 'Ejercicios básicos para ser más fuerte y resistente.', 'Base de fuerza para entrenar y prevenir lesiones.', ['Más fuerza', 'Mejor tolerancia a la carga'], ['Sesión de fuerza guiada'], ['Ejercicios, series y esfuerzo'], ['El pulso en fuerza no indica la intensidad.'], ['Juzgar la sesión por el pulso.'], ['fuerza-para-correr'], STR, ['suchomel2016', 'ronnestad2014'], { classifier: ['strength'] });
  f('fuerza_maxima', 'fuerza', 'Fuerza máxima', 'Fuerza máxima', 'Pocas repeticiones con cargas altas.', 'Aumentar la fuerza que puedes producir.', ['Adaptaciones neurales', 'Mayor rigidez tendinosa'], ['Cargas altas, pocas repeticiones'], ['Carga y repeticiones registradas'], ['Requiere técnica consolidada.'], ['Cargar sin técnica.'], ['fuerza-para-correr'], { ...STR, min_age: 16 }, ['suchomel2016', 'balsalobre2016'], { classifier: ['strength'] });
  f('fuerza_resistencia', 'fuerza', 'Fuerza resistencia', 'Fuerza que aguanta', 'Muchas repeticiones con cargas moderadas.', 'Resistir la fatiga muscular.', ['Resistencia muscular local'], ['Muchas repeticiones, pausas cortas'], ['Repeticiones y esfuerzo'], ['Poco efecto sobre la fuerza máxima.'], ['Pensar que sustituye a la fuerza máxima.'], ['fuerza-para-correr'], STR, ['ronnestad2014'], { classifier: ['strength'] });
  f('fuerza_explosiva', 'fuerza', 'Fuerza explosiva', 'Fuerza rápida', 'Moverte rápido contra una carga ligera.', 'Producir fuerza en poco tiempo.', ['Tasa de desarrollo de fuerza'], ['Movimientos rápidos, cargas ligeras'], ['Tipo de ejercicio'], ['Necesita buena base de fuerza.'], ['Hacerlo cansado.'], ['fuerza-para-correr'], STR, ['suchomel2016'], { classifier: ['strength'] });
  f('potencia', 'fuerza', 'Potencia', 'Potencia', 'Fuerza y velocidad a la vez.', 'Mejorar saltos, arrancadas y cambios.', ['Potencia muscular'], ['Saltos, lanzamientos'], ['Tipo de ejercicio'], ['Sin medición, se valora por el plan.'], ['Demasiado volumen.'], ['fuerza-para-correr'], STR, ['suchomel2016'], { classifier: ['strength'] });
  f('pliometria', 'fuerza', 'Pliometría', 'Saltos', 'Saltos que aprovechan el rebote del músculo y el tendón.', 'Mejorar la reactividad y la economía.', ['Rigidez tendinosa', 'Reactividad'], ['Saltos y rebotes'], ['Número de contactos'], ['Impacto alto: progresión cuidadosa.'], ['Muchos saltos sin base.'], ['fuerza-para-correr'], STR, ['markovic2007', 'barnes2015'], { classifier: ['strength'] });
  f('velocidad_neuromuscular', 'fuerza', 'Velocidad neuromuscular', 'Rectas rápidas', 'Tramos cortos rápidos y relajados.', 'Técnica y coordinación a velocidad alta sin fatiga.', ['Coordinación', 'Economía'], ['Rectas de 10–20 s con recuperación completa'], ['Número y duración de rectas'], ['El pulso no es útil.'], ['Convertirlas en series.'], ['no-todas-al-maximo'], STR, ['haugen2019'], { classifier: ['speed'], effect: 'speed' });
  f('estabilidad_control_motor', 'fuerza', 'Estabilidad y control motor', 'Control del cuerpo', 'Ejercicios para controlar bien tus movimientos.', 'Moverte mejor y con menos riesgo.', ['Control postural'], ['Ejercicios de estabilidad'], ['Sesión realizada'], ['Sin medición objetiva.'], ['Saltarlos por parecer fáciles.'], ['fuerza-para-correr'], STR, ['lauersen2014'], { classifier: ['strength'] });
  f('preventivo_estructural', 'fuerza', 'Trabajo preventivo y estructural', 'Prevención', 'Ejercicios para preparar músculos y tendones.', 'Reducir el riesgo de lesión.', ['Tolerancia de tejidos'], ['Ejercicios específicos'], ['Sesión realizada'], ['La prevención se valora a largo plazo, no en una sesión.'], ['Dejarlo cuando todo va bien.'], ['fuerza-para-correr'], STR, ['lauersen2014'], { classifier: ['strength'] });

  // Trail running
  const TRAIL = { disciplines: ['trail'], min_age: 14, levels: ['principiante', 'intermedio', 'avanzado'] };
  f('trail_resistencia_subida', 'trail', 'Resistencia en subida', 'Aguantar subiendo', 'Subir de forma continua y controlada.', 'Sostener subidas largas.', ['Resistencia específica en pendiente'], ['Desnivel positivo acumulado', 'Pulso y RPE en subida'], ['Desnivel, pulso, RPE, ritmo ajustado por pendiente si existe'], ['El ritmo en pendiente no es comparable con el de llano.'], ['Juzgar la subida por el ritmo.'], ['caminar-en-subida'], TRAIL, ['minetti2002', 'vernillo2017'], { classifier: ['hills', 'long'] });
  f('trail_potencia_subida', 'trail', 'Potencia aeróbica en subida', 'Subidas intensas', 'Series duras en subida.', 'Elevar el motor aeróbico con menos impacto.', ['VO₂ máx. en pendiente'], ['Series en subida de 2–6 min'], ['Duración, desnivel, pulso tras los primeros minutos, RPE'], ['Sin ritmo ajustado por pendiente, la intensidad se valora con pulso y RPE.'], ['Salir demasiado fuerte.'], ['recuperar-entre-series'], { ...TRAIL, min_age: 16 }, ['vernillo2017', 'buchheit2013'], { classifier: ['hills', 'vo2'], effect: 'vo2' });
  f('trail_fuerza_subida', 'trail', 'Fuerza específica en subida', 'Fuerza subiendo', 'Subidas cortas y muy empinadas.', 'Fuerza aplicada a la pendiente.', ['Fuerza de extensores'], ['Pendientes fuertes, tramos cortos'], ['Desnivel y duración'], ['Sin medición de fuerza.'], ['Hacerlo con prisa.'], ['caminar-en-subida'], TRAIL, ['vernillo2017'], { classifier: ['hills'] });
  f('trail_excentrica_bajada', 'trail', 'Resistencia muscular excéntrica en bajada', 'Aguantar bajando', 'Bajadas que preparan los cuádriceps.', 'Tolerar el daño muscular de las bajadas.', ['Efecto protector frente al daño muscular'], ['Desnivel negativo acumulado'], ['Desnivel negativo, piernas cargadas al día siguiente'], ['Se valora por el desnivel y las sensaciones, no por el ritmo.'], ['Bajar mucho de golpe.'], ['caminar-en-subida'], TRAIL, ['vernillo2017'], { classifier: ['long'] });
  f('trail_tecnica_subida', 'trail', 'Técnica de subida', 'Técnica subiendo', 'Colocar el cuerpo y el paso para subir mejor.', 'Subir gastando menos.', ['Eficiencia en pendiente'], ['Tramos técnicos'], ['Sesión realizada'], ['Sin medición objetiva.'], ['—'], ['caminar-en-subida'], TRAIL, ['minetti2002'], { classifier: ['hills'] });
  f('trail_tecnica_bajada', 'trail', 'Técnica de bajada', 'Técnica bajando', 'Bajar con seguridad y soltura.', 'Bajar mejor y con menos impacto.', ['Confianza y coordinación'], ['Tramos de bajada técnicos'], ['Sesión realizada'], ['Sin medición objetiva.'], ['Bajar tenso.'], ['caminar-en-subida'], TRAIL, ['vernillo2017'], { classifier: ['long'] });
  f('trail_marcha_pendiente', 'trail', 'Marcha eficiente en pendiente', 'Caminar subiendo', 'Caminar rápido en las subidas empinadas.', 'Ahorrar energía donde correr no compensa.', ['Eficiencia en pendiente'], ['Tramos andando en pendiente fuerte'], ['Desnivel y ritmo vertical'], ['A partir de cierta pendiente caminar puede ser tan eficiente como correr.'], ['Correr todas las subidas por orgullo.'], ['caminar-en-subida'], TRAIL, ['minetti2002'], { classifier: ['hills', 'long'] });
  f('trail_durabilidad', 'trail', 'Durabilidad en montaña', 'Aguantar en montaña', 'Mantener el control en salidas largas con desnivel.', 'Llegar entero al final.', ['Menor deriva con la fatiga'], ['Duración larga con desnivel'], ['Duración, desnivel, desacople, RPE'], ['El terreno cambia el pulso y el ritmo.'], ['Empezar rápido.'], ['deriva-cardiaca'], TRAIL, ['maunder2021'], { classifier: ['long'] });

  // Ciclismo
  const RIDE = { disciplines: ['ride'], min_age: 12, levels: ['principiante', 'intermedio', 'avanzado'] };
  f('bici_resistencia', 'ciclismo', 'Resistencia aeróbica', 'Base en bici', 'Pedalear cómodo mucho tiempo.', 'Base aeróbica en bici.', ['Base aeróbica'], ['Potencia baja respecto a FTP'], ['Potencia frente a FTP aceptada o zona aprobada'], ['La FTP no es LT2 ni VT2.'], ['Subir de ritmo en cada repecho.'], ['por-que-despacio'], RIDE, ['seiler2010', 'allen2019'], { classifier: ['bike'], effect: 'aer', threshold: 'FTP' });
  f('bici_tempo', 'ciclismo', 'Tempo', 'Tempo en bici', 'Ritmo sostenido moderado.', 'Resistencia a ritmo sostenido.', ['Tolerancia a ritmo sostenido'], ['Potencia 76–87 % FTP (orientativo)'], ['Potencia por bloque'], ['Porcentajes orientativos, sin validar para cada atleta.'], ['—'], ['lt2-o-vo2'], RIDE, ['allen2019'], { classifier: ['bike'], effect: 'tempo', threshold: 'FTP' });
  f('bici_sweet_spot', 'ciclismo', 'Sweet spot', 'Sweet spot', 'Un poco por debajo de tu umbral de potencia.', 'Mucho trabajo útil con fatiga contenida.', ['Umbral de potencia'], ['Potencia 88–94 % FTP (orientativo)'], ['Potencia por bloque frente a FTP aceptada'], ['Porcentajes orientativos.'], ['Pasarse a umbral.'], ['no-todas-al-maximo'], RIDE, ['allen2019'], { classifier: ['bike'], effect: 'tempo', threshold: 'FTP' });
  f('bici_umbral', 'ciclismo', 'Trabajo de umbral', 'Umbral en bici', 'La potencia más alta que sostienes un buen rato.', 'Elevar la FTP.', ['FTP más alta'], ['Potencia 95–105 % FTP (orientativo)'], ['Potencia por bloque frente a FTP aceptada'], ['FTP, LT2 y VT2 no son lo mismo.'], ['Ir por encima y no acabar.'], ['que-es-lt2'], RIDE, ['allen2019', 'jones2019'], { classifier: ['bike'], effect: 'thr', threshold: 'FTP' });
  f('bici_potencia_aerobica', 'ciclismo', 'Potencia aeróbica', 'Motor aeróbico en bici', 'Series duras de pocos minutos.', 'Elevar el techo aeróbico.', ['VO₂ máx.'], ['Potencia 106–120 % FTP (orientativo)'], ['Potencia por serie'], ['El pulso alto no basta.'], ['Empezar demasiado fuerte.'], ['lt2-o-vo2'], RIDE, ['buchheit2013', 'allen2019'], { classifier: ['bike'], effect: 'vo2', threshold: 'FTP' });
  f('bici_anaerobica', 'ciclismo', 'Capacidad anaeróbica', 'Esfuerzos muy intensos en bici', 'Esfuerzos de menos de dos minutos muy por encima de la FTP.', 'Tolerar esfuerzos muy intensos.', ['Capacidad glucolítica'], ['Potencia > 120 % FTP'], ['Potencia por esfuerzo'], ['El pulso no es útil.'], ['—'], ['recuperar-entre-series'], RIDE, ['allen2019'], { classifier: ['bike'], effect: 'speed', threshold: 'FTP' });
  f('bici_cadencia', 'ciclismo', 'Cadencia y eficiencia de pedaleo', 'Pedaleo', 'Trabajar la forma de pedalear.', 'Pedalear mejor.', ['Coordinación'], ['Bloques de cadencia'], ['Cadencia registrada'], ['Sin medición de eficiencia.'], ['—'], ['no-todas-al-maximo'], RIDE, ['allen2019'], { classifier: ['bike'] });
  f('bici_fuerza_especifica', 'ciclismo', 'Fuerza específica', 'Fuerza en bici', 'Cadencia baja con carga alta.', 'Aplicar más fuerza por pedalada.', ['Fuerza específica'], ['Cadencia baja, potencia moderada'], ['Cadencia y potencia'], ['Evidencia limitada sobre su efecto.'], ['—'], ['fuerza-para-correr'], RIDE, ['ronnestad2014'], { classifier: ['bike'] });

  // Fútbol
  const FOOT = { disciplines: ['football'], min_age: 8, levels: ['principiante', 'intermedio', 'avanzado'], youth: true };
  f('futbol_aceleracion', 'futbol', 'Aceleración', 'Arrancar rápido', 'Salir rápido desde parado o caminando.', 'Ganar los primeros metros.', ['Potencia horizontal'], ['Esfuerzos de 5–20 m'], ['Tipo de tarea y número de esfuerzos'], ['Sin GPS no se mide la velocidad.'], ['—'], ['recuperar-entre-series'], FOOT, ['haugen2019', 'lloyd2012'], { classifier: ['football'] });
  f('futbol_velocidad_maxima', 'futbol', 'Velocidad máxima', 'Velocidad punta', 'Correr lo más rápido posible unos segundos.', 'Ser más rápido.', ['Velocidad máxima'], ['Esfuerzos de 20–40 m con recuperación completa'], ['Tarea y número de esfuerzos'], ['Sin GPS no se mide.'], ['Hacerlo cansado.'], ['recuperar-entre-series'], FOOT, ['haugen2019'], { classifier: ['football'] });
  f('futbol_frenada', 'futbol', 'Frenada', 'Frenar bien', 'Detenerte con control.', 'Cambiar de acción con seguridad.', ['Fuerza excéntrica'], ['Tareas de frenada'], ['Tarea realizada'], ['Sin medición.'], ['—'], ['fuerza-para-correr'], FOOT, ['lloyd2012'], { classifier: ['football'] });
  f('futbol_cambios_direccion', 'futbol', 'Cambios de dirección', 'Cambiar de dirección', 'Girar y salir rápido.', 'Moverte mejor en el campo.', ['Coordinación y fuerza'], ['Tareas con cambios planificados'], ['Tarea realizada'], ['Sin medición.'], ['—'], ['fuerza-para-correr'], FOOT, ['sheppard2006'], { classifier: ['football'] });
  f('futbol_agilidad_reactiva', 'futbol', 'Agilidad reactiva', 'Reaccionar rápido', 'Moverte en respuesta a lo que pasa.', 'Decidir y moverte a la vez.', ['Percepción y decisión'], ['Tareas con estímulo'], ['Tarea realizada'], ['Sin medición.'], ['—'], ['no-todas-al-maximo'], FOOT, ['sheppard2006'], { classifier: ['football'] });
  f('futbol_rsa', 'futbol', 'Capacidad de repetir esprints', 'Repetir esprints', 'Hacer varios esprints seguidos con poca pausa.', 'Mantener la velocidad durante el partido.', ['Recuperación entre esfuerzos'], ['Esprints repetidos con pausas cortas'], ['Tarea, RPE'], ['Sin GPS, se valora por la tarea y el RPE.'], ['—'], ['recuperar-entre-series'], { ...FOOT, min_age: 12 }, ['bishop2011'], { classifier: ['football'] });
  f('futbol_resistencia_intermitente', 'futbol', 'Resistencia intermitente', 'Aguantar el partido', 'Esfuerzos cortos repetidos con pausas.', 'Aguantar el ritmo del juego.', ['Capacidad aeróbica intermitente'], ['Partido o juegos reducidos'], ['Minutos, RPE (carga = minutos × RPE)'], ['El pulso de un partido no indica un umbral; en menores no se usan referencias de adultos.'], ['—'], ['recuperar-entre-series'], FOOT, ['foster2001', 'lloyd2012'], { classifier: ['football'] });
  f('futbol_fuerza_potencia', 'futbol', 'Fuerza y potencia específica', 'Fuerza para el fútbol', 'Fuerza aplicada a saltar, chutar y arrancar.', 'Ser más potente en el juego.', ['Potencia'], ['Sesión de fuerza específica'], ['Tarea realizada'], ['Sin medición.'], ['—'], ['fuerza-para-correr'], FOOT, ['lloyd2012', 'suchomel2016'], { classifier: ['strength', 'football'] });
  f('futbol_recuperacion', 'futbol', 'Recuperación', 'Recuperar', 'Sesión suave para recuperar tras el partido.', 'Llegar fresco al siguiente.', ['—'], ['Baja intensidad'], ['RPE bajo'], ['—'], ['Convertirla en un entrenamiento más.'], ['por-que-descarga'], FOOT, ['foster2001'], { classifier: ['recovery', 'football'], effect: 'rec' });

  // Semanal
  f('descarga', 'planificacion', 'Semana de descarga', 'Semana de descarga', 'Menos carga para asimilar lo entrenado.', 'Recuperarse y consolidar.', ['Asimilación de la carga previa'], ['Carga semanal inferior a la previa'], ['Carga prevista y realizada'], ['La mejora se valora después, no en la semana.'], ['Añadir trabajo porque «me siento bien».'], ['por-que-descarga'], { disciplines: ['run', 'trail', 'ride', 'strength', 'football'], min_age: 8, levels: ['principiante', 'intermedio', 'avanzado'] }, ['bosquet2007'], { classifier: [] });

  const byId = Object.fromEntries(S.map(x => [x.id, x]));
  const FAMILY_LABEL = { resistencia: 'Resistencia', fuerza: 'Fuerza y capacidades neuromusculares', trail: 'Trail running', ciclismo: 'Ciclismo', futbol: 'Fútbol', planificacion: 'Planificación' };
  return { CRITERIA, REFS, STIMULI: S, byId, FAMILY_LABEL };
});
