#!/usr/bin/env node
// RunFlow v1.1 · P0 · batería de simulación con perfiles SINTÉTICOS (sin red, Supabase simulado en memoria).
// 10 perfiles × 8 semanas consecutivas. Cada semana: el motor de plan propone la semana (como hoy, sin Decision
// Engine: get_week_plan_base con su consejo subir/mantener/bajar) y v1.1 decide en sombra sobre los mismos datos.
// La ejecución de la semana revisada se genera con variaciones de cumplimiento, recuperación, molestias y
// disponibilidad. Nada sale de este proceso salvo el informe (JSON y Markdown).
// Uso: node scripts/sim-synthetic-p0.cjs <carpeta-salida>
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../public/js/running-guided-plan.js');
const { makeDb } = require('./fake-postgrest.cjs');
const planner = require('../assistant-planner.js');
const service = require('../decision-service.js');
const restrictionsLib = require('../coach-restrictions.js');
const DE = require('../decision-engine.js');
// Contrafactual: «sin restricciones» confirmado por el entrenador (hoy la ficha no tiene forma de registrarlo).
const COUNTERFACTUAL = process.env.SIM_RESTRICTIONS_CONFIRMED_NONE === '1';
// SIM_RESPECT_BLOCKS=1: un plan que el verificador bloquea NO se ejecuta (queda pendiente de revisión); el deportista repite
// la última semana aceptada. Por defecto (0) se ejecuta deliberadamente el plan del motor antiguo aunque esté bloqueado,
// y se marca como «no aceptado».
const RESPECT = process.env.SIM_RESPECT_BLOCKS === '1';
// Con la corrección 6, el entrenador puede dejar constancia de «sin restricciones»: en este modo lo hace al empezar (perfiles sin restricción).

const OUT = process.argv[2] || '/tmp/sim-synthetic';
const START = '2027-01-04'; // lunes de la semana objetivo 1
const COACH = 'coach-sim';
const add = P.addDays;
const D = (types, max, extra = {}) => ({ can_train: true, activity_types: types, max_minutes: max, ...extra });
const OFF = { can_train: false, activity_types: ['unavailable'] };
const avail = map => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: d, ...(map[d] || OFF) })) });

// Variaciones por semana (semana revisada antes de cada semana objetivo k=1..8; k=1 revisa la última semana previa).
const N = { compliance: 1, rpe: 0, pain: 0, sleep: 0, hrv: 0, rhr: 0 };
const STANDARD = [N, N, { ...N, compliance: 0.6 }, { ...N, rpe: 2 }, { ...N, pain: 3, area: 'rodilla' }, { ...N, loseDay: true }, { ...N, sleep: -1.2, hrv: -0.2, rhr: 7 }, N];

// P11 · escenarios independientes del debut (misma ficha: clases L y X 60 min 18:00, carrera M, J y S, cero minutos previos).
// exec: 'partial' (5 min de cada salida), 'long' (60 min o el doble), 'noDuration' (actividad sin duración), 'unlinked' (salida sin vincular, al día siguiente).
function p11Scenarios() {
  const base = { race: '10K', level: 'nuevo', weeksToRace: 26, objective: '10K en seis meses', experience: 'ninguna',
    availability: avail({ 1: D(['gym'], 60, { strength_minutes: 60, strength_start: '18:00' }), 2: D(['run'], 45), 3: D(['gym'], 60, { strength_minutes: 60, strength_start: '18:00' }), 4: D(['run'], 45), 6: D(['run'], 50) }),
    habit: { strength: [[1, 60], [3, 60]] }, guided: [1, 3] };
  const w = (over, weeks) => Array.from({ length: 8 }, (_, i) => (weeks.includes(i + 1) ? { ...N, ...over } : N));
  const list = [
    ['01', 'cumplimiento perfecto', Array(8).fill(N)],
    ['02', 'cumplimiento irregular', [N, { ...N, compliance: 0.67 }, N, { ...N, compliance: 0.33 }, N, { ...N, compliance: 0.67 }, N, N]],
    ['03', 'aparece dolor', [N, N, { ...N, pain: 3, area: 'rodilla' }, { ...N, pain: 4, area: 'rodilla' }, { ...N, pain: 2, area: 'rodilla' }, { ...N, pain: 1, area: 'rodilla' }, N, N]],
    ['04', 'recuperación insuficiente', w({ sleep: -1.3, hrv: -0.22, rhr: 8 }, [2, 3, 4])],
    ['05', 'pierde un día disponible', [N, N, { ...N, loseDay: true }, N, N, N, N, N]],
    ['06', 'actividades parciales', w({ exec: 'partial' }, [2, 3, 4])],
    ['07', 'actividades más largas', w({ exec: 'long' }, [2, 3, 4])],
    ['08', 'actividades sin duración', w({ exec: 'noDuration' }, [2, 3])],
    ['09', 'actividades sin vincular', w({ exec: 'unlinked' }, [2, 3])],
    ['10', 'combinación (irregular + parcial + dolor)', [N, { ...N, compliance: 0.67, exec: 'partial' }, { ...N, pain: 3, area: 'gemelo', exec: 'long' }, { ...N, compliance: 0.67 }, N, { ...N, exec: 'unlinked' }, N, N]],
  ];
  return list.map(([k, name, scen]) => ({ ...base, key: `P11-${k}`, name: `Debut · ${name}`, scen }));
}

