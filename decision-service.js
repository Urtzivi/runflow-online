'use strict';

// RunFlow v1.1 · lecturas para el Decision Engine (modo sombra).
// Lee el contexto canónico (get_weekly_coaching_context), el plan base del motor (get_week_plan_base,
// vista previa que no guarda nada) y las restricciones estructuradas del entrenador; calcula la decisión
// y el verificador deportivo. Nunca escribe. Dependencias inyectadas para probar con datos sintéticos.

const weekly = require('./assistant-weekly-context');
const planner = require('./assistant-planner');
const DE = require('./decision-engine');
const restrictionsLib = require('./coach-restrictions');

function mondayOf(iso) { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }
// Minutos de carrera = solo run/trail obligatorios (un paseo o la bici no son carrera). El resto, por disciplina.
const minutesByDiscipline = workouts => (workouts || []).filter(w => w && !DE.plannedCost(w).optional).reduce((m, w) => { const k = DE.disciplineOf(w); m[k] = (m[k] || 0) + (Number(w.planned_duration_min) || 0); return m; }, {});
const runMinutes = workouts => { const m = minutesByDiscipline(workouts); return (m.run || 0) + (m.trail || 0); };

/*
 * deps: { db, authorize(athleteId), coachId, now(), runZones(athleteId), serviceVersion, timezone, mode }
 * args: { athlete_id, review_week_start?, workouts?, explicitPlan?, fromDate? }
 *   workouts: plan a comprobar (propuesta o semana resultante de un cambio) en lugar del plan base del motor.
 *   explicitPlan: true si se va a guardar/aplicar (un plan vacío también se comprueba: clear_week).
 */
async function previewForAthlete(deps, args = {}) {
  const now = deps.now ? deps.now() : new Date();
  const today = weekly.localDateOf(now, deps.timezone || 'Europe/Madrid');
  const reviewStart = args.review_week_start || mondayOf(today);
  // weeklyContext autoriza antes de leer nada del atleta.
  const ctx = await weekly.weeklyContext(deps, { athlete_id: args.athlete_id, review_week_start: reviewStart });
  const athleteId = ctx.athlete.id;
  const target = ctx.target_week.start;
  let base = null, baseError = null;
  if (!args.workouts && ctx.season.guided) {
    try { base = await planner.weekBase(deps.db, athleteId, target, today); } catch (error) { baseError = String(error.message || error).slice(0, 200); }
  }
  // Restricciones: si no se pueden leer, no se supone que no existan (fail-closed en modo activo).
  let structured = [], restrictionsStatus = 'ok';
  try { structured = await restrictionsLib.activeRestrictions(deps.db, athleteId, today); } catch { structured = []; restrictionsStatus = 'unavailable'; }
  const workouts = args.workouts || (base ? base.workouts : []);
  const planned = workouts.length ? runMinutes(workouts) : null;
  const signals = DE.signalsFromWeeklyContext(ctx, {
    restrictions: structured.map(restrictionsLib.asSignal),
    restrictions_status: restrictionsStatus,
    plan: workouts.length ? { workouts, structural_ok: base ? base.verification.ok : null, planned_run_minutes: planned } : null,
  });
  const decision = DE.decide(signals);
  const check = DE.sportingCheck({ workouts, decision, reservations: signals.reservations, signals, structuralOk: base ? base.verification.ok : (args.structuralOk ?? null), plannedRunMinutes: planned, referenceRunMinutes: signals.history.avg_run_minutes, explicitPlan: args.explicitPlan === true ? true : (base ? true : null), fromDate: args.fromDate || null });
  decision.verifier = { structural: check.structural, sporting: check.sporting, reasons: check.reasons.map(r => r.code) };
  return {
    mode: deps.mode || DE.mode(),
    decision,
    plan_check: { ...check, planned_minutes_by_discipline: workouts.length ? minutesByDiscipline(workouts) : null },
    engine_plan: base ? { week: base.week, advice: base.advice, verification: base.verification, workouts: base.workouts.length } : { generated: false, reason: baseError || (args.workouts ? 'Se comprueba el plan enviado.' : 'Sin temporada guiada: no hay plan del motor.') },
    context_ref: { schema_version: ctx.meta.schema_version, review: ctx.meta.review, target: ctx.meta.target, review_closure: ctx.meta.review_closure },
    note: 'Modo sombra: solo lectura. Ni guarda, ni publica, ni sincroniza; las propuestas pendientes no cambian.',
  };
}

module.exports = { previewForAthlete, mondayOf };
