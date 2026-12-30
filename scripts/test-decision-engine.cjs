// RunFlow v1.1 · Decision Engine y Verificador deportivo (P0), en modo sombra.
// Casos de fixtures_regresion.json convertidos a datos sintéticos (alias, sin IDs reales). Reloj fijo.
// Ejecutar: node --test scripts/test-decision-engine.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const DE = require('../decision-engine.js');
const service = require('../decision-service.js');
const restrictions = require('../coach-restrictions.js');
const P = require('../public/js/running-guided-plan.js');
const { makeDb } = require('./fake-postgrest.cjs');

const codes = d => d.reasons.map(r => r.code);
const has = (d, code) => codes(d).includes(code);
const constraint = (d, code) => d.constraints.find(c => c.code === code);
const BASE = { as_of: '2026-12-30T10:00:00+01:00', timezone: 'Europe/Madrid', review_week_start: '2026-12-28', review_closure: 'provisional', target_week_start: '2027-01-04' };
const reservations3 = [['2027-01-04', 'mon'], ['2027-01-06', 'wed'], ['2027-01-08', 'fri']].map(([date]) => ({ date, kind: 'guided_strength', duration_min: 60, status: 'covered', required: true }));

// Corredor A: plan base que devolvió el motor (RF-01).
const strength = (date, more = {}) => ({ workout_date: date, sport: 'Strength', is_strength: true, title: 'Fuerza guiada en el gimnasio', planned_duration_min: 60, blocks: [{ type: 'runflow_meta', guided_gym: true }], ...more });
const run = (date, title, minutes, more = {}) => ({ workout_date: date, sport: 'Run', title, planned_duration_min: minutes, priority: 'C', summary: 'RPE 3-4 de 10', blocks: [{ type: 'warmup', duration_min: 10 }, { type: 'steady', name: 'Rodaje', duration_min: minutes - 15, target: 'Z2' }, { type: 'cooldown', duration_min: 5 }], ...more });
const planA = [
  strength('2027-01-04', { rpe_target: [7, 8] }),
  run('2027-01-05', 'Fartlek 8x90s/90s', 45, { priority: 'B', summary: 'RPE 7-8', blocks: [{ type: 'warmup', duration_min: 12 }, { type: 'central', name: '8x90s', repetitions: 8, work_value: 90, work_unit: 's', recovery_value: 90, recovery_unit: 's', target: 'Z4' }, { type: 'cooldown', duration_min: 9 }] }),
  strength('2027-01-06'),
  run('2027-01-06', 'Opcional · Trote regenerativo', 30, { optional: true }),
  run('2027-01-07', 'Rodaje suave', 45),
  strength('2027-01-08'),
  run('2027-01-09', 'Rodaje suave', 45),
];
const signalsA = () => ({
  ...BASE, athlete_id: 'alias-A',
  athlete: { mode: 'trail', mode_confirmed: true, is_minor: false, objective: 'Trail de montaña', experience: 'regular', availability_configured: true, history_coverage: 'ok', watch_connected: true, restrictions_known: true },
  days_since_last_run_as_of: 29, last_run_date: '2026-12-01',
  recent_sessions: [
    { ref: 's1', date: '2026-12-22', discipline: 'strength', label: 'Fuerza ligera', minutes: 60, rpe: 8, rpe_expected_max: 5, pain: 0 },
    { ref: 's2', date: '2026-12-29', discipline: 'strength', label: 'Fuerza ligera', minutes: 60, rpe: 9, rpe_expected_max: 5, pain: 2 },
  ],
  pain: { recent: [{ date: '2026-12-29', pain: 2, area: null, context: 'strength' }], history: [] },
  restrictions: [], reservations: reservations3,
  history: { avg_run_minutes: 12, consistent_weeks: 6, weeks_with_data: 1 },
  plan: { workouts: planA, structural_ok: true, planned_run_minutes: 140 },
});

