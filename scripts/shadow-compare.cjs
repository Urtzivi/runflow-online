#!/usr/bin/env node
// RunFlow v1.1 · simulación P0: sistema anterior frente a v1.1 con los mismos datos reales. SOLO LECTURA.
//
// Fase «antes» (servidor todavía con el código anterior, justo antes de fusionar):
//   llama a get_planning_context y get_week_plan_base (herramientas de lectura; get_week_plan_base es una vista
//   previa que no guarda nada) y guarda la respuesta cruda en una carpeta LOCAL privada (no en el repositorio).
// Fase «despues» (tras desplegar en sombra con las escrituras apagadas):
//   llama a get_decision_preview y guarda la respuesta cruda en la misma carpeta.
// Fase «comparar»: sin red; lee las dos fases y escribe un informe anonimizado (P1..Pn, sin nombres ni ids ni
//   texto libre) que separa hechos, antecedentes, inferencias, datos ausentes y discrepancias.
//
// Uso:
//   RUNFLOW_MCP_URL=https://<servidor>/mcp RUNFLOW_TOKEN=<credencial> \
//     node scripts/shadow-compare.cjs antes   <carpeta-privada> <id1> ... <id6>
//   RUNFLOW_MCP_URL=... RUNFLOW_TOKEN=<credencial solo lectura nueva> \
//     node scripts/shadow-compare.cjs despues <carpeta-privada> <id1> ... <id6>
//   node scripts/shadow-compare.cjs comparar <carpeta-privada> > informe-anonimo.md
// Solo herramientas de lectura: cualquier otra se rechaza aquí mismo. El token se lee del entorno y no se guarda.
'use strict';
const fs = require('fs');
const path = require('path');

const READ_ONLY = { antes: ['get_planning_context', 'get_week_plan_base'], despues: ['get_decision_preview'] };
// En las dos fases se lee también el contexto semanal (misma herramienta de lectura en el código anterior y en v1.1)
// para fijar la misma semana y detectar si los datos cambiaron entre capturas.
const SNAPSHOT_TOOL = 'get_weekly_coaching_context';
const crypto = require('crypto');
const mondayOf = iso => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Huella de los datos que deciden: unidades realizadas, valoraciones, sesiones previstas, disponibilidad y restricciones.
function fingerprint(ctx) {
  if (!ctx || ctx.error) return null;
  const r = ctx.review || {};
  const pick = { units: (r.executed_units || []).map(u => [u.unit_id, u.date, u.minutes, u.feedback && u.feedback.rpe, u.feedback && u.feedback.pain]), sessions: (r.sessions || []).map(x => [x.workout_id, x.date, x.planned && x.planned.minutes, x.status]), target: ((ctx.target_week || {}).days || []).map(d => [d.date, (d.planned || []).length, (d.reservations || []).length]), constraints: ctx.constraints || null, availability: ctx.availability || null, history: (((ctx.history || {}).weeks) || []).map(w => [w.start || w.week_start, w.units, w.running_minutes]) };
  return crypto.createHash('sha256').update(JSON.stringify(pick)).digest('hex').slice(0, 16);
}
const [phase, dir, ...ids] = process.argv.slice(2);
if (!['antes', 'despues', 'comparar'].includes(phase) || !dir) { console.error('Uso: antes|despues|comparar <carpeta> [ids...]'); process.exit(2); }
if (path.resolve(dir).startsWith(path.resolve(__dirname, '..'))) { console.error('La carpeta de datos crudos debe estar FUERA del repositorio.'); process.exit(2); }

async function call(name, args) {
  if (![...Object.values(READ_ONLY).flat(), SNAPSHOT_TOOL].includes(name)) throw new Error(`Herramienta no permitida: ${name}`);
  const r = await fetch(process.env.RUNFLOW_MCP_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.RUNFLOW_TOKEN}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
  const data = await r.json();
  if (data.error) throw new Error(data.error.message);
  return data.result.isError ? { error: data.result.structuredContent || null } : data.result.structuredContent;
}

async function capture() {
  if (!process.env.RUNFLOW_MCP_URL || !process.env.RUNFLOW_TOKEN || !ids.length) { console.error('Faltan RUNFLOW_MCP_URL, RUNFLOW_TOKEN o ids.'); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  // Fechas fijas: la fase «despues» reutiliza la semana revisada y la semana objetivo de «antes».
  let review = process.env.RUNFLOW_REVIEW_WEEK || null;
  if (phase === 'despues') review = JSON.parse(fs.readFileSync(path.join(dir, 'antes.json'), 'utf8')).review_week_start;
  if (!review) review = mondayOf(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()));
  const target = addDays(review, 7);
  const args = { get_planning_context: id => ({ athlete_id: id }), get_week_plan_base: id => ({ athlete_id: id, week_start: target }), get_decision_preview: id => ({ athlete_id: id, review_week_start: review }) };
  const out = { phase, captured_at: new Date().toISOString(), review_week_start: review, target_week_start: target, athletes: [] };
  for (const id of ids) {
    const row = { id };
    try { const ctx = await call(SNAPSHOT_TOOL, { athlete_id: id, review_week_start: review }); row.snapshot = { fingerprint: fingerprint(ctx), as_of: ctx && ctx.meta ? ctx.meta.as_of || null : null }; } catch (e) { row.snapshot = { fingerprint: null, error: String(e.message).slice(0, 120) }; }
    for (const tool of READ_ONLY[phase]) { try { row[tool] = await call(tool, args[tool](id)); } catch (e) { row[tool] = { error: String(e.message).slice(0, 160) }; } }
    out.athletes.push(row);
  }
  fs.writeFileSync(path.join(dir, `${phase}.json`), JSON.stringify(out), { mode: 0o600 });
  console.error(`Guardado ${phase}.json (${ids.length} deportistas) en ${dir}`);
}

