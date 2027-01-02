'use strict';
// RunFlow · Informes de entrenamiento (ene 2027): sesión, semana, mes natural, mesociclo y temporada.
//
// Flujo: datos → evidencias (public/js/training-reports-model.js, determinista) → borrador para el entrenador →
// aprobar / devolver / descartar → publicar (individual) → aviso dentro de la app → retirar.
// - Estados independientes: generation_status (completo | parcial | fallido), review_status (draft | returned | approved
//   | discarded) y publication_status (unpublished | published | failed | revoked | superseded).
// - Clave única por atleta + tipo + disciplina + sesión o periodo, con número de revisión. Una revisión aprobada o
//   publicada nunca se sustituye en silencio: los datos nuevos crean otra revisión para revisar.
// - Las ediciones humanas (titular, resumen, idea) se conservan al regenerar y se señalan las discrepancias.
// - El atleta solo recibe su versión publicada, filtrada por lista cerrada de campos. El anexo del entrenador y la
//   nota privada nunca salen: la reflexión se consulta sin la columna private_note.
// - Nada de correos, WhatsApp ni notificaciones externas: un único aviso interno por revisión publicada.
// - Los informes no cambian zonas, referencias, prescripciones ni calendarios.
//
// Interruptores (variables de entorno, sin desplegar código):
//   RUNFLOW_REPORTS          off | draft | on. Por defecto: off en producción, on en demostración.
//   RUNFLOW_REPORTS_PUBLISH  on para permitir publicar (además de RUNFLOW_REPORTS=on). Por defecto off en producción.
//   RUNFLOW_REPORTS_PILOT    ids de atleta o correos separados por comas con publicación permitida. Vacío en producción = nadie.
//   RUNFLOW_REPORTS_SCHEDULE on para preparar borradores de cierre cada día (RUNFLOW_REPORTS_SCHEDULE_HOUR, 4 por defecto). Por defecto off.
// Persistencia: docs/migrations/2027-01-02-training-reports.sql (sin aplicar). Sin migración → 503 pending_migration.
const crypto = require('crypto');
const R = require('./public/js/training-reports-model.js');
const FormMetrics = require('./public/js/form-metrics.js');
const Effect = require('./public/js/training-effect.js');

const MISSING = new Set(['PGRST205', 'PGRST204', '42P01', '42703']);
const pendingMigration = error => Boolean(error && (MISSING.has(error.details?.code) || MISSING.has(error.code) || /schema cache|does not exist|Could not find the table/i.test(String(error.message || ''))));
const bad = (message, status = 400, details = null) => Object.assign(new Error(message), { status, details });
const text = (v, max) => { const s = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim(); return s ? s.slice(0, max) : null; };
const validDate = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
const enc = encodeURIComponent;
const TYPES = ['session', 'week', 'month', 'block', 'season'];
// Columnas de la reflexión que puede leer el informe (sin private_note desde la consulta).
const REFLECTION_COLUMNS = ['workout_id', 'activity_id', 'legs_load', 'strength_focus', 'plan_variant', 'instruction_followed', 'planned_reps', 'done_reps', 'dose_pct', 'updated_at'];

