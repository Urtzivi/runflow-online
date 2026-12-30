// RunFlow v1.1 · P0 — pruebas de regresión sobre el código que ya existe (contexto semanal,
// Planificador y motor). Casos derivados de fixtures_regresion.json, convertidos a datos
// sintéticos: alias, fechas y magnitudes mínimas; ningún ID ni dato real.
// Reloj fijo: miércoles 30-12-2026 11:00 en Madrid (semana revisada 28-12 abierta).
// Ejecutar: node --test scripts/test-v11-p0-regression.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const W = require('../assistant-weekly-context.js');
const P = require('../public/js/running-guided-plan.js');
const planner = require('../assistant-planner.js');
const { makeDb } = require('./fake-postgrest.cjs');

const COACH = 'coach-a';
const A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const NOW = new Date('2026-12-30T10:00:00Z');
const TODAY = '2026-12-30';
const REVIEW = '2026-12-28';
const days = list => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: d, can_train: false, activity_types: ['unavailable'], ...(list[d] || {}) })) });
const runDay = minutes => ({ can_train: true, activity_types: ['run'], max_minutes: minutes });
const gymDay = minutes => ({ can_train: true, activity_types: ['gym'], strength_minutes: minutes });

function tables(extra = {}) {
  return {
    coach_athletes: [{ coach_user_id: COACH, athlete_id: A }],
    athletes: [{ id: A, display_name: 'Corredor A (sintético)', intervals_status: 'connected', lifecycle_status: 'active' }],
    athlete_profiles: [{ athlete_id: A, availability: days({ 1: gymDay(60), 2: runDay(60), 3: gymDay(60), 4: runDay(60), 5: gymDay(60), 6: runDay(90) }), level: 'regular', objective: 'Trail', updated_at: '2026-12-01T10:00:00Z' }],
    training_weeks: [], workouts: [], activities: [], manual_session_logs: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], workout_templates: [],
    ...extra,
  };
}
async function context(t, args = {}) {
  const db = makeDb(t);
  const out = await W.weeklyContext({ db, coachId: COACH, authorize: async () => {}, now: () => NOW, runZones: async () => ({ status: 'not_configured' }) }, { athlete_id: A, review_week_start: REVIEW, ...args });
  assert.deepEqual(W.validateOutput(out), []);
  return out;
}
const act = (id, date, sport, minutes, more = {}) => ({ id, athlete_id: A, intervals_activity_id: `i${id}`, activity_date: `${date}T09:00:00`, sport, name: sport, duration_sec: minutes * 60, distance_m: null, load: null, raw_summary: {}, ...more });
const wk = (id, start, status) => ({ id, athlete_id: A, week_start: start, end_date: P.addDays(start, 6), status, title: `Semana ${start}` });
const wo = (id, weekId, date, sport, minutes, more = {}) => ({ id, athlete_id: A, training_week_id: weekId, workout_date: date, sport, title: more.title || sport, planned_duration_min: minutes, blocks: more.blocks || [], ...more });
const log = (id, createdAt, more = {}) => ({ id, athlete_id: A, workout_id: null, status: 'completed', actual_duration_min: null, rpe: null, pain: null, pain_area: null, feeling: null, comment: '', created_at: createdAt, ...more });

// ---------- RF-T02 · antigüedad con corte explícito ----------
test('RF-T02 · días desde la última carrera se cuentan hasta hoy (29) y hasta el lunes objetivo (34), no hasta el domingo revisado', async () => {
  const out = await context(tables({ activities: [act(1, '2026-12-01', 'Run', 50)] }));
  const lc = out.athlete.last_confirmed;
  assert.equal(lc.by_discipline.run, '2026-12-01');
  assert.equal(lc.as_of_date, TODAY);
  assert.equal(lc.days_since_last_confirmed_as_of, 29, 'días naturales hasta hoy (Madrid)');
  assert.equal(lc.days_since_last_confirmed_at_target_start, 34, 'días hasta el lunes de la semana objetivo');
  assert.equal(lc.days_since_last_run, 29, 'el campo de siempre ya no devuelve 33');
  assert.match(lc.convention, /naturales/);
});

