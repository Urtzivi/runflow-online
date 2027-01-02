// RunFlow · Informes: los 25 escenarios de la «Filosofía de análisis y aprendizaje» (PR 204).
// Cada escenario comprueba el cálculo (estímulo previsto y observado, intensidad, confianza, cinco dimensiones,
// estado y regla) y el mensaje EXACTO que ve el deportista (las cuatro preguntas). Datos ficticios, sin red.
// Uso: node --test scripts/test-informes-escenarios.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../public/js/training-reports-model.js');
const S = require('../public/js/training-stimuli.js');
const { ALL_LESSONS: LESSONS } = require('../public/js/athlete-lessons.js');
const { SCENARIOS, deloadWeek, session } = require('./fixtures/informes-escenarios.cjs');

// Cálculo esperado por escenario.
const CALC = {
 "10": {
  "status": "azul",
  "rule": "interrupcion_correcta",
  "planned": "lt2",
  "observed": "lt2",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "parcial",
   "intensidad": "ok",
   "dosis": "parcial",
   "instrucciones": "ok",
   "objetivo": "adaptado"
  },
  "pill": "saber-parar"
 },
 "11": {
  "status": "azul",
  "rule": "adaptacion_correcta",
  "planned": "lt2",
  "observed": null,
  "intensity": "desconocida",
  "confidence": null,
  "dims": {
   "ejecucion": "parcial",
   "intensidad": "desconocido",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "adaptado"
  },
  "pill": "que-es-lt2"
 },
 "12": {
  "status": "verde",
  "rule": "intensidad_y_ejecucion",
  "planned": "lt2",
  "observed": "lt2",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "ok",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "que-es-lt2"
 },
 "13": {
  "status": "blanco",
  "rule": "intensidad_sin_comprobar",
  "planned": "lt2",
  "observed": null,
  "intensity": "desconocida",
  "confidence": null,
  "dims": {
   "ejecucion": "ok",
   "intensidad": "desconocido",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "desconocido"
  },
  "pill": null
 },
 "14": {
  "status": "verde",
  "rule": "completa_sin_pasarse",
  "planned": "trail_resistencia_subida",
  "observed": "trail_resistencia_subida",
  "intensity": "prevista_por_rpe",
  "confidence": "baja",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "caminar-en-subida"
 },
 "15": {
  "status": "verde",
  "rule": "intensidad_y_ejecucion",
  "planned": "bici_sweet_spot",
  "observed": "bici_sweet_spot",
  "intensity": "prevista",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "no-todas-al-maximo"
 },
 "16": {
  "status": "verde",
  "rule": "completa_sin_pasarse",
  "planned": "fuerza_general",
  "observed": "fuerza_general",
  "intensity": "prevista",
  "confidence": "baja",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "fuerza-para-correr"
 },
 "17": {
  "status": "verde",
  "rule": "completa_sin_pasarse",
  "planned": "futbol_resistencia_intermitente",
  "observed": "futbol_resistencia_intermitente",
  "intensity": "prevista",
  "confidence": "baja",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "recuperar-entre-series"
 },
 "18": {
  "status": "verde",
  "rule": "completa_sin_pasarse",
  "planned": "base_aerobica",
  "observed": "base_aerobica",
  "intensity": "prevista_por_rpe",
  "confidence": "baja",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "por-que-despacio"
 },
 "19": {
  "status": "verde",
  "rule": "completa_sin_pasarse",
  "planned": "base_aerobica",
  "observed": "base_aerobica",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "por-que-despacio"
 },
 "20": {
  "status": "rojo",
  "rule": "intensidad_fuera",
  "planned": "lt2",
  "observed": null,
  "intensity": "superior",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "no",
   "dosis": "no",
   "instrucciones": "ok",
   "objetivo": "no"
  },
  "pill": "que-es-lt2"
 },
 "21": {
  "status": "azul",
  "rule": "adaptacion_correcta",
  "planned": "lt2",
  "observed": "lt2",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "parcial",
   "intensidad": "ok",
   "dosis": "parcial",
   "instrucciones": "ok",
   "objetivo": "adaptado"
  },
  "pill": "que-es-lt2"
 },
 "22": {
  "status": "blanco",
  "rule": "datos_contradictorios",
  "planned": "base_aerobica",
  "observed": null,
  "intensity": "prevista",
  "confidence": "baja",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "desconocido",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "desconocido"
  },
  "pill": null
 },
 "23": {
  "status": "verde",
  "rule": "intensidad_y_ejecucion",
  "planned": "lt2",
  "observed": "lt2",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "ok",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "que-es-lt2"
 },
 "25": {
  "status": "blanco",
  "rule": "sin_datos",
  "planned": "lt2",
  "observed": null,
  "intensity": "desconocida",
  "confidence": null,
  "dims": {
   "ejecucion": "desconocido",
   "intensidad": "desconocido",
   "dosis": "desconocido",
   "instrucciones": "desconocido",
   "objetivo": "desconocido"
  },
  "pill": null
 },
 "01": {
  "status": "verde",
  "rule": "intensidad_y_ejecucion",
  "planned": "lt1",
  "observed": "lt1",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "ok",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "que-es-lt1"
 },
 "02": {
  "status": "rojo",
  "rule": "estimulo_diferente",
  "planned": "lt1",
  "observed": "lt2",
  "intensity": "superior",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "no",
   "dosis": "no",
   "instrucciones": "ok",
   "objetivo": "no"
  },
  "pill": "por-que-despacio"
 },
 "03": {
  "status": "rojo",
  "rule": "intensidad_fuera",
  "planned": "lt1",
  "observed": null,
  "intensity": "superior",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "no",
   "dosis": "no",
   "instrucciones": "ok",
   "objetivo": "no"
  },
  "pill": "por-que-despacio"
 },
 "04": {
  "status": "rojo",
  "rule": "intensidad_fuera",
  "planned": "lt2",
  "observed": null,
  "intensity": "inferior",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "no",
   "dosis": "no",
   "instrucciones": "ok",
   "objetivo": "no"
  },
  "pill": "que-es-lt2"
 },
 "05": {
  "status": "verde",
  "rule": "intensidad_y_ejecucion",
  "planned": "vo2max",
  "observed": "vo2max",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "ok",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "lt2-o-vo2"
 },
 "06": {
  "status": "rojo",
  "rule": "poco_trabajo_en_intensidad",
  "planned": "vo2max",
  "observed": "vo2max",
  "intensity": "mixta",
  "confidence": "baja",
  "dims": {
   "ejecucion": "parcial",
   "intensidad": "parcial",
   "dosis": "parcial",
   "instrucciones": "desconocido",
   "objetivo": "no"
  },
  "pill": "no-todas-al-maximo"
 },
 "07": {
  "status": "verde",
  "rule": "intensidad_y_ejecucion",
  "planned": "vo2max",
  "observed": "vo2max",
  "intensity": "prevista",
  "confidence": "alta",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "ok",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "lt2-o-vo2"
 },
 "08": {
  "status": "rojo",
  "rule": "techo_superado",
  "planned": "recuperacion_activa",
  "observed": null,
  "intensity": "superior",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "no",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "no"
  },
  "pill": "por-que-despacio"
 },
 "09": {
  "status": "verde",
  "rule": "completa_sin_pasarse",
  "planned": "base_aerobica",
  "observed": "base_aerobica",
  "intensity": "prevista",
  "confidence": "media",
  "dims": {
   "ejecucion": "ok",
   "intensidad": "ok",
   "dosis": "desconocido",
   "instrucciones": "ok",
   "objetivo": "ok"
  },
  "pill": "deriva-cardiaca"
 }
};