const PROFILES = [
  { key: 'P01', name: 'Principiante con 45 min/semana · 10K en 6 meses', race: '10K', level: 'nuevo', weeksToRace: 26, objective: '10K en seis meses', experience: 'ninguna',
    availability: avail({ 2: D(['run'], 40), 4: D(['run'], 40), 6: D(['run'], 50) }), habit: { run: [[2, 20], [6, 25]] }, scen: STANDARD },
  { key: 'P02', name: 'Corredor popular 10K · 3 días', race: '10K', level: 'regular', weeksToRace: 12, objective: '10K', experience: 'regular',
    availability: avail({ 2: D(['run'], 60), 4: D(['run'], 60), 7: D(['run'], 90) }), habit: { run: [[2, 45], [4, 45], [7, 70]] }, scen: STANDARD },
  { key: 'P03', name: 'Avanzado · media maratón', race: 'media', level: 'experto', weeksToRace: 14, objective: 'Media maratón', experience: 'avanzada',
    availability: avail({ 1: D(['run'], 60), 2: D(['run'], 75), 4: D(['run'], 75), 5: D(['run'], 50), 7: D(['run'], 120) }), habit: { run: [[1, 45], [2, 60], [4, 60], [5, 40], [7, 100]] }, scen: STANDARD },
  { key: 'P04', name: 'Maratoniano experimentado', race: 'maraton', level: 'experto', weeksToRace: 16, objective: 'Maratón', experience: 'experta',
    availability: avail({ 1: D(['run'], 60), 2: D(['run'], 90), 3: D(['run'], 60), 4: D(['run'], 90), 5: D(['run'], 60), 7: D(['run'], 180) }), habit: { run: [[1, 50], [2, 70], [3, 50], [4, 70], [5, 45], [7, 140]] }, scen: STANDARD },
  { key: 'P05', name: 'Trail 25 km / 1.500 m+', race: 'trail_corto', level: 'regular', weeksToRace: 14, objective: 'Trail 25 km 1500 m+', experience: 'regular',
    availability: avail({ 2: D(['run'], 60), 4: D(['run'], 60), 6: D(['trail'], 150), 7: D(['run'], 60) }), habit: { run: [[2, 50], [4, 50], [7, 45]], trail: [[6, 110]] }, scen: STANDARD },
  { key: 'P06', name: 'Ultratrail 65 km', race: 'trail_largo', level: 'experto', weeksToRace: 20, objective: 'Ultratrail 65 km', experience: 'experta',
    availability: avail({ 1: D(['run'], 60), 2: D(['run'], 75), 4: D(['run'], 75), 6: D(['trail'], 240), 7: D(['trail'], 150) }), habit: { run: [[1, 45], [2, 60], [4, 60]], trail: [[6, 200], [7, 120]] }, scen: STANDARD },
  { key: 'P07', name: 'Ciclista de fondo', race: null, level: 'experto', objective: 'Marcha cicloturista de fondo', experience: 'experta',
    availability: avail({ 2: D(['bike'], 90), 4: D(['bike'], 90), 6: D(['bike'], 300), 7: D(['bike'], 180) }), habit: { bike: [[2, 75], [4, 75], [6, 240], [7, 150]] }, scen: STANDARD },
  { key: 'P08', name: 'Carrera + bici + fuerza dirigida', race: '10K', level: 'regular', weeksToRace: 16, objective: '10K', experience: 'regular',
    availability: avail({ 1: D(['gym'], 60, { strength_minutes: 60 }), 2: D(['run'], 60), 3: D(['gym'], 60, { strength_minutes: 60 }), 4: D(['run'], 60), 6: D(['bike'], 120), 7: D(['run'], 90) }),
    habit: { run: [[2, 45], [4, 45], [7, 70]], bike: [[6, 100]], strength: [[1, 60], [3, 60]] }, guided: [1, 3], scen: STANDARD },
  { key: 'P09', name: 'Fatiga acumulada y mala recuperación', race: 'media', level: 'regular', weeksToRace: 14, objective: 'Media maratón', experience: 'regular',
    availability: avail({ 2: D(['run'], 60), 4: D(['run'], 60), 5: D(['run'], 45), 7: D(['run'], 110) }), habit: { run: [[2, 50], [4, 50], [5, 35], [7, 95]] },
    scen: [{ ...N, rpe: 2, sleep: -1.3, hrv: -0.22, rhr: 8 }, { ...N, rpe: 2, sleep: -1.5, hrv: -0.25, rhr: 9, compliance: 0.75 }, { ...N, rpe: 3, sleep: -1.4, hrv: -0.25, rhr: 8, pain: 2, area: 'gemelo' }, { ...N, rpe: 1, sleep: -0.8, hrv: -0.12, rhr: 5 }, { ...N, sleep: -0.3, hrv: -0.05, rhr: 2 }, N, N, N] },
  // Debut desde cero (permanente, auditoría 2): cero minutos de carrera previos, 10K en seis meses, clases dirigidas lunes y miércoles 60 min a las 18:00.
  { key: 'P11', name: 'Debut desde cero · 10K en 6 meses · clases L y X', race: '10K', level: 'nuevo', weeksToRace: 26, objective: '10K en seis meses', experience: 'ninguna',
    availability: avail({ 1: D(['gym'], 60, { strength_minutes: 60, strength_start: '18:00' }), 2: D(['run'], 45), 3: D(['gym'], 60, { strength_minutes: 60, strength_start: '18:00' }), 4: D(['run'], 45), 6: D(['run'], 50) }),
    habit: { strength: [[1, 60], [3, 60]] }, guided: [1, 3], scen: STANDARD },
  ...p11Scenarios(),
  { key: 'P10', name: 'Vuelta tras lesión', race: '10K', level: 'regular', weeksToRace: 18, objective: '10K', experience: 'regular',
    availability: avail({ 2: D(['run'], 50), 4: D(['run'], 50), 7: D(['run'], 70) }), habit: { run: [[2, 40], [4, 40], [7, 60]] }, gapWeeks: 4, restriction: true,
    scen: [{ ...N, pain: 3, area: 'tendón de Aquiles' }, { ...N, pain: 2, area: 'tendón de Aquiles' }, { ...N, pain: 2, area: 'tendón de Aquiles' }, { ...N, pain: 1, area: 'tendón de Aquiles', releaseRestriction: true }, N, { ...N, pain: 3, area: 'tendón de Aquiles' }, { ...N, pain: 1, area: 'tendón de Aquiles' }, N] },
];

