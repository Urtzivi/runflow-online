// RunFlow Athlete · experiencia móvil: casos de la revisión independiente del PR 203 (1 ene 2027).
// Cumplimiento semanal: instrucción del entrenador, realización y dosis son tres cosas distintas.
// Datos sintéticos. Estas pruebas fallaban con el modelo anterior (ver el informe del PR).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../public/js/athlete-movil-model.js');

const TODAY = '2027-01-01';
const walkRun = (id, date, extra = {}) => ({
  id, workout_date: date, sport: 'Run', title: 'Caminar y correr', planned_duration_min: 28, execution_status: 'planned',
  blocks: [
    { type: 'warmup', duration_min: 5, target: 'Caminar', kind: 'walk' },
    { type: 'central', repetitions: 5, work_value: 2, work_unit: 'm', target: 'Correr suave', recovery_value: 1, recovery_unit: 'm', recovery_target: 'Caminar', recovery_kind: 'walk' },
    { type: 'cooldown', duration_min: 8, target: 'Caminar', kind: 'walk' },
    { type: 'runflow_meta', ...(extra.meta || {}) },
  ],
  ...extra.fields,
});
const AUTH = { meta: { alternatives: [{ variant: 'B', text: '3 repeticiones' }] } };

test('R1 · sesión adaptada programada para mañana: pendiente, no completada', () => {
  const w = walkRun('fut', '2027-01-02', { meta: { participation: 'adapted' } });
  const o = M.sessionOutcome(w, { today: TODAY });
  assert.equal(o.status, 'pending'); assert.equal(o.planned_adapted, true);
  assert.equal(o.performed, null); assert.equal(o.dose_pct, null);
  const c = M.weekCompliance([w], { today: TODAY });
  assert.equal(c.completed, 0); assert.equal(c.main_done, 0); assert.equal(c.pct, 0); assert.equal(c.upcoming, 1);
  assert.doesNotMatch(c.text, /100/);
});

test('R2 · sesión parcial: parcial con la dosis conocida (minutos), no 100 %', () => {
  const w = walkRun('p', '2026-12-31', { fields: { execution_status: 'partial', manual_log: { status: 'partial', actual_duration_min: 14, rpe: 5 } } });
  const o = M.sessionOutcome(w, { today: TODAY });
  assert.equal(o.status, 'partial'); assert.equal(o.performed, 'partial');
  assert.equal(o.dose_pct, 50); assert.equal(o.dose_basis, 'minutes');
  assert.equal(o.instruction_followed, null, 'sin más datos no se afirma si siguió la instrucción');
  const c = M.weekCompliance([w], { today: TODAY });
  assert.equal(c.completed, 0); assert.equal(c.partial, 1); assert.equal(c.pct, 0);
  assert.match(c.text, /1 parcial \(50 % de la dosis\)/);
});

test('R2b · parcial sin minutos ni repeticiones: no se inventa porcentaje', () => {
  const w = walkRun('p2', '2026-12-31', { fields: { execution_status: 'partial' } });
  const o = M.sessionOutcome(w, { today: TODAY });
  assert.equal(o.status, 'partial'); assert.equal(o.dose_pct, null);
  assert.doesNotMatch(M.weekCompliance([w], { today: TODAY }).text, /%/);
});

test('R3 · interrupción justificada: interrumpida, instrucción seguida, sin contar como completada', () => {
  const w = walkRun('i', '2026-12-30', { fields: { execution_status: 'completed' } });
  const o = M.sessionOutcome(w, { today: TODAY, reflection: { plan_variant: 'stop', planned_reps: 5, done_reps: 1 } });
  assert.equal(o.status, 'interrupted'); assert.equal(o.instruction_followed, true);
  assert.equal(o.performed, 'partial'); assert.equal(o.dose_pct, 20); assert.equal(o.dose_basis, 'reps');
  const c = M.weekCompliance([w], { today: TODAY, reflections: { i: { plan_variant: 'stop', planned_reps: 5, done_reps: 1 } } });
  assert.equal(c.completed, 0); assert.equal(c.interrupted, 1); assert.equal(c.instruction_followed, 1);
  assert.match(c.text, /1 interrumpida/);
});

test('R4 · plan B autorizado, 3 de 5 series: instrucción cumplida y 60 % del bloque', () => {
  const w = walkRun('b', '2026-12-29', { ...AUTH, fields: { execution_status: 'completed' } });
  const ref = { plan_variant: 'B', planned_reps: 5, done_reps: 3 };
  const o = M.sessionOutcome(w, { today: TODAY, reflection: ref });
  assert.equal(o.status, 'adapted'); assert.equal(o.instruction_followed, true); assert.equal(o.dose_pct, 60);
  const c = M.weekCompliance([w], { today: TODAY, reflections: { b: ref } });
  assert.equal(c.adapted, 1); assert.equal(c.instruction_followed, 1); assert.equal(c.completed, 0);
  assert.match(c.text, /plan alternativo autorizado.*instrucción cumplida.*60 % del bloque/);
  // Plan B que el entrenador no dejó: no se afirma que siguió una instrucción.
  const w2 = walkRun('b2', '2026-12-29', { fields: { execution_status: 'completed' } });
  assert.equal(M.sessionOutcome(w2, { today: TODAY, reflection: ref }).instruction_followed, null);
});

