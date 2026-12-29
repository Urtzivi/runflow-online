// Permisos y recorrido MCP del contexto semanal (casos 13 y 14): credencial de solo lectura, revocada,
// atleta y sesión ajenos, y que Claude (credencial read+draft) sigue viendo todo igual.
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.APP_ENCRYPTION_KEY = 'test-key-de-al-menos-24-caracteres';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { makeDb } = require('./fake-postgrest.cjs');

const COACH = 'coach-a', A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const sign = (id, scopes) => { const payload = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const tokens = { claude: sign('cred-claude', ['read', 'draft']), weekly: sign('cred-weekly', ['read']), plainRead: sign('cred-read', ['read']), revoked: sign('cred-revoked', ['read']) };
const monday = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7); return d.toISOString().slice(0, 10); })();
const tables = {
  workout_templates: [
    { id: 'cred-claude', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(tokens.claude) } },
    { id: 'cred-weekly', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read'], profile: 'weekly_read', tools: ['list_athletes', 'get_weekly_coaching_context', 'get_session_analysis', 'get_daily_report'], apply_disabled: true, token_hash: sha(tokens.weekly) } },
    { id: 'cred-read', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read'], token_hash: sha(tokens.plainRead) } },
    { id: 'cred-revoked', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'revoked', scopes: ['read'], token_hash: sha(tokens.revoked) } },
  ],
  coach_athletes: [{ coach_user_id: COACH, athlete_id: A }, { coach_user_id: 'coach-b', athlete_id: B }],
  athletes: [{ id: A, display_name: 'Prueba', email: 'privado@example.test', intervals_status: 'not_connected', lifecycle_status: 'active' }, { id: B, display_name: 'Ajeno', email: 'x@example.test', lifecycle_status: 'active' }, { id: 'inactive', display_name: 'Baja', lifecycle_status: 'archived' }],
  athlete_profiles: [{ athlete_id: A, availability: { configured: true, days: [{ day: 2, can_train: true, activity_types: ['gym'], strength_minutes: 55 }] } }],
  training_weeks: [], workouts: [{ id: 'wb', athlete_id: B, workout_date: monday, sport: 'Run', title: 'Ajena' }], manual_session_logs: [], daily_metrics: [], goals: [], macrocycles: [], training_zones: [],
  activities: [{ id: '33333333-3333-4333-8333-333333333333', athlete_id: B, intervals_activity_id: 'iB', activity_date: `${monday}T08:00:00Z`, sport: 'Run', duration_sec: 1800 }],
};
tables.coach_athletes.push({ coach_user_id: COACH, athlete_id: 'inactive' });
const db = makeDb(tables);
global.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'supabase.test') throw new Error(`Red no permitida en la prueba: ${u.hostname}`);
  const rows = await db(u.pathname.replace('/rest/v1/', ''), u.search.slice(1), { method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
  return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
};
const { handleMcp, MCP_TOOLS } = require('../assistant-api-hook.js');

async function rpc(token, method, params) {
  let status, body; const res = { writeHead(s) { status = s; }, end(b) { body = b; } };
  const req = { method: 'POST', headers: { authorization: `Bearer ${token}` }, async *[Symbol.asyncIterator]() { yield JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }); } };
  try { await handleMcp(req, res, new URL('http://x/mcp')); } catch (error) { return { error }; }
  return { status, data: JSON.parse(body) };
}
const call = (token, name, args) => rpc(token, 'tools/call', { name, arguments: args });
const writes = () => db.stats.writes.filter(w => !(w.table === 'workout_templates' && w.body && w.body.category === '__runflow_assistant_audit__'));

test('initialize anuncia la versión nueva del servicio', async () => {
  const r = await rpc(tokens.claude, 'initialize', {});
  assert.equal(r.data.result.serverInfo.version, '1.1.0');
});

test('Claude (read+draft) sigue viendo el catálogo completo, ahora con la herramienta nueva', async () => {
  const r = await rpc(tokens.claude, 'tools/list');
  const names = r.data.result.tools.map(t => t.name);
  assert.equal(names.length, MCP_TOOLS.length);
  for (const n of ['create_week_proposal', 'apply_week_changes', 'get_week_review', 'get_planning_context', 'send_questionnaire', 'get_weekly_coaching_context']) assert.ok(names.includes(n), n);
});