// Mensaje exacto para el deportista: ¿Qué queríamos? ¿Qué hemos trabajado? ¿Lo hemos conseguido? ¿Qué aprendo?
const MSG = {
 "10": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Hiciste una de tres series y paraste. La serie que hiciste quedó dentro de la intensidad prevista.",
  "conseguido": "Adaptación o interrupción correcta. Parar era lo indicado. No hay que recuperar lo que faltó.",
  "aprender": "Saber parar a tiempo también es entrenar bien."
 },
 "11": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Hiciste la alternativa autorizada en lugar de la sesión original.",
  "conseguido": "Adaptación o interrupción correcta. Cambiar a la alternativa autorizada era una opción válida y la cumpliste.",
  "aprender": "Adaptar la sesión con la alternativa prevista protege la semana."
 },
 "12": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Las tres series quedaron dentro de la intensidad prevista. No había pulso: lo hemos leído con el ritmo de cada serie.",
  "conseguido": "Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "13": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "No tenemos datos suficientes para saber qué intensidad trabajaste (falta: ritmo comparable por serie y una referencia individual válida (LT2)).",
  "conseguido": "Información insuficiente. Sin datos de intensidad no podemos comprobarlo.",
  "aprender": "Cuantos más datos registres (reloj, esfuerzo y sensaciones), mejor podremos leer tus sesiones. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "14": {
  "queriamos": "Aguantar subiendo. Subir de forma continua y controlada.",
  "trabajado": "Con tanto desnivel el ritmo no sirve para saber la intensidad. Nos fijamos en el esfuerzo que anotaste.",
  "conseguido": "Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.",
  "aprender": "En subida, caminar a tiempo puede ser la forma más eficaz de avanzar."
 },
 "15": {
  "queriamos": "Sweet spot. Un poco por debajo de tu umbral de potencia.",
  "trabajado": "La potencia de trabajo fue el 91 % de tu FTP: dentro de la franja de sweet spot.",
  "conseguido": "Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "16": {
  "queriamos": "Fuerza general. Ejercicios básicos para ser más fuerte y resistente.",
  "trabajado": "Hiciste la sesión de fuerza. En fuerza el pulso alto es normal y no indica el estímulo: lo definen el ejercicio, la carga y la técnica.",
  "conseguido": "Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.",
  "aprender": "La fuerza te ayuda a correr mejor y a lesionarte menos, aunque el reloj no lo muestre el mismo día."
 },
 "17": {
  "queriamos": "Aguantar el partido. Esfuerzos cortos repetidos con pausas.",
  "trabajado": "Hiciste la sesión con esfuerzos intermitentes. Aquí no usamos umbrales de carrera: contamos los minutos y cómo lo notaste.",
  "conseguido": "Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora."
 },
 "18": {
  "queriamos": "Base aeróbica. Correr cómodo, pudiendo hablar.",
  "trabajado": "Lo hiciste con el esfuerzo previsto, según tu valoración.",
  "conseguido": "Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista. Lo decimos con pocos datos: tómalo con prudencia.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora."
 },
 "19": {
  "queriamos": "Base aeróbica. Correr cómodo, pudiendo hablar. Además: rectas rápidas.",
  "trabajado": "Rodaste dentro de lo previsto, por debajo de tu primer umbral. También hiciste las rectas: un estímulo corto de velocidad.",
  "conseguido": "Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora."
 },
 "20": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Fuiste más rápido de lo previsto. Con estos datos solo podemos decir que la intensidad fue mayor, no qué otro estímulo trabajaste.",
  "conseguido": "Objetivo no conseguido. El trabajo no quedó en la intensidad buscada. Completar la sesión no basta si la intensidad no fue la buscada.",
  "aprender": "Más intenso no es mejor: cada sesión busca un estímulo concreto. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "21": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Hiciste la alternativa autorizada: dos de tres series. Las dos series que hiciste quedaron dentro de la intensidad prevista.",
  "conseguido": "Adaptación o interrupción correcta. Cambiar a la alternativa autorizada era una opción válida y la cumpliste.",
  "aprender": "Adaptar la sesión con la alternativa prevista protege la semana."
 },
 "22": {
  "queriamos": "Base aeróbica. Correr cómodo, pudiendo hablar.",
  "trabajado": "Los datos no cuadran entre sí. El ritmo fue más lento que tu LT1, pero el pulso medio (162 ppm) superó el de esa referencia (150 ppm). Por eso no sacamos conclusiones sobre la intensidad.",
  "conseguido": "Información insuficiente. Los datos se contradicen y no permiten saberlo.",
  "aprender": "Si el ritmo y tus sensaciones no coinciden, anótalo: tu entrenador lo tendrá en cuenta."
 },
 "23": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Las tres series quedaron dentro de la intensidad prevista. Frente a la sesión del 10 nov parece mejor, pero las condiciones fueron distintas (temperatura 24 °C frente a 8 °C): no es una mejora comprobada.",
  "conseguido": "Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "25": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "No tenemos datos suficientes para saber qué intensidad trabajaste (falta: valoración del esfuerzo (RPE) y actividad del reloj).",
  "conseguido": "Información insuficiente. Todavía no hay actividad ni valoración.",
  "aprender": "Cuantos más datos registres (reloj, esfuerzo y sensaciones), mejor podremos leer tus sesiones. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "01": {
  "queriamos": "Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.",
  "trabajado": "Las tres series quedaron dentro de la intensidad prevista.",
  "conseguido": "Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "02": {
  "queriamos": "Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.",
  "trabajado": "Fuiste más rápido de lo previsto. Todas las series quedaron en tu zona de LT2: el estímulo se pareció más al de tu segundo umbral que al que buscábamos.",
  "conseguido": "Objetivo no conseguido. El trabajo se hizo, pero en otra intensidad: el estímulo fue distinto del buscado. Completar la sesión no basta si la intensidad no fue la buscada.",
  "aprender": "En una sesión de primer umbral, ir más rápido no suma más: cambia el estímulo y añade fatiga. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "03": {
  "queriamos": "Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.",
  "trabajado": "Fuiste más rápido de lo previsto. Con estos datos solo podemos decir que la intensidad fue mayor, no qué otro estímulo trabajaste.",
  "conseguido": "Objetivo no conseguido. El trabajo no quedó en la intensidad buscada. Completar la sesión no basta si la intensidad no fue la buscada.",
  "aprender": "En una sesión de primer umbral, ir más rápido no suma más: cambia el estímulo y añade fatiga. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "04": {
  "queriamos": "Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.",
  "trabajado": "Fuiste más despacio de lo previsto: la intensidad fue menor que la buscada.",
  "conseguido": "Objetivo no conseguido. El trabajo no quedó en la intensidad buscada. Completar la sesión no basta si la intensidad no fue la buscada.",
  "aprender": "Si el ritmo previsto se te hace muy difícil, coméntalo: quizá tu referencia necesite una revisión. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "05": {
  "queriamos": "Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.",
  "trabajado": "Las seis series quedaron dentro de la intensidad prevista.",
  "conseguido": "Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "06": {
  "queriamos": "Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.",
  "trabajado": "Dos de tres series quedaron dentro de la intensidad prevista; la 3.ª fue más lenta. Hiciste tres de seis series y el ritmo fue cayendo serie a serie.",
  "conseguido": "Objetivo no conseguido. Solo una parte pequeña del trabajo previsto quedó en la intensidad buscada.",
  "aprender": "Empezar un poco más controlado ayuda a mantener el ritmo hasta la última serie. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "07": {
  "queriamos": "Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.",
  "trabajado": "Las diez series quedaron dentro de la intensidad prevista. En series tan cortas el pulso no llega a subir: no lo usamos para juzgarlas.",
  "conseguido": "Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.",
  "aprender": "Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales."
 },
 "08": {
  "queriamos": "Recuperar moviéndote. Un esfuerzo muy suave para ayudar al cuerpo a recuperarse.",
  "trabajado": "Fuiste más rápido de lo previsto para este día: la intensidad fue mayor que la buscada.",
  "conseguido": "Objetivo no conseguido. La sesión pedía ir suave y la intensidad fue mayor.",
  "aprender": "En los días suaves, ir más rápido no suma más: cambia el estímulo y añade fatiga."
 },
 "09": {
  "queriamos": "Base aeróbica. Correr cómodo, pudiendo hablar. Además: aguantar bien al final.",
  "trabajado": "Rodaste dentro de lo previsto, por debajo de tu primer umbral. Al final el pulso subió aunque el ritmo se mantuvo (deriva cardiaca del 7,4 %).",
  "conseguido": "Objetivo conseguido. Hiciste la sesión sin pasarte de la intensidad prevista.",
  "aprender": "En las tiradas largas, beber y empezar tranquilo ayuda a que el pulso no se dispare al final."
 }
};

