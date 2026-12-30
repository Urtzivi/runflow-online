// RunFlow v1.1 P0 · segunda auditoría independiente del PR #202 (datos sintéticos, Supabase en memoria, sin red).
// P0.1 exposición e intensidad desde los bloques reales · P0.2 minutos corriendo / andando / totales y simulador
// P0.3 integridad de las propuestas (cleanWorkout → guardado → /check) · P0.4 criterio único de clase dirigida.
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.APP_ENCRYPTION_KEY = 'test-key-de-al-menos-24-caracteres';
delete process.env.RUNFLOW_DECISION_ENGINE;
delete process.env.RUNFLOW_ASSISTANT_WRITES;
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const P = require('../public/js/running-guided-plan.js');
const DE = require('../decision-engine.js');
const { makeDb } = require('./fake-postgrest.cjs');

const COACH = 'coach-a2';
const Z = '00000000-0000-4000-8000-0000000000b1'; // debut de cero, gimnasio lunes y miércoles a las 18:00
const W = '00000000-0000-4000-8000-0000000000b2'; // hizo una semana de caminar y correr (vinculada)
const U = '00000000-0000-4000-8000-0000000000b3'; // semana de caminar y correr con una salida sin vincular
const G = '00000000-0000-4000-8000-0000000000b4'; // corredor con clases lunes, miércoles y viernes
const ALL = [Z, W, U, G];
const sign = (id, scopes) => { const payload = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const token = sign('cred-a2', ['read', 'draft']);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const thisMonday = P.mondayOf(today), nextMonday = P.addDays(thisMonday, 7), lastMonday = P.addDays(thisMonday, -7);
const day = i => P.addDays(nextMonday, i);
const OFF = d => ({ day: d, can_train: false, activity_types: ['unavailable'] });
const gymDay = d => ({ day: d, can_train: true, activity_types: ['gym'], strength_minutes: 60, strength_start: '18:00', max_minutes: 60 });
const runDay = (d, m) => ({ day: d, can_train: true, activity_types: ['run'], max_minutes: m });
const avail = map => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => (map[d] ? map[d](d) : OFF(d))) });
const debutAvail = avail({ 1: gymDay, 2: d => runDay(d, 45), 3: gymDay, 4: d => runDay(d, 45), 6: d => runDay(d, 50) });
const tables = {
  workout_templates: [{ id: 'cred-a2', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(token) } }],
  user_roles: [{ user_id: COACH, role: 'coach' }],
  coach_athletes: ALL.map(id => ({ coach_user_id: COACH, athlete_id: id })),
  athletes: ALL.map((id, i) => ({ id, display_name: `Sintético A2-${i + 1}`, intervals_status: 'connected', lifecycle_status: 'active' })),
  athlete_profiles: [
    { athlete_id: Z, availability: debutAvail, level: 'nuevo', experience_years: 0, objective: '10K en seis meses', birth_date: '1990-01-01' },
    { athlete_id: W, availability: debutAvail, level: 'nuevo', experience_years: 0, objective: '10K en seis meses', birth_date: '1990-01-01' },
    { athlete_id: U, availability: debutAvail, level: 'nuevo', experience_years: 0, objective: '10K en seis meses', birth_date: '1990-01-01' },
    { athlete_id: G, availability: avail({ 1: gymDay, 2: d => runDay(d, 60), 3: gymDay, 4: d => runDay(d, 60), 5: gymDay, 7: d => runDay(d, 90) }), level: 'regular', experience_years: 4, objective: '10K', birth_date: '1990-01-01' },
  ],
  training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], activities: [], manual_session_logs: [], seasons: [],
};
for (const id of ALL) for (let d = 1; d <= 35; d += 1) tables.daily_metrics.push({ athlete_id: id, metric_date: P.addDays(today, -d), sleep_sec: 27000, hrv: 62, resting_hr: 50 });
// G corre 45-70 min tres días por semana las últimas 6 semanas.
for (let w = 1; w <= 6; w += 1) [[1, 45], [3, 45], [6, 70]].forEach(([d, m]) => tables.activities.push({ id: `g${w}${d}`, athlete_id: G, intervals_activity_id: `ig${w}${d}`, activity_date: `${P.addDays(thisMonday, -7 * w + d)}T08:00:00`, sport: 'Run', name: 'Rodaje', duration_sec: m * 60, raw_summary: {} }));
// W y U: la semana pasada (publicada) fue de caminar y correr (paso 1: 6 × 1' + 2'), hecha entera.
const walkRun = date => ({ ...P.walkRunSession(0, date, 45), id: crypto.randomUUID() });
function walkRunWeek(athlete, { unlinkedSunday = false } = {}) {
  const twId = `tw-${athlete}-last`;
  tables.training_weeks.push({ id: twId, athlete_id: athlete, week_start: lastMonday, end_date: P.addDays(lastMonday, 6), status: 'published', title: 'Semana' });
  [1, 3, 5].forEach(i => {
    const w = { ...walkRun(P.addDays(lastMonday, i)), athlete_id: athlete, training_week_id: twId };
    tables.workouts.push(w);
    tables.activities.push({ id: `a-${w.id}`, athlete_id: athlete, workout_id: w.id, intervals_activity_id: `i-${w.id}`, activity_date: `${w.workout_date}T08:00:00`, sport: 'Run', name: w.title, duration_sec: w.planned_duration_min * 60, raw_summary: {} });
    tables.manual_session_logs.push({ id: `l-${w.id}`, athlete_id: athlete, workout_id: w.id, status: 'completed', actual_duration_min: w.planned_duration_min, rpe: 3, pain: 0, comment: '', created_at: `${w.workout_date}T20:00:00Z` });
  });
  if (unlinkedSunday) tables.activities.push({ id: `a-${athlete}-sun`, athlete_id: athlete, intervals_activity_id: `i-${athlete}-sun`, activity_date: `${P.addDays(lastMonday, 6)}T09:00:00`, sport: 'Run', name: 'Salida', duration_sec: 30 * 60, raw_summary: {} });
}
walkRunWeek(W);
walkRunWeek(U, { unlinkedSunday: true });
// G: semana que viene ya publicada: lunes «fuerza en casa» (sin metadatos), miércoles clase antigua por título, viernes «Fuerza» sin más.
{
  const twId = `tw-${G}-next`;
  tables.training_weeks.push({ id: twId, athlete_id: G, week_start: nextMonday, end_date: day(6), status: 'published', title: 'Semana' });
  const st = (i, title) => ({ id: crypto.randomUUID(), athlete_id: G, training_week_id: twId, workout_date: day(i), sport: 'Strength', is_strength: true, title, planned_duration_min: 60, blocks: [] });
  tables.workouts.push(st(0, 'Fuerza en casa'), st(2, 'Clase de gimnasio dirigida'), st(4, 'Fuerza'));
  tables.workouts.push({ id: crypto.randomUUID(), athlete_id: G, training_week_id: twId, workout_date: day(1), sport: 'Run', title: 'Rodaje', planned_duration_min: 45, blocks: [{ type: 'steady', duration_min: 45, target: 'Z2' }] });
}
// Z: temporada guiada 10K en seis meses desde el lunes que viene.
{
  const prof = tables.athlete_profiles[0];
  const answers = { race: '10K', race_date: P.addDays(nextMonday, 188), race_name: '10K', level: 'nuevo', long_day: 5, strength: 1, start_date: nextMonday, days: P.daysFromProfile(prof), history_minutes: 0 };
  const st = P.buildStructure(answers);
  tables.macrocycles.push({ id: `m-${Z}`, athlete_id: Z, season_id: `s-${Z}`, name: '10K', start_date: st.start, end_date: st.end, ...P.macroPayload(answers, st, null) });
  st.mesos.forEach((m, i) => { tables.mesocycles.push({ id: `me-${Z}-${i}`, athlete_id: Z, macrocycle_id: `m-${Z}`, ...P.mesoPayload(m) }); m.weeks.forEach((w, j) => { const micro = P.microPayload(m, w, null, answers); tables.training_weeks.push({ id: `tw-${Z}-${i}-${j}`, athlete_id: Z, mesocycle_id: `me-${Z}-${i}`, week_start: w.start, end_date: w.end, microcycle_type: w.type, planned_hours: micro.planned.hours, target_load: micro.planned.load, planned_strength_sessions: micro.planned.strength_sessions, coach_comment: micro.notes, status: 'draft' }); }); });
  tables.__answers = answers; tables.__st = st;
}
const SEASON = { answers: tables.__answers, st: tables.__st };
delete tables.__answers; delete tables.__st;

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
let F = null; try { F = require('../workout-facts.js'); } catch { F = null; }
const call = async (name, args) => {
  let body; const res = { writeHead() {}, end(b) { body = b; } };
  const req = { method: 'POST', headers: { authorization: `Bearer ${token}` }, async *[Symbol.asyncIterator]() { yield JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }); } };
  await hook.handleMcp(req, res, new URL('http://x/mcp'));
  return JSON.parse(body);
};
async function coachRest(method, path, body) {
  let status, out; const res = { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = b; } };
  const req = { method, url: path, headers: { cookie: 'rf_access=token-sintetico', host: 'x' }, async *[Symbol.asyncIterator]() { if (body !== undefined) yield JSON.stringify(body); } };
  await hook.handle(req, res, new URL(`http://x${path}`));
  return { status, data: out ? JSON.parse(out) : null };
}
const deps = { db: (t, q, o) => global.fetch(`http://supabase.test/rest/v1/${t}${q ? `?${q}` : ''}`, { method: (o && o.method) || 'GET', body: o && o.body !== undefined ? JSON.stringify(o.body) : undefined }).then(async r => JSON.parse(await r.text())), authorize: async () => {}, coachId: COACH, runZones: async () => ({ status: 'not_configured' }), serviceVersion: 'test', mode: 'shadow' };
const codes = r => (r.plan_check ? r.plan_check.reasons : r.reasons).map(x => x.code);
const blockCodes = r => [...new Set((r.plan_check ? r.plan_check.reasons : r.reasons).filter(x => x.severity === 'block').map(x => x.code))].sort();
const meta = w => (w.blocks || []).find(b => b.type === 'runflow_meta') || {};
const isClass = w => Boolean(meta(w).guided_gym);
const preview = (athlete, workouts, review = thisMonday) => service.previewForAthlete(deps, { athlete_id: athlete, review_week_start: review, workouts, explicitPlan: true });
async function propose(athlete, workouts, week = nextMonday) {
  const saved = await call('create_week_proposal', { athlete_id: athlete, week_start: week, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Sintética.', workouts });
  const sc = saved.result.structuredContent || {};
  const id = (sc.proposal && sc.proposal.id) || sc.id;
  assert.ok(id, JSON.stringify(saved.result.content && saved.result.content[0]).slice(0, 400));
  const row = tables.workout_templates.find(r => r.id === id);
  const check = await coachRest('POST', `/api/coach/assistant-proposals/${id}/check`, {});
  return { id, stored: row.template_data.week.workouts, check: check.data };
}

test('Preparación: el entrenador confirma «sin restricciones»', async () => {
  for (const id of ALL) assert.equal((await coachRest('POST', `/api/coach/assistant-restrictions/${id}/confirm-none`, {})).status, 201);
});

// ---------- P0.1 ----------
test('P0.1 Carrera continua de 28 min con metadatos de caminar y correr: cuenta 28 min corriendo y se bloquea', async () => {
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const target = base.workouts.find(w => w.sport !== 'Strength');
  const disguised = { ...target, blocks: [{ type: 'steady', duration_min: target.planned_duration_min, target: 'Z2' }, meta(target)] };
  assert.equal(DE.runExposure([disguised]), target.planned_duration_min, 'los bloques mandan: toda la sesión es carrera');
  const r = await preview(Z, base.workouts.map(w => (w === target ? disguised : w)));
  assert.ok(codes(r).includes('BLOCK_META_CONFLICT'), codes(r).join());
  assert.ok(codes(r).includes('DEBUT_CONTINUOUS_RUN'), codes(r).join());
  assert.equal(r.plan_check.sporting, 'block');
});

test('P0.1 Series Z5 con recuperación andando y metadatos de caminar y correr: es intensidad', async () => {
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const target = base.workouts.find(w => w.sport !== 'Strength');
  const z5 = { ...target, blocks: target.blocks.map(b => (b.type === 'central' ? { ...b, name: '6 × 1\' fuerte', target: 'Z5' } : b)) };
  assert.equal(DE.plannedCost(z5).hard, true, 'Z5 en los bloques es intensidad aunque los metadatos digan caminar y correr');
  const r = await preview(Z, base.workouts.map(w => (w === target ? z5 : w)));
  assert.ok(codes(r).includes('BLOCK_META_CONFLICT'), codes(r).join());
  assert.equal(r.plan_check.sporting, 'block');
});

test('P0.1 Metadatos que rebajan los minutos (6) frente a bloques de 8 × (3\' + 1\'): cuentan 24 y se bloquea', async () => {
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const target = base.workouts.find(w => w.sport !== 'Strength');
  const more = { ...target, blocks: target.blocks.map(b => (b.type === 'central' ? { ...b, repetitions: 8, work_value: 3, recovery_value: 1 } : b)) };
  assert.equal(DE.runExposure([more]), 24);
  const r = await preview(Z, base.workouts.map(w => (w === target ? more : w)));
  assert.ok(codes(r).includes('BLOCK_META_CONFLICT') && codes(r).includes('DEBUT_RUN_ABOVE_PROTOCOL'), codes(r).join());
});

test('P0.1 Caso positivo: el generador produce caminar y correr sin contradicciones durante 10 semanas', () => {
  assert.ok(F, 'falta workout-facts.js');
  SEASON.st.weeks.slice(0, 10).forEach((wk, i) => {
    const sessions = P.buildWeekSessions(SEASON.answers, SEASON.st, wk, planner.libraryRows());
    sessions.forEach(s => assert.deepEqual(F.factConflicts(s), [], `semana ${i + 1} «${s.title}»`));
    sessions.filter(s => !s.is_strength).forEach(s => {
      assert.equal(DE.runExposure([s]), meta(s).run_minutes, `semana ${i + 1}: bloques = metadatos`);
      assert.equal(F.blockExposure(s).total, s.planned_duration_min, `semana ${i + 1}: duración = bloques`);
      assert.equal(DE.plannedCost(s).hard, false);
    });
  });
});

// ---------- P0.2 ----------
test('P0.2 Semana hecha de caminar y correr: 18 min corriendo, no 84 de duración; la referencia es 18', async () => {
  const ctx = await weekly.weeklyContext(deps, { athlete_id: W, review_week_start: lastMonday });
  const ex = ctx.review.summary.executed;
  assert.equal(ex.running_minutes, 18, JSON.stringify(ex));
  assert.equal(ex.running_duration_minutes, 84);
  assert.equal(ex.running_walk_minutes, 66);
  const units = ctx.review.executed_units.filter(u => u.discipline === 'run');
  assert.ok(units.every(u => u.exposure_source === 'estructura_del_plan' && u.run_minutes === 6 && u.walk_minutes === 22), JSON.stringify(units));
  const sg = DE.signalsFromWeeklyContext(ctx);
  assert.equal(sg.history.recent_run_minutes, 18);
  // Tres carreras continuas de 28 min (84) no pasan; el paso siguiente del protocolo (24 corriendo) sí.
  const cont = [1, 3, 5].map(i => ({ workout_date: P.addDays(thisMonday, i), sport: 'Run', title: 'Rodaje', planned_duration_min: 28, blocks: [{ type: 'steady', duration_min: 28, target: 'Z2' }] }));
  const no = await preview(W, cont, lastMonday);
  assert.ok(codes(no).includes('VOLUME_ABOVE_TOLERANCE'), JSON.stringify([no.decision.decision, codes(no)]));
  const next = [1, 3, 5].map(i => ({ ...P.walkRunSession(1, P.addDays(thisMonday, i), 45) }));
  const ok = await preview(W, next, lastMonday);
  assert.ok(!codes(ok).includes('VOLUME_ABOVE_TOLERANCE') && !codes(ok).includes('BLOCK_META_CONFLICT'), JSON.stringify(ok.plan_check.reasons));
});

test('P0.2 Exposición indeterminable (salida sin vincular en semana de caminar y correr): se dice y no se progresa', async () => {
  const ctx = await weekly.weeklyContext(deps, { athlete_id: U, review_week_start: lastMonday });
  const ex = ctx.review.summary.executed;
  assert.equal(ex.running_exposure_unknown_units, 1, JSON.stringify(ex));
  assert.equal(ex.running_minutes, 18, 'la salida dudosa no se cuenta como carrera');
  const r = await service.previewForAthlete(deps, { athlete_id: U, review_week_start: lastMonday });
  assert.ok(r.decision.reason_codes.includes('EXPOSURE_UNCERTAIN'), r.decision.reason_codes.join());
  assert.notEqual(r.decision.decision, 'increase');
  assert.ok(r.decision.constraints.some(c => c.code === 'NO_PROGRESSION'));
});

test('P0.2 Simulador: sin semana duplicada al empezar; perfiles de debut (0 min, clases L y X) y de 45 min presentes', () => {
  const sim = require('./sim-synthetic-p0.cjs');
  assert.ok(sim.seed && sim.PROFILES, 'el simulador exporta seed y PROFILES');
  const review1 = P.addDays(sim.START, -7);
  for (const pr of sim.PROFILES) {
    const { t } = sim.seed(pr);
    const acts = t.activities.map(a => a.activity_date.slice(0, 10));
    assert.ok(acts.every(d => d < review1), `${pr.key}: la semana revisada de k=1 se ejecuta una sola vez (no se siembra)`);
    const perWeek = new Map();
    acts.forEach(d => { const m = P.mondayOf(d); perWeek.set(m, (perWeek.get(m) || 0) + 1); });
    const habitCount = Object.entries(pr.habit).filter(([k]) => k !== 'strength').reduce((s, [, l]) => s + l.length, 0);
    for (const [m, n] of perWeek) assert.ok(n <= habitCount, `${pr.key} ${m}: ${n} actividades > hábito ${habitCount}`);
    if (pr.gapWeeks) assert.ok(acts.every(d => d < P.addDays(sim.START, -7 * pr.gapWeeks)), `${pr.key}: el hueco es real`);
  }
  const debut = sim.PROFILES.find(p => /desde cero/i.test(p.name));
  assert.ok(debut, 'perfil de debut desde cero');
  assert.equal(['run', 'trail'].flatMap(k => debut.habit[k] || []).length, 0, 'cero minutos de carrera previos');
  const gym = debut.availability.days.filter(d => (d.activity_types || []).includes('gym'));
  assert.deepEqual(gym.map(d => [d.day, d.strength_minutes, d.strength_start]), [[1, 60, '18:00'], [3, 60, '18:00']]);
  const b45 = sim.PROFILES.find(p => /45 min/.test(p.name));
  assert.ok(b45, 'perfil de 45 min previos');
  assert.equal(['run', 'trail'].flatMap(k => b45.habit[k] || []).reduce((s, [, m]) => s + m, 0), 45);
});

// ---------- P0.3 ----------
test('P0.3 La propuesta guardada conserva hora, RPE objetivo, is_strength y metadatos; preview y /check coinciden', async () => {
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const ws = base.workouts.map(w => (isClass(w) ? { ...w, rpe_target: 5 } : w));
  const pre = await preview(Z, ws);
  const { stored, check } = await propose(Z, ws);
  const classes = stored.filter(isClass);
  assert.equal(classes.length, 2);
  classes.forEach(w => {
    assert.equal(w.start_time, '18:00');
    assert.equal(w.rpe_target, 5);
    assert.equal(w.is_strength, true);
    assert.equal(meta(w).start_local, '18:00');
    assert.equal(meta(w).rpe_target, 5);
    assert.equal(DE.plannedCost(w).rpe_target, 5);
  });
  stored.filter(w => !w.is_strength).forEach(w => assert.equal(meta(w).walk_run, true));
  const storedPre = await preview(Z, stored);
  assert.deepEqual(blockCodes(storedPre), blockCodes(pre), 'guardar no cambia el veredicto');
  assert.deepEqual([...new Set(check.blocks.map(b => b.code))].sort(), blockCodes(pre), JSON.stringify(check.blocks));
});

test('P0.3 Hora o RPE contradictorios entre campo y metadatos: FIELD_META_CONFLICT en preview y en /check', async () => {
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const first = base.workouts.find(isClass);
  const variants = {
    hora: { ...first, start_time: '18:00', blocks: first.blocks.map(b => (b.type === 'runflow_meta' ? { ...b, start_local: '19:00' } : b)) },
    rpe: { ...first, rpe_target: 5, blocks: first.blocks.map(b => (b.type === 'runflow_meta' ? { ...b, rpe_target: 9 } : b)) },
  };
  for (const [name, bad] of Object.entries(variants)) {
    const ws = base.workouts.map(w => (w === first ? bad : w));
    const pre = await preview(Z, ws);
    assert.ok(codes(pre).includes('FIELD_META_CONFLICT'), `${name} preview: ${codes(pre).join()}`);
    const { check } = await propose(Z, ws);
    assert.ok(check.blocks.some(b => b.code === 'FIELD_META_CONFLICT'), `${name} /check: ${JSON.stringify(check.blocks)}`);
  }
});

test('P0.3 Guardar en el servidor: hora y RPE objetivo pasan a runflow_meta (los bloques son lo único que se guarda)', () => {
  assert.ok(F, 'falta workout-facts.js');
  const blocks = F.foldDecisionFields({ start_time: '18:00', rpe_target: [5, 6], participation: 'adapted', optional: true }, [{ type: 'runflow_meta', guided_gym: true }]);
  assert.deepEqual(blocks.find(b => b.type === 'runflow_meta'), { type: 'runflow_meta', guided_gym: true, start_local: '18:00', rpe_target: [5, 6], participation: 'adapted', optional: true });
  // Un metadato que ya existe no se sobrescribe: la contradicción sigue visible.
  const kept = F.foldDecisionFields({ start_time: '18:00' }, [{ type: 'runflow_meta', start_local: '19:00' }]);
  assert.equal(kept.find(b => b.type === 'runflow_meta').start_local, '19:00');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(src, /WorkoutFacts\.foldDecisionFields\(source/, 'normaliseWorkout del servidor pliega los campos de decisión');
});

// ---------- P0.4 ----------
test('P0.4 Fuerza en casa nunca cubre la clase (aunque sea la única fuerza del día); contexto y verificador coinciden', async () => {
  const ctx = await weekly.weeklyContext(deps, { athlete_id: G, review_week_start: thisMonday });
  const res = Object.fromEntries(ctx.fixed_commitments.filter(x => x.kind === 'guided_strength').map(r => [r.date, r]));
  assert.notEqual(res[day(0)].status, 'covered', JSON.stringify(res[day(0)]));
  assert.ok(res[day(0)].conflicts.some(c => c.type === 'free_strength_not_class'));
  // La clase antigua (por título) sí se reconoce; solo le falta la hora de la ficha.
  assert.ok(res[day(2)].matched_workout_id, JSON.stringify(res[day(2)]));
  assert.deepEqual(res[day(2)].conflicts.map(c => c.type), ['time_missing']);
  assert.equal(res[day(0)].matched_workout_id, null);
  assert.equal(res[day(4)].matched_workout_id, null);
  assert.equal(res[day(4)].status, 'conflict', 'fuerza sin marca: se pregunta, no cubre');
  const sessions = tables.workouts.filter(w => w.athlete_id === G && w.workout_date >= nextMonday);
  const r = await preview(G, sessions);
  const missing = r.plan_check.reasons.filter(x => x.code === 'FIXED_COMMITMENT_MISSING').map(x => x.text);
  assert.ok(missing.some(t => t.includes(day(0))), JSON.stringify(r.plan_check.reasons));
  assert.ok(missing.some(t => t.includes(day(4))), 'la fuerza sin marca tampoco cubre en el verificador');
  assert.ok(!missing.some(t => t.includes(day(2))));
});

test('P0.4 Un criterio único: generador, contexto y verificador clasifican igual', () => {
  assert.ok(F, 'falta workout-facts.js');
  const sessions = P.buildWeekSessions(SEASON.answers, SEASON.st, SEASON.st.weeks[0], planner.libraryRows());
  sessions.filter(s => s.is_strength).forEach(s => assert.equal(F.guidedClassKind(s), 'guided'));
  const freeLib = { sport: 'Strength', is_strength: true, title: 'Fuerza RunFlow', blocks: [{ type: 'runflow_meta', library_id: 'X' }] };
  const cases = [
    [freeLib, 'free'],
    [{ sport: 'Strength', title: 'Fuerza en casa', blocks: [] }, 'free'],
    [{ sport: 'Strength', title: 'Clase de gimnasio', blocks: [] }, 'guided'],
    [{ sport: 'Strength', title: 'Fuerza', blocks: [] }, 'unknown'],
    [{ sport: 'Strength', title: 'Clase guiada', blocks: [{ type: 'runflow_meta', guided_gym: false }] }, 'free'],
  ];
  for (const [w, kind] of cases) {
    assert.equal(F.guidedClassKind(w), kind, w.title);
    assert.equal(DE.isGuidedClass ? DE.isGuidedClass(w) : null, kind === 'guided', `verificador: ${w.title}`);
  }
});
