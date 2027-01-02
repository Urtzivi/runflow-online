// RunFlow · Informes: servicio con almacén en memoria (sin servidor ni red). Cubre la revisión del PR 204:
// comentario compartido y reflexión tardía (caso 07 con el servicio), cierre programado por disciplina, idempotencia,
// reintentos, datos tardíos, cierres coincidentes, nada se publica solo, y el historial con un informe retirado.
// Uso: node --test scripts/test-informes-cierres.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTrainingReports, REFLECTION_COLUMNS } = require('../training-reports.js');

const TODAY = '2027-01-02';
function world({ env = { RUNFLOW_REPORTS: 'draft' } } = {}) {
  const demo = { training_reports: [], training_report_events: [], athlete_report_notices: [], threshold_observations: [], session_reflections: [], activities: [] };
  const w = (id, date, title, sport = 'Run', extra = {}) => ({ id, workout_date: date, title, sport, execution_status: 'completed', status: 'published', planned_duration_min: 50, blocks: [{ type: 'central', repetitions: 1, work_value: 50, work_unit: 'm' }], manual_log: { status: 'completed', actual_duration_min: 50, rpe: 5, comment: 'Bien' }, activities: [], ...extra });
  const weeks = [
    { week_start: '2026-12-21', status: 'published', workouts: [w('w-run', '2026-12-22', 'Rodaje'), w('w-ride', '2026-12-24', 'Bici suave', 'Ride'), w('w-trail', '2026-12-26', 'Trail largo', 'TrailRun')], unplanned_activities: [] },
    { week_start: '2026-12-28', status: 'published', workouts: [], unplanned_activities: [] },
  ];
  const act = (id, date, sport, workout_id = null) => ({ id, intervals_activity_id: id, athlete_id: 'a1', sport, name: sport, activity_date: date, duration_sec: 3000, distance_m: 9000, avg_hr: 140, workout_id, raw_summary: { start_date_local: `${date}T09:00:00` } });
  demo.activities.push(act('x-run', '2026-12-22', 'Run', 'w-run'), act('x-ride', '2026-12-24', 'Ride', 'w-ride'), act('x-trail', '2026-12-26', 'TrailRun', 'w-trail'));
  const faults = { weeks: 0 };
  const api = createTrainingReports({
    DEMO_MODE: true, getDemo: () => demo, saveDemo: () => {}, env, localDate: () => TODAY, now: () => new Date('2027-01-02T05:00:00Z'), localHour: () => 5,
    listCalendarWeeks: async (id, from, to) => { if (faults.weeks > 0) { faults.weeks -= 1; throw new Error('fetch failed'); } return weeks.filter(x => x.week_start >= from && x.week_start <= to); },
    rawActivities: async (id, from, to) => demo.activities.filter(a => a.activity_date >= from && a.activity_date <= to).map(a => JSON.parse(JSON.stringify(a))),
    findWorkout: async (id, wid) => weeks.flatMap(x => x.workouts).find(x => x.id === wid) || null,
    athleteZones: async () => ({}), journey: async () => ({}), athleteInfo: async () => ({}),
    periodsFor: async () => ({ mesocycles: [{ id: 'm1', name: 'Base', start_date: '2026-11-30', end_date: '2026-12-27', success_criteria: [] }], seasons: [{ id: 's1', name: 'Temporada', start_date: '2026-10-05', end_date: '2026-12-27' }] }),
    ensureCoachAccess: async () => {}, coachAthleteIds: async () => ['a1'], allAthleteIds: async () => ['a1'],
  });
  return { api, demo, weeks, faults, act };
}

test('07 · servicio: cambiar solo el comentario compartido actualiza el borrador; aprobado → revisión nueva; sin duplicar', async () => {
  const { api, demo, weeks } = world();
  const first = await api.generate('a1', 'session', { workout_id: 'w-run' });
  assert.equal(first.action, 'created');
  weeks[0].workouts[0].manual_log.comment = 'Tuve que parar al acabar';
  const second = await api.generate('a1', 'session', { workout_id: 'w-run' });
  assert.equal(second.action, 'updated');
  assert.equal(second.row.report.coach_annex.athlete_comment, 'Tuve que parar al acabar');
  assert.equal(demo.training_reports.length, 1);
  await api.transition(second.row, 'approve', 'coach');
  weeks[0].workouts[0].manual_log.comment = 'Y me dolía un poco la rodilla';
  const third = await api.generate('a1', 'session', { workout_id: 'w-run' });
  assert.equal(third.action, 'new_revision');
  assert.equal(demo.training_reports.filter(r => r.report_key === first.row.report_key).length, 2);
  assert.ok(demo.training_reports.every(r => r.publication_status === 'unpublished'));
});

test('07 · servicio: la reflexión ampliada que llega después actualiza el mismo borrador; la nota privada no entra ni cambia nada', async () => {
  const { api, demo } = world();
  await api.generate('a1', 'session', { workout_id: 'w-run' });
  demo.session_reflections.push({ athlete_id: 'a1', workout_id: 'w-run', legs_load: 4, plan_variant: 'A', planned_reps: 1, done_reps: 1, private_note: 'NOTA PRIVADA' });
  const upd = await api.generate('a1', 'session', { workout_id: 'w-run' });
  assert.equal(upd.action, 'updated');
  assert.equal(demo.training_reports.length, 1);
  demo.session_reflections[0].private_note = 'OTRA NOTA PRIVADA';
  assert.equal((await api.generate('a1', 'session', { workout_id: 'w-run' })).action, 'unchanged', 'editar la nota privada no cambia el informe');
  assert.doesNotMatch(JSON.stringify(demo.training_reports), /NOTA PRIVADA/);
  assert.ok(!REFLECTION_COLUMNS.includes('private_note'));
});