const byId = Object.fromEntries(SCENARIOS.map(([id, name, f]) => [id, { name, f }]));
const FORBIDDEN = R.FORBIDDEN_SESSION;

for (const [id, name, f] of SCENARIOS) {
  test(`${id} · ${name}`, () => {
    const r = R.buildSessionReport(f());
    const a = r.coach_annex, v = r.athlete_view;
    const got = { status: v.status.code, rule: a.compliance.rule, planned: a.stimulus.planned.main, observed: a.stimulus.observed.main, intensity: a.stimulus.observed.intensity, confidence: a.stimulus.observed.confidence, dims: Object.fromEntries(Object.entries(a.compliance.dimensions).map(([k, x]) => [k, x.state])), pill: v.pill ? v.pill.id : null };
    assert.deepEqual(got, CALC[id]);
    assert.deepEqual(v.questions.map(q => q.id), ['queriamos', 'trabajado', 'conseguido', 'aprender']);
    assert.deepEqual(Object.fromEntries(v.questions.map(q => [q.id, q.a])), MSG[id]);
    assert.equal(v.status.emoji, R.STATUS[v.status.code].emoji);
    // El texto del deportista nunca atribuye una mejora fisiológica a una sola sesión.
    const all = R.athleteTexts(R.athleteView(r));
    for (const re of FORBIDDEN) assert.doesNotMatch(all, re);
    // La vista del deportista no lleva el anexo técnico.
    assert.equal(R.athleteView(r).coach_annex, undefined);
    assert.equal(a.compliance.validated, false);
  });
}

