// node scripts/test-daily-signal.cjs
const assert = require('assert');
const S = require('../public/js/daily-signal.js');

// 30 días «normales»: 8 h 18 de sueño, pulso 45, forma +6.
const rows = [];
for (let d = '2026-11-27'; d <= '2026-12-26'; d = S.addDays(d, 1)) rows.push({ metric_date: d, sleep_sec: 8.3 * 3600, resting_hr: 45, form: 6, hrv: null });

// 1) Caso real de Urtzi el 27 dic: 10 h 18 de sueño y pulso 49 (+4) → Suave.
rows.push({ metric_date: '2026-12-27', sleep_sec: 10.3 * 3600, resting_hr: 49, form: 6.1 });
let s = S.computeSignal({ rows, date: '2026-12-27' });
assert.strictEqual(s.level, 'suave');
assert.strictEqual(s.headline, 'Has dormido mucho, pero tu pulso en reposo está alto. Hoy, suave.');
assert.strictEqual(Math.round(s.baselines.resting_hr), 45);
assert.strictEqual(s.reasons.find(r => r.key === 'rhr').diff, 4);
assert.strictEqual(s.reasons.find(r => r.key === 'hrv').status, 'none');

// 2) Todo normal y forma fresca → Aprieta; con chequeo 3 → Normal.
rows.push({ metric_date: '2026-12-28', sleep_sec: 8.2 * 3600, resting_hr: 45, form: 7 });
assert.strictEqual(S.computeSignal({ rows, date: '2026-12-28' }).level, 'aprieta');
assert.strictEqual(S.computeSignal({ rows, date: '2026-12-28', checkin: 3 }).level, 'normal');
// chequeo 2 → Suave
assert.strictEqual(S.computeSignal({ rows, date: '2026-12-28', checkin: 2 }).level, 'suave');

// 3) Pulso +6 → dos niveles: Descansa. Pulso +3 y poco sueño → Descansa.
rows.push({ metric_date: '2026-12-29', sleep_sec: 8 * 3600, resting_hr: 51, form: 2 });
assert.strictEqual(S.computeSignal({ rows, date: '2026-12-29' }).level, 'descansa');
rows.push({ metric_date: '2026-12-30', sleep_sec: 6.5 * 3600, resting_hr: 48, form: 2 });
s = S.computeSignal({ rows, date: '2026-12-30' });
assert.strictEqual(s.level, 'descansa');
assert.strictEqual(s.headline, 'Has dormido poco y tu pulso en reposo está alto. Hoy, descansa.');

// 4) Sin datos del reloj ni chequeo → sin señal. Solo chequeo (Liher, sin reloj) → señal con el chequeo.
assert.strictEqual(S.computeSignal({ rows: [], date: '2026-12-28' }).level, null);
assert.strictEqual(S.computeSignal({ rows: [], date: '2026-12-28', checkin: 4 }).level, 'normal');
assert.strictEqual(S.computeSignal({ rows: [], date: '2026-12-28', checkin: 1 }).level, 'suave');

// 5) Sueño de hoy aún sin llegar: se decide con el pulso y se marca como parcial.
rows.push({ metric_date: '2026-12-31', resting_hr: 45, form: 1 });
s = S.computeSignal({ rows, date: '2026-12-31' });
assert.strictEqual(s.level, 'normal');
assert.strictEqual(s.partial, true);

// 6) Variabilidad: si llega y cae un 15 % → baja un nivel.
const h = [];
for (let d = '2026-12-01'; d <= '2026-12-20'; d = S.addDays(d, 1)) h.push({ metric_date: d, sleep_sec: 28800, resting_hr: 50, hrv: 60 });
h.push({ metric_date: '2026-12-21', sleep_sec: 28800, resting_hr: 50, hrv: 48 });
assert.strictEqual(S.computeSignal({ rows: h, date: '2026-12-21' }).level, 'suave');

// 7) Historia de 14 días y consejo para la sesión.
const hist = S.history({ rows, date: '2026-12-30', days: 14 });
assert.strictEqual(hist.length, 14);
assert.deepStrictEqual(hist.slice(-4).map(x => x.level), ['suave', 'aprieta', 'descansa', 'descansa']);
assert.strictEqual(S.sessionAdvice('suave', { planned_duration_min: 50, hard: false }).minutes, 40);
assert.ok(S.sessionAdvice('suave', { planned_duration_min: 60, hard: true }).text.includes('rodaje suave de 50 min'));
assert.strictEqual(S.sessionAdvice('normal', { planned_duration_min: 50 }), null);
console.log('daily-signal: OK');
