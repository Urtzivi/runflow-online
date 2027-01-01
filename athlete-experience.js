'use strict';
// RunFlow Athlete · experiencia móvil (enero 2027). Rutas del atleta autenticado, solo para sus propios datos:
//   GET  /api/athlete/journey                 objetivo, temporada, fases (mesociclos) y semana actual (solo lectura)
//   GET  /api/athlete/session-reflection      ?workout_id= | ?activity_id=   reflexión ampliada de una sesión
//                                             ?workout_ids=a,b,c                   varias (cumplimiento semanal)
//   POST /api/athlete/session-reflection      piernas, foco de fuerza, plan seguido, dosis y nota privada
//   GET  /api/athlete/wellness                ?date=   bienestar de la mañana (anexo A, 1 favorable · 5 desfavorable)
//   POST /api/athlete/wellness
//   GET  /api/athlete/lessons                 progreso de Aprender por usuario
//   POST /api/athlete/lessons
// Persistencia en tablas nuevas (docs/migrations/2027-01-01-athlete-experience.sql). Si la migración aún no se ha
// aplicado, las rutas responden 503 con pending_migration: true y la app muestra ese estado; nunca se esconden
// estos campos en comentarios ni se usan credenciales del asistente.
// La nota privada (private_note) solo se devuelve aquí, al propio atleta: ninguna ruta del Coach lee estas tablas.
const crypto = require('crypto');

const MISSING = new Set(['PGRST205', 'PGRST204', '42P01', '42703']);
const pendingMigration = error => Boolean(error && (MISSING.has(error.details?.code) || /schema cache|does not exist|Could not find the table/i.test(String(error.message || ''))));
const scale = (v, lo, hi) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const validDate = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
const text = (v, max) => { const s = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim(); return s ? s.slice(0, max) : null; };
const STRENGTH_FOCUS = ['sentadilla', 'bisagra', 'saltos', 'cargas_pesadas', 'circuito', 'cerca_del_fallo', 'tren_superior', 'core', 'movilidad'];