test('RF-T01 · corredor A: decisión reassess, fartlek retenido sin sustituto duro, 3 clases conservadas, revisión de temporada, nada escrito', () => {
  const s = signalsA();
  const d = DE.decide(s);
  assert.equal(d.decision, 'reassess');
  ['RECENT_INTERRUPTION', 'EXCESS_RPE', 'SYMPTOMS_REPORTED', 'SEASON_REVIEW_REQUIRED'].forEach(c => assert.ok(has(d, c), c));
  assert.equal(constraint(d, 'NO_INTENSITY_PENDING_REVIEW').severity, 'block');
  assert.equal(d.intervention.catch_up_volume, false);
  assert.equal(d.intervention.preserve_fixed_commitments, true);
  assert.equal(d.approval_status, 'dry_run');
  assert.ok(d.questions_for_coach.some(q => /molestia/.test(q)), 'pide confirmar tolerancia');
  assert.ok(!d.reasons.some(r => /diagn[oó]stico:|lesi[oó]n de/i.test(r.text)), 'sin diagnóstico');
  const check = DE.sportingCheck({ workouts: s.plan.workouts, decision: d, reservations: s.reservations, structuralOk: true, plannedRunMinutes: 140, referenceRunMinutes: 12 });
  assert.equal(check.structural, 'pass', 'el estructural pasaba (por eso se colaba)');
  assert.equal(check.sporting, 'block');
  const blocked = check.reasons.filter(r => r.code === 'INTENSITY_BLOCKED');
  assert.equal(blocked.length, 1);
  assert.match(blocked[0].text, /Fartlek/);
  const retain = check.actions.find(x => x.type === 'retain_pending_review');
  assert.match(retain.note, /no sustituir por otro trabajo intenso/);
  assert.equal(check.reasons.filter(r => r.code === 'STRENGTH_PARTICIPATION_REQUIRED').length, 3, 'las 3 clases se conservan, pero piden participación explícita');
  assert.equal(check.reasons.find(r => r.code === 'STRENGTH_PARTICIPATION_REQUIRED').severity, 'block', 'no basta con un aviso');
  // Con la participación marcada (adaptada / pendiente de revisión) y sin el fartlek, la semana pasa.
  const fixed = planA.filter(w => !/Fartlek/.test(w.title)).map(w => (w.is_strength ? { ...w, rpe_target: undefined, blocks: [{ type: 'runflow_meta', guided_gym: true, participation: 'adapted' }] } : w));
  const ok = DE.sportingCheck({ workouts: fixed, decision: d, reservations: s.reservations, explicitPlan: true });
  assert.ok(!ok.reasons.some(r => ['INTENSITY_BLOCKED', 'STRENGTH_PARTICIPATION_REQUIRED', 'FIXED_COMMITMENT_MISSING'].includes(r.code)), JSON.stringify(ok.reasons.map(r => r.code)));
  assert.ok(!check.reasons.some(r => r.code === 'FIXED_COMMITMENT_MISSING'));
  assert.ok(check.reasons.some(r => r.code === 'OPTIONAL_DOUBLE_NOT_ADVISED'), 'el doble opcional no se empuja');
  assert.ok(check.reasons.some(r => r.code === 'VOLUME_ABOVE_TOLERANCE'));
});

test('RF-T01 · si el plan quita una clase reservada, el verificador lo bloquea', () => {
  const s = signalsA();
  const d = DE.decide(s);
  const check = DE.sportingCheck({ workouts: planA.filter(w => w.workout_date !== '2027-01-08'), decision: d, reservations: s.reservations });
  assert.ok(check.reasons.some(r => r.code === 'FIXED_COMMITMENT_MISSING' && /2027-01-08/.test(r.text)));
});

test('RF-T04 · 40 min cumplidos pero RPE 6 (previsto 3-4) y carga 57 frente a 36: cambio de estímulo, sin progresar; métodos de intensidad por separado', () => {
  const d = DE.decide({ ...BASE, athlete: { mode: 'running', objective: '10K', experience: 'recreativa', availability_configured: true, history_coverage: 'ok', restrictions_known: true, is_minor: false },
    days_since_last_run_as_of: 2,
    recent_sessions: [{ ref: 'b1', date: '2026-12-28', discipline: 'run', label: 'Rodaje suave', minutes: 40, planned_minutes: 40, rpe: 6, rpe_expected_max: 4, load_planned: 36, load_actual: 57 }],
    intensity_sources: [{ method: 'minutos por zonas de pulso', values: { easy: 30, mid: 9, hard: 0 }, source: 'historial' }, { method: 'propósito de la sesión (análisis)', values: { tempo_threshold_pct: 70 }, source: 'análisis de sesión' }],
    history: { avg_run_minutes: 60, consistent_weeks: 2 }, recovery: { good: true } });
  assert.ok(has(d, 'STIMULUS_DEVIATION'));
  assert.ok(has(d, 'INTENSITY_METHODS_DIFFER'));
  assert.notEqual(d.decision, 'increase');
  assert.equal(d.facts.filter(f => f.metric === 'intensity_distribution').length, 2, 'dos métodos, sin mezclar');
});

