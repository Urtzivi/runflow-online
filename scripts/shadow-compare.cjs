#!/usr/bin/env node
// RunFlow v1.1 · comparación en sombra de varios perfiles (SOLO LECTURA).
// Llama únicamente a get_decision_preview (herramienta de lectura) del conector /mcp con una credencial de
// solo lectura (weekly_read nueva). No guarda propuestas ni toca calendarios, cargas, restricciones o aprobaciones.
// El informe sale anonimizado: P1..Pn, sin nombres, sin ids, sin texto libre del deportista.
//
// Uso (solo tras el despliegue en sombra autorizado por el entrenador):
//   RUNFLOW_MCP_URL=https://<servidor>/mcp RUNFLOW_READ_TOKEN=<credencial weekly_read> \
//   node scripts/shadow-compare.cjs <athlete_id_1> ... <athlete_id_6> > informe-sombra.md
// El token se lee del entorno; nunca se escribe en el informe.
'use strict';

const url = process.env.RUNFLOW_MCP_URL;
const token = process.env.RUNFLOW_READ_TOKEN;
const ids = process.argv.slice(2);
if (!url || !token || !ids.length) { console.error('Faltan RUNFLOW_MCP_URL, RUNFLOW_READ_TOKEN o ids.'); process.exit(2); }

async function rpc(method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const data = await r.json();
  if (data.error) throw new Error(data.error.message);
  return data.result;
}

// Solo campos estructurados; nada de texto libre que pueda contener datos personales.
function summarise(alias, out) {
  const d = out.decision;
  const facts = (d.facts || []).filter(f => f.status !== 'antecedent_to_confirm').map(f => `${f.metric}=${JSON.stringify(f.value)} ${f.unit || ''}`.trim());
  const antecedents = (d.facts || []).filter(f => f.status === 'antecedent_to_confirm').map(f => `${f.metric}=${f.value}`);
  const hypotheses = (d.hypotheses || []).map(h => `${h.capacity} (${h.status})`);
  const missing = d.minimums_missing || [];
  const discrepancies = (d.reason_codes || []).filter(c => ['PROFILE_MISMATCH', 'INTENSITY_METHODS_DIFFER', 'STALE_ZONES', 'SEASON_REVIEW_REQUIRED', 'STIMULUS_DEVIATION'].includes(c));
  return [
    `## ${alias}`,
    `- Decisión: **${d.decision}** · semáforo: ${d.readiness ?? 'sin dato'} · datos: ${d.data_status} · confianza: ${d.confidence}`,
    `- Verificador deportivo del plan del motor: ${out.plan_check.sporting} (${(out.plan_check.reasons || []).map(r => r.code).join(', ') || 'sin motivos'})`,
    `- Hechos: ${facts.join('; ') || 'ninguno'}`,
    `- Antecedentes a confirmar: ${antecedents.join('; ') || 'ninguno'}`,
    `- Inferencias (hipótesis): ${hypotheses.join('; ') || 'ninguna'}`,
    `- Datos ausentes: ${missing.join(', ') || 'ninguno'}`,
    `- Discrepancias: ${discrepancies.join(', ') || 'ninguna'}`,
    `- Restricciones: ${(d.constraints || []).map(c => `${c.code}[${(c.scope || []).join('/')}]:${c.severity}`).join('; ') || 'ninguna'}`,
    `- Preguntas para el entrenador: ${(d.questions_for_coach || []).length}`,
    '',
  ].join('\n');
}

(async () => {
  const lines = [`# Comparación en sombra v1.1 (${new Date().toISOString().slice(0, 10)})`, '', 'Solo lectura. Perfiles anonimizados (P1..Pn).', ''];
  for (const [i, id] of ids.entries()) {
    const alias = `P${i + 1}`;
    try {
      const res = await rpc('tools/call', { name: 'get_decision_preview', arguments: { athlete_id: id } });
      if (res.isError) { lines.push(`## ${alias}`, `- Error de lectura (${res.structuredContent && res.structuredContent.status})`, ''); continue; }
      lines.push(summarise(alias, res.structuredContent));
    } catch (error) { lines.push(`## ${alias}`, `- Error: ${String(error.message).slice(0, 120)}`, ''); }
  }
  process.stdout.write(lines.join('\n'));
})();
