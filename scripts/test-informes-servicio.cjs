// RunFlow · Informes de entrenamiento: pruebas de integración en un entorno AISLADO (servidor en modo demostración con
// una copia sintética del estado en una carpeta temporal) y pruebas del servicio con fallos simulados.
// Cubre la tabla de 03_INTEGRACION_Y_PRUEBAS: doble sincronización, valoración posterior, doble fuente, datos
// privados y cambio de usuario, fallos de lectura y migración, mes frente a mesociclo, cambio de hora, datos
// posteriores, alertas, filtros de deporte y método, y desactivación. No hay correo: no existe ningún envío externo.
// Uso: node --test scripts/test-informes-servicio.cjs
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const R = require('../public/js/training-reports-model.js');
const { createTrainingReports, reportsConfig } = require('../training-reports.js');

const ROOT = path.join(__dirname, '..');
const TODAY = '2027-01-02';
let dir, server, PORT, BASE;
const SECRET = 'NOTA PRIVADA DE PRUEBA';

async function start(env = {}) {
  PORT = 8700 + Math.floor(Math.random() * 90); BASE = `http://127.0.0.1:${PORT}`;
  server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, NO_PROXY: '127.0.0.1', RUNFLOW_REPORTS: '', RUNFLOW_REPORTS_PUBLISH: '', RUNFLOW_REPORTS_PILOT: '', ...env }, stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('El servidor no arrancó');
}
async function stop() { if (!server) return; const s = server; server = null; await new Promise(r => { s.once('exit', r); s.kill(); }); }
async function call(user, method, url, body) {
  const response = await fetch(`${BASE}${url}`, { method, headers: { Cookie: `rf_demo_user=${user}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}
const state = () => JSON.parse(fs.readFileSync(path.join(dir, 'demo-state.json'), 'utf8'));
const athlete = key => state().athletes.find(a => a.id === `a-${key}`);
const prevWeek = (key, back) => athlete(key).microcycles.find(m => m.week_start === R.addDays(athlete(key).week.week_start, -7 * back));
const waitFor = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 80)); } return null; };

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-informes-'));
  execFileSync(process.execPath, [path.join(__dirname, 'fixtures/informes-demo.cjs'), dir, TODAY], { stdio: 'ignore' });
  const s = state();
  s.users.push({ id: 'u-coach2', email: 'otro@ejemplo.test', password: 'demo', display_name: 'Otro entrenador', roles: ['coach'], athlete_id: null });
  fs.writeFileSync(path.join(dir, 'demo-state.json'), JSON.stringify(s));
  await start();
});
after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });

test('configuración por defecto: en producción todo apagado y nadie en la lista de publicación', () => {
  const c = reportsConfig({}, false);
  assert.equal(c.mode, 'off'); assert.equal(c.publish, false); assert.deepEqual(c.pilot, []);
  const d = reportsConfig({}, true);
  assert.equal(d.mode, 'on'); assert.equal(d.publish, true);
});

test('doble sincronización y valoración posterior: una actividad, un borrador vigente, cero avisos hasta aprobar y uno después', async () => {
  const w = prevWeek('demo', 1).workouts.find(x => x.title === 'Caminar y correr' && x.workout_date === R.addDays(prevWeek('demo', 1).week_start, 3));
  const [a, b] = await Promise.all([1, 2].map(() => call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-demo', type: 'session', ref: { workout_id: w.id } })));
  assert.equal(a.status, 200, JSON.stringify(a.data)); assert.equal(b.status, 200);
  assert.deepEqual([a.data.action, b.data.action].sort(), ['created', 'unchanged']);
  let rows = state().training_reports.filter(r => r.report_key.includes(w.id));
  assert.equal(rows.length, 1);
  assert.ok(rows[0].report.coach_annex.pending_data.includes('Pendiente de sensaciones'));
  assert.equal((state().athlete_report_notices || []).length, 0);
  // Valoración posterior: el mismo borrador se actualiza (sin revisión nueva).
  const log = await call('u-demo', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 28, rpe: 4, feeling: 'bien' });
  assert.ok([200, 201].includes(log.status));
  const updated = await waitFor(() => { const r = state().training_reports.filter(x => x.report_key.includes(w.id)); return r.length === 1 && !r[0].report.coach_annex.pending_data.includes('Pendiente de sensaciones') ? r : null; });
  assert.ok(updated, 'el borrador se actualiza con la valoración');
  assert.equal(updated[0].revision, 1);
  assert.equal((state().athlete_report_notices || []).length, 0, 'sin avisos antes de aprobar');
  const id = updated[0].id;
  assert.equal((await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`)).status, 409, 'no se publica sin aprobar');
  assert.equal((await call('u-coach', 'POST', `/api/coach/reports/${id}/approve`)).status, 200);
  assert.equal((await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`)).status, 200);
  assert.equal((await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`)).status, 200);
  const notices = state().athlete_report_notices.filter(n => n.report_id === id);
  assert.equal(notices.length, 1, 'un único aviso interno');
  const mine = await call('u-demo', 'GET', '/api/athlete/reports');
  assert.equal(mine.data.reports.filter(r => r.id === id).length, 1);
  assert.equal(mine.data.notices.length, 1);
});

