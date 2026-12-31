'use strict';
// Auditoría de arquitectura · criterio H (decisión de Urtzi, 2026-12-31): con una prohibición expresa de aumentar la
// carga, el límite es estricto. Con 30 min confirmados de bici, 31 se bloquea. Datos sintéticos.
const test = require('node:test');
const assert = require('node:assert/strict');
const DE = require('../decision-engine.js');
const check = (minutes, kind = 'bike', sport = 'Ride', base = 30) => DE.sportingCheck({
  workouts: [{ workout_date: '2027-01-05', sport, title: kind, planned_duration_min: minutes, ...(kind === 'strength' ? { is_strength: true } : {}) }],
  decision: { decision: 'hold', reason_codes: [], constraints: [{ code: 'NO_INCREASE_SCOPE', severity: 'block', scope: [kind] }] },
  reservations: [], signals: { athlete: { mode: 'running' }, history: { minutes_by_discipline: { [kind]: base } }, availability: [] }, explicitPlan: true,
});
const blocked = r => r.reasons.some(x => x.code === 'EXPOSURE_INCREASE_BLOCKED');

test('H · Bici con orden de no aumentar desde 30 min: 30 pasa; 31, 35 y 36 se bloquean', () => {
  assert.equal(blocked(check(30)), false);
  for (const m of [31, 35, 36]) assert.equal(blocked(check(m)), true, `${m} min`);
});

test('H · El mismo límite estricto para cualquier disciplina con prohibición expresa (fuerza)', () => {
  assert.equal(blocked(check(30, 'strength', 'Strength')), false);
  assert.equal(blocked(check(31, 'strength', 'Strength')), true);
});

test('H · El motivo deja trazado el límite y lo previsto', () => {
  const r = check(31).reasons.find(x => x.code === 'EXPOSURE_INCREASE_BLOCKED');
  assert.deepEqual([r.planned, r.reference, r.discipline], [31, 30, 'bike']);
  assert.match(r.text, /límite estricto/);
});
