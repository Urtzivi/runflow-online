// RunFlow · Informes: regresiones de la revisión del PR 204 ampliadas con los casos de borde que pide la orden
// (00_ORDEN_PR204). Solo datos sintéticos, sin servidor ni red.
// Uso: node --test scripts/test-informes-regresiones.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../public/js/training-reports-model.js');

const athlete = { id: 'synthetic' };
const obs = (indicator, value, date, patch = {}) => ({ id: `${indicator}-${date}-${value}`, discipline: 'run', indicator, unit: 's_km', value, effective_date: date, status: 'accepted', method: 'Lactato', protocol: 'P1', protocol_version: '1', terrain: 'llano', ...patch });
function session({ title = 'Series LT2', link = 'LT2', reps = [256, 256, 256], range = { min: 254, max: 258 }, observations = [obs('LT2', 256, '2026-11-27')], planned = '2026-12-15', activity = {}, sport = 'Run', log = { status: 'completed', actual_duration_min: 50, rpe: 6, comment: 'Bien' }, reflection = null, power = null } = {}) {
  const meta = link ? [{ type: 'runflow_meta', threshold_link: link }] : [];
  return R.buildSessionReport({
    athlete, today: '2027-01-02', cutoff: '2027-01-02T12:00:00Z', log, reflection, observations,
    workout: { id: 'w1', title, sport, workout_date: planned, manual_log: log, execution_status: 'completed', blocks: [{ type: 'central', repetitions: reps.length, work_value: 8, work_unit: 'm' }, ...meta] },
    activities: [{ id: 'a1', sport, activity_date: planned, duration_sec: 3000, ...(power !== null ? { raw_summary: { icu_average_watts: power } } : {}), ...activity }],
    blocks: { segmentation: 'intervals', blocks: reps.map((p, i) => ({ n: i + 1, main_work: true, kind: 'work', duration_seconds: 480, planned_duration_seconds: 480, pace_sec_per_km: p, target: range ? { pace: range } : null })) },
  });
}
const worked = r => r.athlete_view.sections.find(s => s.id === 'trabajado').text;

// ---------- 1. Banda aprobada y repeticiones observadas ----------
test('01b · series mixtas: se describen una a una, sin afirmar cercanía y con la exposición desconocida', () => {
  const r = session({ reps: [256, 255, 250] });
  assert.equal(r.threshold.near, null);
  assert.equal(r.threshold.band_result, 'mixto');
  assert.deepEqual(r.threshold.band.inside, [1, 2]);
  assert.equal(r.threshold.exposure, 'desconocida');
  assert.match(worked(r), /La 1\.ª y la 2\.ª serie quedaron dentro de la banda prevista para LT2/);
  assert.match(worked(r), /la 3\.ª fue más rápida \(4 s\/km\)/);
  assert.match(worked(r), /Sin el registro continuo no sabemos cuánto tiempo/);
  assert.doesNotMatch(worked(r), /compatible con ese objetivo/);
});
test('01c · sin vínculo estructurado, el texto del título no basta para afirmar cercanía', () => {
  const r = session({ link: null, reps: [256, 256, 256] });
  assert.equal(r.threshold.near, null);
  assert.equal(r.threshold.target.indicator, 'LT2');
  assert.equal(r.threshold.target.source, 'texto');
});
test('01d · sin ritmo por serie, la banda queda «sin dato» y no se inventa un margen', () => {
  const r = session({ reps: [null, null, null] });
  assert.equal(r.threshold.near, null);
  assert.notEqual(r.threshold.band_result, 'todas');
});

// ---------- 2. Indicador concreto ----------
test('02b · «umbral» a secas no se convierte en LT2', () => {
  const r = session({ title: 'Series de umbral', link: null, reps: [250, 250, 250] });
  assert.equal(r.threshold.target.indicator, null);
  assert.equal(r.threshold.target.ambiguous, true);
  assert.doesNotMatch(worked(r), /segundo umbral/);
  assert.match(worked(r), /no indica a qué umbral/);
  assert.ok(r.coach_annex.review_criteria.some(t => /LT1, LT2, VT1 o VT2/.test(t)));
});
test('02c · «primer umbral» sin más puede ser LT1 o VT1: ambiguo; VT1 explícito se conserva', () => {
  assert.deepEqual(R.thresholdTarget({ title: 'Rodaje en primer umbral' }).candidates, ['LT1', 'VT1']);
  assert.equal(R.thresholdTarget({ title: 'Bloque VT1' }).indicator, 'VT1');
  assert.equal(R.thresholdTarget({ title: 'Umbral', blocks: [{ type: 'runflow_meta', threshold_link: 'VT2' }] }).indicator, 'VT2');
  // El dato estructurado manda sobre el texto.
  assert.equal(R.thresholdTarget({ title: 'Series LT2', threshold_link: 'LT1' }).indicator, 'LT1');
});