test('misma sesión en dos fuentes y dos sesiones distintas el mismo día: una clave por sesión, sin doble conteo', async () => {
  const s = state();
  const marta = s.athletes.find(a => a.id === 'a-experimentado');
  const w = marta.microcycles[1].workouts.find(x => s.activities.some(a => a.workout_id === x.id));
  const act = s.activities.find(a => a.workout_id === w.id);
  const viaWorkout = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { workout_id: w.id } });
  const viaActivity = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { activity_id: act.intervals_activity_id } });
  assert.equal(viaWorkout.data.report.id, viaActivity.data.report.id, 'la actividad enlazada usa el informe de la sesión');
  // Dos actividades distintas del mismo día conservan su identidad en el balance semanal.
  const day = [{ id: 'x1', intervals_activity_id: 'i1', sport: 'Run', duration_sec: 1800, load: 20 }, { id: 'x2', intervals_activity_id: 'i2', sport: 'Run', duration_sec: 1200, load: 15 }];
  const bal = R.weekBalance([{ id: 'w', workout_date: '2026-12-15', sport: 'Run', title: 'Rodaje', execution_status: 'completed', blocks: [], activities: [day[0]] }], { today: TODAY, activities: [day[0], day[1]] });
  assert.equal(bal.activities, 2); assert.equal(bal.sports[0].load, 35);
});

