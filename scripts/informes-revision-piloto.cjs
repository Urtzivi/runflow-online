#!/usr/bin/env node
'use strict';
// Revisión de solo lectura de los informes para los deportistas del piloto.
//
// NO se ha ejecutado con datos reales. Necesita la autorización de Ur.
//
// Trabaja SOLO con una exportación ya hecha (archivo JSON, ver
// docs/INFORMES_ENTRENAMIENTO.md § «Revisión piloto»). No abre conexiones de red:
// cualquier intento de usar fetch, http o https detiene el script. No escribe en
// la base de datos, no publica y no crea avisos: los borradores se calculan en memoria
// con el mismo servicio que usa la app y se guardan en una carpeta local.
//
// Uso:
//   node scripts/informes-revision-piloto.cjs <exportacion.json> <carpeta-salida> [AAAA-MM-DD]
//
// Formato de la exportación (un elemento por deportista):
// { "today": "2027-01-02", "athletes": [ { "id", "name", "minor",
//     "calendar_weeks": [...GET /api/coach/athletes/:id/calendar → weeks],
//     "activities": [...filas de activities con raw_summary],
//     "reflections": [...athlete_session_reflections SIN private_note],
//     "zones": { "hr": [], "pace": [] },
//     "periods": { "seasons": [], "mesocycles": [] },
//     "threshold_observations": [] } ] }
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

// ---------- Candado de red: este procedimiento no puede llamar a nada externo ----------
const blocked = name => () => { throw new Error(`Revisión de solo lectura: ${name} está bloqueado. No se usa la red.`); };
globalThis.fetch = blocked('fetch');
http.request = blocked('http.request'); http.get = blocked('http.get');
https.request = blocked('https.request'); https.get = blocked('https.get');

const { createTrainingReports, REFLECTION_COLUMNS } = require('../training-reports.js');
const R = require('../public/js/training-reports-model.js');

function main() {
  const [file, outDir, todayArg] = process.argv.slice(2);
  if (!file || !outDir) { console.error('Uso: node scripts/informes-revision-piloto.cjs <exportacion.json> <carpeta-salida> [AAAA-MM-DD]'); process.exit(2); }
  const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
  const today = todayArg || exp.today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) throw new Error('Falta la fecha de referencia (today).');
  fs.mkdirSync(outDir, { recursive: true });
  return run(exp, today, outDir);
}

// Solo se copian las columnas permitidas de la reflexión: la nota privada no entra nunca.
const cleanReflection = r => Object.fromEntries(REFLECTION_COLUMNS.filter(c => c in r).map(c => [c, r[c]]));

