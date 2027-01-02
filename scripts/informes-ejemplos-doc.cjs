// RunFlow · Genera docs/INFORMES_EJEMPLOS.md con la salida de scripts/e2e-informes.cjs (ejemplos.json y
// textos-presentados.json): revisión técnica del entrenador y texto REALMENTE presentado al deportista en la app.
// Uso: node scripts/informes-ejemplos-doc.cjs <carpeta-e2e> [salida]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const DIR = process.argv[2];
if (!DIR) { console.error('Uso: node scripts/informes-ejemplos-doc.cjs <carpeta-e2e> [salida]'); process.exit(2); }
const OUT = process.argv[3] || path.join(__dirname, '..', 'docs', 'INFORMES_EJEMPLOS.md');
const ex = JSON.parse(fs.readFileSync(path.join(DIR, 'ejemplos.json'), 'utf8'));
const shown = JSON.parse(fs.readFileSync(path.join(DIR, 'textos-presentados.json'), 'utf8'));
const TYPE = { session: 'Sesión', week: 'Semana', month: 'Mes', block: 'Mesociclo', season: 'Temporada' };
const L = ['# Informes de entrenamiento · seis ejemplos completos (perfiles ficticios)', '',
  'Generado con `node scripts/informes-ejemplos-doc.cjs <carpeta>` a partir de `scripts/e2e-informes.cjs` (servidor en modo demostración, fecha de referencia 2 ene 2027). Cada informe se preparó, se aprobó y se publicó como lo haría el entrenador. Nombres, cifras y pruebas son inventados. Capturas en `docs/capturas/informes/`.', '',
  'Para cada informe: **revisión técnica del entrenador** y **texto presentado al deportista** (lo que la app muestra a 390 px; primero la vista de 20 segundos y, plegado, el detalle técnico).', ''];
const block = t => ['```', ...String(t).split('\n').map(x => x.trimEnd()).filter((x, i, a) => x || (a[i - 1] && a[i - 1] !== '')), '```'];
const seen = new Set();
for (const [key, e] of Object.entries(ex)) {
  L.push(`## ${e.perfil}`, '');
  for (const inf of e.informes) {
    const label = TYPE[inf.tipo];
    const k = `${key} · ${label}`;
    const rep = seen.has(k); seen.add(k);
    L.push(`### ${label}${rep ? ' (otro mes)' : ''}`, '', `**Revisión del entrenador** (${inf.revision_entrenador.estado.join(' → ')})`, '');
    const r = inf.revision_entrenador;
    if (r.estimulo) {
      const s = r.estimulo, c = r.cumplimiento || {};
      L.push(`- **Estímulo:** previsto ${s.planned.technical || s.planned.main || '—'} · observado ${s.observed.technical || s.observed.main || 'sin evidencia'} · intensidad ${s.observed.intensity} · confianza ${s.observed.confidence || '—'} · ${s.match}`);
      L.push(`- **Cumplimiento:** ${Object.entries(c.dimensions || {}).map(([d, x]) => `${d} ${x.state}`).join(' · ')} → ${c.status} (regla \`${c.rule}\`, criterios ${c.criteria_version}, sin validar)`);
      if ((s.observed.evidence || []).length) L.push(`- **Evidencias:** ${s.observed.evidence.join('; ')}`);
      if ((s.observed.missing || []).length) L.push(`- **Falta:** ${s.observed.missing.join('; ')}`);
    }
    if (r.trabajado) L.push(`- **¿Qué hemos trabajado?:** ${r.trabajado.rows.map(x => `${x.label} ${x.value}`).join(' · ')}${r.trabajado.deviations.length ? ` · desviaciones: ${r.trabajado.deviations.map(x => x.text).join(' ')}` : ''}`);
    const list = (t, xs) => { if (xs && xs.length) L.push(`- **${t}**`, ...xs.map(x => `  - ${typeof x === 'string' ? x : `${x.indicator} ${x.value} ${x.unit} · ${x.method || ''} · ${x.date}`}`)); };
    list('Hechos', r.hechos); list('Alertas', r.alertas); list('Datos que faltan', r.datos_que_faltan); list('Método', r.metodo); list('Qué revisar', r.que_revisar); list('Referencias de umbral', r.referencias);
    L.push('', '**Texto presentado al deportista**', '');
    if (!rep && shown[k]) L.push(...block(shown[k]), '', '<details><summary>Con los detalles técnicos desplegados</summary>', '', ...block(shown[`${k} · con detalles técnicos`] || ''), '', '</details>', '');
    else L.push(...block(inf.vista_atleta.join('\n')), '');
  }
}
L.push('## Estados del objetivo (escenarios ficticios)', '', 'Texto presentado en la app para cada estado (capturas `estado-*-360/390/412.png`).', '');
for (const [k, v] of Object.entries(shown).filter(([k]) => k.startsWith('estado '))) L.push(`### ${k.replace(/^estado /, '')}`, '', ...block(v), '');
fs.writeFileSync(OUT, L.join('\n'));
console.log(`Escrito ${OUT} (${L.length} líneas)`);