// ---------- Reglas transversales ----------
test('02 y 03 · con banda aprobada de otro umbral se nombra el estímulo; sin ella solo se dice que la intensidad fue distinta', () => {
  const b = R.buildSessionReport(byId['02'].f()), c = R.buildSessionReport(byId['03'].f());
  assert.equal(b.coach_annex.stimulus.observed.main, 'lt2');
  assert.ok(b.coach_annex.stimulus.observed.evidence.some(e => /zona aprobada que contiene LT2/.test(e)));
  assert.equal(c.coach_annex.stimulus.observed.main, null);
  assert.doesNotMatch(c.athlete_view.questions[1].a, /LT2|segundo umbral/);
});
test('No se infiere LT2 solo por superar LT1 ni VO₂máx por un pulso alto', () => {
  const r = R.buildSessionReport(byId['08'].f()); // regenerativo rápido, pulso 158
  assert.equal(r.coach_annex.stimulus.observed.main, null);
  const s16 = R.buildSessionReport(byId['16'].f()); // fuerza con pulso alto
  assert.equal(s16.coach_annex.stimulus.observed.main, 'fuerza_general');
  assert.ok(s16.coach_annex.stimulus.observed.evidence.some(e => /pulso no se usa/.test(e)));
});
test('FTP no se confunde con LT2: la bici se juzga en % de su FTP y no usa referencias de carrera', () => {
  const r = R.buildSessionReport(byId['15'].f());
  assert.ok(r.coach_annex.stimulus.observed.evidence.some(e => /91 % de tu FTP/.test(e)));
  assert.doesNotMatch(r.athlete_view.questions.map(q => q.a).join(' '), /LT2|LT1/);
});
test('Completar la sesión no basta (20) y una sesión parcial puede cumplir lo indicado (21)', () => {
  const a = R.buildSessionReport(byId['20'].f()), b = R.buildSessionReport(byId['21'].f());
  assert.equal(a.coach_annex.compliance.dimensions.ejecucion.state, 'ok');
  assert.equal(a.athlete_view.status.code, 'rojo');
  assert.equal(b.coach_annex.compliance.dimensions.ejecucion.state, 'parcial');
  assert.equal(b.athlete_view.status.code, 'azul');
});
test('Más intenso no es automáticamente mejor: el mismo trabajo más rápido no mejora el estado', () => {
  const ok = R.buildSessionReport(byId['01'].f()), fast = R.buildSessionReport(byId['03'].f());
  assert.equal(ok.athlete_view.status.code, 'verde');
  assert.equal(fast.athlete_view.status.code, 'rojo');
});
test('Sin porcentajes arbitrarios: el mínimo de series dentro para 🟠 es configurable y está documentado', () => {
  assert.equal(S.CRITERIA.partial_min_inside_share, 0.5);
  const six = session({ title: 'Series VO2máx', meta: { stimulus: 'vo2max' }, reps: [{ p: 232, d: 180 }, { p: 232, d: 180 }, { p: 232, d: 180 }, { p: 240, d: 180 }, { p: 240, d: 180 }, { p: 240, d: 180 }], range: { min: 228, max: 236 }, log: { status: 'completed', actual_duration_min: 45, rpe: 8 }, rpe_target: '8-9' });
  assert.equal(R.buildSessionReport(six).athlete_view.status.code, 'naranja'); // 3 de 6 dentro = 50 %
});
test('Frases prohibidas: el detector reconoce las mejoras atribuidas a una sola sesión', () => {
  for (const t of ['Hoy has mejorado tu VO₂ máx. un 2 %', 'Hoy has aumentado tu LT1', 'Has ganado un 5 % de resistencia', 'Has mejorado tu economía de carrera']) assert.ok(FORBIDDEN.some(re => re.test(t)), t);
});