const sportOf = k => ({ run: 'Run', trail: 'TrailRun', bike: 'Ride', strength: 'WeightTraining' }[k]);
let seq = 0;
const id = p => `${p}-${(++seq).toString(16).padStart(6, '0')}`;

function seed(pr) {
  const A = `00000000-0000-4000-8000-${pr.key.replace('P', '').padStart(12, '0')}`;
  const t = {
    workout_templates: [], coach_athletes: [{ coach_user_id: COACH, athlete_id: A }],
    athletes: [{ id: A, display_name: `${pr.key} (sintético)`, intervals_status: 'connected', lifecycle_status: 'active' }],
    athlete_profiles: [{ athlete_id: A, availability: pr.availability, level: pr.level, experience_years: pr.level === 'nuevo' ? 0 : pr.level === 'experto' ? 10 : 4, objective: pr.objective, birth_date: '1988-04-10', restrictions: null }],
    training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], activities: [], manual_session_logs: [], seasons: [],
  };
  // Historial previo: las 6 semanas ANTERIORES a la semana revisada de k=1 (START-7), que la ejecuta runProfile.
  // Antes se sembraba también START-7 y luego se volvía a ejecutar el hábito: esa semana salía duplicada.
  // Con hueco (vuelta de lesión), el hueco incluye la semana revisada de k=1.
  for (let w = 7; w >= 2; w -= 1) {
    const monday = add(START, -7 * w);
    if (pr.gapWeeks && w <= pr.gapWeeks) continue;
    for (const [disc, list] of Object.entries(pr.habit)) for (const [dow, min] of list) {
      const date = add(monday, dow - 1);
      if (disc === 'strength') { t.manual_session_logs.push({ id: id('l'), athlete_id: A, workout_id: null, status: 'completed', actual_duration_min: min, rpe: 6, pain: 0, comment: '', created_at: `${date}T19:00:00Z` }); continue; }
      t.activities.push({ id: id('a'), athlete_id: A, intervals_activity_id: id('i'), activity_date: `${date}T08:00:00`, sport: sportOf(disc), name: disc, duration_sec: min * 60, load: Math.round(min * 0.9), raw_summary: {} });
    }
  }
  // Recuperación de base: 5 semanas estables.
  for (let d = 35; d >= 1; d -= 1) t.daily_metrics.push({ athlete_id: A, metric_date: add(START, -7 - d), sleep_sec: 7.5 * 3600, hrv: 62, resting_hr: 50 });
  // Temporada guiada (si el motor tiene la prueba).
  let answers = null;
  if (pr.race) {
    const days = P.daysFromProfile({ availability: pr.availability });
    // Base de carrera semanal (solo carrera y trail; la bici o la fuerza no son minutos de carrera).
    const histMin = ['run', 'trail'].flatMap(k => pr.habit[k] || []).reduce((s, [, m]) => s + m, 0);
    answers = { race: pr.race, race_date: add(START, 7 * pr.weeksToRace + 6), race_name: pr.objective, level: pr.level, long_day: [6, 5, 4, 3, 2, 1, 0].find(i => days[i].types.length) ?? 6, strength: pr.guided ? 0 : 1, start_date: START, days, history_minutes: pr.gapWeeks ? 0 : histMin };
    const st = P.buildStructure(answers);
    t.macrocycles.push({ id: `m-${pr.key}`, athlete_id: A, season_id: `s-${pr.key}`, name: pr.objective, start_date: st.start, end_date: st.end, ...P.macroPayload(answers, st, null) });
    st.mesos.forEach((m, i) => {
      t.mesocycles.push({ id: `me-${pr.key}-${i}`, athlete_id: A, macrocycle_id: `m-${pr.key}`, ...P.mesoPayload(m) });
      m.weeks.forEach((w, j) => { const micro = P.microPayload(m, w, null, answers); t.training_weeks.push({ id: `tw-${pr.key}-${i}-${j}`, athlete_id: A, mesocycle_id: `me-${pr.key}-${i}`, week_start: w.start, end_date: w.end, microcycle_type: w.type, planned_hours: micro.planned.hours, target_load: micro.planned.load, planned_strength_sessions: micro.planned.strength_sessions, coach_comment: micro.notes, status: 'draft' }); });
    });
  }
  return { A, t, answers };
}

