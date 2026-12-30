// RunFlow v1.1 P0 · criterios del borrador de extremo a extremo (Supabase en memoria, datos sintéticos, nada real).
// Recorre la ruta del entrenador («sin restricciones»), previewForAthlete y el ciclo de propuestas del asistente
// (crear → comprobar → aprobar) con la clase reservada recortada o convertida en opcional. Nunca toca la red.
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

const COACH = 'coach-c';
const X = 'ffffffff-0000-4000-8000-00000000000f';
const sign = (id, scopes) => { const payload = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const token = sign('cred-c', ['read', 'draft']);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const thisMonday = P.mondayOf(today), nextMonday = P.addDays(thisMonday, 7);
const day = i => P.addDays(nextMonday, i);
const dayList = list => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: d, can_train: false, activity_types: ['unavailable'], ...(list[d] || {}) })) });
const tables = {
  workout_templates: [{ id: 'cred-c', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(token) } }],
  user_roles: [{ user_id: COACH, role: 'coach' }],
  coach_athletes: [{ coach_user_id: COACH, athlete_id: X }],
  athletes: [{ id: X, display_name: 'Corredora X (sintética)', intervals_status: 'not_connected', lifecycle_status: 'active' }],
  athlete_profiles: [{ athlete_id: X, availability: dayList({ 1: { can_train: true, activity_types: ['gym'], strength_minutes: 60 }, 2: { can_train: true, activity_types: ['run'], max_minutes: 60 }, 4: { can_train: true, activity_types: ['run'], max_minutes: 60 }, 6: { can_train: true, activity_types: ['run'], max_minutes: 90 } }), level: 'regular', objective: '10K', birth_date: '1990-01-01' }],
  training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], manual_session_logs: [],
  activities: Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, athlete_id: X, intervals_activity_id: `ix${i}`, activity_date: `${P.addDays(today, -(i * 3 + 1))}T08:00:00`, sport: 'Run', name: 'Rodaje', duration_sec: 2700, raw_summary: {} })),
};
const db = makeDb(tables);
global.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'supabase.test') throw new Error(`Red no permitida en la prueba: ${u.hostname}`);
  if (u.pathname === '/auth/v1/user') return { ok: true, status: 200, text: async () => JSON.stringify({ id: COACH, email: 'coach@example.test' }) };
  const rows = await db(u.pathname.replace('/rest/v1/', ''), u.search.slice(1), { method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
  return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
};
const writes = [];
globalThis.__runflowWeekWriter = {
  publish: async (athleteId, body) => { writes.push(['publish', athleteId, body]); return { week: body }; },
  saveDraft: async (athleteId, body) => { writes.push(['draft', athleteId, body]); return { ...body }; },
};
const hook = require('../assistant-api-hook.js');
const service = require('../decision-service.js');
async function rpc(method, params) {
  let status, body; const res = { writeHead(s) { status = s; }, end(b) { body = b; } };
  const req = { method: 'POST', headers: { authorization: `Bearer ${token}` }, async *[Symbol.asyncIterator]() { yield JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }); } };
  await hook.handleMcp(req, res, new URL('http://x/mcp'));
  return { status, data: JSON.parse(body) };
}
const call = (name, args) => rpc('tools/call', { name, arguments: args });
async function coachRest(method, path, body) {
  let status, out; const res = { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = b; } };
  const req = { method, url: path, headers: { cookie: 'rf_access=token-sintetico', host: 'x' }, async *[Symbol.asyncIterator]() { if (body !== undefined) yield JSON.stringify(body); } };
  try { await hook.handle(req, res, new URL(`http://x${path}`)); } catch (error) { return { status: error.status || 500, error: error.message }; }
  return { status, data: out ? JSON.parse(out) : null };
}
const withEnv = async (key, value, fn) => { const prev = process.env[key]; process.env[key] = value; try { return await fn(); } finally { if (prev === undefined) delete process.env[key]; else process.env[key] = prev; } };
const deps = { db: (t, q, o) => global.fetch(`http://supabase.test/rest/v1/${t}${q ? `?${q}` : ''}`, { method: (o && o.method) || 'GET', body: o && o.body !== undefined ? JSON.stringify(o.body) : undefined }).then(async r => JSON.parse(await r.text())), authorize: async () => {}, coachId: COACH, runZones: async () => ({ status: 'not_configured' }), serviceVersion: 'test', mode: 'shadow' };
const gymW = extra => ({ workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza dirigida', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }], ...extra });
const runs = [{ workout_date: day(1), sport: 'Run', title: 'Rodaje suave', planned_duration_min: 40, priority: 'C', summary: 'RPE 3-4', blocks: [{ type: 'steady', duration_min: 40, target: 'Z2' }] }];

test('C8 · sin confirmar no consta; el entrenador confirma «sin restricciones» desde su ruta (fecha, autor, caducidad)', async () => {
  const before = await service.previewForAthlete(deps, { athlete_id: X, review_week_start: thisMonday });
  assert.ok(before.decision.minimums_missing.includes('restrictions'));
  assert.equal(before.restrictions.confirmed_none, false);
  // Funciona con el asistente en solo lectura: es una acción humana del entrenador, no del asistente.
  const r = await withEnv('RUNFLOW_ASSISTANT_WRITES', 'off', () => coachRest('POST', `/api/coach/assistant-restrictions/${X}/confirm-none`, { note: 'Entrevista inicial' }));
  assert.equal(r.status, 201, JSON.stringify(r));
  assert.equal(r.data.restriction.kind, 'none_confirmed');
  assert.equal(r.data.restriction.author, COACH);
  assert.match(r.data.restriction.text, /Entrevista inicial/);
  const after = await service.previewForAthlete(deps, { athlete_id: X, review_week_start: thisMonday });
  assert.equal(after.restrictions.confirmed_none, true);
  assert.equal(after.restrictions.confirmed_none_at, today);
  assert.equal(after.restrictions.confirmed_none_expires, P.addDays(today, 84));
  assert.ok(!after.decision.minimums_missing.includes('restrictions'));
  // Una restricción nueva la anula.
  const nr = await coachRest('POST', `/api/coach/assistant-restrictions/${X}`, { text: 'Gemelo: sin series', scope: ['intensity'], no_increase: true, start_date: today });
  assert.equal(nr.status, 201);
  const st = await restrictionsLib.restrictionStatus(deps.db, X, today);
  assert.equal(st.confirmedNone, false);
  assert.equal(st.active.length, 1);
});

test('C8 · el asistente no puede confirmar «sin restricciones» (no hay herramienta)', async () => {
  const list = await rpc('tools/list', {});
  const names = list.data.result.tools.map(t => t.name);
  assert.ok(!names.some(n => /restric|confirm_none/i.test(n)), names.join());
});

test('C4 · propuesta del asistente con la clase recortada, opcional o «adaptada» a 20 min: /check bloquea y en «on» no se aprueba', async () => {
  let checked = 0;
  for (const bad of [gymW({ planned_duration_min: 50 }), gymW({ optional: true, blocks: [{ type: 'runflow_meta', guided_gym: true, optional: true }] }), gymW({ planned_duration_min: 20, blocks: [{ type: 'runflow_meta', guided_gym: true, participation: 'adapted' }] })]) {
    const saved = await call('create_week_proposal', { athlete_id: X, week_start: nextMonday, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Prueba sintética.', workouts: [bad, ...runs] });
    const id = saved.data.result.structuredContent && saved.data.result.structuredContent.proposal && saved.data.result.structuredContent.proposal.id;
    if (!id) { assert.equal(saved.data.result.isError, true, 'o se guarda en sombra o se rechaza'); continue; }
    checked += 1;
    const check = await coachRest('POST', `/api/coach/assistant-proposals/${id}/check`, {});
    assert.equal(check.status, 200, JSON.stringify(check));
    const codes = JSON.stringify(check.data);
    assert.ok(/FIXED_COMMITMENT_CHANGED|RESERVATION_MADE_OPTIONAL/.test(codes), codes.slice(0, 400));
    await withEnv('RUNFLOW_DECISION_ENGINE', 'on', async () => {
      const n = writes.length;
      const ap = await coachRest('POST', `/api/coach/assistant-proposals/${id}/approve`, {});
      assert.equal(ap.status, 409, JSON.stringify(ap).slice(0, 300));
      assert.equal(writes.length, n, 'nada escrito');
    });
  }
  assert.equal(checked, 3, 'en sombra las tres se guardan como propuesta y se revisan al aprobar');
});

test('C3 · veredicto deportivo frente a aplicación: en sombra se informa, no se impone', async () => {
  const shadow = await service.previewForAthlete(deps, { athlete_id: X, review_week_start: thisMonday, explicitPlan: true, workouts: [gymW({ planned_duration_min: 50 }), ...runs] });
  assert.equal(shadow.plan_check.sporting, 'block');
  assert.equal(shadow.plan_check.enforcement, 'shadow_only');
  const on = await service.previewForAthlete({ ...deps, mode: 'on' }, { athlete_id: X, review_week_start: thisMonday, explicitPlan: true, workouts: [gymW({}), ...runs] });
  assert.equal(on.plan_check.enforcement, 'enforced');
});