// ---------- Píldoras y memoria de lo aprendido ----------
test('Píldora: no se repite la reciente, sube de nivel con lo visto y lo aprendido, y no es obligatoria', () => {
  const base = byId['09'].f();
  const first = R.buildSessionReport(base).athlete_view.pill;
  assert.equal(first.id, 'deriva-cardiaca'); assert.equal(first.level, 1);
  const again = R.buildSessionReport({ ...base, learning: { seen: { 'deriva-cardiaca': 1 } } }).athlete_view.pill;
  assert.equal(again.level, 2);
  const done = R.buildSessionReport({ ...base, learning: { done: ['deriva-cardiaca'], seen: { 'deriva-cardiaca': 2 } } }).athlete_view.pill;
  assert.equal(done.level, 3);
  assert.notEqual(done.text, first.text);
  const recent = R.buildSessionReport({ ...base, learning: { recent: ['deriva-cardiaca'] } }).athlete_view.pill;
  assert.notEqual(recent && recent.id, 'deriva-cardiaca');
  // La píldora no cambia el estado ni el cumplimiento.
  assert.equal(R.buildSessionReport({ ...base, learning: { recent: ['deriva-cardiaca', 'por-que-despacio', 'que-es-lt1'] } }).athlete_view.status.code, 'verde');
});
test('Las píldoras existen en «Aprender» con tres niveles, pregunta y explicación', () => {
  const ids = ['que-es-lt1', 'que-es-lt2', 'por-que-despacio', 'no-todas-al-maximo', 'deriva-cardiaca', 'recuperar-entre-series', 'lt2-o-vo2', 'fuerza-para-correr', 'por-que-descarga', 'caminar-en-subida', 'saber-parar'];
  for (const id of ids) {
    const l = LESSONS.find(x => x.id === id);
    assert.ok(l, id); assert.equal(l.when, 'report'); assert.equal(l.levels.length, 3);
    assert.ok(l.q && l.options.length >= 2 && Number.isInteger(l.correct) && l.why);
  }
});