// ---------- RF-T03 · registro manual que no veía otra herramienta ----------
test('RF-T03 · el historial del Planificador cuenta los 50 min de carrera registrados a mano (sin reloj), una sola vez', async () => {
  const t = tables({
    training_weeks: [wk('w1', '2026-11-30', 'published')],
    workouts: [wo('r1', 'w1', '2026-12-01', 'Run', 45, { title: 'Rodaje' })],
    manual_session_logs: [log('l1', '2026-12-01T18:00:00Z', { workout_id: 'r1', actual_duration_min: 50, rpe: 4 })],
  });
  const ctx = await planner.planningContext(makeDb(t), A, TODAY);
  const week = ctx.history.weeks.find(w => w.start === '2026-11-30');
  assert.ok(week, 'la semana del 30-11 está en el historial');
  assert.equal(week.minutes, 50, 'los 50 min manuales cuentan');
  assert.equal(week.runs, 1);
  assert.equal(ctx.history.sources.manual_runs, 1);
  // Con reloj vinculado a la misma sesión, cuenta una vez (la medida del reloj).
  t.activities.push(act(9, '2026-12-01', 'Run', 48, { workout_id: 'r1' }));
  const twice = await planner.planningContext(makeDb(t), A, TODAY);
  const w2 = twice.history.weeks.find(w => w.start === '2026-11-30');
  assert.equal(w2.runs, 1, 'reloj + registro manual de la misma sesión: una sola carrera');
  assert.equal(w2.minutes, 48);
});

// ---------- RF-T04 (parte motor) · cumplimiento del consejo frente al contexto ----------
test('RF-T04 · el consejo del Planificador no cuenta borradores y reconoce una carrera del reloj sin vínculo pero inequívoca', async () => {
  const t = tables({
    training_weeks: [wk('w1', '2026-12-21', 'published'), wk('w0', '2026-12-14', 'draft')],
    workouts: [
      wo('p1', 'w1', '2026-12-22', 'Run', 40, { title: 'Rodaje suave', summary: 'RPE 3-4 de 10' }),
      wo('p2', 'w1', '2026-12-24', 'Run', 40, { title: 'Rodaje suave', summary: 'RPE 3-4 de 10' }),
      wo('p3', 'w1', '2026-12-26', 'Run', 40, { title: 'Rodaje suave', summary: 'RPE 3-4 de 10' }),
      wo('p4', 'w1', '2026-12-27', 'Run', 40, { title: 'Rodaje suave', summary: 'RPE 3-4 de 10' }),
      wo('d1', 'w0', '2026-12-17', 'Run', 40, { title: 'Rodaje (borrador)' }),
    ],
    activities: [act(5, '2026-12-22', 'Run', 40)],
  });
  const ctx = await planner.planningContext(makeDb(t), A, TODAY);
  const data = ctx.advice.data;
  assert.equal(data.planned, 4, 'las 4 publicadas; el borrador no cuenta');
  assert.equal(data.done, 1, 'la carrera del 22 cuenta aunque no esté vinculada (única sesión y única actividad ese día)');
  assert.match(ctx.advice.method, /publicadas/);
});

