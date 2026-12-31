'use strict';
// Construcción de eventos para Intervals.icu (antes dentro de server.js). Sin red: solo prepara el JSON.
// Limitaciones del formato (ver docs/DECISION_ENGINE_V1_1.md): no hay un objetivo «andar» propio; los tramos andando
// se escriben como paso con indicación «Andar» y sin objetivo, en lugar de inventar un ritmo de carrera.
const Facts = require('./workout-facts.js');
const Seq = require('./public/js/session-sequence.js');
function sanitiseText(value, max = 2000) { return String(value || '').trim().slice(0, max); }
function numberOrNull(value, min = -Infinity, max = Infinity) { const n = Number(value); return Number.isFinite(n) && n >= min && n <= max ? n : null; }

function intervalsEventTypeForSport(sport) {
  const value = String(sport || 'Run');
  if (value === 'Strength') return 'WeightTraining';
  if (value === 'Rest') return null;
  return value;
}

function normaliseIntervalsTarget(target, sport = 'Run') {
  let value = sanitiseText(target, 120).replace(/\s+/g, ' ').trim();
  if (!value) return sport === 'Run' || sport === 'TrailRun' ? 'Z2 Pace' : 'Z2';

  const zone = value.match(/\bZ\s*([1-7])(?:\s*-\s*Z?\s*([1-7]))?/i);
  if (zone) {
    const label = zone[2] ? `Z${zone[1]}-Z${zone[2]}` : `Z${zone[1]}`;
    if (/\b(Pace|HR)\b/i.test(value)) return value;
    if (sport === 'Run' || sport === 'TrailRun') return `${label} Pace`;
    return label;
  }

  if (/\b(Pace|HR|FTP)\b/i.test(value) || /%/.test(value) || /\d:\d{2}/.test(value)) return value;
  if (/progresiv/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z3-Z4 Pace' : '';
  if (/umbral|threshold/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z4 Pace' : '';
  if (/vo\s*[₂2]?\s*max/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z5 Pace' : '';
  if (/tempo/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z3-Z4 Pace' : '';
  if (/fuerte\s+controlad/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z4 Pace' : '';
  if (/suave|trote/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z1 Pace' : '';
  if (/aer[oó]bic/i.test(value)) return sport === 'Run' || sport === 'TrailRun' ? 'Z2 Pace' : '';
  return '';
}

function resolveIntervalsTarget(candidates, sport = 'Run') {
  for (const candidate of candidates.flat()) {
    if (candidate === null || candidate === undefined || candidate === '') continue;
    const normalised = normaliseIntervalsTarget(candidate, sport);
    if (normalised) return normalised;
  }
  return sport === 'Run' || sport === 'TrailRun' ? 'Z2 Pace' : 'Z2';
}

function intervalsDurationToken(value, unit = 'm') {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  const cleaned = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
  if (unit === 's') return `${cleaned}s`;
  if (unit === 'km') return `${cleaned}km`;
  if (unit === 'mtr') return `${cleaned}mtr`;
  return `${cleaned}m`;
}

function structuredWorkoutDurationMin(workout) {
  // Secuencia común (public/js/session-sequence.js): la misma duración que el verificador y la app del atleta.
  if (!workout || String(workout.sport || 'Run') === 'Strength') return null;
  const seq = Seq.sessionSequence(workout);
  if (!seq.has_blocks || !seq.known || !(seq.total > 0)) return null;
  return Math.round(seq.total * 100) / 100;
}

function compileIntervalsWorkoutDescription(workout) {
  const sport = String(workout && workout.sport || 'Run');
  const blocks = Array.isArray(workout && workout.blocks) ? workout.blocks : [];
  if (sport === 'Strength') return sanitiseText(workout.structured_description || workout.summary, 10000);

  const lines = [];
  const pushStep = (duration, ...targetCandidates) => {
    if (!duration) return;
    const normalised = resolveIntervalsTarget(targetCandidates, sport);
    lines.push(`- ${duration} ${normalised}`);
  };
  // Andar no es un ritmo de carrera: paso con indicación «Andar» y sin objetivo (no se inventa un «Z1 Pace»).
  const pushWalk = duration => { if (duration) lines.push(`- Andar ${duration}`); };
  const isWalkBlock = Seq.blockIsWalk, isWalkRecovery = Seq.recoveryIsWalk;  // mismo gesto que la secuencia común

  blocks.forEach(block => {
    if (!block || typeof block !== 'object') return;
    if (block.type === 'warmup') {
      const duration = intervalsDurationToken(block.duration_min, 'm');
      if (duration) {
        if (lines.length) lines.push('');
        lines.push('Calentamiento');
        if (isWalkBlock(block)) pushWalk(duration); else pushStep(duration, block.target, 'Z1');
      }
      return;
    }

    if (block.type === 'activation') {
      const reps = Math.max(1, Math.round(Number(block.repetitions || 1)));
      const work = intervalsDurationToken(block.work_sec, 's');
      const recovery = intervalsDurationToken(block.recovery_sec, 's');
      if (!work) return;
      if (lines.length) lines.push('');
      lines.push(reps > 1 ? `Activacion ${reps}x` : 'Activacion');
      pushStep(work, block.target, block.name, workout.session_objective, 'Z4');
      if (recovery) pushStep(recovery, block.recovery_target, 'Z1');
      return;
    }

    if (block.type === 'central') {
      const reps = Math.max(1, Math.round(Number(block.repetitions || 1)));
      const work = intervalsDurationToken(block.work_value, block.work_unit || 'm');
      const recovery = intervalsDurationToken(block.recovery_value, block.recovery_unit || 'm');
      if (!work) return;
      if (lines.length) lines.push('');
      const name = sanitiseText(block.name || 'Bloque principal', 100) || 'Bloque principal';
      if (reps > 1) lines.push(`${name} ${reps}x`);
      else lines.push(name);
      if (block.work_kind === 'walk') pushWalk(work); else pushStep(work, block.target, name, workout.session_objective, workout.adaptation_target, 'Z2');
      if (recovery) { if (isWalkRecovery(block)) pushWalk(recovery); else pushStep(recovery, block.recovery_target, 'Z1'); }
      return;
    }

    if (block.type === 'steady') {
      const duration = intervalsDurationToken(block.duration_min || block.work_value, block.duration_min ? 'm' : (block.work_unit || 'm'));
      if (!duration) return;
      if (lines.length) lines.push('');
      lines.push(sanitiseText(block.name || 'Bloque principal', 100) || 'Bloque principal');
      if (isWalkBlock(block)) pushWalk(duration); else pushStep(duration, block.target, block.name, workout.session_objective, workout.adaptation_target, 'Z2');
      return;
    }

    if (block.type === 'cooldown') {
      const duration = intervalsDurationToken(block.duration_min, 'm');
      if (duration) {
        if (lines.length) lines.push('');
        lines.push('Vuelta a la calma');
        if (isWalkBlock(block)) pushWalk(duration); else pushStep(duration, block.target, 'Z1');
      }
    }
  });

  const compiled = lines.join('\n').trim();
  return compiled || sanitiseText(workout.structured_description || workout.summary, 10000);
}

// Contradicciones que impiden preparar el evento (andar con objetivo intenso, horas distintas, clase dudosa…).
function exportIssues(workout) {
  return Facts.factConflicts(workout || {});
}
function buildIntervalsEvent(workout) {
  const type = intervalsEventTypeForSport(workout.sport);
  if (!type) return null;
  const issues = exportIssues(workout);
  if (issues.length) throw Object.assign(new Error(`No se prepara la sesión «${workout.title || 'Sesión'}» para Intervals: ${issues.map(x => x.text).join(' ')}`), { status: 409, code: 'INTERVALS_EXPORT_CONTRADICTION', issues });
  // Hora de la reserva o de la sesión cuando se conoce (start_date_local admite fecha y hora local); si no, 00:00.
  const start = Facts.decisionFields(workout).start_local;
  const event = {
    category: 'WORKOUT',
    start_date_local: `${workout.workout_date}T${start ? `${start}:00` : '00:00:00'}`,
    type,
    name: sanitiseText(workout.title || 'Sesion', 160),
    description: compileIntervalsWorkoutDescription(workout),
    external_id: `runflow-workout-${workout.id}`,
  };
  const load = numberOrNull(workout.planned_load, 0, 1000);
  const duration = structuredWorkoutDurationMin(workout) ?? numberOrNull(workout.planned_duration_min, 0, 2000);
  if (load !== null) event.icu_training_load = load;
  if (duration !== null) event.moving_time = Math.round(duration * 60);
  return event;
}


module.exports = { intervalsEventTypeForSport, normaliseIntervalsTarget, resolveIntervalsTarget, intervalsDurationToken, structuredWorkoutDurationMin, compileIntervalsWorkoutDescription, buildIntervalsEvent, exportIssues };
