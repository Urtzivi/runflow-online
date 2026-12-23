'use strict';

// Agente Prepartido: lee (solo lectura) los partidos de un futbolista desde su
// programa de fútbol, con lo que tiene el día antes y el mismo día, para que el
// asistente compruebe que la hora del partido está metida y prepare las comidas.
const Schedule = require('./public/js/football-schedule.js');

const PROGRAM_CATEGORY = '__runflow_football_program__';
const DAYS_ES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : null; }
function clampDays(value) { const n = Number(value); return Number.isFinite(n) ? Math.min(28, Math.max(1, Math.round(n))) : 10; }

function dayItems(days, date) {
  const day = days.find(d => d.date === date);
  return (day?.items || []).filter(i => i.kind !== 'rest').map(i => ({
    tipo: Schedule.KIND_LABEL[i.kind] || i.kind, titulo: i.title, hora: i.time || null, duracion_min: i.duration_min || null,
  }));
}

// program: template_data del programa de fútbol (o null). today: YYYY-MM-DD en Madrid.
function matchesFromProgram(program, today, daysAhead) {
  const to = Schedule.addDays(today, clampDays(daysAhead) - 1);
  if (!program) return { tiene_programa_futbol: false, desde: today, hasta: to, partidos: [], proximo_partido: null };
  const days = Schedule.resolvePlan(program, Schedule.addDays(today, -1), Schedule.addDays(to, 1));
  const partidos = Schedule.sanitizeSchedule(program.schedule).events
    .filter(e => e.kind === 'match' && e.date >= today && e.date <= to)
    .map(e => ({
      fecha: e.date, dia: DAYS_ES[Schedule.dayIndex(e.date)], dias_hasta: Schedule.daysBetween(today, e.date),
      hora: e.time || null, hora_metida: Boolean(e.time), duracion_min: e.duration_min || 70,
      rival: e.rival || null, en_casa: e.home !== false, importancia: Schedule.IMPORTANCE[e.importance] || null,
      lugar: e.place || null, nota: e.note || null,
      dia_anterior: dayItems(days, Schedule.addDays(e.date, -1)),
      mismo_dia: dayItems(days, e.date).filter(i => i.tipo !== Schedule.KIND_LABEL.match),
    }));
  return { tiene_programa_futbol: true, desde: today, hasta: to, partidos, proximo_partido: partidos[0] || null };
}

async function footballMatches(sb, athleteId, args, today) {
  const from = validDate(args?.from) || today;
  const found = await sb('workout_templates', `athlete_id=eq.${encodeURIComponent(athleteId)}&category=eq.${encodeURIComponent(PROGRAM_CATEGORY)}&select=template_data,updated_at&order=updated_at.desc&limit=1`);
  return { hoy: today, ...matchesFromProgram(found[0]?.template_data || null, from, args?.days) };
}

