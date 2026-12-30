'use strict';

// RunFlow v1.1 · Decision Engine (P0) y Verificador deportivo.
//
// Capa determinista sobre el contexto canónico (get_weekly_coaching_context) y el plan base del motor
// (get_week_plan_base). No sustituye calendario, biblioteca, zonas ni persistencia: emite una decisión
// trazable (increase | hold | reduce | reassess | insufficient_data), restricciones para el motor y un
// verificador deportivo separado del estructural.
//
// Modo (variable de entorno RUNFLOW_DECISION_ENGINE):
//   off    → no se calcula nada nuevo (comportamiento anterior).
//   shadow → (por defecto) se calcula y se muestra; NUNCA bloquea ni escribe.
//   on     → además, un bloqueo deportivo impide guardar/aplicar propuestas del asistente.
//
// Todo es puro (sin red ni base de datos): las lecturas las hace decision-service.js. Los umbrales
// iniciales son criterios de revisión, no autorizaciones médicas: configurables y versionados (RULESET).

const crypto = require('crypto');
const P = require('./public/js/running-guided-plan.js');
const { blocksMinutes } = require('./assistant-blocks');

const SCHEMA_VERSION = '1.1.0';
const ENGINE_VERSION = '1.1.0-p0';
const RULESET_VERSION = '2026-12-30.p0';
const MODES = ['off', 'shadow', 'on'];
const DECISIONS = ['increase', 'hold', 'reduce', 'reassess', 'insufficient_data'];

// Criterios iniciales: el entrenador debe revisarlos. Ninguno es un umbral clínico.
const DEFAULT_RULES = Object.freeze({
  interruption_days: 14,          // días naturales sin carrera confirmada que cuentan como interrupción
  excess_rpe_delta: 2,            // RPE real − RPE máximo previsto que cuenta como «más duro de lo previsto»
  excess_rpe_sessions: 2,         // sesiones así para considerarlo repetido
  excess_rpe_single_delta: 3,     // o una sola sesión con esta diferencia
  light_label_hard_rpe: 7,        // una sesión «ligera» con RPE ≥ 7 se trata como dura (coste real)
  stimulus_load_ratio: 1.3,       // carga real / prevista que indica cambio de estímulo
  zones_stale_days: 28,           // referencia fisiológica más antigua que esto: no prescribir ritmos exactos
  threshold_gap_pct: 5,           // diferencia umbral en uso vs estimado que pide confirmación
  season_overreach_factor: 1.25,  // minutos de carrera del plan frente a lo confirmado reciente
  consistent_weeks_for_increase: 4,
});

function mode(env = process.env) {
  const v = String((env && env.RUNFLOW_DECISION_ENGINE) || 'shadow').trim().toLowerCase();
  return MODES.includes(v) ? v : 'shadow';
}

const num = v => (v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
const norm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const isRunning = d => ['run', 'trail', 'running'].includes(String(d || '').toLowerCase());
const isStrength = w => Boolean(w && (w.is_strength || /strength|fuerza|weight|gym/i.test(String(w.sport || w.discipline || ''))));
const stableId = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);

// ---------- bloques: estructura que contradice la semántica (RF-T15) ----------
const SERIES_NAME = /(\d+)\s*[x×]\s*\d+|fartlek|series|intervalos|repeticiones/i;
function blockSemanticIssues(w) {
  if (!w || isStrength(w)) return [];
  const blocks = (Array.isArray(w.blocks) ? w.blocks : []).filter(b => b && b.type !== 'runflow_meta');
  const issues = [];
  blocks.forEach((b, i) => {
    if (b.type === 'steady' && SERIES_NAME.test(String(b.name || ''))) {
      issues.push({ code: 'BLOCK_SEMANTICS', block_index: i, text: `«${w.title || 'Sesión'}»: el bloque «${b.name}» describe series pero está codificado como un bloque continuo (steady${b.target ? ` a ${b.target}` : ''}). Intervals lo ejecutaría como ${b.duration_min || '?'} min seguidos: hay que representarlo con repeticiones, trabajo y recuperación (type central).` });
    }
  });
  const minutes = blocks.length ? blocksMinutes(blocks) : null;
  const planned = num(w.planned_duration_min);
  if (minutes !== null && planned && Math.abs(minutes - planned) > Math.max(5, planned * 0.15)) {
    issues.push({ code: 'BLOCK_DURATION_MISMATCH', text: `«${w.title || 'Sesión'}»: los bloques suman ${minutes} min y la sesión dice ${planned} min. Se devuelve el fallo; no se corrige solo el texto.` });
  }
  return issues;
}

