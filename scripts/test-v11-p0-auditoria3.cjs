// RunFlow v1.1 P0 · tercera ronda tras la auditoría independiente del PR #202 (datos sintéticos, Supabase en memoria, sin red).
// P0.1 intensidad en todos los componentes · P0.2 calidad de la exposición ejecutada · P0.3 protocolo de debut completo
// P0.4 representación canónica e ida y vuelta · P0.5 exportación a Intervals (local) · P0.6 auditoría de la biblioteca
// P0.8 escenarios del simulador. Casos negativos y positivos.
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.APP_ENCRYPTION_KEY = 'test-key-de-al-menos-24-caracteres';
delete process.env.RUNFLOW_DECISION_ENGINE;
delete process.env.RUNFLOW_ASSISTANT_WRITES;
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const P = require('../public/js/running-guided-plan.js');
const DE = require('../decision-engine.js');
const { makeDb } = require('./fake-postgrest.cjs');
const opt = name => { try { return require(name); } catch { return null; } };
const F = require('../workout-facts.js');

// Exportación: módulo propio si existe; si no (versión anterior), las funciones de server.js evaluadas en local.
function exportLib() {
  const mod = opt('../intervals-export.js');
  if (mod) return mod;
  const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const chunk = src.slice(src.indexOf('function intervalsEventTypeForSport('), src.indexOf('function sameIntervalsDescription('));
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(`function sanitiseText(v, m = 2000) { return String(v || '').trim().slice(0, m); }
function numberOrNull(v, a = -Infinity, b = Infinity) { const n = Number(v); return Number.isFinite(n) && n >= a && n <= b ? n : null; }
${chunk}
module.exports = { buildIntervalsEvent, compileIntervalsWorkoutDescription, structuredWorkoutDurationMin };`, ctx);
  return ctx.module.exports;
}

