'use strict';
// RunFlow v1.1 P0 · correcciones tras la simulación sintética (10 perfiles × 8 semanas).
// Datos 100 % sintéticos. Cada prueba falla con el motor anterior a las correcciones.
const test = require('node:test');
const assert = require('node:assert/strict');
const DE = require('../decision-engine.js');
const R = require('../coach-restrictions.js');
const { makeDb } = require('./fake-postgrest.cjs');

const base = (over = {}) => ({
  athlete_id: 'sint-1', as_of: '2027-02-07', review_week_start: '2027-02-01', target_week_start: '2027-02-08',
  athlete: { mode: 'running', mode_confirmed: true, is_minor: false, objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok', restrictions_known: true },
  days_since_last_run_as_of: 1, recent_sessions: [{ ref: 'w1', date: '2027-02-02', discipline: 'run', label: 'Rodaje', minutes: 40, planned_minutes: 40, rpe: 4, rpe_expected_max: 5 }],
  pain: { recent: [], history: [] }, restrictions: [], restrictions_status: 'ok', reservations: [], availability: [],
  football: { scheduled: [] }, history: { avg_run_minutes: 150, recent_run_minutes: 150, minutes_by_discipline: { run: 150 }, consistent_weeks: 6, weeks_with_data: 6 },
  recovery: { good: true, poor: false, failing: [] }, adherence: { required_due: 4, done: 4, pct: 100 }, ...over,
});
const codes = d => d.reason_codes;
const run = (date, title, over = {}) => ({ workout_date: date, sport: 'Run', title, planned_duration_min: 40, blocks: [], ...over });

test('referencia: el perfil base progresa', () => {
  const d = DE.decide(base());
  assert.equal(d.decision, 'increase');
  assert.equal(d.readiness, 'verde');
});

test('1 · cumplimiento < 80 % no progresa (hold ámbar, no reevaluar)', () => {
  const d = DE.decide(base({ adherence: { required_due: 5, done: 3, pct: 60 } }));
  assert.equal(d.decision, 'hold');
  assert.equal(d.readiness, 'ambar');
  assert.ok(codes(d).includes('LOW_ADHERENCE'));
  assert.equal(DE.decide(base({ adherence: { required_due: 5, done: 4, pct: 80 } })).decision, 'increase');
  assert.equal(DE.decide(base({ adherence: { required_due: 0, done: 0, pct: null } })).decision, 'increase', 'sin sesiones obligatorias no hay incumplimiento');
});

test('2 · mala recuperación (≥ 2 marcadores) es señal: sola mantiene, con otra reevalúa', () => {
  const rec = { last7: { n: 7 }, prev28: { n: 28 } };
  const st = DE.recoveryStatus({ sleep_h: { ...rec, last7: { n: 7, mean: 6.2 }, prev28: { n: 28, mean: 7.5 } }, hrv: { last7: { n: 7, mean: 48 }, prev28: { n: 28, mean: 62 } }, resting_hr: { last7: { n: 7, mean: 52 }, prev28: { n: 28, mean: 50 } } });
  assert.deepEqual(st.failing, ['sueño', 'VFC']);
  assert.equal(st.poor, true);
  const one = DE.recoveryStatus({ sleep_h: { last7: { n: 7, mean: 6.2 }, prev28: { n: 28, mean: 7.5 } }, hrv: { last7: { n: 7, mean: 60 }, prev28: { n: 28, mean: 62 } } });
  assert.equal(one.poor, false, 'un solo marcador no basta');
  assert.equal(one.good, false, 'pero tampoco da el visto bueno para progresar');
  const alone = DE.decide(base({ recovery: st }));
  assert.equal(alone.decision, 'hold');
  assert.equal(alone.readiness, 'ambar');
  assert.ok(codes(alone).includes('POOR_RECOVERY'));
  const both = DE.decide(base({ recovery: st, recent_sessions: [{ ref: 'w1', date: '2027-02-02', discipline: 'run', label: 'Rodaje', rpe: 9, rpe_expected_max: 5 }] }));
  assert.equal(both.decision, 'reassess');
  const hardDay = run('2027-02-10', 'Fartlek 04');
  assert.ok(DE.sportingCheck({ workouts: [hardDay], decision: both, signals: base() }).reasons.some(r => r.code === 'INTENSITY_BLOCKED'));
});

test('3 · semana de transición tras reevaluar: sin progresar y con el volumen limitado', () => {
  const d = DE.decide(base({ transition: { previous_decision: 'reassess', previous_codes: ['EXCESS_RPE', 'POOR_RECOVERY'] } }));
  assert.equal(d.decision, 'hold');
  assert.ok(codes(d).includes('TRANSITION_WEEK'));
  const check = DE.sportingCheck({ workouts: [run('2027-02-09', 'Rodaje', { planned_duration_min: 100 }), run('2027-02-11', 'Rodaje', { planned_duration_min: 100 })], decision: d, signals: base(), plannedRunMinutes: 200, referenceRunMinutes: 150 });
  assert.ok(check.reasons.some(r => r.code === 'VOLUME_ABOVE_TOLERANCE'));
});

test('4 · vuelta tras levantar una restricción: sin intensidad y sin superar lo que ya tolera', () => {
  const released = [{ id: 'r1', text: 'Tendón: no aumentar', scope: ['run'], released_at: '2027-02-05' }];
  const d = DE.decide(base({ recently_released: released }));
  assert.equal(d.decision, 'hold');
  assert.ok(codes(d).includes('RETURN_AFTER_RESTRICTION'));
  const check = DE.sportingCheck({ workouts: [run('2027-02-10', 'Fartlek 02'), run('2027-02-12', 'Rodaje', { planned_duration_min: 80 })], decision: d, signals: base(), plannedRunMinutes: 120, referenceRunMinutes: 60 });
  const c = check.reasons.map(r => r.code);
  assert.ok(c.includes('INTENSITY_BLOCKED'));
  assert.ok(c.includes('VOLUME_ABOVE_TOLERANCE'));
});

test('5 · dolor ≥ 3 bloquea la intensidad; dolor 2 solo mantiene', () => {
  const p3 = DE.decide(base({ pain: { recent: [{ date: '2027-02-05', pain: 3, area: 'rodilla' }], history: [] } }));
  assert.ok(p3.constraints.some(c => c.code === 'NO_INTENSITY_SYMPTOMS' && c.severity === 'block'));
  assert.ok(DE.sportingCheck({ workouts: [run('2027-02-10', 'Series 6x400')], decision: p3, signals: base() }).reasons.some(r => r.code === 'INTENSITY_BLOCKED'));
  const p2 = DE.decide(base({ pain: { recent: [{ date: '2027-02-05', pain: 2, area: 'rodilla' }], history: [] } }));
  assert.equal(p2.decision, 'hold');
  assert.ok(!p2.constraints.some(c => c.code === 'NO_INTENSITY_SYMPTOMS'));
});

test('6 · el entrenador puede dejar constancia de «sin restricciones» (y caduca o se anula)', async () => {
  const t = { workout_templates: [] };
  const db = makeDb(t);
  const coachId = 'coach-sint', athleteId = 'sint-1';
  let st = await R.restrictionStatus(db, athleteId, '2027-02-07');
  assert.equal(st.confirmedNone, false);
  await R.confirmNone(db, { coachId, athleteId, now: new Date('2027-02-01T10:00:00Z') });
  st = await R.restrictionStatus(db, athleteId, '2027-02-07');
  assert.equal(st.confirmedNone, true);
  assert.equal(st.active.length, 0, '«sin restricciones» no es una restricción activa');
  assert.equal((await R.restrictionStatus(db, athleteId, '2027-05-10')).confirmedNone, false, 'caduca a las 12 semanas');
  await R.saveRestriction(db, { coachId, athleteId, input: { text: 'Gemelo: sin series', scope: ['intensity'], no_increase: true, start_date: '2027-02-06' }, now: new Date('2027-02-06T10:00:00Z') });
  st = await R.restrictionStatus(db, athleteId, '2027-02-07');
  assert.equal(st.confirmedNone, false, 'una restricción nueva la anula');
  const sig = DE.signalsFromWeeklyContext({ athlete: {}, history: { weeks: [] }, review: {} }, { restrictions_confirmed_none: true });
  assert.equal(sig.athlete.restrictions_known, true);
});

test('6b · restricción resuelta con nota: estado conocido y vuelta gradual con ventana individual', async () => {
  const t = { workout_templates: [] };
  const db = makeDb(t);
  const r = await R.saveRestriction(db, { coachId: 'c', athleteId: 'a', input: { text: 'Aquiles', scope: ['run'], no_increase: true, start_date: '2027-01-01' }, now: new Date('2027-01-01T10:00:00Z') });
  // El PATCH del Supabase simulado no se aplica: se escribe la fila como la dejaría el entrenador.
  t.workout_templates[0].template_data = { ...t.workout_templates[0].template_data, status: 'resolved', updated_at: '2027-02-03T10:00:00Z', last_review: { note: 'Sin dolor', by: 'c', at: '2027-02-03T10:00:00Z' } };
  let st = await R.restrictionStatus(db, 'a', '2027-02-07');
  assert.equal(st.confirmedNone, true);
  assert.deepEqual(st.recentlyReleased.map(x => x.id), [r.id]);
  // La ventana de vuelta es individual: restricción de 33 días (≥ 28) → 21 días; el motor filtra.
  st = await R.restrictionStatus(db, 'a', '2027-02-20');
  assert.equal(st.recentlyReleased[0].days_since_release, 17);
  assert.equal(st.recentlyReleased[0].restricted_days, 33);
  const ctx = { athlete: { level: 'regular' }, history: { weeks: [] }, review: {} };
  assert.equal(DE.signalsFromWeeklyContext(ctx, { recently_released: st.recentlyReleased }).recently_released.length, 1, 'restricción larga: a los 17 días sigue la vuelta');
  st = await R.restrictionStatus(db, 'a', '2027-03-01');
  assert.equal(DE.signalsFromWeeklyContext(ctx, { recently_released: st.recentlyReleased }).recently_released.length, 0, 'pasada la ventana (21 días) ya no es «vuelta»');
  const short = [{ id: 's', released_at: '2027-02-03', days_since_release: 17, restricted_days: 10 }];
  assert.equal(DE.signalsFromWeeklyContext(ctx, { recently_released: short }).recently_released.length, 0, 'restricción corta: 14 días');
});

test('7 · un objetivo de ciclismo se reconoce como bici', () => {
  const sig = DE.signalsFromWeeklyContext({ athlete: {}, goals: { objective_text: 'Marcha cicloturista de fondo' }, history: { weeks: [] }, review: {} });
  assert.equal(sig.athlete.mode, 'bike');
  assert.equal(DE.signalsFromWeeklyContext({ athlete: {}, goals: { objective_text: 'Trail 25 km' }, history: { weeks: [] }, review: {} }).athlete.mode, 'trail');
});

test('8 · referencia de volumen: las semanas a cero no la hunden; en la vuelta manda lo que ya tolera', () => {
  const hist = [120, 130, 0, 0, 0, 0].map(m => ({ running_minutes: m }));
  const review = { summary: { executed: { running_minutes: 60 } } };
  assert.equal(DE.recentRunReference(hist, review, {}), 125, 'media de semanas activas, no 42');
  assert.equal(DE.recentRunReference(hist, review, { recently_released: [{ id: 'r' }] }), 60);
  assert.equal(DE.recentRunReference(hist, { summary: { executed: { running_minutes: 0 } } }, { recently_released: [{ id: 'r' }] }), 63, 'sin carrera la semana pasada: media activa × 0,5');
});

test('una tirada larga o un rodaje de prioridad A no cuenta como intensidad', () => {
  assert.equal(DE.plannedCost(run('2027-02-14', "Easy / Base Run 40'", { priority: 'A' })).hard, false);
  assert.equal(DE.plannedCost(run('2027-02-14', 'Long Run 90\'', { priority: 'A' })).hard, false);
  assert.equal(DE.plannedCost(run('2027-02-10', 'Fartlek 04', { priority: 'A' })).hard, true);
});