// Coste previsto de una sesión del plan, no solo su etiqueta o prioridad.
function plannedCost(w) {
  if (isStrength(w)) {
    const rpe = Array.isArray(w.rpe_target) ? Math.max(...w.rpe_target) : (num(w.rpe_target) ?? P.expectedRpe(w));
    return { kind: 'strength', hard: rpe !== null && rpe >= 7, rpe_target: rpe };
  }
  const t = norm(`${w.type || ''} ${w.title || ''} ${w.summary || ''}`);
  const hard = P.isHardWorkout(w) || /fartlek|series|intervalo|umbral|tempo|vo2|cuesta/.test(t);
  return { kind: isRunning(w.sport) || /run|carrera|trail|rodaje|fartlek/i.test(t) ? 'run' : String(w.sport || 'other').toLowerCase(), hard: Boolean(hard) && !w.optional };
}

// ---------- decisión ----------
/*
 * signals (forma canónica; ver signalsFromWeeklyContext):
 * { as_of, timezone, review_week_start, review_closure, target_week_start,
 *   athlete: { mode, is_minor, objective, experience, availability_configured, history_coverage, watch_connected, restrictions_known },
 *   days_since_last_run_as_of, last_run_date,
 *   recent_sessions: [{ ref, date, discipline, label, minutes, planned_minutes, rpe, rpe_expected_max, pain, load_planned, load_actual }],
 *   pain: { recent: [{ date, pain, area, context }], history: [...] }, active_incident, current_issues,
 *   restrictions: [{ id, text, scope: [..], active, no_increase, source }],
 *   reservations: [{ date, kind, duration_min, status, gap_kind, required }],
 *   football: { program_present, confirmed_units, scheduled: [{ date, kind, minutes }], match_confirmed },
 *   history: { avg_run_minutes, consistent_weeks, weeks_with_data },
 *   intensity_sources: [{ method, values, source }],
 *   zones: { last_measurement_days_ago, threshold_active_sec_km, threshold_estimated_sec_km, sources_differ },
 *   recovery: { good: bool|null },
 *   plan: { workouts: [...], structural_ok, planned_run_minutes } | null }
 */
