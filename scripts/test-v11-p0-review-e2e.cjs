// RunFlow v1.1 · revisión del PR #201: regresiones de extremo a extremo por cada bloqueo, con un contexto
// realista simulado (Supabase en memoria, datos sintéticos, alias inventados; nada real).
// Recorre el conector MCP (propuestas, cambios de semana, modo directo, fútbol, temporada), la ruta del
// entrenador para aprobar, y el servicio/adaptador del Decision Engine. Nunca toca la red.
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.APP_ENCRYPTION_KEY = 'test-key-de-al-menos-24-caracteres';
delete process.env.RUNFLOW_DECISION_ENGINE;
delete process.env.RUNFLOW_ASSISTANT_WRITES;
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const P = require('../public/js/running-guided-plan.js');
const { makeDb } = require('./fake-postgrest.cjs');
const restrictionsLib = require('../coach-restrictions.js');
const footballLib = require('../assistant-football.js');

const COACH = 'coach-a';
const A = 'aaaaaaaa-0000-4000-8000-00000000000a'; // corredor: interrupción + RPE excesivo (RF-T01)
const R = 'cccccccc-0000-4000-8000-00000000000c'; // corredor sin señales (para fallo de fuente)
const H = 'dddddddd-0000-4000-8000-00000000000d'; // senderismo con programa de fútbol sospechoso (RF-T06)
const F = 'eeeeeeee-0000-4000-8000-00000000000e'; // futbolista menor con dolor (RF-T05)
const sign = (id, scopes) => { const payload = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const tokens = { claude: sign('cred-claude', ['read', 'draft']), weekly: sign('cred-weekly', ['read']) };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const thisMonday = P.mondayOf(today), nextMonday = P.addDays(thisMonday, 7);
const day = i => P.addDays(nextMonday, i);
const dayList = list => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: d, can_train: false, activity_types: ['unavailable'], ...(list[d] || {}) })) });
const gym = { can_train: true, activity_types: ['gym'], strength_minutes: 60 };
const runDay = m => ({ can_train: true, activity_types: ['run'], max_minutes: m });
const footDay = { can_train: true, activity_types: ['football'], max_minutes: 90 };

// Programa de fútbol (mismo formato que la app): entreno martes y jueves 90 min, fuerza viernes (sin duración).
const program = { schedule: { week: [[], [{ kind: 'football_training', time: '19:30', duration_min: 90 }], [], [{ kind: 'football_training', time: '19:30', duration_min: 90 }], [{ kind: 'strength', strength_id: 'a', time: '18:00' }], [], []], events: [] }, strength: [{ id: 'a', name: 'Fuerza A', stations: [{ name: 'Sentadilla', work: '40s' }] }] };
const thirteen = `${Number(today.slice(0, 4)) - 13}-01-01`;