// ---------- RF-T08 · borrador y opcional heredado ----------
test('RF-T08 · borrador fuera del denominador, «Opcional» solo en el título se marca como contradicción y no penaliza, la confirmada cuenta una vez', () => {
  const ws = [
    { id: 'a', workout_date: '2026-12-21', sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [], _plan_state: 'draft' },
    { id: 'b', workout_date: '2026-12-22', sport: 'Run', title: 'Opcional · Trote regenerativo', planned_duration_min: 20, blocks: [], _plan_state: 'published' },
    { id: 'c', workout_date: '2026-12-23', sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [], _plan_state: 'published' },
  ];
  const rec = W.reconcile({ dates: W.addDays ? Array.from({ length: 7 }, (_, i) => W.addDays('2026-12-21', i)) : [], workouts: ws, activities: [act(3, '2026-12-23', 'Run', 41, { workout_id: 'c' })], logs: [], today: '2026-12-30', tz: 'Europe/Madrid', reviewOpen: false });
  const b = rec.sessions.find(s => s.workout_id === 'b');
  assert.equal(b.optional_state, 'legacy_title_only');
  assert.equal(b.required, null, 'sin dato canónico: ni obligatoria ni opcional');
  const sum = W.summarise(rec, { today: '2026-12-30', endDate: '2026-12-27', reviewOpen: false });
  assert.equal(sum.adherence.required_due, 1, 'solo c: a es borrador y b está por aclarar');
  assert.equal(sum.adherence.done, 1);
  assert.equal(sum.adherence.optional_unclear, 1);
  assert.equal(sum.executed.unique_units, 1, 'c cuenta una vez');
});

test('RF-T08 · el motor guarda la marca de opcional dentro de los bloques (se perdía al guardar la semana)', () => {
  const a = { race: 'media', race_date: '2027-02-14', race_name: 'Media', goal_mode: 'terminar', level: 'regular', long_day: 6, strength: 2, equipment: 'gimnasio', other_races: [], start_date: '2026-10-26',
    days: [{ day: 0, minutes: 60, types: ['strength'] }, { day: 1, minutes: 60, types: ['run'] }, { day: 2, minutes: 45, types: ['run', 'strength'] }, { day: 3, minutes: 60, types: ['run', 'trail'] }, { day: 4, minutes: 60, types: ['bike'] }, { day: 5, minutes: 45, types: ['walk'] }, { day: 6, minutes: 120, types: ['trail'] }] };
  const st = P.buildStructure(a);
  let seen = 0;
  for (const week of st.weeks.filter(w => w.type !== 'competition').slice(0, 6)) {
    for (const s of P.buildWeekSessions(a, st, week, planner.libraryRows()).filter(x => x.optional)) {
      seen += 1;
      const meta = (s.blocks || []).find(b => b && b.type === 'runflow_meta');
      assert.ok(meta && meta.optional === true, `${s.title}: la marca de opcional va en runflow_meta`);
    }
  }
  assert.ok(seen > 0, 'el escenario genera sesiones opcionales');
});

// ---------- RF-T09 · reloj, registro manual y bienestar ----------
test('RF-T09 · reloj + nota de la misma sesión = 1 unidad (40 min, carga 35, RPE 4); sRPE 160 aparte; el chequeo no es entreno', () => {
  const ws = [{ id: 'p', workout_date: '2026-12-22', sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [], _plan_state: 'published' }];
  const logs = [
    log('m', '2026-12-22T19:00:00Z', { workout_id: 'p', actual_duration_min: 40, rpe: 4 }),
    log('c', '2026-12-22T07:00:00Z', { comment: 'RUNFLOW_DAILY_CHECKIN:{"date":"2026-12-22","recovery_score":4}' }),
  ];
  const rec = W.reconcile({ dates: Array.from({ length: 7 }, (_, i) => W.addDays('2026-12-21', i)), workouts: ws, activities: [act('w', '2026-12-22', 'Run', 40, { workout_id: 'p', load: 35 })], logs, today: TODAY, tz: 'Europe/Madrid', reviewOpen: false });
  const sum = W.summarise(rec, { today: TODAY, endDate: '2026-12-27', reviewOpen: false });
  assert.equal(sum.executed.unique_units, 1);
  assert.equal(sum.executed.minutes_total, 40);
  assert.equal(sum.by_discipline.run.load_observed, 35);
  assert.equal(sum.by_discipline.run.srpe, 160, 'sRPE en unidades arbitrarias, separado de la carga de Intervals');
  assert.equal(rec.units[0].feedback.rpe, 4);
  assert.equal(sum.adherence.required_due, 1);
  assert.equal(sum.executed.checkins, 1, 'el chequeo se ve, pero no es una unidad de entreno');
});

