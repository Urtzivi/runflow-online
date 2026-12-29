/*
 * RunFlow Planificador V2 · M1 (qué carga puede asumir hoy) y M2 (qué pide la carrera).
 *
 * Funciones puras, con la fecha dentro del snapshot y la política inyectada.
 * No inventa datos: lo desconocido queda como null y se convierte en una pregunta.
 * Los umbrales son parámetros del piloto (POLICY.version), no verdades universales.
 *
 * Snapshot (formato V2, el mismo de las pruebas de aceptación):
 *   asOf, timezone, start (lunes de la primera semana)
 *   athlete: { adult, walk30, knownPain, otherSport, bikeHours, runningBreakYears, firstRunner,
 *              coachedPerformance, qualityHistory, habitualStrength, trailExperience, zones, watchVo2,
 *              confirmedHistory: { frequency, runMin, continuousMin, weeks } }
 *   goal: { family, km, plus, minus, technical, date, priority, aim }
 *   events: [{ priority, date, km, plus, minus, technical, effort }]
 *   days: [{ day 0-6, maxMin | minutes, types[], double, fixedGym, strengthMin, terrain }]
 *   previous: [{ date, sport, minutes, completed, runSec, walkSec, rpe, pain, followUp }]
 *   signals: { pain, alteredGait, watch, state7, historicalState, poorSleep, rpeIncrements, comparisons, heat }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowPlannerV2Profile = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const POLICY = Object.freeze({
    version: 'v2-piloto-2026-12-29',
    windowsDays: [7, 28, 84],
    // Semanas mínimas orientativas hasta A según perfil de partida (piloto, a validar).
    minWeeks: {
      por_valorar: { '5K': 10, '10K': 14, media: 24, maraton: 40, trail_corto: 20, trail_largo: 44 },
      marcha: { '5K': 10, '10K': 14, media: 24, maraton: 40, trail_corto: 20, trail_largo: 44 },
      reinicio: { '5K': 8, '10K': 12, media: 20, maraton: 36, trail_corto: 16, trail_largo: 40 },
      activo: { '5K': 6, '10K': 10, media: 16, maraton: 30, trail_corto: 14, trail_largo: 34 },
      principiante: { '5K': 4, '10K': 8, media: 14, maraton: 26, trail_corto: 12, trail_largo: 30 },
      regular: { '5K': 3, '10K': 4, media: 8, maraton: 16, trail_corto: 8, trail_largo: 20 },
      avanzado: { '5K': 2, '10K': 3, media: 6, maraton: 10, trail_corto: 6, trail_largo: 14 },
      alto_rendimiento: { '5K': 2, '10K': 3, media: 5, maraton: 8, trail_corto: 5, trail_largo: 12 },
    },
    // Margen sobre el mínimo para llamarlo viable sin condiciones.
    comfortableFactor: 1.3,
    // Una B a menos de estos días de A compite con su preparación.
    bTooCloseDays: 21,
    // Dolor al día siguiente a partir del cual se para la carrera (0-10).
    followUpPainStop: 3,
  });

  const PROFILES = Object.freeze({
    por_valorar: 'Por valorar: faltan datos de seguridad o de partida',
    marcha: 'Marcha por valorar',
    reinicio: 'Reinicio',
    activo: 'Activo sin carrera',
    principiante: 'Principiante continuo',
    regular: 'Regular',
    avanzado: 'Avanzado',
    alto_rendimiento: 'Alto rendimiento',
  });

  const FAMILIES = Object.freeze({
    '5K': { label: '5K y asfalto corto', trail: false },
    '10K': { label: '10K', trail: false },
    media: { label: 'Media maratón', trail: false },
    maraton: { label: 'Maratón', trail: false },
    trail_corto: { label: 'Trail corto', trail: true },
    trail_largo: { label: 'Trail largo y ultra', trail: true },
  });

  const STATES = ['desconocida', 'adquisicion', 'estable', 'consolidada'];

  const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const toUtc = d => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, dd); };
  const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / 86400000);
  const n = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

  // Familia por distancia y desnivel si no viene dada (compatibilidad con las seis familias).
  function familyOf(goal = {}) {
    if (FAMILIES[goal.family]) return goal.family;
    const km = n(goal.km), plus = n(goal.plus) || 0;
    const trail = goal.technical && goal.technical !== 'asfalto' || (km && plus / km >= 15);
    if (trail) return km && km > 35 ? 'trail_largo' : 'trail_corto';
    if (!km) return null;
    if (km <= 7) return '5K';
    if (km <= 15) return '10K';
    if (km <= 30) return 'media';
    return 'maraton';
  }

  // ---- M1 ------------------------------------------------------------------

  function assessAthlete(snapshot = {}, policy = POLICY) {
    const a = snapshot.athlete || {};
    const h = a.confirmedHistory || null;
    const signals = snapshot.signals || {};
    const asOf = String(snapshot.asOf || snapshot.start || '').slice(0, 10);
    const evidence = [];
    const ev = (id, source, value, extra = {}) => { evidence.push({ id, source, date: asOf || null, value, ...extra }); return id; };
    const questions = [];
    const blockers = [];
    const reasons = [];

    // Evidencias declaradas (el historial introducido a mano vale aunque no haya reloj conectado).
    if (h && h.frequency !== null && h.frequency !== undefined) ev('declaracion-historial', 'entrenador', h, { coverageWeeks: n(h.weeks) });
    if (a.walk30 !== undefined) ev('declaracion-marcha', 'entrevista', a.walk30);
    if (a.knownPain !== undefined) ev('declaracion-dolor', 'entrevista', a.knownPain);
    const previous = (snapshot.previous || []).filter(Boolean).map((p, i) => ({ ...p, evidenceId: ev(`sesion-${p.date || i}`, 'registro', p) }));

    // Seguridad primero.
    const minor = a.adult === false;
    if (minor) {
      blockers.push({ code: 'S01', text: 'Es menor de edad: no se reutiliza una prescripción de adulto. La carrera la decide su entrenador o el profesional que le sigue.' });
      questions.push('¿Qué indicaciones tiene de su club, su entrenador o el profesional que le sigue?');
    }
    if (a.knownPain === true || signals.pain === 'increasing' || signals.alteredGait) {
      blockers.push({ code: 'S01', text: 'Hay dolor o una alteración de la marcha. Se para la carrera hasta revisarlo.' });
      questions.push('¿Dónde duele, desde cuándo y cómo responde al caminar?');
      if (signals.watch) reasons.push('Un buen dato del reloj no anula el dolor.');
    }
    const followUpPain = previous.find(p => p.followUp && ((n(p.followUp.pain) || 0) >= policy.followUpPainStop || p.followUp.alteredGait));
    if (followUpPain) {
      blockers.push({ code: 'S01', text: `Al día siguiente de la salida del ${followUpPain.date} hubo dolor (${followUpPain.followUp.pain}/10)${followUpPain.followUp.alteredGait ? ' y la marcha cambió' : ''}. Se para la carrera hasta revisarlo.`, evidenceIds: [followUpPain.evidenceId] });
      questions.push('¿Cómo está hoy esa molestia al caminar y al subir escaleras?');
    }
    const painUnknown = a.knownPain === null || a.knownPain === undefined;
    const walkUnknown = a.walk30 === null || a.walk30 === undefined;
    const hasRunning = Boolean(h && n(h.frequency) > 0 && n(h.runMin) > 0);
    if (painUnknown) questions.push('¿Tienes ahora algún dolor o molestia al caminar o al correr?');

    // Perfil operativo.
    let profile;
    if (minor) profile = 'por_valorar';
    else if (!hasRunning && walkUnknown) {
      profile = a.firstRunner ? 'marcha' : 'por_valorar';
      questions.push('¿Puedes caminar 30 minutos seguidos sin molestias?');
      if (!h || h.frequency === null || h.frequency === undefined) questions.push('¿Qué ejercicio haces ahora (días, minutos, desde cuándo)?');
    } else if (!hasRunning && a.walk30 === false) {
      profile = 'marcha';
      questions.push('¿Qué te impide caminar 30 minutos cómodo?');
    } else if (!hasRunning) {
      profile = a.otherSport ? 'activo' : 'reinicio';
    } else {
      const freq = n(h.frequency), runMin = n(h.runMin), weeks = n(h.weeks) || 0;
      if (a.coachedPerformance && freq >= 5 && weeks >= 8) profile = 'alto_rendimiento';
      else if (a.qualityHistory && freq >= 4 && weeks >= 8) profile = 'avanzado';
      else if (freq >= 3 && runMin >= 120 && weeks >= 4) profile = 'regular';
      else profile = 'principiante';
    }
    if (painUnknown && !['por_valorar', 'marcha'].includes(profile) && !hasRunning) profile = 'por_valorar';

    // Capacidades por separado (una nota no lo desbloquea todo).
    const capacity = (state, evidenceIds = []) => ({ state, evidenceIds });
    const histIds = hasRunning ? ['declaracion-historial'] : [];
    const capacities = {
      impacto: capacity(hasRunning ? (n(h.weeks) >= 8 ? 'consolidada' : 'estable') : (profile === 'reinicio' || profile === 'activo' ? 'adquisicion' : 'desconocida'), histIds),
      continuidad: capacity(hasRunning && n(h.continuousMin) ? (n(h.continuousMin) >= 45 ? 'estable' : 'adquisicion') : 'desconocida', histIds),
      calidad: capacity(a.qualityHistory ? 'estable' : 'desconocida'),
      bajada: capacity(a.trailExperience === 'established' ? 'estable' : a.trailExperience === 'some' ? 'adquisicion' : 'desconocida'),
      fuerza: capacity(a.habitualStrength ? 'estable' : 'adquisicion'),
      recuperacion: capacity(previous.some(p => p.followUp) ? 'estable' : 'desconocida', previous.filter(p => p.followUp).map(p => p.evidenceId)),
    };
    if (a.otherSport) reasons.push(`Hace ${a.otherSport === 'bike' ? 'bici' : a.otherSport}: suma base cardiovascular, no tolerancia al impacto de correr.`);

    // Dosis de partida: última dosis repetida y tolerada (no el máximo aislado ni los minutos libres).
    const baseline = {
      frequency: hasRunning ? n(h.frequency) : 0,
      runSecWeek: hasRunning ? Math.round(n(h.runMin) * 60) : 0,
      continuousSec: hasRunning && n(h.continuousMin) ? Math.round(n(h.continuousMin) * 60) : 0,
      source: hasRunning ? 'declaracion-historial' : null,
    };
    const tolerated = previous.filter(p => p.completed && (n(p.pain) || 0) === 0 && p.followUp && (n(p.followUp.pain) || 0) === 0 && !p.followUp.alteredGait);
    const pendingFollowUp = previous.filter(p => p.completed && (p.followUp === null || p.followUp === undefined));
    if (pendingFollowUp.length) {
      questions.push(`¿Cómo te encontraste al día siguiente de ${pendingFollowUp.map(p => `la salida del ${p.date}`).join(' y ')}?`);
      reasons.push('Falta la respuesta del día siguiente: no se sube la dosis.');
    }

    const evidenceIds = [...new Set([...evidence.map(e => e.id)])];
    if (!evidenceIds.length) evidenceIds.push('sin-datos');
    reasons.unshift(`Perfil: ${PROFILES[profile]}.`);
    return {
      policyVersion: policy.version, profile, label: PROFILES[profile], minor,
      capacities, baseline, tolerated: tolerated.map(p => p.evidenceId), pendingFollowUp: pendingFollowUp.map(p => p.evidenceId),
      blockers, questions: [...new Set(questions)], reasons, evidence, evidenceIds,
      stopRunning: blockers.length > 0, noRunsUntilAnswered: ['por_valorar', 'marcha'].includes(profile),
    };
  }

  // ---- M2 ------------------------------------------------------------------

  function analyseDemands(snapshot = {}, profile, policy = POLICY) {
    const goal = snapshot.goal || {};
    const family = familyOf(goal);
    const start = String(snapshot.start || snapshot.asOf || '').slice(0, 10);
    const reasons = [];
    const gaps = [];
    const questions = [];
    const trail = family ? FAMILIES[family].trail : false;

    const daysToA = isDate(goal.date) && isDate(start) ? daysBetween(start, goal.date) : null;
    const weeksToA = daysToA === null ? null : Math.floor(daysToA / 7);
    const race = {
      family, label: family ? FAMILIES[family].label : null, date: goal.date || null, priority: goal.priority || 'A', aim: goal.aim || 'finish',
      km: n(goal.km), plus: n(goal.plus), minus: n(goal.minus), technical: goal.technical || null, daysToA, weeksToA,
    };
    if (trail && race.minus === null) { questions.push('¿Cuánto desnivel negativo tiene la carrera?'); gaps.push('descent_data'); }
    if (trail && race.plus === null) questions.push('¿Cuánto desnivel positivo tiene la carrera?');

    // Terreno: si ningún día permite trail o montaña, la brecha queda declarada.
    const days = Array.isArray(snapshot.days) ? snapshot.days : [];
    const mountain = days.some(d => (d.types || []).includes('trail') && d.terrain !== 'flat');
    if (trail && !mountain) { gaps.push('terrain'); reasons.push('No hay ningún día con acceso a montaña: la preparación de subida y bajada queda incompleta.'); }
    const descentExperience = snapshot.athlete && snapshot.athlete.trailExperience === 'established';
    if (trail && !descentExperience) { gaps.push('descent'); reasons.push('Sin experiencia bajando: la técnica de bajada va antes que el volumen.'); }
    if (trail && race.technical === 'alta' && !descentExperience) reasons.push('Carrera técnica con mucha bajada: más atención a bajar que a la velocidad.');

    // Viabilidad.
    let feasibility = 'viable';
    const minimum = family && policy.minWeeks[profile.profile] ? policy.minWeeks[profile.profile][family] : null;
    if (weeksToA === null || weeksToA < 0) { feasibility = 'review'; reasons.push('Falta la fecha de la carrera o ya ha pasado.'); }
    else if (minimum !== null && weeksToA < minimum) { feasibility = 'review'; reasons.push(`Quedan ${weeksToA} semanas y desde este punto de partida harían falta unas ${minimum}: hay que revisar el objetivo (acabar alternando marcha, otra fecha u otra prueba). Decide el atleta con su entrenador.`); }
    else if (minimum !== null && weeksToA < Math.ceil(minimum * policy.comfortableFactor)) { feasibility = 'conditional'; reasons.push(`Quedan ${weeksToA} semanas: llega justo si todo va bien. Se revisará en cada bloque.`); }
    if (profile.noRunsUntilAnswered || profile.stopRunning) { if (feasibility === 'viable') feasibility = 'conditional'; reasons.push('Hasta aclarar los datos de partida o el dolor, el objetivo queda condicionado.'); }
    if ((gaps.includes('terrain') || gaps.includes('descent')) && feasibility === 'viable') feasibility = 'conditional';

    // Otras carreras.
    const eventsConsidered = [];
    for (const e of (snapshot.events || []).filter(Boolean)) {
      const item = { date: e.date, priority: e.priority || 'C', km: n(e.km), plus: n(e.plus), minus: n(e.minus), technical: e.technical || null };
      const gap = isDate(e.date) && isDate(goal.date) ? daysBetween(e.date, goal.date) : null;
      if (item.priority === 'B' && gap !== null && gap >= 0 && gap < policy.bTooCloseDays) {
        item.impact = `A ${gap} días de la A: compromete su puesta a punto y su recuperación.`;
        if (feasibility === 'viable') feasibility = 'conditional';
        reasons.push(`La B del ${e.date} está a ${gap} días de la A: reducir su esfuerzo o revisar la participación.`);
      } else if (item.priority === 'C') {
        item.impact = 'Cuenta como entrenamiento exigente de esa semana: no se añade otra carga equivalente.';
      } else item.impact = 'Se integra en la planificación con descarga previa y vuelta gradual.';
      eventsConsidered.push(item);
    }

    // Brechas ordenadas (demanda frente a evidencia).
    const ordered = [];
    const caps = profile.capacities;
    if (caps.impacto.state === 'desconocida' || caps.impacto.state === 'adquisicion') ordered.push({ gap: 'impacto', why: 'Primero tolerar el impacto de correr.', validate: 'Dos salidas completas sin molestias al día siguiente.' });
    if (['media', 'maraton', 'trail_largo'].includes(family) && caps.continuidad.state !== 'estable') ordered.push({ gap: 'continuidad', why: 'La prueba pide mucho tiempo seguido.', validate: 'Alargar la salida más larga ya tolerada.' });
    if (trail) ordered.push({ gap: 'bajada', why: 'Bajar cuesta músculo aunque el pulso sea bajo.', validate: 'Misma bajada sencilla con apoyo estable y piernas bien al día siguiente.' });
    if (race.aim === 'time' && caps.calidad.state === 'desconocida') ordered.push({ gap: 'ritmo', why: 'Hay marca objetivo y no hay referencias recientes.', validate: 'Sesión controlada comparable.' });

    return {
      policyVersion: policy.version, race, family, descentM: race.minus, feasibility, gaps: [...new Set(gaps)], priorities: ordered,
      eventsConsidered, reasons, questions, minimumWeeks: minimum,
    };
  }

  // ---- Decisión de entrada (M1) -------------------------------------------
  // Plantillas del piloto. Siempre ritmo de conversación en llano y sin opcionales.
  // Bloques en el formato de RunFlow; recovery_after_last: false → n−1 pausas.
  const walk = (min, name) => ({ type: 'steady', name, duration_min: min, target: 'andando' });
  function cacoSession(reps, runSec, walkSec, warm = 5, cool = 5) {
    const blocks = [
      { ...walk(warm, 'Caminar para empezar'), type: 'warmup' },
      { type: 'central', name: `${reps} × (${runSec} s trotando + ${walkSec / 60} min andando)`, repetitions: reps, work_value: runSec, work_unit: 's',
        recovery_value: walkSec, recovery_unit: 's', recovery_after_last: true, target: 'RPE 2-3 · puedes hablar', recovery_target: 'andando' },
      { ...walk(cool, 'Caminar para terminar'), type: 'cooldown' },
    ];
    return blocks;
  }

  function entryPrescription(profile, policy = POLICY) {
    if (!profile || profile.stopRunning || profile.noRunsUntilAnswered) {
      return { kind: 'none', sessions: 0, reason: 'Sin carrera hasta aclarar los datos o el dolor.', questions: profile ? profile.questions : [] };
    }
    if (profile.profile === 'reinicio') return {
      kind: 'caco', sessions: 2, maxSessions: 2, minGapDays: 2, optional: false,
      runSecPerSession: 6 * 30, walkSecPerSession: 5 * 60 + 6 * 120 + 5 * 60, totalSecPerSession: 1500,
      blocks: cacoSession(6, 30, 120),
      title: 'Caminar y trotar · 25 min', objective: 'Comprobar cómo responde el cuerpo al trote suave.',
      success: 'Trote cómodo, sin molestias al terminar ni al día siguiente.',
      shorten: 'Si algo molesta, deja de trotar y termina caminando.',
      reason: 'Reinicio sin dolor y con 30 min andando tolerados: dos salidas separadas de caminar y trotar (6 min de trote a la semana).',
      policyVersion: policy.version,
    };
    if (profile.profile === 'activo') return {
      kind: 'caco', sessions: 2, maxSessions: 3, minGapDays: 2, optional: false,
      runSecPerSession: 6 * 60, walkSecPerSession: 5 * 60 + 6 * 90 + 5 * 60, totalSecPerSession: 1500,
      blocks: (() => { const b = cacoSession(6, 60, 90); b[1].name = '6 × (1 min trotando + 1 min 30 s andando)'; return b; })(),
      title: 'Caminar y trotar · 25 min', objective: 'Acostumbrar piernas y tendones al impacto; el corazón ya está entrenado.',
      success: 'Trote cómodo, sin molestias al terminar ni al día siguiente.',
      shorten: 'Si algo molesta, deja de trotar y termina caminando.',
      reason: 'Hace otro deporte con frecuencia pero no corre: caminar y trotar según tolerancia, hasta tres salidas si recupera bien. La bici no se convierte en minutos de carrera.',
      policyVersion: policy.version,
    };
    return { kind: 'running', reason: 'Ya corre: se parte de la frecuencia y la duración que sostiene.', baseline: profile.baseline, policyVersion: policy.version };
  }

  return { POLICY, PROFILES, FAMILIES, STATES, assessAthlete, analyseDemands, entryPrescription, familyOf, daysBetween };
});