test('RF-T05 · futbolista menor: 270 min conocidos + 2 unidades sin duración, antecedente visible, sin partido inventado ni carga añadida', () => {
  const s = { ...BASE, athlete: { mode: 'football', mode_confirmed: true, is_minor: true, objective: 'Fútbol', experience: 'club', availability_configured: true, history_coverage: 'partial', restrictions_known: true },
    restrictions: [{ id: 'r1', text: 'Fútbol habitual si no duele; no aumentar carga complementaria', scope: ['supplemental_load'], active: true, no_increase: true, source: 'entrenador v1' }],
    pain: { recent: [], history: [{ date: '2026-12-10', pain: 5, area: 'rodilla', context: 'strength', status: 'antecedent_to_confirm' }] },
    football: { program_detected: true, confirmed_units: 6, scheduled: [{ date: '2027-01-04', kind: 'football_training', minutes: 90 }, { date: '2027-01-05', kind: 'football_training', minutes: null }, { date: '2027-01-06', kind: 'football_training', minutes: 90 }, { date: '2027-01-07', kind: 'football_training', minutes: 90 }, { date: '2027-01-08', kind: 'strength', minutes: null }], match_confirmed: null },
    history: {}, recovery: { good: null } };
  const d = DE.decide(s);
  assert.equal(d.intervention.football_exposure.known_minutes, 270);
  assert.equal(d.intervention.football_exposure.unknown_duration_units, 2);
  assert.deepEqual(d.intervention.football_exposure.unknown_by_kind, { football_training: 1, strength: 1 });
  const ante = d.facts.find(f => f.metric === 'pain');
  assert.equal(ante.status, 'antecedent_to_confirm', 'antecedente, no síntoma actual');
  assert.ok(!has(d, 'SYMPTOMS_REPORTED'));
  assert.ok(has(d, 'MATCH_UNCONFIRMED'));
  assert.ok(has(d, 'MINOR_ATHLETE'));
  assert.equal(constraint(d, 'NO_SUPPLEMENTAL_INCREASE').severity, 'block');
  assert.notEqual(d.decision, 'increase');
  assert.ok(d.questions_for_coach.some(q => /duran/.test(q)));
  assert.ok(d.questions_for_coach.some(q => /dolor/.test(q)));
  const check = DE.sportingCheck({ workouts: [{ workout_date: '2027-01-09', sport: 'Strength', is_strength: true, title: 'Fuerza extra', planned_duration_min: 30 }], decision: d, reservations: [], signals: s });
  assert.ok(check.reasons.some(r => r.code === 'SUPPLEMENTAL_LOAD_BLOCKED'), 'añadir fuerza complementaria se bloquea');
  // Revisión PR #201: un rodaje suave de 30 min también es carga complementaria para un futbolista.
  const easy = DE.sportingCheck({ workouts: [{ workout_date: '2027-01-09', sport: 'Run', title: 'Rodaje suave', planned_duration_min: 30, blocks: [{ type: 'steady', name: 'Rodaje', duration_min: 30, target: 'Z2' }] }], decision: d, reservations: [], signals: s });
  assert.equal(easy.sporting, 'block');
  assert.ok(easy.reasons.some(r => r.code === 'SUPPLEMENTAL_LOAD_BLOCKED'));
  // Lo del programa (compromisos) no cuenta como añadido.
  const prog = DE.sportingCheck({ workouts: [{ workout_date: '2027-01-04', sport: 'Football', title: 'Entreno', planned_duration_min: 90 }], decision: d, reservations: [], signals: s });
  assert.ok(!prog.reasons.some(r => r.code === 'SUPPLEMENTAL_LOAD_BLOCKED'));
});

test('RF-T06 · objetivo de senderismo con programa de fútbol: posible error a confirmar, sin escribir', () => {
  const d = DE.decide({ ...BASE, athlete: { mode: 'general_fitness', objective: 'Senderismo de montaña y un 4K', experience: null, availability_configured: true, history_coverage: 'unknown' },
    football: { program_detected: true, confirmed_units: 0, scheduled: [{ date: '2027-01-05', kind: 'football_training', minutes: 60 }], match_confirmed: null } });
  assert.ok(has(d, 'PROFILE_MISMATCH'));
  assert.equal(d.data_status, 'needs_confirmation');
  assert.equal(d.decision, 'insufficient_data');
  assert.equal(d.hypotheses[0].status, 'unconfirmed', 'hipótesis, no hecho');
  assert.equal(d.intervention.planned_changes.length, 0);
  const check = DE.sportingCheck({ workouts: [run('2027-01-05', 'Rodaje', 30)], decision: d, reservations: [] });
  assert.equal(check.sporting, 'block');
});

