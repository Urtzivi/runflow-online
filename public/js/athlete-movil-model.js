/* RunFlow Athlete · experiencia móvil (enero 2027). Reglas puras, sin DOM, compartidas por la app y las pruebas.
 *
 * - Bienestar de la mañana: las caras van en pantalla de «Muy cansado» a «Con energía» (orden de la maqueta),
 *   el anexo A puntúa 1 favorable → 5 desfavorable y el contrato vigente del chequeo (recovery_score) guarda
 *   1 muy fatigado → 5 muy recuperado. La traducción es explícita por etiqueta, nunca por el índice del botón.
 * - Estado de cada sesión: descanso planificado, pendiente, opcional, adaptada, interrumpida, completada,
 *   parcial, no realizada, cambiada o sin confirmar. Lo desconocido no cuenta como ausencia.
 * - Cumplimiento semanal: principales y opcionales por separado; una opcional omitida no penaliza.
 * - Instrucción frente a dosis: seguir el plan B autorizado con 3 de 5 repeticiones = instrucción cumplida y 60 %.
 * - Guía en el teléfono: tiempos con marcas temporales (restaurable), tramos por distancia con avance manual.
 * - Comparaciones 4/8/12 semanas: mismo valor de hoy, extremo antiguo medido en su fecha o ninguna variación.
 * Navegador: window.RunflowMovil · Node: require('./public/js/athlete-movil-model.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./session-sequence.js'));
  else root.RunflowMovil = factory(root.RunflowSessionSequence);
})(typeof self !== 'undefined' ? self : this, function (Seq) {
  'use strict';

  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const iso = v => String(v || '').slice(0, 10);
  const addDays = (day, n) => { const d = new Date(`${iso(day)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((new Date(`${iso(b)}T12:00:00Z`) - new Date(`${iso(a)}T12:00:00Z`)) / 86400000);
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // ---------- Bienestar de la mañana ----------
  // Orden de pantalla de la maqueta (izquierda → derecha). anexo_a: energía 1 «con energía» … 5 «agotado».
  // recovery_score: contrato vigente de /api/v2/athlete/daily-checkin (1 muy fatigado … 5 muy recuperado).
  const FACES = [
    { id: 'muy_cansado', label: 'Muy cansado', anexo_a: 5, recovery_score: 1 },
    { id: 'cansado', label: 'Cansado', anexo_a: 4, recovery_score: 2 },
    { id: 'normal', label: 'Normal', anexo_a: 3, recovery_score: 3 },
    { id: 'bien', label: 'Bien', anexo_a: 2, recovery_score: 4 },
    { id: 'con_energia', label: 'Con energía', anexo_a: 1, recovery_score: 5 },
  ];
  function faceById(id) { return FACES.find(f => f.id === id) || null; }
  // De la cara elegida al contrato: null si no hay elección (nunca un valor por defecto).
  function faceToContract(id) {
    const f = faceById(id);
    return f ? { recovery_score: f.recovery_score, energy_anexo_a: f.anexo_a, label: f.label } : null;
  }
  function contractToFace(recoveryScore) {
    const v = num(recoveryScore);
    if (v === null) return null;
    return FACES.find(f => f.recovery_score === Math.round(v)) || null;
  }
  // Preguntas voluntarias del anexo A (1 favorable · 5 desfavorable). Las etiquetas son las del anexo.
  const WELLNESS_QUESTIONS = [
    { key: 'sleep', q: '¿Cómo has dormido?', labels: ['Muy bien', 'Bien', 'Regular', 'Mal', 'Muy mal'] },
    { key: 'energy', q: '¿Cómo estás de energía?', labels: ['Con energía', 'Bien', 'Normal', 'Cansado', 'Agotado'] },
    { key: 'legs', q: '¿Cómo notas las piernas?', labels: ['Frescas', 'Bien', 'Algo cargadas', 'Cargadas', 'Muy cargadas'] },
    { key: 'stress', q: '¿Cómo estás de estrés?', labels: ['Tranquilo', 'Bien', 'Moderado', 'Alto', 'Muy estresado'] },
    { key: 'motivation', q: '¿Tienes ganas de entrenar?', labels: ['Muchas', 'Bastantes', 'Normales', 'Pocas', 'Ninguna'] },
  ];
  // Valida una respuesta 1–5; cualquier otra cosa (incluido 0 o vacío) es «sin respuesta».
  const scale5 = v => { const n = num(v); return n !== null && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };

  // ---------- Hechos de una sesión (lo que decide, leído de campos y runflow_meta) ----------
  const metaOf = w => (Array.isArray(w && w.blocks) ? w.blocks : []).find(b => b && b.type === 'runflow_meta') || {};
  function sessionFacts(w) {
    const f = (w && w.facts) || {}; // el servidor ya los calcula con workout-facts.js; si no, lectura directa
    const m = metaOf(w);
    const start = f.start_local !== undefined ? f.start_local : (w && (w.start_time || w.time_local)) ? String(w.start_time || w.time_local).slice(0, 5) : (m.start_local || null);
    return {
      start_local: start || null,
      rpe_target: f.rpe_target !== undefined ? f.rpe_target : ((w && w.rpe_target) ?? m.rpe_target ?? null),
      optional: f.optional !== undefined ? Boolean(f.optional) : Boolean((w && w.optional) || m.optional),
      participation: f.participation !== undefined ? f.participation : ((w && w.participation) || m.participation || null),
      guided_class: f.guided_class !== undefined ? f.guided_class : (m.guided_gym === true ? 'guided' : null),
      alternatives: Array.isArray(m.alternatives) ? m.alternatives : Array.isArray(w && w.alternatives) ? w.alternatives : [],
    };
  }
  const isRestWorkout = w => /rest|descanso/.test(norm(`${w && w.sport} ${w && w.title}`)) && !Seq.realBlocks(w).length;
  const isStrengthWorkout = w => Boolean(w && (w.is_strength === true || /strength|fuerza|weight|gym/.test(norm(w.sport))));

  // ---------- Estado de una sesión ----------
  // log: manual_log del dashboard · reflection: reflexión ampliada (plan_variant…) si existe.
  const STATUS_LABEL = {
    rest_planned: 'Descanso', pending: 'Pendiente', today: 'Hoy', optional: 'Opcional', optional_skipped: 'Opcional sin hacer',
    adapted: 'Adaptada', interrupted: 'Interrumpida', completed: 'Completada', partial: 'Parcial', skipped: 'No realizada',
    changed: 'Cambiada', unconfirmed: 'Por confirmar',
  };
  // Tres cosas distintas (revisión del PR 203): la INSTRUCCIÓN del entrenador (¿hizo lo que tocaba, incluida una
  // alternativa autorizada o parar ante una alarma?), la REALIZACIÓN (completa, parcial, nada) y la DOSIS (% del bloque
  // o de los minutos, solo con datos). Una sesión futura nunca está hecha, aunque el entrenador la haya adaptado.
  const altKey = a => String((a && (a.variant || a.key || a.id)) || a || '').toUpperCase();
  const isAuthorized = (w, variant) => sessionFacts(w).alternatives.some(a => altKey(a) === variant);
  function plannedMinutes(w) {
    const p = num(w && w.planned_duration_min);
    if (p && p > 0) return p;
    try { const d = Seq.displayMinutes(w); return d && d.minutes > 0 ? d.minutes : null; } catch { return null; }
  }
  function doneMinutes(w) {
    const logMin = num(w && w.manual_log && w.manual_log.actual_duration_min);
    if (logMin !== null && logMin >= 0) return logMin;
    const acts = Array.isArray(w && w.activities) ? w.activities : [];
    const sec = acts.reduce((s, a) => s + (num(a.duration_sec) || 0), 0);
    return sec > 0 ? Math.round(sec / 60) : null;
  }
  function knownDose(w, reflection) {
    const pr = num(reflection && reflection.planned_reps), dr = num(reflection && reflection.done_reps);
    if (pr && pr > 0 && dr !== null && dr >= 0) return { pct: Math.round(Math.min(1, dr / pr) * 100), basis: 'reps' };
    const rp = num(reflection && reflection.dose_pct);
    if (rp !== null && rp >= 0 && rp <= 100) return { pct: Math.round(rp), basis: 'reps' };
    const pm = plannedMinutes(w), dm = doneMinutes(w);
    if (pm && dm !== null) return { pct: Math.round(Math.min(1, dm / pm) * 100), basis: 'minutes' };
    return { pct: null, basis: null };
  }
  function sessionOutcome(w, { today, reflection = null } = {}) {
    const out = { status: 'rest_planned', instruction_followed: null, performed: null, dose_pct: null, dose_basis: null, planned_adapted: false, optional: false };
    if (!w || isRestWorkout(w)) return out;
    const day = iso(w.workout_date);
    const facts = sessionFacts(w);
    out.optional = facts.optional; out.planned_adapted = facts.participation === 'adapted';
    const ex = w.execution_status || 'planned';
    const log = w.manual_log || null;
    const variant = reflection && ['A', 'B', 'C', 'stop'].includes(reflection.plan_variant) ? reflection.plan_variant : null;
    let done = ex !== 'planned' ? ex : (log && log.status) || null; // completed | partial | skipped | changed
    if (done === 'planned') done = null;
    const dose = () => { const d = knownDose(w, reflection); out.dose_pct = d.pct; out.dose_basis = d.basis; };
    if (variant === 'stop' && done !== 'skipped') {
      // Parar ante una señal de alarma es la instrucción del anexo B: no penaliza el seguimiento.
      out.status = 'interrupted'; out.instruction_followed = true; dose();
      out.performed = out.dose_pct === 0 ? 'none' : 'partial';
      return out;
    }
    if (done === 'completed' || done === 'partial') {
      dose();
      if (variant === 'B' || variant === 'C') {
        out.status = 'adapted';
        out.instruction_followed = isAuthorized(w, variant) ? true : null;
        out.performed = out.dose_pct !== null && out.dose_pct < 100 ? 'partial' : (done === 'completed' ? 'full' : 'partial');
        return out;
      }
      if (done === 'completed') {
        out.status = 'completed'; out.performed = 'full';
        out.instruction_followed = variant === 'A' || !variant ? true : null;
        if (out.dose_basis === 'minutes') { out.dose_pct = null; out.dose_basis = null; } // completa: no se recalcula por minutos
        return out;
      }
      out.status = 'partial'; out.performed = 'partial';
      return out;
    }
    if (done === 'changed') { out.status = 'changed'; return out; }
    if (done === 'skipped') { out.status = facts.optional ? 'optional_skipped' : 'skipped'; out.performed = 'none'; return out; }
    if (day > today) { out.status = facts.optional ? 'optional' : 'pending'; return out; }
    if (day === today) { out.status = facts.optional ? 'optional' : 'today'; return out; }
    // Día pasado sin actividad ni valoración: una opcional no cuenta; lo demás queda sin confirmar (no «fallada»).
    out.status = facts.optional ? 'optional_skipped' : 'unconfirmed';
    return out;
  }
  function sessionStatus(w, opts = {}) { return sessionOutcome(w, opts).status; }
  // Sesiones que sí se hicieron (total o en parte): cuentan para la carga real, no todas como «completadas».
  const DONE = new Set(['completed', 'partial', 'changed', 'adapted', 'interrupted']);

  // ---------- Cumplimiento semanal ----------
  function weekCompliance(workouts, { today, reflections = {} } = {}) {
    const list = (workouts || []).filter(w => !isRestWorkout(w));
    const rows = list.map(w => ({ w, ...sessionOutcome(w, { today, reflection: reflections[w.id] || null }) }));
    const mains = rows.filter(r => !r.optional), opts = rows.filter(r => r.optional);
    const count = st => mains.filter(r => r.status === st).length;
    const completed = count('completed'), partial = count('partial'), adapted = count('adapted'), interrupted = count('interrupted');
    const changed = count('changed'), skipped = count('skipped');
    const optDone = opts.filter(r => DONE.has(r.status)).length;
    const unconfirmed = rows.filter(r => r.status === 'unconfirmed').length;
    const upcoming = mains.filter(r => ['pending', 'today'].includes(r.status)).length;
    const followed = mains.filter(r => r.instruction_followed === true).length;
    const pct = mains.length ? Math.round((completed / mains.length) * 100) : null; // solo opcionales: sin porcentaje
    const doses = st => mains.filter(r => r.status === st && r.dose_pct !== null).map(r => `${r.dose_pct} %`);
    const withDose = (n, st, word, unit) => { const d = doses(st); return d.length && d.length === n ? ` (${d.join(', ')} ${unit})` : ''; };
    let text;
    if (!rows.length) text = 'No hay sesiones publicadas esta semana.';
    else if (!mains.length) text = optDone ? `Has hecho ${optDone} de ${opts.length} ${opts.length === 1 ? 'sesión opcional' : 'sesiones opcionales'}.` : `Esta semana solo tienes ${opts.length === 1 ? 'una sesión opcional' : `${opts.length} sesiones opcionales`}.`;
    else {
      text = `Has completado ${completed} de ${mains.length} ${mains.length === 1 ? 'sesión prevista' : 'sesiones previstas'}.`;
      if (adapted) text += ` ${adapted === 1 ? 'Una' : adapted} con plan alternativo autorizado: instrucción cumplida${withDose(adapted, 'adapted', '', 'del bloque')}.`;
      if (partial) text += ` ${partial} parcial${partial === 1 ? '' : 'es'}${withDose(partial, 'partial', '', 'de la dosis')}.`;
      if (interrupted) text += ` ${interrupted} interrumpida${interrupted === 1 ? '' : 's'} por una señal de alarma: parar era lo indicado.`;
      if (changed) text += ` ${changed} cambiada${changed === 1 ? '' : 's'} por otra actividad.`;
      if (opts.length) text += ` Tenías también ${opts.length} ${opts.length === 1 ? 'opcional' : 'opcionales'}${optDone ? ` e hiciste ${optDone}` : ''}.`;
    }
    if (unconfirmed) text += ` ${unconfirmed === 1 ? 'Una sesión queda' : `${unconfirmed} sesiones quedan`} por confirmar.`;
    return {
      main_total: mains.length, main_done: completed, completed, partial, adapted, interrupted, changed, skipped,
      instruction_followed: followed, optional_total: opts.length, optional_done: optDone, unconfirmed, upcoming, pct, text,
    };
  }

  // ---------- Instrucción frente a dosis (anexo B) ----------
  // plan_variant: 'A' | 'B' | 'C' | 'stop' | null. planned/done: repeticiones (o minutos) del bloque de calidad.
  function doseSummary({ plan_variant = null, planned = null, done = null, authorized = [] } = {}) {
    const p = num(planned), d = num(done);
    const dose = p && p > 0 && d !== null && d >= 0 ? Math.round(Math.min(1, d / p) * 100) : null;
    const variant = ['A', 'B', 'C', 'stop'].includes(plan_variant) ? plan_variant : null;
    let followed = null;
    if (variant === 'A') followed = dose === null ? null : dose >= 100;
    else if (variant === 'stop') followed = true; // interrumpir ante una señal de alarma es la instrucción del anexo B
    else if (variant) followed = (authorized || []).some(a => altKey(a) === variant) ? true : null;
    return { plan_variant: variant, instruction_followed: followed, dose_pct: dose, recover_missing: false };
  }


  // ---------- Valoración: qué se envía al guardar (revisión PR 203) ----------
  // Solo lo que el atleta cambia respecto a lo que se abrió; el servidor conserva lo que no llega. Así una lectura
  // fallida (borrador vacío) nunca borra datos guardados. null explícito = borrar; 0 solo si el atleta dice «sin dolor».
  const EXT_KEYS = { legs: 'legs_load', focus: 'strength_focus', variant: 'plan_variant', plannedReps: 'planned_reps', doneReps: 'done_reps', privateNote: 'private_note' };
  function draftSnapshot(d) {
    return JSON.parse(JSON.stringify({ status: d.status ?? null, minutes: d.minutes ?? null, rpe: d.rpe ?? null, feeling: d.feeling ?? null, painAsked: d.painAsked ?? null, pain: d.pain ?? null, painArea: d.painArea || '', comment: d.comment || '', legs: d.legs ?? null, focus: d.focus || [], variant: d.variant ?? null, plannedReps: d.plannedReps ?? null, doneReps: d.doneReps ?? null, privateNote: d.privateNote || '' }));
  }
  const changedVal = (a, b) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  function buildLogPayload(d, { activityId = null } = {}) {
    const init = d.initial || draftSnapshot({});
    const skipped = d.status === 'skipped';
    const painOf = x => (x.painAsked === 'no' ? 0 : x.painAsked === 'yes' ? (num(x.pain) ?? null) : null);
    const pain = skipped ? null : painOf(d), initPain = painOf(init);
    // Siempre: resultado, minutos y esfuerzo (la hoja los exige). El resto, solo si ha cambiado.
    const core = { workout_id: d.workoutId || null, activity_id: activityId, status: d.status, actual_duration_min: skipped ? null : d.minutes, rpe: skipped ? null : d.rpe };
    const feeling = skipped ? null : (d.feeling ?? null);
    if (skipped || changedVal(feeling, init.feeling)) core.feeling = feeling;
    if (skipped || changedVal(pain, initPain)) core.pain = pain;
    const area = pain === 0 || skipped ? '' : (d.painArea || '');
    const initArea = initPain === 0 ? '' : (init.painArea || '');
    if (skipped || 'pain' in core || changedVal(area, initArea)) core.pain_area = area;
    if (changedVal(d.comment || '', init.comment || '')) core.comment = d.comment || '';
    const extended = {};
    for (const [k, key] of Object.entries(EXT_KEYS)) {
      const cur = k === 'privateNote' ? (d[k] || '') : k === 'focus' ? (d[k] || []) : (d[k] ?? null);
      const was = k === 'privateNote' ? (init[k] || '') : k === 'focus' ? (init[k] || []) : (init[k] ?? null);
      if (changedVal(cur, was)) extended[key] = k === 'focus' ? (cur.length ? cur : null) : k === 'privateNote' ? (cur || null) : cur;
    }
    if ('plan_variant' in extended || 'done_reps' in extended || 'planned_reps' in extended) {
      extended.instruction_followed = doseSummary({ plan_variant: d.variant, planned: d.plannedReps, done: d.doneReps, authorized: (d.facts && d.facts.alternatives) || [] }).instruction_followed;
    }
    return { core, extended };
  }
  // Destino de cada dato: el comentario va al entrenador; la nota privada, nunca.
  // ---------- Guía en el teléfono ----------
  // Pasos de la secuencia común; los tramos por distancia no tienen segundos (avance manual, nunca se estiman).
  function guideSteps(workout) {
    const seq = Seq.sessionSequence(workout);
    const blocks = Seq.realBlocks(workout);
    const label = s => {
      const walk = s.gesture === 'walk';
      if (s.role === 'warmup') return walk ? 'Camina para empezar' : 'Calentamiento';
      if (s.role === 'cooldown') return walk ? 'Termina caminando' : 'Vuelta a la calma';
      if (s.role === 'activation') return 'Progresivo';
      if (s.role === 'activation_recovery') return 'Recupera';
      if (s.role === 'work') return walk ? 'Caminar' : 'Correr';
      if (s.role === 'recovery') return walk ? 'Caminar' : 'Trote suave';
      return walk ? 'Caminar' : 'Correr';
    };
    if (seq.known) {
      return seq.steps.map(s => ({ label: label(s), gesture: s.gesture, role: s.role, target: s.target, sec: Math.round(s.minutes * 60), rep: s.role === 'work' || s.role === 'recovery' ? s.rep + 1 : null, reps: s.reps, distance_km: null }));
    }
    // Hay tramos en km: se conservan en su orden con avance manual.
    const out = [];
    blocks.forEach(b => {
      const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
      const unit = String(b.work_unit || 'm').toLowerCase();
      if (b.type === 'warmup' || b.type === 'cooldown') out.push({ label: b.type === 'warmup' ? 'Calentamiento' : 'Vuelta a la calma', gesture: Seq.blockIsWalk(b) ? 'walk' : 'run', role: b.type, target: b.target || '', sec: Math.round((num(b.duration_min) || 0) * 60), distance_km: null, rep: null, reps: 1 });
      else if (b.type === 'steady' || b.type === 'central') {
        for (let r = 0; r < (b.type === 'central' ? reps : 1); r += 1) {
          const work = unit === 'km' ? { sec: null, distance_km: num(b.work_value) } : { sec: Math.round((Seq.minutesOf(b.duration_min ?? b.work_value, b.duration_min != null ? 'm' : unit) || 0) * 60), distance_km: null };
          out.push({ label: Seq.blockIsWalk(b) ? 'Caminar' : 'Correr', gesture: Seq.blockIsWalk(b) ? 'walk' : 'run', role: 'work', target: b.target || '', ...work, rep: b.type === 'central' ? r + 1 : null, reps: b.type === 'central' ? reps : 1 });
          const rUnit = String(b.recovery_unit || 'm').toLowerCase();
          if (b.type === 'central' && num(b.recovery_value)) out.push({ label: Seq.recoveryIsWalk(b) ? 'Caminar' : 'Trote suave', gesture: Seq.recoveryIsWalk(b) ? 'walk' : 'run', role: 'recovery', target: b.recovery_target || '', sec: rUnit === 'km' ? null : Math.round((Seq.minutesOf(b.recovery_value, rUnit) || 0) * 60), distance_km: rUnit === 'km' ? num(b.recovery_value) : null, rep: r + 1, reps });
        }
      } else if (b.type === 'activation') {
        for (let r = 0; r < reps; r += 1) {
          out.push({ label: 'Progresivo', gesture: 'run', role: 'activation', target: b.target || '', sec: Math.round(num(b.work_sec) || 0), distance_km: null, rep: null, reps });
          if (num(b.recovery_sec)) out.push({ label: 'Recupera', gesture: 'run', role: 'activation_recovery', target: b.recovery_target || '', sec: Math.round(num(b.recovery_sec)), distance_km: null, rep: null, reps });
        }
      }
    });
    return out.filter(s => s.sec === null || s.sec > 0);
  }

  // Estado de la guía: { steps, index, stepStart, pausedAt, pausedMs, doneSec, status }. Todo en milisegundos de reloj.
  function guideStart(steps, now) { return { v: 1, steps, index: 0, stepStart: now, pausedAt: null, pausedMs: 0, doneSec: 0, status: steps.length ? 'running' : 'finished', startedAt: now }; }
  const stepElapsed = (st, now) => Math.max(0, ((st.pausedAt ?? now) - st.stepStart - st.pausedMs) / 1000);
  // Avanza por los tramos con tiempo que ya han terminado (p. ej. tras bloquear la pantalla). Nunca salta un tramo por distancia.
  function guideTick(state, now) {
    const st = { ...state };
    if (st.status !== 'running') return st;
    for (let guard = 0; guard < 500; guard += 1) {
      const step = st.steps[st.index];
      if (!step) { st.status = 'finished'; break; }
      if (step.sec === null) break; // tramo por distancia: espera al atleta
      const over = stepElapsed(st, now) - step.sec;
      if (over < 0) break;
      st.doneSec += step.sec;
      st.index += 1;
      st.stepStart = now - over * 1000;
      st.pausedMs = 0;
      if (st.index >= st.steps.length) { st.status = 'finished'; break; }
    }
    return st;
  }
  function guideView(state, now) {
    const st = guideTick(state, now);
    const step = st.steps[st.index] || null;
    const el = step ? stepElapsed(st, now) : 0;
    const total = st.steps.reduce((s, x) => s + (x.sec || 0), 0);
    const next = st.steps[st.index + 1] || null;
    return {
      state: st, step, next, finished: st.status === 'finished', paused: st.status === 'paused',
      manual: Boolean(step && step.sec === null),
      remaining: step && step.sec !== null ? Math.max(0, Math.ceil(step.sec - el)) : null,
      elapsed_step: Math.floor(el),
      elapsed_total: Math.floor(st.doneSec + (step ? el : 0)),
      planned_total: total,
      has_distance: st.steps.some(x => x.sec === null),
    };
  }
  function guidePause(state, now) { const st = guideTick(state, now); if (st.status !== 'running') return st; return { ...st, status: 'paused', pausedAt: now }; }
  function guideResume(state, now) { if (state.status !== 'paused') return state; return { ...state, status: 'running', pausedMs: state.pausedMs + (now - state.pausedAt), pausedAt: null }; }
  // Avance manual: solo para tramos por distancia (o cuando el atleta lo decide en un tramo por distancia).
  function guideNextManual(state, now) {
    const st = guideTick(state, now);
    const step = st.steps[st.index];
    if (!step || step.sec !== null) return st;
    const done = Math.floor(stepElapsed(st, now));
    const out = { ...st, doneSec: st.doneSec + done, index: st.index + 1, stepStart: now, pausedMs: 0, pausedAt: st.status === 'paused' ? now : null };
    if (out.index >= out.steps.length) out.status = 'finished';
    return out;
  }
  // Minutos hechos para proponer en la valoración (el atleta los confirma).
  const guideMinutes = (state, now) => Math.round(guideView(state, now).elapsed_total / 60);

  // ---------- Series y comparaciones 4/8/12 semanas ----------
  // series: [{ date, value }] con fechas reales. El valor de hoy es el último medido; el antiguo, el medido más cerca
  // de hoy − semanas (± tolerancia). Sin él no hay variación.
  function windowChange(series, weeks, { tolerance = 3 } = {}) {
    const rows = (series || []).map(p => ({ date: iso(p.date), value: num(p.value) })).filter(p => p.date && p.value !== null).sort((a, b) => a.date.localeCompare(b.date));
    if (!rows.length) return { now: null, then: null, delta: null, reason: 'sin_datos', coverage_from: null };
    const now = rows[rows.length - 1];
    const target = addDays(now.date, -7 * weeks);
    let best = null;
    for (const p of rows) { const d = Math.abs(daysBetween(p.date, target)); if (d <= tolerance && (!best || d < best.d)) best = { ...p, d }; }
    const then = best ? { date: best.date, value: best.value } : null;
    return { now, then, delta: then ? Math.round((now.value - then.value) * 10) / 10 : null, reason: then ? null : rows.length === 1 ? 'un_solo_dato' : 'sin_dato_en_esa_fecha', coverage_from: rows[0].date, target_date: target, points: rows.filter(p => p.date >= target) };
  }
  // Semanal (form.weekly): compara la semana actual con la de hace N semanas, ambas calculadas igual.
  function weeklyChange(weekly, key, weeks) {
    const rows = (weekly || []).filter(w => num(w[key]) !== null);
    if (!rows.length) return { now: null, then: null, delta: null, reason: 'sin_datos' };
    const now = rows[rows.length - 1];
    const target = addDays(now.week_start, -7 * weeks);
    const then = rows.find(w => w.week_start === target) || null;
    return { now: { date: now.week_start, value: num(now[key]) }, then: then ? { date: then.week_start, value: num(then[key]) } : null, delta: then ? num(now[key]) - num(then[key]) : null, reason: then ? null : 'sin_dato_en_esa_fecha', points: rows.filter(w => w.week_start >= target).map(w => ({ date: w.week_start, value: num(w[key]) })) };
  }

  // ---------- Marcas estimadas (5K, 10K, media y maratón) ----------
  const RACE_KEYS = [['5k', '5K', 5000], ['10k', '10K', 10000], ['media', 'Media maratón', 21097.5], ['maraton', 'Maratón', 42195]];
  function raceRows(form) {
    const coverage = Array.isArray(form && form.race_coverage) ? form.race_coverage : null;
    const races = (form && form.races) || [];
    return RACE_KEYS.map(([key, label, meters]) => {
      const cov = coverage ? coverage.find(r => r.key === key) : null;
      const r = races.find(x => x.key === key) || (cov && cov.available ? cov : null);
      if (r && num(r.seconds)) return { key, label, meters, available: true, seconds: num(r.seconds), pace_sec: num(r.pace_sec) || Math.round(num(r.seconds) / (meters / 1000)) };
      const reason = cov && cov.reason ? cov.reason : (form && form.has_data ? 'RunFlow no calcula todavía esta distancia.' : 'Faltan carreras con pulso para estimarla.');
      return { key, label, meters, available: false, seconds: null, pace_sec: null, reason };
    });
  }

  // ---------- Aprender ----------
  // Progreso por usuario: { [lessonId]: { status: 'done'|'review', attempts, last_choice, updated_at } }.
  // Abrir una lección no la marca; solo una respuesta correcta la completa. Fallar no afecta al plan ni al cumplimiento.
  function lessonAnswer(progress, lesson, choice, at) {
    const prev = (progress || {})[lesson.id] || { attempts: 0 };
    const correct = Number(choice) === Number(lesson.correct);
    const status = correct ? 'done' : (prev.status === 'done' ? 'done' : 'review');
    return { ...(progress || {}), [lesson.id]: { status, attempts: (prev.attempts || 0) + 1, last_choice: Number(choice), last_correct: correct, updated_at: at || null } };
  }
  function lessonsForSession(lessons, workout) {
    const seq = workout ? Seq.sessionSequence(workout) : null;
    const walkRun = seq ? Seq.isWalkRunSequence(seq) : false;
    const strength = workout ? isStrengthWorkout(workout) : false;
    return (lessons || []).filter(l => !l.when || (l.when === 'walk_run' && walkRun) || (l.when === 'strength' && strength) || l.when === 'any');
  }

  // ---------- Destinos de cada campo de la valoración ----------
  const FIELD_DESTINATION = {
    status: 'coach', actual_duration_min: 'coach', rpe: 'coach', feeling: 'coach', pain: 'coach', pain_area: 'coach',
    comment: 'coach', legs_load: 'coach', strength_focus: 'coach', plan_variant: 'coach', planned_reps: 'coach', done_reps: 'coach', instruction_followed: 'coach', private_note: 'athlete_only',
  };

  // Lectura de la respuesta tras guardar (frases cortas, sin culpa). Usa solo lo que el atleta ha confirmado.
  function feedbackReading(log, { rpe_target = null } = {}) {
    if (!log) return '';
    if (log.status === 'skipped') return 'Has registrado que hoy no entrenaste. Queda anotado para revisar la semana.';
    const rpe = num(log.rpe);
    const target = Array.isArray(rpe_target) ? num(rpe_target[1]) : num(rpe_target);
    const parts = [];
    if (log.status === 'partial') parts.push('Has registrado una sesión más corta de lo previsto.');
    if (rpe !== null && target !== null && rpe >= target + 2) parts.push(`La idea era un esfuerzo de ${target} sobre 10 y lo valoraste en ${rpe}. Tu entrenador lo verá antes de decidir la siguiente carga.`);
    else if (rpe !== null && rpe >= 8) parts.push('Ha costado bastante. Fíjate en cómo te levantas mañana.');
    else if (rpe !== null) parts.push('Sesión registrada. Mañana podrás comparar cómo te encuentras.');
    if (num(log.pain) !== null && num(log.pain) >= 4) parts.push('Has anotado dolor. Si sigue, cuéntaselo a tu entrenador.');
    return parts.join(' ');
  }

  return {
    FACES, faceById, faceToContract, contractToFace, WELLNESS_QUESTIONS, scale5,
    sessionFacts, isRestWorkout, isStrengthWorkout, STATUS_LABEL, sessionStatus, sessionOutcome, weekCompliance, draftSnapshot, buildLogPayload,
    doseSummary, guideSteps, guideStart, guideTick, guideView, guidePause, guideResume, guideNextManual, guideMinutes,
    windowChange, weeklyChange, raceRows, lessonAnswer, lessonsForSession, FIELD_DESTINATION, feedbackReading, addDays,
  };
});
