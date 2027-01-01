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
// Minutos de carrera del plan: en caminar y correr solo cuentan los minutos corriendo.
const runMinutes = workouts => DE.runExposure(workouts);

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
  let structured = [], restrictionsStatus = 'ok', rstatus = { confirmedNone: false, recentlyReleased: [] };
  try { rstatus = await restrictionsLib.restrictionStatus(deps.db, athleteId, today); structured = rstatus.active; } catch { structured = []; restrictionsStatus = 'unavailable'; }
  const workouts = args.workouts || (base ? base.workouts : []);
  const planned = workouts.length ? runMinutes(workouts) : null;
  const signals = DE.signalsFromWeeklyContext(ctx, {
    restrictions: structured.map(restrictionsLib.asSignal),
    restrictions_status: restrictionsStatus,
    restrictions_confirmed_none: rstatus.confirmedNone,
    recently_released: rstatus.recentlyReleased,
    plan: workouts.length ? { workouts, structural_ok: base ? base.verification.ok : null, planned_run_minutes: planned } : null,
  });
  let decision = DE.decide(signals);
  // Semana de transición: si la semana anterior se reevaluó, esta no progresa. Solo se mira si hoy saldría «progresar».
  // (La semana anterior se calcula con los datos de hoy; si no se puede leer, no se progresa.)
  if (decision.decision === 'increase' && !args._noTransition) {
    try {
      const prev = await previewForAthlete(deps, { athlete_id: athleteId, review_week_start: DE.addDaysIso(reviewStart, -7), _noTransition: true, _decisionOnly: true });
      if (prev.decision.decision === 'reassess') decision = DE.decide({ ...signals, transition: { previous_decision: 'reassess', previous_codes: prev.decision.reason_codes.filter(c => DE.TOLERANCE_CODES.includes(c)) } });
    } catch { decision = DE.decide({ ...signals, transition: { previous_decision: 'unknown', previous_codes: [] } }); }
  }
  if (args._decisionOnly) return { decision };
  const check = DE.sportingCheck({ workouts, decision, reservations: signals.reservations, signals, structuralOk: base ? base.verification.ok : (args.structuralOk ?? null), plannedRunMinutes: planned, referenceRunMinutes: signals.history.recent_run_minutes ?? signals.history.avg_run_minutes, explicitPlan: args.explicitPlan === true ? true : (base ? true : null), fromDate: args.fromDate || null, planReview: base ? base.review : null });
  decision.verifier = { structural: check.structural, sporting: check.sporting, reasons: check.reasons.map(r => r.code) };
  const mode = deps.mode || DE.mode();
  return {
    mode,
    decision,
    // Veredicto deportivo (lo que diría el verificador) frente a aplicación real: solo en modo «on» un bloqueo impide guardar.
    plan_check: { ...check, enforcement: mode === 'on' ? 'enforced' : mode === 'off' ? 'off' : 'shadow_only', planned_minutes_by_discipline: workouts.length ? minutesByDiscipline(workouts) : null },
    restrictions: { status: restrictionsStatus, active: structured.length, confirmed_none: rstatus.confirmedNone, confirmed_none_at: rstatus.confirmedNoneAt || null, confirmed_none_expires: rstatus.confirmedNoneExpires || null, recently_released: signals.recently_released },
    engine_plan: base ? { week: base.week, advice: base.advice, verification: base.verification, workouts: base.workouts.length, review: base.review || [] } : { generated: false, reason: baseError || (args.workouts ? 'Se comprueba el plan enviado.' : 'Sin temporada guiada: no hay plan del motor.') },
    // Referencia de carrera usada para decidir y calidad de la exposición en que se apoya (trazabilidad).
    exposure_reference: { recent_run_minutes: signals.history.recent_run_minutes ?? null, run_minutes_by_quality: signals.history.run_minutes_by_quality || null, unknown_units: signals.history.exposure_unknown_units || 0, unknown_minutes: signals.history.exposure_unknown_minutes || 0, low_confidence_units: signals.history.exposure_low_confidence_units || 0, reasons: signals.history.exposure_reasons || [], review_executed: ((ctx.review || {}).summary || {}).executed || null },
    context_ref: { schema_version: ctx.meta.schema_version, review: ctx.meta.review, target: ctx.meta.target, review_closure: ctx.meta.review_closure },
    note: 'Modo sombra: solo lectura. Ni guarda, ni publica, ni sincroniza; las propuestas pendientes no cambian.',
  };
}

module.exports = { previewForAthlete, mondayOf };
