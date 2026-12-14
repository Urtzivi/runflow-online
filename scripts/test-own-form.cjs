// node scripts/test-own-form.cjs
const assert = require('assert');
const F = require('../public/js/own-form.js');

// Intervals: aptitud y fatiga diarias (como daily_metrics).
const rows = [];
for (let d = '2026-11-01'; d <= '2026-12-14'; d = F.addDays(d, 1)) rows.push({ metric_date: d, fitness: 10, fatigue: 2 });

// 1) Sin carga extra, la de RunFlow es exactamente la de Intervals.
let r = F.computeOwnForm({ intervalsRows: rows, extras: [], oldest: '2026-12-01', newest: '2026-12-14' });
assert.deepStrictEqual(r.latest.runflow.form, r.latest.intervals.form);
assert.strictEqual(r.latest.intervals.state, 'fresco');

// 2) Registros: manual sin reloj, actividad manual de la app, carga 0 estimada por RunFlow, actividad normal y paseo.
const records = [
  { type: 'manual', date: '2026-12-07', load: 45, workout: { is_strength: true, title: 'Fuerza' } },
  { type: 'intervals', date: '2026-12-09', load: 49, activity: { id: 'a1', intervals_activity_id: 'runflow-manual-x', sport: 'strength', name: 'Actividad manual · strength' } },
  { type: 'intervals', date: '2026-12-10', load: 60, activity: { id: 'a2', intervals_activity_id: 'i123', sport: 'Strength', name: 'Fuerza A' } },
  { type: 'intervals', date: '2026-12-11', load: 50, activity: { id: 'a3', intervals_activity_id: 'i124', sport: 'Run', name: 'Rodaje' } },
];
const activities = [
  { id: 'a2', intervals_activity_id: 'i123', load: 60, raw_summary: { runflow_load: { original_imported_load: 0 } } },
  { id: 'a3', intervals_activity_id: 'i124', load: 50, raw_summary: {} },
];
const walkDays = [{ date: '2026-12-13', walk: true, load: 30, steps: 17562 }, { date: '2026-12-12', walk: false, load: 0 }];
const extras = F.extraLoads({ records, activities, walkDays });
assert.deepStrictEqual(extras.map(e => [e.date, e.load, e.kind]), [
  ['2026-12-07', 45, 'manual'], ['2026-12-09', 49, 'manual'], ['2026-12-10', 60, 'estimated'], ['2026-12-13', 30, 'walk'],
]);

// 3) Con esa carga extra, la de RunFlow tiene más aptitud y bastante más fatiga: forma más baja.
r = F.computeOwnForm({ intervalsRows: rows, extras, checkins: [{ date: '2026-12-08', recovery: 2 }, { date: '2026-12-10', recovery: 3 }], oldest: '2026-12-01', newest: '2026-12-14' });
const L = r.latest;
assert(L.runflow.fitness > L.intervals.fitness && L.runflow.fitness - L.intervals.fitness < 5, 'aptitud sube poco');
assert(L.runflow.fatigue - L.intervals.fatigue > 10, 'fatiga sube bastante');
assert(L.runflow.form < L.intervals.form);
// Semana 7-13 dic: el atleta se sintió «normal» (2,5 de media) → acierta RunFlow, no Intervals.
const wk = r.weeks.find(w => w.start === '2026-12-07');
assert.strictEqual(wk.feel_state, 'normal');
assert.strictEqual(wk.intervals_state, 'fresco');
assert.strictEqual(wk.runflow_match, true);
assert.strictEqual(wk.extra_load, 184);
assert.deepStrictEqual(r.score, { weeks: 1, intervals: 0, runflow: 1 });
console.log('own-form OK', JSON.stringify(L));
