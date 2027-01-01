/* RunFlow · Secuencia común de una sesión (auditoría de arquitectura, entrega 1).
 * Una sola lectura de los bloques para todo el recorrido: generador, verificador (workout-facts), exportación a
 * Intervals y app del atleta (gráfico, paso a paso y tipo de sesión). Así una sesión no cambia de duración, gesto
 * (correr/andar), pausas ni clase según quién la mire.
 *
 * Reglas (las mismas que ejecuta el reloj con el formato «Nx» de Intervals):
 * - Bloque principal con repeticiones: cada repetición = trabajo + su recuperación, también la última y también
 *   con una sola repetición (si la recuperación tiene duración).
 * - Gesto: andar si el bloque lo dice (kind/work_kind/recovery_kind = 'walk') o su texto es de andar sin correr.
 *   Una pausa sin gesto declarado es de carrera (trote), nunca se inventa que se anda.
 * - Bloques en km: duración desconocida (known=false); no se estima.
 * - El título no decide nada: solo es respaldo cuando no hay bloques.
 * Funciones puras, sin DOM. Navegador: window.RunflowSessionSequence; servidor: require. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowSessionSequence = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const WALK = /\b(andar|andando|caminar|caminando|camina|walk|walking|paseo)\b/;
  const RUN_WORD = /correr|trote|run/;
  const r2 = v => Math.round(v * 100) / 100;
  // Nivel de un objetivo escrito (zona, RPE, palabra de intensidad). Una sola definición para el verificador
  // (workout-facts) y la app del atleta. Intenso = zona ≥ 4, RPE ≥ 7 o palabra de trabajo intenso.
  const HARD_ZONE = /\bz\s*[4-7]\b|umbral|threshold|vo2|series|fuerte|hard|sprint/i;
  const HARD_RPE = 7;
  const rpeIn = text => { const m = String(text || '').match(/RPE\s*(\d+(?:[.,]\d+)?)(?:\s*[-–a]\s*(\d+(?:[.,]\d+)?))?/i); if (!m) return null; const v = Number(String(m[2] || m[1]).replace(',', '.')); return Number.isFinite(v) ? v : null; };
  function targetLevel(text) {
    const t = String(text || '');
    const zones = [...t.matchAll(/\bz\s*([1-7])(?:\s*-\s*z?\s*([1-7]))?/gi)].map(m => Number(m[2] || m[1]));
    const zone = zones.length ? Math.max(...zones) : null;
    const rpe = rpeIn(t);
    const keyword = HARD_ZONE.test(t.replace(/\bz\s*[1-7](\s*-\s*z?\s*[1-7])?/gi, ''));
    return { zone, rpe, keyword, hard: (zone !== null && zone >= 4) || keyword || (rpe !== null && rpe >= HARD_RPE) };
  }

  const minutesOf = (value, unit) => {
    const v = num(value);
    if (v === null) return 0;
    const u = String(unit || 'm').toLowerCase();
    if (u === 'km') return null;
    return u === 's' ? v / 60 : v;
  };
  const isWalkText = text => WALK.test(norm(text)) && !RUN_WORD.test(norm(text));
  const blockIsWalk = b => b.kind === 'walk' || isWalkText(`${b.target || ''} ${b.name || ''}`);
  const recoveryIsWalk = b => b.recovery_kind === 'walk' || WALK.test(norm(b.recovery_target || ''));
  const realBlocks = w => (Array.isArray(w && w.blocks) ? w.blocks : []).filter(b => b && typeof b === 'object' && b.type !== 'runflow_meta' && b.type !== 'strength');

  // Pasos en orden: { role, gesture: 'run'|'walk', minutes, target, block, rep, reps }.
  function sessionSequence(workout) {
    const steps = [];
    let known = true;
    // Minutos exactos por paso (sin redondear cada tramo: 12 × (20" + 20") = 8 min justos); se redondea solo el total.
    const push = (role, gesture, minutes, target, block, rep = 0, reps = 1) => { if (minutes > 0) steps.push({ role, gesture, minutes, target: target || '', block, rep, reps }); };
    realBlocks(workout).forEach((b, i) => {
      if (b.type === 'warmup' || b.type === 'cooldown') {
        push(b.type, blockIsWalk(b) ? 'walk' : 'run', num(b.duration_min) || 0, b.target, i);
      } else if (b.type === 'activation') {
        const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
        for (let r = 0; r < reps; r += 1) {
          push('activation', 'run', (num(b.work_sec) || 0) / 60, b.target, i, r, reps);
          push('activation_recovery', 'run', (num(b.recovery_sec) || 0) / 60, b.recovery_target, i, r, reps);
        }
      } else if (b.type === 'steady') {
        const m = num(b.duration_min) !== null ? num(b.duration_min) : minutesOf(b.work_value, b.work_unit);
        if (m === null) { known = false; return; }
        push('main', blockIsWalk(b) ? 'walk' : 'run', m, b.target, i);
      } else if (b.type === 'central') {
        const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
        const work = minutesOf(b.work_value, b.work_unit);
        const rec = minutesOf(b.recovery_value, b.recovery_unit);
        if (work === null || rec === null) { known = false; return; }
        const workGesture = b.work_kind === 'walk' ? 'walk' : 'run';
        const recGesture = recoveryIsWalk(b) ? 'walk' : 'run';
        for (let r = 0; r < reps; r += 1) {
          push('work', workGesture, work, b.target, i, r, reps);
          push('recovery', recGesture, rec, b.recovery_target, i, r, reps);
        }
      }
    });
    const sum = g => r2(steps.filter(s => !g || s.gesture === g).reduce((a, s) => a + s.minutes, 0));
    return { steps, known, has_blocks: realBlocks(workout).length > 0, total: known ? sum() : null, run: known ? sum('run') : null, walk: known ? sum('walk') : null };
  }

  // Caminar y correr por la ESTRUCTURA: cada repetición de carrera del bloque principal lleva su recuperación andando
  // (con duración). No mira el título. La longitud de los tramos la decide el protocolo, no esta función.
  function isWalkRunSequence(seq) {
    if (!seq || !seq.known) return false;
    const works = seq.steps.filter(s => s.role === 'work' && s.gesture === 'run');
    // Series intensas con pausa andando no son caminar y correr (p. ej. 6 × 2' Z5 + 2' andando).
    if (works.some(s => targetLevel(s.target).hard)) return false;
    const walkRecs = seq.steps.filter(s => s.role === 'recovery' && s.gesture === 'walk');
    return works.length > 0 && walkRecs.length > 0 && works.every(w => walkRecs.some(r => r.block === w.block));
  }

  // Duración de la sesión que muestran todas las vistas: la de los bloques cuando se puede medir; si no, la declarada.
  function displayMinutes(workout) {
    const seq = sessionSequence(workout);
    if (seq.has_blocks && seq.known && seq.total > 0) return { minutes: seq.total, source: 'blocks', declared: num(workout && workout.planned_duration_min) };
    const declared = num(workout && workout.planned_duration_min);
    return { minutes: declared, source: declared === null ? 'unknown' : 'declared', declared };
  }

  return { HARD_ZONE, HARD_RPE, rpeIn, targetLevel, sessionSequence, isWalkRunSequence, displayMinutes, blockIsWalk, recoveryIsWalk, isWalkText, minutesOf, realBlocks };
});
