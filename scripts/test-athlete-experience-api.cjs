// RunFlow Athlete · experiencia móvil: rutas nuevas y valoración sin duplicados (M09, A16, A21, M12, M15).
// Arranca el servidor en modo demostración con una COPIA del estado (DATA_DIR temporal): no toca datos reales.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PORT = 8900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
let server, dir;

async function call(user, method, url, body) {
  const response = await fetch(`${BASE}${url}`, { method, headers: { Cookie: `rf_demo_user=${user}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}
const demoState = () => JSON.parse(fs.readFileSync(path.join(dir, 'demo-state.json'), 'utf8'));

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-movil-'));
  const state = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'demo-state.json'), 'utf8'));
  // Una actividad del reloj dentro de la semana de prueba, sin vincular (para probar la vinculación elegida).
  const act = state.activities.find(a => a.athlete_id === 'a-urtzi');
  Object.assign(act, { intervals_activity_id: 'demo-link-test', activity_date: '2026-11-04T18:00:00Z', workout_id: null });
  fs.writeFileSync(path.join(dir, 'demo-state.json'), JSON.stringify(state));
  server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, NO_PROXY: '127.0.0.1' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('El servidor no arrancó');
});
after(() => { server?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('el panel añade los hechos de decisión de cada sesión sin cambiar los campos existentes', async () => {
  const { status, data } = await call('u-ibon', 'GET', '/api/athlete/dashboard?week_start=2026-11-02');
  assert.equal(status, 200);
  const w = data.athlete.week?.workouts?.[0];
  if (w) { assert.ok('facts' in w); assert.ok('optional' in w.facts); assert.ok('title' in w); }
});

test('M09/A16/A21 · editar la valoración de una sesión actualiza el mismo registro y conserva los campos', async () => {
  const dash = await call('u-urtzi', 'GET', '/api/athlete/dashboard?week_start=2026-11-02');
  const w = dash.data.athlete.week.workouts.find(x => x.title !== 'Descanso y movilidad') || dash.data.athlete.week.workouts[0];
  const first = await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 105, rpe: 8, pain: 4, pain_area: 'gemelo derecho', feeling: 'normal', comment: 'Duro al final' });
  assert.equal(first.status, 201);
  // Reintento o edición solo del comentario: el cliente reenvía lo que ya había.
  const again = await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 105, rpe: 8, pain: 4, pain_area: 'gemelo derecho', feeling: 'normal', comment: 'Duro al final, pero bien' });
  assert.equal(again.status, 200);
  assert.equal(again.data.log.id, first.data.log.id);
  const logs = demoState().manual_logs.filter(l => l.workout_id === w.id);
  assert.equal(logs.length, 1, 'una sola valoración por sesión');
  assert.equal(logs[0].actual_duration_min, 105); assert.equal(logs[0].rpe, 8); assert.equal(logs[0].pain, 4); assert.equal(logs[0].pain_area, 'gemelo derecho');
  // Sin respuesta de dolor = null, no 0.
  const other = dash.data.athlete.week.workouts.find(x => x.id !== w.id);
  const none = await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: other.id, status: 'completed', actual_duration_min: 30, rpe: 3, pain: null, comment: '' });
  assert.equal(none.data.log.pain, null);
});

test('reflexión ampliada: piernas, plan B 3 de 5 = 60 %, nota privada; una fila por sesión; validación de escalas', async () => {
  const body = { workout_id: 'w-test-1', legs_load: 4, strength_focus: ['sentadilla', 'no-valido'], plan_variant: 'B', planned_reps: 5, done_reps: 3, instruction_followed: true, private_note: 'Solo para mí' };
  const a = await call('u-ibon', 'POST', '/api/athlete/session-reflection', body);
  assert.equal(a.status, 200);
  assert.equal(a.data.reflection.dose_pct, 60); assert.equal(a.data.reflection.instruction_followed, true);
  assert.deepEqual(a.data.reflection.strength_focus, ['sentadilla']);
  const b = await call('u-ibon', 'POST', '/api/athlete/session-reflection', { ...body, legs_load: 9 });
  assert.equal(b.data.reflection.legs_load, null, 'fuera de escala = sin respuesta');
  assert.equal(demoState().session_reflections.filter(r => r.ref_key === 'w:w-test-1').length, 1);
  const g = await call('u-ibon', 'GET', '/api/athlete/session-reflection?workout_id=w-test-1');
  assert.equal(g.data.reflection.private_note, 'Solo para mí');
  // M12 · otro atleta no ve la reflexión (ni la nota privada).
  const other = await call('u-urtzi', 'GET', '/api/athlete/session-reflection?workout_id=w-test-1');
  assert.equal(other.data.reflection, null);
  const bad = await call('u-ibon', 'POST', '/api/athlete/session-reflection', { legs_load: 3 });
  assert.equal(bad.status, 400);
});

test('bienestar de la mañana (anexo A): respuestas 1–5, omitir no borra otra respuesta, 0 no vale', async () => {
  const a = await call('u-ibon', 'POST', '/api/athlete/wellness', { date: '2027-01-01', legs: 4 });
  assert.equal(a.data.wellness.legs, 4);
  const b = await call('u-ibon', 'POST', '/api/athlete/wellness', { date: '2027-01-01', sleep: 1 });
  assert.equal(b.data.wellness.legs, 4); assert.equal(b.data.wellness.sleep, 1);
  const zero = await call('u-ibon', 'POST', '/api/athlete/wellness', { date: '2027-01-01', stress: 0 });
  assert.equal(zero.status, 400);
  const g = await call('u-ibon', 'GET', '/api/athlete/wellness?date=2027-01-01');
  assert.equal(g.data.wellness.energy ?? null, null);
});

test('M15 · Aprender: fallar deja para repasar, acertar completa, repasar y fallar no lo borra; por usuario', async () => {
  let r = await call('u-ibon', 'POST', '/api/athlete/lessons', { lesson_id: 'esfuerzo-suave', choice: 1, correct: false });
  assert.equal(r.data.progress.status, 'review');
  r = await call('u-ibon', 'POST', '/api/athlete/lessons', { lesson_id: 'esfuerzo-suave', choice: 0, correct: true });
  assert.equal(r.data.progress.status, 'done'); assert.equal(r.data.progress.attempts, 2);
  r = await call('u-ibon', 'POST', '/api/athlete/lessons', { lesson_id: 'esfuerzo-suave', choice: 1, correct: false });
  assert.equal(r.data.progress.status, 'done');
  const mine = await call('u-ibon', 'GET', '/api/athlete/lessons');
  const theirs = await call('u-urtzi', 'GET', '/api/athlete/lessons');
  assert.equal(mine.data.progress.length, 1); assert.equal(theirs.data.progress.length, 0);
});

test('Mi camino: solo lectura, objetivo real y sin temporada inventada', async () => {
  const r = await call('u-ibon', 'GET', '/api/athlete/journey');
  assert.equal(r.status, 200);
  assert.equal(r.data.season, null); assert.deepEqual(r.data.phases, []);
  assert.ok(r.data.main_goal === null || typeof r.data.main_goal.name === 'string');
});

test('las rutas nuevas exigen sesión', async () => {
  const response = await fetch(`${BASE}/api/athlete/journey`);
  assert.equal(response.status, 401);
});

// ---------- Revisión PR 203 · punto 2: no perder información al editar ----------
test('R11 · editar solo el comentario conserva minutos, esfuerzo, dolor, zona y sensaciones', async () => {
  const dash = await call('u-urtzi', 'GET', '/api/athlete/dashboard?week_start=2026-11-02');
  const w = dash.data.athlete.week.workouts.find(x => x.title === 'Trail largo');
  await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 105, rpe: 8, pain: 4, pain_area: 'gemelo derecho', feeling: 'normal', comment: 'Duro' });
  const r = await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 105, rpe: 8, comment: 'Duro, pero bien' });
  assert.equal(r.status, 200);
  const log = demoState().manual_logs.find(l => l.workout_id === w.id);
  assert.equal(log.pain, 4); assert.equal(log.pain_area, 'gemelo derecho'); assert.equal(log.feeling, 'normal'); assert.equal(log.comment, 'Duro, pero bien');
  // null explícito = borrar (y nunca 0).
  await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: w.id, status: 'completed', actual_duration_min: 105, rpe: 8, pain: null, pain_area: '' });
  const log2 = demoState().manual_logs.find(l => l.workout_id === w.id);
  assert.equal(log2.pain, null); assert.equal(log2.pain_area, null); assert.equal(log2.comment, 'Duro, pero bien');
});

test('R12 · reflexión: guardar un campo no borra los demás; null explícito borra; reintento sin duplicar', async () => {
  await call('u-ibon', 'POST', '/api/athlete/session-reflection', { workout_id: 'w-keep', legs_load: 4, private_note: 'Solo para mí', plan_variant: 'B', planned_reps: 5, done_reps: 3 });
  const r = await call('u-ibon', 'POST', '/api/athlete/session-reflection', { workout_id: 'w-keep', legs_load: 2 });
  assert.equal(r.data.reflection.legs_load, 2); assert.equal(r.data.reflection.private_note, 'Solo para mí'); assert.equal(r.data.reflection.dose_pct, 60);
  await call('u-ibon', 'POST', '/api/athlete/session-reflection', { workout_id: 'w-keep', legs_load: 2 });
  const rows = demoState().session_reflections.filter(x => x.ref_key === 'w:w-keep');
  assert.equal(rows.length, 1);
  const c = await call('u-ibon', 'POST', '/api/athlete/session-reflection', { workout_id: 'w-keep', private_note: null });
  assert.equal(c.data.reflection.private_note, null); assert.equal(c.data.reflection.legs_load, 2);
  const empty = await call('u-ibon', 'POST', '/api/athlete/session-reflection', { workout_id: 'w-keep' });
  assert.equal(empty.status, 400, 'sin campos no se toca nada');
  const list = await call('u-ibon', 'GET', '/api/athlete/session-reflection?workout_ids=w-keep,otra');
  assert.equal(list.data.reflections['w-keep'].legs_load, 2); assert.equal(list.data.reflections.otra, undefined);
  const other = await call('u-urtzi', 'GET', '/api/athlete/session-reflection?workout_ids=w-keep');
  assert.deepEqual(other.data.reflections, {});
});

test('R13 · la actividad del reloj elegida queda vinculada a la sesión y se mantiene al recargar', async () => {
  const dash = await call('u-urtzi', 'GET', '/api/athlete/dashboard?week_start=2026-11-02');
  const w = dash.data.athlete.week.workouts.find(x => x.title === 'Umbral controlado');
  const r = await call('u-urtzi', 'POST', '/api/athlete/manual-log', { workout_id: w.id, activity_id: 'demo-link-test', status: 'completed', actual_duration_min: 50, rpe: 7 });
  assert.ok([200, 201].includes(r.status));
  assert.equal(demoState().activities.find(a => a.intervals_activity_id === 'demo-link-test').workout_id, w.id);
  const again = await call('u-urtzi', 'GET', '/api/athlete/dashboard?week_start=2026-11-02');
  const w2 = again.data.athlete.week.workouts.find(x => x.id === w.id);
  assert.ok((w2.activities || []).some(a => a.intervals_activity_id === 'demo-link-test'));
});

test('R14 · el entrenador ve piernas, plan y repeticiones de su atleta, nunca la nota privada; el atleta no usa la ruta del Coach', async () => {
  await call('u-ibon', 'POST', '/api/athlete/session-reflection', { workout_id: 'w-coach', legs_load: 5, strength_focus: ['sentadilla'], plan_variant: 'B', planned_reps: 5, done_reps: 3, private_note: 'No lo leas' });
  const r = await call('u-urtzi', 'GET', '/api/coach/athletes/a-ibon/session-reflections?workout_ids=w-coach');
  assert.equal(r.status, 200);
  const row = r.data.reflections['w-coach'];
  assert.equal(row.legs_load, 5); assert.deepEqual(row.strength_focus, ['sentadilla']); assert.equal(row.plan_variant, 'B'); assert.equal(row.dose_pct, 60);
  assert.equal('private_note' in row, false); assert.equal(JSON.stringify(r.data).includes('No lo leas'), false);
  const denied = await call('u-ibon', 'GET', '/api/coach/athletes/a-ibon/session-reflections?workout_ids=w-coach');
  assert.ok([401, 403].includes(denied.status));
});
