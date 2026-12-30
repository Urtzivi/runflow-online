// RunFlow v1.1 P0 · revisión del PR #202: integración y casos positivos (datos sintéticos, Supabase en memoria, sin red).
// Ficha (hora de la clase) → motor → contexto → verificador → propuesta del asistente → /check.
// Debut de cero (caminar y correr), base de 45 min, vuelta tras 36 días, dolor 3 (fuerza libre y bici).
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
const restrictionsLib = require('../coach-restrictions.js');

const COACH = 'coach-r';
const Z = '00000000-0000-4000-8000-0000000000a1'; // debut de cero, gimnasio lunes y miércoles a las 18:00
const B = '00000000-0000-4000-8000-0000000000a2'; // nivel inicial con 45 min/semana de base
const V = '00000000-0000-4000-8000-0000000000a3'; // vuelta tras 36 días sin correr
const sign = (id, scopes) => { const payload = Buffer.from(JSON.stringify({ id, coach_user_id: COACH, scopes, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'); return `rfa1.${payload}.${crypto.createHmac('sha256', process.env.APP_ENCRYPTION_KEY).update(payload).digest('base64url')}`; };
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const token = sign('cred-r', ['read', 'draft']);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const thisMonday = P.mondayOf(today), nextMonday = P.addDays(thisMonday, 7);
const day = i => P.addDays(nextMonday, i);
const avail = (gym, runMax) => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => {
  if (gym && [1, 3].includes(d)) return { day: d, can_train: true, activity_types: ['gym'], strength_minutes: 60, strength_start: '18:00', max_minutes: 60 };
  if ([2, 4, 6].includes(d)) return { day: d, can_train: true, activity_types: ['run'], max_minutes: runMax };
  return { day: d, can_train: false, activity_types: ['unavailable'] };
}) });
const tables = {
  workout_templates: [{ id: 'cred-r', coach_user_id: COACH, category: '__runflow_assistant_credential__', template_data: { status: 'active', scopes: ['read', 'draft'], token_hash: sha(token) } }],
  user_roles: [{ user_id: COACH, role: 'coach' }],
  coach_athletes: [Z, B, V].map(id => ({ coach_user_id: COACH, athlete_id: id })),
  athletes: [Z, B, V].map((id, i) => ({ id, display_name: `Sintético ${i + 1}`, intervals_status: 'connected', lifecycle_status: 'active' })),
  athlete_profiles: [
    { athlete_id: Z, availability: avail(true, 45), level: 'nuevo', experience_years: 0, objective: '10K en seis meses', birth_date: '1990-01-01' },
    { athlete_id: B, availability: avail(true, 50), level: 'nuevo', experience_years: 0, objective: '10K en seis meses', birth_date: '1990-01-01' },
    { athlete_id: V, availability: avail(false, 60), level: 'regular', experience_years: 4, objective: '10K', birth_date: '1990-01-01' },
  ],
  training_weeks: [], workouts: [], daily_metrics: [], goals: [], macrocycles: [], mesocycles: [], training_zones: [], activities: [], manual_session_logs: [], seasons: [],
};
// B: 3 × 15 min a la semana las últimas 5 semanas. V: corría 40-60 min y lleva 36 días sin correr.
for (let w = 1; w <= 5; w += 1) [1, 3, 5].forEach(d => tables.activities.push({ id: `b${w}${d}`, athlete_id: B, intervals_activity_id: `ib${w}${d}`, activity_date: `${P.addDays(thisMonday, -7 * w + d)}T08:00:00`, sport: 'Run', name: 'Rodaje', duration_sec: 900, raw_summary: {} }));
[40, 50, 60].forEach((m, i) => tables.activities.push({ id: `v${i}`, athlete_id: V, intervals_activity_id: `iv${i}`, activity_date: `${P.addDays(today, -40 + 2 * i)}T08:00:00`, sport: 'Run', name: 'Rodaje', duration_sec: m * 60, raw_summary: {} }));
for (const id of [Z, B, V]) for (let d = 1; d <= 35; d += 1) tables.daily_metrics.push({ athlete_id: id, metric_date: P.addDays(today, -d), sleep_sec: 27000, hrv: 62, resting_hr: 50 });
// Temporadas guiadas (10K en 6 meses) desde el lunes que viene.
function season(id, level, history) {
  const prof = tables.athlete_profiles.find(p => p.athlete_id === id);
  const answers = { race: '10K', race_date: P.addDays(nextMonday, 188), race_name: '10K', level, long_day: 5, strength: 1, start_date: nextMonday, days: P.daysFromProfile(prof), history_minutes: history };
  const st = P.buildStructure(answers);
  tables.macrocycles.push({ id: `m-${id}`, athlete_id: id, season_id: `s-${id}`, name: '10K', start_date: st.start, end_date: st.end, ...P.macroPayload(answers, st, null) });
  st.mesos.forEach((m, i) => { tables.mesocycles.push({ id: `me-${id}-${i}`, athlete_id: id, macrocycle_id: `m-${id}`, ...P.mesoPayload(m) }); m.weeks.forEach((w, j) => { const micro = P.microPayload(m, w, null, answers); tables.training_weeks.push({ id: `tw-${id}-${i}-${j}`, athlete_id: id, mesocycle_id: `me-${id}-${i}`, week_start: w.start, end_date: w.end, microcycle_type: w.type, planned_hours: micro.planned.hours, target_load: micro.planned.load, planned_strength_sessions: micro.planned.strength_sessions, coach_comment: micro.notes, status: 'draft' }); }); });
  return { answers, st };
}
const seasons = { [Z]: season(Z, 'nuevo', 0), [B]: season(B, 'nuevo', 45) };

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
async function coachRest(method, path, body) {
  let status, out; const res = { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = b; } };
  const req = { method, url: path, headers: { cookie: 'rf_access=token-sintetico', host: 'x' }, async *[Symbol.asyncIterator]() { if (body !== undefined) yield JSON.stringify(body); } };
  await hook.handle(req, res, new URL(`http://x${path}`));
  return { status, data: out ? JSON.parse(out) : null };
}
const deps = { db: (t, q, o) => global.fetch(`http://supabase.test/rest/v1/${t}${q ? `?${q}` : ''}`, { method: (o && o.method) || 'GET', body: o && o.body !== undefined ? JSON.stringify(o.body) : undefined }).then(async r => JSON.parse(await r.text())), authorize: async () => {}, coachId: COACH, runZones: async () => ({ status: 'not_configured' }), serviceVersion: 'test', mode: 'shadow' };
const codes = r => (r.plan_check ? r.plan_check.reasons : r.reasons).map(x => x.code);
const runOf = w => DE.runExposure([w]);