test('cierre programado: apagado por defecto; con el interruptor, un borrador por periodo y un mes por disciplina', async () => {
  const off = world();
  assert.equal(await off.api.tick(5), null, 'sin RUNFLOW_REPORTS_SCHEDULE no hace nada');
  assert.equal(off.api.config().schedule, false);
  const { api, demo } = world({ env: { RUNFLOW_REPORTS: 'draft', RUNFLOW_REPORTS_SCHEDULE: 'on' } });
  assert.equal(await api.tick(2), null, 'antes de la hora no corre');
  const run = await api.tick(5);
  const byType = t => run.results.filter(r => r.type === t);
  assert.equal(byType('week').length, 1);
  assert.deepEqual(byType('month').map(r => r.ref.discipline).sort(), ['ride', 'run', 'trail']);
  assert.equal(byType('block').length, 1); assert.equal(byType('season').length, 1);
  assert.equal(run.retry, 0);
  // Cada mes con lo suyo: el modelo de carrera no entra en bici ni en trail; la actividad contada es de su disciplina.
  const months = demo.training_reports.filter(r => r.type === 'month');
  const ride = months.find(r => r.discipline === 'ride').report;
  assert.equal(ride.metrics.efficiency.current, null);
  assert.ok(ride.coach_annex.method.some(t => /Actividades del mes usadas: 1\./.test(t)));
  // Nada se publica ni avisa solo.
  assert.ok(demo.training_reports.every(r => r.publication_status === 'unpublished' && r.review_status === 'draft'));
  assert.equal(demo.athlete_report_notices.length, 0);
  // Una pasada al día: la segunda llamada del mismo día no repite.
  assert.equal(await api.tick(6), null);
});

test('cierre programado: idempotente, dos disparos a la vez, reintento tras un fallo y datos tardíos', async () => {
  const { api, demo, faults, act } = world({ env: { RUNFLOW_REPORTS: 'draft', RUNFLOW_REPORTS_SCHEDULE: 'on' } });
  faults.weeks = 1; // la primera lectura del calendario falla
  const [a, b] = await Promise.all([api.scheduledClose({ today: TODAY }), api.scheduledClose({ today: TODAY })]);
  assert.strictEqual(a, b, 'dos disparos coinciden en una sola pasada');
  assert.ok(a.retry >= 1, 'el fallo queda para reintentar');
  assert.notEqual(api.schedule.lastDone, TODAY);
  const n = demo.training_reports.length;
  const again = await api.tick(5);
  assert.equal(again.retry, 0);
  assert.equal(api.schedule.lastDone, TODAY);
  assert.ok(demo.training_reports.length > n, 'el reintento crea lo que faltaba');
  const keys = demo.training_reports.map(r => `${r.report_key}#${r.revision}`);
  assert.equal(new Set(keys).size, keys.length, 'sin duplicados');
  const unchanged = await api.scheduledClose({ today: TODAY });
  assert.ok(unchanged.results.every(r => r.action === 'unchanged' || r.error === null && r.action === 'unchanged'));
  // Llega tarde un rodaje de diciembre: el borrador del mes de carrera se actualiza, sin tocar bici ni trail.
  demo.activities.push(act('x-late', '2026-12-30', 'Run'));
  const late = await api.scheduledClose({ today: TODAY });
  const m = late.results.filter(r => r.type === 'month');
  assert.equal(m.find(r => r.ref.discipline === 'run').action, 'updated');
  assert.equal(m.find(r => r.ref.discipline === 'ride').action, 'unchanged');
  assert.equal(m.find(r => r.ref.discipline === 'trail').action, 'unchanged');
});

test('historial del servicio: solo cierres publicados del atleta y la disciplina; un informe retirado deja hueco', async () => {
  const { api, demo } = world({ env: { RUNFLOW_REPORTS: 'on', RUNFLOW_REPORTS_PUBLISH: 'on' } });
  demo.threshold_observations.push(
    { id: 'o1', athlete_id: 'a1', discipline: 'run', indicator: 'LT2', unit: 's_km', value: 256, effective_date: '2026-11-27', status: 'accepted', method: 'Lactato', protocol: 'P1', protocol_version: '1' },
    { id: 'o2', athlete_id: 'a1', discipline: 'run', indicator: 'LT2', unit: 's_km', value: 252, effective_date: '2026-12-28', status: 'accepted', method: 'Lactato', protocol: 'P1', protocol_version: '1' });
  const nov = await api.generate('a1', 'month', { month: '2026-11', discipline: 'run' });
  const dec = await api.generate('a1', 'month', { month: '2026-12', discipline: 'run' });
  for (const g of [nov, dec]) { const ok = await api.transition(g.row, 'approve', 'coach'); await api.transition(ok, 'publish', 'coach'); }
  let h = await api.monthHistory('a1', { series: 'LT2', months: 3, until: '2026-12' });
  assert.deepEqual(h.points.map(p => p.state), ['sin_informe', 'dato', 'dato']);
  assert.equal(h.points[2].delta, 4);
  const decRow = demo.training_reports.find(r => r.id === dec.row.id);
  await api.transition(decRow, 'revoke', 'coach');
  h = await api.monthHistory('a1', { series: 'LT2', months: 3, until: '2026-12' });
  assert.equal(h.points[2].state, 'sin_informe', 'el retirado no aparece');
  const ride = await api.monthHistory('a1', { discipline: 'ride', series: 'FTP', months: 3, until: '2026-12' });
  assert.ok(ride.points.every(p => p.state === 'sin_informe'));
  assert.equal(api.config().publish, true);
});