const tables = {
  workout_templates: [
    { id: 'cred-claude', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(tokens.claude) } },
    { id: 'p-h', athlete_id: H, coach_user_id: COACH, category: footballLib.PROGRAM_CATEGORY, template_data: program, updated_at: '2026-01-01T00:00:00Z' },
    { id: 'p-f', athlete_id: F, coach_user_id: COACH, category: footballLib.PROGRAM_CATEGORY, template_data: program, updated_at: '2026-01-01T00:00:00Z' },
  ],
  user_roles: [{ user_id: COACH, role: 'coach' }],
  coach_athletes: [A, R, H, F].map(id => ({ coach_user_id: COACH, athlete_id: id })),
  athletes: [
    { id: A, display_name: 'Corredor A (sintético)', intervals_status: 'not_connected', lifecycle_status: 'active' },
    { id: R, display_name: 'Corredor R (sintético)', intervals_status: 'not_connected', lifecycle_status: 'active' },
    { id: H, display_name: 'Senderista H (sintético)', intervals_status: 'not_connected', lifecycle_status: 'active' },
    { id: F, display_name: 'Futbolista F (sintético)', intervals_status: 'not_connected', lifecycle_status: 'active' },
  ],
  athlete_profiles: [
    { athlete_id: A, availability: dayList({ 1: gym, 2: runDay(60), 3: gym, 4: runDay(60), 5: gym, 6: runDay(90) }), level: 'regular', objective: 'Trail de montaña', birth_date: '1990-01-01' },
    { athlete_id: R, availability: dayList({ 2: runDay(60), 4: runDay(60), 6: runDay(90) }), level: 'regular', objective: '10K', birth_date: '1990-01-01' },
    { athlete_id: H, availability: dayList({ 2: runDay(60), 6: runDay(120) }), objective: 'Senderismo de montaña y un 4K' },
    { athlete_id: F, availability: dayList({ 2: footDay, 4: footDay, 5: { can_train: true, activity_types: ['gym'], strength_minutes: 45 }, 6: footDay }), level: 'club', objective: 'Fútbol', birth_date: thirteen },
  ],
  training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [],
  activities: [{ id: 'a1', athlete_id: A, intervals_activity_id: 'i1', activity_date: `${P.addDays(today, -30)}T09:00:00`, sport: 'Run', name: 'Carrera', duration_sec: 3000, raw_summary: {} }],
  manual_session_logs: [],
};
// A: dos fuerzas «ligeras» con RPE 8 y 9 esta semana.
const gymWo = (id, date, extra = {}) => ({ id, athlete_id: A, training_week_id: 'w0', workout_date: date, sport: 'Strength', is_strength: true, title: 'Fuerza guiada (ligera)', summary: 'RPE 4-5 de 10', planned_duration_min: 60, blocks: [{ type: 'runflow_meta', guided_gym: true }], ...extra });
tables.training_weeks.push({ id: 'w0', athlete_id: A, week_start: thisMonday, end_date: P.addDays(thisMonday, 6), status: 'published', title: 'Semana' });
const d1 = P.addDays(today, -1) >= thisMonday ? P.addDays(today, -1) : today;
tables.workouts.push(gymWo('g1', d1), gymWo('g2', today));
tables.manual_session_logs.push(
  { id: 'l1', athlete_id: A, workout_id: 'g1', status: 'completed', actual_duration_min: 60, rpe: 8, pain: 0, comment: '', created_at: `${d1}T18:00:00Z` },
  { id: 'l2', athlete_id: A, workout_id: 'g2', status: 'completed', actual_duration_min: 60, rpe: 9, pain: 2, comment: '', created_at: `${today}T08:00:00Z` },
);
// A: la semana que viene ya existe (borrador) con las 3 clases marcadas «adaptada» y un fartlek (bloqueo previo).
const adapted = [{ type: 'runflow_meta', guided_gym: true, participation: 'adapted' }];
const fartlekBlocks = [{ type: 'warmup', duration_min: 12 }, { type: 'central', name: '8x90s', repetitions: 8, work_value: 90, work_unit: 's', recovery_value: 90, recovery_unit: 's', target: 'Z4' }, { type: 'cooldown', duration_min: 9 }];
tables.training_weeks.push({ id: 'wn', athlete_id: A, week_start: nextMonday, end_date: day(6), status: 'draft', title: 'Semana siguiente', week_type: 'Carga' });
tables.workouts.push(
  { id: 'n1', athlete_id: A, training_week_id: 'wn', workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: adapted, updated_at: 'a' },
  { id: 'n2', athlete_id: A, training_week_id: 'wn', workout_date: day(1), sport: 'Run', title: 'Fartlek', priority: 'B', planned_duration_min: 45, summary: 'RPE 7-8', blocks: fartlekBlocks, updated_at: 'b' },
  { id: 'n3', athlete_id: A, training_week_id: 'wn', workout_date: day(2), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: adapted, updated_at: 'c' },
  { id: 'n5', athlete_id: A, training_week_id: 'wn', workout_date: day(4), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: adapted, updated_at: 'd' },
);
// R: rodajes regulares las últimas semanas (sin señales).
for (let i = 1; i <= 20; i += 3) tables.activities.push({ id: `r${i}`, athlete_id: R, intervals_activity_id: `ir${i}`, activity_date: `${P.addDays(today, -i)}T08:00:00`, sport: 'Run', name: 'Rodaje', duration_sec: 2700, raw_summary: {} });
// F: entreno de fútbol registrado esta semana con RPE 8 y dolor 4 (rodilla).
const fLogDate = P.addDays(today, -1) >= thisMonday ? P.addDays(today, -1) : today;
tables.manual_session_logs.push({ id: 'lf1', athlete_id: F, workout_id: null, status: 'completed', actual_duration_min: 90, rpe: 8, pain: 4, pain_area: 'rodilla', comment: `RF_FOOTBALL|${JSON.stringify({ kind: 'football_training', plan_date: fLogDate })}`, created_at: `${fLogDate}T20:00:00Z` });

