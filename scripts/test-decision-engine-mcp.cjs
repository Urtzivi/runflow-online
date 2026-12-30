// RunFlow v1.1 · Decision Engine a través del conector MCP (datos sintéticos, Supabase simulado).
// Modo sombra: la herramienta nueva solo lee y las propuestas se guardan como antes, con el aviso deportivo.
// Modo activo (on): el bloqueo deportivo impide guardar la propuesta.
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
process.env.APP_ENCRYPTION_KEY = 'test-key-de-al-menos-24-caracteres';
delete process.env.RUNFLOW_DECISION_ENGINE;
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const P = require('../public/js/running-guided-plan.js');
const { makeDb } = require('./fake-postgrest.cjs');

const COACH = 'coach-a', A = 'aaaaaaaa-0000-4000-8000-00000000000a', B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const sign = (id, scopes) => { const payload = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const tokens = { claude: sign('cred-claude', ['read', 'draft']), read: sign('cred-read', ['read']) };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const thisMonday = P.mondayOf(today), nextMonday = P.addDays(thisMonday, 7);
const dayList = list => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => ({ day: d, can_train: false, activity_types: ['unavailable'], ...(list[d] || {}) })) });
const gym = { can_train: true, activity_types: ['gym'], strength_minutes: 60 };
const runDay = m => ({ can_train: true, activity_types: ['run'], max_minutes: m });
const tables = {
  workout_templates: [
    { id: 'cred-claude', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(tokens.claude) } },
    { id: 'cred-read', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read'], token_hash: sha(tokens.read) } },
  ],
  coach_athletes: [{ coach_user_id: COACH, athlete_id: A }, { coach_user_id: 'coach-b', athlete_id: B }],
  athletes: [{ id: A, display_name: 'Corredor A (sintético)', intervals_status: 'not_connected', lifecycle_status: 'active' }, { id: B, display_name: 'Ajeno', lifecycle_status: 'active' }],
  athlete_profiles: [{ athlete_id: A, availability: dayList({ 1: gym, 2: runDay(60), 3: gym, 4: runDay(60), 5: gym, 6: runDay(90) }), level: 'regular', objective: 'Trail de montaña' }],
  training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [],
  // Última carrera hace 30 días y dos fuerzas «ligeras» con RPE 8 y 9 esta semana.
  activities: [{ id: 'a1', athlete_id: A, intervals_activity_id: 'i1', activity_date: `${P.addDays(today, -30)}T09:00:00`, sport: 'Run', name: 'Carrera', duration_sec: 3000, raw_summary: {} }],
  manual_session_logs: [],
};
const gymWo = (id, date) => ({ id, athlete_id: A, training_week_id: 'w0', workout_date: date, sport: 'Strength', is_strength: true, title: 'Fuerza guiada (ligera)', summary: 'RPE 4-5 de 10', planned_duration_min: 60, blocks: [{ type: 'runflow_meta', guided_gym: true }] });
tables.training_weeks.push({ id: 'w0', athlete_id: A, week_start: thisMonday, end_date: P.addDays(thisMonday, 6), status: 'published', title: 'Semana' });
const d1 = P.addDays(today, -1) >= thisMonday ? P.addDays(today, -1) : today;
tables.workouts.push(gymWo('g1', d1), gymWo('g2', today));
tables.manual_session_logs.push(
  { id: 'l1', athlete_id: A, workout_id: 'g1', status: 'completed', actual_duration_min: 60, rpe: 8, pain: 0, comment: '', created_at: `${d1}T18:00:00Z` },
  { id: 'l2', athlete_id: A, workout_id: 'g2', status: 'completed', actual_duration_min: 60, rpe: 9, pain: 2, comment: '', created_at: `${today}T08:00:00Z` },
);
const db = makeDb(tables);
global.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'supabase.test') throw new Error(`Red no permitida en la prueba: ${u.hostname}`);
  const rows = await db(u.pathname.replace('/rest/v1/', ''), u.search.slice(1), { method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
  return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
};
const { handleMcp } = require('../assistant-api-hook.js');
async function rpc(token, method, params) {
  let status, body; const res = { writeHead(s) { status = s; }, end(b) { body = b; } };
  const req = { method: 'POST', headers: { authorization: `Bearer ${token}` }, async *[Symbol.asyncIterator]() { yield JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }); } };
  await handleMcp(req, res, new URL('http://x/mcp'));
  return { status, data: JSON.parse(body) };
}
const call = (token, name, args) => rpc(token, 'tools/call', { name, arguments: args });
const nonAudit = () => db.stats.writes.filter(w => !(w.body && w.body.category === '__runflow_assistant_audit__'));

