/*
 * RunFlow Planificador V2 · M3 (método) y M4 (temporada y semana), y la ruta común.
 *
 *   planPreview(snapshot) → { profile, race, review, method, season, week, audit }
 *
 * Funciones puras: sin red ni escrituras. La semana parte de la última dosis repetida y
 * tolerada; tener más días libres no sube la dosis. Cada sesión sale con bloques, objetivo,
 * señal de éxito y cómo acortarla, y el auditor revisa el resultado final.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./planner-v2-profile.js'), require('./planner-v2-response.js'), require('./planner-v2-audit.js'));
  } else root.RunflowPlannerV2 = factory(root.RunflowPlannerV2Profile, root.RunflowPlannerV2Response, root.RunflowPlannerV2Audit);
})(typeof self !== 'undefined' ? self : this, function (M, R, A) {
  'use strict';

  const POLICY = Object.freeze({
    version: 'v2-piloto-2026-12-29',
    initiationStrengthSec: 20 * 60,
    strengthSec: 30 * 60,
    roundSec: 5 * 60,
    reduceFactor: 0.8,
    // Sesión de calidad de referencia (umbral controlado por sensaciones, sin ritmos ni pulsos).
    qualityWarmSec: 12 * 60, qualityReps: 3, qualityWorkSec: 6 * 60, qualityRestSec: 2 * 60, qualityCoolSec: 10 * 60,
  });

  const INITIATION = ['reinicio', 'activo'];
  const n = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const addDays = A.addDays;
  const floorTo = (sec, step) => Math.max(0, Math.floor(sec / step) * step);

  // ---- Días ----------------------------------------------------------------
  function normaliseDays(days) {
    return [0, 1, 2, 3, 4, 5, 6].map(index => {
      const d = (days || []).find(x => Number(x && x.day) === index) || {};
      const minutes = n(d.maxMin ?? d.minutes) || 0;
      const types = Array.isArray(d.types) ? d.types.slice() : [];
      return {
        day: index, maxSec: Math.round(minutes * 60), types, double: Boolean(d.double), fixedGym: Boolean(d.fixedGym || d.gym),
        strengthSec: n(d.strengthMin ?? d.strength_minutes) ? Math.round(n(d.strengthMin ?? d.strength_minutes) * 60) : 0,
        terrain: d.terrain || null,
      };
    });
  }
  const canRun = d => d.maxSec > 0 && !d.fixedGym && (d.types.includes('run') || d.types.includes('trail'));
  const canTrail = d => d.maxSec > 0 && !d.fixedGym && d.types.includes('trail') && d.terrain !== 'flat';
  const canStrength = d => d.maxSec > 0 && d.types.includes('strength');

  // ---- Sesiones (formato RunFlow) -------------------------------------------
  const meta = extra => ({ type: 'runflow_meta', planner: 'v2', policy_version: POLICY.version, ...extra });
  function workout(date, sport, title, blocks, info) {
    const facts = A.sessionFacts({ sport, workout_date: date, blocks });
    return {
      workout_date: date, sport, title, blocks: [...blocks, meta({ method: info.method, reason: info.reason })],
      planned_duration_min: Math.round(facts.totalSec / 60 * 100) / 100, is_strength: sport === 'Strength',
      session_objective: info.objective, summary: info.summary || info.objective, purpose: info.success,
      priority: info.hard ? 'A' : 'B', optional: false,
      v2: { method: info.method, success: info.success, shorten: info.shorten, reason: info.reason, evidenceIds: info.evidenceIds || [] },
    };
  }
  function cacoWorkout(date, step, reason, evidenceIds) {
    const blocks = [
      { type: 'warmup', name: 'Caminar para empezar', duration_min: 5, target: 'andando' },
      { type: 'central', name: `${step.reps} × (${step.run} s trotando + ${step.walk} s andando)`, repetitions: step.reps, work_value: step.run, work_unit: 's',
        recovery_value: step.walk, recovery_unit: 's', recovery_after_last: true, target: 'RPE 2-3 · puedes hablar', recovery_target: 'andando' },
      { type: 'cooldown', name: 'Caminar para terminar', duration_min: 5, target: 'andando' },
    ];
    return workout(date, 'Run', `Caminar y trotar · ${Math.round(A.sessionFacts({ sport: 'Run', blocks }).totalSec / 60)} min`, blocks, {
      method: 'caco', reason, evidenceIds,
      objective: 'Acostumbrar el cuerpo al trote suave, en llano y a ritmo de conversación.',
      success: 'Trote cómodo, sin molestias al terminar ni al día siguiente.',
      shorten: 'Si algo molesta, deja de trotar y termina caminando.',
    });
  }
  function easyWorkout(date, sec, kind, reason, evidenceIds, long = false) {
    const trail = kind === 'trail';
    const blocks = [{ type: 'central', name: long ? 'Salida larga suave' : 'Rodaje suave', repetitions: 1, work_value: sec, work_unit: 's', target: 'RPE 3 · puedes hablar' }];
    return workout(date, trail ? 'TrailRun' : 'Run', `${long ? 'Salida larga' : 'Rodaje suave'} · ${Math.round(sec / 60)} min${trail ? ' por montaña' : ''}`, blocks, {
      method: long ? 'larga_tolerada' : 'rodaje_facil', reason, evidenceIds,
      objective: long ? 'Sostener el tiempo de salida más largo que ya toleras.' : 'Sumar tiempo corriendo sin cansarse.',
      success: 'Puedes hablar todo el rato y al día siguiente estás como siempre.',
      shorten: 'Si las piernas pesan, acorta lo que haga falta: mejor menos que forzar.',
    });
  }
  function qualityWorkout(date, reason, evidenceIds) {
    const p = POLICY;
    const blocks = [
      { type: 'warmup', name: 'Calentar suave', duration_min: p.qualityWarmSec / 60, target: 'RPE 3' },
      { type: 'central', name: `${p.qualityReps} × ${p.qualityWorkSec / 60} min controlados`, repetitions: p.qualityReps, work_value: p.qualityWorkSec / 60, work_unit: 'm',
        recovery_value: p.qualityRestSec / 60, recovery_unit: 'm', recovery_after_last: false, target: 'RPE 6-7 · cómodo-duro, sin llegar al máximo', recovery_target: 'trote suave' },
      { type: 'cooldown', name: 'Soltar', duration_min: p.qualityCoolSec / 60, target: 'RPE 2-3' },
    ];
    return workout(date, 'Run', `Bloques controlados · ${Math.round(A.sessionFacts({ sport: 'Run', blocks }).totalSec / 60)} min`, blocks, {
      method: 'umbral_controlado', reason, evidenceIds, hard: true,
      objective: 'Ritmo sostenible: aguantar un esfuerzo cómodo-duro sin que el último bloque se dispare.',
      success: 'Los tres bloques salen parecidos y el último no es un máximo.',
      shorten: 'Si se desborda en el segundo bloque, termina suave y no hagas el tercero.',
    });
  }
  function strengthWorkout(date, sec, reason, fixed = false) {
    const blocks = [{ type: 'steady', name: fixed ? 'Fuerza en el gimnasio (cita fija)' : 'Fuerza técnica', duration_min: sec / 60, target: fixed ? 'según su entrenador' : 'RPE 4-5 · técnica antes que carga' }];
    return workout(date, 'Strength', fixed ? `Gimnasio · ${Math.round(sec / 60)} min` : `Fuerza técnica · ${Math.round(sec / 60)} min`, blocks, {
      method: fixed ? 'fuerza_fija' : 'fuerza_iniciacion', reason,
      objective: fixed ? 'Cita fija del gimnasio: se respeta y se cuenta en la semana.' : 'Aprender los movimientos básicos (sentadilla, zancada, gemelo, tronco) con poca carga.',
      success: 'Movimientos limpios y sin molestias.',
      shorten: 'Quita la última serie si la técnica empeora.',
    });
  }

  // ---- M3: método ----------------------------------------------------------
  function chooseMethods(profile, race, review, snapshot = {}) {
    const a = snapshot.athlete || {};
    const stop = profile.stopRunning || profile.noRunsUntilAnswered || review.decision === 'review';
    const reduce = review.decision === 'reduce';
    const qualityOk = !stop && !reduce && a.qualityHistory && ['avanzado', 'alto_rendimiento'].includes(profile.profile);
    const qualityCount = qualityOk ? (profile.profile === 'alto_rendimiento' ? 2 : 1) : 0;
    const trail = race.family && M.FAMILIES[race.family].trail;
    const methods = [];
    if (stop) methods.push({ method: 'sin_carrera', why: 'Primero aclarar el dolor o los datos que faltan.' });
    else if (INITIATION.includes(profile.profile)) methods.push({ method: 'caco', why: 'Sin tolerancia demostrada al impacto: caminar y trotar.', alternative: 'Solo caminar si aparece cualquier molestia.' });
    else {
      methods.push({ method: 'rodaje_facil', why: 'Mantener lo que ya sostiene.', alternative: 'Bajar una salida si la recuperación no llega.' });
      methods.push({ method: 'larga_tolerada', why: 'Sostener la salida más larga tolerada, sin alargarla hasta ver respuesta.' });
      if (qualityCount) methods.push({ method: 'umbral_controlado', why: 'Tiene historial de calidad: un estímulo controlado y recuperable.', alternative: 'Progresivos cortos si llega cansado.' });
    }
    const descentOk = a.trailExperience === 'established';
    if (trail && !stop && !INITIATION.includes(profile.profile)) {
      methods.push(descentOk
        ? { method: 'montana_tolerada', why: 'Ya tiene experiencia en montaña: la salida larga va por terreno parecido al de la carrera si se puede.' }
        : { method: 'bajada_pendiente', why: 'Sin experiencia bajando: la bajada se introduce más adelante, breve, en fresco y en terreno sencillo.' });
    }
    return { methods, qualityCount, reduce, stop, trail, descentOk, policyVersion: POLICY.version };
  }

  // ---- M4: temporada provisional -------------------------------------------
  function buildSeason(profile, race) {
    const weeks = race.weeksToA;
    if (weeks === null || weeks < 1) return { weeks: weeks || 0, phases: [], provisional: true };
    const initiation = INITIATION.includes(profile.profile) || ['marcha', 'por_valorar'].includes(profile.profile);
    const plan = [];
    let rest = weeks;
    const take = (key, label, count, exit) => { const w = Math.max(0, Math.min(rest, count)); if (w) { plan.push({ key, label, weeks: w, exit }); rest -= w; } };
    const taper = weeks >= 8 ? (['maraton', 'trail_largo'].includes(race.family) ? 2 : 1) : 0;
    rest -= taper + 1;
    if (initiation) take('adaptacion', 'Adaptación', Math.max(2, Math.round(weeks * 0.35)), 'Repetir el estímulo con comodidad y recuperación confirmada.');
    take('base', 'Base', Math.round(rest * 0.5), 'Constancia y sensaciones estables con la misma dosis.');
    take('desarrollo', 'Desarrollo', Math.round(rest * 0.6), 'La sesión de referencia responde sin coste excesivo.');
    take('especifica', 'Específica', rest, 'Cubrir las demandas clave sin reproducir toda la carrera.');
    if (taper) plan.push({ key: 'puesta_a_punto', label: 'Puesta a punto', weeks: taper, exit: 'Llegar fresco.' });
    plan.push({ key: 'competicion', label: 'Competición', weeks: 1, exit: 'Evaluación posprueba antes del siguiente ciclo.' });
    return { weeks, phases: plan, provisional: true, note: 'Previsión revisable: no se avanza de fase por fecha, sino por respuesta.' };
  }

  // ---- M4: semana ------------------------------------------------------------
  // Elige k días de la lista maximizando la separación mínima entre ellos (con la semana siguiente en cuenta).
  function pickSpread(candidates, k, minGap, mustInclude = null) {
    const list = candidates.slice().sort((a, b) => a - b);
    let best = null;
    const score = combo => {
      let min = Infinity;
      for (let i = 1; i < combo.length; i++) min = Math.min(min, combo[i] - combo[i - 1]);
      if (combo.length > 1) min = Math.min(min, combo[0] + 7 - combo[combo.length - 1]);
      return combo.length > 1 ? min : 7;
    };
    const walk = (start, combo) => {
      if (combo.length === k) {
        if (mustInclude !== null && !combo.includes(mustInclude)) return;
        for (let i = 1; i < combo.length; i++) if (combo[i] - combo[i - 1] < minGap) return;
        const s = score(combo);
        if (!best || s > best.s) best = { combo: combo.slice(), s };
        return;
      }
      for (let i = start; i < list.length; i++) { combo.push(list[i]); walk(i + 1, combo); combo.pop(); }
    };
    walk(0, []);
    return best ? best.combo : null;
  }

  function buildNextWeek({ snapshot, profile, race, review, method }) {
    const start = String(snapshot.start).slice(0, 10);
    const days = normaliseDays(snapshot.days);
    const a = snapshot.athlete || {};
    const date = i => addDays(start, i);
    const sessions = [];
    const notes = [];
    const used = new Map(); // día → segundos usados
    const put = (dayIdx, w) => { sessions.push(w); used.set(dayIdx, (used.get(dayIdx) || 0) + Math.round(A.sessionFacts(w).totalSec)); };
    const free = d => d.maxSec - (used.get(d.day) || 0);

    // 1. Citas fijas.
    days.filter(d => d.fixedGym && d.maxSec > 0).forEach(d => put(d.day, strengthWorkout(date(d.day), Math.min(d.strengthSec || d.maxSec, d.maxSec), 'Cita fija del gimnasio en la ficha.', true)));
    const hasFixedGym = sessions.length > 0;

    // 2. Días bloqueados por el fin de semana anterior y por carreras C de la semana.
    const prevDay = addDays(start, -1);
    const prevImpact = (snapshot.previous || []).some(p => p && p.date === prevDay && /run|trail/i.test(String(p.sport || '')) && p.completed !== false);
    const prevHard = (snapshot.previous || []).some(p => p && p.date === prevDay && (p.hard || /hard|race/i.test(String(p.effort || ''))));
    const cEvents = (snapshot.events || []).filter(e => e && e.priority === 'C' && e.date >= start && e.date <= date(6));
    const eventDays = new Set(cEvents.map(e => A.dayIndex(e.date)));
    const noHard = new Set([...eventDays].flatMap(i => [i - 1, i, i + 1]).filter(i => i >= 0 && i <= 6));
    if (prevHard) noHard.add(0);

    if (method.stop) {
      notes.push('Sin carrera esta semana: primero hay que resolver lo pendiente.');
      return { start, sessions, notes, decision: review.decision };
    }

    // 3. Carrera.
    const runDays = days.filter(d => canRun(d) && !eventDays.has(d.day));
    if (INITIATION.includes(profile.profile)) {
      const step = R.cacoStep(snapshot.previous, review.decision);
      const probe = cacoWorkout(date(0), step, '', []);
      const need = A.sessionFacts(probe).totalSec;
      const eligible = runDays.filter(d => free(d) >= need && !(d.day === 0 && prevImpact)).map(d => d.day);
      const entry = M.entryPrescription(profile);
      let k = Math.min(entry.sessions || 2, eligible.length);
      let chosen = null;
      while (k > 0 && !(chosen = pickSpread(eligible, k, 2))) k--;
      if (!chosen || !chosen.length) notes.push('No hay dos días separados con tiempo suficiente: revisar la agenda.');
      else {
        if (chosen.length < (entry.sessions || 2)) notes.push(`Solo cabe ${chosen.length} salida con un día de descanso entre medias.`);
        const reason = `${entry.reason} Escalón ${step.index + 1}: ${step.reps} × (${step.run} s + ${step.walk} s).`;
        chosen.forEach(i => put(i, cacoWorkout(date(i), step, reason, profile.evidenceIds)));
      }
      // Fuerza técnica de iniciación: una como mucho, en un día sin carrera, si no hay ya gimnasio.
      if (!hasFixedGym && n(snapshot.requestedStrength) !== 0) {
        const runSet = new Set(chosen || []);
        const slot = days.filter(d => canStrength(d) && !d.fixedGym && !runSet.has(d.day) && free(d) >= 15 * 60)
          .sort((x, y) => Math.min(...[...runSet].map(r => Math.abs(r - y.day)), 9) - Math.min(...[...runSet].map(r => Math.abs(r - x.day)), 9) || x.day - y.day)[0];
        if (slot) put(slot.day, strengthWorkout(date(slot.day), Math.min(POLICY.initiationStrengthSec, floorTo(free(slot), 60)), 'Fuerza técnica de iniciación si encaja: 15-20 min.'));
      }
      return { start, sessions, notes, decision: review.decision, step };
    }

    // Ya corre: parte de la frecuencia y el volumen que sostiene, no de los minutos libres.
    const base = profile.baseline;
    const factor = method.reduce ? POLICY.reduceFactor : 1;
    let frequency = Math.max(1, base.frequency - (cEvents.length ? 1 : 0) - (method.reduce ? 1 : 0));
    const weekly = Math.round(base.runSecWeek * factor * (cEvents.length ? (base.frequency - 1) / base.frequency : 1));
    const continuous = base.continuousSec || Math.round(weekly / Math.max(1, base.frequency));
    const eligible = runDays.filter(d => free(d) >= 15 * 60).map(d => d.day);
    frequency = Math.min(frequency, eligible.length);
    if (!eligible.length) { notes.push('No hay días con tiempo para correr.'); return { start, sessions, notes, decision: review.decision }; }
    // Salida larga primero: el día con más tiempo (a igualdad, el más tardío: fin de semana).
    const longDay = eligible.slice().sort((x, y) => free(days[y]) - free(days[x]) || y - x)[0];
    let chosen = null;
    for (let k = frequency; k > 0 && !chosen; k--) chosen = pickSpread(eligible, k, k >= 4 ? 1 : 2, longDay) || pickSpread(eligible, k, 1, longDay);
    chosen = chosen || [longDay];
    const perSession = Math.round(weekly / chosen.length);
    const hasLong = continuous > perSession + 10 * 60;
    const longSec = floorTo(Math.min(hasLong ? continuous : perSession, continuous, free(days[longDay])), hasLong ? 60 : POLICY.roundSec);
    const others = chosen.filter(i => i !== longDay);
    // Calidad: lejos de la larga, de carreras C y de otro día exigente.
    const hardDays = new Set([longDay]);
    const quality = [];
    const qualitySec = A.sessionFacts(qualityWorkout(date(0), '', [])).totalSec;
    for (let q = 0; q < method.qualityCount; q++) {
      const pick = others.filter(i => !quality.includes(i) && !noHard.has(i) && free(days[i]) >= qualitySec && ![...hardDays].some(h => Math.abs(h - i) <= 1))
        .sort((x, y) => Math.abs(x - 2.5) - Math.abs(y - 2.5) || x - y)[0];
      if (pick === undefined) break;
      quality.push(pick); hardDays.add(pick);
    }
    const easyDays = others.filter(i => !quality.includes(i));
    const remaining = Math.max(0, weekly - longSec - quality.length * qualitySec);
    const each = easyDays.length ? remaining / easyDays.length : 0;
    const trailLong = method.trail && method.descentOk && canTrail(days[longDay]);
    const why = `Parte de lo que ya sostiene: ${base.frequency} salidas y ${Math.round(base.runSecWeek / 60)} min a la semana${method.reduce ? ', reducido por cansancio' : ''}.`;
    put(longDay, easyWorkout(date(longDay), longSec, trailLong ? 'trail' : 'run', why, profile.evidenceIds, hasLong));
    quality.forEach(i => put(i, qualityWorkout(date(i), 'Estímulo prioritario con historial de calidad.', profile.evidenceIds)));
    easyDays.forEach(i => {
      const sec = floorTo(Math.min(each, continuous, free(days[i])), POLICY.roundSec);
      if (sec >= 15 * 60) put(i, easyWorkout(date(i), sec, 'run', why, profile.evidenceIds));
    });

    // Fuerza.
    if (!hasFixedGym) {
      const wanted = Math.min(n(snapshot.requestedStrength) ?? 1, a.habitualStrength ? 2 : 1);
      const runSet = new Set(chosen);
      const slots = days.filter(d => canStrength(d) && !runSet.has(d.day) && free(d) >= POLICY.strengthSec && !hardDays.has(d.day + 1)).map(d => d.day);
      const fallback = days.filter(d => canStrength(d) && !quality.includes(d.day) && d.day !== longDay && free(d) >= POLICY.strengthSec && !hardDays.has(d.day + 1)).map(d => d.day);
      const picked = (slots.length >= wanted ? slots : [...new Set([...slots, ...fallback])]).slice(0, wanted);
      picked.forEach(i => put(i, strengthWorkout(date(i), POLICY.strengthSec, a.habitualStrength ? 'Fuerza habitual: se mantiene.' : 'Fuerza básica: patrones sencillos, sin carga máxima ni saltos.')));
    }
    return { start, sessions, notes, decision: review.decision };
  }

  // ---- Ruta común ------------------------------------------------------------
  function planPreview(snapshot = {}) {
    const profile = M.assessAthlete(snapshot);
    const race = M.analyseDemands(snapshot, profile);
    const review = R.reviewResponse(snapshot, profile);
    const method = chooseMethods(profile, race.race, review, snapshot);
    const season = buildSeason(profile, race.race);
    const week = buildNextWeek({ snapshot, profile, race: race.race, review, method });
    const auditDays = normaliseDays(snapshot.days).map(d => ({ day: d.day, minutes: d.maxSec / 60, types: d.types, ...(d.fixedGym ? { strength_minutes: d.strengthSec / 60 || d.maxSec / 60, gym: true } : {}) }));
    const audit = A.auditWeek({
      weekStart: week.start, workouts: week.sessions, days: auditDays,
      previous: (snapshot.previous || []).map(p => ({ ...p, workout_date: p.date, sport: p.sport })),
      restrictions: profile.stopRunning ? { stopRunning: true, reason: 'hay dolor o una restricción activa' } : null,
    });
    return { policyVersion: POLICY.version, profile, race, review, method, season, week, audit };
  }

  return { POLICY, normaliseDays, chooseMethods, buildSeason, buildNextWeek, planPreview, pickSpread };
});