const COACH = 'coach-a3';
const Z = '00000000-0000-4000-8000-0000000000c1'; // debut de cero, clases lunes y miércoles a las 18:00
const E60 = '00000000-0000-4000-8000-0000000000c2'; // semana de caminar y correr hecha con 3 × 60 min
const E28 = '00000000-0000-4000-8000-0000000000c3'; // la misma semana hecha como estaba prevista (3 × 28)
const E5 = '00000000-0000-4000-8000-0000000000c4'; // 3 salidas parciales de 5 min
const E0 = '00000000-0000-4000-8000-0000000000c5'; // 3 actividades sin duración
const G = '00000000-0000-4000-8000-0000000000c6'; // corredor con experiencia, clase lunes 18:00
const ALL = [Z, E60, E28, E5, E0, G];
const sign = (cid, scopes) => { const payload = Buffer.from(JSON.stringify({ id: cid, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const token = sign('cred-a3', ['read', 'draft']);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const thisMonday = P.mondayOf(today), nextMonday = P.addDays(thisMonday, 7), lastMonday = P.addDays(thisMonday, -7);
const day = i => P.addDays(nextMonday, i);
const OFF = d => ({ day: d, can_train: false, activity_types: ['unavailable'] });
const gymDay = d => ({ day: d, can_train: true, activity_types: ['gym'], strength_minutes: 60, strength_start: '18:00', max_minutes: 60 });
const runDay = (d, m) => ({ day: d, can_train: true, activity_types: ['run'], max_minutes: m });
const avail = map => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => (map[d] ? map[d](d) : OFF(d))) });
const debutAvail = avail({ 1: gymDay, 2: d => runDay(d, 45), 3: gymDay, 4: d => runDay(d, 45), 5: d => runDay(d, 45), 6: d => runDay(d, 50), 7: d => runDay(d, 50) });
const tables = {
  workout_templates: [{ id: 'cred-a3', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(token) } }],
  user_roles: [{ user_id: COACH, role: 'coach' }],
  coach_athletes: ALL.map(a => ({ coach_user_id: COACH, athlete_id: a })),
  athletes: ALL.map((a, i) => ({ id: a, display_name: `Sintético A3-${i + 1}`, intervals_status: 'connected', lifecycle_status: 'active' })),
  athlete_profiles: [
    ...[Z, E60, E28, E5, E0].map(a => ({ athlete_id: a, availability: debutAvail, level: 'nuevo', experience_years: 0, objective: '10K en seis meses', birth_date: '1990-01-01' })),
    { athlete_id: G, availability: avail({ 1: gymDay, 2: d => runDay(d, 75), 4: d => runDay(d, 75), 6: d => runDay(d, 100) }), level: 'regular', experience_years: 6, objective: '10K', birth_date: '1990-01-01' },
  ],
  training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], activities: [], manual_session_logs: [], seasons: [],
};
for (const a of ALL) for (let d = 1; d <= 35; d += 1) tables.daily_metrics.push({ athlete_id: a, metric_date: P.addDays(today, -d), sleep_sec: 27000, hrv: 62, resting_hr: 50 });
for (let w = 1; w <= 6; w += 1) [[1, 50], [3, 60], [5, 80]].forEach(([d, m]) => tables.activities.push({ id: `g${w}${d}`, athlete_id: G, intervals_activity_id: `ig${w}${d}`, activity_date: `${P.addDays(thisMonday, -7 * w + d)}T08:00:00`, sport: 'Run', name: 'Rodaje', duration_sec: m * 60, raw_summary: {} }));
// Semana pasada publicada de caminar y correr (paso 1: 6 × 1' + 2', 28 min) ejecutada con distintas duraciones.
function walkRunWeek(athlete, minutes) {
  const twId = `tw-${athlete}-last`;
  tables.training_weeks.push({ id: twId, athlete_id: athlete, week_start: lastMonday, end_date: P.addDays(lastMonday, 6), status: 'published', title: 'Semana' });
  [1, 3, 5].forEach(i => {
    const w = { ...P.walkRunSession(0, P.addDays(lastMonday, i), 45), id: crypto.randomUUID(), athlete_id: athlete, training_week_id: twId };
    tables.workouts.push(w);
    tables.activities.push({ id: `a-${w.id}`, athlete_id: athlete, workout_id: w.id, intervals_activity_id: `i-${w.id}`, activity_date: `${w.workout_date}T08:00:00`, sport: 'Run', name: w.title, duration_sec: minutes === null ? null : minutes * 60, raw_summary: {} });
    tables.manual_session_logs.push({ id: `l-${w.id}`, athlete_id: athlete, workout_id: w.id, status: minutes !== null && minutes < 28 ? 'partial' : 'completed', actual_duration_min: minutes, rpe: 3, pain: 0, comment: '', created_at: `${w.workout_date}T20:00:00Z` });
  });
}
walkRunWeek(E60, 60); walkRunWeek(E28, 28); walkRunWeek(E5, 5); walkRunWeek(E0, null);
{
  const prof = tables.athlete_profiles[0];
  const answers = { race: '10K', race_date: P.addDays(nextMonday, 188), race_name: '10K', level: 'nuevo', long_day: 5, strength: 1, start_date: nextMonday, days: P.daysFromProfile(prof), history_minutes: 0 };
  const st = P.buildStructure(answers);
  tables.macrocycles.push({ id: `m-${Z}`, athlete_id: Z, season_id: `s-${Z}`, name: '10K', start_date: st.start, end_date: st.end, ...P.macroPayload(answers, st, null) });
  st.mesos.forEach((m, i) => { tables.mesocycles.push({ id: `me-${Z}-${i}`, athlete_id: Z, macrocycle_id: `m-${Z}`, ...P.mesoPayload(m) }); m.weeks.forEach((w, j) => { const micro = P.microPayload(m, w, null, answers); tables.training_weeks.push({ id: `tw-${Z}-${i}-${j}`, athlete_id: Z, mesocycle_id: `me-${Z}-${i}`, week_start: w.start, end_date: w.end, microcycle_type: w.type, planned_hours: micro.planned.hours, target_load: micro.planned.load, planned_strength_sessions: micro.planned.strength_sessions, coach_comment: micro.notes, status: 'draft' }); }); });
  global.__a3season = { answers, st };
}
const SEASON = global.__a3season;