test('datos privados y cambio de usuario: la nota privada no aparece en ningún texto, vista ni registro', async () => {
  const w = prevWeek('demo', 1).workouts.find(x => x.workout_date === R.addDays(prevWeek('demo', 1).week_start, 4));
  const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-demo', type: 'session', ref: { workout_id: w.id } });
  assert.equal(gen.status, 200, JSON.stringify(gen.data));
  const week = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-demo', type: 'week', ref: { week_start: prevWeek('demo', 1).week_start } });
  assert.equal(week.status, 200, JSON.stringify(week.data));
  for (const id of [gen.data.report.id, week.data.report.id]) {
    await call('u-coach', 'POST', `/api/coach/reports/${id}/approve`); await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`);
  }
  const coachView = await call('u-coach', 'GET', `/api/coach/reports/${gen.data.report.id}`);
  const athleteView = await call('u-demo', 'GET', `/api/athlete/reports/${gen.data.report.id}`);
  const s = state();
  for (const blob of [JSON.stringify(coachView.data), JSON.stringify(athleteView.data), JSON.stringify(week.data), JSON.stringify(s.training_reports), JSON.stringify(s.training_report_events), JSON.stringify(s.athlete_report_notices)]) assert.ok(!blob.includes(SECRET), 'la nota privada no sale');
  assert.ok(!JSON.stringify(athleteView.data).includes('coach_annex'), 'el anexo del entrenador no llega al atleta');
  // Plan B autorizado: instrucción cumplida y dosis del bloque original.
  const sections = coachView.data.report.athlete_preview.sections;
  const comp = sections.find(x => x.id === 'cumplimiento').rows;
  assert.equal(comp[0].value, 'Sí'); assert.match(comp[1].value, /83 %/);
  // Otro atleta no ve el informe; otro entrenador sin acceso tampoco.
  assert.equal((await call('u-experimentado', 'GET', `/api/athlete/reports/${gen.data.report.id}`)).status, 404);
  assert.equal((await call('u-coach2', 'GET', `/api/coach/reports/${gen.data.report.id}`)).status, 403);
  assert.equal((await call('u-coach2', 'POST', `/api/coach/reports/${gen.data.report.id}/revoke`)).status, 403);
  assert.equal((await call('u-demo', 'GET', '/api/coach/reports')).status, 403);
  assert.equal((await call('u-coach2', 'GET', '/api/coach/reports?athlete_id=a-demo')).status, 403);
});

test('borradores nunca llegan al atleta; retirar la publicación lo oculta y conserva el historial', async () => {
  const w = prevWeek('fuerza', 1).workouts[0];
  const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-fuerza', type: 'session', ref: { workout_id: w.id } });
  const id = gen.data.report.id;
  assert.equal((await call('u-fuerza', 'GET', `/api/athlete/reports/${id}`)).status, 404, 'borrador oculto');
  await call('u-coach', 'POST', `/api/coach/reports/${id}/approve`); await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`);
  assert.equal((await call('u-fuerza', 'GET', `/api/athlete/reports/${id}`)).status, 200);
  assert.equal((await call('u-coach', 'POST', `/api/coach/reports/${id}/revoke`)).status, 200);
  assert.equal((await call('u-fuerza', 'GET', `/api/athlete/reports/${id}`)).status, 404, 'retirado');
  const detail = await call('u-coach', 'GET', `/api/coach/reports/${id}`);
  assert.deepEqual(detail.data.report.events.map(e => e.event), ['generated', 'approved', 'published', 'revoked']);
  // Fuerza: sin umbral por el pulso del circuito; piernas registradas.
  const rows = detail.data.report.athlete_preview.sections.find(s => s.id === 'respuesta').rows;
  assert.ok(rows.some(r => r.label === 'Exigencia de piernas' && r.value === '4/5'));
  assert.equal(detail.data.report.threshold.observed, 'no_aplica');
});