function decide(signals, rules = DEFAULT_RULES) {
  const s = signals || {};
  const a = s.athlete || {};
  const R = { ...DEFAULT_RULES, ...(rules || {}) };
  const reasons = [], facts = [], hypotheses = [], constraints = [], questions = [];
  const reason = (code, severity, text, extra = {}) => reasons.push({ code, severity, text, ...extra });
  const constrain = (code, severity, scope, why) => { if (!constraints.some(c => c.code === code)) constraints.push({ code, scope, severity, reason: why }); };
  const ask = q => { if (!questions.includes(q)) questions.push(q); };
  const tolerance = new Set();

  // 1) Mínimos para planificar (RF-08 / RF-T07).
  const missing = [];
  if (!a.availability_configured) missing.push('availability');
  if (!a.objective) missing.push('objective');
  if (!a.experience) missing.push('experience');
  const noActivity = !a.history_coverage || a.history_coverage === 'unknown';
  if (noActivity) missing.push('habitual_activity');
  if (a.restrictions_known === false) missing.push('restrictions');
  const needsInput = missing.includes('availability') || (missing.includes('objective') && (missing.includes('experience') || noActivity));
  if (missing.includes('objective')) ask('¿Cuál es su objetivo? Puede ser no competitivo (salud, continuidad, una salida de montaña…).');
  if (missing.includes('experience')) ask('¿Qué experiencia tiene en cada deporte que practica?');
  if (missing.includes('habitual_activity')) ask('¿Qué actividad hace normalmente (días, minutos, deporte)? Sin reloj, con lo que recuerde.');
  if (missing.includes('availability')) ask('¿Qué días y cuántos minutos puede entrenar?');
  if (missing.includes('restrictions') || needsInput) ask('¿Tiene alguna molestia, lesión o restricción actual?');
  if (needsInput) {
    reason('MISSING_MINIMUMS', 'block', `Faltan datos decisivos (${missing.join(', ')}): no se genera plan automático; se hacen preguntas.`);
    facts.push({ metric: 'training_load_history', value: null, unit: 'desconocida', source: 'cobertura', note: 'Desconocido, no cero ni sedentario.' });
  }

  // 2) Posible programa atribuido por error (RF-07 / RF-T06).
  const goalText = norm(a.objective);
  const nonFootballGoal = goalText && !/futbol|football|soccer/.test(goalText) && /(senderismo|montana|monte|caminar|caminata|walking|hiking|4k|5k|10k|carrera|correr|running|trail|salud|fitness)/.test(goalText);
  if (s.football && s.football.program_present && (a.mode !== 'football') && nonFootballGoal && !(s.football.confirmed_units > 0)) {
    reason('PROFILE_MISMATCH', 'block', 'Su objetivo no es de fútbol y tiene un programa de fútbol sin ninguna actividad de fútbol confirmada. Puede ser un programa asignado por error: hay que confirmarlo antes de planificar. No se borra ni se añade nada.');
    hypotheses.push({ capacity: 'asignación del programa', status: 'unconfirmed', statement: 'Posible programa de fútbol que no le corresponde.', evidence: ['objetivo', 'programa de fútbol', 'sin actividad de fútbol confirmada'], alternatives: ['Hace fútbol y no lo registra', 'El objetivo de la ficha está desactualizado'] });
    ask('¿El programa de fútbol es de este deportista? Su objetivo registrado es otro.');
  }

  // 3) Restricciones del entrenador (persisten; no caducan por ausencia de registro).
  for (const r of s.restrictions || []) {
    if (r.active === false) continue;
    const scope = Array.isArray(r.scope) ? r.scope : [r.scope || 'unclassified'];
    reason('ACTIVE_RESTRICTION', r.no_increase ? 'block' : 'warn', `Restricción vigente${r.source ? ` (${r.source})` : ''}: ${r.text || scope.join(', ')}.`, { scope });
    if (r.no_increase) { constrain('NO_PROGRESSION', 'block', scope, 'Restricción del entrenador: no aumentar.'); constrain('NO_SUPPLEMENTAL_INCREASE', 'block', ['supplemental_load', 'strength'], 'No añadir carga complementaria sin aprobación expresa.'); }
    if (scope.includes('unclassified')) ask('La restricción de la ficha es texto libre: ¿a qué deporte o tipo de esfuerzo aplica y hasta cuándo?');
  }

  // 4) Síntomas actuales, incidencia activa y antecedentes.
  const recentPain = (s.pain && s.pain.recent) || [];
  if (s.active_incident) { reason('ACTIVE_INCIDENT', 'block', `Incidencia activa${s.active_incident.zone ? ` (${s.active_incident.zone})` : ''}: el plan queda condicionado a su evolución.`); tolerance.add('ACTIVE_INCIDENT'); }
  if (s.current_issues) { reason('CURRENT_ISSUE', 'warn', `Problema activo en la ficha: ${s.current_issues}`); tolerance.add('SYMPTOMS_REPORTED'); }
  if (recentPain.length) {
    const top = recentPain.reduce((m, p) => (p.pain > m.pain ? p : m), recentPain[0]);
    reason('SYMPTOMS_REPORTED', 'warn', `Molestia apuntada en los últimos días (máx. ${top.pain}/10${top.area ? `, ${top.area}` : ''}). No se da por resuelta sin confirmarlo.`);
    recentPain.forEach(p => facts.push({ metric: 'pain', value: p.pain, unit: '0-10', source: p.context || 'registro', observed_at: p.date }));
    tolerance.add('SYMPTOMS_REPORTED');
    ask('¿Cómo está la molestia ahora? ¿Le limita al correr o al entrenar fuerza?');
  }
  for (const p of (s.pain && s.pain.history) || []) {
    facts.push({ metric: 'pain', value: p.pain, unit: '0-10', source: p.context || 'registro', observed_at: p.date, status: 'antecedent_to_confirm' });
  }
  if (((s.pain && s.pain.history) || []).length) {
    reason('PAIN_HISTORY', 'info', 'Hay dolor apuntado hace más de 2 semanas: es un antecedente a confirmar, no un síntoma actual demostrado.');
    ask('Hace unas semanas apuntó dolor: ¿ha vuelto a aparecer?');
  }
  if (recentPain.length || s.active_incident) ask('Si la molestia persiste o aumenta, conviene una valoración profesional; el plan queda condicionado (RunFlow no diagnostica).');

  // 5) Interrupción de la carrera (RF-01).
  const runner = ['running', 'trail', 'run'].includes(a.mode);
  const gap = num(s.days_since_last_run_as_of);
  if (runner && gap !== null && gap >= R.interruption_days) {
    reason('RECENT_INTERRUPTION', 'warn', `${gap} días sin carrera confirmada (última ${s.last_run_date}).`);
    facts.push({ metric: 'days_since_last_confirmed_run', value: gap, unit: 'días naturales', source: 'contexto canónico', observed_at: s.as_of });
    tolerance.add('RECENT_INTERRUPTION');
  } else if (runner && gap === null && a.history_coverage && a.history_coverage !== 'unknown') {
    reason('RECENT_INTERRUPTION', 'warn', 'Ninguna carrera confirmada en el periodo leído.');
    tolerance.add('RECENT_INTERRUPTION');
  }

  // 6) Esfuerzo real frente al previsto: etiqueta «ligera» no hace ligera una sesión RPE 8-9.
  const excess = [];
  for (const x of s.recent_sessions || []) {
    const rpe = num(x.rpe);
    if (rpe === null) continue;
    const exp = num(x.rpe_expected_max);
    const light = /light|ligera|suave|easy|regenera/i.test(String(x.label || ''));
    const delta = exp !== null ? rpe - exp : null;
    if ((delta !== null && delta >= R.excess_rpe_delta) || (light && rpe >= R.light_label_hard_rpe)) excess.push({ ...x, delta, effective: 'hard' });
  }
  if (excess.length >= R.excess_rpe_sessions || excess.some(x => x.delta !== null && x.delta >= R.excess_rpe_single_delta)) {
    reason('EXCESS_RPE', 'warn', `Esfuerzo repetidamente por encima de lo previsto: ${excess.map(x => `${x.date} ${x.discipline} RPE ${x.rpe}${x.rpe_expected_max ? ` (previsto ≤ ${x.rpe_expected_max})` : x.label ? ` («${x.label}»)` : ''}`).join('; ')}. Se tratan como sesiones de coste alto.`);
    tolerance.add('EXCESS_RPE');
  }
  excess.forEach(x => facts.push({ metric: 'session_rpe', value: x.rpe, unit: '0-10', source: 'registro', observed_at: x.date, ref: x.ref || null, effective_intensity: 'hard' }));

  // 7) Cambio de estímulo aunque se cumpla la duración (RF-05 / RF-T04).
  for (const x of s.recent_sessions || []) {
    const lp = num(x.load_planned), la = num(x.load_actual), rpe = num(x.rpe), exp = num(x.rpe_expected_max);
    const loadUp = lp && la && la / lp >= R.stimulus_load_ratio;
    if ((loadUp || (rpe !== null && exp !== null && rpe > exp)) && !excess.includes(x)) {
      reason('STIMULUS_DEVIATION', 'warn', `${x.date}: ${x.minutes ?? '?'} de ${x.planned_minutes ?? '?'} min previstos, pero RPE ${rpe ?? '?'}${exp ? ` (previsto ≤ ${exp})` : ''}${loadUp ? ` y carga ${la} frente a ${lp}` : ''}: el estímulo fue más exigente de lo previsto.`, { ref: x.ref || null });
      tolerance.add('STIMULUS_DEVIATION');
    }
  }
  const methods = (s.intensity_sources || []).filter(m => m && m.method);
  if (new Set(methods.map(m => m.method)).size > 1) {
    reason('INTENSITY_METHODS_DIFFER', 'info', `La intensidad viene medida con métodos distintos (${methods.map(m => m.method).join(' / ')}): no se mezclan ni se suman; se muestran por separado.`);
    methods.forEach(m => facts.push({ metric: 'intensity_distribution', value: m.values, unit: m.method, source: m.source || null }));
  }

  // 8) Fútbol: exposición sin inventar minutos, partidos no confirmados, menores.
  let exposure = null;
  if (s.football && (s.football.scheduled || []).length) {
    const list = s.football.scheduled;
    const known = list.filter(x => num(x.minutes) !== null);
    const unknown = list.filter(x => num(x.minutes) === null);
    exposure = { known_minutes: known.reduce((t, x) => t + num(x.minutes), 0), unknown_duration_units: unknown.length, unknown_by_kind: unknown.reduce((m, x) => ({ ...m, [x.kind]: (m[x.kind] || 0) + 1 }), {}), unit: 'min', note: 'Minutos conocidos + unidades sin duración. No se imputa por el patrón semanal.' };
    if (unknown.length) { reason('UNKNOWN_DURATION', 'info', `${unknown.length} sesión(es) prevista(s) sin duración: se cuentan como unidades, sin minutos.`); ask('¿Cuánto duran las sesiones que aparecen sin duración?'); }
    if (s.football.match_confirmed !== true) { reason('MATCH_UNCONFIRMED', 'info', 'No hay partido confirmado: no se organiza la semana respecto a un partido (MD±n).'); ask('¿Hay partido esta semana? ¿Qué día?'); }
  }
  if (a.is_minor) {
    reason('MINOR_ATHLETE', 'info', 'Deportista menor: prioridad a desarrollo, disfrute y supervisión; no se extrapolan dosis de adultos.');
    constrain('NO_ADULT_DOSE_EXTRAPOLATION', 'block', ['all'], 'Menor de edad.');
    if (tolerance.size || recentPain.length || ((s.pain && s.pain.history) || []).length) ask('Confirmar con el entrenador o la familia cómo se encuentra antes de cambiar nada.');
  }

  // 9) Referencias fisiológicas vencidas o discrepantes (P1, avance mínimo).
  const z = s.zones || {};
  const thrA = num(z.threshold_active_sec_km), thrE = num(z.threshold_estimated_sec_km);
  const staleZ = num(z.last_measurement_days_ago) !== null && num(z.last_measurement_days_ago) > R.zones_stale_days;
  const gapZ = thrA && thrE && Math.abs(thrE - thrA) / thrA * 100 > R.threshold_gap_pct;
  if (staleZ || gapZ || z.sources_differ) {
    reason('STALE_ZONES', 'warn', `Referencias de intensidad por confirmar${staleZ ? ` (última medición hace ${z.last_measurement_days_ago} días)` : ''}${gapZ ? ` (umbral en uso ${thrA} s/km frente a estimado ${thrE} s/km)` : ''}${z.sources_differ ? ' (zonas locales e Intervals no coinciden)' : ''}. No se cambian zonas automáticamente.`);
    constrain('NO_EXACT_INTENSITY_FROM_STALE_REFERENCE', 'warn', ['run', 'trail'], 'Usar RPE/conversación hasta confirmar la referencia vigente.');
  }

  // 10) Reservas fijas: se conservan siempre (asistir no es lo mismo que esfuerzo).
  for (const r of s.reservations || []) {
    if (r.gap_kind) reason('RESERVATION_GAP', 'info', `${r.date}: clase reservada sin sesión en el plan (${r.gap_kind}). No es una falta de asistencia; el plan debe incluirla.`);
  }

  // Combinación: una señal aislada no es receta; varias juntas degradan la decisión.
  const n = tolerance.size;
  if (s.active_incident || n >= 2) {
    constrain('NO_INTENSITY_PENDING_REVIEW', 'block', ['run', 'trail'], `Varias señales a la vez (${[...tolerance].join(', ')}): sin intensidad hasta reevaluar la tolerancia.`);
    constrain('NO_PROGRESSION', 'block', ['run', 'trail', 'strength'], 'No progresar ni recuperar volumen perdido hasta reevaluar.');
    constrain('STRENGTH_EFFORT_ADAPTED', 'warn', ['strength'], 'Conservar las clases reservadas con esfuerzo adaptado o pendiente de revisión del entrenador.');
    hypotheses.push({ capacity: 'tolerancia a la carrera', status: 'unconfirmed', evidence: [...tolerance], alternatives: ['Cansancio puntual', 'Falta de registro de carreras'] });
  } else if (n === 1) {
    constrain('NO_PROGRESSION', 'warn', ['run', 'trail'], `Una señal (${[...tolerance][0]}): mantener y vigilar, no progresar.`);
  }

  // Temporada: el plan teórico no es tolerancia real (RF-02).
  const plannedRun = num(s.plan && s.plan.planned_run_minutes);
  const recentRun = num(s.history && s.history.avg_run_minutes);
  if (plannedRun && (tolerance.has('RECENT_INTERRUPTION') || (recentRun !== null && plannedRun > Math.max(recentRun, 1) * R.season_overreach_factor))) {
    reason('SEASON_REVIEW_REQUIRED', 'warn', `El plan pide ${plannedRun} min de carrera y lo confirmado reciente es ${recentRun === null ? 'desconocido' : `${recentRun} min/semana`}${tolerance.has('RECENT_INTERRUPTION') ? ' tras una interrupción' : ''}: revisar la temporada. No se recupera el volumen perdido ni se trasladan sesiones atrasadas.`);
  }

  // Decisión.
  const blocking = reasons.some(r => ['MISSING_MINIMUMS', 'PROFILE_MISMATCH'].includes(r.code));
  const noIncrease = constraints.some(c => c.code === 'NO_PROGRESSION');
  let decision, readiness, dataStatus;
  if (reasons.some(r => r.code === 'MISSING_MINIMUMS')) { decision = 'insufficient_data'; dataStatus = 'needs_input'; readiness = null; }
  else if (reasons.some(r => r.code === 'PROFILE_MISMATCH')) { decision = 'insufficient_data'; dataStatus = 'needs_confirmation'; readiness = null; }
  else if (constraints.some(c => c.code === 'NO_INTENSITY_PENDING_REVIEW')) { decision = 'reassess'; readiness = s.active_incident ? 'rojo' : 'ambar'; }
  else if (n === 1 || constraints.some(c => c.code === 'NO_PROGRESSION')) { decision = 'hold'; readiness = 'ambar'; }
  else {
    const h = s.history || {};
    const ready = !a.is_minor && a.objective && a.availability_configured && (h.consistent_weeks || 0) >= R.consistent_weeks_for_increase
      && s.recovery && s.recovery.good === true && !reasons.some(r => r.severity !== 'info' && r.code !== 'RESERVATION_GAP') && (s.recent_sessions || []).some(x => num(x.rpe) !== null && num(x.rpe_expected_max) !== null && num(x.rpe) <= num(x.rpe_expected_max));
    decision = ready ? 'increase' : 'hold';
    readiness = 'verde';
  }
  if (!dataStatus) dataStatus = reasons.some(r => ['UNKNOWN_DURATION', 'MATCH_UNCONFIRMED', 'STALE_ZONES'].includes(r.code)) || (a.history_coverage && a.history_coverage !== 'ok') ? 'partial' : 'complete';
  const confidence = blocking ? 'low' : dataStatus === 'complete' && n === 0 ? 'high' : 'medium';

  const intervention = {
    mode: blocking ? 'questions_only' : decision === 'increase' ? 'progress_one_dimension' : 'adapt_existing',
    preserve_fixed_commitments: true,
    planned_changes: [],
    progression: decision === 'increase' ? { dimensions: [progressionDimension(s)], magnitude: 'pequeña; la decide el entrenador (sin porcentaje universal)' } : null,
    questions,
    success_criteria: decision === 'increase'
      ? ['Mismo RPE o menor en la sesión comparable', 'Sin molestias al día siguiente', 'Cumple las sesiones obligatorias']
      : decision === 'reassess' ? ['Tolera rodajes suaves sin dolor durante y al día siguiente', 'RPE de las clases de fuerza dentro de lo previsto'] : [],
    reassessment: { when: decision === 'increase' ? 'próximo análisis de la sesión comparable' : 'próximo chequeo o respuesta del entrenador', inputs: decision === 'insufficient_data' ? missing : ['RPE', 'dolor', 'cumplimiento', 'recuperación'] },
    catch_up_volume: false,
  };
  if (exposure) intervention.football_exposure = exposure;

  const contract = {
    schema_version: SCHEMA_VERSION,
    athlete_id: s.athlete_id || null,
    as_of: s.as_of || null,
    timezone: s.timezone || 'Europe/Madrid',
    review_week_start: s.review_week_start || null,
    review_closure: s.review_closure || null,
    target_week_start: s.target_week_start || null,
    decision, readiness, confidence, data_status: dataStatus,
    reason_codes: [...new Set(reasons.map(r => r.code))],
    reasons, facts, hypotheses, constraints,
    goals: { primary: a.objective || null, phase: s.phase || null, weekly_objective: decision === 'reassess' ? 'reevaluar tolerancia' : decision === 'insufficient_data' ? 'completar datos mínimos' : null },
    intervention,
    evidence: [],
    questions_for_coach: questions,
    approval_status: 'dry_run',
    engine_version: ENGINE_VERSION, ruleset_version: RULESET_VERSION, prompt_version: null,
    rules: R,
  };
  contract.decision_id = stableId({ s: { ...s, plan: undefined }, v: RULESET_VERSION });
  return contract;
}

