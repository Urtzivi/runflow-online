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
      if (!workWalk && recWalk) out.walk_run_pattern = true;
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
function decisionFields(w) {
  const m = metaOf(w);
  const start = w && (w.start_time || w.time_local) ? String(w.start_time || w.time_local).slice(0, 5) : null;
  return {
    start_local: start || (m.start_local ? String(m.start_local).slice(0, 5) : null),
    rpe_target: (w && w.rpe_target !== undefined && w.rpe_target !== null) ? w.rpe_target : (m.rpe_target ?? null),
    participation: (w && w.participation) || m.participation || null,
    optional: Boolean((w && w.optional) || m.optional),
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
  const top = w.start_time || w.time_local;
  if (top && m.start_local && String(top).slice(0, 5) !== String(m.start_local).slice(0, 5)) add('FIELD_META_CONFLICT', `${name}: la hora dice ${String(top).slice(0, 5)} y los metadatos ${String(m.start_local).slice(0, 5)}.`);
  if (top && !HHMM.test(String(top).slice(0, 5))) add('FIELD_META_CONFLICT', `${name}: hora no válida (${top}).`);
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
function guidedClassKind(w) {
  if (!isStrength(w)) return null;
  const m = metaOf(w);
  if (m.guided_gym === true) return 'guided';
  if (m.guided_gym === false || hasMeta(w)) return 'free';
  const t = norm(`${w.title || ''} ${w.summary || ''}`);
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
  const start = src.start_time || src.time_local;
  if (start && HHMM.test(String(start).slice(0, 5))) extra.start_local = String(start).slice(0, 5);
  if (src.rpe_target !== undefined && src.rpe_target !== null) extra.rpe_target = src.rpe_target;
  if (['adapted', 'pending_review', 'not_recommended'].includes(src.participation)) extra.participation = src.participation;
  if (src.optional === true) extra.optional = true;
  if (!Object.keys(extra).length) return list;
  let meta = list.find(b => b && b.type === 'runflow_meta');
  if (!meta) { meta = { type: 'runflow_meta' }; list.push(meta); }
  for (const [k, v] of Object.entries(extra)) if (meta[k] === undefined || meta[k] === null) meta[k] = v;
  return list;
}
function cleanStart(v) { const s = v ? String(v).slice(0, 5) : ''; return HHMM.test(s) ? s : null; }
function cleanRpe(v) {
  if (Array.isArray(v)) { const a = v.slice(0, 2).map(Number).filter(x => Number.isFinite(x) && x >= 0 && x <= 10); return a.length ? a : null; }
  const n = num(v); return n !== null && n >= 0 && n <= 10 ? n : null;
}

module.exports = { metaOf, realBlocks, isStrength, sportDiscipline, blockExposure, runExposureOf, isWalkRun, decisionFields, factConflicts, guidedClassKind, foldDecisionFields, cleanStart, cleanRpe, HARD_ZONE };