const db = makeDb(tables);
const flags = { failRestrictions: false };
global.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'supabase.test') throw new Error(`Red no permitida en la prueba: ${u.hostname}`);
  if (u.pathname === '/auth/v1/user') return { ok: true, status: 200, text: async () => JSON.stringify({ id: COACH, email: 'coach@example.test' }) };
  if (flags.failRestrictions && decodeURIComponent(u.search).includes(restrictionsLib.CATEGORY)) return { ok: false, status: 503, text: async () => JSON.stringify({ message: 'restricciones no disponibles (simulado)' }) };
  const rows = await db(u.pathname.replace('/rest/v1/', ''), u.search.slice(1), { method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
  return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
};
const writes = [];
globalThis.__runflowWeekWriter = {
  publish: async (athleteId, body) => { writes.push(['publish', athleteId, body]); return { week: body }; },
  saveDraft: async (athleteId, body) => { writes.push(['draft', athleteId, body]); return { ...body }; },
};
const hook = require('../assistant-api-hook.js');
const decisionService = require('../decision-service.js');
const tables2 = hook.CREDENTIAL_PROFILES;
tables.workout_templates.push({ id: 'cred-weekly', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read'], profile: 'weekly_read', tools: [...tables2.weekly_read.tools], apply_disabled: true, token_hash: sha(tokens.weekly) } });

async function rpc(token, method, params) {
  let status, body; const res = { writeHead(s) { status = s; }, end(b) { body = b; } };
  const req = { method: 'POST', headers: { authorization: `Bearer ${token}` }, async *[Symbol.asyncIterator]() { yield JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }); } };
  try { await hook.handleMcp(req, res, new URL('http://x/mcp')); } catch (error) { return { error }; }
  return { status, data: JSON.parse(body) };
}
const call = (name, args, token = tokens.claude) => rpc(token, 'tools/call', { name, arguments: args });
async function coachRest(method, path, body) {
  let status, out; const res = { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = b; } };
  const req = { method, url: path, headers: { cookie: 'rf_access=token-sintetico', host: 'x' }, async *[Symbol.asyncIterator]() { if (body !== undefined) yield JSON.stringify(body); } };
  try { await hook.handle(req, res, new URL(`http://x${path}`)); } catch (error) { return { status: error.status || 500, error: error.message }; }
  return { status, data: out ? JSON.parse(out) : null };
}
const nonAudit = () => db.stats.writes.filter(w => !(w.body && w.body.category === '__runflow_assistant_audit__'));
const withMode = async (mode, fn) => { const prev = process.env.RUNFLOW_DECISION_ENGINE; process.env.RUNFLOW_DECISION_ENGINE = mode; try { return await fn(); } finally { if (prev === undefined) delete process.env.RUNFLOW_DECISION_ENGINE; else process.env.RUNFLOW_DECISION_ENGINE = prev; } };
const codesOf = r => JSON.stringify(r && (r.data ? r.data.result.structuredContent : r));
const series = { title: 'Series 6x3 min', sport: 'Run', planned_duration_min: 50, priority: 'B', summary: 'RPE 8', blocks: [{ type: 'warmup', duration_min: 15 }, { type: 'central', name: '6x3min', repetitions: 6, work_value: 3, work_unit: 'min', recovery_value: 2, recovery_unit: 'min', target: 'Z4' }, { type: 'cooldown', duration_min: 5 }] };
const deps = { db: (t, q, o) => global.fetch(`http://supabase.test/rest/v1/${t}${q ? `?${q}` : ''}`, { method: (o && o.method) || 'GET', body: o && o.body !== undefined ? JSON.stringify(o.body) : undefined }).then(async r => { const x = JSON.parse(await r.text()); if (!r.ok) throw Object.assign(new Error(x.message), { status: r.status }); return x; }), authorize: async () => {}, coachId: COACH, runZones: async () => ({ status: 'not_configured' }), serviceVersion: 'test', mode: 'shadow' };

