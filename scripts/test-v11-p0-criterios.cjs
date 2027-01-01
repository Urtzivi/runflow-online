'use strict';
// RunFlow v1.1 P0 · criterios provisionales del borrador (revisión de Urtzi, 30-12-2026). Datos 100 % sintéticos.
const test = require('node:test');
const assert = require('node:assert/strict');
const DE = require('../decision-engine.js');
const RULES = require('../decision-rules.js');

const base = (over = {}) => ({
  athlete_id: 'sint-2', as_of: '2027-02-07', review_week_start: '2027-02-01', target_week_start: '2027-02-08',
  athlete: { mode: 'running', mode_confirmed: true, is_minor: false, objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok', restrictions_known: true },
  days_since_last_run_as_of: 1, recent_sessions: [{ ref: 'w1', date: '2027-02-02', discipline: 'run', label: 'Rodaje', minutes: 40, planned_minutes: 40, rpe: 4, rpe_expected_max: 5 }],
  pain: { recent: [], history: [] }, restrictions: [], restrictions_status: 'ok', reservations: [], availability: [], football: { scheduled: [] },
  history: { avg_run_minutes: 150, recent_run_minutes: 150, minutes_by_discipline: { run: 150 }, consistent_weeks: 6, weeks_with_data: 6 },
  recovery: { status: 'good', good: true, poor: false, failing: [] }, adherence: { required_due: 4, done: 4, pct: 100, volume_pct: 100, key_due: 1, key_missed: 0, unconfirmed: 0 }, ...over,
});
const strength = (over = {}) => ({ workout_date: '2027-02-08', sport: 'Strength', is_strength: true, title: 'Fuerza dirigida', planned_duration_min: 60, blocks: [{ type: 'runflow_meta', guided_gym: true }], ...over });
const gym = { reservations: [{ date: '2027-02-08', duration_min: 60, kind: 'guided_strength', required: true, start_local: '18:00' }] };
const codesOf = (s, ws) => DE.sportingCheck({ workouts: ws, decision: DE.decide(s), signals: s, referenceRunMinutes: 150, explicitPlan: true }).reasons.map(r => r.code);

test('C9 · umbrales centralizados y versionados; la decisión los lleva', () => {
  const d = DE.decide(base());
  assert.equal(d.ruleset_version, RULES.RULESET_VERSION);
  assert.deepEqual(d.rules, RULES.DEFAULT_RULES);
  assert.ok(Object.isFrozen(RULES.DEFAULT_RULES));
});

test('C1 · cumplimiento: volumen y sesiones clave también frenan; sin registro se pregunta, no se castiga', () => {
  assert.ok(DE.decide(base({ adherence: { required_due: 4, done: 4, pct: 100, volume_pct: 60, key_missed: 0 } })).reason_codes.includes('LOW_ADHERENCE'), 'minutos al 60 %');
  const key = DE.decide(base({ adherence: { required_due: 5, done: 4, pct: 80, volume_pct: 85, key_missed: 1 } }));
  assert.equal(key.decision, 'hold');
  assert.ok(key.reason_codes.includes('LOW_ADHERENCE'), 'falta la sesión clave');
  const unc = DE.decide(base({ adherence: { required_due: 5, done: 3, pct: 60, volume_pct: 60, key_missed: 0, unconfirmed: 2 } }));
  assert.equal(unc.decision, 'hold');
  assert.ok(unc.reason_codes.includes('ADHERENCE_UNCONFIRMED'));
  assert.ok(!unc.reason_codes.includes('LOW_ADHERENCE'));
});

test('C2 · dolor 1-2: caso dudoso, sin progresión automática ni bloqueo de intensidad', () => {
  const d = DE.decide(base({ pain: { recent: [{ date: '2027-02-05', pain: 1, area: 'gemelo' }], history: [] } }));
  assert.equal(d.decision, 'hold');
  assert.ok(!d.constraints.some(c => c.code === 'NO_INTENSITY_SYMPTOMS'));
  assert.ok(d.constraints.some(c => c.code === 'NO_PROGRESSION' && c.severity === 'warn'));
});

test('C2/C4 · dolor 3: la clase se conserva y la fuerza exigente se adapta (no se borra)', () => {
  const s = base({ ...gym, pain: { recent: [{ date: '2027-02-05', pain: 3, area: 'rodilla' }], history: [] } });
  assert.ok(codesOf(s, [strength({ rpe_target: 9 })]).includes('STRENGTH_PARTICIPATION_REQUIRED'));
  const ok = codesOf(s, [strength({ rpe_target: 9, blocks: [{ type: 'runflow_meta', guided_gym: true, participation: 'adapted' }] })]);
  assert.ok(!ok.some(c => ['STRENGTH_PARTICIPATION_REQUIRED', 'FIXED_COMMITMENT_CHANGED', 'FIXED_COMMITMENT_MISSING'].includes(c)), ok.join());
  assert.ok(codesOf(s, []).includes('FIXED_COMMITMENT_MISSING'), 'quitarla no es adaptarla');
});

test('C4 · reserva: hora exacta, sin duplicar, también en descarga', () => {
  const s = base(gym);
  assert.ok(codesOf(s, [strength({ start_time: '19:00' })]).includes('FIXED_COMMITMENT_CHANGED'), 'hora cambiada');
  assert.ok(!codesOf(s, [strength({ start_time: '18:00' })]).includes('FIXED_COMMITMENT_CHANGED'));
  assert.ok(codesOf(s, [strength(), strength({ title: 'Fuerza dirigida (2)' })]).includes('RESERVATION_DUPLICATED'));
  assert.ok(codesOf(s, [strength({ title: 'Fuerza dirigida · descarga', planned_duration_min: 40 })]).includes('FIXED_COMMITMENT_CHANGED'), 'la descarga no recorta la clase');
});

test('C3 · «mantener» normal conserva un margen; límites estrictos no', () => {
  const run = m => [{ workout_date: '2027-02-09', sport: 'Run', title: 'Rodaje suave', planned_duration_min: m, blocks: [] }];
  const hold = base({ recovery: { status: 'mixed', good: false, poor: false, failing: ['sueño'] } });
  assert.equal(DE.decide(hold).decision, 'hold');
  assert.ok(!codesOf(hold, run(160)).includes('VOLUME_ABOVE_TOLERANCE'), '160 ≤ 150 × 1,1');
  assert.ok(codesOf(hold, run(170)).includes('VOLUME_ABOVE_TOLERANCE'));
  const strict = base({ transition: { previous_decision: 'reassess', previous_codes: [] } });
  assert.ok(codesOf(strict, run(155)).includes('VOLUME_ABOVE_TOLERANCE'), 'transición: sin margen');
  assert.ok(!codesOf(base(), run(170)).includes('VOLUME_ABOVE_TOLERANCE'), 'si se permite progresar, no se limita aquí');
});

test('C5 · recuperación: falta de datos ≠ buena ni mala', () => {
  const m = (n7, n28, now, b) => ({ last7: { n: n7, mean: now }, prev28: { n: n28, mean: b } });
  const thin = DE.recoveryStatus({ sleep_h: m(2, 20, 6, 7.5), hrv: m(3, 20, 40, 62) });
  assert.equal(thin.status, 'insufficient_data');
  assert.equal(thin.good, null);
  assert.equal(thin.poor, null);
  assert.equal(DE.recoveryStatus({ sleep_h: m(6, 25, 7.4, 7.5), hrv: m(6, 25, 61, 62) }).status, 'good');
  assert.equal(DE.recoveryStatus({ sleep_h: m(6, 25, 6.4, 7.5), hrv: m(6, 25, 61, 62) }).status, 'mixed');
  assert.equal(DE.recoveryStatus({ sleep_h: m(6, 25, 6.4, 7.5), hrv: m(6, 25, 50, 62) }).status, 'poor');
  const d = DE.decide(base({ recovery: thin }));
  assert.equal(d.decision, 'hold', 'sin datos de recuperación no hay visto bueno para progresar');
  assert.ok(!d.reason_codes.includes('POOR_RECOVERY'));
});

test('C6 · vuelta individualizada: nivel, duración, actividad alternativa; nunca progresión automática', () => {
  const rel = days => [{ id: 'r', text: 'Aquiles', released_at: '2027-02-05', days_since_release: 2, restricted_days: days }];
  const g1 = DE.returnGuidance(base({ recently_released: rel(10) }));
  assert.equal(g1.window_days, 14);
  assert.equal(g1.reference_fraction, 0.5);
  assert.equal(g1.automatic_progression, false);
  assert.equal(DE.returnGuidance(base({ recently_released: rel(40) })).window_days, 21, 'restricción larga');
  assert.equal(DE.returnGuidance(base({ recently_released: rel(10), athlete: { ...base().athlete, experience: 'nuevo' } })).window_days, 21, 'nivel inicial');
  assert.equal(DE.returnGuidance(base({ recently_released: rel(10), history: { ...base().history, minutes_by_discipline: { run: 0, bike: 120 } } })).reference_fraction, 0.7, 'mantuvo bici');
  const d = DE.decide(base({ recently_released: rel(10) }));
  assert.equal(d.decision, 'hold');
  assert.ok(d.reasons.find(r => r.code === 'RETURN_AFTER_RESTRICTION').return_guidance);
});

test('C7 · zonas: a los 28 días se revisan; con evidencia reciente coherente no se bloquea la intensidad exacta', () => {
  const supported = DE.decide(base({ zones: { last_measurement_days_ago: 40, threshold_active_sec_km: 270, threshold_estimated_sec_km: 272, source: 'Intervals' } }));
  assert.ok(supported.reason_codes.includes('ZONES_REVIEW_DUE'));
  assert.ok(!supported.constraints.some(c => c.code === 'NO_EXACT_INTENSITY_FROM_STALE_REFERENCE'));
  const unsupported = DE.decide(base({ zones: { last_measurement_days_ago: 40, threshold_active_sec_km: 270, threshold_estimated_sec_km: null } }));
  assert.ok(unsupported.constraints.some(c => c.code === 'NO_EXACT_INTENSITY_FROM_STALE_REFERENCE'), 'sin evidencia reciente: se pide confirmar');
  const fresh = DE.decide(base({ zones: { last_measurement_days_ago: 10, threshold_active_sec_km: 270, threshold_estimated_sec_km: 271 } }));
  assert.ok(!fresh.reason_codes.some(c => ['ZONES_REVIEW_DUE', 'STALE_ZONES'].includes(c)));
});