function progressionDimension(s) {
  const goal = norm(s.athlete && s.athlete.objective);
  if (s.phase === 'base' || !s.phase) return /trail|montana/.test(goal) ? 'tiempo en pies / desnivel tolerado' : 'resistencia de base (volumen fácil)';
  return 'estímulo clave de la fase';
}

// ---------- verificador deportivo ----------
// Separado del estructural: { structural, sporting: pass|warn|block, reasons, actions }. Nunca escribe.
function sportingCheck({ workouts, decision, reservations, structuralOk = null, plannedRunMinutes = null, referenceRunMinutes = null } = {}) {
  const list = (workouts || []).filter(Boolean);
  const reasons = [], actions = [];
  const add = (code, severity, text, extra = {}) => reasons.push({ code, severity, text, ...extra });
  const has = code => Boolean(decision && (decision.constraints || []).find(c => c.code === code && c.severity === 'block'));
  const hasAny = code => Boolean(decision && (decision.constraints || []).find(c => c.code === code));

  if (decision && decision.decision === 'insufficient_data' && list.some(w => !isStrength(w) || !(reservations || []).some(r => r.date === w.workout_date))) {
    add(decision.data_status === 'needs_confirmation' ? 'NEEDS_CONFIRMATION' : 'NO_PLAN_WITHOUT_MINIMUMS', 'block', decision.data_status === 'needs_confirmation' ? 'Hay que confirmar el perfil/programa antes de planificar: no se añade ni se quita nada.' : 'Faltan datos mínimos: se hacen preguntas, no un plan automático.');
  }
  const reservationDates = new Set((reservations || []).filter(r => r.required !== false).map(r => r.date));
  list.forEach((w, i) => {
    const cost = plannedCost(w);
    const ref = { index: i, date: w.workout_date || w.day || null, title: w.title || w.type || null };
    if (cost.hard && cost.kind !== 'strength' && has('NO_INTENSITY_PENDING_REVIEW')) {
      add('INTENSITY_BLOCKED', 'block', `${ref.date || ''} «${ref.title || 'Sesión'}»: sesión intensa con la intensidad bloqueada hasta reevaluar.`, { workout: ref });
      actions.push({ type: 'retain_pending_review', workout: ref, note: 'Retirar del plan; no sustituir por otro trabajo intenso. Si el entrenador quiere, rodaje suave corto o descanso.' });
    }
    if (isStrength(w) && reservationDates.has(w.workout_date) && hasAny('STRENGTH_EFFORT_ADAPTED')) {
      add('STRENGTH_PARTICIPATION_REVIEW', 'warn', `${ref.date} clase reservada: se mantiene; esfuerzo adaptado o pendiente de revisión.`, { workout: ref });
      actions.push({ type: 'keep_reservation_adapt_effort', workout: ref });
    }
    if (isStrength(w) && !reservationDates.has(w.workout_date) && has('NO_SUPPLEMENTAL_INCREASE')) {
      add('SUPPLEMENTAL_LOAD_BLOCKED', 'block', `${ref.date || ''} «${ref.title || 'Fuerza'}»: fuerza complementaria añadida con una restricción de no aumentar.`, { workout: ref });
    }
    if (w.optional && reservationDates.has(w.workout_date) && hasAny('NO_INTENSITY_PENDING_REVIEW')) {
      add('OPTIONAL_DOUBLE_NOT_ADVISED', 'warn', `${ref.date}: complemento opcional el día de la clase con la tolerancia por confirmar. No es obligatorio y no se penaliza si no lo hace.`, { workout: ref });
    }
    blockSemanticIssues(w).forEach(issue => add(issue.code, 'block', issue.text, { workout: ref }));
  });
  // Reservas que el plan ha quitado o no incluye.
  if (list.length) {
    for (const r of reservations || []) {
      if (r.required === false) continue;
      if (!list.some(w => isStrength(w) && w.workout_date === r.date)) add('FIXED_COMMITMENT_MISSING', 'block', `${r.date}: la clase reservada no está en el plan. Se conserva siempre (día, duración); el plan debe incluirla.`);
    }
  }
  if (plannedRunMinutes && referenceRunMinutes !== null && referenceRunMinutes !== undefined && has('NO_PROGRESSION') && plannedRunMinutes > Math.max(referenceRunMinutes, 1) * 1.1) {
    add('VOLUME_ABOVE_TOLERANCE', 'block', `El plan pide ${plannedRunMinutes} min de carrera frente a ${referenceRunMinutes} min confirmados recientes, con la progresión bloqueada.`);
  }
  const status = reasons.some(r => r.severity === 'block') ? 'block' : reasons.some(r => r.severity === 'warn') ? 'warn' : 'pass';
  return { structural: structuralOk === null ? 'not_run' : structuralOk ? 'pass' : 'fail', sporting: status, reasons, actions, ruleset_version: RULESET_VERSION };
}