// ---------- Catálogo de estímulos ----------
test('Catálogo: todos los estímulos pedidos, con ficha completa y referencias verificables', () => {
  const need = ['recuperacion_activa', 'base_aerobica', 'lt1', 'entre_umbrales', 'tempo', 'lt2', 'vo2max', 'capacidad_anaerobica', 'potencia_anaerobica', 'durabilidad', 'economia_carrera',
    'fuerza_general', 'fuerza_maxima', 'fuerza_resistencia', 'fuerza_explosiva', 'potencia', 'pliometria', 'velocidad_neuromuscular', 'estabilidad_control_motor', 'preventivo_estructural',
    'trail_resistencia_subida', 'trail_potencia_subida', 'trail_fuerza_subida', 'trail_excentrica_bajada', 'trail_tecnica_subida', 'trail_tecnica_bajada', 'trail_marcha_pendiente', 'trail_durabilidad',
    'bici_resistencia', 'bici_tempo', 'bici_sweet_spot', 'bici_umbral', 'bici_potencia_aerobica', 'bici_anaerobica', 'bici_cadencia', 'bici_fuerza_especifica',
    'futbol_aceleracion', 'futbol_velocidad_maxima', 'futbol_frenada', 'futbol_cambios_direccion', 'futbol_agilidad_reactiva', 'futbol_rsa', 'futbol_resistencia_intermitente', 'futbol_fuerza_potencia', 'futbol_recuperacion'];
  const lessonIds = new Set(LESSONS.map(l => l.id));
  for (const id of need) {
    const c = S.byId[id];
    assert.ok(c, id);
    for (const k of ['technical', 'athlete', 'simple', 'purpose']) assert.ok(c[k] && c[k].length > 3, `${id}.${k}`);
    for (const k of ['adaptations', 'indicators', 'evidence', 'limits', 'errors', 'lessons', 'refs']) assert.ok(Array.isArray(c[k]) && c[k].length, `${id}.${k}`);
    for (const r of c.refs) assert.ok(S.REFS[r], `${id} → ${r}`);
    for (const l of c.lessons) assert.ok(lessonIds.has(l), `${id} → lección ${l}`);
    assert.ok(c.applies && Array.isArray(c.applies.disciplines));
  }
  // Identificadores estables y únicos.
  assert.equal(new Set(S.STIMULI.map(x => x.id)).size, S.STIMULI.length);
});