test('Preparación: el entrenador confirma «sin restricciones» de los tres', async () => {
  for (const id of [Z, B, V]) assert.equal((await coachRest('POST', `/api/coach/assistant-restrictions/${id}/confirm-none`, {})).status, 201);
});

test('Hora de la clase: ficha → días del motor → clase generada → contexto → señales', async () => {
  const days = P.daysFromProfile(tables.athlete_profiles[0]);
  assert.equal(days[0].strength_start, '18:00');
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const classes = base.workouts.filter(w => (w.blocks || []).some(b => b.guided_gym));
  assert.deepEqual(classes.map(w => [w.workout_date, w.planned_duration_min, (w.blocks.find(b => b.type === 'runflow_meta') || {}).start_local]), [[day(0), 60, '18:00'], [day(2), 60, '18:00']]);
  const ctx = await weekly.weeklyContext(deps, { athlete_id: Z, review_week_start: thisMonday });
  const res = ctx.fixed_commitments.filter(x => x.kind === 'guided_strength');
  assert.deepEqual(res.map(r => [r.date, r.start_local, r.duration_min]), [[day(0), '18:00', 60], [day(2), '18:00', 60]]);
  assert.deepEqual(DE.signalsFromWeeklyContext(ctx).reservations.map(r => r.start_local), ['18:00', '18:00']);
  // Sin hora en la ficha no se inventa.
  const noHour = { ...tables.athlete_profiles[0], availability: { configured: true, days: [{ day: 1, can_train: true, activity_types: ['gym'], strength_minutes: 60 }] } };
  assert.equal(P.daysFromProfile(noHour)[0].strength_start, undefined);
});