const list = xs => (xs && xs.length ? xs.join('; ') : 'ninguno');
function compare() {
  const before = JSON.parse(fs.readFileSync(path.join(dir, 'antes.json'), 'utf8'));
  const after = JSON.parse(fs.readFileSync(path.join(dir, 'despues.json'), 'utf8'));
  if (before.review_week_start !== after.review_week_start) throw new Error('Las dos capturas no usan la misma semana: repetir «despues».');
  const lines = ['# Simulación P0 · sistema anterior frente a v1.1', '', `Semana revisada ${before.review_week_start} · semana objetivo ${before.target_week_start}. Capturas: anterior ${before.captured_at.slice(0, 16)} UTC, v1.1 ${after.captured_at.slice(0, 16)} UTC. Perfiles anonimizados.`, ''];
  before.athletes.forEach((b, i) => {
    const a = after.athletes.find(x => x.id === b.id) || {};
    const ctx = b.get_planning_context || {}, base = b.get_week_plan_base || {}, prev = a.get_decision_preview || {};
    const d = prev.decision || {};
    const oldAdvice = (base.advice || ctx.advice || {});
    const facts = (d.facts || []).filter(f => f.status !== 'antecedent_to_confirm').map(f => `${f.metric}=${JSON.stringify(f.value)} ${f.unit || ''}`.trim());
    const fb = b.snapshot && b.snapshot.fingerprint, fa = a.snapshot && a.snapshot.fingerprint;
    const comparable = Boolean(fb && fa && fb === fa);
    lines.push(`## P${i + 1}${comparable ? '' : ' · NO COMPARABLE'}`, '',
      comparable ? '' : `> Los datos cambiaron entre capturas o no se pudieron leer (${!fb || !fa ? 'sin huella' : 'huella distinta'}): repetir las dos fases sobre la misma instantánea antes de sacar conclusiones.`,
      '| | Sistema anterior | v1.1 (sombra) |', '|---|---|---|',
      `| Decisión | ${oldAdvice.decision || (ctx.error || base.error ? 'error de lectura' : 'sin decisión')} | ${d.decision || (prev.error ? 'error de lectura' : '—')} |`,
      `| Semáforo / estado | ${oldAdvice.label || '—'} | ${d.readiness ?? 'sin dato'} · datos ${d.data_status || '—'} · confianza ${d.confidence || '—'} |`,
      `| Verificador | estructural ${base.verification ? (base.verification.ok ? 'pasa' : `falla (${(base.verification.failures || []).map(f => f.rule).join(', ')})`) : '—'} | deportivo ${prev.plan_check ? prev.plan_check.sporting : '—'} (${list((prev.plan_check && prev.plan_check.reasons || []).map(r => r.code))}) |`,
      `| Motivos | ${list((oldAdvice.reasons || []).map(r => (typeof r === 'string' ? r.replace(/\d{4}-\d{2}-\d{2}/g, 'AAAA-MM-DD').slice(0, 80) : r.code || 'motivo')))} | ${list(d.reason_codes)} |`,
      '',
      `- Hechos (v1.1): ${list(facts)}`,
      `- Antecedentes a confirmar: ${list((d.facts || []).filter(f => f.status === 'antecedent_to_confirm').map(f => `${f.metric}=${f.value}`))}`,
      `- Inferencias: ${list((d.hypotheses || []).map(h => `${h.capacity} (${h.status})`))}`,
      `- Datos ausentes: ${list(d.minimums_missing)}`,
      `- Discrepancias detectadas: ${list((d.reason_codes || []).filter(c => ['PROFILE_MISMATCH', 'INTENSITY_METHODS_DIFFER', 'STALE_ZONES', 'SEASON_REVIEW_REQUIRED', 'STIMULUS_DEVIATION'].includes(c)))}`,
      `- Restricciones: ${list((d.constraints || []).map(c => `${c.code}[${(c.scope || []).join('/')}]:${c.severity}`))}`,
      `- ¿Cambia la decisión?: ${!comparable ? 'no comparable (datos distintos)' : oldAdvice.decision && d.decision ? (String(oldAdvice.decision) === String(d.decision) ? 'no' : 'sí — revisar con el entrenador') : 'no comparable'}`,
      '');
  });
  process.stdout.write(lines.join('\n'));
}

(phase === 'comparar' ? Promise.resolve(compare()) : capture()).catch(e => { console.error(e.message); process.exit(1); });