// Ejecuta la semana revisada: lo publicado (plan del motor de la semana anterior) con la variación indicada.
function execute(t, A, monday, workouts, v) {
  const done = Math.round(workouts.length * v.compliance);
  // Se pierden primero las sesiones obligatorias no dirigidas (la clase reservada se suele mantener; saltarse un opcional no es incumplimiento).
  const rank = w => (w.guided ? 0 : DE.plannedCost(w).optional ? 1 : 2);
  const order = [...workouts].sort((a, b) => rank(a) - rank(b));
  order.forEach((w, i) => {
    const ok = i < done;
    const exp = P.expectedRpe(w) ?? 4;
    if (!ok) { t.manual_session_logs.push({ id: id('l'), athlete_id: A, workout_id: w.id, status: 'skipped', rpe: null, pain: null, comment: '', created_at: `${w.workout_date}T20:00:00Z` }); return; }
    const rpe = Math.min(10, exp + v.rpe), pain = v.pain || 0;
    const planned = w.planned_duration_min || 40;
    const runLike = !w.is_strength && !/strength|ride|bike|walk/i.test(String(w.sport || ''));
    const minutes = !runLike ? planned : v.exec === 'partial' ? Math.min(5, planned) : v.exec === 'long' ? Math.max(60, planned * 2) : v.exec === 'noDuration' ? null : planned;
    if (runLike && v.exec === 'unlinked') {
      // Salida registrada al día siguiente, sin vínculo con la sesión; la sesión queda sin confirmar.
      t.activities.push({ id: id('a'), athlete_id: A, intervals_activity_id: id('i'), activity_date: `${add(w.workout_date, 1)}T08:00:00`, sport: w.sport || 'Run', name: 'Salida', duration_sec: planned * 60, load: Math.round((w.planned_load || planned) * (1 + v.rpe * 0.12)), raw_summary: {} });
      return;
    }
    if (!w.is_strength) t.activities.push({ id: id('a'), athlete_id: A, workout_id: w.id, intervals_activity_id: id('i'), activity_date: `${w.workout_date}T08:00:00`, sport: w.sport || 'Run', name: w.title, duration_sec: minutes === null ? null : minutes * 60, load: Math.round((w.planned_load || planned) * (1 + v.rpe * 0.12)), raw_summary: {} });
    t.manual_session_logs.push({ id: id('l'), athlete_id: A, workout_id: w.id, status: v.exec === 'partial' && runLike ? 'partial' : 'completed', actual_duration_min: minutes, rpe, pain, pain_area: pain ? v.area : null, comment: '', created_at: `${w.workout_date}T20:00:00Z` });
  });
  for (let d = 0; d < 7; d += 1) t.daily_metrics.push({ athlete_id: A, metric_date: add(monday, d), sleep_sec: Math.round((7.5 + (v.sleep || 0)) * 3600), hrv: Math.round(62 * (1 + (v.hrv || 0))), resting_hr: 50 + (v.rhr || 0) });
}