// ---------- valoraciones de fútbol (lo que el futbolista escribe después) ----------
const LOG_PREFIX = 'RF_FOOTBALL|';
const FEEDBACK_KINDS = ['match', 'football_training', 'strength', 'wellbeing'];
const RESULT_ES = { win: 'ganado', draw: 'empate', loss: 'perdido' };
const ROLE_ES = { starter: 'titular', sub: 'suplente' };
function parseLogMeta(comment) {
  const text = String(comment || '');
  if (!text.startsWith(LOG_PREFIX)) return null;
  try { return JSON.parse(text.slice(LOG_PREFIX.length)); } catch { return null; }
}
function madridDate(value) {
  const d = new Date(value || Date.now());
  return Number.isNaN(d.getTime()) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
const keep = obj => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && v !== ''));
function matchDetail(m) {
  if (!m || typeof m !== 'object') return null;
  const preguntas = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`q${i + 1}`, m[`q${i + 1}`]]).filter(([, v]) => v));
  return keep({
    resultado: RESULT_ES[m.result] || null, goles_a_favor: m.goals_for, goles_en_contra: m.goals_against,
    rol: ROLE_ES[m.role] || null, posicion: m.position, nota_que_se_pone: m.rating,
    tecnica: m.technique, decisiones: m.decisions, defensa: m.defense, confianza: m.confidence, disfrute: m.enjoyment,
    goles: m.goals, asistencias: m.assists, lo_mejor: m.best, a_mejorar: m.improve, su_relato: m.story,
    esfuerzo_0_10: m.effort, piernas_0_10: m.legs, energia_antes_0_10: m.energy_pre, se_sintio_bien_en: m.felt_good, probara_la_proxima: m.try_next,
    mi_partido_por_dentro: Object.keys(preguntas).length ? preguntas : null,
  });
}
function feedbackFromLog(log) {
  const meta = log.football || parseLogMeta(log.comment);
  if (!meta || !FEEDBACK_KINDS.includes(meta.kind)) return null;
  return keep({
    id: log.id, tipo: Schedule.KIND_LABEL[meta.kind] || (meta.kind === 'wellbeing' ? 'Bienestar' : meta.kind), kind: meta.kind,
    fecha: meta.plan_date || madridDate(log.created_at), escrito_el: log.created_at, titulo: meta.title,
    minutos_jugados: meta.minutes_played, duracion_min: meta.kind === 'match' ? null : log.actual_duration_min,
    rpe_1_10: log.rpe, sensacion: log.feeling, dolor_0_10: log.pain, zona_dolor: log.pain_area,
    cuerpo_1_4: meta.body_state, animo_1_5: meta.mood, energia_1_5: meta.energy, agujetas_1_5: meta.soreness,
    comentario: meta.note, partido: meta.kind === 'match' ? matchDetail(meta.match) : null,
  });
}
// logs: filas de manual_session_logs; program: programa de fútbol (para saber qué partidos faltan por valorar).
function feedbackSummary(logs, program, from, to) {
  const valoraciones = (logs || []).map(feedbackFromLog).filter(f => f && f.fecha >= from && f.fecha <= to)
    .sort((a, b) => String(a.escrito_el).localeCompare(String(b.escrito_el)));
  const matches = program ? Schedule.sanitizeSchedule(program.schedule).events.filter(e => e.kind === 'match' && e.date >= from && e.date <= to) : [];
  const partidos = matches.map(e => {
    const v = valoraciones.filter(f => f.kind === 'match' && f.fecha === e.date);
    return { fecha: e.date, hora: e.time || null, rival: e.rival || null, en_casa: e.home !== false, valorado: v.length > 0 };
  });
  const alertas = valoraciones.filter(f => Number(f.dolor_0_10) >= 4).map(f => `Dolor ${f.dolor_0_10}/10${f.zona_dolor ? ` en ${f.zona_dolor}` : ''} (${f.tipo}, ${f.fecha}).`);
  return { desde: from, hasta: to, partidos, partidos_sin_valorar: partidos.filter(p => !p.valorado), valoraciones, alertas };
}
async function footballFeedback(sb, athleteId, args, today) {
  const to = validDate(args?.to) || today;
  const n = Number(args?.days); const days = Number.isFinite(n) ? Math.min(28, Math.max(1, Math.round(n))) : 3;
  const from = validDate(args?.from) || Schedule.addDays(to, -(days - 1));
  const [program, logs] = await Promise.all([
    sb('workout_templates', `athlete_id=eq.${encodeURIComponent(athleteId)}&category=eq.${encodeURIComponent(PROGRAM_CATEGORY)}&select=template_data,updated_at&order=updated_at.desc&limit=1`),
    sb('manual_session_logs', `athlete_id=eq.${encodeURIComponent(athleteId)}&created_at=gte.${Schedule.addDays(from, -1)}T00:00:00Z&select=*&order=created_at.asc&limit=200`),
  ]);
  return { hoy: today, ...feedbackSummary(logs, program[0]?.template_data || null, from, to) };
}


// ---------- plan de fútbol día a día (leer y cambiar en modo directo) ----------
// Lo que tiene el futbolista cada día (semana tipo + fechas sueltas), con los bloques de sesiones que usa.
function planFromProgram(program, from, to) {
  if (!program) return { tiene_programa_futbol: false, desde: from, hasta: to, dias: [], bloques: [] };
  const schedule = Schedule.sanitizeSchedule(program.schedule);
  const strength = Schedule.sanitizeStrength(program.strength);
  const days = Schedule.resolvePlan(program, from, to);
  const dias = days.map(d => ({
    fecha: d.date, dia: DAYS_ES[Schedule.dayIndex(d.date)], md: d.md || null,
    sesiones: (d.items || []).filter(i => i.kind !== 'rest').map(i => keep({
      tipo: Schedule.KIND_LABEL[i.kind] || i.kind, kind: i.kind, titulo: i.title, hora: i.time || null, duracion_min: i.duration_min || null,
      bloque_id: i.strength_id || null, evento_id: i.source === 'event' ? i.id : null, nota: i.note || null,
    })),
    descanso: !(d.items || []).some(i => i.kind !== 'rest'),
  }));
  const eventos = schedule.events.filter(e => e.date >= from && e.date <= to).map(e => keep({ id: e.id, fecha: e.date, kind: e.kind, hora: e.time || null, bloque_id: e.strength_id || null, cancela: e.cancel_kind || null, nota: e.note || null }));
  const bloques = strength.map(b => ({ id: b.id, nombre: b.name, objetivo: b.objective || null, ejercicios: b.stations.length, minutos: Schedule.blockMinutes(b) }));
  return { tiene_programa_futbol: true, desde: from, hasta: to, dias, eventos, bloques };
}
async function programRow(sb, athleteId) {
  const found = await sb('workout_templates', `athlete_id=eq.${encodeURIComponent(athleteId)}&category=eq.${encodeURIComponent(PROGRAM_CATEGORY)}&select=id,template_data,updated_at&order=updated_at.desc&limit=1`);
  return found[0] || null;
}
function planRange(args, today) {
  const from = validDate(args?.from) || today;
  const n = Number(args?.days); const days = Number.isFinite(n) ? Math.min(42, Math.max(1, Math.round(n))) : 14;
  return [from, Schedule.addDays(from, days - 1)];
}
async function footballPlan(sb, athleteId, args, today) {
  const [from, to] = planRange(args, today);
  const row = await programRow(sb, athleteId);
  return { hoy: today, ...planFromProgram(row?.template_data || null, from, to) };
}