// ---------- Bloqueo 1: cambios de semana, modo directo y aprobación ----------
test('B1 · editar: añadir series a una semana que YA tenía un fartlek bloqueado se rechaza en modo activo (antes newFailures lo escondía)', async () => {
  await withMode('on', async () => {
    const before = nonAudit().length;
    const r = await call('propose_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'Añadir calidad', changes: [{ action: 'add', workout: { ...series, workout_date: day(3) } }] });
    assert.equal(r.data.result.isError, true, codesOf(r).slice(0, 300));
    assert.match(codesOf(r), /deportivo:INTENSITY_BLOCKED/);
    assert.match(codesOf(r), /already_blocking/, 'muestra también lo que ya fallaba');
    assert.equal(nonAudit().length, before, 'no se guarda nada');
  });
});

test('B1 · editar: quitar el fartlek (mejora estricta, sin bloqueos nuevos) sí se puede proponer en modo activo', async () => {
  await withMode('on', async () => {
    const r = await call('propose_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'Retirar intensidad', changes: [{ action: 'remove', workout_id: 'n2' }] });
    assert.equal(r.data.result.isError, false, codesOf(r).slice(0, 400));
    assert.equal(r.data.result.structuredContent.sporting_check.sporting, 'pass');
  });
});

test('B1 · aplicar (modo directo): un cambio cualquiera que deja el fartlek bloqueado no se aplica en modo activo', async () => {
  await withMode('on', async () => {
    const n = writes.length;
    const r = await call('apply_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'Cambiar título', coach_confirmation: 'sí', changes: [{ action: 'modify', workout_id: 'n1', workout: { title: 'Fuerza guiada (adaptada)' } }] });
    assert.equal(r.data.result.isError, true, codesOf(r).slice(0, 300));
    assert.match(codesOf(r), /INTENSITY_BLOCKED/);
    assert.equal(writes.length, n, 'nada aplicado');
  });
});

test('B1 · aplicar: sin bloqueos (fartlek retirado) se aplica y lleva el resultado deportivo', async () => {
  await withMode('on', async () => {
    const r = await call('apply_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'Retirar intensidad', coach_confirmation: 'sí', changes: [{ action: 'remove', workout_id: 'n2' }] });
    assert.equal(r.data.result.isError, false, codesOf(r).slice(0, 300));
    assert.equal(r.data.result.structuredContent.sporting_check.sporting, 'pass');
  });
});

test('B1 · aprobar: una propuesta guardada en sombra con bloqueo se revalida al aprobar (409 sin nota; con nota queda registrada)', async () => {
  const saved = await call('create_week_proposal', { athlete_id: A, week_start: nextMonday, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Prueba sintética.', workouts: [
    { workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
    { workout_date: day(1), sport: 'Run', title: 'Fartlek', priority: 'B', planned_duration_min: 45, summary: 'RPE 7-8', blocks: fartlekBlocks },
    { workout_date: day(2), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
    { workout_date: day(4), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
  ] });
  assert.equal(saved.data.result.isError, false, codesOf(saved).slice(0, 300));
  const id = saved.data.result.structuredContent.proposal.id;
  await withMode('on', async () => {
    const check = await coachRest('POST', `/api/coach/assistant-proposals/${id}/check`, {});
    assert.equal(check.status, 200, JSON.stringify(check));
    assert.equal(check.data.allowed, false);
    assert.equal(check.data.overridable, true);
    assert.ok(check.data.blocks.some(b => b.code === 'INTENSITY_BLOCKED'));
    assert.ok(check.data.blocks.some(b => b.code === 'STRENGTH_PARTICIPATION_REQUIRED'));
    const noNote = await coachRest('PATCH', `/api/coach/assistant-proposals/${id}`, { status: 'approved' });
    assert.equal(noNote.status, 409);
    const withNote = await coachRest('PATCH', `/api/coach/assistant-proposals/${id}`, { status: 'approved', sporting_review: { note: 'Lo he hablado con el atleta; el fartlek será suave.' } });
    assert.equal(withNote.status, 200, JSON.stringify(withNote));
    assert.equal(withNote.data.proposal.sporting_review.override_note, 'Lo he hablado con el atleta; el fartlek será suave.');
    assert.ok(db.stats.writes.some(w => w.body && w.body.category === '__runflow_assistant_audit__' && w.body.name === 'proposal_approval_checked'), 'queda en la auditoría');
  });
  // En sombra la aprobación no se bloquea (comportamiento actual).
  const shadow = await coachRest('PATCH', `/api/coach/assistant-proposals/${id}`, { status: 'approved' });
  assert.equal(shadow.status, 200);
});

// ---------- Bloqueo 2: restricciones fail-closed y exposición por disciplina ----------
test('B2 · fallo de fuente: si no se pueden leer las restricciones, en modo activo no se guarda ni una semana fácil', async () => {
  flags.failRestrictions = true;
  try {
    const preview = await call('get_decision_preview', { athlete_id: R });
    const out = preview.data.result.structuredContent;
    assert.ok(out.decision.reason_codes.includes('RESTRICTIONS_UNAVAILABLE'), JSON.stringify(out.decision.reason_codes));
    assert.notEqual(out.decision.decision, 'increase');
    await withMode('on', async () => {
      const before = nonAudit().length;
      const r = await call('create_week_proposal', { athlete_id: R, week_start: nextMonday, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Rodar suave.', objetivo_coach: 'Semana fácil.', workouts: [{ workout_date: day(1), sport: 'Run', title: 'Rodaje suave', planned_duration_min: 40, priority: 'C', blocks: [{ type: 'steady', name: 'Rodaje', duration_min: 40, target: 'Z2' }] }] });
      assert.equal(r.data.result.isError, true, codesOf(r).slice(0, 300));
      assert.match(codesOf(r), /SOURCE_UNAVAILABLE/);
      assert.equal(nonAudit().length, before);
    });
  } finally { flags.failRestrictions = false; }
});

test('B2 · «no aumentar carga complementaria» bloquea también un rodaje suave de 30 min a un futbolista (servicio + adaptador)', async () => {
  await restrictionsLib.saveRestriction(deps.db, { coachId: COACH, athleteId: F, input: { text: 'No añadir carga extra', scope: ['supplemental_load'], no_increase: true, start_date: P.addDays(today, -10) } });
  const out = await decisionService.previewForAthlete(deps, { athlete_id: F, review_week_start: thisMonday, explicitPlan: true, fromDate: today, workouts: [
    { workout_date: day(1), sport: 'Football', title: 'Entreno', planned_duration_min: 90 },
    { workout_date: day(3), sport: 'Football', title: 'Entreno', planned_duration_min: 90 },
    { workout_date: day(4), sport: 'Strength', is_strength: true, title: 'Fuerza A', planned_duration_min: 45 },
    { workout_date: day(5), sport: 'Run', title: 'Rodaje suave', planned_duration_min: 30, blocks: [{ type: 'steady', name: 'Rodaje', duration_min: 30, target: 'Z2' }] },
  ] });
  assert.equal(out.plan_check.sporting, 'block');
  const sup = out.plan_check.reasons.filter(r => r.code === 'SUPPLEMENTAL_LOAD_BLOCKED');
  assert.equal(sup.length, 1, JSON.stringify(out.plan_check.reasons.map(r => r.code)));
  assert.equal(sup[0].workout.date, day(5), 'solo el rodaje añadido; lo del programa (entrenos y fuerza) es compromiso');
  assert.deepEqual(out.plan_check.planned_minutes_by_discipline, { football: 180, strength: 45, run: 30 });
});

test('B2 · ámbito «no aumentar carrera»: más minutos de carrera que los confirmados se bloquea; restricción en texto libre = no progresar', async () => {
  await restrictionsLib.saveRestriction(deps.db, { coachId: COACH, athleteId: R, input: { text: 'No subir volumen de carrera', scope: ['run'], no_increase: true, start_date: P.addDays(today, -3) } });
  const out = await decisionService.previewForAthlete(deps, { athlete_id: R, review_week_start: thisMonday, explicitPlan: true, fromDate: today, workouts: [1, 3, 5].map(i => ({ workout_date: day(i), sport: 'Run', title: 'Rodaje', planned_duration_min: 70, blocks: [{ type: 'steady', name: 'Rodaje', duration_min: 70, target: 'Z2' }] })) });
  assert.ok(out.plan_check.reasons.some(r => r.code === 'EXPOSURE_INCREASE_BLOCKED' || r.code === 'EXPOSURE_UNVERIFIABLE'), JSON.stringify(out.plan_check.reasons.map(r => r.code)));
  assert.ok(out.decision.constraints.some(c => c.code === 'NO_INCREASE_SCOPE' && c.scope.includes('run')));
  assert.notEqual(out.decision.decision, 'increase');
});

// ---------- Bloqueo 3: opcional no es ligero; fuerza con RPE alto en clase reservada ----------
test('B3 · una sesión intensa marcada opcional se bloquea igual; una clase reservada con RPE 8 pide participación explícita', async () => {
  const optionalSeries = P.makeOptional ? P.makeOptional({ ...series, workout_date: day(3) }) : { ...series, workout_date: day(3), optional: true };
  await withMode('on', async () => {
    const r = await call('create_week_proposal', { athlete_id: A, week_start: nextMonday, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Prueba sintética.', workouts: [
      { workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, rpe_target: 8, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
      { workout_date: day(2), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: adapted },
      { workout_date: day(4), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: adapted },
      optionalSeries,
    ] });
    assert.equal(r.data.result.isError, true, codesOf(r).slice(0, 300));
    const text = codesOf(r);
    assert.match(text, /INTENSITY_BLOCKED/);
    assert.match(text, /\(opcional\)/);
    assert.match(text, /STRENGTH_PARTICIPATION_REQUIRED/);
  });
});

// ---------- Bloqueo 4: RF-T06 por el adaptador real ----------
test('B4 · RF-T06: senderismo con programa de fútbol sin actividad de fútbol → confirmar, sin escribir; edad desconocida no es adulto', async () => {
  const r = await call('get_decision_preview', { athlete_id: H });
  const d = r.data.result.structuredContent.decision;
  assert.equal(d.decision, 'insufficient_data');
  assert.equal(d.data_status, 'needs_confirmation');
  assert.ok(d.reason_codes.includes('PROFILE_MISMATCH'), JSON.stringify(d.reason_codes));
  assert.ok(d.reason_codes.includes('AGE_UNKNOWN'));
  assert.notEqual(d.readiness, 'verde');
  await withMode('on', async () => {
    const before = nonAudit().length;
    const f = await call('apply_football_plan', { athlete_id: H, add_events: [{ date: day(2), kind: 'strength', strength_id: 'a' }], coach_confirmation: 'prueba' });
    assert.equal(f.data.result.isError, true, codesOf(f).slice(0, 300));
    assert.equal(nonAudit().length, before, 'no se toca el programa');
    const s = await call('create_season_proposal', { athlete_id: H, answers: {}, justification: 'prueba' });
    assert.equal(s.data.result.isError, true);
    assert.match(codesOf(s), /deportivo:insufficient_data/);
  });
});

// ---------- Bloqueo 5: RF-T05 fútbol por adaptador y servicio ----------
test('B5 · RF-T05: la exposición de fútbol incluye la fuerza del programa; el dolor y el RPE del entreno registrado cuentan', async () => {
  const out = await decisionService.previewForAthlete(deps, { athlete_id: F, review_week_start: thisMonday });
  const d = out.decision;
  const ex = d.intervention.football_exposure;
  assert.ok(ex, JSON.stringify(d.reason_codes));
  // 2 entrenos de 90 + la fuerza del viernes (el programa la estima en 1 min por sus estaciones). Antes: 180 (sin fuerza).
  assert.equal(ex.known_minutes, 181);
  assert.ok(d.facts.some(f => f.metric === 'pain' && f.value === 4), 'dolor del entreno de fútbol');
  assert.ok(d.reason_codes.includes('SYMPTOMS_REPORTED'));
  assert.ok(d.reason_codes.includes('MINOR_ATHLETE'));
  assert.ok(d.constraints.some(c => c.code === 'NO_ADULT_DOSE_EXTRAPOLATION' && c.severity === 'block'));
  assert.notEqual(d.decision, 'increase');
});

// ---------- Bloqueo 6: plan vacío / vaciar semana con clases reservadas ----------
test('B6 · vaciar la semana (clear_week) con clases reservadas se rechaza en modo activo', async () => {
  await withMode('on', async () => {
    const n = writes.length;
    const r = await call('apply_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'Vaciar', coach_confirmation: 'sí', clear_week: true });
    assert.equal(r.data.result.isError, true, codesOf(r).slice(0, 300));
    assert.equal((codesOf(r).match(/FIXED_COMMITMENT_MISSING/g) || []).length >= 3, true);
    assert.equal(writes.length, n);
    const p = await call('propose_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'Vaciar', clear_week: true });
    assert.equal(p.data.result.isError, true, 'tampoco como propuesta: añade bloqueos nuevos');
  });
});

test('B6 · un plan explícito vacío o con la clase acortada no pasa (servicio)', async () => {
  const empty = await decisionService.previewForAthlete(deps, { athlete_id: A, review_week_start: thisMonday, explicitPlan: true, fromDate: today, workouts: [] });
  assert.equal(empty.plan_check.sporting, 'block');
  assert.equal(empty.plan_check.reasons.filter(r => r.code === 'FIXED_COMMITMENT_MISSING').length, 3);
  const short = await decisionService.previewForAthlete(deps, { athlete_id: A, review_week_start: thisMonday, explicitPlan: true, fromDate: today, workouts: [0, 2, 4].map(i => ({ workout_date: day(i), sport: 'Strength', is_strength: true, title: 'Fuerza', planned_duration_min: i === 2 ? 30 : 60, rpe_target: 5, blocks: [{ type: 'runflow_meta', guided_gym: true }] })) });
  assert.deepEqual(short.plan_check.reasons.filter(r => r.severity === 'block').map(r => r.code), ['FIXED_COMMITMENT_CHANGED']);
  // Sin plan (vista previa) no hay nada que comprobar: no se inventa un «pass».
  const none = await decisionService.previewForAthlete(deps, { athlete_id: A, review_week_start: thisMonday });
  assert.equal(none.plan_check.sporting, 'not_applicable');
});

// ---------- Prioridad alta ----------
test('Alta · credencial weekly_read: get_decision_preview disponible y solo lectura; no puede proponer', async () => {
  const list = await rpc(tokens.weekly, 'tools/list');
  assert.ok(list.data.result.tools.some(t => t.name === 'get_decision_preview'));
  const before = nonAudit().length;
  const r = await call('get_decision_preview', { athlete_id: A }, tokens.weekly);
  assert.equal(r.data.result.isError, false);
  assert.equal(nonAudit().length, before);
  const w = await call('create_week_proposal', { athlete_id: A, week_start: nextMonday, workouts: [] }, tokens.weekly);
  assert.ok(w.error && [401, 403].includes(w.error.status));
});

test('Alta · RUNFLOW_ASSISTANT_WRITES=off: el asistente queda en solo lectura (piloto en sombra)', async () => {
  process.env.RUNFLOW_ASSISTANT_WRITES = 'off';
  try {
    const before = nonAudit().length, n = writes.length;
    const r = await call('apply_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'x', coach_confirmation: 'sí', changes: [{ action: 'remove', workout_id: 'n2' }] });
    assert.equal(r.error.status, 403);
    const p = await call('propose_week_changes', { athlete_id: A, week_start: nextMonday, reason: 'x', changes: [{ action: 'remove', workout_id: 'n2' }] });
    assert.equal(p.error.status, 403);
    const read = await call('get_decision_preview', { athlete_id: A });
    assert.equal(read.data.result.isError, false, 'leer sigue funcionando');
    assert.equal(nonAudit().length, before);
    assert.equal(writes.length, n);
  } finally { delete process.env.RUNFLOW_ASSISTANT_WRITES; }
});

test('Alta · minutos de carrera: solo run/trail (un paseo o la bici no son carrera)', async () => {
  const out = await decisionService.previewForAthlete(deps, { athlete_id: R, review_week_start: thisMonday, explicitPlan: true, fromDate: today, workouts: [
    { workout_date: day(1), sport: 'Run', title: 'Rodaje', planned_duration_min: 40, blocks: [{ type: 'steady', name: 'Rodaje', duration_min: 40, target: 'Z2' }] },
    { workout_date: day(3), sport: 'Ride', title: 'Bici suave', planned_duration_min: 90 },
    { workout_date: day(5), sport: 'Walk', title: 'Paseo', planned_duration_min: 60 },
  ] });
  assert.equal(out.decision.verifier && out.plan_check.planned_minutes_by_discipline.run, 40);
  assert.equal(out.plan_check.planned_minutes_by_discipline.bike, 90);
});

// ---------- Segunda revisión (commit a85fa50): tres casos reproducidos por el revisor ----------
const DE = require('../decision-engine.js');
const baseSignals = over => ({ athlete: { mode: 'running', mode_confirmed: true, is_minor: false, objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok', restrictions_known: true }, restrictions_status: 'ok', reservations: [], recent_sessions: [], history: { avg_run_minutes: 30, minutes_by_discipline: { run: 30 }, consistent_weeks: 6 }, ...over });
const easy = (date, min, extra = {}) => ({ workout_date: date, sport: 'Run', title: 'Rodaje suave', planned_duration_min: min, blocks: [{ type: 'steady', name: 'Rodaje', duration_min: min, target: 'Z2' }], ...extra });

test('R2.1 · «no aumentar carrera»: 30 obligatorios + 30 opcionales frente a 30 confirmados se bloquea (exposición potencial)', () => {
  const s = baseSignals({ restrictions: [{ id: 'r', text: 'No subir carrera', scope: ['run'], active: true, no_increase: true }] });
  const d = DE.decide(s);
  const check = DE.sportingCheck({ workouts: [easy(day(1), 30), easy(day(3), 30, { optional: true })], decision: d, signals: s, explicitPlan: true });
  assert.equal(check.sporting, 'block');
  assert.ok(check.reasons.some(r => r.code === 'EXPOSURE_INCREASE_BLOCKED'), JSON.stringify(check.reasons.map(r => r.code)));
  const ok = DE.sportingCheck({ workouts: [easy(day(1), 30)], decision: d, signals: s, explicitPlan: true });
  assert.ok(!ok.reasons.some(r => r.code.startsWith('EXPOSURE')), 'igual que lo confirmado sí pasa');
});

test('R2.2 · «no aumentar intensidad»: una sesión Z4 se bloquea si sube o si no hay referencia', () => {
  const s = baseSignals({ restrictions: [{ id: 'r', text: 'Sin subir intensidad', scope: ['intensity'], active: true, no_increase: true }] });
  const d = DE.decide(s);
  const z4 = { workout_date: day(2), sport: 'Run', title: 'Umbral', planned_duration_min: 45, blocks: [{ type: 'central', name: '3x8', repetitions: 3, work_value: 8, work_unit: 'min', recovery_value: 3, recovery_unit: 'min', target: 'Z4' }] };
  const unknownRef = DE.sportingCheck({ workouts: [z4], decision: d, signals: s, explicitPlan: true });
  assert.ok(unknownRef.reasons.some(r => r.code === 'INTENSITY_UNVERIFIABLE'), JSON.stringify(unknownRef.reasons.map(r => r.code)));
  const withRef = DE.sportingCheck({ workouts: [z4, { ...z4, workout_date: day(4) }], decision: d, signals: { ...s, history: { ...s.history, hard_sessions_per_week: 1 } }, explicitPlan: true });
  assert.ok(withRef.reasons.some(r => r.code === 'INTENSITY_INCREASE_BLOCKED'));
  const same = DE.sportingCheck({ workouts: [z4], decision: d, signals: { ...s, history: { ...s.history, hard_sessions_per_week: 1 } }, explicitPlan: true });
  assert.ok(!same.reasons.some(r => r.code.startsWith('INTENSITY_')), 'la misma intensidad que la confirmada pasa');
});

test('R2.3 · fútbol, menor, «no aumentar complementaria»: fuerza oficial de 30 min + otra de 30 el mismo día se bloquea; alargar la oficial también', () => {
  const s = { athlete: { mode: 'football', mode_confirmed: true, is_minor: true, objective: 'Fútbol', experience: 'club', availability_configured: true, history_coverage: 'ok', restrictions_known: true },
    restrictions_status: 'ok', reservations: [], restrictions: [{ id: 'r', text: 'Sin carga extra', scope: ['supplemental_load'], active: true, no_increase: true }],
    football: { program_detected: true, confirmed_units: 4, scheduled: [{ date: day(4), kind: 'strength', minutes: 30 }], match_confirmed: null }, history: { minutes_by_discipline: {} } };
  const d = DE.decide(s);
  const str = (min, title) => ({ workout_date: day(4), sport: 'Strength', is_strength: true, title, planned_duration_min: min });
  const twice = DE.sportingCheck({ workouts: [str(30, 'Fuerza A'), str(30, 'Fuerza extra')], decision: d, signals: s, explicitPlan: true });
  assert.equal(twice.reasons.filter(r => r.code === 'SUPPLEMENTAL_LOAD_BLOCKED').length, 1, JSON.stringify(twice.reasons.map(r => r.code)));
  const longer = DE.sportingCheck({ workouts: [str(60, 'Fuerza A')], decision: d, signals: s, explicitPlan: true });
  assert.ok(longer.reasons.some(r => r.code === 'FIXED_COMMITMENT_CHANGED'), 'una modificación también se comprueba');
  const same = DE.sportingCheck({ workouts: [str(30, 'Fuerza A')], decision: d, signals: s, explicitPlan: true });
  assert.ok(!same.reasons.some(r => ['SUPPLEMENTAL_LOAD_BLOCKED', 'FIXED_COMMITMENT_CHANGED'].includes(r.code)));
});

// ---------- Escrituras: guardar/publicar del entrenador, aprobación atómica, fútbol y temporada ----------
test('R2 · guardar/publicar desde la web del entrenador: en sombra no calcula nada; en «on» bloquea (409) y una nota solo vale si no son restricciones', async () => {
  const body = { week_start: nextMonday, workouts: [{ workout_date: day(1), sport: 'Run', title: 'Fartlek', planned_duration_min: 45, priority: 'B', blocks: fartlekBlocks }] };
  const calls = db.stats.calls;
  assert.equal(await globalThis.__runflowCoachWeekGate(COACH, A, body), null);
  assert.equal(db.stats.calls, calls, 'sombra: la web del entrenador no cambia (ni una consulta)');
  await withMode('on', async () => {
    await assert.rejects(globalThis.__runflowCoachWeekGate(COACH, A, body), e => e.status === 409 && e.details.some(x => x.code === 'INTENSITY_BLOCKED'));
    const ok = await globalThis.__runflowCoachWeekGate(COACH, A, { ...body, sporting_review: { note: 'Decisión del entrenador.' } });
    assert.equal(ok.override_note, 'Decisión del entrenador.');
    flags.failRestrictions = true;
    try { await assert.rejects(globalThis.__runflowCoachWeekGate(COACH, A, { ...body, sporting_review: { note: 'x' } }), e => e.status === 409); } finally { flags.failRestrictions = false; }
  });
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8');
  assert.equal((src.match(/__runflowCoachWeekGate\(session\.user\.id, athleteId, body\)/g) || []).length, 2, 'guardar y publicar pasan por el verificador');
});

test('R2 · aprobar en el servidor: revalida y escribe en un solo paso (sin nota 409 y nada escrito; con nota se guarda)', async () => {
  const saved = await call('create_week_proposal', { athlete_id: A, week_start: nextMonday, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Prueba sintética.', workouts: [
    ...[0, 2, 4].map(i => ({ workout_date: day(i), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: adapted })),
    { workout_date: day(1), sport: 'Run', title: 'Fartlek', priority: 'B', planned_duration_min: 45, summary: 'RPE 7-8', blocks: fartlekBlocks },
  ] });
  const id = saved.data.result.structuredContent.proposal.id;
  await withMode('on', async () => {
    const n = writes.length;
    const blocked = await coachRest('POST', `/api/coach/assistant-proposals/${id}/approve`, {});
    assert.equal(blocked.status, 409, JSON.stringify(blocked));
    assert.equal(writes.length, n, 'nada escrito');
    const ok = await coachRest('POST', `/api/coach/assistant-proposals/${id}/approve`, { sporting_review: { note: 'Lo asumo yo.' } });
    assert.equal(ok.status, 200, JSON.stringify(ok));
    assert.equal(ok.data.sporting_review.override_note, 'Lo asumo yo.');
    assert.equal(writes.length, n + 1);
    assert.equal(writes.at(-1)[0], 'draft');
  });
});

test('R2 · fútbol: reescribir bloques de fuerza (modificación) con «no aumentar complementaria» se rechaza en «on»', async () => {
  await withMode('on', async () => {
    const before = nonAudit().length;
    const r = await call('apply_football_plan', { athlete_id: F, blocks: [{ id: 'a', name: 'Fuerza A', stations: [{ name: 'Sentadilla', work: '40s', sets: 6 }] }], coach_confirmation: 'prueba' });
    assert.equal(r.data.result.isError, true, codesOf(r).slice(0, 300));
    assert.equal(nonAudit().length, before);
    const cancel = await call('apply_football_plan', { athlete_id: F, add_events: [{ date: day(4), kind: 'cancel', cancel_kind: 'strength' }], coach_confirmation: 'quitar fuerza' });
    assert.equal(cancel.data.result.isError, false, 'quitar carga sí se puede');
  });
});

test('R2 · aprobación de temporada: el Decision Engine la revisa antes de crearla', async () => {
  tables.workout_templates.push({ id: 'season-h', coach_user_id: COACH, athlete_id: H, category: '__runflow_assistant_proposal__', template_data: { kind: 'season', status: 'proposed' } });
  await withMode('on', async () => {
    const c = await coachRest('POST', '/api/coach/assistant-proposals/season-h/check', {});
    assert.equal(c.status, 200, JSON.stringify(c));
    assert.equal(c.data.allowed, false);
    assert.equal(c.data.blocks[0].code, 'SEASON_INSUFFICIENT_DATA');
    const p = await coachRest('PATCH', '/api/coach/assistant-proposals/season-h', { status: 'approved', season_id: 's1' });
    assert.equal(p.status, 409);
  });
});