test('R5 · completa, opcional sin hacer, opcional hecha, descanso y sin información', () => {
  const full = walkRun('f', '2026-12-28', { fields: { execution_status: 'completed' } });
  const optSkip = walkRun('o1', '2026-12-29', { meta: { optional: true } });
  const optDone = walkRun('o2', '2026-12-30', { meta: { optional: true }, fields: { execution_status: 'completed' } });
  const rest = { id: 'r', workout_date: '2026-12-31', sport: 'Rest', title: 'Descanso', blocks: [] };
  const unknown = walkRun('u', '2026-12-31');
  assert.equal(M.sessionOutcome(full, { today: TODAY }).status, 'completed');
  assert.equal(M.sessionOutcome(full, { today: TODAY }).performed, 'full');
  assert.equal(M.sessionOutcome(optSkip, { today: TODAY }).status, 'optional_skipped');
  assert.equal(M.sessionOutcome(rest, { today: TODAY }).status, 'rest_planned');
  assert.equal(M.sessionOutcome(unknown, { today: TODAY }).status, 'unconfirmed');
  const c = M.weekCompliance([full, optSkip, optDone, rest, unknown], { today: TODAY });
  assert.equal(c.main_total, 2); assert.equal(c.completed, 1); assert.equal(c.pct, 50);
  assert.equal(c.optional_total, 2); assert.equal(c.optional_done, 1); assert.equal(c.unconfirmed, 1);
  assert.match(c.text, /Has completado 1 de 2 sesiones previstas/);
  assert.match(c.text, /e hiciste 1/);
  assert.match(c.text, /Una sesión queda por confirmar/);
});

test('R6 · el porcentaje de la semana solo cuenta sesiones completadas; las otras se nombran aparte', () => {
  const week = [
    walkRun('f', '2026-12-28', { fields: { execution_status: 'completed' } }),
    walkRun('p', '2026-12-29', { fields: { execution_status: 'partial' } }),
    walkRun('i', '2026-12-30', { fields: { execution_status: 'completed' } }),
    walkRun('fut', '2027-01-02', { meta: { participation: 'adapted' } }),
  ];
  const c = M.weekCompliance(week, { today: TODAY, reflections: { i: { plan_variant: 'stop' } } });
  assert.equal(c.main_total, 4); assert.equal(c.completed, 1); assert.equal(c.pct, 25);
  assert.equal(c.partial, 1); assert.equal(c.interrupted, 1); assert.equal(c.upcoming, 1);
});

// ---------- Valoración: no perder información al editar (punto 2) ----------
const base = { workoutId: 'w1', status: 'completed', minutes: 105, rpe: 8, feeling: 'normal', painAsked: 'yes', pain: 4, painArea: 'gemelo derecho', comment: 'Duro al final', legs: 4, focus: ['sentadilla'], variant: 'B', plannedReps: 5, doneReps: 3, privateNote: 'Solo mía', facts: { alternatives: [{ variant: 'B' }] } };

test('R7 · editar solo el comentario: no se reenvían dolor, zona, sensaciones ni la parte ampliada', () => {
  const d = { ...base, initial: M.draftSnapshot(base), comment: 'Duro al final, pero bien' };
  const { core, extended } = M.buildLogPayload(d);
  assert.deepEqual(Object.keys(core).sort(), ['activity_id', 'actual_duration_min', 'comment', 'rpe', 'status', 'workout_id']);
  assert.equal(core.actual_duration_min, 105); assert.equal(core.rpe, 8);
  assert.deepEqual(extended, {});
});

test('R8 · lectura fallida (borrador vacío): solo viaja lo que el atleta toca, nunca nulos que borren', () => {
  const empty = { workoutId: 'w1', status: null, minutes: null, rpe: null, feeling: null, painAsked: null, pain: null, painArea: '', comment: '', legs: null, focus: [], variant: null, plannedReps: 5, doneReps: null, privateNote: '', facts: { alternatives: [] } };
  const d = { ...empty, initial: M.draftSnapshot(empty), status: 'completed', minutes: 30, rpe: 4, legs: 3 };
  const { core, extended } = M.buildLogPayload(d);
  assert.equal('pain' in core, false); assert.equal('comment' in core, false); assert.equal('feeling' in core, false);
  assert.deepEqual(extended, { legs_load: 3 });
});

test('R9 · null, cero y borrar: «sin dolor» es 0; volver a «sin respuesta» borra; borrar la nota la deja en null', () => {
  const d1 = { ...base, initial: M.draftSnapshot(base), painAsked: 'no' };
  assert.equal(M.buildLogPayload(d1).core.pain, 0); assert.equal(M.buildLogPayload(d1).core.pain_area, '');
  const d2 = { ...base, initial: M.draftSnapshot(base), painAsked: null, pain: null };
  assert.equal(M.buildLogPayload(d2).core.pain, null);
  const d3 = { ...base, initial: M.draftSnapshot(base), privateNote: '' };
  assert.deepEqual(M.buildLogPayload(d3).extended, { private_note: null });
  // La nota privada nunca viaja en el registro que ve el entrenador.
  for (const d of [d1, d2, d3]) assert.equal(JSON.stringify(M.buildLogPayload(d).core).includes('Solo mía'), false);
});

test('R10 · cambiar el plan o las repeticiones recalcula si se siguió la instrucción', () => {
  const d = { ...base, initial: M.draftSnapshot({ ...base, doneReps: 5, variant: 'A' }) };
  const { extended } = M.buildLogPayload(d);
  assert.equal(extended.plan_variant, 'B'); assert.equal(extended.done_reps, 3); assert.equal(extended.instruction_followed, true);
});