const EDIT_EVENT_KINDS = ['strength', 'football_training', 'rest', 'cancel'];
const slug = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
// Cambios pedidos por el entrenador: bloques nuevos o reescritos (por id), sesiones en fechas concretas y fechas que se quitan.
// Nunca toca días pasados. Devuelve el programa nuevo y lo que ha cambiado, o errores si algo no cuadra.
function applyPlanChanges(program, args, today) {
  const base = program && typeof program === 'object' ? program : {};
  const errors = [];
  const strength = Schedule.sanitizeStrength(base.strength);
  const schedule = Schedule.sanitizeSchedule(base.schedule);
  const blocksIn = Array.isArray(args?.blocks) ? args.blocks.slice(0, 20) : [];
  const blockIds = [];
  blocksIn.forEach((b, i) => {
    const bid = slug(b?.id) || slug(b?.name) || `bloque-${i + 1}`;
    const clean = Schedule.sanitizeStrength([{ ...b, id: bid }])[0];
    if (!clean.stations.length) { errors.push(`El bloque «${clean.name}» no tiene ejercicios.`); return; }
    const at = strength.findIndex(x => x.id === clean.id);
    if (at >= 0) strength[at] = clean; else strength.push(clean);
    blockIds.push(clean.id);
  });
  const known = new Set(strength.map(b => b.id));
  const remove = new Set((Array.isArray(args?.remove_event_ids) ? args.remove_event_ids : []).map(String));
  const removed = [];
  schedule.events = schedule.events.filter(e => {
    if (!remove.has(e.id)) return true;
    if (e.date < today) { errors.push(`No se puede quitar ${e.id}: es de un día pasado (${e.date}).`); return true; }
    removed.push(e.id); return false;
  });
  remove.forEach(rid => { if (!removed.includes(rid) && !errors.some(x => x.includes(rid))) errors.push(`No existe la fecha suelta ${rid}.`); });
  const added = [];
  (Array.isArray(args?.add_events) ? args.add_events.slice(0, 60) : []).forEach((e, i) => {
    const date = validDate(e?.date);
    if (!date) { errors.push(`Sesión ${i + 1}: falta la fecha (YYYY-MM-DD).`); return; }
    if (date < today) { errors.push(`Sesión ${i + 1}: ${date} ya ha pasado.`); return; }
    if (!EDIT_EVENT_KINDS.includes(e?.kind)) { errors.push(`Sesión ${i + 1}: kind debe ser ${EDIT_EVENT_KINDS.join(', ')}.`); return; }
    const strengthId = e.kind === 'strength' ? (slug(e.strength_id) || '') : '';
    if (e.kind === 'strength' && !known.has(strengthId)) { errors.push(`Sesión ${i + 1}: no existe el bloque «${e.strength_id}».`); return; }
    const eid = `ap${date.replace(/-/g, '')}${e.kind[0]}${schedule.events.length + i + 1}`;
    const clean = Schedule.sanitizeSchedule({ events: [{ ...e, id: eid, date, strength_id: strengthId }] }).events[0];
    if (!clean) { errors.push(`Sesión ${i + 1}: no válida.`); return; }
    schedule.events.push(clean); added.push(clean);
  });
  if (!blocksIn.length && !added.length && !removed.length && !errors.length) errors.push('No hay cambios: manda blocks, add_events o remove_event_ids.');
  const next = { ...base, strength, schedule: Schedule.sanitizeSchedule({ ...schedule, start: schedule.start || today }) };
  next.schedule.start = schedule.start || today;
  return { errors, program: next, bloques: blockIds, anadidas: added, quitadas: removed };
}
async function applyFootballPlan(sb, athleteId, args, today) {
  const row = await programRow(sb, athleteId);
  if (!row) return { rejected: true, errors: ['Este deportista no tiene programa de fútbol.'] };
  const result = applyPlanChanges(row.template_data, args, today);
  if (result.errors.length) return { rejected: true, errors: result.errors };
  const now = new Date().toISOString();
  await sb('workout_templates', `id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', body: { template_data: result.program, updated_at: now }, prefer: 'return=minimal' });
  const dates = result.anadidas.map(e => e.date).sort();
  const to = dates.length ? dates[dates.length - 1] : Schedule.addDays(today, 13);
  return {
    aplicado: true, bloques_guardados: result.bloques, sesiones_anadidas: result.anadidas.length, fechas_quitadas: result.quitadas,
    aviso: 'Le llega al futbolista la próxima vez que abra RunFlow Fútbol; desde ahí el móvil le avisa cada día que tenga sesión.',
    plan: planFromProgram(result.program, today, to),
  };
}

module.exports = { footballPlan, planFromProgram, applyPlanChanges, applyFootballPlan, footballMatches, matchesFromProgram, footballFeedback, feedbackSummary, feedbackFromLog, PROGRAM_CATEGORY };
