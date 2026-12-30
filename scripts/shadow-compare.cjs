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
const [phase, dir, ...ids] = process.argv.slice(2);
if (!['antes', 'despues', 'comparar'].includes(phase) || !dir) { console.error('Uso: antes|despues|comparar <carpeta> [ids...]'); process.exit(2); }
if (path.resolve(dir).startsWith(path.resolve(__dirname, '..'))) { console.error('La carpeta de datos crudos debe estar FUERA del repositorio.'); process.exit(2); }

async function call(name, args) {
  if (!Object.values(READ_ONLY).flat().includes(name)) throw new Error(`Herramienta no permitida: ${name}`);
  const r = await fetch(process.env.RUNFLOW_MCP_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.RUNFLOW_TOKEN}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
  const data = await r.json();
  if (data.error) throw new Error(data.error.message);
  return data.result.isError ? { error: data.result.structuredContent || null } : data.result.structuredContent;
}

async function capture() {
  if (!process.env.RUNFLOW_MCP_URL || !process.env.RUNFLOW_TOKEN || !ids.length) { console.error('Faltan RUNFLOW_MCP_URL, RUNFLOW_TOKEN o ids.'); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const out = { phase, captured_at: new Date().toISOString(), athletes: [] };
  for (const id of ids) {
    const row = { id };
    for (const tool of READ_ONLY[phase]) { try { row[tool] = await call(tool, { athlete_id: id }); } catch (e) { row[tool] = { error: String(e.message).slice(0, 160) }; } }
    out.athletes.push(row);
  }
  fs.writeFileSync(path.join(dir, `${phase}.json`), JSON.stringify(out), { mode: 0o600 });
  console.error(`Guardado ${phase}.json (${ids.length} deportistas) en ${dir}`);
}

const list = xs => (xs && xs.length ? xs.join('; ') : 'ninguno');
function compare() {
  const before = JSON.parse(fs.readFileSync(path.join(dir, 'antes.json'), 'utf8'));
  const after = JSON.parse(fs.readFileSync(path.join(dir, 'despues.json'), 'utf8'));
  const lines = ['# Simulación P0 · sistema anterior frente a v1.1', '', `Datos del sistema anterior: ${before.captured_at.slice(0, 16)} UTC · v1.1: ${after.captured_at.slice(0, 16)} UTC. Perfiles anonimizados.`, ''];
  before.athletes.forEach((b, i) => {
    const a = after.athletes.find(x => x.id === b.id) || {};
    const ctx = b.get_planning_context || {}, base = b.get_week_plan_base || {}, prev = a.get_decision_preview || {};
    const d = prev.decision || {};
    const oldAdvice = (base.advice || ctx.advice || {});
    const facts = (d.facts || []).filter(f => f.status !== 'antecedent_to_confirm').map(f => `${f.metric}=${JSON.stringify(f.value)} ${f.unit || ''}`.trim());
    lines.push(`## P${i + 1}`, '',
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
      `- ¿Cambia la decisión?: ${oldAdvice.decision && d.decision ? (String(oldAdvice.decision) === String(d.decision) ? 'no' : 'sí — revisar con el entrenador') : 'no comparable'}`,
      '');
  });
  process.stdout.write(lines.join('\n'));
}

(phase === 'comparar' ? Promise.resolve(compare()) : capture()).catch(e => { console.error(e.message); process.exit(1); });
