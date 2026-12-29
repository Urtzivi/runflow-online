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

  // ---- Registro diario (estado 1-5) ----------------------------------------
  // 1 = no puede entrenar, 3 = habitual, 5 = excelente. Los días sin dato no cuentan (ni como 0 ni como 3).
  const toUtc = d => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, dd); };
  const addDays = (date, k) => new Date(toUtc(date) + k * 86400000).toISOString().slice(0, 10);
  const mean = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : null);

  function dailyState(entries = [], asOf) {
    const valid = (entries || []).filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date)) && n(e.state) >= 1 && n(e.state) <= 5 && String(e.date) <= asOf);
    const window = (from, to) => valid.filter(e => e.date > from && e.date <= to).map(e => n(e.state));
    const last7 = window(addDays(asOf, -7), asOf);
    const prev7 = window(addDays(asOf, -14), addDays(asOf, -7));
    const history = valid.filter(e => e.date <= addDays(asOf, -7)).map(e => n(e.state));
    const m7 = mean(last7), mp = mean(prev7);
    let trend = null;
    if (last7.length >= 4 && prev7.length >= 4) trend = m7 - mp <= -0.5 ? 'baja' : m7 - mp >= 0.5 ? 'sube' : 'estable';
    return { mean7: m7, coverage7: last7.length, meanPrev7: mp, coveragePrev7: prev7.length, historical: mean(history), historicalCount: history.length, trend };
  }

  // ---- Deriva aeróbica --------------------------------------------------------
  // E = velocidad (m/s) / FC, o potencia / FC. Mitades estables comparables y FC válida en ambas.
  function aerobicDrift(first, second, { minCoverage = 0.8 } = {}) {
    const eff = h => {
      if (!h || !(n(h.hr) > 40)) return null;
      if (n(h.speedMs) > 0) return n(h.speedMs) / n(h.hr);
      if (n(h.powerW) > 0) return n(h.powerW) / n(h.hr);
      return null;
    };
    const e1 = eff(first), e2 = eff(second);
    if (e1 === null || e2 === null) return { value: null, reason: 'Falta una frecuencia cardiaca válida o la velocidad/potencia de una mitad.' };
    if ((n(first.coverage) ?? 1) < minCoverage || (n(second.coverage) ?? 1) < minCoverage) return { value: null, reason: 'Cobertura insuficiente de datos estables.' };
    if (first.variableTerrain || second.variableTerrain || first.intervals || second.intervals) return { value: null, reason: 'Series o terreno variable sin normalizar: no se calcula.' };
    return { value: Math.round(100 * (e1 - e2) / e1 * 10) / 10, reason: 'Valor positivo = cae la eficiencia en la segunda mitad.' };
  }

  // ---- Comparación con una sesión anterior parecida ---------------------------
  // a/b: { speedMs, hr, rpe, durationSec, conditions: { heat, wind } }. confidence: 'alta'|'media'|'baja'.
  function compareSessions(previous, current, confidence = 'alta') {
    if (!previous || !current || confidence === 'baja') return { verdict: 'insuficiente', why: ['No hay una sesión anterior suficientemente parecida.'] };
    const why = [];
    const dSpeed = n(previous.speedMs) && n(current.speedMs) ? (n(current.speedMs) - n(previous.speedMs)) / n(previous.speedMs) : null;
    const dHr = n(previous.hr) && n(current.hr) ? n(current.hr) - n(previous.hr) : null;
    const dRpe = n(previous.rpe) !== null && n(current.rpe) !== null ? n(current.rpe) - n(previous.rpe) : null;
    if (dSpeed === null && dRpe === null) return { verdict: 'insuficiente', why: ['Faltan ritmo y esfuerzo percibido para comparar.'] };
    const faster = dSpeed !== null && dSpeed >= 0.02, slower = dSpeed !== null && dSpeed <= -0.02;
    const lowerHr = dHr !== null && dHr <= -3, higherHr = dHr !== null && dHr >= 3;
    const harder = dRpe !== null && dRpe >= 1, easier = dRpe !== null && dRpe <= -1;
    let verdict = 'mantiene';
    if (slower && lowerHr && harder) { verdict = 'cae'; why.push('Pulso más bajo pero más lento y con más esfuerzo: no es una mejora fiable.'); }
    else if ((faster && !higherHr && !harder) || (!slower && lowerHr && !harder) || (!slower && !higherHr && easier)) { verdict = 'progresa'; why.push('Lo mismo o más con menos coste.'); }
    else if ((slower && !lowerHr) || (harder && !faster) || (higherHr && !faster)) { verdict = 'cae'; why.push('Cuesta más para lo mismo o sale peor.'); }
    else why.push('Diferencias pequeñas: dentro de lo normal.');
    const conditions = [];
    if (current.conditions && current.conditions.heat) conditions.push('hizo más calor');
    if (current.conditions && current.conditions.wind) conditions.push('hizo viento');
    if (conditions.length) why.push(`Además ${conditions.join(' y ')}: puede influir, sin poder asegurarlo.`);
    if (confidence === 'media' && verdict !== 'mantiene') why.push('Las sesiones no son idénticas: confianza media.');
    return { verdict, why, deltas: { speedPct: dSpeed === null ? null : Math.round(dSpeed * 1000) / 10, hr: dHr, rpe: dRpe } };
  }

  // ---- Seguimiento a 24 h (y 48 h tras bajada o fuerza nueva) ---------------
  // workouts: sesiones con runflow_meta (planner 'v2', method). doneIds: hechas. answers: [{workout_id, window}].
  function followUpsDue({ workouts = [], doneIds = new Set(), answers = [], today, incidentOpen = false } = {}) {
    const answered = new Set((answers || []).map(a => `${a.workout_id}:${a.window}`));
    const out = [];
    for (const w of workouts || []) {
      if (!w || !doneIds.has(String(w.id))) continue;
      const meta = (Array.isArray(w.blocks) ? w.blocks : []).find(b => b && b.type === 'runflow_meta') || {};
      const v2 = meta.planner === 'v2';
      const text = `${w.title || ''} ${(w.blocks || []).map(b => b && b.name).join(' ')}`;
      const downhill = /bajada|descenso|downhill/i.test(text) || /^RUN-DOWN/.test(String(meta.library_id || ''));
      const novelStrength = /fuerza|strength/i.test(String(w.sport || '')) && /iniciacion|nueva|novel/i.test(String(meta.method || ''));
      const impact = !/strength|ride|bike|walk/i.test(String(w.sport || ''));
      if (!(v2 || incidentOpen) || !(impact || novelStrength)) continue;
      const windows = [24, ...(downhill || novelStrength ? [48] : [])];
      for (const win of windows) {
        const due = addDays(w.workout_date, win / 24);
        if (today === due && !answered.has(`${w.id}:${win}`)) out.push({ workout_id: String(w.id), workout_date: w.workout_date, title: w.title || 'Sesión', window: win, due_date: due });
      }
    }
    return out;
  }

  // ---- Revisión semanal para el coach -----------------------------------------
  // Salida estructurada; el texto sale de plantillas (sin IA) y solo con cifras de los hechos.
  function weekReview({ planned = [], doneIds = new Set(), logs = [], followUps = [], state = null, comparisons = [], decision = null, nextWeekChange = null } = {}) {
    const required = planned.filter(w => !/^Opcional\s*·/i.test(String(w.title || '')));
    const done = required.filter(w => doneIds.has(String(w.id)));
    const pains = (logs || []).filter(l => n(l.pain) > 0);
    const badFollow = (followUps || []).filter(f => n(f.pain) >= 3 || f.function_ok === false);
    const facts = [`Hizo ${done.length} de ${required.length} sesiones previstas.`];
    if (pains.length) facts.push(`Apuntó molestias en ${pains.length} sesión${pains.length === 1 ? '' : 'es'}.`);
    if (followUps.length) facts.push(`Contestó ${followUps.length} pregunta${followUps.length === 1 ? '' : 's'} del día siguiente${badFollow.length ? `, ${badFollow.length} con molestias` : ', sin molestias'}.`);
    if (state && state.mean7 !== null) facts.push(`Estado medio de la semana: ${state.mean7} sobre 5 (${state.coverage7} días apuntados).`);
    const verdicts = comparisons.map(c => c.verdict);
    if (verdicts.length) facts.push(`Comparado con sesiones parecidas: ${verdicts.map(v => ({ progresa: 'mejor', mantiene: 'igual', cae: 'peor', insuficiente: 'sin datos' })[v] || v).join(', ')}.`);
    const missing = [];
    if (!followUps.length && done.length) missing.push('la respuesta del día siguiente');
    if (!state || state.coverage7 < 4) missing.push('el estado diario de varios días');
    const risks = [];
    if (badFollow.length) risks.push('Molestias al día siguiente: revisar antes de subir.');
    if (verdicts.filter(v => v === 'cae').length >= 2) risks.push('Dos sesiones parecidas salen peor.');
    const d = decision || { decision: 'maintain', label: DECISIONS.maintain, reasons: [] };
    const text = [
      facts.join(' '),
      missing.length ? `Falta ${missing.join(' y ')}.` : '',
      `Propuesta: ${String(d.label || DECISIONS[d.decision] || '').toLowerCase()}${nextWeekChange ? ` (${nextWeekChange})` : ''}.`,
      risks.length ? `Ojo: ${risks.join(' ')}` : '',
    ].filter(Boolean).join(' ');
    return { intended: required.map(w => w.session_objective || w.title).filter(Boolean), done: done.length, planned: required.length, facts, missing, risks, decision: d.decision, reasons: d.reasons || [], text };
  }

  // Un texto de la IA solo vale si no trae cifras que no estén en los hechos.
  function validateNarrative(text, allowedText) {
    const numbers = s => (String(s || '').match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.'));
    const allowed = new Set(numbers(allowedText));
    const extra = numbers(text).filter(x => !allowed.has(x));
    return { ok: extra.length === 0, extra };
  }

  return { POLICY, DECISIONS, CACO_LADDER, reviewResponse, cacoStep, dailyState, aerobicDrift, compareSessions, followUpsDue, weekReview, validateNarrative };
});
