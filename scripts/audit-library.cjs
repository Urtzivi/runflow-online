#!/usr/bin/env node
// RunFlow · auditoría reproducible de la biblioteca de sesiones (solo lectura; no modifica la biblioteca).
// Para cada sesión: duración declarada (Tiempo_total_min) frente a la que suman los bloques que construye el generador
// (sessionFromRow → bloques, duración exacta como la exportada a Intervals: structuredWorkoutDurationMin).
// Uso: node scripts/audit-library.cjs [carpeta-salida]   (escribe auditoria-biblioteca.json y .md)
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../public/js/running-guided-plan.js');
const planner = require('../assistant-planner.js');
const { structuredWorkoutDurationMin } = require('../intervals-export.js');
const DE = require('../decision-engine.js');

// Tolerancias: las del verificador (blockSemanticIssues: > max(5 min, 15 %) es fallo). Redondeo: ≤ 1 min.
const ROUNDING = 1;
const relevant = planned => Math.max(5, planned * 0.15);

function classify(raw) {
  const row = P.libRow(raw);
  const base = { id: row.id, name: row.name, family: row.family, discipline: row.discipline, declared_min: row.minutes || null, computed_min: null, diff_min: null };
  if (/fuerza|strength/i.test(String(row.discipline))) return { ...base, category: 'fuerza', cause: 'Sesión de fuerza: sin bloques de tiempo de carrera.', proposal: 'Nada (se verifica por minutos de clase).' };
  const s = P.sessionFromRow(row, '2027-01-04');
  const blocks = s.blocks.filter(b => b.type !== 'runflow_meta');
  const main = P.parseMain(row.main);
  const issues = DE.blockSemanticIssues({ ...s, planned_duration_min: row.minutes }).filter(x => x.code === 'BLOCK_SEMANTICS');
  if (main && main.work_unit === 'km') return { ...base, category: 'distancia_o_ritmo', cause: `Bloque principal por distancia (${row.main.slice(0, 60)}): su duración depende del ritmo.`, proposal: 'Calcular con el ritmo de zona del atleta o declarar el tiempo estimado por nivel.' };
  // Duración exacta (en segundos → minutos con decimales), la misma que se exporta a Intervals como moving_time.
  const computed = structuredWorkoutDurationMin({ sport: 'Run', blocks });
  const out = { ...base, computed_min: computed, diff_min: computed === null ? null : Math.round((computed - row.minutes) * 10) / 10 };
  if (computed === null) return { ...out, category: 'no_verificable', cause: 'Los bloques no se pueden medir por tiempo.', proposal: 'Revisar la estructura.' };
  if (issues.length) return { ...out, category: 'contradiccion_semantica', cause: issues[0].text, proposal: 'Representar las series con repeticiones, trabajo y recuperación.' };
  if (!main) {
    // Sin bloque principal estructurado: el generador rellena con tm − calentamiento − vuelta; la duración coincide por construcción.
    const looksStructured = /\d+\s*x|\+|series|cambios|fartlek|progresiv/i.test(row.main);
    return { ...out, category: 'bloques_incompletos', cause: looksStructured ? `El texto describe una estructura («${row.main.slice(0, 70)}») que el analizador no convierte en bloques: se exporta como bloque continuo.` : `Bloque principal descrito en texto libre («${row.main.slice(0, 70)}»): se exporta como un bloque continuo.`, proposal: looksStructured ? 'Revisar con el entrenador cómo estructurarlo (no se interpreta automáticamente).' : 'Aceptable como continuo si esa es la intención; confirmar.' };
  }
  const d = Math.abs(out.diff_min);
  if (d === 0) return { ...out, category: 'coincide', cause: null, proposal: null };
  if (d <= ROUNDING) return { ...out, category: 'redondeo', cause: 'Diferencia de redondeo.', proposal: 'Nada.' };
  const rec = /rec(?:uperacion)?\s*\d+(?:\.\d+)?\s*-\s*\d+/i.test(row.main);
  const cause = rec ? 'La recuperación es un rango (p. ej. 60-90"): el generador toma el valor bajo y la duración declarada parece contar el alto o tiempo extra.'
    : out.diff_min < 0 ? 'Los bloques suman menos que lo declarado: falta tiempo (recuperaciones no escritas, transiciones o vuelta a la calma más larga).'
      : 'Los bloques suman más que lo declarado.';
  if (d <= relevant(row.minutes)) return { ...out, category: 'diferencia_menor', cause, proposal: 'Revisar en la revisión conjunta; no bloquea al verificador.' };
  return { ...out, category: 'diferencia_relevante', cause, proposal: rec ? 'Decidir con el entrenador qué valor del rango usar o corregir la duración declarada.' : 'Corregir la duración declarada o completar los bloques (requiere criterio del entrenador).' };
}

function audit() {
  const rows = planner.libraryRows();
  const items = rows.map(classify);
  const count = items.reduce((m, x) => ({ ...m, [x.category]: (m[x.category] || 0) + 1 }), {});
  const runTimed = items.filter(x => x.computed_min !== null && x.category !== 'fuerza');
  return { total: rows.length, by_category: count, computable_by_time: runTimed.length, exact_mismatches: runTimed.filter(x => x.diff_min !== 0).length, items };
}

if (require.main === module) {
  const out = process.argv[2] || '/tmp/auditoria-biblioteca';
  fs.mkdirSync(out, { recursive: true });
  const r = audit();
  fs.writeFileSync(path.join(out, 'auditoria-biblioteca.json'), JSON.stringify(r, null, 1));
  const order = ['diferencia_relevante', 'contradiccion_semantica', 'bloques_incompletos', 'distancia_o_ritmo', 'diferencia_menor', 'redondeo', 'no_verificable', 'coincide', 'fuerza'];
  const md = [`# Auditoría de la biblioteca de sesiones`, '', `Total ${r.total} · calculables por tiempo ${r.computable_by_time} · diferencias exactas entre calculables ${r.exact_mismatches}`, '', ...order.map(k => `- ${k}: ${r.by_category[k] || 0}`), ''];
  for (const k of order.filter(k => !['coincide', 'fuerza'].includes(k))) {
    const list = r.items.filter(x => x.category === k);
    if (!list.length) continue;
    md.push(`## ${k} (${list.length})`, '', '| ID | Nombre | Familia | Declarada | Calculada | Dif. | Posible causa | Corrección propuesta |', '|---|---|---|---|---|---|---|---|');
    list.forEach(x => md.push(`| ${x.id} | ${String(x.name).replace(/\|/g, '/')} | ${x.family} | ${x.declared_min ?? ''} | ${x.computed_min ?? ''} | ${x.diff_min ?? ''} | ${String(x.cause || '').replace(/\|/g, '/')} | ${String(x.proposal || '').replace(/\|/g, '/')} |`));
    md.push('');
  }
  fs.writeFileSync(path.join(out, 'auditoria-biblioteca.md'), md.join('\n'));
  console.log(JSON.stringify({ total: r.total, by_category: r.by_category, computable_by_time: r.computable_by_time, exact_mismatches: r.exact_mismatches }));
}
module.exports = { audit, classify };