const db = makeDb(tables);
global.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'supabase.test') throw new Error(`Red no permitida en la prueba: ${u.hostname}`);
  if (u.pathname === '/auth/v1/user') return { ok: true, status: 200, text: async () => JSON.stringify({ id: COACH, email: 'coach@example.test' }) };
  const rows = await db(u.pathname.replace('/rest/v1/', ''), u.search.slice(1), { method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
  return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
};
globalThis.__runflowWeekWriter = { publish: async (a, body) => ({ week: body }), saveDraft: async (a, body) => ({ ...body }) };
const hook = require('../assistant-api-hook.js');
const service = require('../decision-service.js');
const weekly = require('../assistant-weekly-context.js');
const planner = require('../assistant-planner.js');
const call = async (name, args) => {
  let body; const res = { writeHead() {}, end(b) { body = b; } };
  const req = { method: 'POST', headers: { authorization: `Bearer ${token}` }, async *[Symbol.asyncIterator]() { yield JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }); } };
  await hook.handleMcp(req, res, new URL('http://x/mcp'));
  return JSON.parse(body);
};
async function coachRest(method, p, body) {
  let status, out; const res = { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = b; } };
  const req = { method, url: p, headers: { cookie: 'rf_access=token-sintetico', host: 'x' }, async *[Symbol.asyncIterator]() { if (body !== undefined) yield JSON.stringify(body); } };
  await hook.handle(req, res, new URL(`http://x${p}`));
  return { status, data: out ? JSON.parse(out) : null };
}
const deps = { db: (t, q, o) => global.fetch(`http://supabase.test/rest/v1/${t}${q ? `?${q}` : ''}`, { method: (o && o.method) || 'GET', body: o && o.body !== undefined ? JSON.stringify(o.body) : undefined }).then(async r => JSON.parse(await r.text())), authorize: async () => {}, coachId: COACH, runZones: async () => ({ status: 'not_configured' }), serviceVersion: 'test', mode: 'shadow' };
const codes = r => (r.plan_check ? r.plan_check.reasons : r.reasons).map(x => x.code);
const blockCodes = r => [...new Set((r.plan_check ? r.plan_check.reasons : r.reasons).filter(x => x.severity === 'block').map(x => x.code))].sort();
const meta = w => (w.blocks || []).find(b => b.type === 'runflow_meta') || {};
const isClass = w => Boolean(meta(w).guided_gym);
const preview = (athlete, workouts, review = thisMonday) => service.previewForAthlete(deps, { athlete_id: athlete, review_week_start: review, workouts, explicitPlan: true });
// Veredicto de /check sobre la propuesta guardada (o rechazo estructural al guardarla, que también bloquea).
async function checkVerdict(athlete, workouts, week = nextMonday) {
  const saved = await call('create_week_proposal', { athlete_id: athlete, week_start: week, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Sintética.', workouts });
  const sc = saved.result.structuredContent || {};
  if (sc.rejected) return { blocked: true, codes: ((sc.verification || {}).failures || []).map(f => f.rule || f.code), stored: null };
  const pid = (sc.proposal && sc.proposal.id) || sc.id;
  assert.ok(pid, JSON.stringify(saved.result.content && saved.result.content[0]).slice(0, 400));
  const row = tables.workout_templates.find(r => r.id === pid);
  const check = await coachRest('POST', `/api/coach/assistant-proposals/${pid}/check`, {});
  const cs = [...new Set(check.data.blocks.map(b => b.code))].sort();
  return { blocked: cs.length > 0, codes: cs, stored: row.template_data.week.workouts };
}
const zBase = async () => (await planner.weekBase(deps.db, Z, nextMonday, today)).workouts;
const firstRun = ws => ws.find(w => w.sport !== 'Strength');
const swap = (ws, target, next) => ws.map(w => (w === target ? next : w));
const classesOf = monday => [0, 2].map(i => ({ workout_date: P.addDays(monday, i), sport: 'Strength', is_strength: true, title: 'Fuerza guiada en el gimnasio', planned_duration_min: 60, start_time: '18:00', blocks: [{ type: 'runflow_meta', guided_plan: true, guided_gym: true, start_local: '18:00' }] }));

test('Preparación: el entrenador confirma «sin restricciones»', async () => {
  for (const a of ALL) assert.equal((await coachRest('POST', `/api/coach/assistant-restrictions/${a}/confirm-none`, {})).status, 201);
});

// ---------- P0.1 Intensidad en todos los componentes ----------
const P01_CASES = {
  'recuperación andando con objetivo Z5': w => ({ ...w, blocks: w.blocks.map(b => (b.type === 'central' ? { ...b, recovery_target: 'Z5' } : b)) }),
  'calentamiento Z5': w => ({ ...w, blocks: w.blocks.map(b => (b.type === 'warmup' ? { type: 'warmup', duration_min: 5, target: 'Z5' } : b)) }),
  'RPE objetivo 9': w => ({ ...w, rpe_target: 9 }),
  'sesión «suave» con series Z5': w => ({ ...w, title: 'Rodaje suave', blocks: [{ type: 'warmup', duration_min: 10, target: 'Z1-Z2' }, { type: 'central', name: '6 × 2\'', repetitions: 6, work_value: 2, work_unit: 'm', recovery_value: 1, recovery_unit: 'm', target: 'Z5', recovery_target: 'Z1' }, { type: 'cooldown', duration_min: 5, target: 'Z1' }], planned_duration_min: 33 }),
};
for (const [name, mutate] of Object.entries(P01_CASES)) {
  test(`P0.1 ${name}: bloquea en preview y en /check`, async () => {
    const ws = await zBase();
    const target = firstRun(ws);
    const bad = mutate(target);
    assert.equal(DE.plannedCost(bad).hard, true, 'se reconoce la intensidad');
    const pre = await preview(Z, swap(ws, target, bad));
    assert.equal(pre.plan_check.sporting, 'block', JSON.stringify(codes(pre)));
    assert.ok(codes(pre).some(c => /WALK_TARGET_INCOMPATIBLE|INTENSITY_COMPONENT_CONFLICT|INTENSITY_CLASS_CONFLICT|BLOCK_META_CONFLICT/.test(c)), codes(pre).join());
    const chk = await checkVerdict(Z, swap(ws, target, bad));
    assert.equal(chk.blocked, true, `/check: ${chk.codes.join()}`);
  });
}

test('P0.1 Casos legítimos: series de un corredor con experiencia y la biblioteca entera sin falsos positivos', () => {
  const series = { workout_date: day(1), sport: 'Run', title: 'Series 6 × 3\'', planned_duration_min: 48, summary: 'Series · RPE 8', blocks: [{ type: 'warmup', duration_min: 15, target: 'Z1-Z2' }, { type: 'activation', repetitions: 4, work_sec: 15, recovery_sec: 45, target: 'Z5' }, { type: 'central', name: '6 × 3\'', repetitions: 6, work_value: 3, work_unit: 'm', recovery_value: 2, recovery_unit: 'm', target: 'Z4', recovery_target: 'Z1' }, { type: 'cooldown', duration_min: 4, target: 'Z1' }] };
  assert.equal(DE.plannedCost(series).hard, true);
  assert.deepEqual(F.factConflicts(series), [], 'unas series bien escritas no son una contradicción');
  const strides = { workout_date: day(3), sport: 'Run', title: 'Rodaje + progresivos', planned_duration_min: 45, blocks: [{ type: 'steady', duration_min: 40, target: 'Z2' }, { type: 'activation', repetitions: 6, work_sec: 20, recovery_sec: 30, target: 'Z5' }] };
  assert.equal(DE.plannedCost(strides).hard, false, 'progresivos cortos no convierten un rodaje en sesión intensa');
  const bad = P.libRow && planner.libraryRows().map(P.libRow).filter(r => !/fuerza|strength/i.test(r.discipline)).map(r => P.sessionFromRow ? P.sessionFromRow(r, day(1)) : null).filter(Boolean).filter(s => F.factConflicts(s).length);
  assert.ok(P.sessionFromRow, 'el generador expone sessionFromRow');
  assert.deepEqual(bad.map(s => s.title), [], 'ninguna sesión de la biblioteca da contradicción de intensidad');
});

// ---------- P0.2 Calidad de la exposición ----------
test('P0.2 Clasificación de la exposición ejecutada (medida, confirmada, estimada, desconocida) sin exposición ficticia', () => {
  assert.ok(F.executedExposure, 'falta executedExposure');
  const plan = P.walkRunSession(0, day(1), 45); // 28 min, 6 corriendo
  const u = (minutes, extra = {}) => ({ discipline: 'run', kind: 'watch', minutes, ...extra });
  const asPlanned = F.executedExposure(u(28), plan);
  assert.deepEqual([asPlanned.quality, asPlanned.run_minutes, asPlanned.confidence], ['estimated', 6, 'medium']);
  const longer = F.executedExposure(u(60), plan);
  assert.equal(longer.quality, 'estimated'); assert.equal(longer.run_minutes, 6, 'no se extrapola: 60 min no son 12,9 corriendo');
  assert.equal(longer.unknown_minutes, 32); assert.equal(longer.confidence, 'low');
  const partial = F.executedExposure(u(5), plan);
  assert.equal(partial.run_minutes, 0, '5 min = el calentamiento andando: cero corriendo'); assert.equal(partial.confidence, 'low');
  const none = F.executedExposure(u(null), plan);
  assert.equal(none.quality, 'unknown'); assert.equal(none.run_minutes, null, 'sin duración no es «cero confirmado»');
  const confirmed = F.executedExposure(u(30, { kind: 'manual', confirmed_run_minutes: 8 }), plan);
  assert.deepEqual([confirmed.quality, confirmed.run_minutes, confirmed.walk_minutes], ['confirmed', 8, 22]);
  const measured = F.executedExposure(u(45), { sport: 'Run', planned_duration_min: 45, blocks: [{ type: 'steady', duration_min: 45, target: 'Z2' }] });
  assert.deepEqual([measured.quality, measured.run_minutes], ['measured', 45]);
  const unlinked = F.executedExposure(u(30), null, { walkRunWeek: true });
  assert.deepEqual([unlinked.quality, unlinked.unknown_minutes], ['unknown', 30]);
  const bike = F.executedExposure({ discipline: 'bike', kind: 'watch', minutes: 50 }, null);
  assert.deepEqual([bike.quality, bike.total_minutes], ['measured', 50], 'extensible a otras disciplinas');
});

test('P0.2 3 × 60 min en caminar y correr: 18 corriendo estimados (no 38,7), exposición incierta y sin progresión; 36 min se bloquean', async () => {
  const ctx = await weekly.weeklyContext(deps, { athlete_id: E60, review_week_start: lastMonday });
  const ex = ctx.review.summary.executed;
  assert.equal(ex.running_minutes, 18, JSON.stringify(ex));
  assert.equal(ex.running_duration_minutes, 180);
  assert.equal(ex.running_unknown_minutes, 96);
  assert.equal(ex.running_exposure_low_confidence_units, 3);
  const step2 = [1, 3, 5].map(i => P.walkRunSession(2, P.addDays(thisMonday, i), 45)); // 6 × (2' + 2') = 12 corriendo × 3 = 36
  const r = await preview(E60, [...classesOf(thisMonday), ...step2], lastMonday);
  assert.ok(r.decision.reason_codes.includes('EXPOSURE_UNCERTAIN'), r.decision.reason_codes.join());
  assert.notEqual(r.decision.decision, 'increase');
  assert.equal(r.plan_check.sporting, 'block', JSON.stringify(r.plan_check.reasons.map(x => x.code)));
  assert.ok(codes(r).includes('VOLUME_ABOVE_TOLERANCE') || codes(r).some(c => c.startsWith('WALK_RUN_PROTOCOL')), codes(r).join());
  assert.ok(r.decision.questions_for_coach.some(q => /corri/i.test(q)), 'pide aclaración');
});

test('P0.2 Parciales de 5 min y actividades sin duración: sin exposición inventada y con incertidumbre', async () => {
  const p5 = (await weekly.weeklyContext(deps, { athlete_id: E5, review_week_start: lastMonday })).review.summary.executed;
  assert.equal(p5.running_minutes, 0, JSON.stringify(p5));
  const p0 = (await weekly.weeklyContext(deps, { athlete_id: E0, review_week_start: lastMonday })).review.summary.executed;
  assert.equal(p0.running_exposure_unknown_units, 3, JSON.stringify(p0));
  for (const a of [E5, E0]) {
    const r = await service.previewForAthlete(deps, { athlete_id: a, review_week_start: lastMonday });
    assert.ok(r.decision.reason_codes.includes('EXPOSURE_UNCERTAIN'), `${a}: ${r.decision.reason_codes.join()}`);
    assert.notEqual(r.decision.decision, 'increase');
  }
});

test('P0.2 Caso positivo: la semana hecha como estaba prevista mantiene la planificación (siguiente paso permitido)', async () => {
  const ex = (await weekly.weeklyContext(deps, { athlete_id: E28, review_week_start: lastMonday })).review.summary.executed;
  assert.equal(ex.running_minutes, 18);
  assert.equal(ex.running_exposure_low_confidence_units, 0);
  const step1 = [1, 3, 5].map(i => P.walkRunSession(1, P.addDays(thisMonday, i), 45));
  const r = await preview(E28, [...classesOf(thisMonday), ...step1], lastMonday);
  assert.ok(!r.decision.reason_codes.includes('EXPOSURE_UNCERTAIN'), r.decision.reason_codes.join());
  assert.notEqual(r.plan_check.sporting, 'block', JSON.stringify(r.plan_check.reasons));
  assert.equal(r.exposure_reference.recent_run_minutes, 18, 'la referencia queda trazada');
});

// ---------- P0.3 Protocolo de debut completo ----------
test('P0.3 Cuatro sesiones, días seguidos, 6 min seguidos «de caminar y correr» y recuperaciones cortas: bloquea', async () => {
  const ws = await zBase();
  const classes = ws.filter(w => w.sport === 'Strength');
  const wr = d => P.walkRunSession(0, d, 45);
  const plans = {
    cuatro: [wr(day(1)), wr(day(3)), wr(day(4)), wr(day(5))],
    seguidos: [wr(day(1)), wr(day(2)), wr(day(4))],
    seis_seguidos: [wr(day(1)), wr(day(3)), { ...wr(day(5)), blocks: [{ type: 'warmup', duration_min: 5, target: 'andar', kind: 'walk' }, { type: 'central', name: '6\' correr', repetitions: 1, work_value: 6, work_unit: 'min', recovery_value: 2, recovery_unit: 'min', recovery_kind: 'walk', target: 'Z2' }, { type: 'cooldown', duration_min: 5, target: 'andar', kind: 'walk' }, meta(wr(day(5)))], planned_duration_min: 16 }],
    recuperacion_corta: [wr(day(1)), wr(day(3)), { ...wr(day(5)), blocks: wr(day(5)).blocks.map(b => (b.type === 'central' ? { ...b, recovery_value: 0.5 } : b)), planned_duration_min: 19 }],
    opcional_extra: [wr(day(1)), wr(day(3)), wr(day(5)), { ...wr(day(6)), optional: true, blocks: [...wr(day(6)).blocks.filter(b => b.type !== 'runflow_meta'), { ...meta(wr(day(6))), optional: true }] }],
  };
  for (const [name, runs] of Object.entries(plans)) {
    const r = await preview(Z, [...classes, ...runs]);
    assert.equal(r.plan_check.sporting, 'block', `${name}: ${codes(r).join()}`);
    assert.ok(codes(r).some(c => c.startsWith('WALK_RUN_PROTOCOL') || c === 'DEBUT_CONTINUOUS_RUN'), `${name}: ${codes(r).join()}`);
  }
});

test('P0.3 Transición domingo → lunes entre semanas: días seguidos', () => {
  const s = { athlete: { mode: 'running', experience: 'nuevo', debut: false }, last_run_date: P.addDays(nextMonday, -1), history: { walk_minutes_in_running: 66 }, reservations: [], availability: [] };
  const plan = [0, 2, 4].map(i => P.walkRunSession(1, day(i), 45));
  const r = DE.sportingCheck({ workouts: plan, decision: { decision: 'hold', constraints: [], reason_codes: [] }, signals: s, explicitPlan: true, referenceRunMinutes: 18 });
  assert.ok(r.reasons.some(x => x.code === 'WALK_RUN_PROTOCOL_CONSECUTIVE'), JSON.stringify(r.reasons));
});

test('P0.3 Generador y verificador comparten el protocolo: 10 semanas del generador pasan; el generador no junta domingo y lunes', async () => {
  assert.ok(P.walkRunProtocolCheck && P.WALK_RUN_MIN_GAP_DAYS, 'definición compartida del protocolo');
  const measure = { exposure: F.runExposureOf, structure: F.runStructure, hard: w => DE.plannedCost(w).hard };
  SEASON.st.weeks.slice(0, 10).forEach((wk, i) => {
    const sessions = P.buildWeekSessions(SEASON.answers, SEASON.st, wk, planner.libraryRows()).filter(s => !s.is_strength);
    const step = P.walkRunStep(SEASON.answers, SEASON.st, wk);
    assert.deepEqual(P.walkRunProtocolCheck(sessions, { step, measure }), [], `semana ${i + 1}`);
  });
  const ws = await zBase();
  const r = await preview(Z, ws);
  assert.ok(!codes(r).some(c => c.startsWith('WALK_RUN_PROTOCOL')), codes(r).join());
  assert.notEqual(r.plan_check.sporting, 'block', JSON.stringify(r.plan_check.reasons));
  // Días de carrera lunes, miércoles y domingo: nunca domingo + lunes.
  const days = [{ day: 0, types: ['run'], minutes: 45 }, { day: 2, types: ['run'], minutes: 45 }, { day: 6, types: ['run'], minutes: 45 }].concat([1, 3, 4, 5].map(d => ({ day: d, types: [], minutes: 0 }))).sort((a, b) => a.day - b.day);
  const answers = { ...SEASON.answers, days: P.daysFromProfile({ availability: avail({ 1: d => runDay(d, 45), 3: d => runDay(d, 45), 7: d => runDay(d, 45) }) }) };
  void days;
  const st = P.buildStructure(answers);
  const runs = P.buildWeekSessions(answers, st, st.weeks[0], planner.libraryRows()).filter(s => !s.is_strength);
  const dows = runs.map(s => (new Date(`${s.workout_date}T12:00:00Z`).getUTCDay() + 6) % 7);
  assert.ok(!(dows.includes(0) && dows.includes(6)), `elegidos: ${dows}`);
});

// ---------- P0.4 Representación canónica, ida y vuelta ----------
test('P0.4 Hora contradictoria con time_local: bloquea en preview y en /check', async () => {
  const ws = await zBase();
  const cls = ws.find(isClass);
  const bad = { ...cls, time_local: '19:30' };
  const pre = await preview(Z, swap(ws, cls, bad));
  assert.ok(codes(pre).includes('FIELD_META_CONFLICT'), codes(pre).join());
  const chk = await checkVerdict(Z, swap(ws, cls, bad));
  assert.ok(chk.codes.includes('FIELD_META_CONFLICT'), chk.codes.join());
});

test('P0.4 Clase antigua por título (sin metadatos) con hora: preview y /check coinciden y la cubren', async () => {
  const legacy = { workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Clase de gimnasio', planned_duration_min: 60, start_time: '18:00', blocks: [] };
  const runs = [1, 3, 5].map(i => ({ workout_date: day(i), sport: 'Run', title: 'Rodaje', planned_duration_min: 50, blocks: [{ type: 'steady', duration_min: 50, target: 'Z2' }] }));
  const pre = await preview(G, [legacy, ...runs]);
  const chk = await checkVerdict(G, [legacy, ...runs]);
  assert.ok(!codes(pre).includes('FIXED_COMMITMENT_MISSING'), codes(pre).join());
  assert.deepEqual(chk.codes, blockCodes(pre), 'mismo veredicto antes y después de guardar');
  assert.equal(F.guidedClassKind(chk.stored[0]), 'guided', 'la normalización no cambia la clasificación');
});

test('P0.4 «Fuerza libre en casa» con marca antigua guided_gym=true: no cubre la clase (preview y /check)', async () => {
  const fake = { workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza libre en casa', planned_duration_min: 60, start_time: '18:00', blocks: [{ type: 'runflow_meta', guided_gym: true, start_local: '18:00' }] };
  const runs = [1, 3, 5].map(i => ({ workout_date: day(i), sport: 'Run', title: 'Rodaje', planned_duration_min: 50, blocks: [{ type: 'steady', duration_min: 50, target: 'Z2' }] }));
  const pre = await preview(G, [fake, ...runs]);
  assert.equal(pre.plan_check.sporting, 'block', codes(pre).join());
  assert.ok(codes(pre).includes('FIXED_COMMITMENT_MISSING') && codes(pre).includes('GUIDED_CLASS_CONFLICT'), codes(pre).join());
  const chk = await checkVerdict(G, [fake, ...runs]);
  assert.ok(chk.codes.includes('FIXED_COMMITMENT_MISSING'), chk.codes.join());
});

test('P0.4 Ida y vuelta: generador → propuesta guardada → almacenamiento del servidor conserva el significado deportivo', async () => {
  assert.ok(F.canonical && F.storedForm, 'falta la representación canónica');
  const ws = await zBase();
  const variants = [...ws, { ...ws.find(isClass), rpe_target: 5 }, { workout_date: day(4), sport: 'Strength', is_strength: true, title: 'Clase de gimnasio', planned_duration_min: 60, blocks: [] }];
  const chk = await checkVerdict(Z, ws);
  ws.forEach((w, i) => assert.deepEqual(F.canonical(chk.stored[i]), F.canonical(w), `propuesta guardada ${i}: ${w.title}`));
  variants.forEach(w => assert.deepEqual(F.canonical(F.storedForm(w)), F.canonical(w), `almacenamiento: ${w.title}`));
  // Una contradicción no desaparece al normalizar (el campo se pierde al guardar; la contradicción queda registrada).
  const bad = { ...ws.find(isClass), start_time: '18:00', blocks: ws.find(isClass).blocks.map(b => (b.type === 'runflow_meta' ? { ...b, start_local: '19:00' } : b)) };
  assert.ok(F.canonical(bad).conflicts.includes('FIELD_META_CONFLICT'));
  assert.ok(F.canonical(F.storedForm(bad)).conflicts.includes('FIELD_META_CONFLICT'), 'la contradicción sobrevive al guardado');
  assert.equal(F.canonical(F.storedForm(bad)).start_local, null, 'no se elige una hora');
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(srv, /WorkoutFacts\.foldDecisionFields\(source/);
});

// ---------- P0.5 Exportación a Intervals ----------
test('P0.5 Exportación: andar no es ritmo de carrera, andar con Z5 no se exporta y la clase conserva las 18:00', async () => {
  const X = exportLib();
  const wr = { ...P.walkRunSession(0, day(1), 45), id: 'wr1' };
  const ev = X.buildIntervalsEvent(wr);
  const walkLines = ev.description.split('\n').filter(l => /^- /.test(l));
  assert.ok(!/Z1 Pace/.test(ev.description), ev.description);
  assert.equal(walkLines.filter(l => /Andar/.test(l)).length, 3, ev.description);
  assert.ok(walkLines.some(l => /^- 1m Z2 Pace$/.test(l)), 'el tramo corriendo conserva su objetivo');
  assert.match(ev.description, /6x/, 'se conservan las repeticiones');
  assert.equal(ev.moving_time, wr.planned_duration_min * 60, 'duración = bloques');
  const z5 = { ...wr, blocks: wr.blocks.map(b => (b.type === 'central' ? { ...b, recovery_target: 'Z5' } : b)) };
  assert.throws(() => X.buildIntervalsEvent(z5), e => e.code === 'INTERVALS_EXPORT_CONTRADICTION');
  const ws = await zBase();
  const cls = { ...ws.find(isClass), id: 'c1' };
  assert.equal(X.buildIntervalsEvent(cls).start_date_local, `${cls.workout_date}T18:00:00`);
  const noHour = { ...cls, start_time: undefined, blocks: [{ type: 'runflow_meta', guided_gym: true }] };
  assert.equal(X.buildIntervalsEvent(noHour).start_date_local, `${cls.workout_date}T00:00:00`, 'sin hora no se inventa');
});

test('P0.5 Exportación de una sesión legítima de series sin cambios', () => {
  const X = exportLib();
  const series = { id: 's1', workout_date: day(1), sport: 'Run', title: 'Series 6 × 3\'', planned_duration_min: 48, blocks: [{ type: 'warmup', duration_min: 15, target: 'Z1-Z2' }, { type: 'central', name: '6 × 3\'', repetitions: 6, work_value: 3, work_unit: 'm', recovery_value: 2, recovery_unit: 'm', target: 'Z4', recovery_target: 'Z1' }, { type: 'cooldown', duration_min: 3, target: 'Z1' }] };
  const ev = X.buildIntervalsEvent(series);
  assert.equal(ev.description, 'Calentamiento\n- 15m Z1-Z2 Pace\n\n6 × 3\' 6x\n- 3m Z4 Pace\n- 2m Z1 Pace\n\nVuelta a la calma\n- 3m Z1 Pace');
  assert.equal(ev.moving_time, 48 * 60);
});

// ---------- P0.6 Biblioteca ----------
test('P0.6 Auditoría reproducible de la biblioteca: mismos recuentos que la auditoría independiente', () => {
  const lib = opt('./audit-library.cjs');
  assert.ok(lib && lib.audit, 'falta scripts/audit-library.cjs');
  const r = lib.audit();
  assert.equal(r.total, 307);
  assert.equal(r.by_category.fuerza, 100);
  assert.equal(r.computable_by_time, 176);
  assert.equal(r.exact_mismatches, 72);
  assert.equal(r.by_category.distancia_o_ritmo, 31);
  const strides = r.items.find(x => x.id === 'RUN-STR-01');
  assert.deepEqual([strides.declared_min, strides.computed_min, strides.category], [36, 30, 'diferencia_relevante']);
  r.items.forEach(x => assert.ok(['id', 'name', 'family', 'declared_min', 'computed_min', 'diff_min', 'category', 'cause', 'proposal'].every(k => k in x), x.id));
});

// ---------- P0.8 Simulador ----------
test('P0.8 Simulador: diez escenarios de debut y modo que respeta los bloqueos', () => {
  const sim = require('./sim-synthetic-p0.cjs');
  const p11 = sim.PROFILES.filter(p => /^P11-\d\d$/.test(p.key));
  assert.equal(p11.length, 10, sim.PROFILES.map(p => p.key).join());
  const execs = new Set(p11.flatMap(p => p.scen.map(v => v.exec).filter(Boolean)));
  ['partial', 'long', 'noDuration', 'unlinked'].forEach(e => assert.ok(execs.has(e), e));
  const src = fs.readFileSync(path.join(__dirname, 'sim-synthetic-p0.cjs'), 'utf8');
  assert.match(src, /SIM_RESPECT_BLOCKS/);
  assert.match(src, /NO aceptado/);
});