// ---------- adaptador desde el contexto canónico ----------
function signalsFromWeeklyContext(ctx, extra = {}) {
  const c = ctx || {};
  const ath = c.athlete || {}, goals = c.goals || {}, cons = c.constraints || {};
  const fixed = c.fixed_commitments || [];
  const football = fixed.filter(x => /^football_/.test(x.kind));
  const goalName = (goals.main && goals.main.name) || goals.objective_text || null;
  const lc = ath.last_confirmed || {};
  const hist = ((c.history || {}).weeks || []);
  const withRun = hist.filter(w => (w.running_minutes || 0) > 0);
  let consistent = 0;
  for (let i = hist.length - 1; i >= 0 && (hist[i].units || 0) > 0; i -= 1) consistent += 1;
  const reviewSessions = ((c.review || {}).sessions || []);
  const restrictionsText = cons.restrictions || null;
  const structured = Array.isArray(extra.restrictions) ? extra.restrictions : [];
  const mode = football.length || extra.football_program_present ? 'football' : /trail|montana|ultra/.test(norm(goalName)) ? 'trail' : (c.season && c.season.guided) || /10k|5k|media|maraton|carrera|correr/.test(norm(goalName)) ? 'running' : (extra.mode || 'unknown');
  const hrDomains = hist.filter(w => w.intensity_min);
  return {
    athlete_id: ath.id || null,
    as_of: (c.meta || {}).as_of || null, timezone: (c.meta || {}).timezone || 'Europe/Madrid',
    review_week_start: (c.review || {}).start || null, review_closure: (c.meta || {}).review_closure || null, target_week_start: (c.target_week || {}).start || null,
    phase: (c.season && c.season.target_week && c.season.target_week.phase) || null,
    athlete: {
      mode: extra.mode || mode, is_minor: ath.is_minor === true, objective: goalName, experience: ath.level || (ath.experience_years !== null && ath.experience_years !== undefined ? `${ath.experience_years} años` : null),
      availability_configured: Boolean((c.availability || {}).configured), history_coverage: (c.history || {}).coverage || 'unknown', watch_connected: ath.intervals_status === 'connected',
      restrictions_known: restrictionsText !== null || structured.length ? true : null,
    },
    days_since_last_run_as_of: lc.days_since_last_confirmed_as_of ?? lc.days_since_last_run ?? null,
    last_run_date: lc.last_confirmed_run_date || null,
    recent_sessions: reviewSessions.filter(x => x.feedback && x.feedback.rpe !== null && x.feedback.rpe !== undefined).map(x => ({ ref: x.workout_id, date: x.date, discipline: x.discipline, label: x.title, minutes: x.executed_minutes, planned_minutes: x.planned && x.planned.minutes, rpe: x.feedback.rpe, rpe_expected_max: x.planned && x.planned.rpe_expected_max, pain: x.feedback.pain, load_planned: x.planned && x.planned.load, load_actual: null })),
    pain: { recent: cons.recent_pain || [], history: cons.pain_history || [] },
    active_incident: cons.active_incident || null,
    current_issues: cons.current_issues || null,
    restrictions: [
      ...structured,
      ...(restrictionsText ? [{ id: 'ficha', text: restrictionsText, scope: ['unclassified'], active: true, no_increase: false, source: 'ficha (texto libre)' }] : []),
    ],
    reservations: fixed.filter(x => x.kind === 'guided_strength').map(x => ({ date: x.date, kind: x.kind, duration_min: x.duration_min, status: x.status, gap_kind: x.gap_kind || null, required: x.required })),
    football: { program_present: Boolean(football.length || extra.football_program_present), confirmed_units: extra.football_confirmed_units ?? hist.reduce((t, w) => t + ((w.by_discipline_minutes || {}).football !== undefined ? 1 : 0), 0), scheduled: football.map(x => ({ date: x.date, kind: x.kind, minutes: x.duration_min ?? null })), match_confirmed: football.some(x => x.kind === 'football_match') ? true : null },
    history: { avg_run_minutes: withRun.length ? Math.round(withRun.reduce((t, w) => t + w.running_minutes, 0) / hist.length) : (hist.length && (c.history || {}).coverage === 'ok' ? 0 : null), consistent_weeks: consistent, weeks_with_data: withRun.length },
    intensity_sources: hrDomains.length ? [{ method: 'minutos por zonas de pulso (Z1-Z2 / Z3 / Z4+)', values: hrDomains[hrDomains.length - 1].intensity_min, source: 'Intervals (pulso)' }] : [],
    zones: extra.zones || null,
    recovery: extra.recovery || null,
    plan: extra.plan || null,
  };
}