const day = i => P.addDays(nextMonday, i);
const proposal = {
  athlete_id: A, week_start: nextMonday, title: 'Semana de prueba', reason: 'Prueba', objetivo_atleta: 'Probar el verificador.', objetivo_coach: 'Prueba sintética del verificador deportivo.',
  workouts: [
    { workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
    { workout_date: day(1), sport: 'Run', title: 'Fartlek', priority: 'B', planned_duration_min: 45, summary: 'RPE 7-8', blocks: [{ type: 'warmup', duration_min: 12 }, { type: 'central', name: '8x90s', repetitions: 8, work_value: 90, work_unit: 's', recovery_value: 90, recovery_unit: 's', target: 'Z4' }, { type: 'cooldown', duration_min: 9 }] },
    { workout_date: day(2), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
    { workout_date: day(4), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 60, priority: 'C', blocks: [{ type: 'runflow_meta', guided_gym: true }] },
  ],
};

test('La herramienta nueva aparece para Claude y para una credencial de lectura', async () => {
  for (const t of [tokens.claude, tokens.read]) {
    const r = await rpc(t, 'tools/list');
    assert.ok(r.data.result.tools.some(x => x.name === 'get_decision_preview'));
  }
});

test('get_decision_preview (sombra): decisión reassess con motivos, sin escribir nada salvo el registro de auditoría', async () => {
  const before = nonAudit().length;
  const r = await call(tokens.read, 'get_decision_preview', { athlete_id: A });
  assert.equal(r.data.result.isError, false, JSON.stringify(r.data.result.structuredContent).slice(0, 300));
  const out = r.data.result.structuredContent;
  assert.equal(out.mode, 'shadow');
  assert.equal(out.decision.decision, 'reassess');
  assert.ok(out.decision.reason_codes.includes('RECENT_INTERRUPTION'));
  assert.ok(out.decision.reason_codes.includes('EXCESS_RPE'));
  assert.equal(nonAudit().length, before, 'solo lectura');
});

test('get_decision_preview de un atleta de otro entrenador: error de permiso, sin datos', async () => {
  const r = await call(tokens.read, 'get_decision_preview', { athlete_id: B });
  assert.equal(r.data.result.isError, true);
  assert.match(r.data.result.structuredContent.error, /acceso/);
  assert.equal(JSON.stringify(r.data.result).includes('Ajeno'), false);
});

test('Sombra: la propuesta se guarda como siempre y vuelve con el aviso deportivo (block, no aplicado)', async () => {
  const r = await call(tokens.claude, 'create_week_proposal', proposal);
  const out = r.data.result.structuredContent;
  assert.equal(r.data.result.isError, false, JSON.stringify(out).slice(0, 400));
  assert.ok(out.proposal.id);
  assert.equal(out.proposal.sporting_check.mode, 'shadow');
  assert.equal(out.proposal.sporting_check.sporting, 'block');
  assert.equal(out.proposal.sporting_check.enforced, false);
  assert.ok(out.proposal.sporting_check.reasons.some(x => x.code === 'INTENSITY_BLOCKED'));
  assert.equal(out.proposal.verification.ok, true, 'el verificador de siempre no cambia en sombra');
});

test('Activo (on): la misma propuesta se rechaza por el verificador deportivo y no se guarda', async () => {
  process.env.RUNFLOW_DECISION_ENGINE = 'on';
  try {
    const before = nonAudit().length;
    const r = await call(tokens.claude, 'create_week_proposal', proposal);
    const out = r.data.result.structuredContent;
    assert.equal(r.data.result.isError, true);
    assert.ok(JSON.stringify(out).includes('deportivo:INTENSITY_BLOCKED'));
    assert.equal(nonAudit().length, before, 'nada guardado');
  } finally { delete process.env.RUNFLOW_DECISION_ENGINE; }
});

test('Apagado (off): ni aviso ni bloqueo, como antes de v1.1', async () => {
  process.env.RUNFLOW_DECISION_ENGINE = 'off';
  try {
    const r = await call(tokens.claude, 'create_week_proposal', proposal);
    const out = r.data.result.structuredContent;
    assert.equal(r.data.result.isError, false);
    assert.equal(out.proposal.sporting_check, undefined);
  } finally { delete process.env.RUNFLOW_DECISION_ENGINE; }
});
