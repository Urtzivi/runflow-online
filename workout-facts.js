'use strict';
// Hechos de una sesión para decidir (P0, revisión de la segunda auditoría). Un solo sitio para:
// - exposición efectiva a partir de los BLOQUES (minutos corriendo, andando y totales) e intensidad por bloque;
// - contradicciones entre bloques, campos y metadatos (runflow_meta);
// - campos de decisión (hora, RPE objetivo, participación, opcional) aunque el almacenamiento solo guarde bloques;
// - qué es una clase dirigida (contexto semanal, verificador y lo que marca el generador).
// Los metadatos describen; los bloques mandan. Un metadato nunca rebaja la exposición que muestran los bloques.

const num = v => (v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
const norm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const r1 = v => Math.round(v * 10) / 10;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const realBlocks = w => (Array.isArray(w && w.blocks) ? w.blocks : []).filter(b => b && typeof b === 'object' && b.type !== 'runflow_meta');
const metaOf = w => (Array.isArray(w && w.blocks) ? w.blocks : []).find(b => b && b.type === 'runflow_meta') || {};
const hasMeta = w => (Array.isArray(w && w.blocks) ? w.blocks : []).some(b => b && b.type === 'runflow_meta');
const isStrength = w => Boolean(w && (w.is_strength === true || /strength|fuerza|weight|gym/i.test(String(w.sport || w.discipline || ''))));

// Misma lectura del deporte que el contexto semanal (el deporte manda sobre el título).
function sportDiscipline(sport, title = '') {
  const s = String(sport || '').toLowerCase();
  if (/trail/.test(s)) return 'trail';
  if (/^(run|virtualrun|treadmill)/.test(s) || /running|correr/.test(s)) return /trail|montaña|monte/.test(String(title).toLowerCase()) ? 'trail' : 'run';
  if (/ride|bike|cycl|bici/.test(s)) return 'bike';
  if (/strength|weight|gym|fuerza|crossfit/.test(s)) return 'strength';
  if (/walk|hike|paseo|caminar|senderismo/.test(s)) return 'walk';
  if (/soccer|football|futbol|fútbol/.test(s)) return 'football';
  return null;
}

const WALK = /\b(andar|andando|caminar|caminando|camina|walk|walking|paseo)\b/;
const HARD_ZONE = /\bz\s*[4-7]\b|umbral|threshold|vo2|series|fuerte|hard|sprint/i;
const minutesOf = (value, unit) => {
  const v = num(value);
  if (v === null) return 0;
  const u = String(unit || 'm').toLowerCase();
  if (u === 'km') return null;
  return u === 's' ? v / 60 : v;
};

// Exposición que describen los bloques. run/walk/total en minutos; known=false si algún bloque no se puede medir (km).
function blockExposure(w) {
  const blocks = realBlocks(w);
  const out = { has_blocks: blocks.length > 0, known: true, run: 0, walk: 0, total: 0, hard: false, hard_blocks: [], walk_run_pattern: false };
  if (!blocks.length) return { ...out, known: false, run: null, walk: null, total: null };
  blocks.forEach((b, i) => {
    const text = norm(`${b.target || ''} ${b.name || ''}`);
    const walkish = b.kind === 'walk' || (WALK.test(text) && !/correr|trote|run/.test(text));
    if (b.type === 'warmup' || b.type === 'cooldown') {
      const m = num(b.duration_min) || 0;
      if (walkish) out.walk += m; else out.run += m;
    } else if (b.type === 'activation') {
      const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
      out.run += reps * ((num(b.work_sec) || 0) + (num(b.recovery_sec) || 0)) / 60;
    } else if (b.type === 'steady') {
      const m = num(b.duration_min) !== null ? num(b.duration_min) : minutesOf(b.work_value, b.work_unit);
      if (m === null) out.known = false;
      else if (walkish) out.walk += m; else out.run += m;
      if (!walkish && HARD_ZONE.test(`${b.target || ''} ${b.name || ''}`)) { out.hard = true; out.hard_blocks.push(i); }
    } else if (b.type === 'central') {
      const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
      const work = minutesOf(b.work_value, b.work_unit);
      const rec = reps > 1 ? minutesOf(b.recovery_value, b.recovery_unit) : 0;
      const workWalk = b.work_kind === 'walk';
      const recWalk = b.recovery_kind === 'walk' || WALK.test(norm(b.recovery_target || ''));
      if (work === null) out.known = false; else if (workWalk) out.walk += reps * work; else out.run += reps * work;
      if (rec === null) out.known = false; else if (recWalk) out.walk += reps * rec; else out.run += reps * rec;
      // Caminar y correr = repeticiones de carrera separadas por recuperaciones ANDANDO (al menos 2 y con duración).
      if (!workWalk && recWalk && reps > 1 && rec > 0) out.walk_run_pattern = true;
      if (!workWalk && HARD_ZONE.test(`${b.target || ''} ${b.name || ''}`)) { out.hard = true; out.hard_blocks.push(i); }
    }
  });
  out.run = r1(out.run); out.walk = r1(out.walk); out.total = r1(out.run + out.walk);
  if (!out.known) { out.run = null; out.total = null; }
  return out;
}

// Exposición efectiva de carrera de una sesión prevista. Solo los bloques de andar rebajan los minutos de carrera;
// sin bloques medibles con andar, cuenta toda la duración (lo prudente).
function runExposureOf(w) {
  const e = blockExposure(w);
  const planned = num(w && w.planned_duration_min);
  if (e.has_blocks && e.known && e.walk > 0) return { run: e.run, walk: e.walk, total: e.total, source: 'blocks', walk_run: e.walk_run_pattern };
  const total = Math.max(planned || 0, e.known ? (e.total || 0) : 0);
  return { run: total, walk: 0, total, source: e.has_blocks ? (e.known ? 'blocks' : 'planned_blocks_unmeasurable') : 'planned', walk_run: false };
}
const isWalkRun = w => { const e = blockExposure(w); return e.known && e.walk > 0 && e.walk_run_pattern && !e.hard; };

// Campos que deciden (pueden venir arriba o en runflow_meta; el almacenamiento solo conserva los bloques).
function startCandidates(w) {
  const m = metaOf(w);
  const out = [];
  if (w && w.start_time) out.push(['start_time', String(w.start_time).slice(0, 5)]);
  if (w && w.time_local) out.push(['time_local', String(w.time_local).slice(0, 5)]);
  if (m.start_local) out.push(['runflow_meta.start_local', String(m.start_local).slice(0, 5)]);
  return out;
}
const startConflictRecorded = m => (Array.isArray(m.field_conflicts) ? m.field_conflicts : []).some(x => ['start_time', 'time_local', 'start_local'].includes(x.field));
function decisionFields(w) {
  const m = metaOf(w);
  const starts = startCandidates(w);
  const distinct = [...new Set(starts.map(x => x[1]))];
  return {
    // Varias horas distintas: no se elige una (la contradicción la marca factConflicts).
    start_local: distinct.length === 1 && !startConflictRecorded(m) ? distinct[0] : null,
    start_conflict: distinct.length > 1 || startConflictRecorded(m),
    rpe_target: (w && w.rpe_target !== undefined && w.rpe_target !== null) ? w.rpe_target : (m.rpe_target ?? null),
    participation: (w && w.participation) || m.participation || null,
    optional: Boolean((w && w.optional) || m.optional),
  };
}

// ---------- Intensidad de TODOS los componentes (calentamiento, activación, principal, repeticiones,
// recuperaciones, vuelta a la calma, objetivos de zona/RPE, RPE objetivo global y RPE del texto) ----------
// Duro = zona ≥ 4, palabra de intensidad (umbral, VO2, series, sprint…) o RPE ≥ 7: los mismos criterios que ya
// usaba el verificador (HARD_ZONE, RPE ≥ 7), ahora aplicados a cada componente. Las activaciones (progresivos,
// aceleraciones cortas) no convierten una sesión en «intensa» salvo en caminar y correr, donde no caben.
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
const EASY_LABEL = /\bsuave\b|regenera|recuperaci[oó]n activa|\beasy\b|\brecovery\b|caminar y correr|walk.?run/;
function intensityProfile(w) {
  const out = { hard: false, components: [], conflicts: [] };
  if (!w || isStrength(w)) return out;
  const name = `«${w.title || 'Sesión'}»`;
  const blocks = realBlocks(w);
  const push = (part, activity, text, index) => { const lv = targetLevel(text); out.components.push({ part, activity, text: String(text || '').trim() || null, block_index: index, ...lv }); };
  blocks.forEach((b, i) => {
    const text = norm(`${b.target || ''} ${b.name || ''}`);
    const walkish = b.kind === 'walk' || (WALK.test(text) && !/correr|trote|run/.test(text));
    if (b.type === 'warmup' || b.type === 'cooldown') push(b.type, walkish ? 'walk' : 'run', `${b.target || ''} ${b.name || ''}`, i);
    else if (b.type === 'activation') push('activation', 'run', `${b.target || ''} ${b.name || ''}`, i);
    else if (b.type === 'steady') push('main', walkish ? 'walk' : 'run', `${b.target || ''} ${b.name || ''}`, i);
    else if (b.type === 'central') {
      push('main_work', b.work_kind === 'walk' ? 'walk' : 'run', `${b.target || ''} ${b.name || ''}`, i);
      const recWalk = b.recovery_kind === 'walk' || WALK.test(norm(b.recovery_target || ''));
      if ((num(b.recovery_value) || 0) > 0 || b.recovery_target || b.recovery_kind) push('recovery', recWalk ? 'walk' : 'run', `${b.recovery_target || ''}`, i);
    }
  });
  const m = metaOf(w);
  const f = decisionFields(w);
  const rt = Array.isArray(f.rpe_target) ? Math.max(...f.rpe_target.map(Number)) : num(f.rpe_target);
  const textRpe = rpeIn(`${w.summary || ''} ${w.structured_description || ''}`);
  if (rt !== null) out.components.push({ part: 'rpe_target', activity: null, text: `RPE ${rt}`, rpe: rt, zone: null, keyword: false, hard: rt >= HARD_RPE });
  if (textRpe !== null) out.components.push({ part: 'description_rpe', activity: null, text: `RPE ${textRpe}`, rpe: textRpe, zone: null, keyword: false, hard: textRpe >= HARD_RPE });
  // Andar con objetivo de intensidad: incompatible (no se exporta como ritmo de carrera ni cuenta como recuperación).
  out.components.filter(c => c.activity === 'walk' && c.hard).forEach(c => out.conflicts.push({ code: 'WALK_TARGET_INCOMPATIBLE', text: `${name}: tramo andando (${c.part}) con objetivo de intensidad «${c.text}». Andar no puede llevar ese objetivo: hay que revisar la sesión.` }));
  // Calentamiento o vuelta a la calma intensos: contradicción con su función.
  out.components.filter(c => ['warmup', 'cooldown'].includes(c.part) && c.activity === 'run' && c.hard).forEach(c => out.conflicts.push({ code: 'INTENSITY_COMPONENT_CONFLICT', text: `${name}: ${c.part === 'warmup' ? 'calentamiento' : 'vuelta a la calma'} con objetivo intenso «${c.text}».` }));
  // Un tramo «andando» con objetivo intenso también cuenta como intensidad (si se hace como dice, es intenso).
  const runHard = out.components.filter(c => c.hard && c.part !== 'activation' && c.activity !== null);
  const globalHard = out.components.filter(c => c.hard && ['rpe_target', 'description_rpe'].includes(c.part));
  out.hard = runHard.length > 0 || globalHard.length > 0;
  // Clasificación deportiva «suave» (caminar y correr, regenerativo, suave) con intensidad en cualquier componente.
  const e = blockExposure(w);
  const walkRun = Boolean(m.walk_run) || e.walk_run_pattern;
  const easyLabel = walkRun || m.regenerative === true || EASY_LABEL.test(norm(`${w.title || ''}`));
  const anyHard = out.components.filter(c => c.hard && (c.activity !== 'walk'));
  if (easyLabel && anyHard.length) out.conflicts.push({ code: 'INTENSITY_CLASS_CONFLICT', text: `${name}: se presenta como ${walkRun ? 'caminar y correr' : 'sesión suave'} pero lleva intensidad (${anyHard.map(c => `${c.part} «${c.text}»`).join(', ')}).` });
  return out;
}

// Estructura de carrera: tramo continuo más largo corriendo y recuperaciones andando (para el protocolo de debut).
function runStructure(w) {
  let current = 0, longest = 0, recoveries = 0, minRecovery = null, known = true;
  const flushWalk = m => { if (m > 0) { longest = Math.max(longest, current); current = 0; } };
  for (const b of realBlocks(w)) {
    const text = norm(`${b.target || ''} ${b.name || ''}`);
    const walkish = b.kind === 'walk' || (WALK.test(text) && !/correr|trote|run/.test(text));
    if (['warmup', 'cooldown', 'steady'].includes(b.type)) {
      const m = b.type === 'steady' ? (num(b.duration_min) ?? minutesOf(b.work_value, b.work_unit)) : (num(b.duration_min) || 0);
      if (m === null) { known = false; continue; }
      if (walkish) flushWalk(m); else current += m;
    } else if (b.type === 'activation') {
      current += Math.max(1, Math.round(num(b.repetitions) || 1)) * ((num(b.work_sec) || 0) + (num(b.recovery_sec) || 0)) / 60;
    } else if (b.type === 'central') {
      const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
      const work = minutesOf(b.work_value, b.work_unit), rec = reps > 1 ? minutesOf(b.recovery_value, b.recovery_unit) : 0;
      if (work === null || rec === null) { known = false; continue; }
      const recWalk = b.recovery_kind === 'walk' || WALK.test(norm(b.recovery_target || ''));
      for (let i = 0; i < reps; i += 1) {
        if (b.work_kind === 'walk') flushWalk(work); else current += work;
        if (rec > 0) {
          if (recWalk) { flushWalk(rec); if (i < reps - 1) { recoveries += 1; minRecovery = minRecovery === null ? rec : Math.min(minRecovery, rec); } }
          else current += rec;
        }
      }
    }
  }
  longest = Math.max(longest, current);
  return { known, longest_run_segment: r1(longest), walk_recoveries: recoveries, min_walk_recovery: minRecovery };
}

// ---------- Exposición EJECUTADA y su calidad ----------
// measured  = medida con evidencia real suficiente (actividad del reloj de carrera continua: su duración es carrera).
// confirmed = declarada expresamente (registro manual del deportista o entrenador; minutos corriendo si los da).
// estimated = inferida de la estructura prevista (caminar y correr): nunca se extrapola por encima de lo previsto.
// unknown   = no se puede determinar razonablemente (sin duración, sin vínculo en semana de caminar y correr…).
// Extensible: otras disciplinas devuelven measured/confirmed/unknown de su duración (sin reparto correr/andar).
const RULES = (() => { try { return require('./decision-rules.js').DEFAULT_RULES; } catch { return {}; } })();
// Minutos corriendo y andando de los primeros `minutes` minutos de la sesión, en el orden previsto de sus bloques.
function prefixExposure(w, minutes) {
  let left = Math.max(0, num(minutes) || 0), run = 0, walk = 0;
  const take = (m, isWalk) => { const t = Math.min(left, Math.max(0, m)); left -= t; if (isWalk) walk += t; else run += t; };
  for (const b of realBlocks(w)) {
    if (left <= 0) break;
    const text = norm(`${b.target || ''} ${b.name || ''}`);
    const walkish = b.kind === 'walk' || (WALK.test(text) && !/correr|trote|run/.test(text));
    if (b.type === 'warmup' || b.type === 'cooldown') take(num(b.duration_min) || 0, walkish);
    else if (b.type === 'steady') take(num(b.duration_min) ?? (minutesOf(b.work_value, b.work_unit) || 0), walkish);
    else if (b.type === 'activation') take(Math.max(1, Math.round(num(b.repetitions) || 1)) * ((num(b.work_sec) || 0) + (num(b.recovery_sec) || 0)) / 60, false);
    else if (b.type === 'central') {
      const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
      const work = minutesOf(b.work_value, b.work_unit) || 0, rec = reps > 1 ? (minutesOf(b.recovery_value, b.recovery_unit) || 0) : 0;
      const recWalk = b.recovery_kind === 'walk' || WALK.test(norm(b.recovery_target || ''));
      for (let i = 0; i < reps && left > 0; i += 1) { take(work, b.work_kind === 'walk'); if (rec) take(rec, recWalk); }
    }
  }
  return { run: r1(run), walk: r1(walk) };
}
function executedExposure(unit, plan, { walkRunWeek = false, tolerance = RULES.exposure_match_tolerance ?? 0.1 } = {}) {
  const minutes = num(unit && unit.minutes);
  const running = ['run', 'trail'].includes(unit && unit.discipline);
  const base = { total_minutes: minutes, run_minutes: null, walk_minutes: null, unknown_minutes: null, quality: 'unknown', source: null, confidence: 'none', reason: null };
  if (minutes === null) return { ...base, reason: 'actividad sin duración registrada: no se puede convertir en minutos' };
  if (!running) return { ...base, quality: unit.kind === 'manual' ? 'confirmed' : 'measured', source: unit.kind === 'manual' ? 'registro_manual' : 'actividad', confidence: 'high', run_minutes: 0, walk_minutes: unit.discipline === 'walk' ? minutes : 0, unknown_minutes: 0 };
  const confirmedRun = num(unit.confirmed_run_minutes);
  if (confirmedRun !== null) { const run = Math.min(confirmedRun, minutes); return { ...base, quality: 'confirmed', source: 'confirmado', confidence: 'high', run_minutes: r1(run), walk_minutes: r1(minutes - run), unknown_minutes: 0 }; }
  const pe = plan ? runExposureOf(plan) : null;
  if (pe && pe.walk > 0 && pe.total > 0) {
    const ratio = minutes / pe.total;
    if (ratio > 1 + tolerance) return { ...base, quality: 'estimated', source: 'estructura_del_plan', confidence: 'low', run_minutes: pe.run, walk_minutes: pe.walk, unknown_minutes: r1(minutes - pe.total), reason: `más larga de lo previsto (${minutes} frente a ${pe.total} min): se cuentan solo los ${pe.run} min corriendo previstos; el resto no se sabe` };
    if (ratio < 1 - tolerance) { const p = prefixExposure(plan, minutes); return { ...base, quality: 'estimated', source: 'estructura_del_plan', confidence: 'low', run_minutes: p.run, walk_minutes: p.walk, unknown_minutes: 0, reason: `sesión parcial (${minutes} de ${pe.total} min): se supone el orden previsto de los bloques` }; }
    return { ...base, quality: 'estimated', source: 'estructura_del_plan', confidence: 'medium', run_minutes: pe.run, walk_minutes: r1(Math.max(0, minutes - pe.run)), unknown_minutes: 0, reason: 'duración como la prevista: se toman los minutos corriendo previstos (no hay registro de los tramos)' };
  }
  if (plan && pe && pe.source === 'planned_blocks_unmeasurable' && metaOf(plan).walk_run) return { ...base, unknown_minutes: minutes, reason: 'sesión de caminar y correr con bloques que no se pueden medir' };
  if (!plan && walkRunWeek) return { ...base, unknown_minutes: minutes, reason: 'actividad sin vincular en una semana de caminar y correr: no se sabe cuánto fue corriendo' };
  return { ...base, quality: unit.kind === 'manual' ? 'confirmed' : 'measured', source: unit.kind === 'manual' ? 'registro_manual' : 'actividad', confidence: 'high', run_minutes: minutes, walk_minutes: 0, unknown_minutes: 0 };
}

// Lo que sobrevive al guardar en la tabla workouts (mismos campos que normaliseWorkout del servidor): los campos de
// decisión pasan a runflow_meta y sus contradicciones quedan registradas. Sirve para pruebas de ida y vuelta.
const STORED_FIELDS = ['id', 'workout_date', 'sport', 'title', 'summary', 'structured_description', 'planned_load', 'priority', 'session_objective', 'adaptation_target', 'purpose', 'planned_duration_min', 'planned_distance_km', 'planned_elevation_m'];
function storedForm(w) {
  const src = w || {};
  const out = {};
  for (const k of STORED_FIELDS) if (src[k] !== undefined) out[k] = src[k];
  if (typeof src.is_strength === 'boolean') out.is_strength = src.is_strength;
  out.blocks = foldDecisionFields(src, Array.isArray(src.blocks) ? src.blocks.slice(0, 30) : []);
  return out;
}

// Representación canónica de lo que decide (para comparar generador, vista previa, propuesta guardada, /check y exportación).
function canonical(w) {
  const f = decisionFields(w);
  const e = blockExposure(w);
  const ip = intensityProfile(w);
  const m = metaOf(w);
  return {
    date: (w && w.workout_date) || null,
    discipline: isStrength(w) ? 'strength' : (sportDiscipline(w && w.sport, w && w.title) || null),
    is_strength: isStrength(w),
    start_local: f.start_local, start_conflict: f.start_conflict,
    rpe_target: f.rpe_target ?? null, participation: f.participation, optional: f.optional,
    guided_kind: guidedClassKind(w),
    walk_run: { by_blocks: e.walk_run_pattern && e.walk > 0, by_meta: Boolean(m.walk_run) },
    exposure: runExposureOf(w),
    duration: { declared: num(w && w.planned_duration_min), blocks: e.total },
    intensity: { hard: ip.hard, hard_parts: ip.components.filter(c => c.hard).map(c => c.part) },
    conflicts: factConflicts(w).map(c => c.code).sort(),
  };
}

// Contradicciones entre bloques, campos y metadatos. Cada una bloquea: no se sabe qué sesión se va a hacer.
function factConflicts(w) {
  const out = [];
  if (!w) return out;
  const m = metaOf(w);
  const name = `«${w.title || 'Sesión'}»`;
  const add = (code, text) => out.push({ code, text });
  if (m.walk_run) {
    const e = blockExposure(w);
    if (!e.has_blocks) add('BLOCK_META_CONFLICT', `${name}: los metadatos dicen caminar y correr, pero no hay bloques que lo muestren.`);
    else if (!e.known) add('BLOCK_META_CONFLICT', `${name}: caminar y correr con bloques que no se pueden medir.`);
    else if (!(e.walk > 0) || !e.walk_run_pattern) add('BLOCK_META_CONFLICT', `${name}: los metadatos dicen caminar y correr, pero los bloques son carrera continua (${e.run} min corriendo).`);
    if (e.hard) add('BLOCK_META_CONFLICT', `${name}: los metadatos dicen caminar y correr, pero hay bloques intensos (${e.hard_blocks.map(i => realBlocks(w)[i].target || realBlocks(w)[i].name).join(', ')}).`);
    if (e.known && num(m.run_minutes) !== null && Math.abs(num(m.run_minutes) - e.run) > 1) add('BLOCK_META_CONFLICT', `${name}: los metadatos dicen ${m.run_minutes} min corriendo y los bloques suman ${e.run}.`);
    if (e.known && num(m.walk_minutes) !== null && e.walk > 0 && num(m.walk_minutes) - e.walk > Math.max(3, e.walk * 0.25)) add('BLOCK_META_CONFLICT', `${name}: los metadatos dicen ${m.walk_minutes} min andando y los bloques ${e.walk}.`);
  }
  const starts = startCandidates(w);
  if (new Set(starts.map(x => x[1])).size > 1) add('FIELD_META_CONFLICT', `${name}: horas distintas (${starts.map(([k, v]) => `${k} ${v}`).join(', ')}).`);
  starts.filter(([, v]) => !HHMM.test(v)).forEach(([k, v]) => add('FIELD_META_CONFLICT', `${name}: hora no válida en ${k} (${v}).`));
  // Contradicciones que la normalización guardó (el campo se pierde al guardar; la contradicción no).
  (Array.isArray(m.field_conflicts) ? m.field_conflicts : []).forEach(x => add('FIELD_META_CONFLICT', `${name}: ${x.field} ${JSON.stringify(x.field_value)} frente a ${JSON.stringify(x.meta_value)} en los metadatos (registrado al normalizar).`));
  intensityProfile(w).conflicts.forEach(x => add(x.code, x.text));
  if (guidedClassKind(w) === 'conflict') add('GUIDED_CLASS_CONFLICT', `${name}: marcada como clase dirigida pero el texto dice fuerza libre o en casa. Hay que revisarla: no cuenta como la clase.`);
  if (w.rpe_target !== undefined && w.rpe_target !== null && m.rpe_target !== undefined && m.rpe_target !== null && JSON.stringify(w.rpe_target) !== JSON.stringify(m.rpe_target)) add('FIELD_META_CONFLICT', `${name}: RPE objetivo ${JSON.stringify(w.rpe_target)} frente a ${JSON.stringify(m.rpe_target)} en los metadatos.`);
  if (w.optional === false && m.optional === true) add('FIELD_META_CONFLICT', `${name}: obligatoria en el campo y opcional en los metadatos.`);
  if (w.participation && m.participation && w.participation !== m.participation) add('FIELD_META_CONFLICT', `${name}: participación «${w.participation}» frente a «${m.participation}».`);
  if (m.guided_gym === true && !isStrength(w)) add('FIELD_META_CONFLICT', `${name}: marcada como clase dirigida pero no es una sesión de fuerza.`);
  if (m.guided_gym === true && w.is_strength === false) add('FIELD_META_CONFLICT', `${name}: clase dirigida con is_strength=false.`);
  return out;
}

// Clase dirigida: 'guided' | 'free' | 'unknown' | null (no es fuerza). Un único criterio para contexto y verificador.
// - runflow_meta.guided_gym=true → dirigida (lo que marca el generador).
// - guided_gym=false, o metadatos de RunFlow sin la marca, o «libre/casa» → libre: nunca cubre una reserva.
// - Datos antiguos sin metadatos: solo por título de clase/gimnasio; si no, desconocido (se pregunta, no cubre).
const FREE_TEXT = /\blibre\b|\bcasa\b|en casa|runflow|\bhome\b|autonom/;
const GUIDED_TEXT = /guiad|dirigid|gimnasio|\bclase\b/;
// Metadatos «de autor» (generador o biblioteca): los que solo llevan campos de decisión (hora, RPE…) no clasifican,
// así la normalización no cambia la clase de una sesión antigua.
const authoredMeta = m => m.guided_plan === true || Object.prototype.hasOwnProperty.call(m, 'library_id');
function guidedClassKind(w) {
  if (!isStrength(w)) return null;
  const m = metaOf(w);
  const t = norm(`${w.title || ''} ${w.summary || ''}`);
  // Marca antigua guided_gym=true en una sesión que se declara libre o en casa: contradicción, no clase.
  if (m.guided_gym === true) return FREE_TEXT.test(t) ? 'conflict' : 'guided';
  if (m.guided_gym === false || authoredMeta(m)) return 'free';
  if (FREE_TEXT.test(t)) return 'free';
  if (GUIDED_TEXT.test(t)) return 'guided';
  return 'unknown';
}

// Normalización para guardar: los campos que deciden se copian a runflow_meta (lo único que se conserva al guardar).
// No se sobrescribe un metadato que ya existe: si difiere, la contradicción queda visible para el verificador.
function foldDecisionFields(item, blocks) {
  const src = item && typeof item === 'object' ? item : {};
  const list = Array.isArray(blocks) ? blocks.map(b => (b && typeof b === 'object' ? { ...b } : b)) : [];
  const extra = {};
  const conflicts = [];
  const tops = [['start_time', src.start_time], ['time_local', src.time_local]].filter(([, v]) => v).map(([k, v]) => [k, String(v).slice(0, 5)]);
  if (tops.length) extra.start_local = tops[0][1];
  if (tops.length === 2 && tops[0][1] !== tops[1][1]) conflicts.push({ field: 'time_local', field_value: tops[1][1], meta_value: tops[0][1] });
  if (src.rpe_target !== undefined && src.rpe_target !== null) extra.rpe_target = src.rpe_target;
  if (['adapted', 'pending_review', 'not_recommended'].includes(src.participation)) extra.participation = src.participation;
  if (src.optional === true) extra.optional = true;
  if (!Object.keys(extra).length && !conflicts.length) return list;
  let meta = list.find(b => b && b.type === 'runflow_meta');
  if (!meta) { meta = { type: 'runflow_meta' }; list.push(meta); }
  for (const [k, v] of Object.entries(extra)) {
    if (meta[k] === undefined || meta[k] === null) meta[k] = v;
    else if (JSON.stringify(meta[k]) !== JSON.stringify(v)) conflicts.push({ field: k === 'start_local' ? tops[0][0] : k, field_value: v, meta_value: meta[k] });
  }
  if (conflicts.length) {
    const prev = Array.isArray(meta.field_conflicts) ? meta.field_conflicts : [];
    const seen = new Set(prev.map(x => JSON.stringify(x)));
    meta.field_conflicts = [...prev, ...conflicts.filter(x => !seen.has(JSON.stringify(x)))];
  }
  return list;
}
function cleanStart(v) { const s = v ? String(v).slice(0, 5) : ''; return HHMM.test(s) ? s : null; }
function cleanRpe(v) {
  if (Array.isArray(v)) { const a = v.slice(0, 2).map(Number).filter(x => Number.isFinite(x) && x >= 0 && x <= 10); return a.length ? a : null; }
  const n = num(v); return n !== null && n >= 0 && n <= 10 ? n : null;
}

module.exports = { metaOf, realBlocks, isStrength, sportDiscipline, blockExposure, runExposureOf, isWalkRun, decisionFields, startCandidates, factConflicts, guidedClassKind, foldDecisionFields, cleanStart, cleanRpe, HARD_ZONE, HARD_RPE, targetLevel, intensityProfile, canonical, executedExposure, prefixExposure, runStructure, storedForm };