// ---------- varios atletas en sombra: un fallo no tumba a los demás (RF-T17) ----------
async function previewBatch(ids, readOne, { retries = 1, timeoutMs = 20000 } = {}) {
  const results = [], unresolved = [];
  for (const id of ids || []) {
    let attempt = 0, lastError = null, done = false;
    while (attempt <= retries && !done) {
      attempt += 1;
      try {
        const value = await Promise.race([readOne(id), new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { transient: true })), timeoutMs).unref?.())]);
        results.push({ athlete_id: id, ok: true, attempts: attempt, decision: value });
        done = true;
      } catch (error) {
        lastError = error;
        const transient = error && (error.transient || [429, 502, 503, 504].includes(error.status));
        if (!transient) break;
      }
    }
    if (!done) unresolved.push({ athlete_id: id, attempts: attempt, error: String(lastError && lastError.message || lastError).slice(0, 160) });
  }
  return { mode: 'shadow', results, unresolved, writes: 0, note: unresolved.length ? 'Algunos deportistas no se pudieron leer: no se ha adivinado nada sobre ellos.' : null };
}

module.exports = {
  SCHEMA_VERSION, ENGINE_VERSION, RULESET_VERSION, DEFAULT_RULES, MODES, DECISIONS,
  mode, decide, sportingCheck, blockSemanticIssues, plannedCost, signalsFromWeeklyContext, previewBatch,
};