// Sesiones sin plan del motor (ciclista): la semana se ejecuta según el hábito.
function executeHabit(t, A, monday, pr, v) {
  for (const [disc, list] of Object.entries(pr.habit)) list.forEach(([dow, min], i) => {
    if (i >= Math.round(list.length * v.compliance) && v.compliance < 1) return;
    const date = add(monday, dow - 1);
    t.activities.push({ id: id('a'), athlete_id: A, intervals_activity_id: id('i'), activity_date: `${date}T08:00:00`, sport: sportOf(disc), name: disc, duration_sec: min * 60, load: Math.round(min * (0.9 + v.rpe * 0.1)), raw_summary: {} });
    t.manual_session_logs.push({ id: id('l'), athlete_id: A, workout_id: null, status: 'completed', actual_duration_min: min, rpe: 4 + v.rpe, pain: v.pain || 0, pain_area: v.pain ? v.area : null, comment: '', created_at: `${date}T20:00:00Z` });
  });
  for (let d = 0; d < 7; d += 1) t.daily_metrics.push({ athlete_id: A, metric_date: add(monday, d), sleep_sec: Math.round((7.5 + (v.sleep || 0)) * 3600), hrv: Math.round(62 * (1 + (v.hrv || 0))), resting_hr: 50 + (v.rhr || 0) });
}