test('editar el mensaje: se conserva al llegar datos nuevos y se señala la discrepancia; una revisión aprobada no se sustituye en silencio', async () => {
  const marta = athlete('experimentado');
  const w = marta.microcycles[0].workouts[1];
  const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { workout_id: w.id } });
  const id = gen.data.report.id;
  assert.match(gen.data.report.athlete_preview.summary, /Las dos primeras quedaron dentro del ritmo previsto\. En la última corriste 2 s\/km más rápido/);
  const thr = gen.data.report.threshold.references_used.find(r => r.indicator === 'LT2');
  assert.equal(thr.value, 256, 'referencia vigente el 15 dic, no la del 28 dic');
  await call('u-coach', 'POST', `/api/coach/reports/${id}/edit`, { summary: 'Texto editado por el entrenador.' });
  // Llega una valoración nueva: el borrador se actualiza, la edición se conserva y se avisa.
  await call('u-experimentado', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 50, rpe: 7, feeling: 'bien' });
  const upd = await waitFor(async () => { const d = await call('u-coach', 'GET', `/api/coach/reports/${id}`); return d.data.report.discrepancies.length ? d : null; });
  assert.ok(upd, 'discrepancia señalada');
  assert.equal(upd.data.report.athlete_preview.summary, 'Texto editado por el entrenador.');
  await call('u-coach', 'POST', `/api/coach/reports/${id}/approve`); await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`);
  // Datos posteriores (corrección de la referencia con fecha anterior a la sesión): revisión nueva, la publicada intacta.
  const obs = await call('u-coach', 'POST', '/api/coach/athletes/a-experimentado/threshold-observations', { indicator: 'LT2', discipline: 'run', unit: 's_km', value: 254, hr_ppm: 158, effective_date: '2026-12-01', method: 'Lactato en sangre', protocol: 'Escalonado 1 km · P1', protocol_version: '1', source: 'Corrección ficticia' });
  assert.equal(obs.status, 201, JSON.stringify(obs.data));
  assert.equal((await call('u-coach', 'POST', `/api/coach/athletes/a-experimentado/threshold-observations/${obs.data.observation.id}/accept`)).status, 200);
  const again = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { workout_id: w.id } });
  assert.equal(again.data.action, 'new_revision');
  assert.equal(again.data.report.revision, 2);
  assert.equal(again.data.report.threshold.references_used.find(r => r.indicator === 'LT2').value, 254);
  const pub = await call('u-experimentado', 'GET', `/api/athlete/reports/${id}`);
  assert.equal(pub.status, 200); assert.equal(pub.data.report.revision, 1, 'la versión publicada sigue siendo la 1');
});

test('referencias: comprobación de unidades y disciplina; una corrección conserva el rastro', async () => {
  const bad = await call('u-coach', 'POST', '/api/coach/athletes/a-ciclista/threshold-observations', { indicator: 'FTP', discipline: 'ride', unit: 's_km', value: 250, effective_date: '2026-12-20', method: 'Test' });
  assert.equal(bad.status, 400);
  const bad2 = await call('u-coach', 'POST', '/api/coach/athletes/a-experimentado/threshold-observations', { indicator: 'LT2', discipline: 'run', unit: 's_km', value: 4.16, effective_date: '2026-12-20', method: 'Lactato' });
  assert.equal(bad2.status, 400, 'un ritmo en minutos decimales se rechaza');
  const list = (await call('u-coach', 'GET', '/api/coach/athletes/a-experimentado/threshold-observations')).data.observations;
  assert.ok(list.length >= 5, 'nada se borra');
});

test('mes y mesociclo no coinciden: dos informes con límites y objetivos propios; mes sin mesociclo; cierre de temporada', async () => {
  const month = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'month', ref: { month: '2026-12', discipline: 'run' } });
  assert.equal(month.status, 200, JSON.stringify(month.data));
  assert.equal(month.data.report.period_start, '2026-12-01'); assert.equal(month.data.report.period_end, '2026-12-31');
  const facts = month.data.report.athlete_preview.facts;
  assert.deepEqual(facts.map(f => f[0]), ['7 s/km', '4 s/km']);
  const block = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'block', ref: { block_id: 'meso-marta-1' } });
  assert.equal(block.status, 200, JSON.stringify(block.data));
  assert.equal(block.data.report.period_start, '2026-11-23'); assert.equal(block.data.report.period_end, '2026-12-20');
  const objs = block.data.report.athlete_preview.sections.find(s => s.id === 'objetivos').rows;
  assert.equal(objs.find(o => /LT1/.test(o.label)).value, 'Sin evidencia suficiente', 'solo una prueba dentro del bloque');
  const iker = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-trail', type: 'month', ref: { month: '2026-12', discipline: 'run' } });
  assert.equal(iker.status, 200);
  assert.match(iker.data.report.athlete_preview.summary, /Sin una prueba/);
  assert.ok(iker.data.report.missing.length >= 2, 'explica lo que falta');
  const noBlock = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-trail', type: 'block', ref: { block_id: 'inventado' } });
  assert.equal(noBlock.status, 404, 'no inventa bloques');
  const season = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-demo', type: 'season', ref: { season_id: 'season-demo-2026' } });
  assert.equal(season.status, 200, JSON.stringify(season.data));
  assert.ok(season.data.report.athlete_preview.sections.find(s => s.id === 'hitos'));
  const closes = await call('u-coach', 'POST', '/api/coach/reports/close-periods', { athlete_id: 'a-demo', today: '2026-12-28' });
  assert.ok(closes.data.results.some(r => r.type === 'block' && r.id), JSON.stringify(closes.data));
});

test('cambio de hora y medianoche: se imputa por la fecha local de inicio, de forma estable', () => {
  const a = { activity_date: '2026-10-25T01:30:00Z', raw_summary: { start_date_local: '2026-10-25T02:30:00' } };
  const b = { activity_date: '2026-12-31T22:45:00Z', raw_summary: { start_date_local: '2026-12-31T23:45:00' } };
  assert.equal(R.activityLocalDate(a), '2026-10-25');
  assert.equal(R.activityLocalDate(b), '2026-12-31');
  assert.deepEqual(R.periodIndices([R.activityLocalDate(b)], R.monthBounds('2026-12')), [0]);
  assert.deepEqual(R.periodIndices([R.activityLocalDate(b)], R.monthBounds('2027-01')), []);
  // Una semana que cruza dos meses se reparte por actividad, sin sumar la semana entera en ambos.
  const days = ['2026-11-30', '2026-12-01', '2026-12-06'];
  assert.deepEqual(R.periodIndices(days, R.monthBounds('2026-11')), [0]);
  assert.deepEqual(R.periodIndices(days, R.monthBounds('2026-12')), [1, 2]);
});

test('señal de alerta y plan modificado: va al entrenador; el atleta no recibe nuevas prescripciones ni se le anima a recuperar', async () => {
  const w = prevWeek('experimentado', 1).workouts.find(x => /Rodaje/.test(x.title));
  await call('u-experimentado', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'partial', actual_duration_min: 20, rpe: 6, pain: 6, pain_area: 'rodilla', comment: 'Paré por la rodilla' });
  const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { workout_id: w.id } });
  assert.ok(gen.data.report.coach_annex.alerts.some(a => /Dolor 6\/10/.test(a)));
  const txt = R.athleteTexts(gen.data.report.athlete_preview);
  assert.ok(!/rodilla|dolor/i.test(txt), 'la alerta de salud no va en el texto del atleta');
  assert.ok(!/recupera(r)? (las|lo)|compensa|añade (una|otra) sesi/i.test(txt));
  assert.ok(!/cambiaremos|tu entrenador (cambiará|ha decidido)/i.test(txt), 'no promete cambios de calendario');
});

test('filtros de deporte: la bici usa potencia y FTP, nunca referencias de carrera; el fútbol de un menor no usa umbrales', async () => {
  const w = prevWeek('ciclista', 1).workouts.find(x => /Bici/.test(x.title));
  const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-ciclista', type: 'session', ref: { workout_id: w.id } });
  assert.equal(gen.status, 200, JSON.stringify(gen.data));
  assert.ok(gen.data.report.threshold.references_used.every(r => r.indicator === 'FTP'));
  const month = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-ciclista', type: 'month', ref: { month: '2026-12', discipline: 'ride' } });
  const ftp = month.data.report.athlete_preview.sections.find(s => s.id === 'card-FTP');
  assert.ok(ftp && /238 W/.test(ftp.to), JSON.stringify(ftp));
  const sat = prevWeek('futbol', 1).workouts.find(x => x.title === 'Partido');
  const fb = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-futbol', type: 'session', ref: { workout_id: sat.id } });
  assert.equal(fb.data.report.threshold.observed, 'no_aplica');
  assert.ok(fb.data.report.coach_annex.method.some(m => /menor/i.test(m)));
});

test('fallos: lectura caída, migración pendiente y corte de red no borran nada, no convierten null en cero y permiten reintentar', async () => {
  const demo = { training_reports: [], training_report_events: [], athlete_report_notices: [], threshold_observations: [], activities: [], athletes: [] };
  let fail = false, noticeFail = true;
  const week = { week_start: '2026-12-14', status: 'published', workouts: [{ id: 'w1', workout_date: '2026-12-15', sport: 'Run', title: 'Rodaje', execution_status: 'planned', blocks: [{ type: 'central', repetitions: 1, work_value: 30, work_unit: 'm' }], activities: [] }], unplanned_activities: [] };
  const api = createTrainingReports({ DEMO_MODE: true, getDemo: () => demo, saveDemo: () => {}, localDate: () => TODAY, env: {},
    listCalendarWeeks: async () => { if (fail) throw new Error('fetch failed'); return [week]; },
    rawActivities: async () => [], findWorkout: async () => ({ id: 'w1', workout_date: '2026-12-15' }), athleteZones: async () => ({}), journey: async () => ({}), periodsFor: async () => ({}), athleteInfo: async () => ({}), ensureCoachAccess: async () => {}, coachAthleteIds: async () => ['a1'],
    failNotice: () => noticeFail });
  const first = await api.generate('a1', 'session', { workout_id: 'w1' });
  assert.equal(first.action, 'created');
  const view = R.athleteView(first.row.report);
  assert.equal(view.sections.find(s => s.id === 'respuesta').rows.find(r => r.label === 'Esfuerzo registrado').value, 'Sin valorar', 'null no es 0');
  fail = true;
  await assert.rejects(api.generate('a1', 'session', { workout_id: 'w1' }), e => e.details && e.details.retry === true);
  assert.equal(demo.training_reports.length, 1, 'el borrador se conserva');
  assert.match(demo.training_reports[0].generation_error, /fetch failed/);
  fail = false;
  const row = await api.transition(demo.training_reports[0], 'approve', 'coach');
  await assert.rejects(api.transition(row, 'publish', 'coach'), e => e.details && e.details.retry);
  assert.equal(demo.training_reports[0].publication_status, 'failed');
  assert.equal(demo.athlete_report_notices.length, 0);
  noticeFail = false;
  const retried = await api.transition(demo.training_reports[0], 'publish', 'coach');
  assert.equal(retried.publication_status, 'published');
  await api.transition(retried, 'publish', 'coach');
  assert.equal(demo.athlete_report_notices.length, 1, 'reintentar no duplica el aviso');
  // Producción sin migración: 503 con pending_migration; nada se inventa.
  const prod = createTrainingReports({ DEMO_MODE: false, getDemo: () => ({}), saveDemo: () => {}, localDate: () => TODAY, env: { RUNFLOW_REPORTS: 'draft' },
    prodRows: async () => { throw Object.assign(new Error('Could not find the table public.training_reports in the schema cache'), { details: { code: 'PGRST205' } }); },
    listCalendarWeeks: async () => [week], rawActivities: async () => [], findWorkout: async () => ({ id: 'w1', workout_date: '2026-12-15' }), athleteZones: async () => ({}), journey: async () => ({}), periodsFor: async () => ({}), athleteInfo: async () => ({}), ensureCoachAccess: async () => {}, coachAthleteIds: async () => [] });
  await assert.rejects(prod.generate('a1', 'session', { workout_id: 'w1' }), e => e.status === 503 && e.details.pending_migration === true);
});

test('la maqueta del mes: con dos pruebas, 7 y 4 s/km; sin prueba nueva, sin resta y con la eficiencia aparte', () => {
  const lab = (k, v, date, hr) => ({ id: `${k}${date}`, discipline: 'run', indicator: k, unit: 's_km', value: v, hr_ppm: hr, effective_date: date, status: 'accepted', method: 'Lactato', protocol: 'P1', protocol_version: '1' });
  const eff = [{ date: '2026-11-30', ref_hr: 135, pace_s_km: 314, runs: ['n1', 'n2'] }, { date: '2026-12-31', ref_hr: 135, pace_s_km: 308, runs: ['n2', 'd1', 'd2'] }];
  const yes = R.buildMonthReport({ athlete: { id: 'x' }, month: '2026-12', observations: [lab('LT1', 306, '2026-11-27', 138), lab('LT2', 256, '2026-11-27', 158), lab('LT1', 299, '2026-12-28', 139), lab('LT2', 252, '2026-12-28', 158)], efficiency: eff });
  const no = R.buildMonthReport({ athlete: { id: 'x' }, month: '2026-12', observations: [lab('LT1', 306, '2026-11-27', 138), lab('LT2', 256, '2026-11-27', 158)], efficiency: eff });
  const ty = R.athleteTexts(R.athleteView(yes)), tn = R.athleteTexts(R.athleteView(no));
  assert.match(ty, /7 s\/km/); assert.match(ty, /4 s\/km/);
  assert.ok(!tn.includes('7 s/km') && tn.includes('6 s/km') && /Sin nueva evaluación/i.test(tn));
  // Los textos dicen lo mismo que los cálculos.
  assert.equal(yes.metrics.cards.find(c => c.indicator === 'LT1').comparison.delta, 7);
  assert.equal(no.metrics.efficiency.gain_s_km, 6);
});

test('historial y permisos: cada atleta ve solo sus cierres publicados; otro entrenador no accede; la reflexión tardía actualiza sin duplicar', async () => {
  // Marta: mes de diciembre publicado (lactato). Su historial lo muestra; el de Aitor no.
  const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'month', ref: { month: '2026-12', discipline: 'run' } });
  assert.equal(gen.status, 200, JSON.stringify(gen.data));
  let id = gen.data.report.id;
  if (gen.data.report.review_status !== 'approved') id = (await call('u-coach', 'POST', `/api/coach/reports/${id}/approve`)).data.report.id;
  assert.equal((await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`)).status, 200);
  const mine = await call('u-experimentado', 'GET', '/api/athlete/reports/history?series=LT2&months=3');
  assert.equal(mine.status, 200);
  assert.equal(mine.data.points[mine.data.points.length - 1].label, '4:12/km');
  const other = await call('u-demo', 'GET', '/api/athlete/reports/history?series=LT2&months=3');
  assert.ok(other.data.points.every(p => p.state !== 'dato'), 'Aitor no ve los datos de Marta');
  assert.equal((await call('u-coach', 'GET', '/api/coach/athletes/a-experimentado/report-history?series=LT2&months=12')).status, 200);
  assert.equal((await call('u-coach2', 'GET', '/api/coach/athletes/a-experimentado/report-history?series=LT2&months=12')).status, 403);
  assert.equal((await call('u-experimentado', 'GET', '/api/coach/athletes/a-experimentado/report-history')).status, 403, 'un atleta no usa rutas del entrenador');
  // Reflexión ampliada enviada después de la valoración: el borrador de esa sesión se actualiza, sin otra fila.
  const w = prevWeek('experimentado', 1).workouts.find(x => /Tres series/.test(x.title)) || prevWeek('experimentado', 1).workouts[0];
  const s1 = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { workout_id: w.id } });
  const key = s1.data.report.report_key;
  const before = state().training_reports.filter(r => r.report_key === key);
  const post = await call('u-experimentado', 'POST', '/api/athlete/session-reflection', { workout_id: w.id, legs_load: 5, private_note: 'NOTA PRIVADA TARDÍA' });
  assert.equal(post.status, 200, JSON.stringify(post.data));
  const after = await waitFor(() => { const rows = state().training_reports.filter(r => r.report_key === key); const last = rows[rows.length - 1]; return last && last.report.sources.reflection && last.report.sources.reflection.legs_load === 5 ? rows : null; });
  assert.ok(after, 'el borrador recoge la reflexión');
  assert.ok(after.length <= before.length + 1, 'sin duplicar: mismo borrador o una revisión nueva si estaba aprobado');
  assert.doesNotMatch(JSON.stringify(after), /NOTA PRIVADA TARDÍA/);
});