function reportsConfig(env, DEMO_MODE) {
  const mode = String(env.RUNFLOW_REPORTS || (DEMO_MODE ? 'on' : 'off')).toLowerCase();
  const publish = String(env.RUNFLOW_REPORTS_PUBLISH || (DEMO_MODE ? 'on' : 'off')).toLowerCase() === 'on';
  const pilot = String(env.RUNFLOW_REPORTS_PILOT || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  const schedule = String(env.RUNFLOW_REPORTS_SCHEDULE || 'off').toLowerCase() === 'on'; // apagado por defecto en todos los entornos
  return { mode: ['off', 'draft', 'on'].includes(mode) ? mode : 'off', publish, pilot, schedule, demo: Boolean(DEMO_MODE) };
}

function createTrainingReports(ctx) {
  const { DEMO_MODE, getDemo, saveDemo, prodRows, localDate, listCalendarWeeks, rawActivities, findWorkout, athleteZones, journey, periodsFor, athleteInfo, ensureCoachAccess, coachAthleteIds, env = process.env, now = () => new Date() } = ctx;
  const Blocks = ctx.Blocks || require('./session-comparison-metrics.js');
  const cfg = () => reportsConfig(env, DEMO_MODE);
  const demoList = key => { const d = getDemo(); if (!Array.isArray(d[key])) d[key] = []; return d[key]; };
  const unavailable = error => bad('Los informes todavía no se pueden guardar: falta activar la base de datos nueva (migración pendiente).', 503, { pending_migration: true, reason: error?.message || null });
  async function guarded(fn) { try { return await fn(); } catch (error) { if (pendingMigration(error)) throw unavailable(error); throw error; } }
  const stamp = () => now().toISOString();

  // ---------- Bloqueo por clave: dos sincronizaciones a la vez no crean dos borradores ----------
  const locks = new Map();
  function withLock(key, fn) {
    const prev = locks.get(key) || Promise.resolve();
    const run = prev.catch(() => {}).then(fn);
    const tail = run.catch(() => {});
    locks.set(key, tail);
    tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
    return run;
  }

  // =====================================================================
  // Almacenamiento
  // =====================================================================
  const store = {
    async byKey(athleteId, key) {
      if (DEMO_MODE) return demoList('training_reports').filter(r => r.athlete_id === athleteId && r.report_key === key).sort((a, b) => a.revision - b.revision);
      return guarded(() => prodRows('training_reports', `athlete_id=eq.${enc(athleteId)}&report_key=eq.${enc(key)}&select=*&order=revision.asc`));
    },
    async byId(id) {
      if (DEMO_MODE) return demoList('training_reports').find(r => r.id === id) || null;
      return guarded(async () => (await prodRows('training_reports', `id=eq.${enc(id)}&select=*&limit=1`))[0] || null);
    },
    async list(filter) {
      if (DEMO_MODE) return demoList('training_reports').filter(filter.fn).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      return guarded(() => prodRows('training_reports', `${filter.query}&select=*&order=updated_at.desc&limit=200`));
    },
    async insert(row) {
      if (DEMO_MODE) {
        const list = demoList('training_reports');
        if (list.some(r => r.athlete_id === row.athlete_id && r.report_key === row.report_key && r.revision === row.revision)) throw Object.assign(new Error('duplicate key'), { code: '23505' });
        list.push(row); saveDemo(); return row;
      }
      return guarded(async () => (await prodRows('training_reports', '', { method: 'POST', body: row, prefer: 'return=representation' }))[0] || row);
    },
    async update(id, patch) {
      if (DEMO_MODE) { const list = demoList('training_reports'); const i = list.findIndex(r => r.id === id); if (i < 0) throw bad('Informe no encontrado.', 404); list[i] = { ...list[i], ...patch }; saveDemo(); return list[i]; }
      return guarded(async () => (await prodRows('training_reports', `id=eq.${enc(id)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }))[0] || null);
    },
    async event(row, event, actor, detail = null) {
      const e = { id: crypto.randomUUID(), report_id: row.id, athlete_id: row.athlete_id, report_key: row.report_key, revision: row.revision, event, actor: actor || 'sistema', detail, created_at: stamp() };
      if (DEMO_MODE) { demoList('training_report_events').push(e); saveDemo(); return e; }
      return guarded(() => prodRows('training_report_events', '', { method: 'POST', body: e, prefer: 'return=minimal' }).then(() => e));
    },
    async events(reportKey, athleteId) {
      if (DEMO_MODE) return demoList('training_report_events').filter(e => e.report_key === reportKey && e.athlete_id === athleteId);
      return guarded(() => prodRows('training_report_events', `athlete_id=eq.${enc(athleteId)}&report_key=eq.${enc(reportKey)}&select=*&order=created_at.asc`));
    },
    // Aviso interno: uno por atleta + clave + revisión (índice único). Repetir la publicación no duplica.
    async notice(row) {
      const n = { id: crypto.randomUUID(), athlete_id: row.athlete_id, report_id: row.id, report_key: row.report_key, revision: row.revision, type: row.type, created_at: stamp(), read_at: null, withdrawn_at: null };
      if (DEMO_MODE) {
        if (typeof ctx.failNotice === 'function' && ctx.failNotice(row)) throw new Error('Fallo simulado al crear el aviso.');
        const list = demoList('athlete_report_notices');
        const found = list.find(x => x.athlete_id === n.athlete_id && x.report_key === n.report_key && x.revision === n.revision);
        if (found) return { notice: found, created: false };
        list.push(n); saveDemo(); return { notice: n, created: true };
      }
      return guarded(async () => {
        const rows = await prodRows('athlete_report_notices', 'on_conflict=athlete_id,report_key,revision', { method: 'POST', body: n, prefer: 'resolution=ignore-duplicates,return=representation' });
        return { notice: rows[0] || n, created: Boolean(rows[0]) };
      });
    },
    async notices(athleteId) {
      if (DEMO_MODE) return demoList('athlete_report_notices').filter(n => n.athlete_id === athleteId && !n.withdrawn_at);
      return guarded(() => prodRows('athlete_report_notices', `athlete_id=eq.${enc(athleteId)}&withdrawn_at=is.null&select=*&order=created_at.desc&limit=50`));
    },
    async patchNotices(where, patch) {
      if (DEMO_MODE) { demoList('athlete_report_notices').filter(where.fn).forEach(n => Object.assign(n, patch)); saveDemo(); return; }
      await guarded(() => prodRows('athlete_report_notices', where.query, { method: 'PATCH', body: patch, prefer: 'return=minimal' }));
    },
    async observations(athleteId) {
      if (DEMO_MODE) return demoList('threshold_observations').filter(o => o.athlete_id === athleteId);
      return guarded(() => prodRows('threshold_observations', `athlete_id=eq.${enc(athleteId)}&select=*&order=effective_date.asc`));
    },
    async addObservation(row) {
      if (DEMO_MODE) { demoList('threshold_observations').push(row); saveDemo(); return row; }
      return guarded(async () => (await prodRows('threshold_observations', '', { method: 'POST', body: row, prefer: 'return=representation' }))[0] || row);
    },
    async patchObservation(id, athleteId, patch) {
      if (DEMO_MODE) { const o = demoList('threshold_observations').find(x => x.id === id && x.athlete_id === athleteId); if (!o) throw bad('Referencia no encontrada.', 404); Object.assign(o, patch); saveDemo(); return o; }
      return guarded(async () => (await prodRows('threshold_observations', `id=eq.${enc(id)}&athlete_id=eq.${enc(athleteId)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }))[0] || null);
    },
    async reflections(athleteId, workoutIds) {
      const ids = [...new Set((workoutIds || []).filter(Boolean).map(String))].slice(0, 60);
      if (!ids.length) return {};
      let rows;
      if (DEMO_MODE) rows = demoList('session_reflections').filter(r => r.athlete_id === athleteId && ids.includes(String(r.workout_id)));
      else {
        try { rows = await prodRows('athlete_session_reflections', `athlete_id=eq.${enc(athleteId)}&workout_id=in.(${ids.map(enc).join(',')})&select=${REFLECTION_COLUMNS.join(',')}`); }
        catch (error) { if (pendingMigration(error)) return { __missing: true }; throw error; }
      }
      // En demostración la tabla es la misma lista: se copia solo la lista cerrada de columnas.
      return Object.fromEntries(rows.map(r => [r.workout_id, Object.fromEntries(REFLECTION_COLUMNS.map(k => [k, r[k] ?? null]))]));
    },
  };

  // =====================================================================
  // Registro de referencias de umbral (introducción manual revisada por el entrenador)
  // =====================================================================
  const OBS_FIELDS = ['discipline', 'indicator', 'method', 'protocol', 'protocol_version', 'effective_date', 'source', 'terrain', 'unit', 'value', 'pace_s_km', 'power_w', 'hr_ppm', 'ref_hr', 'conditions', 'quality', 'limitations', 'evidence'];
  async function addObservation(athleteId, body, actor) {
    const row = { id: crypto.randomUUID(), athlete_id: athleteId };
    for (const k of OBS_FIELDS) row[k] = ['value', 'pace_s_km', 'power_w', 'hr_ppm', 'ref_hr'].includes(k) ? (body[k] === undefined || body[k] === null || body[k] === '' ? null : Number(body[k])) : text(body[k], k === 'evidence' || k === 'limitations' || k === 'conditions' ? 1000 : 120);
    row.quality = row.quality || 'valida';
    const check = R.validateObservation(row);
    if (!check.ok) throw bad(`Revisa la referencia: ${check.errors.join(' ')}`, 400, { errors: check.errors });
    Object.assign(row, { status: 'observation', recorded_at: stamp(), recorded_by: actor, approved_by: null, approved_at: null, valid_from: null, supersedes_id: text(body.supersedes_id, 80) });
    const saved = await store.addObservation(row);
    return saved;
  }
  async function acceptObservation(athleteId, id, actor) {
    const rows = await store.observations(athleteId);
    const o = rows.find(x => x.id === id);
    if (!o) throw bad('Referencia no encontrada.', 404);
    if (o.status === 'accepted') return o;
    const saved = await store.patchObservation(id, athleteId, { status: 'accepted', approved_by: actor, approved_at: stamp(), valid_from: o.effective_date });
    // Corrección: la anterior queda en el historial como sustituida, nunca se borra.
    if (o.supersedes_id) await store.patchObservation(o.supersedes_id, athleteId, { status: 'superseded' }).catch(() => {});
    return saved;
  }
  async function rejectObservation(athleteId, id) { return store.patchObservation(id, athleteId, { status: 'rejected' }); }

  // =====================================================================
  // Datos de entrada de cada informe
  // =====================================================================
  const athleteOf = async athleteId => ({ id: athleteId, tz: env.RUNFLOW_TIMEZONE || 'Europe/Madrid', ...(athleteInfo ? await athleteInfo(athleteId).catch(() => ({})) : {}) });

  async function sessionInput(athleteId, { workout_id = null, activity_id = null }) {
    const today = localDate();
    let workout = null, date = null, week = null;
    if (workout_id) {
      const found = await findWorkout(athleteId, workout_id);
      if (!found) throw bad('La sesión no pertenece a este deportista.', 404);
      date = String(found.workout_date).slice(0, 10);
      const weeks = await listCalendarWeeks(athleteId, R.monday(date), R.monday(date));
      week = weeks.find(w => w.week_start === R.monday(date)) || null;
      workout = week && (week.workouts || []).find(w => String(w.id) === String(workout_id));
      if (!workout) throw bad('No se encuentra la sesión en su semana publicada.', 404);
    }
    // Una semana a cada lado: la sesión pudo hacerse antes o después del día previsto (se enlaza por workout_id).
    const raw = await rawActivities(athleteId, date ? R.addDays(date, -7) : R.addDays(today, -60), date ? R.addDays(date, 7) : today);
    let acts;
    if (workout) acts = raw.filter(a => String(a.workout_id || '') === String(workout.id));
    else {
      acts = raw.filter(a => String(a.intervals_activity_id) === String(activity_id) || String(a.id) === String(activity_id));
      if (!acts.length) throw bad('La actividad no pertenece a este deportista.', 404);
      date = R.activityLocalDate(acts[0]);
    }
    // La misma actividad del reloj y su registro manual vinculado cuentan una sola vez.
    const seen = new Set(); acts = acts.filter(a => { const k = String(a.intervals_activity_id || a.id); if (seen.has(k)) return false; seen.add(k); return true; });
    const reflections = workout ? await store.reflections(athleteId, [workout.id]) : {};
    const reflection = workout && !reflections.__missing ? reflections[workout.id] || null : null;
    const zones = await athleteZones(athleteId).catch(() => ({}));
    let blocks = null;
    if (acts[0] && workout) { try { blocks = Blocks.sessionBlockAnalysis(acts[0], workout, zones); } catch { blocks = null; } }
    const log = workout && workout.manual_log ? { ...workout.manual_log } : null;
    const observations = await store.observations(athleteId).catch(error => { if (error.status === 503) return []; throw error; });
    const previous = workout ? await previousEquivalent(athleteId, workout, blocks, date) : null;
    const learning = await learningFor(athleteId, date).catch(() => ({}));
    const input = { athlete: await athleteOf(athleteId), workout, activities: acts, log, reflection, blocks, observations, previous, today, cutoff: stamp(), zones, learning };
    input.missing_sources = reflections.__missing ? ['reflexion_sin_migracion'] : [];
    return input;
  }
  // Aprendizaje: lecciones ya hechas en «Aprender» y píldoras ya mostradas en informes de sesión publicados. Sirve para
  // no repetir la misma píldora y subir de nivel. Si falta la tabla de lecciones (migración sin aplicar), se sigue sin ella.
  async function learningFor(athleteId, beforeDate) {
    let progress = [];
    try { progress = DEMO_MODE ? demoList('lesson_progress').filter(r => r.athlete_id === athleteId) : await prodRows('athlete_lesson_progress', `athlete_id=eq.${enc(athleteId)}&select=lesson_id,status`); } catch { progress = []; }
    const rows = DEMO_MODE ? demoList('training_reports').filter(r => r.athlete_id === athleteId && r.type === 'session' && r.publication_status === 'published') : await store.list({ query: `athlete_id=eq.${enc(athleteId)}&type=eq.session&publication_status=eq.published` }).catch(() => []);
    const shown = rows.filter(r => !beforeDate || r.period_start < beforeDate).sort((a, b) => String(b.period_start).localeCompare(String(a.period_start))).map(r => r.report && r.report.athlete_view && r.report.athlete_view.pill && r.report.athlete_view.pill.id).filter(Boolean);
    const seen = {}; for (const id of shown) seen[id] = (seen[id] || 0) + 1;
    return { done: progress.filter(r => r.status === 'done').map(r => r.lesson_id), seen, recent: shown.slice(0, 3) };
  }
  // Análisis de estímulo ya guardado de cada sesión (último borrador o publicado de su clave).
  async function sessionStimuli(athleteId, workoutIds) {
    const ids = new Set((workoutIds || []).map(String));
    if (!ids.size) return {};
    const rows = DEMO_MODE ? demoList('training_reports').filter(r => r.athlete_id === athleteId && r.type === 'session') : await store.list({ query: `athlete_id=eq.${enc(athleteId)}&type=eq.session&review_status=neq.discarded` }).catch(() => []);
    const out = {};
    for (const r of rows.sort((a, b) => a.revision - b.revision)) {
      const wid = r.report && r.report.ref && r.report.ref.workout_id;
      if (!wid || !ids.has(String(wid)) || r.review_status === 'discarded' || r.revoked_at) continue;
      const a = r.report.coach_annex || {};
      if (a.stimulus) out[wid] = { stimulus: a.stimulus, status: a.compliance ? a.compliance.status : null };
    }
    return out;
  }
  // Minutos medidos por dominio (tiempo en zonas de Intervals o registro continuo). Sin dato, no se inventa.
  function zoneMinutes(acts, zones) {
    const sum = {}; let covered = 0;
    for (const a of acts) {
      let x = null; try { x = Effect.analyse({ activity: a, athleteZones: zones }); } catch { x = null; }
      if (!x || !x.available) continue;
      covered += 1;
      for (const [k, v] of Object.entries(x.minutes || {})) sum[k] = (sum[k] || 0) + v;
    }
    if (!covered) return null;
    return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Math.round(v)]));
  }

  // Sesión equivalente anterior: mismo título y estructura, ya analizada. Compara la media de las series.
  async function previousEquivalent(athleteId, workout, blocks, date) {
    const rows = DEMO_MODE ? demoList('training_reports').filter(r => r.athlete_id === athleteId && r.type === 'session') : await store.list({ query: `athlete_id=eq.${enc(athleteId)}&type=eq.session&period_start=lt.${date}` }).catch(() => []);
    const same = rows.filter(r => r.period_start < date && r.report?.sources?.workout?.title === workout.title && r.report?.metrics?.execution?.reps?.length).sort((a, b) => b.period_start.localeCompare(a.period_start))[0];
    const curr = blocks && blocks.summary && blocks.summary.avg_work_pace_sec_per_km;
    const prev = same && same.report.metrics.execution.reps.map(x => x.value).filter(Boolean);
    if (!same || !curr || !prev.length || same.report.metrics.execution.planned !== (blocks.blocks || []).filter(b => b.main_work).length) return null;
    const avg = prev.reduce((s, v) => s + v, 0) / prev.length;
    const d = Math.round(avg - curr);
    return { date: same.period_start, text: d === 0 ? 'las series salieron al mismo ritmo medio.' : `las series fueron de media ${Math.abs(d)} s/km ${d > 0 ? 'más rápidas' : 'más lentas'} (mismo plan; el terreno y las condiciones no se han comprobado).` };
  }

  async function weekInput(athleteId, weekStart) {
    const ws = R.monday(weekStart);
    const weeks = await listCalendarWeeks(athleteId, ws, R.addDays(ws, 7));
    const week = weeks.find(w => w.week_start === ws && w.status === 'published');
    if (!week) throw bad('Esa semana no está publicada: no hay objetivo con el que comparar.', 409);
    const next = weeks.find(w => w.week_start === R.addDays(ws, 7) && w.status === 'published');
    const reflections = await store.reflections(athleteId, (week.workouts || []).map(w => w.id));
    if (reflections.__missing) delete reflections.__missing;
    // «¿Qué hemos trabajado?»: estímulos ya analizados, minutos medidos por zona y la semana anterior (descarga).
    const prevWeek = weeks.find(w => w.week_start === R.addDays(ws, -7)) || (await listCalendarWeeks(athleteId, R.addDays(ws, -7), R.addDays(ws, -7)).catch(() => [])).find(w => w.week_start === R.addDays(ws, -7));
    const prevMin = prevWeek ? (prevWeek.workouts || []).reduce((s2, w) => s2 + (Number(w.actual && w.actual.duration_min) || Number(w.manual_log && w.manual_log.actual_duration_min) || 0), 0) : null;
    const zones = await athleteZones(athleteId).catch(() => ({}));
    const acts = await rawActivities(athleteId, ws, R.addDays(ws, 6)).catch(() => []);
    return { athlete: await athleteOf(athleteId), week, unplanned: week.unplanned_activities || [], reflections, next_week_published: Boolean(next), today: localDate(), cutoff: stamp(),
      session_reports: await sessionStimuli(athleteId, (week.workouts || []).map(w => w.id)), zone_minutes: zoneMinutes(acts, zones), previous_week: prevMin ? { minutes: prevMin } : null, learning: await learningFor(athleteId, null).catch(() => ({})) };
  }

  // Cortes del modelo de campo al cierre de cada mes, sin datos posteriores a la fecha de corte.
  function formAt(activities, cutoff) {
    const f = FormMetrics.computeForm({ activities: activities.filter(a => String(a.activity_date).slice(0, 10) <= cutoff), profile: null, today: cutoff });
    if (!f.has_data) return { eff: null, est: null };
    const from = R.addDays(cutoff, -f.window_days + 1);
    const runs = (f.runs || []).filter(x => x.ok && x.date >= from && x.date <= cutoff).map(x => String(x.id));
    return {
      eff: f.easy_pace && f.easy_pace.pace_sec ? { date: cutoff, ref_hr: f.easy_pace.ref_hr, pace_s_km: f.easy_pace.pace_sec, window_from: from, window_to: cutoff, runs, method: 'form-metrics v2 · ritmo a pulso fijo' } : null,
      est: f.threshold && f.threshold.estimate && f.threshold.estimate.pace_sec ? { date: cutoff, pace_s_km: f.threshold.estimate.pace_sec, window_from: from, window_to: cutoff, runs, method: 'form-metrics v2 · Daniels 88 % VO2máx' } : null,
    };
  }
  async function monthInput(athleteId, month, discipline = 'run') {
    const m = R.monthBounds(month), p = R.monthBounds(R.prevMonth(month));
    const today = localDate();
    const cutoffM = m.end < today ? m.end : today;
    const all = await rawActivities(athleteId, R.addDays(p.end, -200), cutoffM);
    // Cada disciplina con lo suyo: el modelo de campo (eficiencia y umbral estimado) es de carrera en llano, así que
    // no entra en los informes de bicicleta ni de trail.
    const acts = all.filter(x => R.disciplineOf(x.sport, x.name) === discipline);
    const a = discipline === 'run' ? formAt(acts, p.end) : {}, b = discipline === 'run' ? formAt(acts, cutoffM) : {};
    const observations = await store.observations(athleteId).catch(error => { if (error.status === 503) return []; throw error; });
    const monthActs = acts.filter(x => { const d = R.activityLocalDate(x); return d >= m.start && d <= m.end; });
    // Sesiones publicadas del mes (semanas que empiezan o terminan dentro del mes; cada sesión por su fecha prevista).
    const weeks = await listCalendarWeeks(athleteId, R.monday(m.start), R.monday(m.end)).catch(() => []);
    const workouts = weeks.filter(w => w.status === 'published').flatMap(w => w.workouts || []).filter(w => { const d = String(w.workout_date).slice(0, 10); return d >= m.start && d <= m.end; });
    const reflections = workouts.length ? await store.reflections(athleteId, workouts.map(w => w.id)).catch(() => ({})) : {};
    if (reflections.__missing) delete reflections.__missing;
    const zonesM = await athleteZones(athleteId).catch(() => ({}));
    return { athlete: await athleteOf(athleteId), month, discipline, observations, workouts, reflections, today, session_reports: await sessionStimuli(athleteId, workouts.map(w => w.id)), zone_minutes: zoneMinutes(discipline === 'strength' ? [] : monthActs, zonesM), efficiency: [a.eff, b.eff].filter(Boolean), estimates: [a.est, b.est].filter(Boolean), activities_in_month: monthActs.length, activity_ids: monthActs.map(x => String(x.intervals_activity_id || x.id)).sort(), cutoff: stamp() };
  }

  async function blockInput(athleteId, blockId) {
    const { mesocycles } = await periodsFor(athleteId);
    const meso = (mesocycles || []).find(p => String(p.id) === String(blockId));
    if (!meso) throw bad('No hay un mesociclo con ese identificador. RunFlow no inventa bloques.', 404);
    const phase = { id: meso.id, name: meso.name, start_date: meso.start_date, end_date: meso.end_date, adaptation: meso.primary_adaptation || null, next_criteria: meso.success_criteria || null, adjusted: meso.adjusted_mid_block || false };
    const weeks = await listCalendarWeeks(athleteId, R.monday(phase.start_date), R.monday(phase.end_date));
    const today = localDate();
    const bal = weeks.filter(w => w.status === 'published').map(w => ({ week_start: w.week_start, type: w.week_type, ...R.weekBalance(w.workouts || [], { today }).compliance }));
    const acts = (await rawActivities(athleteId, phase.start_date, phase.end_date)).filter(x => ['run', 'trail'].includes(R.disciplineOf(x.sport, x.name)));
    const longest = list => list.reduce((mx, x) => Math.max(mx, Math.round((Number(x.duration_sec) || 0) / 60)), 0);
    const firstW = acts.filter(x => R.activityLocalDate(x) < R.addDays(phase.start_date, 7)), lastW = acts.filter(x => R.activityLocalDate(x) > R.addDays(phase.end_date, -7));
    const milestones = firstW.length && lastW.length ? [{ value: `${longest(firstW)} min`, label: 'carrera más larga al inicio' }, { value: `${longest(lastW)} min`, label: 'carrera más larga al final' }] : [];
    return { athlete: await athleteOf(athleteId), block: { id: phase.id, name: phase.name, start: phase.start_date, end: phase.end_date, primary_adaptation: phase.adaptation, success_criteria: phase.next_criteria || [], adjusted_mid_block: phase.adjusted }, weeks: bal, milestones, observations: await store.observations(athleteId).catch(() => []), cutoff: stamp() };
  }

  async function seasonInput(athleteId, seasonId) {
    const { seasons } = await periodsFor(athleteId);
    const s = (seasons || []).find(x => String(x.id) === String(seasonId));
    if (!s) throw bad('No hay una temporada con ese identificador.', 404);
    const j = await journey(athleteId).catch(() => ({}));
    const acts = await rawActivities(athleteId, s.start_date, s.end_date);
    const byMonth = {};
    for (const a of acts) {
      const d = R.disciplineOf(a.sport, a.name); if (!['run', 'trail'].includes(d)) continue;
      const k = R.activityLocalDate(a).slice(0, 7); byMonth[k] = Math.max(byMonth[k] || 0, Math.round((Number(a.duration_sec) || 0) / 60));
    }
    const months = Object.keys(byMonth).sort();
    const milestones = months.map(k => ({ when: R.monthLabel(k).replace(/^./, c => c.toUpperCase()), value: `${byMonth[k]} min`, label: 'carrera más larga', text: `Carrera más larga: ${byMonth[k]} min` }));
    const totals = {};
    for (const a of acts) { const d = R.disciplineOf(a.sport, a.name); totals[d] = (totals[d] || 0) + (Number(a.duration_sec) || 0) / 60; }
    const goals = [j.main_goal, ...(j.secondary_goals || [])].filter(Boolean).map(g => ({ name: g.name, priority: g.priority_code || g.priority || null, state: g.status === 'achieved' ? 'alcanzado' : 'evidencia_insuficiente' }));
    const ms = milestones.length >= 2 ? [{ ...milestones[0], label: 'seguidos al inicio' }, ...milestones.slice(1, -1), { ...milestones[milestones.length - 1], label: 'seguidos al final' }] : milestones;
    return { athlete: await athleteOf(athleteId), season: { id: s.id, name: s.name, start: s.start_date, end: s.end_date, headline: s.season_objective || s.objective || s.name }, milestones: ms, disciplines: Object.entries(totals).map(([d, m]) => ({ discipline: d, value: `${Math.round(m / 60)} h` })), goals, learnings: [], cutoff: stamp() };
  }

  async function buildFor(athleteId, type, ref) {
    if (type === 'session') return R.buildSessionReport(await sessionInput(athleteId, ref));
    if (type === 'week') return R.buildWeekReport(await weekInput(athleteId, validDate(ref.week_start) || localDate()));
    if (type === 'month') return R.buildMonthReport(await monthInput(athleteId, String(ref.month || '').slice(0, 7), ref.discipline || 'run'));
    if (type === 'block') return R.buildBlockReport(await blockInput(athleteId, ref.block_id));
    if (type === 'season') return R.buildSeasonReport(await seasonInput(athleteId, ref.season_id));
    throw bad('Tipo de informe no válido.');
  }

  // =====================================================================
  // Ciclo de vida
  // =====================================================================
  function rowFrom(report, revision, extra = {}) {
    const t = stamp();
    return {
      id: crypto.randomUUID(), athlete_id: report.athlete_id, report_key: report.key, type: report.type, discipline: report.discipline || null,
      period_start: report.period.start, period_end: report.period.end, tz: report.period.tz, revision,
      algorithm_version: report.algorithm_version, cutoff_at: report.cutoff_at, source_fingerprint: report.source_fingerprint,
      generation_status: report.generation_status || 'completo', review_status: 'draft', publication_status: 'unpublished',
      report, edits: null, edited_by: null, edited_at: null, discrepancies: [], supersedes_id: null, review_note: null,
      approved_by: null, approved_at: null, published_at: null, revoked_at: null, publish_error: null, created_at: t, updated_at: t, ...extra,
    };
  }
  async function saveDraft(report, actor) {
    return withLock(`${report.athlete_id}|${report.key}`, async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const rows = await store.byKey(report.athlete_id, report.key);
        const latest = rows[rows.length - 1] || null;
        try {
          if (!latest) { const row = await store.insert(rowFrom(report, 1)); await store.event(row, 'generated', actor); return { row, action: 'created' }; }
          const same = latest.source_fingerprint === report.source_fingerprint && latest.algorithm_version === report.algorithm_version;
          if (same) return { row: latest, action: 'unchanged' };
          if (['draft', 'returned'].includes(latest.review_status) && latest.publication_status !== 'published') {
            const discrepancies = [...(latest.discrepancies || [])];
            if (latest.edits) discrepancies.push({ at: stamp(), text: 'Han llegado datos nuevos después de tu edición. Revisa que el texto editado sigue coincidiendo con los datos.' });
            const row = await store.update(latest.id, { report, source_fingerprint: report.source_fingerprint, algorithm_version: report.algorithm_version, cutoff_at: report.cutoff_at, generation_status: report.generation_status, discrepancies, updated_at: stamp() });
            await store.event(row, 'regenerated', actor);
            return { row, action: 'updated' };
          }
          if (latest.review_status === 'discarded' && latest.publication_status !== 'published') return { row: latest, action: 'discarded_kept' };
          // Aprobado o publicado: nueva revisión para revisar; la publicada sigue intacta hasta que se publique la nueva.
          const carried = latest.edits ? [{ at: stamp(), text: 'Revisión nueva con datos posteriores. Se ha conservado tu texto editado de la revisión anterior: compruébalo.' }] : [{ at: stamp(), text: 'Revisión nueva con datos posteriores a la aprobación.' }];
          const row = await store.insert(rowFrom(report, latest.revision + 1, { supersedes_id: latest.id, edits: latest.edits, edited_by: latest.edited_by, edited_at: latest.edited_at, discrepancies: carried }));
          await store.event(row, 'new_revision', actor, { previous: latest.revision });
          return { row, action: 'new_revision' };
        } catch (error) {
          if (error && (error.code === '23505' || error.details?.code === '23505' || /duplicate key/i.test(error.message || ''))) continue; // otra petición ganó: se relee
          throw error;
        }
      }
      throw bad('No se pudo guardar el informe tras varios intentos.', 409);
    });
  }

  async function generate(athleteId, type, ref = {}, actor = 'sistema') {
    if (cfg().mode === 'off') throw bad('Los informes están desactivados (RUNFLOW_REPORTS=off).', 409, { disabled: true });
    if (!TYPES.includes(type)) throw bad('Tipo de informe no válido.');
    // Actividad del reloj ya enlazada a una sesión: el informe es el de la sesión (una sola clave, sin doble conteo).
    if (type === 'session' && !ref.workout_id && ref.activity_id) {
      const today = localDate();
      const hit = (await rawActivities(athleteId, R.addDays(today, -60), today)).find(a => String(a.intervals_activity_id) === String(ref.activity_id) || String(a.id) === String(ref.activity_id));
      if (hit && hit.workout_id) ref = { workout_id: hit.workout_id };
    }
    let report;
    try { report = await buildFor(athleteId, type, ref); }
    catch (error) {
      // Un fallo de lectura no borra ni interpreta null como cero: queda registrado y se puede reintentar.
      if (error.status && error.status < 500 && error.status !== 503) throw error;
      const key = R.reportKey(type, athleteId, refLabel(type, ref), type === 'month' ? (ref.discipline || 'run') : null);
      const rows = await store.byKey(athleteId, key).catch(() => []);
      const latest = rows[rows.length - 1];
      if (latest) { const row = await store.update(latest.id, { generation_error: error.message, updated_at: stamp() }).catch(() => latest); await store.event(row, 'generation_failed', actor, { error: error.message }).catch(() => {}); }
      throw bad(`No se pudo preparar el informe: ${error.message}. No se ha borrado nada; puedes reintentar.`, error.status === 503 ? 503 : 502, { retry: true, pending_migration: error.details?.pending_migration || false });
    }
    return saveDraft(report, actor);
  }
  const refLabel = (type, ref) => (type === 'session' ? (ref.workout_id ? `w:${ref.workout_id}` : `a:${ref.activity_id}`) : type === 'week' ? R.monday(ref.week_start) : type === 'month' ? String(ref.month).slice(0, 7) : type === 'block' ? ref.block_id : ref.season_id);

  const EDITABLE = ['headline', 'summary', 'idea'];
  async function edit(row, body, actor) {
    const edits = { ...(row.edits || {}) };
    for (const k of EDITABLE) if (Object.prototype.hasOwnProperty.call(body, k)) { const v = text(body[k], k === 'headline' ? 160 : 1200); if (v) edits[k] = v; else delete edits[k]; }
    if (row.publication_status === 'published') {
      // El texto publicado no se toca: se crea una revisión nueva con la edición, pendiente de aprobar.
      return withLock(`${row.athlete_id}|${row.report_key}`, async () => {
        const rows = await store.byKey(row.athlete_id, row.report_key);
        const next = await store.insert({ ...rowFrom(row.report, rows[rows.length - 1].revision + 1), supersedes_id: row.id, edits, edited_by: actor, edited_at: stamp() });
        await store.event(next, 'edited', actor, { fields: Object.keys(edits) });
        return next;
      });
    }
    if (row.review_status === 'discarded') throw bad('El informe está descartado.', 409);
    const saved = await store.update(row.id, { edits: Object.keys(edits).length ? edits : null, edited_by: actor, edited_at: stamp(), review_status: row.review_status === 'approved' ? 'draft' : row.review_status, updated_at: stamp() });
    await store.event(saved, 'edited', actor, { fields: Object.keys(edits) });
    return saved;
  }
  async function transition(row, action, actor, body = {}) {
    const t = stamp();
    if (action === 'approve') {
      if (!['draft', 'returned'].includes(row.review_status)) throw bad('Solo se aprueba un borrador.', 409);
      if (row.generation_status === 'fallido') throw bad('No se puede aprobar un informe sin datos.', 409);
      const s = await store.update(row.id, { review_status: 'approved', approved_by: actor, approved_at: t, updated_at: t }); await store.event(s, 'approved', actor); return s;
    }
    if (action === 'return') {
      if (!['draft', 'approved'].includes(row.review_status) || row.publication_status === 'published') throw bad('Solo se devuelve un borrador sin publicar.', 409);
      const s = await store.update(row.id, { review_status: 'returned', review_note: text(body.note, 600), approved_by: null, approved_at: null, updated_at: t }); await store.event(s, 'returned', actor, { note: text(body.note, 600) }); return s;
    }
    if (action === 'discard') {
      if (row.publication_status === 'published') throw bad('Retira la publicación antes de descartar.', 409);
      const s = await store.update(row.id, { review_status: 'discarded', updated_at: t }); await store.event(s, 'discarded', actor); return s;
    }
    if (action === 'publish') return publish(row, actor);
    if (action === 'revoke') {
      if (row.publication_status !== 'published') throw bad('Ese informe no está publicado.', 409);
      const s = await store.update(row.id, { publication_status: 'revoked', revoked_at: t, updated_at: t });
      await store.patchNotices({ fn: n => n.report_id === row.id, query: `report_id=eq.${enc(row.id)}` }, { withdrawn_at: t });
      await store.event(s, 'revoked', actor); return s;
    }
    throw bad('Acción no válida.');
  }
  function publishAllowed(athleteId, email) {
    const c = cfg();
    if (c.mode !== 'on' || !c.publish) return { ok: false, reason: c.mode === 'draft' ? 'Modo borrador: la publicación está desactivada (RUNFLOW_REPORTS=draft).' : 'La publicación está desactivada (RUNFLOW_REPORTS_PUBLISH).' };
    if (!c.pilot.length) return c.demo ? { ok: true } : { ok: false, reason: 'Nadie está en la lista de publicación (RUNFLOW_REPORTS_PILOT).' };
    const mine = [athleteId, email].filter(Boolean).map(x => String(x).toLowerCase());
    return mine.some(x => c.pilot.includes(x)) ? { ok: true } : { ok: false, reason: 'Este deportista no está en la lista de publicación (RUNFLOW_REPORTS_PILOT).' };
  }
  async function publish(row, actor) {
    if (row.review_status !== 'approved') throw bad('Aprueba el informe antes de publicarlo.', 409);
    if (row.publication_status === 'published') return row;
    const info = athleteInfo ? await athleteInfo(row.athlete_id).catch(() => ({})) : {};
    const allowed = publishAllowed(row.athlete_id, info.email);
    if (!allowed.ok) throw bad(allowed.reason, 409, { publish_disabled: true });
    const t = stamp();
    let saved = await store.update(row.id, { publication_status: 'published', published_at: row.published_at || t, publish_error: null, updated_at: t });
    // Aviso interno único. Si falla, la revisión queda como «failed» y se puede reintentar sin avisos duplicados.
    try {
      const { created } = await store.notice(saved);
      const older = (await store.byKey(row.athlete_id, row.report_key)).filter(r => r.id !== row.id && r.publication_status === 'published');
      for (const o of older) { await store.update(o.id, { publication_status: 'superseded', updated_at: t }); await store.patchNotices({ fn: n => n.report_id === o.id, query: `report_id=eq.${enc(o.id)}` }, { withdrawn_at: t }); }
      await store.event(saved, 'published', actor, { notice_created: created });
    } catch (error) {
      saved = await store.update(row.id, { publication_status: 'failed', publish_error: error.message, updated_at: stamp() });
      await store.event(saved, 'publish_failed', actor, { error: error.message }).catch(() => {});
      throw bad(`No se pudo crear el aviso: ${error.message}. La revisión se conserva; vuelve a intentarlo.`, 502, { retry: true });
    }
    return saved;
  }

  // =====================================================================
  // Vistas
  // =====================================================================
  function coachSummary(row) {
    const v = R.athleteView(row.report, row.edits, { id: row.id, revision: row.revision, published_at: row.published_at });
    return {
      id: row.id, athlete_id: row.athlete_id, type: row.type, discipline: row.discipline, period_start: row.period_start, period_end: row.period_end, revision: row.revision,
      generation_status: row.generation_status, review_status: row.review_status, publication_status: row.publication_status,
      headline: v.headline, summary: v.summary, pending_feelings: (row.report.coach_annex.pending_data || []).includes('Pendiente de sensaciones'),
      alerts: row.report.coach_annex.alerts || [], discrepancies: row.discrepancies || [], edited: Boolean(row.edits), updated_at: row.updated_at,
    };
  }
  async function coachDetail(row) {
    const rows = await store.byKey(row.athlete_id, row.report_key);
    return {
      ...coachSummary(row), report_key: row.report_key, algorithm_version: row.algorithm_version, cutoff_at: row.cutoff_at, tz: row.tz,
      evidence: row.report.evidence, missing: row.report.missing, coach_annex: row.report.coach_annex, threshold: row.report.threshold || null,
      athlete_preview: R.athleteView(row.report, row.edits, { id: row.id, revision: row.revision, published_at: row.published_at }),
      generated: { headline: row.report.athlete_view.headline, summary: row.report.athlete_view.summary, idea: row.report.athlete_view.idea },
      edits: row.edits, review_note: row.review_note, publish_error: row.publish_error, generation_error: row.generation_error || null,
      revisions: rows.map(r => ({ id: r.id, revision: r.revision, review_status: r.review_status, publication_status: r.publication_status, updated_at: r.updated_at })),
      events: (await store.events(row.report_key, row.athlete_id)).map(e => ({ event: e.event, actor: e.actor, at: e.created_at, detail: e.detail })),
      publish: publishAllowed(row.athlete_id, null),
    };
  }
  async function athleteReports(athleteId) {
    if (cfg().mode !== 'on') return { enabled: false, reports: [], notices: [] };
    const rows = await store.list({ fn: r => r.athlete_id === athleteId && r.publication_status === 'published', query: `athlete_id=eq.${enc(athleteId)}&publication_status=eq.published` });
    const reports = rows.map(r => R.athleteView(r.report, r.edits, { id: r.id, revision: r.revision, published_at: r.published_at }))
      .sort((a, b) => String(b.period.end).localeCompare(String(a.period.end)));
    const published = new Set(rows.map(r => r.id));
    const notices = (await store.notices(athleteId)).filter(n => !n.read_at && published.has(n.report_id)).map(n => ({ id: n.id, report_id: n.report_id, type: n.type, created_at: n.created_at }));
    return { enabled: true, reports, notices };
  }

  // =====================================================================
  // Disparadores: sincronización, valoración y cierres de periodo (solo si RUNFLOW_REPORTS no está en off)
  // =====================================================================
  async function onSessionData(athleteId, { workout_id = null, activity_id = null } = {}) {
    if (cfg().mode === 'off') return null;
    try { return await generate(athleteId, 'session', workout_id ? { workout_id } : { activity_id }, 'sistema'); }
    catch (error) { if (error.status !== 409 && error.status !== 404) console.warn(`[informes] sesión ${workout_id || activity_id}: ${error.message}`); return null; }
  }
  // Disciplinas con informe mensual propio: las que tienen actividad o una medición ese mes (carrera, trail, bici).
  // Cada una se cierra por separado: los rodajes de carrera no entran en el informe de bici ni en el de trail.
  async function monthDisciplines(athleteId, month) {
    const m = R.monthBounds(month);
    const acts = await rawActivities(athleteId, m.start, m.end).catch(() => []);
    const obs = await store.observations(athleteId).catch(() => []);
    const set = new Set();
    for (const a of acts) { const d = R.disciplineOf(a.sport, a.name); if (['run', 'trail', 'ride'].includes(d)) set.add(d); }
    for (const o of obs) if (['run', 'trail', 'ride'].includes(o.discipline) && String(o.effective_date).slice(0, 10) >= m.start && String(o.effective_date).slice(0, 10) <= m.end) set.add(o.discipline);
    return ['run', 'trail', 'ride'].filter(d => set.has(d));
  }
  // Cierres de periodo: semana anterior, mes anterior por disciplina, mesociclos y temporadas terminados en los últimos
  // 35 días. Idempotente (misma clave y huella = «unchanged»); los datos tardíos actualizan el borrador o abren una
  // revisión nueva si ya estaba aprobado. Nunca publica.
  async function closePeriods(athleteId, today = localDate(), actor = 'sistema') {
    if (cfg().mode === 'off') return [];
    const out = [];
    const tryGen = async (type, ref) => { try { out.push({ type, ref, ...(await generate(athleteId, type, ref, actor)) }); } catch (error) { out.push({ type, ref, error: error.message, status: error.status || 500 }); } };
    await tryGen('week', { week_start: R.addDays(R.monday(today), -7) });
    const lastMonth = R.prevMonth(today.slice(0, 7));
    for (const discipline of await monthDisciplines(athleteId, lastMonth)) await tryGen('month', { month: lastMonth, discipline });
    const periods = await periodsFor(athleteId).catch(() => ({ seasons: [], mesocycles: [] }));
    for (const p of periods.mesocycles || []) if (p.end_date < today && p.end_date >= R.addDays(today, -35)) await tryGen('block', { block_id: p.id });
    for (const x of periods.seasons || []) if (x.end_date < today && x.end_date >= R.addDays(today, -35)) await tryGen('season', { season_id: x.id });
    // 409/404 (semana sin publicar, periodo inexistente) no son fallos que reintentar.
    return out.map(x => ({ type: x.type, ref: x.ref, action: x.action || null, id: x.row ? x.row.id : null, error: x.error || null, retry: Boolean(x.error) && ![404, 409].includes(x.status) }));
  }

  // Cierre programado (RUNFLOW_REPORTS_SCHEDULE=on; apagado por defecto en producción y en demostración). No hay otro
  // programador de informes: el servidor llama a tick() cada 30 minutos, como el refresco diario de rendimiento. Una
  // pasada al día a partir de la hora indicada; si algo falla, se reintenta en la siguiente pasada sin duplicar.
  const schedule = { lastDone: null, running: null, lastRun: null };
  const scheduleOn = () => String(env.RUNFLOW_REPORTS_SCHEDULE || 'off').toLowerCase() === 'on';
  async function scheduledClose({ today = localDate(), actor = 'cierre-programado' } = {}) {
    if (cfg().mode === 'off') return { skipped: 'RUNFLOW_REPORTS=off', results: [] };
    if (schedule.running) return schedule.running; // dos disparos a la vez comparten la misma pasada
    schedule.running = (async () => {
      const ids = ctx.allAthleteIds ? await ctx.allAthleteIds() : [];
      const results = [];
      for (const id of ids) for (const r of await closePeriods(id, today, actor)) results.push({ athlete_id: id, ...r });
      const retry = results.filter(r => r.retry);
      if (!retry.length) schedule.lastDone = today;
      schedule.lastRun = { today, at: stamp(), created: results.filter(r => r.action === 'created').length, updated: results.filter(r => ['updated', 'new_revision'].includes(r.action)).length, unchanged: results.filter(r => r.action === 'unchanged').length, failed: retry.length };
      return { today, results, retry: retry.length };
    })();
    try { return await schedule.running; } finally { schedule.running = null; }
  }
  async function tick(hour = null) {
    if (!scheduleOn() || cfg().mode === 'off') return null;
    const today = localDate();
    const h = hour === null ? Number((ctx.localHour ? ctx.localHour() : new Date().getHours())) : hour;
    if (schedule.lastDone === today || h < Number(env.RUNFLOW_REPORTS_SCHEDULE_HOUR || 4)) return null;
    return scheduledClose({ today });
  }

  // Historial mensual navegable (3, 6 o 12 meses) con los cierres PUBLICADOS de un atleta, disciplina y serie.
  async function monthHistory(athleteId, { discipline = 'run', series = 'LT2', months = 6, until = null } = {}) {
    const rows = await store.list({ fn: r => r.athlete_id === athleteId && r.type === 'month' && r.publication_status === 'published', query: `athlete_id=eq.${enc(athleteId)}&type=eq.month&publication_status=eq.published` });
    return R.monthHistory(rows.map(r => ({ period_start: r.period_start, discipline: r.discipline, revision: r.revision, report: r.report, published_at: r.published_at })), { discipline, series, months: Number(months), until: until || R.prevMonth(localDate().slice(0, 7)) });
  }
  const historyQuery = url => ({ discipline: ['run', 'trail', 'ride'].includes(url.searchParams.get('discipline')) ? url.searchParams.get('discipline') : 'run', series: text(url.searchParams.get('series'), 30) || 'LT2', months: [3, 6, 12].includes(Number(url.searchParams.get('months'))) ? Number(url.searchParams.get('months')) : 6 });

  // =====================================================================
  // Rutas
  // =====================================================================
  const actorOf = session => session?.user?.email || session?.user?.id || 'entrenador';
  async function coachRow(session, id) {
    const row = await store.byId(id);
    if (!row) throw bad('Informe no encontrado.', 404);
    await ensureCoachAccess(session, row.athlete_id); // verificación en el servidor, siempre
    return row;
  }
  async function handleCoach(session, pathname, method, url, readJson, req) {
    const off = cfg().mode === 'off';
    if (pathname === '/api/coach/reports/config' && method === 'GET') return { status: 200, body: { ...cfg(), pilot: cfg().pilot.length } };
    if (off) throw bad('Los informes están desactivados (RUNFLOW_REPORTS=off). Los datos guardados se conservan.', 404, { disabled: true });
    if (pathname === '/api/coach/reports' && method === 'GET') {
      const athleteId = text(url.searchParams.get('athlete_id'), 80);
      const status = url.searchParams.get('status') || 'pending';
      let ids;
      if (athleteId) { await ensureCoachAccess(session, athleteId); ids = [athleteId]; } else ids = await coachAthleteIds(session);
      if (!ids.length) return { status: 200, body: { reports: [] } };
      const pending = r => ['draft', 'returned'].includes(r.review_status) || (r.review_status === 'approved' && r.publication_status !== 'published') || r.publication_status === 'failed';
      const rows = await store.list({ fn: r => ids.includes(r.athlete_id) && (status === 'all' || pending(r)), query: `athlete_id=in.(${ids.map(enc).join(',')})${status === 'all' ? '' : '&or=(review_status.in.(draft,returned),and(review_status.eq.approved,publication_status.neq.published),publication_status.eq.failed)'}` });
      return { status: 200, body: { reports: rows.map(coachSummary) } };
    }
    if (pathname === '/api/coach/reports/generate' && method === 'POST') {
      const body = await readJson(req);
      const athleteId = text(body.athlete_id, 80); if (!athleteId) throw bad('Falta el deportista.');
      await ensureCoachAccess(session, athleteId);
      const { row, action } = await generate(athleteId, String(body.type || ''), body.ref || {}, actorOf(session));
      return { status: 200, body: { action, report: await coachDetail(row) } };
    }
    if (pathname === '/api/coach/reports/close-periods' && method === 'POST') {
      const body = await readJson(req);
      const athleteId = text(body.athlete_id, 80); if (!athleteId) throw bad('Falta el deportista.');
      await ensureCoachAccess(session, athleteId);
      return { status: 200, body: { results: await closePeriods(athleteId, validDate(body.today) || localDate(), actorOf(session)) } };
    }
    const one = pathname.match(/^\/api\/coach\/reports\/([^/]+)$/);
    if (one && method === 'GET') return { status: 200, body: { report: await coachDetail(await coachRow(session, decodeURIComponent(one[1]))) } };
    const act = pathname.match(/^\/api\/coach\/reports\/([^/]+)\/(edit|approve|return|discard|publish|revoke)$/);
    if (act && method === 'POST') {
      const row = await coachRow(session, decodeURIComponent(act[1]));
      const body = await readJson(req).catch(() => ({}));
      const saved = act[2] === 'edit' ? await edit(row, body || {}, actorOf(session)) : await transition(row, act[2], actorOf(session), body || {});
      return { status: 200, body: { report: await coachDetail(saved) } };
    }
    const hist = pathname.match(/^\/api\/coach\/athletes\/([^/]+)\/report-history$/);
    if (hist && method === 'GET') {
      const athleteId = decodeURIComponent(hist[1]);
      await ensureCoachAccess(session, athleteId);
      return { status: 200, body: await monthHistory(athleteId, historyQuery(url)) };
    }
    const obs = pathname.match(/^\/api\/coach\/athletes\/([^/]+)\/threshold-observations$/);
    if (obs) {
      const athleteId = decodeURIComponent(obs[1]);
      await ensureCoachAccess(session, athleteId);
      if (method === 'GET') return { status: 200, body: { observations: await store.observations(athleteId), indicators: R.INDICATORS } };
      if (method === 'POST') return { status: 201, body: { observation: await addObservation(athleteId, await readJson(req), actorOf(session)) } };
    }
    const obsAct = pathname.match(/^\/api\/coach\/athletes\/([^/]+)\/threshold-observations\/([^/]+)\/(accept|reject)$/);
    if (obsAct && method === 'POST') {
      const athleteId = decodeURIComponent(obsAct[1]);
      await ensureCoachAccess(session, athleteId);
      const saved = obsAct[3] === 'accept' ? await acceptObservation(athleteId, decodeURIComponent(obsAct[2]), actorOf(session)) : await rejectObservation(athleteId, decodeURIComponent(obsAct[2]));
      return { status: 200, body: { observation: saved } };
    }
    return undefined;
  }
  async function handleAthlete(session, pathname, method, url, readJson, req) {
    const id = session.athlete_id;
    if (!id) throw bad('Tu usuario todavía no está vinculado a una ficha de deportista.', 409);
    if (pathname === '/api/athlete/reports' && method === 'GET') return { status: 200, body: await athleteReports(id) };
    if (pathname === '/api/athlete/reports/history' && method === 'GET') {
      if (cfg().mode !== 'on') return { status: 200, body: { enabled: false, points: [] } };
      return { status: 200, body: { enabled: true, ...(await monthHistory(id, historyQuery(url))) } };
    }
    const one = pathname.match(/^\/api\/athlete\/reports\/([^/]+)$/);
    if (one && method === 'GET') {
      if (cfg().mode !== 'on') throw bad('Informe no disponible.', 404);
      const row = await store.byId(decodeURIComponent(one[1]));
      // Solo su propio informe y solo publicado. Un borrador del entrenador nunca llega al cliente del atleta.
      if (!row || row.athlete_id !== id || row.publication_status !== 'published') throw bad('Informe no disponible.', 404);
      return { status: 200, body: { report: R.athleteView(row.report, row.edits, { id: row.id, revision: row.revision, published_at: row.published_at }) } };
    }
    if (pathname === '/api/athlete/report-notices/read' && method === 'POST') {
      const body = await readJson(req);
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(x => text(x, 80)).filter(Boolean).slice(0, 50);
      if (ids.length) await store.patchNotices({ fn: n => n.athlete_id === id && ids.includes(n.id), query: `athlete_id=eq.${enc(id)}&id=in.(${ids.map(enc).join(',')})` }, { read_at: stamp() });
      return { status: 200, body: { ok: true } };
    }
    return undefined;
  }

  return { handleCoach, handleAthlete, generate, edit, transition, publish, closePeriods, monthDisciplines, scheduledClose, tick, schedule, monthHistory, onSessionData, athleteReports, coachDetail, coachSummary, addObservation, acceptObservation, rejectObservation, store, config: cfg, publishAllowed, sessionInput, monthInput, weekInput, buildFor };
}

module.exports = { createTrainingReports, reportsConfig, pendingMigration, REFLECTION_COLUMNS };