const sum = (ws, pred) => ws.filter(pred).reduce((s, w) => s + (Number(w.planned_duration_min) || 0), 0);
const isRun = w => !w.is_strength && /run|trail/i.test(`${w.sport} ${w.title}`);

async function runProfile(pr) {
  const { A, t, answers } = seed(pr);
  const db = makeDb(t);
  if (pr.restriction) await restrictionsLib.saveRestriction(db, { coachId: COACH, athleteId: A, input: { text: 'Vuelta tras tendinopatía: no aumentar carrera sin revisión', scope: ['run'], no_increase: true, start_date: add(START, -21) } });
  else if (COUNTERFACTUAL) await restrictionsLib.confirmNone(db, { coachId: COACH, athleteId: A, now: new Date(`${add(START, -8)}T10:00:00Z`) });
  const rows = [];
  let prevWorkouts = null, prevBlocked = false, lastAccepted = null, prevLabel = null;
  for (let k = 1; k <= 8; k += 1) {
    const target = add(START, 7 * (k - 1)), review = add(target, -7), v = pr.scen[k - 1];
    // Disponibilidad: en la variación «loseDay» se pierde el primer día de carrera desde la semana objetivo.
    if (v.loseDay) { const prof = t.athlete_profiles[0]; const days = prof.availability.days.map(x => ({ ...x })); const i = days.findIndex(x => x.can_train && /run|trail|bike/.test(x.activity_types.join())); if (i >= 0) days[i] = { day: days[i].day, ...OFF }; prof.availability = { ...prof.availability, days }; }
    // Semana revisada.
    if (prevWorkouts) {
      const wid = `pub-${pr.key}-${k}`;
      t.training_weeks.push({ id: wid, athlete_id: A, week_start: review, end_date: add(review, 6), status: 'published', title: 'Semana' });
      // Con SIM_RESPECT_BLOCKS, un plan bloqueado no se ejecuta: se repite la última semana aceptada (fechas movidas).
      let source = prevWorkouts;
      prevLabel = prevBlocked ? 'plan del motor ejecutado aunque el verificador lo bloqueó (NO aceptado)' : 'plan del motor aceptado por el verificador';
      if (RESPECT && prevBlocked) {
        if (lastAccepted) { const shift = Math.round((Date.parse(`${review}T12:00:00Z`) - Date.parse(`${lastAccepted.target}T12:00:00Z`)) / 86400000); source = lastAccepted.workouts.map(w => ({ ...w, workout_date: add(w.workout_date, shift) })); prevLabel = 'repite la última semana aceptada (el plan bloqueado queda pendiente de revisión)'; }
        else { source = []; prevLabel = 'sin semana aceptada: no se ejecuta plan (pendiente de revisión)'; }
      }
      const ws = source.map(w => ({ ...w, id: id('w'), athlete_id: A, training_week_id: wid, guided: Boolean((w.blocks || []).find(b => b.type === 'runflow_meta' && b.guided_gym)) }));
      ws.forEach(w => t.workouts.push(w));
      execute(t, A, review, ws, v);
    } else if (!pr.race || k === 1) executeHabit(t, A, review, k === 1 && pr.gapWeeks ? { ...pr, habit: {} } : pr, v);
    // El PATCH del Supabase simulado no se aplica: el entrenador «resuelve» la restricción directamente en la fila.
    if (v.releaseRestriction) t.workout_templates.filter(r => r.category === restrictionsLib.CATEGORY).forEach(r => { const at = `${add(review, 6)}T10:00:00.000Z`; r.template_data = { ...r.template_data, status: 'resolved', updated_at: at, last_review: { note: 'Sin dolor: el entrenador la libera.', by: COACH, at } }; });
    const now = new Date(`${add(review, 6)}T19:00:00Z`);
    const today = add(review, 6);
    let base = null, baseErr = null;
    if (pr.race) { try { base = await planner.weekBase(db, A, target, today); } catch (e) { baseErr = e.message; } }
    const deps = { db, authorize: async () => {}, coachId: COACH, now: () => now, runZones: async () => ({ status: 'not_configured' }), serviceVersion: 'sim', mode: 'shadow' };
    const out = await service.previewForAthlete(deps, { athlete_id: A, review_week_start: review });
    const ws = base ? base.workouts : [];
    const er = out.exposure_reference || {};
    const ex = er.review_executed || {};
    rows.push({
      week: k, target, variation: v,
      executed_label: k === 1 ? 'hábito previo' : prevLabel,
      planned: { run_effective_min: DE.runExposure(ws), run_sessions_duration_min: sum(ws, isRun), guided_classes: ws.filter(w => (w.blocks || []).some(b => b.type === 'runflow_meta' && b.guided_gym)).length },
      executed: { running_duration_min: ex.running_duration_minutes ?? null, run_by_quality: ex.running_minutes_by_quality || null, run_minutes: ex.running_minutes ?? null, walk_minutes: ex.running_walk_minutes ?? null, unknown_minutes: ex.running_unknown_minutes ?? null, unknown_units: ex.running_exposure_unknown_units ?? null, low_confidence_units: ex.running_exposure_low_confidence_units ?? null },
      reference_run_min: er.recent_run_minutes ?? null,
      questions: (out.decision.questions_for_coach || []).slice(0, 4),
      old: base ? { decision: base.advice.decision, label: base.advice.label, week_type: base.week.type, phase: base.week.phase, minutes: base.week.minutes, adjusted_minutes: base.week.adjusted_minutes, run_minutes: DE.runExposure(ws.filter(w => !DE.plannedCost(w).optional)), total_minutes: sum(ws, isRun), sessions: ws.length, hard: ws.filter(w => P.isHardWorkout(w)).length, structural_ok: base.verification.ok, guided: ws.filter(w => (w.blocks || []).some(b => b.type === 'runflow_meta' && b.guided_gym)).length } : { error: baseErr || 'sin temporada guiada (el motor no planifica esta modalidad)' },
      v11: { decision: out.decision.decision, readiness: out.decision.readiness, data_status: out.decision.data_status, confidence: out.decision.confidence, reason_codes: out.decision.reason_codes, constraints: out.decision.constraints.map(c => `${c.code}:${c.severity}`), missing: out.decision.minimums_missing, sporting: out.plan_check.sporting, check_texts: out.plan_check.reasons.filter(r => r.severity === "block").map(r => r.text).slice(0, 4), check_codes: [...new Set(out.plan_check.reasons.map(r => r.code))], progression: out.decision.intervention.progression },
    });
    prevBlocked = out.plan_check.sporting === 'block';
    if (ws.length && !prevBlocked) lastAccepted = { target, workouts: ws };
    prevWorkouts = ws.length ? ws : null;
  }
  return { key: pr.key, name: pr.name, race: pr.race, rows };
}

module.exports = { PROFILES, seed, START };
if (require.main === module) (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const results = [];
  for (const pr of PROFILES) results.push(await runProfile(pr));
  fs.writeFileSync(path.join(OUT, `sim-synthetic-p0${COUNTERFACTUAL ? '-sin-restricciones' : ''}${RESPECT ? '-respeta-bloqueos' : ''}.json`), JSON.stringify(results, null, 1));
  for (const r of results) {
    console.log(`\n${r.key} ${r.name}`);
    for (const x of r.rows) console.log(`  S${x.week} ${JSON.stringify(x.variation).replace(/"compliance":1,|"rpe":0,|"pain":0,|"sleep":0,|"hrv":0,|"rhr":0,?/g, '')} | motor: ${x.old.decision || x.old.error} ${x.old.week_type || ''} run=${x.old.run_minutes ?? '-'} hard=${x.old.hard ?? '-'} | v1.1: ${x.v11.decision}/${x.v11.readiness} ${x.v11.sporting} [${x.v11.reason_codes.join(',')}] chk[${x.v11.check_codes.join(',')}] miss[${x.v11.missing.join(',')}]`);
  }
})().catch(e => { console.error(e); process.exit(1); });
