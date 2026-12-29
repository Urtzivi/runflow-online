#!/usr/bin/env node
// Planificador V2 · importador local de sesiones nuevas de la biblioteca.
// Por defecto SIMULA: lee el archivo, valida y enseña el informe sin escribir nada.
//   node scripts/planner-v2-library-import.cjs /ruta/fuera/del/repo/sesiones.json
//   node scripts/planner-v2-library-import.cjs /ruta/sesiones.json --out /ruta/fuera/del/repo/catalogo-privado.json
// El archivo de entrada puede ser una lista de filas o { sesiones: [...] } (columnas del Excel).
// --out solo admite rutas fuera del repositorio (es público). Ninguna fila queda activa: eligible=false
// hasta que el entrenador la revise. Importar dos veces no duplica.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const L = require('../public/js/planner-v2-library.js');

const REPO = path.resolve(__dirname, '..');
const inside = p => { const rel = path.relative(REPO, path.resolve(p)); return !rel.startsWith('..') && !path.isAbsolute(rel); };

function packagedLibrary() {
  const dir = path.join(REPO, 'data');
  const encoded = fs.readdirSync(dir).filter(n => /^runflow-v9-library\.part\d+\.b64$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).map(n => fs.readFileSync(path.join(dir, n), 'utf8').trim()).join('');
  const rows = JSON.parse(zlib.gunzipSync(Buffer.from(encoded, 'base64'))).s || [];
  return rows.map(r => ({ id: r.ID || r.i, family: r.Familia || r.f, level: Number(r.Nivel_1_5 || r.lv) || null, minutes: Number(r.Tiempo_total_min || r.tm) || null }));
}

function run(argv) {
  const input = argv[0];
  const outIndex = argv.indexOf('--out');
  const out = outIndex >= 0 ? argv[outIndex + 1] : null;
  if (!input) throw new Error('Indica el archivo de sesiones (fuera del repositorio).');
  if (out && inside(out)) throw new Error('El catálogo privado no puede guardarse dentro del repositorio: es público.');
  const raw = JSON.parse(fs.readFileSync(input, 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.sesiones || [];
  const result = L.validateRows(rows, packagedLibrary());
  const summary = { mapeo: result.mappingVersion, simulacion: !out, totales: result.counts, filas: result.report.map(r => ({ id: r.id, estado: r.status, problemas: r.issues, avisos: r.warnings })) };
  if (out) {
    const previous = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')).sesiones || [] : [];
    const accepted = result.rows.filter((r, i) => result.report[i].status !== L.STATUS.INVALID)
      .map((r, i) => ({ ...r, importStatus: result.report.find(x => x.id === r.id).status }));
    const merged = L.mergeCatalog(previous, accepted);
    fs.writeFileSync(out, JSON.stringify({ mapeo: result.mappingVersion, actualizado: new Date().toISOString(), activacionAutomatica: false, sesiones: merged }, null, 1));
    summary.guardadas = merged.length;
  }
  return summary;
}

if (require.main === module) {
  try { console.log(JSON.stringify(run(process.argv.slice(2)), null, 1)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { run, packagedLibrary };
