/*
 * RunFlow Planificador V2 · M5 (respuesta): decide la semana siguiente solo con lo ya ocurrido.
 * Una propuesta nunca es evidencia. Orden de prioridad: seguridad y función, respuesta observada,
 * sensaciones y recuperación, demanda de la prueba, tendencias de carga y, al final, el reloj.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowPlannerV2Response = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const POLICY = Object.freeze({
    version: 'v2-piloto-2026-12-29',
    // Reinicio: para subir, al menos dos salidas completas de la dosis actual, RPE 2-3, sin dolor
    // y con la respuesta del día siguiente confirmada.
    restartToleratedNeeded: 2,
    restartMaxRpe: 3,
    // Estado diario 1-5: caída de la media de 7 días frente a la habitual que pide reducir.
    stateDrop: 1.5,
  });

  const DECISIONS = Object.freeze({
    maintain: 'Mantener', progress: 'Progresar', consolidate: 'Consolidar', reduce: 'Reducir', redirect: 'Reorientar', review: 'Revisar antes de correr',
  });

  // Escalones de caminar y trotar (segundos de trote, segundos andando, repeticiones). Piloto.
  const CACO_LADDER = Object.freeze([
    { run: 30, walk: 120, reps: 6 },
    { run: 60, walk: 90, reps: 6 },
    { run: 90, walk: 90, reps: 6 },
    { run: 120, walk: 60, reps: 6 },
    { run: 180, walk: 60, reps: 5 },
    { run: 300, walk: 60, reps: 4 },
  ]);

  const n = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

  function reviewResponse(snapshot = {}, profile, policy = POLICY) {
    const signals = snapshot.signals || {};
    const previous = (snapshot.previous || []).filter(Boolean);
    const reasons = [];
    const evidenceIds = [];
    const missing = [];
    let decision = 'maintain';
    let uncertainty = null;

    if (profile.stopRunning) {
      decision = 'review';
      reasons.push(...profile.blockers.map(b => b.text));
    } else if (profile.noRunsUntilAnswered) {
      decision = 'review';
      reasons.push('Faltan datos decisivos para empezar a correr.');
      missing.push(...profile.questions);
    } else {
      const state7 = n(signals.state7), usual = n(signals.historicalState);
      const worse = (signals.comparisons || []).filter(c => c === 'worse').length;
      const rpeUp = (signals.rpeIncrements || []).filter(v => Number(v) > 0).length;
      const stateLow = state7 !== null && usual !== null && usual - state7 >= policy.stateDrop;
      if (stateLow || (worse >= 2 && (signals.poorSleep || rpeUp >= 2))) {
        decision = 'reduce';
        if (stateLow) reasons.push(`El estado de los últimos 7 días (${state7}) está muy por debajo de lo habitual (${usual}).`);
        if (worse >= 2) reasons.push(`${worse} sesiones comparables seguidas salen peor.`);
        if (signals.poorSleep) reasons.push('Está durmiendo mal.');
        if (rpeUp >= 2) reasons.push('El esfuerzo percibido sube para lo mismo.');
        evidenceIds.push('senales-recientes');
      } else if (worse === 1 && signals.heat) {
        decision = 'maintain';
        uncertainty = 'Una sola sesión peor y con calor: puede ser el calor o no. Se repite en condiciones parecidas antes de concluir.';
        reasons.push(uncertainty);
        evidenceIds.push('comparacion-reciente');
      } else if (profile.pendingFollowUp.length) {
        decision = 'consolidate';
        reasons.push('Falta saber cómo respondió al día siguiente: se repite la misma dosis.');
        missing.push('Respuesta del día siguiente');
        evidenceIds.push(...profile.pendingFollowUp);
      } else if (['reinicio', 'activo'].includes(profile.profile)) {
        const ok = previous.filter(p => p.completed && (n(p.rpe) || 0) <= policy.restartMaxRpe && (n(p.pain) || 0) === 0 && p.followUp && (n(p.followUp.pain) || 0) === 0 && !p.followUp.alteredGait);
        if (ok.length >= policy.restartToleratedNeeded) {
          decision = 'progress';
          reasons.push(`${ok.length} salidas completas, cómodas y sin molestias al día siguiente: se propone el siguiente escalón.`);
          evidenceIds.push(...profile.tolerated);
        } else if (previous.length) {
          decision = 'consolidate';
          reasons.push('Todavía no hay dos salidas completas bien toleradas: se repite la dosis.');
          evidenceIds.push(...previous.map((p, i) => `sesion-${p.date || i}`));
        } else {
          decision = 'maintain';
          reasons.push('Primera semana: se prueba la dosis de entrada.');
        }
      } else {
        decision = 'maintain';
        reasons.push('Se parte de lo que ya sostiene y se mantiene hasta ver la respuesta.');
      }
    }

    return { policyVersion: policy.version, decision, label: DECISIONS[decision], reasons, evidenceIds, missing, uncertainty, rebuiltWholeSeason: false };
  }

  // Escalón de caminar y trotar que corresponde: el último tolerado, o el siguiente si se decide progresar.
  function cacoStep(previous = [], decision) {
    const done = (previous || []).filter(p => p && p.completed && n(p.runSec));
    const last = done.length ? Math.max(...done.map(p => n(p.runSec))) : 0;
    let index = CACO_LADDER.findIndex(step => step.run * step.reps >= last);
    if (index < 0) index = CACO_LADDER.length - 1;
    if (!done.length) index = 0;
    if (decision === 'progress') index = Math.min(CACO_LADDER.length - 1, index + 1);
    if (decision === 'reduce') index = Math.max(0, index - 1);
    return { ...CACO_LADDER[index], index };
  }

  return { POLICY, DECISIONS, CACO_LADDER, reviewResponse, cacoStep };
});
