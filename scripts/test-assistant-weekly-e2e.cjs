// De punta a punta por el arranque real (mismo comando que render.yaml): initialize → tools/list → tools/call
// contra un Supabase simulado local. Comprueba que el interceptor de /mcp se carga al arrancar y que la
// herramienta nueva responde por HTTP, sin Intervals ni red externa.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { makeDb, serve } = require('./fake-postgrest.cjs');

const ROOT = path.join(__dirname, '..');
const KEY = 'clave-de-prueba-e2e-de-mas-de-24-caracteres';
const COACH = 'coach-e2e', A = '11111111-1111-4111-8111-111111111111';
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const sign = (id, scopes) => { const p = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${p}.${crypto.createHmac('sha256', KEY).update(p).digest('base64url')}`; };
const weekly = sign('cred-weekly', ['read']);
const claude = sign('cred-claude', ['read', 'draft']);
const lastMonday = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7); return d.toISOString().slice(0, 10); })();
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function startCommandArgs() {
  const yaml = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8');
  const line = yaml.split('\n').find(l => l.trim().startsWith('startCommand:'));
  const parts = line.trim().replace(/^startCommand:\s*/, '').split(/\s+/);
  assert.equal(parts[0], 'node');
  return parts.slice(1);
}

test('arranque real + /mcp con Supabase simulado', { timeout: 60000 }, async () => {
  const tables = {
    workout_templates: [
      { id: 'cred-weekly', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read'], profile: 'weekly_read', tools: ['list_athletes', 'get_weekly_coaching_context', 'get_session_analysis', 'get_daily_report'], token_hash: sha(weekly) } },
      { id: 'cred-claude', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(claude) } },
    ],
    coach_athletes: [{ coach_user_id: COACH, athlete_id: A }],
    athletes: [{ id: A, display_name: 'Atleta e2e', intervals_status: 'not_connected', lifecycle_status: 'active' }],
    athlete_profiles: [{ athlete_id: A, availability: { configured: true, days: [{ day: 2, can_train: true, activity_types: ['gym'], strength_minutes: 55 }, { day: 4, can_train: true, activity_types: ['gym'], strength_minutes: 45 }] } }],
    training_weeks: [{ id: 'tw', athlete_id: A, week_start: lastMonday, status: 'published' }],
    workouts: [{ id: 'w1', athlete_id: A, training_week_id: 'tw', workout_date: addDays(lastMonday, 1), sport: 'Strength', is_strength: true, title: 'Fuerza guiada', planned_duration_min: 55, blocks: [{ type: 'runflow_meta', guided_gym: true }] }],
    manual_session_logs: [{ id: 'l1', athlete_id: A, workout_id: 'w1', status: 'completed', actual_duration_min: 55, rpe: 6, created_at: `${addDays(lastMonday, 1)}T19:00:00Z` }],
    activities: [], daily_metrics: [], goals: [], macrocycles: [], training_zones: [], user_roles: [],
  };
  const db = makeDb(tables);
  const fake = await serve(db);
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, startCommandArgs(), {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'test', DEMO_MODE: '0', SUPABASE_URL: `http://127.0.0.1:${fake.address().port}`, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', APP_ENCRYPTION_KEY: KEY, APP_BASE_URL: '', RENDER_EXTERNAL_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  try {
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i++) { try { const r = await fetch(`${base}/health`); if (r.status < 500) break; } catch {} await new Promise(r => setTimeout(r, 150)); }
    const post = async (token, body) => { const r = await fetch(`${base}/mcp?key=${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
    const init = await post(weekly, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prueba', version: '1' } } });
    assert.equal(init.data.result.serverInfo.version, '1.1.0');
    const list = await post(weekly, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.deepEqual(list.data.result.tools.map(t => t.name).sort(), ['get_daily_report', 'get_session_analysis', 'get_weekly_coaching_context', 'list_athletes']);
    const full = await post(claude, { jsonrpc: '2.0', id: 3, method: 'tools/list' });
    assert.ok(full.data.result.tools.length >= 26, `Claude ve ${full.data.result.tools.length} herramientas`);
    const athletes = await post(weekly, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_athletes', arguments: {} } });
    assert.equal(athletes.data.result.structuredContent.athletes[0].id, A);
    const ctx = await post(weekly, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_weekly_coaching_context', arguments: { athlete_id: A, review_week_start: lastMonday, history_weeks: 6 } } });
    const out = ctx.data.result.structuredContent;
    assert.equal(ctx.data.result.isError, false, JSON.stringify(ctx.data).slice(0, 400));
    assert.equal(out.review.summary.adherence.done, 1);
    assert.deepEqual(out.fixed_commitments.filter(c => c.kind === 'guided_strength').map(c => c.date), [addDays(lastMonday, 8), addDays(lastMonday, 10)]);
    assert.ok(out.fixed_commitments.every(c => c.status === 'missing_from_plan'));
    const denied = await post(weekly, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'create_week_proposal', arguments: { athlete_id: A, week_start: addDays(lastMonday, 7) } } });
    assert.equal(denied.status, 403);
    const nonAudit = db.stats.writes.filter(w => !(w.body && w.body.category === '__runflow_assistant_audit__'));
    assert.deepEqual(nonAudit.map(w => w.table), [], 'solo se escribe la auditoría');
    console.log(`[e2e] arranque real OK · ${JSON.stringify(ctx.data).length} bytes · ${out.meta.duration_ms} ms · ${db.stats.calls} consultas a Supabase simulado`);
  } catch (error) { console.error(log.slice(-3000)); throw error; } finally { child.kill('SIGTERM'); fake.close(); }
});