test('RF-T07 · sin mínimos: needs_input, preguntas concretas, carga desconocida (no cero), sin plan', () => {
  const d = DE.decide({ ...BASE, athlete: { mode: 'unknown', objective: null, experience: null, availability_configured: false, history_coverage: 'unknown', watch_connected: false, restrictions_known: null } });
  assert.equal(d.decision, 'insufficient_data');
  assert.equal(d.data_status, 'needs_input');
  assert.equal(d.intervention.mode, 'questions_only');
  ['objetivo', 'experiencia', 'actividad', 'días', 'molestia'].forEach(w => assert.ok(d.questions_for_coach.some(q => q.toLowerCase().includes(w)), w));
  const load = d.facts.find(f => f.metric === 'training_load_history');
  assert.equal(load.value, null);
  assert.match(load.note, /no cero/);
});

test('RF-T11 (P1, avance) · referencias antiguas o discrepantes: se muestran y no se prescriben ritmos exactos', () => {
  const d = DE.decide({ ...BASE, athlete: { mode: 'running', objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok' }, days_since_last_run_as_of: 3,
    zones: { last_measurement_days_ago: 29, threshold_active_sec_km: 240, threshold_estimated_sec_km: 256, sources_differ: true } });
  assert.ok(has(d, 'STALE_ZONES'));
  assert.ok(constraint(d, 'NO_EXACT_INTENSITY_FROM_STALE_REFERENCE'));
});

test('RF-T14 · atleta preparado: puede progresar una sola dimensión con criterio de éxito y reevaluación', () => {
  const d = DE.decide({ ...BASE, phase: 'base', athlete: { mode: 'running', mode_confirmed: true, is_minor: false, objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok', restrictions_known: true },
    days_since_last_run_as_of: 2, recent_sessions: [{ date: '2026-12-28', discipline: 'run', label: 'Rodaje', minutes: 45, planned_minutes: 45, rpe: 3, rpe_expected_max: 4 }],
    pain: { recent: [], history: [] }, restrictions: [], history: { avg_run_minutes: 150, consistent_weeks: 4 }, recovery: { good: true } });
  assert.equal(d.decision, 'increase');
  assert.equal(d.intervention.progression.dimensions.length, 1);
  assert.doesNotMatch(JSON.stringify(d.intervention.progression), /\d+\s*%/, 'sin porcentaje universal');
  assert.ok(d.intervention.success_criteria.length);
  assert.ok(d.intervention.reassessment.when);
});

test('Una sola señal no es receta: mantener y vigilar (hold), sin bloquear la intensidad', () => {
  const d = DE.decide({ ...BASE, athlete: { mode: 'running', objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok' }, days_since_last_run_as_of: 20, history: { avg_run_minutes: 100 } });
  assert.equal(d.decision, 'hold');
  assert.ok(!constraint(d, 'NO_INTENSITY_PENDING_REVIEW'));
});

test('RF-T15 · series codificadas como bloque continuo a Z4: se rechazan antes de publicar', () => {
  const w = { workout_date: '2027-01-05', sport: 'Run', title: 'Fartlek', planned_duration_min: 45, blocks: [{ type: 'warmup', duration_min: 12 }, { type: 'steady', name: '8x90s/90s', duration_min: 25, target: 'Z4' }, { type: 'cooldown', duration_min: 8 }] };
  const issues = DE.blockSemanticIssues(w);
  assert.equal(issues[0].code, 'BLOCK_SEMANTICS');
  const ok = { ...w, blocks: [{ type: 'warmup', duration_min: 12 }, { type: 'central', name: '8x90s', repetitions: 8, work_value: 90, work_unit: 's', recovery_value: 90, recovery_unit: 's', target: 'Z4' }, { type: 'cooldown', duration_min: 9 }] };
  assert.deepEqual(DE.blockSemanticIssues(ok), [], '8×(90+90 s) = 24 min + 12 + 9 = 45: cuadra');
  const wrong = { ...ok, planned_duration_min: 60 };
  assert.equal(DE.blockSemanticIssues(wrong)[0].code, 'BLOCK_DURATION_MISMATCH');
  assert.equal(DE.sportingCheck({ workouts: [w], decision: null, reservations: [] }).sporting, 'block');
});

test('RF-T17 · un atleta falla (lectura transitoria): un reintento, se sigue con el otro, ninguna escritura', async () => {
  let callsA = 0;
  const out = await DE.previewBatch(['a', 'b'], async id => { if (id === 'a') { callsA += 1; throw Object.assign(new Error('fallo transitorio'), { status: 503 }); } return { decision: 'hold' }; }, { retries: 1, timeoutMs: 1000 });
  assert.equal(callsA, 2, 'lectura + un reintento');
  assert.deepEqual(out.results.map(r => r.athlete_id), ['b']);
  assert.equal(out.unresolved[0].athlete_id, 'a');
  assert.equal(out.writes, 0);
});

test('RF-T20 · reservas con calendario vacío: hueco a cubrir, no falta; no se fuerza un doble', () => {
  const s = { ...BASE, athlete: { mode: 'running', objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok' }, days_since_last_run_as_of: 3,
    reservations: reservations3.map(r => ({ ...r, status: 'missing_from_plan', gap_kind: 'not_planned_yet' })) };
  const d = DE.decide(s);
  assert.equal(d.reasons.filter(r => r.code === 'RESERVATION_GAP').length, 3);
  assert.ok(d.reasons.filter(r => r.code === 'RESERVATION_GAP').every(r => /no es una falta/i.test(r.text)));
  const check = DE.sportingCheck({ workouts: [run('2027-01-05', 'Rodaje', 40)], decision: d, reservations: s.reservations });
  assert.equal(check.reasons.filter(r => r.code === 'FIXED_COMMITMENT_MISSING').length, 3, 'un plan sin las clases no pasa');
});

test('Modo: shadow por defecto; valores raros vuelven a shadow; off y on explícitos', () => {
  assert.equal(DE.mode({}), 'shadow');
  assert.equal(DE.mode({ RUNFLOW_DECISION_ENGINE: 'ON' }), 'on');
  assert.equal(DE.mode({ RUNFLOW_DECISION_ENGINE: 'off' }), 'off');
  assert.equal(DE.mode({ RUNFLOW_DECISION_ENGINE: 'yes' }), 'shadow');
});

test('Reproducible: mismo contexto y reloj, misma decisión e id', () => {
  const a = DE.decide(signalsA()), b = DE.decide(signalsA());
  assert.deepEqual(a, b);
  assert.match(a.decision_id, /^[0-9a-f]{24}$/);
});

// ---------- restricciones persistentes ----------
test('Restricciones: se crean versionadas; relajarlas sin nota de revisión se rechaza; con nota, nueva versión y la anterior en historial', async () => {
  const db = makeDb({ workout_templates: [] });
  const r = await restrictions.saveRestriction(db, { coachId: 'coach-a', athleteId: 'ath-c', input: { text: 'No aumentar carga complementaria', scope: ['supplemental_load'], no_increase: true, start_date: '2026-12-01' } });
  assert.equal(r.version, 1);
  assert.equal(r.status, 'active');
  const active = await restrictions.activeRestrictions(db, 'ath-c');
  assert.equal(active.length, 1);
  await assert.rejects(restrictions.saveRestriction(db, { coachId: 'coach-a', athleteId: 'ath-c', id: active[0].id, input: { status: 'resolved' } }), /nota de revisión/);
  await assert.rejects(restrictions.saveRestriction(db, { coachId: 'coach-a', athleteId: 'ath-c', id: active[0].id, input: { no_increase: false } }), /nota de revisión/);
  const v2 = await restrictions.saveRestriction(db, { coachId: 'coach-a', athleteId: 'ath-c', id: active[0].id, input: { status: 'resolved' }, reviewNote: 'Revisado con la familia: sin dolor 3 semanas' });
  assert.equal(v2.version, 2);
  assert.equal(v2.history.length, 1);
  assert.equal(v2.last_review.note.length > 0, true);
  assert.ok(!db.stats.writes.some(w => w.method === 'DELETE'), 'nunca se borra');
  assert.equal(restrictions.isActive({ status: 'active', start_date: '2026-01-01', end_date: '2026-02-01' }, '2026-12-30'), true, 'no caduca sola por la fecha de fin');
});

// ---------- extremo a extremo: lectura → decisión → verificador, sin escrituras ----------
const A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const NOW = new Date('2026-12-30T10:00:00Z');
const dayList = list => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: d, can_train: false, activity_types: ['unavailable'], ...(list[d] || {}) })) });
const gym = { can_train: true, activity_types: ['gym'], strength_minutes: 60 };
function tablesA() {
  const wk = (id, start) => ({ id, athlete_id: A, week_start: start, end_date: P.addDays(start, 6), status: 'published', title: 'Semana' });
  const gymWo = (id, weekId, date) => ({ id, athlete_id: A, training_week_id: weekId, workout_date: date, sport: 'Strength', is_strength: true, title: 'Fuerza guiada (ligera)', summary: 'RPE 4-5 de 10', planned_duration_min: 60, blocks: [{ type: 'runflow_meta', guided_gym: true }] });
  return {
    coach_athletes: [{ coach_user_id: 'coach-a', athlete_id: A }],
    athletes: [{ id: A, display_name: 'Corredor A (sintético)', intervals_status: 'connected', lifecycle_status: 'active' }],
    athlete_profiles: [{ athlete_id: A, availability: dayList({ 1: gym, 2: { can_train: true, activity_types: ['run'], max_minutes: 60 }, 3: gym, 4: { can_train: true, activity_types: ['run'], max_minutes: 60 }, 5: gym, 6: { can_train: true, activity_types: ['run', 'trail'], max_minutes: 90 } }), level: 'regular', objective: 'Trail de montaña', updated_at: '2026-12-01T00:00:00Z' }],
    training_weeks: [wk('w1', '2026-12-28')],
    workouts: [gymWo('g1', 'w1', '2026-12-28'), gymWo('g2', 'w1', '2026-12-30')],
    activities: [{ id: 'a1', athlete_id: A, intervals_activity_id: 'i1', activity_date: '2026-12-01T09:00:00', sport: 'Run', name: 'Carrera', duration_sec: 3000, raw_summary: {} }],
    manual_session_logs: [
      { id: 'l1', athlete_id: A, workout_id: 'g1', status: 'completed', actual_duration_min: 60, rpe: 8, pain: 0, comment: '', created_at: '2026-12-28T19:00:00Z' },
      { id: 'l2', athlete_id: A, workout_id: 'g2', status: 'completed', actual_duration_min: 60, rpe: 9, pain: 2, pain_area: 'rodilla', comment: '', created_at: '2026-12-30T09:30:00Z' },
    ],
    daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], workout_templates: [],
  };
}
test('E2E · contexto canónico → decisión → verificador sobre el plan del motor (corredor A sintético): bloqueado y cero escrituras', async () => {
  const db = makeDb(tablesA());
  const out = await service.previewForAthlete({ db, coachId: 'coach-a', authorize: async () => {}, now: () => NOW, runZones: async () => ({ status: 'not_configured' }), mode: 'shadow' }, { athlete_id: A, review_week_start: '2026-12-28', workouts: planA });
  assert.equal(out.mode, 'shadow');
  assert.equal(out.decision.decision, 'reassess');
  ['RECENT_INTERRUPTION', 'EXCESS_RPE', 'SYMPTOMS_REPORTED'].forEach(c => assert.ok(out.decision.reason_codes.includes(c), c));
  assert.equal(out.plan_check.sporting, 'block');
  assert.equal(out.decision.verifier.sporting, 'block');
  assert.equal(db.stats.writes.length, 0, 'modo sombra: ninguna escritura');
});

test('RF-T18 · otro entrenador: se deniega antes de leer datos del atleta', async () => {
  const db = makeDb(tablesA());
  await assert.rejects(service.previewForAthlete({ db, coachId: 'coach-b', authorize: async () => { throw Object.assign(new Error('No tienes acceso a este deportista.'), { status: 403 }); }, now: () => NOW, runZones: async () => ({ status: 'not_configured' }) }, { athlete_id: A }), /No tienes acceso/);
  assert.equal(db.stats.calls, 0, 'ni una lectura');
});

test.todo('RF-T12 (P1) · trail: coste mecánico de bajada con FC baja (necesita fixture con D− y respuesta 24-48 h)');
test.todo('RF-T13 (P1) · ciclismo con FTP sin verificar: sin vatios exactos ni zonas de carrera');
test.todo('RF-T16 (P1) · evidencia de adultos en borrador no se aplica a menores (catálogo científico aún no importado)');
test.todo('RF-T19 (P1) · objetivo sin carrera fechada: hitos de capacidad');