test('Debut de cero: primera semana de caminar y correr compatible (generador + verificador), sin 100 min ni límite de 1 min', async () => {
  const preview = await service.previewForAthlete(deps, { athlete_id: Z, review_week_start: thisMonday });
  assert.ok(preview.decision.reason_codes.includes('DEBUT'), preview.decision.reason_codes.join());
  assert.notEqual(preview.plan_check.sporting, 'block', JSON.stringify(preview.plan_check.reasons));
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  assert.equal(base.verification.ok, true, JSON.stringify(base.verification.failures));
  const runs = base.workouts.filter(w => w.sport !== 'Strength');
  assert.equal(runs.length, 3, JSON.stringify(base.workouts.map(w => [w.workout_date, w.title, w.optional])));
  runs.forEach(w => {
    const meta = w.blocks.find(b => b.type === 'runflow_meta');
    assert.equal(meta.walk_run, true);
    assert.ok(w.blocks.some(b => b.type === 'warmup') && w.blocks.some(b => b.type === 'central' && b.recovery_kind === 'walk') && w.blocks.some(b => b.type === 'cooldown'), 'bloques: andar, correr/andar, andar');
    assert.equal(meta.run_minutes + meta.walk_minutes, w.planned_duration_min, 'minutos de carrera y de andar diferenciados');
    assert.ok(w.planned_duration_min <= 45);
  });
  const total = runs.reduce((t, w) => t + runOf(w), 0);
  assert.equal(total, 18, '3 × (6 × 1 min corriendo)');
  const dates = runs.map(w => w.workout_date).sort();
  dates.slice(1).forEach((d, i) => assert.ok(d > P.addDays(dates[i], 1), 'nunca dos días seguidos'));
  // Una semana de 100 min de carrera continua no pasa para un debut.
  const bad = [day(1), day(3), day(5)].map(d => ({ workout_date: d, sport: 'Run', title: 'Rodaje', planned_duration_min: 33, blocks: [{ type: 'steady', duration_min: 33, target: 'Z2' }] }));
  const r = await service.previewForAthlete(deps, { athlete_id: Z, review_week_start: thisMonday, workouts: [...base.workouts.filter(w => w.is_strength), ...bad], explicitPlan: true });
  assert.ok(codes(r).includes('DEBUT_CONTINUOUS_RUN'));
});

test('Debut: las semanas siguientes progresan paso a paso (descarga = un paso menos) y siguen siendo válidas', () => {
  const { answers, st } = seasons[Z];
  const weeks = st.weeks.slice(0, 10);
  let prev = 0;
  weeks.forEach((w, i) => {
    const sessions = P.buildWeekSessions(answers, st, w, planner.libraryRows());
    const runs = sessions.filter(s => !s.is_strength);
    const step = P.walkRunStep(answers, st, w);
    assert.ok(step !== null, `semana ${i + 1}: sigue en caminar y correr`);
    assert.ok(runs.every(s => s.blocks.find(b => b.type === 'runflow_meta').walk_run), `semana ${i + 1}`);
    const total = runs.reduce((t, s) => t + runOf(s), 0);
    if (['deload', 'recovery'].includes(w.type)) assert.ok(total <= prev, `semana ${i + 1} (${w.type}) no sube`);
    else if (i) assert.ok(total >= prev && total <= Math.max(prev * 1.5, prev + 12), `semana ${i + 1}: ${prev} → ${total}`);
    assert.equal(P.verifyWeek({ weekStart: w.start, workouts: sessions, days: answers.days }).ok, true, `semana ${i + 1}`);
    assert.deepEqual(sessions.filter(s => s.is_strength).map(s => [s.planned_duration_min, s.start_time]), [[60, '18:00'], [60, '18:00']], `semana ${i + 1}: las dos clases`);
    prev = total;
  });
});

test('Base de 45 min: empieza en el paso que ya tolera (3 × 5 × 3 min) y el verificador lo acepta', async () => {
  const base = await planner.weekBase(deps.db, B, nextMonday, today);
  const runs = base.workouts.filter(w => w.sport !== 'Strength');
  assert.equal(runs.reduce((t, w) => t + runOf(w), 0), 45, JSON.stringify(base.workouts.map(w => [w.workout_date, w.title])));
  const preview = await service.previewForAthlete(deps, { athlete_id: B, review_week_start: thisMonday });
  assert.ok(!preview.decision.reason_codes.includes('DEBUT'), 'tiene base: no es un debut');
  assert.notEqual(preview.plan_check.sporting, 'block', JSON.stringify(preview.plan_check.reasons));
});

test('Vuelta tras 36 días sin restricción formal: 150 con series no; tres rodajes suaves dentro de la referencia sí', async () => {
  const series = [{ workout_date: day(1), sport: 'Run', title: 'Rodaje', planned_duration_min: 50, blocks: [{ type: 'steady', duration_min: 50, target: 'Z2' }] }, { workout_date: day(3), sport: 'Run', title: 'Series 6x400', planned_duration_min: 50, blocks: [{ type: 'central', repetitions: 6, work_value: 400, work_unit: 'm', target: 'Z5' }] }, { workout_date: day(5), sport: 'Run', title: 'Rodaje', planned_duration_min: 50, blocks: [{ type: 'steady', duration_min: 50, target: 'Z2' }] }];
  const no = await service.previewForAthlete(deps, { athlete_id: V, review_week_start: thisMonday, workouts: series, explicitPlan: true });
  assert.ok(no.decision.reason_codes.includes('RECENT_INTERRUPTION'));
  assert.ok(codes(no).includes('INTENSITY_BLOCKED') && codes(no).includes('VOLUME_ABOVE_TOLERANCE'), codes(no).join());
  const ref = no.decision.reasons.find(r => r.code === 'RECENT_INTERRUPTION').return_guidance;
  assert.equal(ref.automatic_progression, false);
  // Referencia de vuelta: media de semanas activas × 0,5 (sin actividad alternativa). Tres rodajes suaves que caben.
  const limit = no.plan_check.reasons.find(r => r.code === 'VOLUME_ABOVE_TOLERANCE').limit;
  assert.ok(limit >= 30 && limit <= 60, `referencia de vuelta razonable: ${limit}`);
  const each = Math.floor(limit / 3);
  const easy = [1, 3, 5].map(i => ({ workout_date: day(i), sport: 'Run', title: 'Rodaje suave', planned_duration_min: each, blocks: [{ type: 'steady', duration_min: each, target: 'Z2' }] }));
  const ok = await service.previewForAthlete(deps, { athlete_id: V, review_week_start: thisMonday, workouts: easy, explicitPlan: true });
  assert.equal(ok.plan_check.sporting, 'pass', JSON.stringify([ok.plan_check.reasons, ok.decision.reason_codes]));
});