function createAthleteExperience(ctx) {
  const { DEMO_MODE, getDemo, saveDemo, prodRows, localDate, WorkoutFacts } = ctx;
  const demoList = key => { const d = getDemo(); if (!Array.isArray(d[key])) d[key] = []; return d[key]; };
  const unavailable = error => Object.assign(new Error('Esta parte todavía no se puede guardar: falta activar la base de datos nueva (migración pendiente).'), { status: 503, details: { pending_migration: true, reason: error?.message || null } });
  async function guarded(fn) {
    try { return await fn(); } catch (error) { if (pendingMigration(error)) throw unavailable(error); throw error; }
  }

  // ---------- Reflexión ampliada de una sesión ----------
  function reflectionKey(body) {
    const workoutId = text(body.workout_id, 80);
    const activityId = text(body.activity_id, 120);
    if (!workoutId && !activityId) throw Object.assign(new Error('Falta la sesión o la actividad.'), { status: 400 });
    return { workout_id: workoutId, activity_id: workoutId ? null : activityId, ref_key: workoutId ? `w:${workoutId}` : `a:${activityId}` };
  }
  // Campos de la reflexión. Regla de edición (revisión PR 203): un campo que no viene en la petición conserva su valor
  // guardado; null explícito lo borra; «sin respuesta» nunca se convierte en 0.
  const REFLECTION_FIELDS = ['legs_load', 'strength_focus', 'plan_variant', 'instruction_followed', 'planned_reps', 'done_reps', 'private_note'];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  function cleanField(k, v) {
    if (k === 'legs_load') return scale(v, 1, 5); // 1 exigencia mínima · 5 máxima (después de entrenar)
    if (k === 'strength_focus') { const f = Array.isArray(v) ? [...new Set(v.filter(x => STRENGTH_FOCUS.includes(x)))] : null; return f && f.length ? f : null; }
    if (k === 'plan_variant') return ['A', 'B', 'C', 'stop'].includes(v) ? v : null;
    if (k === 'instruction_followed') return typeof v === 'boolean' ? v : null;
    if (k === 'planned_reps') return scale(v, 1, 200);
    if (k === 'done_reps') return scale(v, 0, 200);
    if (k === 'private_note') return text(v, 2000);
    return null;
  }
  function cleanReflection(body, athleteId, key, existing = null) {
    const row = { athlete_id: athleteId, ...key };
    for (const k of REFLECTION_FIELDS) row[k] = has(body, k) || !existing ? cleanField(k, body[k]) : (existing[k] ?? null);
    row.dose_pct = row.planned_reps && row.done_reps !== null ? Math.round(Math.min(1, row.done_reps / row.planned_reps) * 100) : null;
    row.updated_at = new Date().toISOString();
    return row;
  }
  async function getReflection(athleteId, query) {
    const key = reflectionKey(query);
    if (DEMO_MODE) return demoList('session_reflections').find(r => r.athlete_id === athleteId && r.ref_key === key.ref_key) || null;
    return guarded(async () => (await prodRows('athlete_session_reflections', `athlete_id=eq.${encodeURIComponent(athleteId)}&ref_key=eq.${encodeURIComponent(key.ref_key)}&select=*&limit=1`))[0] || null);
  }
  // Varias sesiones a la vez (cumplimiento semanal): { workout_id: reflexión }.
  async function listReflections(athleteId, idsText) {
    const ids = [...new Set(String(idsText || '').split(',').map(x => text(x, 80)).filter(Boolean))].slice(0, 40);
    if (!ids.length) return {};
    const keys = ids.map(id => `w:${id}`);
    const rows = DEMO_MODE
      ? demoList('session_reflections').filter(r => r.athlete_id === athleteId && keys.includes(r.ref_key))
      : await guarded(() => prodRows('athlete_session_reflections', `athlete_id=eq.${encodeURIComponent(athleteId)}&ref_key=in.(${keys.map(k => `"${k.replace(/"/g, '')}"`).map(encodeURIComponent).join(',')})&select=*`));
    return Object.fromEntries(rows.map(r => [r.workout_id, r]));
  }
  // Lo que ve el entrenador: todo menos la nota privada (que solo vuelve al propio atleta por su ruta).
  const FOR_COACH = ['workout_id', 'activity_id', 'legs_load', 'strength_focus', 'plan_variant', 'instruction_followed', 'planned_reps', 'done_reps', 'dose_pct', 'updated_at'];
  const coachView = row => (row ? Object.fromEntries(FOR_COACH.map(k => [k, row[k] ?? null])) : null);
  async function coachReflections(athleteId, idsText) {
    const map = await listReflections(athleteId, idsText);
    return Object.fromEntries(Object.entries(map).map(([k, v]) => [k, coachView(v)]));
  }
  async function saveReflection(athleteId, body) {
    const key = reflectionKey(body);
    if (!REFLECTION_FIELDS.some(k => has(body, k))) throw Object.assign(new Error('No hay nada que guardar.'), { status: 400 });
    const existing = await getReflection(athleteId, key);
    const row = cleanReflection(body, athleteId, key, existing);
    if (DEMO_MODE) {
      const list = demoList('session_reflections');
      const i = list.findIndex(r => r.athlete_id === athleteId && r.ref_key === key.ref_key);
      const saved = i >= 0 ? { ...list[i], ...row } : { id: crypto.randomUUID(), created_at: row.updated_at, ...row };
      if (i >= 0) list[i] = saved; else list.push(saved);
      saveDemo();
      return saved;
    }
    // Una fila por sesión (índice único athlete_id + ref_key): guardar dos veces actualiza, no duplica.
    return guarded(async () => (await prodRows('athlete_session_reflections', 'on_conflict=athlete_id,ref_key', { method: 'POST', body: row, prefer: 'resolution=merge-duplicates,return=representation' }))[0] || row);
  }

  // ---------- Bienestar de la mañana ----------
  async function getWellness(athleteId, date) {
    const day = validDate(date) || localDate();
    if (DEMO_MODE) return demoList('wellness').find(r => r.athlete_id === athleteId && r.date === day) || null;
    return guarded(async () => (await prodRows('athlete_wellness', `athlete_id=eq.${encodeURIComponent(athleteId)}&date=eq.${day}&select=*&limit=1`))[0] || null);
  }
  async function saveWellness(athleteId, body) {
    const row = {
      athlete_id: athleteId, date: validDate(body.date) || localDate(),
      sleep: scale(body.sleep, 1, 5), energy: scale(body.energy, 1, 5), legs: scale(body.legs, 1, 5),
      stress: scale(body.stress, 1, 5), motivation: scale(body.motivation, 1, 5),
      updated_at: new Date().toISOString(),
    };
    if (['sleep', 'energy', 'legs', 'stress', 'motivation'].every(k => row[k] === null)) throw Object.assign(new Error('No hay ninguna respuesta que guardar.'), { status: 400 });
    if (DEMO_MODE) {
      const list = demoList('wellness');
      const i = list.findIndex(r => r.athlete_id === athleteId && r.date === row.date);
      // Una respuesta omitida no borra otra anterior del mismo día.
      const merged = i >= 0 ? { ...list[i], ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null)) } : { id: crypto.randomUUID(), ...row };
      if (i >= 0) list[i] = merged; else list.push(merged);
      saveDemo();
      return merged;
    }
    const existing = await getWellness(athleteId, row.date);
    const merged = existing ? { ...existing, ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null)) } : row;
    delete merged.id; delete merged.created_at;
    return guarded(async () => (await prodRows('athlete_wellness', 'on_conflict=athlete_id,date', { method: 'POST', body: merged, prefer: 'resolution=merge-duplicates,return=representation' }))[0] || merged);
  }

  // ---------- Aprender ----------
  async function getLessons(athleteId) {
    if (DEMO_MODE) return demoList('lesson_progress').filter(r => r.athlete_id === athleteId);
    return guarded(() => prodRows('athlete_lesson_progress', `athlete_id=eq.${encodeURIComponent(athleteId)}&select=lesson_id,status,attempts,last_choice,last_correct,updated_at`));
  }
  async function saveLesson(athleteId, body) {
    const lessonId = text(body.lesson_id, 80);
    if (!lessonId || !/^[a-z0-9_-]+$/.test(lessonId)) throw Object.assign(new Error('Lección no válida.'), { status: 400 });
    const choice = scale(body.choice, 0, 9);
    const correct = typeof body.correct === 'boolean' ? body.correct : null;
    if (choice === null || correct === null) throw Object.assign(new Error('Falta la respuesta.'), { status: 400 });
    const list = DEMO_MODE ? demoList('lesson_progress') : null;
    const prev = DEMO_MODE ? list.find(r => r.athlete_id === athleteId && r.lesson_id === lessonId) : (await getLessons(athleteId)).find(r => r.lesson_id === lessonId);
    const row = {
      athlete_id: athleteId, lesson_id: lessonId,
      status: correct || prev?.status === 'done' ? 'done' : 'review',
      attempts: (prev?.attempts || 0) + 1, last_choice: choice, last_correct: correct,
      updated_at: new Date().toISOString(),
    };
    if (DEMO_MODE) {
      const i = list.findIndex(r => r.athlete_id === athleteId && r.lesson_id === lessonId);
      if (i >= 0) list[i] = row; else list.push(row);
      saveDemo();
      return row;
    }
    return guarded(async () => (await prodRows('athlete_lesson_progress', 'on_conflict=athlete_id,lesson_id', { method: 'POST', body: row, prefer: 'resolution=merge-duplicates,return=representation' }))[0] || row);
  }

  // ---------- Mi camino (solo lectura) ----------
  async function journey(athleteId) {
    const today = localDate();
    const safe = async (label, fn) => { try { return await fn(); } catch (error) { console.error(`[athlete-journey] ${label}: ${error.message}`); return []; } };
    let seasons, macros, mesos, goals;
    if (DEMO_MODE) {
      const a = (getDemo().athletes || []).find(x => x.id === athleteId) || {};
      seasons = a.seasons || []; macros = a.macrocycles || []; mesos = a.mesocycles || []; goals = (a.goals || []).filter(g => (g.status || 'active') === 'active');
    } else {
      [seasons, goals] = await Promise.all([
        safe('temporadas', () => prodRows('seasons', `athlete_id=eq.${encodeURIComponent(athleteId)}&select=id,name,start_date,end_date,status,season_objective&order=start_date.desc`)),
        safe('objetivos', () => prodRows('goals', `athlete_id=eq.${encodeURIComponent(athleteId)}&status=eq.active&select=*&order=goal_date.asc`)),
      ]);
      const season = seasons.find(s => s.start_date <= today && s.end_date >= today) || seasons.find(s => s.start_date > today) || null;
      macros = season ? await safe('macrociclos', () => prodRows('macrocycles', `athlete_id=eq.${encodeURIComponent(athleteId)}&season_id=eq.${encodeURIComponent(season.id)}&select=id,name,start_date,end_date,goal_id,primary_objective,status&order=start_date.asc`)) : [];
      mesos = macros.length ? await safe('mesociclos', () => prodRows('mesocycles', `macrocycle_id=in.(${macros.map(m => encodeURIComponent(m.id)).join(',')})&select=id,macrocycle_id,name,start_date,end_date,duration_weeks,primary_adaptation,success_criteria&order=start_date.asc`)) : [];
    }
    const season = seasons.find(s => s.start_date <= today && s.end_date >= today) || seasons.find(s => s.start_date > today) || null;
    const seasonMacros = season ? macros.filter(m => !m.season_id || m.season_id === season.id) : [];
    const macroIds = new Set(seasonMacros.map(m => m.id));
    const phases = mesos.filter(m => macroIds.has(m.macrocycle_id)).sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
      .map(m => ({ id: m.id, name: m.name, start_date: m.start_date, end_date: m.end_date, weeks: m.duration_weeks || null, adaptation: m.primary_adaptation || null, next_criteria: m.success_criteria || null, current: m.start_date <= today && m.end_date >= today }));
    const weekIndex = season ? Math.floor((new Date(`${today}T12:00:00Z`) - new Date(`${season.start_date}T12:00:00Z`)) / (7 * 86400000)) + 1 : null;
    const totalWeeks = season ? Math.ceil((new Date(`${season.end_date}T12:00:00Z`) - new Date(`${season.start_date}T12:00:00Z`) + 86400000) / (7 * 86400000)) : null;
    const upcoming = goals.filter(g => g.goal_date && g.goal_date >= today).sort((a, b) => String(a.goal_date).localeCompare(String(b.goal_date)));
    const main = upcoming.find(g => ['A', 'Principal'].includes(g.priority_code || g.priority)) || upcoming[0] || null;
    return {
      today,
      season: season ? { id: season.id, name: season.name, start_date: season.start_date, end_date: season.end_date, objective: season.season_objective || null, week_index: weekIndex > 0 ? weekIndex : null, total_weeks: totalWeeks } : null,
      phases,
      current_phase: phases.find(p => p.current) || null,
      next_phase: phases.find(p => p.start_date > today) || null,
      main_goal: main,
      secondary_goals: upcoming.filter(g => g !== main).slice(0, 5),
    };
  }

  // Hechos de decisión de cada sesión (hora, RPE objetivo, opcional, participación, clase dirigida) con la misma
  // lectura que el verificador. Campo añadido; no cambia ninguno existente.
  function decorateWorkouts(workouts) {
    return (workouts || []).map(w => {
      try { return { ...w, facts: { ...WorkoutFacts.decisionFields(w), guided_class: WorkoutFacts.guidedClassKind(w) } }; }
      catch { return w; }
    });
  }

  async function handle(session, pathname, method, url, readJson, req) {
    if (!pathname.startsWith('/api/athlete/')) return undefined;
    const routes = ['/api/athlete/journey', '/api/athlete/session-reflection', '/api/athlete/wellness', '/api/athlete/lessons'];
    if (!routes.includes(pathname)) return undefined;
    const id = session.athlete_id;
    if (!id) throw Object.assign(new Error('Tu usuario todavía no está vinculado a una ficha de deportista.'), { status: 409 });
    const q = Object.fromEntries(url.searchParams.entries());
    if (pathname === '/api/athlete/journey' && method === 'GET') return { status: 200, body: await journey(id) };
    if (pathname === '/api/athlete/session-reflection' && method === 'GET' && q.workout_ids !== undefined) return { status: 200, body: { reflections: await listReflections(id, q.workout_ids) } };
    if (pathname === '/api/athlete/session-reflection' && method === 'GET') return { status: 200, body: { reflection: await getReflection(id, q) } };
    if (pathname === '/api/athlete/session-reflection' && method === 'POST') return { status: 200, body: { reflection: await saveReflection(id, await readJson(req)) } };
    if (pathname === '/api/athlete/wellness' && method === 'GET') return { status: 200, body: { wellness: await getWellness(id, q.date) } };
    if (pathname === '/api/athlete/wellness' && method === 'POST') return { status: 200, body: { wellness: await saveWellness(id, await readJson(req)) } };
    if (pathname === '/api/athlete/lessons' && method === 'GET') return { status: 200, body: { progress: await getLessons(id) } };
    if (pathname === '/api/athlete/lessons' && method === 'POST') return { status: 200, body: { progress: await saveLesson(id, await readJson(req)) } };
    throw Object.assign(new Error('Método no permitido.'), { status: 405 });
  }

  return { handle, decorateWorkouts, journey, saveReflection, getReflection, listReflections, coachReflections, coachView, saveWellness, getWellness, saveLesson, getLessons, pendingMigration, STRENGTH_FOCUS };
}

module.exports = { createAthleteExperience, pendingMigration, STRENGTH_FOCUS };