// ---------- Semana y mes: «¿Qué hemos trabajado?» ----------
test('24 · Semana de descarga bien hecha', () => {
  const r = R.buildWeekReport(deloadWeek());
  const v = r.athlete_view;
  assert.equal(v.kicker, 'Semana de descarga');
  assert.deepEqual(v.status, { code: 'verde', emoji: '🟢', label: 'Descarga bien hecha' });
  assert.equal(v.idea, 'Bajar la carga a propósito es parte del plan: el cuerpo asimila el trabajo de las semanas anteriores.');
  assert.equal(v.worked.title, '¿Qué hemos trabajado?');
  assert.deepEqual(v.worked.rows.map(x => [x.label, x.value, x.note]), [
    ['Base y recuperación', '3 de 3 sesiones', '2 h 20 min de sesión (no es tiempo en zona)'],
    ['Fuerza', '1 de 1 sesión', '30 min de sesión (no es tiempo en zona)'],
    ['Además: rectas rápidas', '1 vez', 'Dentro de sesiones ya contadas arriba'],
  ]);
  assert.match(v.worked.text, /^Semana de descarga: 170 min frente a 260 la semana anterior \(35 % menos; previsto 35 % menos\)\./);
  assert.equal(v.pill.id, 'por-que-descarga');
});
test('Semana: cada sesión cuenta una vez (sin sumar categorías solapadas) y las desviaciones se explican', () => {
  const inp = deloadWeek();
  inp.week.week_type = 'carga'; inp.week.phase = 'desarrollo';
  inp.week.workouts[0].blocks[1] = { type: 'runflow_meta', threshold_link: 'LT1' }; inp.week.workouts[0].title = 'Bloques en LT1';
  inp.session_reports = { w14: { stimulus: { planned: { main: 'lt1' }, observed: { main: 'lt2', intensity: 'superior' } }, status: 'rojo' } };
  const r = R.buildWeekReport(inp);
  const wk = r.coach_annex.worked;
  const counted = wk.rows.filter(x => x.group).reduce((s, x) => s + x.planned, 0);
  assert.equal(counted, 4);
  assert.deepEqual(r.athlete_view.worked.deviations, ['Lunes: Bloques en LT1 buscaba tu primer umbral y se pareció más a tu segundo umbral.']);
  assert.equal(r.athlete_view.status, undefined);
  assert.match(r.athlete_view.worked.text, /analizado en 1 de 4 sesiones/);
});
test('Mes: «¿Qué hemos trabajado?» por disciplina y sin tiempo en zona inventado', () => {
  const wk = deloadWeek().week.workouts;
  const ride = { ...wk[0], id: 'wr', sport: 'Ride', title: 'Bici sweet spot', blocks: [{ type: 'central' }, { type: 'runflow_meta', stimulus: 'bici_sweet_spot' }] };
  const r = R.buildMonthReport({ athlete: { id: 'x' }, month: '2026-12', discipline: 'run', observations: [], efficiency: [], estimates: [], workouts: [...wk, ride], today: '2027-01-02', cutoff: '2027-01-02T00:00:00Z' });
  const rows = r.athlete_view.worked.rows.map(x => x.label);
  assert.ok(rows.includes('Base y recuperación') && rows.includes('Fuerza'));
  assert.ok(!rows.some(x => /Hacia tu segundo umbral/.test(x))); // la bici va en su propio informe
  assert.match(r.athlete_view.worked.text, /no es tiempo en zona/);
  const z = R.buildMonthReport({ athlete: { id: 'x' }, month: '2026-12', discipline: 'run', observations: [], efficiency: [], estimates: [], workouts: wk, zone_minutes: { aer: 310, thr: 22 }, today: '2027-01-02', cutoff: '2027-01-02T00:00:00Z' });
  assert.ok(z.athlete_view.worked.rows.some(x => x.label === 'Aeróbico (medido)' && x.value === '310 min'));
});
