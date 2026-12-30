'use strict';

// RunFlow v1.1 · restricciones del entrenador persistentes y versionadas (P0.2).
// Se guardan como filas internas de workout_templates (como el resto de datos internos de RunFlow):
// sin migración de esquema y reversibles. Cada cambio añade una versión; nunca se borra.
// Una restricción no caduca por ausencia de registros, por semana nueva ni por recomendación de un modelo:
// solo el entrenador la cambia, y debilitarla (resolver, quitar ámbito, quitar «no aumentar») exige nota de revisión.
// Solo el entrenador escribe (ruta de coach); los asistentes solo la leen.

const crypto = require('crypto');

const CATEGORY = '__runflow_coach_restriction__';
const SCOPES = ['run', 'trail', 'bike', 'strength', 'football', 'impact', 'intensity', 'supplemental_load', 'all'];
const KINDS = ['restriction', 'antecedent'];
const enc = encodeURIComponent;
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

function clean(input = {}, previous = null) {
  const scope = (Array.isArray(input.scope) ? input.scope : [input.scope]).map(x => String(x || '').toLowerCase()).filter(x => SCOPES.includes(x));
  const out = {
    text: text(input.text ?? previous?.text, 400),
    kind: KINDS.includes(input.kind) ? input.kind : (previous?.kind || 'restriction'),
    scope: scope.length ? [...new Set(scope)] : (previous?.scope || []),
    no_increase: input.no_increase === undefined ? Boolean(previous?.no_increase) : input.no_increase === true,
    start_date: isDate(input.start_date) ? input.start_date : (previous?.start_date || null),
    end_date: input.end_date === null ? null : isDate(input.end_date) ? input.end_date : (previous?.end_date || null),
    review_criterion: text(input.review_criterion ?? previous?.review_criterion, 300) || null,
    status: ['active', 'resolved'].includes(input.status) ? input.status : (previous?.status || 'active'),
  };
  if (!out.text) throw bad('La restricción necesita un texto.');
  if (!out.scope.length) throw bad(`Indica a qué aplica (scope): ${SCOPES.join(', ')}.`);
  if (!out.start_date) throw bad('Indica la fecha de inicio (start_date, YYYY-MM-DD).');
  return out;
}
// ¿El cambio debilita la restricción? Entonces necesita una revisión explícita.
function weakens(prev, next) {
  if (!prev) return false;
  if (prev.status === 'active' && next.status !== 'active') return true;
  if (prev.no_increase && !next.no_increase) return true;
  if (prev.scope.some(s => !next.scope.includes(s))) return true;
  if (next.end_date && (!prev.end_date || next.end_date < prev.end_date)) return true;
  return false;
}
function isActive(r, today) {
  if (!r || r.status !== 'active') return false;
  if (today && r.start_date && r.start_date > today) return false;
  return true; // end_date es orientativa: no se desactiva sola; se revisa.
}
function view(row) { return { id: String(row.id), ...(row.template_data || {}) }; }

async function listRestrictions(db, athleteId) {
  const rows = await db('workout_templates', `athlete_id=eq.${enc(athleteId)}&category=eq.${enc(CATEGORY)}&select=id,template_data,created_at,updated_at&order=created_at.asc`);
  return (rows || []).map(view);
}
async function activeRestrictions(db, athleteId, today = null) {
  return (await listRestrictions(db, athleteId)).filter(r => isActive(r, today) && r.kind !== 'antecedent');
}
// Forma que entiende el Decision Engine.
function asSignal(r) {
  return { id: r.id, text: r.text, scope: r.scope, active: r.status === 'active', no_increase: Boolean(r.no_increase), source: `entrenador v${r.version || 1}${r.review_criterion ? ` · revisar: ${r.review_criterion}` : ''}` };
}

// Escritura: solo desde la ruta del entrenador (coachId autenticado y vinculado al atleta).
async function saveRestriction(db, { coachId, athleteId, id = null, input, reviewNote = '', now = new Date() }) {
  if (!coachId || !athleteId) throw bad('Falta entrenador o deportista.', 403);
  const at = now.toISOString();
  if (!id) {
    const data = { ...clean(input), version: 1, author: coachId, created_at: at, updated_at: at, history: [] };
    const row = { id: crypto.randomUUID(), coach_user_id: coachId, athlete_id: athleteId, name: `Restricción · ${data.text.slice(0, 60)}`, category: CATEGORY, sport: 'Internal', stimulus: 'coach_restriction', template_data: data, created_at: at, updated_at: at };
    await db('workout_templates', '', { method: 'POST', body: row, prefer: 'return=minimal' });
    return { id: row.id, ...data };
  }
  const rows = await db('workout_templates', `id=eq.${enc(id)}&athlete_id=eq.${enc(athleteId)}&category=eq.${enc(CATEGORY)}&select=id,template_data&limit=1`);
  if (!rows || !rows.length) throw bad('Restricción no encontrada.', 404);
  const prev = rows[0].template_data || {};
  const next = clean(input, prev);
  const note = text(reviewNote, 600);
  if (weakens(prev, next) && !note) throw bad('Este cambio relaja la restricción: hace falta una nota de revisión (review_note) del entrenador.', 409);
  const { history = [], ...prevSnapshot } = prev;
  const data = { ...prev, ...next, version: (Number(prev.version) || 1) + 1, updated_at: at, last_review: note ? { note, by: coachId, at } : (prev.last_review || null), history: [...history, prevSnapshot].slice(-50) };
  await db('workout_templates', `id=eq.${enc(id)}`, { method: 'PATCH', body: { template_data: data, updated_at: at }, prefer: 'return=minimal' });
  return { id: String(id), ...data };
}

module.exports = { CATEGORY, SCOPES, KINDS, clean, weakens, isActive, listRestrictions, activeRestrictions, asSignal, saveRestriction };