async function run(exp, today, outDir) {
  const athletes = exp.athletes || [];
  const byId = Object.fromEntries(athletes.map(a => [a.id, a]));
  const memory = {
    training_reports: [], training_report_events: [], athlete_report_notices: [],
    threshold_observations: athletes.flatMap(a => (a.threshold_observations || []).map(o => ({ ...o, athlete_id: a.id }))),
    session_reflections: athletes.flatMap(a => (a.reflections || []).map(r => ({ ...cleanReflection(r), athlete_id: a.id }))),
  };
  const inRange = (d, from, to) => { const x = String(d || '').slice(0, 10); return x >= from && x <= to; };
  const api = createTrainingReports({
    DEMO_MODE: true, // almacén en memoria; nada se guarda fuera de la carpeta de salida
    getDemo: () => memory, saveDemo: () => {},
    env: { RUNFLOW_REPORTS: 'draft', RUNFLOW_REPORTS_PUBLISH: 'off' },
    localDate: () => today,
    now: () => new Date(`${today}T12:00:00Z`),
    listCalendarWeeks: async (id, from, to) => (byId[id]?.calendar_weeks || []).filter(w => w.week_start >= from && w.week_start <= to),
    rawActivities: async (id, from, to) => (byId[id]?.activities || []).filter(a => inRange(a.activity_date || a.start_date_local, from, to)).map(a => JSON.parse(JSON.stringify(a))),
    findWorkout: async (id, workoutId) => (byId[id]?.calendar_weeks || []).flatMap(w => w.workouts || []).find(w => String(w.id) === String(workoutId)) || null,
    athleteZones: async id => byId[id]?.zones || {},
    athleteInfo: async id => ({ email: null, minor: byId[id]?.minor ?? null }),
    journey: async id => ({ reflections: memory.session_reflections.filter(r => r.athlete_id === id) }),
    periodsFor: async id => byId[id]?.periods || { seasons: [], mesocycles: [] },
    ensureCoachAccess: async () => {}, coachAthleteIds: async () => athletes.map(a => a.id),
  });

  const summary = [];
  for (const a of athletes) {
    const results = [];
    const weekStart = R.addDays(R.monday(today), -7);
    const lastWeek = (a.calendar_weeks || []).find(w => w.week_start === weekStart);
    for (const w of lastWeek?.workouts || []) {
      if (!(w.activities || []).length && !w.manual_log) continue;
      try { results.push({ type: 'session', ref: { workout_id: w.id }, ...(await api.generate(a.id, 'session', { workout_id: w.id }, 'revision-piloto')) }); }
      catch (error) { results.push({ type: 'session', ref: { workout_id: w.id }, error: error.message }); }
    }
    for (const r of await api.closePeriods(a.id, today, 'revision-piloto')) results.push(r);
    const rows = memory.training_reports.filter(r => r.athlete_id === a.id);
    const dir = path.join(outDir, a.id);
    fs.mkdirSync(dir, { recursive: true });
    const details = [];
    for (const row of rows) {
      const detail = await api.coachDetail(row);
      details.push(detail);
      fs.writeFileSync(path.join(dir, `${row.type}-${row.period_start}.json`), JSON.stringify(detail, null, 2));
    }
    summary.push({ id: a.id, name: a.name || a.id, drafts: rows.length, errors: results.filter(r => r.error).map(r => `${r.type}: ${r.error}`),
      reports: details.map(r => ({ type: r.type, period: `${r.period_start}…${r.period_end}`, generation: r.generation_status, headline: r.headline, missing: (r.missing || []).length, alerts: (r.alerts || []).length, pending_feelings: Boolean(r.pending_feelings) })) });
  }
  // Comprobaciones de seguridad del resultado.
  const all = JSON.stringify(memory);
  if (memory.athlete_report_notices.length) throw new Error('Se ha creado un aviso: no debería ocurrir en la revisión.');
  if (memory.training_reports.some(r => r.publication_status !== 'unpublished')) throw new Error('Hay un informe publicado: no debería ocurrir en la revisión.');
  if (/private_note/.test(all)) throw new Error('Aparece private_note en el resultado.');
  const md = ['# Revisión piloto de informes (solo lectura)', '', `Fecha de referencia: ${today}. Nada se ha publicado ni enviado.`, '',
    '| Deportista | Borradores | Errores |', '|---|---|---|',
    ...summary.map(s => `| ${s.name} | ${s.drafts} | ${s.errors.length ? s.errors.join('; ') : '—'} |`), '',
    ...summary.flatMap(s => [`## ${s.name}`, '', ...s.reports.map(r => `- ${r.type} ${r.period} · ${r.generation} · «${r.headline}» · faltan ${r.missing} dato(s) · ${r.alerts} alerta(s)${r.pending_feelings ? ' · pendiente de sensaciones' : ''}`), ''])];
  fs.writeFileSync(path.join(outDir, 'resumen.md'), md.join('\n'));
  fs.writeFileSync(path.join(outDir, 'resumen.json'), JSON.stringify(summary, null, 2));
  console.log(`Revisión terminada: ${summary.reduce((n, s) => n + s.drafts, 0)} borradores de ${summary.length} deportistas en ${outDir}. Sin red, sin escrituras externas.`);
  return summary;
}

if (require.main === module) Promise.resolve().then(main).catch(error => { console.error(error.message); process.exit(1); });
module.exports = { run };
