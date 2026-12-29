'use strict';
/*
 * Planificador V2 · construye el «snapshot» de un atleta real a partir de lo guardado en RunFlow.
 * Función pura: el servidor lee las tablas y se las pasa. Nada se inventa:
 *   - una lectura fallida no es historial vacío (dataStatus = 'error' y el historial queda null);
 *   - sin actividades ni entrevista, el historial queda null y el motor pregunta;
 *   - el historial sale de la mediana de 4 semanas completas, no del máximo aislado.
 */
const A = require('./public/js/planner-v2-audit.js');

const RUN = /run|trail/i;
const n = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const median = list => { const s = list.filter(v => v !== null).slice().sort((a, b) => a - b); if (!s.length) return null; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Historial de carrera de las 4 semanas completas anteriores a «start» (lunes).
function historyFromActivities(activities, start) {
  const weeks = [0, 1, 2, 3].map(i => ({ from: A.addDays(start, -7 * (i + 1)), to: A.addDays(start, -7 * i - 1), runs: [] }));
  for (const a of activities || []) {
    if (!a || !RUN.test(String(a.sport || a.type || ''))) continue;
    const date = String(a.activity_date || a.date || '').slice(0, 10);
    const w = weeks.find(x => date >= x.from && date <= x.to);
    const min = n(a.duration_sec) !== null ? n(a.duration_sec) / 60 : n(a.minutes);
    if (w && min) w.runs.push(min);
  }
  const active = weeks.filter(w => w.runs.length);
  if (!active.length) return { frequency: 0, runMin: 0, continuousMin: 0, weeks: 0, source: 'actividades' };
  // Racha de semanas seguidas con carrera, contando desde la más reciente.
  let streak = 0; for (const w of weeks) { if (w.runs.length) streak += 1; else break; }
  return {
    frequency: Math.round(median(weeks.map(w => w.runs.length))),
    runMin: Math.round(median(weeks.map(w => w.runs.reduce((s, m) => s + m, 0)))),
    // La salida larga habitual: mediana de las más largas de cada semana con carrera (no el récord).
    continuousMin: Math.round(median(active.map(w => Math.max(...w.runs)))),
    weeks: streak, source: 'actividades',
  };
}

/**
 * @param {object} input
 *   asOf, start, interview (respuestas del coach), availabilityDays (formato del motor: daysFromProfile),
 *   race (respuestas de la temporada guiada: race, race_date, race_km, race_elevation, race_descent?),
 *   otherRaces [{name,date,priority,km}], activities | null (null = no se pudo leer), workouts (últimos días),
 *   logs (manual_session_logs), followups (respuestas V2), restriction (incidencia abierta) | null
 */
function buildSnapshot(input = {}) {
  const start = input.start;
  const interview = input.interview || {};
  const dataStatus = { activities: input.activities === null ? 'error' : 'ok', availability: input.availabilityDays ? 'ok' : 'sin_configurar', race: input.race ? 'ok' : 'sin_temporada' };
  let confirmedHistory = null;
  const manual = interview.manualHistory && n(interview.manualHistory.frequency) !== null ? interview.manualHistory : null;
  if (input.activities) {
    const fromWatch = historyFromActivities(input.activities, start);
    confirmedHistory = fromWatch.frequency > 0 || !manual ? fromWatch : { ...manual, source: 'entrenador' };
    if (fromWatch.frequency === 0 && !manual && interview.walk30 === undefined) confirmedHistory = null; // ni reloj ni entrevista: no hay datos
  } else if (manual) confirmedHistory = { ...manual, source: 'entrenador' };

  const days = (input.availabilityDays || []).map(d => ({
    day: d.day, maxMin: n(d.minutes) || 0, types: Array.isArray(d.types) ? d.types.slice() : [],
    fixedGym: Boolean(d.gym), strengthMin: n(d.strength_minutes), double: Boolean(d.double), terrain: d.terrain || null,
  }));

  const race = input.race || {};
  const goal = {
    family: race.race || null, km: n(race.race_km), plus: n(race.race_elevation),
    minus: n(race.race_descent), technical: race.race_technical || (race.race && /trail/.test(race.race) ? 'media' : 'asfalto'),
    date: race.race_date || null, priority: 'A', aim: race.goal_mode === 'marca' ? 'time' : 'finish',
  };
  if (goal.family && !/trail/.test(goal.family) && goal.minus === null) goal.minus = 0; // asfalto llano: sin bajada que preguntar

  // Lo que ha pasado los últimos 7 días: salidas hechas con RPE, dolor y respuesta del día siguiente.
  const logsBy = new Map((input.logs || []).filter(l => l && l.workout_id).map(l => [String(l.workout_id), l]));
  const followBy = new Map((input.followups || []).filter(f => f && Number(f.window) === 24).map(f => [String(f.workout_id), f]));
  const doneIds = new Set([...(input.activities || []).map(a => a && a.workout_id && String(a.workout_id)).filter(Boolean), ...[...logsBy.values()].filter(l => ['completed', 'partial'].includes(l.status)).map(l => String(l.workout_id))]);
  const previous = (input.workouts || []).filter(w => w && w.workout_date < start && w.workout_date >= A.addDays(start, -7) && RUN.test(String(w.sport || ''))).map(w => {
    const f = A.sessionFacts(w);
    const log = logsBy.get(String(w.id));
    const fu = followBy.get(String(w.id));
    return {
      date: w.workout_date, sport: 'run', completed: doneIds.has(String(w.id)), runSec: f.runSec, walkSec: f.walkSec,
      rpe: log ? n(log.rpe) : null, pain: log ? n(log.pain) : null, hard: f.hard,
      followUp: fu ? { pain: n(fu.pain), alteredGait: fu.function_ok === false } : null,
    };
  });

  return {
    asOf: input.asOf, timezone: 'Europe/Madrid', start,
    athlete: {
      adult: interview.adult === undefined ? true : interview.adult, // la ficha de RunFlow es de adultos salvo que el coach diga lo contrario
      walk30: interview.walk30 ?? (confirmedHistory && confirmedHistory.frequency > 0 ? true : null),
      knownPain: input.restriction ? true : (interview.knownPain ?? null),
      otherSport: interview.otherSport || null, runningBreakYears: n(interview.runningBreakYears), firstRunner: Boolean(interview.firstRunner),
      coachedPerformance: Boolean(interview.coachedPerformance), qualityHistory: Boolean(interview.qualityHistory), habitualStrength: Boolean(interview.habitualStrength),
      trailExperience: interview.trailExperience || 'none', confirmedHistory,
    },
    goal, events: (input.otherRaces || []).filter(r => r && r.date).map(r => ({ priority: r.priority || 'B', date: r.date, km: n(r.km), plus: n(r.elevation) })),
    days, requestedStrength: n(race.strength) ?? 1, previous, signals: input.restriction ? { pain: 'increasing' } : {},
    dataStatus,
  };
}

module.exports = { buildSnapshot, historyFromActivities };