// ---------- RF-T10 · semana abierta ----------
test('RF-T10 · semana abierta: provisional, hoy pendiente, nada marcado como saltado', () => {
  const ws = [
    { id: 't', workout_date: '2026-12-30', sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [], _plan_state: 'published' },
    { id: 'f', workout_date: '2027-01-02', sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [], _plan_state: 'published' },
  ];
  const rec = W.reconcile({ dates: Array.from({ length: 7 }, (_, i) => W.addDays(REVIEW, i)), workouts: ws, activities: [], logs: [], today: TODAY, tz: 'Europe/Madrid', reviewOpen: true });
  assert.deepEqual(rec.sessions.map(s => s.status), ['pending', 'pending']);
  const sum = W.summarise(rec, { today: TODAY, endDate: '2027-01-03', reviewOpen: true });
  assert.equal(sum.adherence.required_due, 0);
  assert.equal(sum.adherence.pct, null, 'sin denominador: null, no 0 %');
  assert.ok(!rec.sessions.some(s => /skip/.test(s.status)));
});

// ---------- RF-T04 · cumplimiento canónico ----------
test('RF-T04 · 1 de 4 confirmadas = 25 % con 3 sin confirmar (no «incumplidas»)', () => {
  const ws = ['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-26'].map((d, i) => ({ id: `s${i}`, workout_date: d, sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [], _plan_state: 'published' }));
  const rec = W.reconcile({ dates: Array.from({ length: 7 }, (_, i) => W.addDays('2026-12-21', i)), workouts: ws, activities: [act(7, '2026-12-21', 'Run', 40, { workout_id: 's0' })], logs: [], today: TODAY, tz: 'Europe/Madrid', reviewOpen: false });
  const sum = W.summarise(rec, { today: TODAY, endDate: '2026-12-27', reviewOpen: false });
  assert.equal(sum.adherence.required_due, 4);
  assert.equal(sum.adherence.done, 1);
  assert.equal(sum.adherence.pct, 25);
  assert.equal(sum.status_counts.unconfirmed, 3);
});

// ---------- RF-T20 · reserva fija frente a asistencia ----------
test('RF-T20 · tres clases en la ficha y semana objetivo vacía: hueco del plan, no falta de asistencia', async () => {
  const out = await context(tables());
  const res = out.fixed_commitments.filter(c => c.kind === 'guided_strength');
  assert.equal(res.length, 3);
  res.forEach(r => {
    assert.equal(r.status, 'missing_from_plan');
    assert.equal(r.gap_kind, 'not_planned_yet', 'calendario vacío: todavía no planificada');
    assert.equal(r.attendance_failure, false);
    assert.equal(r.required, true, 'la reserva se conserva');
  });
});

// ---------- RF-T05 (parte contexto) · antecedente de dolor fuera de la ventana de 14 días ----------
test('RF-T05 · el dolor 5/10 de hace 20 días en fuerza (fútbol) aparece como antecedente a confirmar, no como síntoma actual', async () => {
  const comment = `RF_FOOTBALL|${JSON.stringify({ kind: 'strength', plan_date: '2026-12-10' })}`;
  const out = await context(tables({ manual_session_logs: [log('f1', '2026-12-10T18:00:00Z', { pain: 5, pain_area: 'rodilla', comment, actual_duration_min: 30 })] }));
  assert.deepEqual(out.constraints.recent_pain, [], 'en los 14 días no hay dolor');
  const h = out.constraints.pain_history;
  assert.equal(h.length, 1);
  assert.equal(h[0].pain, 5);
  assert.equal(h[0].context, 'strength');
  assert.equal(h[0].status, 'antecedent_to_confirm');
});