test('Propuesta del asistente: clase movida de hora, sin hora o sustituida por fuerza en casa → /check bloquea; la correcta pasa', async () => {
  const base = await planner.weekBase(deps.db, Z, nextMonday, today);
  const strip = w => { const { start_time, ...rest } = w; return { ...rest, blocks: w.blocks.map(b => (b.type === 'runflow_meta' ? (({ start_local, ...m }) => m)(b) : b)) }; };
  const variants = {
    hora: base.workouts.map(w => ((w.blocks || []).some(b => b.guided_gym) && w.workout_date === day(0) ? { ...w, start_time: '19:00', blocks: w.blocks.map(b => (b.type === 'runflow_meta' ? { ...b, start_local: '19:00' } : b)) } : w)),
    sin_hora: base.workouts.map(w => ((w.blocks || []).some(b => b.guided_gym) && w.workout_date === day(0) ? strip(w) : w)),
    en_casa: base.workouts.map(w => ((w.blocks || []).some(b => b.guided_gym) && w.workout_date === day(0) ? { workout_date: day(0), sport: 'Strength', is_strength: true, title: 'Fuerza libre en casa', planned_duration_min: 60, start_time: '18:00', blocks: [{ type: 'runflow_meta', guided_gym: false }] } : w)),
    correcta: base.workouts,
  };
  const expect = { hora: 'FIXED_COMMITMENT_CHANGED', sin_hora: 'FIXED_COMMITMENT_TIME_UNVERIFIED', en_casa: 'FIXED_COMMITMENT_MISSING', correcta: null };
  for (const [name, workouts] of Object.entries(variants)) {
    const saved = await call('create_week_proposal', { athlete_id: Z, week_start: nextMonday, title: 'Semana', reason: 'Prueba', objetivo_atleta: 'Probar.', objetivo_coach: 'Sintética.', workouts });
    const id = saved.result.structuredContent && saved.result.structuredContent.proposal && saved.result.structuredContent.proposal.id;
    assert.ok(id, `${name}: ${JSON.stringify(saved.result.content && saved.result.content[0]).slice(0, 300)}`);
    const check = await coachRest('POST', `/api/coach/assistant-proposals/${id}/check`, {});
    const found = JSON.stringify(check.data);
    if (expect[name]) assert.ok(found.includes(expect[name]), `${name}: ${found.slice(0, 500)}`);
    else assert.ok(!/FIXED_COMMITMENT|RESERVATION_/.test(found), `correcta: ${found.slice(0, 500)}`);
  }
});

test('Dolor 3: fuerza libre moderada y bici sin aumentar sí pasan (casos positivos)', () => {
  const s = { athlete: { mode: 'running', mode_confirmed: true, is_minor: false, objective: '10K', experience: 'regular', availability_configured: true, history_coverage: 'ok', restrictions_known: true }, days_since_last_run_as_of: 1, restrictions_status: 'ok', reservations: [], recent_sessions: [], pain: { recent: [{ date: day(-2), pain: 3 }], history: [] }, history: { recent_run_minutes: 150, minutes_by_discipline: { run: 150, bike: 30, strength: 30 }, consistent_weeks: 6, weeks_with_data: 6 }, recovery: { good: true } };
  const d = DE.decide(s);
  const ok = DE.sportingCheck({ workouts: [{ workout_date: day(1), sport: 'Strength', is_strength: true, title: 'Fuerza en casa', rpe_target: 5, planned_duration_min: 30, blocks: [] }, { workout_date: day(2), sport: 'Ride', title: 'Bici suave', planned_duration_min: 30, blocks: [] }], decision: d, signals: s, explicitPlan: true, referenceRunMinutes: 150 });
  assert.equal(ok.sporting, 'pass', JSON.stringify(ok.reasons));
});