test('14 · credencial solo lectura de la revisión semanal: descubre y ejecuta solo sus 4 herramientas', async () => {
  const r = await rpc(tokens.weekly, 'tools/list');
  assert.deepEqual(r.data.result.tools.map(t => t.name).sort(), ['get_daily_report', 'get_session_analysis', 'get_weekly_coaching_context', 'list_athletes']);
  assert.ok(r.data.result.tools.every(t => t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false));
  for (const [name, args] of [['create_week_proposal', { athlete_id: A, week_start: monday }], ['apply_week_changes', { athlete_id: A }], ['send_questionnaire', { athlete_id: A, template_id: 'x' }], ['propose_week_changes', { athlete_id: A }], ['get_planning_context', { athlete_id: A }]]) {
    const out = await call(tokens.weekly, name, args);
    assert.ok(out.error && [401, 403].includes(out.error.status), `${name} rechazada`);
  }
  assert.equal(writes().length, 0, 'ninguna escritura');
});

test('14 · una credencial solo read genérica ya no puede enviar cuestionarios (antes se trataba como lectura)', async () => {
  const out = await call(tokens.plainRead, 'send_questionnaire', { athlete_id: A, template_id: 'x' });
  assert.equal(out.error.status, 403);
  const list = await rpc(tokens.plainRead, 'tools/list');
  assert.ok(!list.data.result.tools.some(t => t.name === 'send_questionnaire' || t.name === 'create_week_proposal'));
  assert.ok(list.data.result.tools.some(t => t.name === 'get_week_review'));
});

test('14 · credencial revocada, atleta ajeno y sesión ajena', async () => {
  assert.equal((await rpc(tokens.revoked, 'tools/list')).error.status, 401);
  assert.equal((await call(tokens.revoked, 'get_weekly_coaching_context', { athlete_id: A, review_week_start: monday })).error.status, 401);
  const foreign = await call(tokens.weekly, 'get_weekly_coaching_context', { athlete_id: B, review_week_start: monday });
  assert.equal(foreign.data.result.isError, true);
  assert.equal(foreign.data.result.structuredContent.status, 403);
  const session = await call(tokens.weekly, 'get_session_analysis', { athlete_id: A, activity_id: '33333333-3333-4333-8333-333333333333' });
  assert.ok(session.error && session.error.status === 404, 'la actividad de otro atleta no existe para este');
  const workout = await call(tokens.weekly, 'get_session_analysis', { athlete_id: A, activity_id: 'wb' });
  assert.ok(workout.error && workout.error.status === 404, 'la sesión de otro atleta tampoco');
});

test('13 · list_athletes: solo activos del entrenador, sin correo', async () => {
  const r = await call(tokens.weekly, 'list_athletes', {});
  const list = r.data.result.structuredContent.athletes;
  assert.deepEqual(list.map(a => a.id), [A]);
  assert.equal(list[0].email, undefined);
  assert.equal(list[0].intervals_status, 'not_connected');
});

test('lectura semanal por MCP: structuredContent con esquema, texto compatible y entrada validada', async () => {
  const W = require('../assistant-weekly-context.js');
  const r = await call(tokens.weekly, 'get_weekly_coaching_context', { athlete_id: A, review_week_start: monday });
  assert.equal(r.data.result.isError, false);
  assert.deepEqual(W.validateOutput(r.data.result.structuredContent), []);
  assert.match(r.data.result.content[0].text, /^RunFlow · contexto semanal/);
  assert.equal(r.data.result.structuredContent.fixed_commitments[0].kind, 'guided_strength');
  const bad = await call(tokens.weekly, 'get_weekly_coaching_context', { athlete_id: A, review_week_start: '2026-02-30' });
  assert.equal(bad.data.result.isError, true);
  assert.match(bad.data.result.content[0].text, /fecha real/);
  assert.equal(writes().length, 0);
});

test('get_session_analysis con solo confirmación manual devuelve lo verificable, sin series', async () => {
  tables.workouts.push({ id: 'wa', athlete_id: A, workout_date: monday, sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 55, blocks: [{ type: 'runflow_meta', guided_gym: true }] });
  tables.manual_session_logs.push({ id: 'la', athlete_id: A, workout_id: 'wa', status: 'completed', actual_duration_min: 50, rpe: 6, pain: 0, created_at: `${monday}T19:00:00Z` });
  const r = await call(tokens.weekly, 'get_session_analysis', { athlete_id: A, activity_id: 'wa' });
  const v = r.data.result.structuredContent;
  assert.equal(v.source, 'registro_manual');
  assert.equal(v.confirmation.minutes, 50);
  assert.equal(v.guided_strength, true);
  assert.equal(v.blocks, undefined);
});