// ---------- 3. Igualdad, tres resultados y potencia ----------
test('03b · ritmo: por debajo, coincide y por encima con la diferencia en s/km', () => {
  assert.deepEqual(R.relationTo(260, 256, 's_km').relation, 'por_debajo');
  assert.deepEqual(R.relationTo(256, 256, 's_km').relation, 'coincide');
  assert.deepEqual(R.relationTo(250, 256, 's_km').relation, 'por_encima');
  assert.equal(R.relationTo(260, 256, 's_km').text, '4 s/km más lento');
  assert.equal(R.relationTo(null, 256, 's_km').relation, null);
});
test('03c · potencia: mismo signo que la intensidad, sin mezclar con el ritmo', () => {
  assert.equal(R.relationTo(230, 230, 'w').relation, 'coincide');
  assert.equal(R.relationTo(220, 230, 'w').relation, 'por_debajo');
  assert.equal(R.relationTo(220, 230, 'w').text, '10 W menos');
  assert.equal(R.relationTo(240, 230, 'w').text, '10 W más');
  const r = session({ sport: 'Ride', title: 'Umbral LT2 en bici', link: null, reps: [null], range: null, observations: [obs('LT2', 230, '2026-11-27', { discipline: 'ride', unit: 'w' })], power: 230 });
  assert.equal(r.threshold.relation.LT2.relation, 'coincide');
  assert.match(worked(r), /coincidió con tu LT2 \(230 W/);
  assert.doesNotMatch(worked(r), /por (encima|debajo)/);
});

// ---------- 4. Cabecera del mes desde las tarjetas ----------
const monthly = (observations, extra = {}) => R.buildMonthReport({ athlete, month: '2026-12', discipline: 'run', observations, cutoff: '2027-01-02T09:00:00Z', ...extra });
test('04b · un solo umbral nuevo comparable y el otro sin prueba: titular del nuevo y el otro fechado', () => {
  const r = monthly([obs('LT1', 306, '2026-11-27'), obs('LT2', 256, '2026-11-27'), obs('LT2', 252, '2026-12-28')]);
  assert.equal(r.athlete_view.headline, 'Más rápido en LT2');
  assert.match(r.athlete_view.summary, /LT1 sigue con la referencia del 27 nov/);
});
test('04c · comparación no mensual: se dice como tal', () => {
  const r = monthly([obs('LT2', 258, '2026-09-20'), obs('LT2', 252, '2026-12-28')]);
  assert.equal(r.metrics.cards.find(c => c.indicator === 'LT2').state, 'ultima_comparacion');
  assert.match(r.athlete_view.kicker, /Comparación no mensual/);
  assert.match(r.athlete_view.headline, /desde tu prueba de septiembre/);
});
test('04d · sin ninguna prueba y sin prueba nueva: mensajes distintos', () => {
  assert.equal(monthly([]).athlete_view.headline, 'Todavía no hay una prueba de umbrales');
  assert.match(monthly([obs('LT2', 256, '2026-10-27')]).athlete_view.kicker, /Sin nueva evaluación/);
});

// ---------- 5. Comparabilidad demostrada ----------
test('05b · un protocolo conocido y otro desconocido tampoco se restan; los valores se muestran por separado', () => {
  const r = monthly([obs('LT2', 256, '2026-11-27'), obs('LT2', 252, '2026-12-28', { protocol: null })]);
  const c = r.metrics.cards.find(x => x.indicator === 'LT2');
  assert.equal(c.state, 'no_comparable');
  assert.equal(c.comparison.reason, 'protocolo_desconocido');
  const card = r.athlete_view.sections.find(s => s.id === 'card-LT2');
  assert.match(card.text, /27 nov: 4:16\/km/); assert.match(card.text, /28 dic: 4:12\/km/);
  assert.match(r.athlete_view.kicker, /Comparación imposible/);
});
test('05c · mediciones no válidas y pendientes de aceptar no cuentan como referencia', () => {
  const r = monthly([obs('LT2', 256, '2026-11-27'), obs('LT2', 240, '2026-12-10', { quality: 'no_valida' }), obs('LT2', 250, '2026-12-28', { status: 'observation' })]);
  const c = r.metrics.cards.find(x => x.indicator === 'LT2');
  assert.equal(c.state, 'sin_nueva_evaluacion');
  assert.equal(c.pending.length, 1); assert.equal(c.invalid.length, 1);
  assert.ok(r.coach_annex.pending_data.some(t => /pendientes de aceptar/.test(t)));
  assert.match(r.athlete_view.sections.find(s => s.id === 'sabemos').text, /pendientes de que tu entrenador las revise/);
  assert.equal(R.referenceAt([obs('LT2', 250, '2026-12-28', { status: 'observation' })], { indicator: 'LT2', discipline: 'run', date: '2026-12-31' }), null);
});

// ---------- 6. Evidencia nueva en las series propias ----------
test('06b · duplicados, ventanas solapadas con alguna sesión nueva, misma fecha y cobertura desconocida', () => {
  const s = (date, pace, runs) => ({ date, ref_hr: 135, pace_s_km: pace, runs, method: 'fijo' });
  const dup = R.seriesMonth([s('2026-11-30', 314, ['a', 'b']), s('2026-12-31', 310, ['a', 'a', 'b', 'b'])], { month: '2026-12', indicator: 'EFFICIENCY_HR' });
  assert.equal(dup.comparable, false); assert.equal(dup.reason, 'sin_evidencia_nueva');
  const overlap = R.seriesMonth([s('2026-11-30', 314, ['a', 'b', 'c']), s('2026-12-31', 310, ['b', 'c', 'd'])], { month: '2026-12', indicator: 'EFFICIENCY_HR' });
  assert.equal(overlap.comparable, true); assert.equal(overlap.new_runs, 1); assert.equal(overlap.overlap_runs, 2); assert.equal(overlap.gain_s_km, 4);
  const unknown = R.seriesMonth([{ date: '2026-11-30', ref_hr: 135, pace_s_km: 314 }, { date: '2026-12-31', ref_hr: 135, pace_s_km: 310 }], { month: '2026-12', indicator: 'EFFICIENCY_HR' });
  assert.equal(unknown.comparable, false); assert.equal(unknown.reason, 'cobertura_desconocida');
});
test('06c · el mes conserva la última cifra fechada y dice que falta información', () => {
  const eff = [{ date: '2026-11-30', ref_hr: 135, pace_s_km: 314, runs: ['a', 'b'] }, { date: '2026-12-31', ref_hr: 135, pace_s_km: 314, runs: ['a', 'b'] }];
  const r = monthly([obs('LT2', 256, '2026-11-27')], { efficiency: eff, estimates: eff.map(x => ({ ...x, method: 'modelo' })) });
  const card = r.athlete_view.sections.find(s => s.id === 'eficiencia');
  assert.equal(card.tag, 'Sin datos nuevos');
  assert.match(card.text, /no entró ningún rodaje nuevo/); assert.match(card.text, /30 nov/);
  assert.match(r.athlete_view.details.find(d => /umbral estimado/.test(d.q)).a, /No es una evaluación nueva/);
});

// ---------- 7. Huella de fuentes ----------
test('07b · la huella cambia con la reflexión compartida y nunca con la nota privada', () => {
  const base = { plan_variant: 'A', planned_reps: 3, done_reps: 3, legs_load: 2 };
  const a = session({ reflection: base }), b = session({ reflection: { ...base, legs_load: 4 } });
  assert.notEqual(a.source_fingerprint, b.source_fingerprint);
  const c = session({ reflection: { ...base, private_note: 'secreto' } });
  assert.equal(a.source_fingerprint, c.source_fingerprint);
  assert.doesNotMatch(JSON.stringify(c), /secreto/);
});

// ---------- 8. Fechas: realizada frente a prevista y zona horaria ----------
test('08b · caso inverso: prevista el 15 y hecha el 17; usa la referencia del 16 (anterior a la ejecución) y no la del 18', () => {
  const r = session({ planned: '2026-12-15', activity: { activity_date: '2026-12-17' }, observations: [obs('LT2', 256, '2026-11-27'), obs('LT2', 252, '2026-12-16'), obs('LT2', 248, '2026-12-18')] });
  assert.equal(r.threshold.references_used.find(x => x.indicator === 'LT2').date, '2026-12-16');
  assert.equal(r.dates.planned, '2026-12-15'); assert.equal(r.dates.actual, '2026-12-17'); assert.equal(r.dates.moved_days, 2);
  assert.equal(r.period.start, '2026-12-17');
  assert.deepEqual(r.threshold.plan_references.map(x => x.date), ['2026-11-27']);
  assert.ok(r.athlete_view.sections.find(s => s.id === 'previsto').rows.some(x => /Prevista el 15 dic · hecha el 17 dic/.test(x.value)));
});
test('08c · zona horaria: cuenta la hora local de inicio, no la fecha UTC', () => {
  // Empieza a las 00:30 del 16 en Madrid (23:30 del 15 en UTC). Hay una prueba el 16: sí es anterior o igual.
  const late = session({ planned: '2026-12-16', activity: { activity_date: '2026-12-15T23:30:00Z', raw_summary: { start_date_local: '2026-12-16T00:30:00' } }, observations: [obs('LT2', 256, '2026-11-27'), obs('LT2', 250, '2026-12-16')] });
  assert.equal(late.dates.actual, '2026-12-16');
  // Empieza a las 23:30 del 15 en Madrid (22:30 UTC): la prueba del 16 es posterior y no se usa.
  const early = session({ planned: '2026-12-16', activity: { activity_date: '2026-12-15T22:30:00Z', raw_summary: { start_date_local: '2026-12-15T23:30:00' } }, observations: [obs('LT2', 256, '2026-11-27'), obs('LT2', 250, '2026-12-16')] });
  assert.equal(early.dates.actual, '2026-12-15');
  assert.equal(early.threshold.references_used.find(x => x.indicator === 'LT2').date, '2026-11-27');
});

// ---------- Historial de 3, 6 y 12 meses ----------
function monthRow(month, { lt2 = null, method = 'Lactato', protocol = 'P1', eff = null, est = null, revision = 1, discipline = 'run' } = {}) {
  const obsList = lt2 === null ? [] : [obs('LT2', lt2, `${month}-20`, { method, protocol })];
  const rpt = R.buildMonthReport({ athlete, month, discipline, observations: obsList, efficiency: eff === null ? [] : [{ date: `${month}-28`, ref_hr: 135, pace_s_km: eff, runs: [`${month}-r`], method: 'fijo' }], estimates: est === null ? [] : [{ date: `${month}-28`, pace_s_km: est, runs: [`${month}-r`], method: 'modelo' }] });
  return { period_start: `${month}-01`, discipline, revision, report: rpt };
}
const year = () => {
  const rows = [];
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  months.forEach((m, i) => {
    if (m === '2026-04') return; // hueco: mes sin cierre publicado (retirado o nunca publicado)
    if (m === '2026-07') { rows.push(monthRow(m)); return; } // mes publicado sin datos
    rows.push(monthRow(m, { lt2: 262 - i, method: i >= 8 ? 'Ventilatorio' : 'Lactato', protocol: i >= 8 ? 'Rampa' : 'P1', eff: 320 - i, est: 250 - i }));
  });
  rows.push(monthRow('2026-12', { lt2: 240, discipline: 'ride' }));
  return rows;
};
test('historial · 12 meses con huecos, mes sin datos y cambio de método que corta la serie', () => {
  const h = R.monthHistory(year(), { discipline: 'run', series: 'LT2', months: 12, until: '2026-12' });
  assert.equal(h.points.length, 12); assert.equal(h.family, 'prueba');
  assert.equal(h.points.find(p => p.month === '2026-04').state, 'sin_informe');
  assert.equal(h.points.find(p => p.month === '2026-07').state, 'sin_dato');
  const sep = h.points.find(p => p.month === '2026-09');
  assert.equal(sep.break, true); assert.match(sep.break_text, /empieza de nuevo/);
  assert.equal(h.points.find(p => p.month === '2026-03').delta, 1, 'marzo frente a febrero: 1 s/km más rápido');
  assert.equal(h.points.find(p => p.month === '2026-05').since, '2026-03', 'tras un hueco se compara con el último punto, sin rellenar');
  // La bici no se mezcla.
  assert.ok(!h.points.some(p => p.value === 240));
});
test('historial · 3 y 6 meses y familias separadas (eficiencia y estimación no son pruebas)', () => {
  const rows = year();
  assert.equal(R.monthHistory(rows, { series: 'LT2', months: 3, until: '2026-12' }).points.length, 3);
  assert.equal(R.monthHistory(rows, { series: 'LT2', months: 6, until: '2026-12' }).points.map(p => p.month)[0], '2026-07');
  const e = R.monthHistory(rows, { series: 'EFFICIENCY_HR', months: 12, until: '2026-12' });
  assert.equal(e.family, 'eficiencia'); assert.equal(e.points.find(p => p.month === '2026-12').label, '5:09/km');
  const m = R.monthHistory(rows, { series: 'THRESHOLD_ESTIMATE', months: 12, until: '2026-12' });
  assert.equal(m.family, 'estimacion'); assert.ok(m.points.every(p => p.state !== 'dato' || p.method === 'modelo'));
  assert.ok(R.monthHistory(rows, { series: 'LT2', until: '2026-12' }).available.includes('EFFICIENCY_HR'));
});