test('desactivar la entrega: la app sigue funcionando y se conservan informes, referencias y revisiones', async () => {
  const before = state();
  const n = before.training_reports.length, o = before.threshold_observations.length, e = before.training_report_events.length;
  await stop();
  await start({ RUNFLOW_REPORTS: 'off' });
  const list = await call('u-coach', 'GET', '/api/coach/reports');
  assert.equal(list.status, 404); assert.equal(list.data.details.disabled, true);
  const mine = await call('u-demo', 'GET', '/api/athlete/reports');
  assert.equal(mine.status, 200); assert.equal(mine.data.enabled, false); assert.equal(mine.data.reports.length, 0);
  assert.equal((await call('u-demo', 'GET', '/api/athlete/dashboard')).status, 200, 'el resto de la app sigue');
  const after = state();
  assert.equal(after.training_reports.length, n); assert.equal(after.threshold_observations.length, o); assert.equal(after.training_report_events.length, e);
  await stop();
  await start({ RUNFLOW_REPORTS: 'draft' });
  const draft = after.training_reports.find(r => r.review_status === 'draft');
  await call('u-coach', 'POST', `/api/coach/reports/${draft.id}/approve`);
  const pub = await call('u-coach', 'POST', `/api/coach/reports/${draft.id}/publish`);
  assert.equal(pub.status, 409); assert.equal(pub.data.details.publish_disabled, true);
  assert.equal((await call('u-demo', 'GET', '/api/athlete/reports')).data.enabled, false);
  await stop();
  await start({ RUNFLOW_REPORTS: 'on', RUNFLOW_REPORTS_PUBLISH: 'on', RUNFLOW_REPORTS_PILOT: 'a-demo' });
  const other = after.training_reports.find(r => r.athlete_id === 'a-trail');
  await call('u-coach', 'POST', `/api/coach/reports/${other.id}/approve`);
  const refused = await call('u-coach', 'POST', `/api/coach/reports/${other.id}/publish`);
  assert.equal(refused.status, 409, 'publicación individual: solo los atletas de la lista');
});
