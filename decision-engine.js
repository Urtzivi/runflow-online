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
const { RULESET_VERSION } = require('./decision-rules.js');
const MODES = ['off', 'shadow', 'on'];
const DECISIONS = ['increase', 'hold', 'reduce', 'reassess', 'insufficient_data'];

// Criterios iniciales: el entrenador debe revisarlos. Ninguno es un umbral clínico.
const { DEFAULT_RULES } = require('./decision-rules.js');
// Señales que, juntas, llevan a reevaluar.
const TOLERANCE_CODES = ['RECENT_INTERRUPTION', 'EXCESS_RPE', 'STIMULUS_DEVIATION', 'SYMPTOMS_REPORTED', 'ACTIVE_INCIDENT', 'POOR_RECOVERY'];
// Restricciones de intensidad que el verificador aplica a las sesiones intensas.
const INTENSITY_BLOCKS = ['NO_INTENSITY_PENDING_REVIEW', 'NO_INTENSITY_SYMPTOMS', 'NO_INTENSITY_RETURN'];
const addDaysIso = (iso, n) => { const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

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

// Coste previsto de una sesión del plan, no su etiqueta, prioridad ni si es opcional:
// «opcional» afecta al cumplimiento, no al coste fisiológico (revisión PR #201, punto 3).
// Prioridad A/B marca una sesión clave, no siempre intensa: una tirada larga o un rodaje suave no son «intensidad».
const EASY_TITLE = /easy|base run|rodaje|suave|long run|tirada|recovery|regenera/;
const HARD_ZONE = /\bz\s*[4-7]\b|umbral|threshold|vo2|series|fuerte|hard|sprint/i;
const F = require('./workout-facts.js');
const metaOf = F.metaOf;
function participationOf(w) { const v = (w && w.participation) || metaOf(w).participation || null; return ['adapted', 'pending_review', 'not_recommended'].includes(v) ? v : null; }
function disciplineOf(w) {
  if (isStrength(w)) return 'strength';
  // El deporte manda sobre el título (como en el contexto): «Caminar y correr» con deporte Run es carrera.
  const bySport = F.sportDiscipline(w.sport, w.title);
  if (bySport === 'run' || bySport === 'trail') return bySport;
  if (metaOf(w).walk_run || F.blockExposure(w).walk_run_pattern) return 'run';
  const t = norm(`${w.sport || ''} ${w.discipline || ''} ${w.type || ''} ${w.title || ''}`);
  if (/football|futbol|soccer|partido/.test(t)) return 'football';
  if (/ride|bike|bici|cycl/.test(t)) return 'bike';
  if (/walk|paseo|senderismo|hike|camina/.test(t)) return 'walk';
  if (/trail|montana/.test(t)) return 'trail';
  if (/run|carrera|rodaje|fartlek|trote|correr/.test(t)) return 'run';
  return String(w.sport || 'other').toLowerCase();
}
function plannedCost(w) {
  const kind = disciplineOf(w);
  const fields = F.decisionFields(w);
  if (kind === 'strength') {
    const rt = fields.rpe_target;
    const rpe = Array.isArray(rt) ? Math.max(...rt.map(Number)) : (num(rt) ?? P.expectedRpe(w));
    return { kind, hard: rpe !== null && rpe >= 7, rpe_target: rpe, intensity_known: rpe !== null, optional: Boolean(w.optional || metaOf(w).optional) };
  }
  const blocks = (Array.isArray(w.blocks) ? w.blocks : []).filter(b => b && b.type !== 'runflow_meta');
  const hardBlock = blocks.some(b => ['central', 'steady'].includes(b.type) && HARD_ZONE.test(`${b.target || ''} ${b.name || ''}`));
  const t = norm(`${w.type || ''} ${w.title || ''} ${w.summary || ''}`);
  const rpe = P.expectedRpe(w);
  // Intensidad desde los bloques efectivos: un metadato de «caminar y correr» no esconde unas series Z5.
  const walkRun = F.isWalkRun(w);
  // Todos los componentes (calentamiento, recuperaciones, RPE objetivo, RPE del texto…), no solo el bloque principal.
  const hard = hardBlock || F.blockExposure(w).hard || F.intensityProfile(w).hard || (!walkRun && (/fartlek|series|intervalo|umbral|tempo|vo2|cuesta/.test(t) || (rpe !== null && rpe >= 7) || (['A', 'B'].includes(w.priority) && !EASY_TITLE.test(t) && P.isHardWorkout({ ...w, optional: false }))));
  return { kind, hard: Boolean(hard), optional: fields.optional, ...(walkRun ? { walk_run: true } : {}) };
}
const IMPACT = ['run', 'trail', 'football'];
// Clase dirigida: marca runflow_meta.guided_gym. Solo datos antiguos sin marca alguna se reconocen por el título.
// La fuerza libre (en casa, RunFlow) nunca cubre una plaza de gimnasio.
// Criterio único (workout-facts.guidedClassKind), el mismo que usa el contexto semanal.
function isGuidedClass(w) { return F.guidedClassKind(w) === 'guided'; }
const scopeCovers = (scope, kind) => scope.includes('all') || scope.includes(kind) || (scope.includes('impact') && IMPACT.includes(kind));

// ---------- decisión ----------
/*
 * signals (forma canónica; ver signalsFromWeeklyContext):
 * { as_of, timezone, review_week_start, review_closure, target_week_start, phase,
 *   athlete: { mode: running|trail|bike|football|general_fitness|unknown, mode_confirmed, is_minor: true|false|null, objective, experience,
 *              availability_configured, history_coverage, watch_connected, restrictions_known: true|null },
 *   days_since_last_run_as_of, last_run_date,
 *   recent_sessions: [{ ref, date, discipline, label, minutes, planned_minutes, rpe, rpe_expected_max, pain, load_planned, load_actual }],
 *   pain: { recent: [...], history: [...] }, active_incident, current_issues,
 *   restrictions: [{ id, text, scope: [..], active, no_increase, source }], restrictions_status: 'ok'|'unavailable',
 *   reservations: [{ date, kind, duration_min, status, gap_kind, required }],
 *   availability: [{ date, status, minutes, sports, double }],
 *   football: { program_detected, confirmed_units, scheduled: [{ date, kind, minutes }], match_confirmed },
 *   history: { avg_run_minutes, minutes_by_discipline: { run: n, ... }, consistent_weeks, weeks_with_data },
 *   intensity_sources, zones, recovery: { good: true|false|null }, plan }
 */
function decide(signals, rules = DEFAULT_RULES) {
  const s = signals || {};
  const a = s.athlete || {};
  const R = { ...DEFAULT_RULES, ...(rules || {}) };
  const reasons = [], facts = [], hypotheses = [], constraints = [], questions = [];
  const reason = (code, severity, text, extra = {}) => reasons.push({ code, severity, text, ...extra });
  const constrain = (code, severity, scope, why) => {
    const found = constraints.find(c => c.code === code);
    if (!found) { constraints.push({ code, scope, severity, reason: why }); return; }
    found.scope = [...new Set([...(found.scope || []), ...(scope || [])])];
    if (severity === 'block') found.severity = 'block';
  };
  const ask = q => { if (!questions.includes(q)) questions.push(q); };
  const tolerance = new Set();
  const football = s.football || {};

  // 1) Mínimos de decisión (RF-08 / RF-T07): disponibilidad, objetivo, experiencia o historial, restricciones conocidas.
  const missing = [];
  if (!a.availability_configured) missing.push('availability');
  if (!a.objective) missing.push('objective');
  if (!a.experience) missing.push('experience');
  const noHistory = !a.history_coverage || a.history_coverage === 'unknown';
  if (noHistory) missing.push('habitual_activity');
  if (a.restrictions_known !== true) missing.push('restrictions');
  const needsInput = missing.includes('availability') || (missing.includes('objective') && (missing.includes('experience') || noHistory)) || (missing.includes('experience') && noHistory);
  if (missing.includes('objective')) ask('¿Cuál es su objetivo? Puede ser no competitivo (salud, continuidad, una salida de montaña…).');
  if (missing.includes('experience')) ask('¿Qué experiencia tiene en cada deporte que practica?');
  if (missing.includes('habitual_activity')) ask('¿Qué actividad hace normalmente (días, minutos, deporte)? Sin reloj, con lo que recuerde.');
  if (missing.includes('availability')) ask('¿Qué días y cuántos minutos puede entrenar?');
  if (missing.includes('restrictions')) ask('¿Tiene alguna molestia, lesión o restricción actual? (Si no tiene ninguna, que conste así.)');
  if (needsInput) {
    reason('MISSING_MINIMUMS', 'block', `Faltan datos decisivos (${missing.join(', ')}): no se genera plan automático; se hacen preguntas.`);
    facts.push({ metric: 'training_load_history', value: null, unit: 'desconocida', source: 'cobertura', note: 'Desconocido, no cero ni sedentario.' });
  } else if (missing.length) {
    reason('PARTIAL_MINIMUMS', 'warn', `Datos de decisión incompletos (${missing.join(', ')}): calidad parcial, sin progresión.`);
    if (noHistory) constrain('NO_AUTOMATIC_PRESCRIPTION', 'block', ['all'], 'Sin historial real no hay base para prescribir automáticamente: solo compromisos fijos y preguntas.');
  }

  // 2) Programa posiblemente atribuido por error (RF-07 / RF-T06). La modalidad confirmada no sale del programa sospechoso.
  const goalText = norm(a.objective);
  const nonFootballGoal = goalText && !/futbol|football|soccer/.test(goalText);
  const footballConfirmed = (a.mode === 'football' && a.mode_confirmed) || (football.confirmed_units || 0) > 0;
  if (football.program_detected && nonFootballGoal && !footballConfirmed) {
    reason('PROFILE_MISMATCH', 'block', 'Su objetivo no es de fútbol y tiene un programa de fútbol sin ninguna actividad de fútbol confirmada. Puede ser un programa asignado por error: hay que confirmarlo antes de planificar. No se borra ni se añade nada.');
    hypotheses.push({ capacity: 'asignación del programa', status: 'unconfirmed', statement: 'Posible programa de fútbol que no le corresponde.', evidence: ['objetivo', 'programa de fútbol', 'sin actividad de fútbol confirmada'], alternatives: ['Hace fútbol y no lo registra', 'El objetivo de la ficha está desactualizado'] });
    ask('¿El programa de fútbol es de este deportista? Su objetivo registrado es otro.');
  }

  // 3) Restricciones del entrenador. Si no se pudieron leer, no se supone que no existan.
  if (s.restrictions_status === 'unavailable') {
    reason('RESTRICTIONS_UNAVAILABLE', 'block', 'No se han podido leer las restricciones del entrenador: no se sabe si hay alguna vigente. Sin escrituras hasta poder comprobarlo.');
    constrain('SOURCE_UNAVAILABLE', 'block', ['all'], 'Restricciones no evaluables.');
  }
  for (const r of s.restrictions || []) {
    if (r.active === false) continue;
    const scope = Array.isArray(r.scope) ? r.scope : [r.scope || 'unclassified'];
    const unclassified = scope.includes('unclassified');
    reason('ACTIVE_RESTRICTION', r.no_increase || unclassified ? 'block' : 'warn', `Restricción vigente${r.source ? ` (${r.source})` : ''}: ${r.text || scope.join(', ')}.`, { scope });
    if (r.no_increase) {
      constrain('NO_PROGRESSION', 'block', scope, 'Restricción del entrenador: no aumentar.');
      if (scope.includes('supplemental_load')) constrain('NO_SUPPLEMENTAL_INCREASE', 'block', ['supplemental_load'], 'No añadir carga complementaria sin aprobación expresa.');
      const disciplines = scope.filter(x => x !== 'supplemental_load');
      if (disciplines.length) constrain('NO_INCREASE_SCOPE', 'block', disciplines, 'No aumentar la exposición en estos ámbitos.');
    }
    if (unclassified) {
      constrain('NO_PROGRESSION', 'block', ['all'], 'Restricción en texto libre sin clasificar: no se progresa hasta que el entrenador la clasifique.');
      ask('La restricción de la ficha es texto libre: ¿a qué deporte o tipo de esfuerzo aplica, y si prohíbe aumentar?');
    }
  }

  // 4) Edad: desconocida no es adulto.
  if (a.is_minor === true) {
    reason('MINOR_ATHLETE', 'info', 'Deportista menor: prioridad a desarrollo, disfrute y supervisión; no se extrapolan dosis de adultos.');
    constrain('NO_ADULT_DOSE_EXTRAPOLATION', 'block', ['all'], 'Menor de edad.');
  } else if (a.is_minor === null || a.is_minor === undefined) {
    reason('AGE_UNKNOWN', 'warn', 'No consta la fecha de nacimiento: no se puede descartar que sea menor. Sin progresión hasta confirmarlo.');
    ask('¿Qué edad tiene? (Si es menor, el plan sigue reglas específicas.)');
    if (a.mode === 'football' || football.program_detected) constrain('NO_ADULT_DOSE_EXTRAPOLATION', 'warn', ['all'], 'Edad no confirmada en un perfil de fútbol.');
  }

  // 5) Síntomas actuales, incidencia activa y antecedentes.
  const recentPain = (s.pain && s.pain.recent) || [];
  if (s.active_incident) { reason('ACTIVE_INCIDENT', 'block', `Incidencia activa${s.active_incident.zone ? ` (${s.active_incident.zone})` : ''}: el plan queda condicionado a su evolución.`); tolerance.add('ACTIVE_INCIDENT'); }
  if (s.current_issues) { reason('CURRENT_ISSUE', 'warn', `Problema activo en la ficha: ${s.current_issues}`); tolerance.add('SYMPTOMS_REPORTED'); }
  if (recentPain.length) {
    const top = recentPain.reduce((m, p) => (p.pain > m.pain ? p : m), recentPain[0]);
    reason('SYMPTOMS_REPORTED', 'warn', `Molestia apuntada en los últimos días (máx. ${top.pain}/10${top.area ? `, ${top.area}` : ''}). No se da por resuelta sin confirmarlo.`);
    recentPain.forEach(p => facts.push({ metric: 'pain', value: p.pain, unit: '0-10', source: p.context || 'registro', observed_at: p.date }));
    tolerance.add('SYMPTOMS_REPORTED');
    ask('¿Cómo está la molestia ahora? ¿Le limita al correr o al entrenar fuerza?');
    if (num(top.pain) >= R.pain_no_intensity) {
      constrain('NO_INTENSITY_SYMPTOMS', 'block', ['run', 'trail', 'bike', 'football'], `Dolor ${top.pain}/10 reciente (umbral ${R.pain_no_intensity}): sin sesiones intensas hasta que el entrenador lo revise.`);
      constrain('NO_PROGRESSION', 'block', ['all'], `Dolor ${top.pain}/10 reciente: sin aumentar carga (tampoco con rodajes fáciles) hasta revisarlo.`);
      constrain('STRENGTH_EFFORT_ADAPTED', 'block', ['strength'], 'Dolor reciente: la clase reservada se conserva, pero la fuerza exigente necesita participación adaptada (o explícita) o RPE previsto moderado.');
    } else {
      // Dolor 1-2: no bloquea, pero tampoco habilita una progresión automática (caso dudoso: lo decide el entrenador).
      constrain('NO_PROGRESSION', 'warn', ['run', 'trail'], `Dolor ${top.pain}/10 reciente: caso dudoso, sin progresión automática; lo valora el entrenador.`);
    }
  }
  const painHistory = (s.pain && s.pain.history) || [];
  painHistory.forEach(p => facts.push({ metric: 'pain', value: p.pain, unit: '0-10', source: p.context || 'registro', observed_at: p.date, status: 'antecedent_to_confirm' }));
  if (painHistory.length) {
    reason('PAIN_HISTORY', 'info', 'Hay dolor apuntado hace más de 2 semanas: es un antecedente a confirmar, no un síntoma actual demostrado.');
    ask('Hace unas semanas apuntó dolor: ¿ha vuelto a aparecer?');
  }
  if (recentPain.length || s.active_incident) ask('Si la molestia persiste o aumenta, conviene una valoración profesional; el plan queda condicionado (RunFlow no diagnostica).');
  if (a.is_minor === true && (tolerance.size || recentPain.length || painHistory.length)) ask('Confirmar con el entrenador o la familia cómo se encuentra antes de cambiar nada.');

  // 6) Interrupción de la carrera (RF-01).
  // Se distinguen tres casos: vuelta tras interrupción (había carrera y paró), debut (empieza de cero)
  // e historial de carrera desconocido (no hay carreras en el periodo leído y no consta que empiece).
  const runner = ['running', 'trail', 'run'].includes(a.mode);
  const gap = num(s.days_since_last_run_as_of);
  const returnBlock = why => {
    constrain('NO_INTENSITY_RETURN', 'block', ['run', 'trail', 'bike', 'football'], why);
    constrain('NO_PROGRESSION', 'block', ['run', 'trail'], why);
  };
  if (runner && gap !== null && gap >= R.interruption_days) {
    const g = returnGuidance(s, R);
    reason('RECENT_INTERRUPTION', 'warn', `${gap} días sin carrera confirmada (última ${s.last_run_date}): vuelta tras interrupción aunque no haya restricción formal.`, { return_guidance: g });
    facts.push({ metric: 'days_since_last_confirmed_run', value: gap, unit: 'días naturales', source: 'contexto canónico', observed_at: s.as_of });
    tolerance.add('RECENT_INTERRUPTION');
    returnBlock(`Vuelta tras ${gap} días sin correr: sin intensidad y sin superar ${Math.round(g.reference_fraction * 100)} % de su volumen habitual hasta confirmar cómo responde (${g.factors.join('; ')}).`);
    ask('¿Por qué dejó de correr (lesión, enfermedad, viaje, otra actividad)? ¿Hizo otra actividad mientras tanto?');
  } else if (runner && gap === null && a.debut === true) {
    reason('DEBUT', 'info', 'Empieza a correr desde cero: protocolo de caminar y correr; la referencia es el protocolo, no un historial que no existe.');
  } else if (runner && gap === null && a.history_coverage && a.history_coverage !== 'unknown') {
    const h = s.history || {};
    const noRunHistory = !(num(h.avg_run_minutes) > 0) && !(num((h.minutes_by_discipline || {}).run) > 0) && !(num(h.weeks_with_data) > 0);
    reason('RECENT_INTERRUPTION', 'warn', noRunHistory ? 'Ninguna carrera confirmada en el periodo leído: no consta si es una vuelta o un debut.' : 'Ninguna carrera confirmada en el periodo leído.');
    tolerance.add('RECENT_INTERRUPTION');
    if (noRunHistory) {
      returnBlock('Sin carrera confirmada en el periodo leído: sin intensidad ni progresión hasta saber de dónde parte.');
      ask('¿Cuándo corrió por última vez y cuánto corría entonces?');
    }
  }

  // 7) Esfuerzo real frente al previsto: etiqueta «ligera» no hace ligera una sesión RPE 8-9.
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

  // 8) Cambio de estímulo aunque se cumpla la duración (RF-05 / RF-T04).
  for (const x of s.recent_sessions || []) {
    const lp = num(x.load_planned), la = num(x.load_actual), rpe = num(x.rpe), exp = num(x.rpe_expected_max);
    const loadUp = lp && la && la / lp >= R.stimulus_load_ratio;
    if ((loadUp || (rpe !== null && exp !== null && rpe > exp)) && !(tolerance.has('EXCESS_RPE') && excess.some(e => e.ref === x.ref && e.date === x.date))) {
      reason('STIMULUS_DEVIATION', 'warn', `${x.date}: ${x.minutes ?? '?'} de ${x.planned_minutes ?? '?'} min previstos, pero RPE ${rpe ?? '?'}${exp ? ` (previsto ≤ ${exp})` : ''}${loadUp ? ` y carga ${la} frente a ${lp}` : ''}: el estímulo fue más exigente de lo previsto.`, { ref: x.ref || null });
      tolerance.add('STIMULUS_DEVIATION');
    }
  }
  const methods = (s.intensity_sources || []).filter(m => m && m.method);
  if (new Set(methods.map(m => m.method)).size > 1) {
    reason('INTENSITY_METHODS_DIFFER', 'info', `La intensidad viene medida con métodos distintos (${methods.map(m => m.method).join(' / ')}): no se mezclan ni se suman; se muestran por separado.`);
  }
  methods.forEach(m => facts.push({ metric: 'intensity_distribution', value: m.values, unit: m.method, source: m.source || null }));

  // 9) Fútbol: exposición sin inventar minutos, partidos no confirmados.
  let exposure = null;
  if ((football.scheduled || []).length) {
    const list = football.scheduled;
    const known = list.filter(x => num(x.minutes) !== null);
    const unknown = list.filter(x => num(x.minutes) === null);
    exposure = { known_minutes: known.reduce((t, x) => t + num(x.minutes), 0), unknown_duration_units: unknown.length, unknown_by_kind: unknown.reduce((m, x) => ({ ...m, [x.kind]: (m[x.kind] || 0) + 1 }), {}), unit: 'min', note: 'Minutos conocidos + unidades sin duración. No se imputa por el patrón semanal.' };
    if (unknown.length) { reason('UNKNOWN_DURATION', 'info', `${unknown.length} sesión(es) prevista(s) sin duración: se cuentan como unidades, sin minutos.`); ask('¿Cuánto duran las sesiones que aparecen sin duración?'); }
    if (football.match_confirmed !== true) { reason('MATCH_UNCONFIRMED', 'info', 'No hay partido confirmado: no se organiza la semana respecto a un partido (MD±n).'); ask('¿Hay partido esta semana? ¿Qué día?'); }
  }

  // 10) Referencias fisiológicas vencidas o discrepantes.
  const z = s.zones || {};
  const thrA = num(z.threshold_active_sec_km), thrE = num(z.threshold_estimated_sec_km);
  // A los N días se revisa la vigencia según la fuente y la evidencia reciente: la antigüedad sola no la invalida.
  const reviewZ = num(z.last_measurement_days_ago) !== null && num(z.last_measurement_days_ago) > R.zones_review_days;
  const gapZ = thrA && thrE && Math.abs(thrE - thrA) / thrA * 100 > R.threshold_gap_pct;
  const supported = thrA && thrE && !gapZ && !z.sources_differ;
  if (gapZ || z.sources_differ || (reviewZ && !supported)) {
    reason('STALE_ZONES', 'warn', `Referencias de intensidad por confirmar${reviewZ ? ` (última medición hace ${z.last_measurement_days_ago} días${z.source ? `, fuente ${z.source}` : ''})` : ''}${gapZ ? ` (umbral en uso ${thrA} s/km frente a estimado reciente ${thrE} s/km)` : ''}${z.sources_differ ? ' (zonas locales e Intervals no coinciden)' : ''}. No se cambian zonas automáticamente.`);
    constrain('NO_EXACT_INTENSITY_FROM_STALE_REFERENCE', 'warn', ['run', 'trail'], 'Usar RPE/conversación hasta confirmar la referencia vigente.');
    ask('¿Siguen vigentes las zonas (fecha y fuente de la última prueba)?');
  } else if (reviewZ || z.validity === 'unknown') {
    reason('ZONES_REVIEW_DUE', 'info', `${reviewZ ? `Zonas medidas hace ${z.last_measurement_days_ago} días` : 'Zonas sin fecha de medición conocida'}${supported ? ', coherentes con la evidencia reciente' : ''}: revisar su vigencia (no caducan solas).`);
  }

  // 11) Reservas fijas: se conservan siempre (asistir no es lo mismo que esfuerzo).
  for (const r of s.reservations || []) if (r.gap_kind) reason('RESERVATION_GAP', 'info', `${r.date}: clase reservada sin sesión en el plan (${r.gap_kind}). No es una falta de asistencia; el plan debe incluirla.`);

  // 11b) Recuperación: varios marcadores peor que su base es una señal de tolerancia (no solo «falta el visto bueno»).
  const rec = s.recovery || {};
  if (rec.poor === true) {
    reason('POOR_RECOVERY', 'warn', `Recuperación peor que su base en ${(rec.failing || []).join(', ') || 'varios marcadores'} (últimos 7 días frente a las 4 semanas previas).`);
    tolerance.add('POOR_RECOVERY');
    ask('¿Cómo está durmiendo y descansando estos días? ¿Hay estrés o enfermedad?');
  }
  // 11c) Cumplimiento: sin completar lo previsto no se progresa (no es un problema de tolerancia).
  const adh = s.adherence || {};
  if (num(adh.required_due) > 0 && num(adh.pct) !== null) {
    const due = num(adh.required_due), done = num(adh.done) || 0, unconf = num(adh.unconfirmed) || 0;
    const lows = [];
    if (num(adh.pct) < R.min_adherence_pct) lows.push(`${done}/${due} obligatorias (${adh.pct} %)`);
    if (num(adh.volume_pct) !== null && num(adh.volume_pct) < R.min_volume_pct) lows.push(`${adh.volume_pct} % de los minutos previstos`);
    if (num(adh.key_missed) !== null && num(adh.key_missed) > R.key_sessions_missed_max) lows.push(`${adh.key_missed} sesión(es) clave sin hacer`);
    // Obligatorias sin confirmar: aunque se llegue al mínimo, se aclaran antes de progresar.
    if (!lows.length && unconf > 0) {
      reason('ADHERENCE_UNCONFIRMED', 'warn', `${unconf} sesión(es) obligatoria(s) sin confirmar: se aclara antes de progresar.`);
      ask('¿Hizo las sesiones que aparecen sin registro?');
      constrain('NO_PROGRESSION', 'warn', ['all'], 'Sesiones obligatorias sin confirmar: aclarar antes de subir.');
    }
    if (lows.length) {
      // Sin registro no es incumplimiento: si lo que falta es confirmar, se dice así.
      const onlyUnconfirmed = unconf > 0 && Math.round(((done + unconf) / due) * 100) >= R.min_adherence_pct && !(num(adh.key_missed) > R.key_sessions_missed_max);
      if (onlyUnconfirmed) {
        reason('ADHERENCE_UNCONFIRMED', 'warn', `${unconf} sesión(es) obligatoria(s) sin confirmar: no se sabe si se hicieron. Sin progresión hasta confirmarlo.`);
        ask('¿Hizo las sesiones que aparecen sin registro?');
      } else {
        reason('LOW_ADHERENCE', 'warn', `Cumplimiento por debajo del mínimo para progresar (${lows.join('; ')}; mínimos ${R.min_adherence_pct} % sesiones, ${R.min_volume_pct} % minutos, sin perder sesiones clave): se mantiene.`);
        ask('¿Por qué no pudo hacer algunas sesiones (tiempo, cansancio, molestias)?');
      }
      constrain('NO_PROGRESSION', 'warn', ['all'], 'Cumplimiento insuficiente o sin confirmar: mantener lo previsto, sin subir.');
    }
  }
  // 11d) Semana de transición tras reevaluar: una semana sin progresar y con el volumen limitado al confirmado.
  if (s.transition) {
    reason('TRANSITION_WEEK', 'warn', `La semana anterior se ${s.transition.previous_decision === 'reassess' ? 'reevaluó la tolerancia' : 'mantuvo por datos'}${(s.transition.previous_codes || []).length ? ` (${s.transition.previous_codes.join(', ')})` : ''}: semana de transición antes de volver a progresar.`);
    constrain('NO_PROGRESSION', 'block', ['run', 'trail', 'bike'], 'Semana de transición: sin subir el volumen confirmado.');
  }
  // 11e) Vuelta gradual tras levantar una restricción: sin intensidad y sin superar el volumen que ya tolera.
  const guide = returnGuidance(s, R);
  const released = (Array.isArray(s.recently_released) ? s.recently_released : []).filter(r => r.days_since_release === undefined || r.days_since_release === null || num(r.days_since_release) <= guide.window_days);
  if (released.length) {
    reason('RETURN_AFTER_RESTRICTION', 'warn', `Restricción levantada hace poco (${released.map(r => `${r.released_at}: ${r.text || (r.scope || []).join(', ')}`).join('; ')}): vuelta gradual durante ${guide.window_days} días (${guide.factors.join('; ')}), sin intensidad y sin superar lo que ya tolera. Referencias revisables por el entrenador.`, { return_guidance: guide });
    constrain('NO_PROGRESSION', 'block', ['run', 'trail', 'bike'], 'Vuelta tras restricción: sin subir el volumen confirmado.');
    constrain('NO_INTENSITY_RETURN', 'block', ['run', 'trail', 'bike', 'football'], 'Vuelta tras restricción: sin sesiones intensas durante el periodo de vuelta.');
  }

  // Combinación: una señal aislada no es receta; varias juntas degradan la decisión.
  const n = tolerance.size;
  if (s.active_incident || n >= 2) {
    constrain('NO_INTENSITY_PENDING_REVIEW', 'block', ['run', 'trail', 'bike', 'football'], `Varias señales a la vez (${[...tolerance].join(', ')}): sin intensidad hasta reevaluar la tolerancia.`);
    constrain('NO_PROGRESSION', 'block', ['run', 'trail', 'strength'], 'No progresar ni recuperar volumen perdido hasta reevaluar.');
    constrain('STRENGTH_EFFORT_ADAPTED', 'block', ['strength'], 'Las clases reservadas se conservan, pero cada una necesita participación adaptada, pendiente de revisión o no recomendada (explícito), o RPE previsto ≤ 6.');
    hypotheses.push({ capacity: 'tolerancia a la carrera', status: 'unconfirmed', evidence: [...tolerance], alternatives: ['Cansancio puntual', 'Falta de registro de carreras'] });
  } else if (n === 1) {
    constrain('NO_PROGRESSION', 'warn', ['run', 'trail'], `Una señal (${[...tolerance][0]}): mantener y vigilar, no progresar.`);
  }

  // Exposición de carrera que no se puede determinar (p. ej. actividad sin vincular en semanas de caminar y correr):
  // se dice y no se progresa automáticamente.
  const hx = s.history || {};
  const unknownExposure = num(hx.exposure_unknown_units) || 0, unknownMin = num(hx.exposure_unknown_minutes) || 0, lowConf = num(hx.exposure_low_confidence_units) || 0;
  if (unknownExposure > 0 || unknownMin > 0 || lowConf > 0) {
    const parts = [unknownExposure && `${unknownExposure} actividad(es) sin minutos corriendo determinables`, unknownMin && `${unknownMin} min sin saber si fueron corriendo o andando`, lowConf && `${lowConf} estimación(es) poco respaldada(s)`].filter(Boolean);
    reason('EXPOSURE_UNCERTAIN', 'warn', `Exposición de carrera incierta: ${parts.join('; ')}${(hx.exposure_reasons || []).length ? ` (${hx.exposure_reasons.join('; ')})` : ''}. La referencia solo cuenta lo respaldado y no se progresa automáticamente.`, { exposure: { unknown_units: unknownExposure, unknown_minutes: unknownMin, low_confidence_units: lowConf } });
    ask('¿Esas salidas fueron de caminar y correr o de carrera continua? ¿Cuántos minutos corrió?');
    constrain('NO_PROGRESSION', 'warn', ['run', 'trail'], 'Exposición de carrera incierta: aclarar antes de subir.');
  }

  // Temporada: el plan teórico no es tolerancia real (RF-02).
  const plannedRun = num(s.plan && s.plan.planned_run_minutes);
  const recentRun = num(s.history && s.history.avg_run_minutes);
  if (plannedRun && (tolerance.has('RECENT_INTERRUPTION') || (recentRun !== null && plannedRun > Math.max(recentRun, 1) * R.season_overreach_factor))) {
    reason('SEASON_REVIEW_REQUIRED', 'warn', `El plan pide ${plannedRun} min de carrera y lo confirmado reciente es ${recentRun === null ? 'desconocido' : `${recentRun} min/semana`}${tolerance.has('RECENT_INTERRUPTION') ? ' tras una interrupción' : ''}: revisar la temporada. No se recupera el volumen perdido ni se trasladan sesiones atrasadas.`);
  }

  // Decisión.
  const mismatch = reasons.some(r => r.code === 'PROFILE_MISMATCH');
  const blocking = needsInput || mismatch;
  let decision, readiness, dataStatus;
  if (blocking) { decision = 'insufficient_data'; readiness = null; dataStatus = mismatch ? 'needs_confirmation' : 'needs_input'; }
  else if (constraints.some(c => c.code === 'NO_INTENSITY_PENDING_REVIEW')) { decision = 'reassess'; readiness = s.active_incident ? 'rojo' : 'ambar'; }
  else if (s.restrictions_status === 'unavailable') { decision = 'hold'; readiness = null; }
  else if (n === 1 || constraints.some(c => c.code === 'NO_PROGRESSION' || c.code === 'NO_AUTOMATIC_PRESCRIPTION')) { decision = 'hold'; readiness = 'ambar'; }
  else {
    const h = s.history || {};
    const knownMode = a.mode && a.mode !== 'unknown';
    const ready = knownMode && a.is_minor === false && !missing.length && (h.consistent_weeks || 0) >= R.consistent_weeks_for_increase
      && s.recovery && s.recovery.good === true && !reasons.some(r => r.severity !== 'info' && r.code !== 'RESERVATION_GAP')
      && (s.recent_sessions || []).some(x => num(x.rpe) !== null && num(x.rpe_expected_max) !== null && num(x.rpe) <= num(x.rpe_expected_max));
    decision = ready ? 'increase' : 'hold';
    readiness = knownMode ? (reasons.some(r => r.severity === 'warn') ? 'ambar' : 'verde') : null;
  }
  if (!dataStatus) dataStatus = missing.length || s.restrictions_status === 'unavailable' || reasons.some(r => ['UNKNOWN_DURATION', 'MATCH_UNCONFIRMED', 'STALE_ZONES', 'AGE_UNKNOWN'].includes(r.code)) || (a.history_coverage && a.history_coverage !== 'ok') ? 'partial' : 'complete';
  const confidence = blocking ? 'low' : dataStatus === 'complete' && n === 0 ? 'high' : 'medium';
  const causes = [needsInput && 'needs_input', mismatch && 'needs_confirmation'].filter(Boolean);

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
    decision, readiness, confidence, data_status: dataStatus, data_status_causes: causes,
    minimums_missing: missing,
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
/*
 * Separado del estructural: { structural, sporting: pass|warn|block|not_applicable, reasons, actions }. Nunca escribe.
 * explicitPlan: true cuando se comprueba una propuesta o una semana que se va a guardar/aplicar (también vacía: clear_week).
 *   Sin plan explícito (vista previa sin plan) el resultado es informativo: not_applicable.
 * fromDate: lo anterior (días pasados, sesiones protegidas) no se comprueba.
 * signals: los del Decision Engine (reservas, disponibilidad, fútbol, historial por disciplina, modo).
 */
function sportingCheck({ workouts, decision, reservations, signals = null, structuralOk = null, plannedRunMinutes = null, referenceRunMinutes = null, explicitPlan = null, fromDate = null, planReview = null } = {}) {
  const from = fromDate || '0000-00-00';
  const list = (workouts || []).filter(Boolean).filter(w => !w.workout_date || String(w.workout_date) >= from);
  const explicit = explicitPlan === null ? list.length > 0 : Boolean(explicitPlan);
  const reasons = [], actions = [];
  const add = (code, severity, text, extra = {}) => reasons.push({ code, severity, text, ...extra });
  const c = code => (decision && (decision.constraints || []).find(x => x.code === code)) || null;
  const blockC = code => Boolean(c(code) && c(code).severity === 'block');
  const sg = signals || {};
  const res = (reservations || sg.reservations || []).filter(r => r.required !== false && String(r.date) >= from);
  const avail = new Map((sg.availability || []).map(d => [d.date, d]));
  const mode = (sg.athlete || {}).mode || 'unknown';
  const primary = mode === 'football' ? ['football'] : mode === 'bike' ? ['bike'] : ['running', 'trail', 'run'].includes(mode) ? ['run', 'trail'] : [];

  // Lo que el generador no pudo resolver (no hay sesión válida que quepa): aviso con pregunta, nunca un plan aceptado sin más.
  (Array.isArray(planReview) ? planReview : []).forEach(x => add(x.code || 'PLAN_REVIEW_REQUIRED', 'warn', x.text, { question: '¿Puede tener más tiempo ese día, u otro día con tiempo suficiente?', ...(x.date ? { workout: { date: x.date } } : {}) }));
  if (!explicit) return { structural: structuralOk === null ? 'not_run' : structuralOk ? 'pass' : 'fail', sporting: reasons.length ? 'warn' : 'not_applicable', reasons, actions, note: 'No hay plan que comprobar (vista previa informativa).', ruleset_version: RULESET_VERSION };

  if (blockC('SOURCE_UNAVAILABLE')) add('SOURCE_UNAVAILABLE', 'block', 'Hay datos de seguridad sin evaluar (restricciones): no se guarda ni aplica nada hasta poder comprobarlos.');
  if (decision && decision.decision === 'insufficient_data') {
    const extra = list.filter(w => !(isStrength(w) && res.some(r => r.date === w.workout_date)));
    if (extra.length) add(decision.data_status === 'needs_confirmation' ? 'NEEDS_CONFIRMATION' : 'NO_PLAN_WITHOUT_MINIMUMS', 'block', decision.data_status === 'needs_confirmation' ? 'Hay que confirmar el perfil/programa antes de planificar: no se añade ni se quita nada.' : 'Faltan datos mínimos: se hacen preguntas, no un plan automático.');
  }

  // Emparejar cada reserva con UNA sesión de fuerza ese día (compromiso fijo); lo demás es exposición añadida.
  const commitmentOf = new Map();
  for (const r of res) {
    const w = list.find(x => isGuidedClass(x) && x.workout_date === r.date && !commitmentOf.has(x));
    if (w) commitmentOf.set(w, r);
  }
  // Igual con el programa de fútbol: cada entreno/partido/fuerza oficial se empareja con UNA sesión de ese día.
  const programOf = new Map();
  for (const item of ((sg.football || {}).scheduled || []).filter(x => String(x.date) >= from)) {
    const family = item.kind === 'strength' ? 'strength' : 'football';
    const w = list.find(x => x.workout_date === item.date && !commitmentOf.has(x) && !programOf.has(x) && (family === 'strength' ? isStrength(x) : disciplineOf(x) === 'football'));
    if (w) programOf.set(w, item);
  }
  // Exposición POTENCIAL por disciplina: también cuenta lo opcional (lo que el plan permite hacer).
  const perDayKind = new Map();
  const extraByKind = new Map();
  let hardCount = 0;
  list.forEach((w, i) => {
    const cost = plannedCost(w);
    const kind = cost.kind;
    const ref = { index: i, date: w.workout_date || w.day || null, title: w.title || w.type || null };
    const reservation = commitmentOf.get(w) || null;
    const part = participationOf(w);
    const programItem = programOf.get(w) || null;
    const commitment = Boolean(reservation) || Boolean(programItem);
    if (cost.hard) hardCount += 1;
    // Compromiso del programa modificado (más largo o más corto): también es un cambio, no solo añadir.
    if (programItem && num(programItem.minutes) !== null && !part) {
      const minutes = num(w.planned_duration_min);
      if (minutes === null || Math.abs(minutes - num(programItem.minutes)) > 10) add('FIXED_COMMITMENT_CHANGED', 'block', `${ref.date}: el programa marca ${programItem.minutes} min de ${programItem.kind === 'strength' ? 'fuerza' : 'fútbol'} y el plan pone ${minutes ?? 'sin duración'}. Una modificación también se comprueba; si debe adaptarse, se marca la participación.`, { workout: ref });
    }

    // Intensidad bloqueada: también si es opcional.
    const intensityBlock = INTENSITY_BLOCKS.find(code => blockC(code) && scopeCovers(c(code).scope, kind));
    if (cost.hard && kind !== 'strength' && intensityBlock) {
      const why = { NO_INTENSITY_PENDING_REVIEW: 'hasta reevaluar', NO_INTENSITY_SYMPTOMS: 'por dolor reciente', NO_INTENSITY_RETURN: 'durante la vuelta tras una restricción' }[intensityBlock];
      add('INTENSITY_BLOCKED', 'block', `${ref.date || ''} «${ref.title || 'Sesión'}»${cost.optional ? ' (opcional)' : ''}: sesión intensa con la intensidad bloqueada ${why}. Opcional no significa ligera.`, { workout: ref, constraint: intensityBlock });
      actions.push({ type: 'retain_pending_review', workout: ref, note: 'Retirar del plan; no sustituir por otro trabajo intenso. Si el entrenador quiere, rodaje suave corto o descanso.' });
    }
    // Clase reservada con la tolerancia en revisión: participación explícita o esfuerzo previsto moderado.
    // Fuerza exigente fuera de la clase (libre, en casa) con la tolerancia en revisión: también se revisa.
    if (!reservation && kind === 'strength' && blockC('STRENGTH_EFFORT_ADAPTED') && !part) {
      const rpeT = cost.rpe_target;
      const demanding = rpeT === null || rpeT === undefined || rpeT >= ((decision.rules || {}).strength_demanding_rpe || 7);
      if (demanding) add('STRENGTH_EFFORT_REVIEW', 'block', `${ref.date || ''} «${ref.title || 'Fuerza'}»: fuerza ${rpeT ? `a RPE ${rpeT}` : 'sin esfuerzo previsto'} con dolor o tolerancia en revisión. Adaptarla (participación o RPE moderado) o retirarla; no se sustituye por otro trabajo exigente.`, { workout: ref });
    }
    if (reservation && c('STRENGTH_EFFORT_ADAPTED')) {
      if (!part && !(cost.rpe_target !== null && cost.rpe_target !== undefined && cost.rpe_target <= 6)) {
        add('STRENGTH_PARTICIPATION_REQUIRED', c('STRENGTH_EFFORT_ADAPTED').severity, `${ref.date} clase reservada: se conserva, pero hay que marcar la participación (adaptada, pendiente de revisión o no recomendada) o un RPE previsto ≤ 6. ${cost.rpe_target ? `Ahora pide RPE ${cost.rpe_target}.` : 'No consta el esfuerzo previsto.'}`, { workout: ref });
        actions.push({ type: 'keep_reservation_set_participation', workout: ref });
      }
    }
    // Reserva: día, hora y duración EXACTOS, también con participación adaptada (se adapta el contenido, no la reserva).
    if (reservation && reservation.duration_min) {
      const minutes = num(w.planned_duration_min);
      if (minutes === null || minutes !== num(reservation.duration_min)) add('FIXED_COMMITMENT_CHANGED', 'block', `${ref.date}: la clase reservada dura ${reservation.duration_min} min y el plan pone ${minutes ?? 'sin duración'}${part ? ` (participación ${part})` : ''}. Se conservan día, hora y duración; adaptar o no asistir se marca en la participación, sin recortar la reserva.`, { workout: ref });
    }
    const wTime = F.decisionFields(w).start_local;
    if (reservation && reservation.start_local && wTime && String(wTime).slice(0, 5) !== String(reservation.start_local).slice(0, 5)) {
      add('FIXED_COMMITMENT_CHANGED', 'block', `${ref.date}: la clase reservada es a las ${String(reservation.start_local).slice(0, 5)} y el plan la pone a las ${String(wTime).slice(0, 5)}.`, { workout: ref });
    }
    if (reservation && reservation.start_local && !wTime) add('FIXED_COMMITMENT_TIME_UNVERIFIED', 'block', `${ref.date}: la clase reservada es a las ${String(reservation.start_local).slice(0, 5)} y la sesión no indica hora: no se puede dar por verificada (no se inventa la hora).`, { workout: ref });
    if (reservation && cost.optional) add('RESERVATION_MADE_OPTIONAL', 'block', `${ref.date}: la clase reservada es obligatoria y el plan la marca como opcional. No asistir se marca en la participación (no recomendada / pendiente de revisión).`, { workout: ref });
    if (!reservation && isGuidedClass(w) && res.some(r => r.date === w.workout_date)) add('RESERVATION_DUPLICATED', 'block', `${ref.date}: clase dirigida duplicada ese día; la reserva es una sola.`, { workout: ref });
    // Carga complementaria con restricción de no aumentar: cualquier sesión que no sea compromiso fijo ni del deporte principal.
    if (!commitment && blockC('NO_SUPPLEMENTAL_INCREASE') && !primary.includes(kind)) {
      add('SUPPLEMENTAL_LOAD_BLOCKED', 'block', `${ref.date || ''} «${ref.title || 'Sesión'}» (${kind}${cost.optional ? ', opcional' : ''}): carga complementaria añadida con una restricción de no aumentar.`, { workout: ref });
    }
    // Sin base para prescribir: solo compromisos fijos.
    if (!commitment && blockC('NO_AUTOMATIC_PRESCRIPTION')) add('NO_AUTOMATIC_PRESCRIPTION', 'block', `${ref.date || ''} «${ref.title || 'Sesión'}»: sin historial real no se prescribe automáticamente.`, { workout: ref });
    // Opcionales también respetan disponibilidad y dobles.
    if (cost.optional && w.workout_date && avail.size) {
      const d = avail.get(w.workout_date);
      if (!d || d.status === 'unavailable' || d.status === 'rest') add('OPTIONAL_OUTSIDE_AVAILABILITY', 'block', `${ref.date} «${ref.title}»: opcional en un día sin disponibilidad.`, { workout: ref });
      else if (reservation === null && res.some(r => r.date === w.workout_date) && !(d.double && d.double.allowed)) add('OPTIONAL_DOUBLE_NOT_ALLOWED', 'block', `${ref.date} «${ref.title}»: complemento el día de la clase y la ficha no permite doblar.`, { workout: ref });
    }
    if (cost.optional && res.some(r => r.date === w.workout_date) && c('NO_INTENSITY_PENDING_REVIEW')) {
      add('OPTIONAL_DOUBLE_NOT_ADVISED', 'warn', `${ref.date}: complemento opcional el día de la clase con la tolerancia por confirmar. No es obligatorio y no se penaliza si no lo hace.`, { workout: ref });
    }
    const key = kind;
    perDayKind.set(key, (perDayKind.get(key) || 0) + (num(w.planned_duration_min) || 0));
    if (!commitment) extraByKind.set(key, (extraByKind.get(key) || 0) + (num(w.planned_duration_min) || 0));
    blockSemanticIssues(w).forEach(issue => add(issue.code, 'block', issue.text, { workout: ref }));
    F.factConflicts(w).forEach(issue => add(issue.code, 'block', issue.text, { workout: ref }));
  });
  // Reservas que el plan ha quitado (también un plan vacío explícito, p. ej. clear_week).
  for (const r of res) {
    if (![...commitmentOf.values()].includes(r)) add('FIXED_COMMITMENT_MISSING', 'block', `${r.date}: la clase reservada no está en el plan. Se conserva siempre (día y duración); no asistir o adaptarla se marca explícitamente, no se borra.`);
  }
  // Ámbitos con «no aumentar»: exposición prevista frente a la confirmada reciente, por disciplina.
  // Prohibición global de aumentar (p. ej. dolor ≥ 3): exposición por disciplina (sin compromisos fijos) frente a lo confirmado.
  const globalNo = c('NO_PROGRESSION');
  if (globalNo && globalNo.severity === 'block' && (globalNo.scope || []).includes('all')) {
    const base = (sg.history || {}).minutes_by_discipline || {};
    for (const [k, planned] of extraByKind) {
      if (['run', 'trail'].includes(k) || !planned) continue; // carrera: límite de volumen propio
      const ref = num(base[k]);
      if (ref === null) add('EXPOSURE_UNVERIFIABLE', 'block', `${k}: ${planned} min previstos y no hay exposición reciente confirmada para comprobar que no aumenta.`);
      else if (planned > ref) add('EXPOSURE_INCREASE_BLOCKED', 'block', `${k}: ${planned} min previstos (incluidos opcionales) frente a ${ref} min/semana confirmados, con la orden de no aumentar carga.`);
    }
  }
  const scoped = c('NO_INCREASE_SCOPE');
  if (scoped && scoped.severity === 'block') {
    const ref = (sg.history || {}).minutes_by_discipline || {};
    const kinds = ['run', 'trail', 'bike', 'football', 'strength', 'walk'].filter(k => scopeCovers(scoped.scope, k));
    for (const k of kinds) {
      const planned = perDayKind.get(k) || 0;
      if (!planned) continue;
      const base = num(ref[k]);
      if (base === null) add('EXPOSURE_UNVERIFIABLE', 'block', `${k}: ${planned} min previstos y no hay exposición reciente confirmada para comprobar que no aumenta.`);
      // Prohibición expresa de aumentar: límite estricto, sin margen (criterio de Urtzi, 2026-12-31: con 30, 31 se bloquea).
      else if (planned > base + (DEFAULT_RULES.no_increase_margin_min ?? 0)) add('EXPOSURE_INCREASE_BLOCKED', 'block', `${k}: ${planned} min previstos (incluidos los opcionales) frente a ${base} min/semana confirmados, con una restricción de no aumentar (límite estricto, sin margen).`, { planned, reference: base, discipline: k });
    }
    // «No aumentar intensidad»: sesiones intensas previstas frente a las confirmadas; sin referencia, no se puede comprobar.
    if (scoped.scope.includes('intensity') && hardCount) {
      const baseHard = num((sg.history || {}).hard_sessions_per_week);
      if (baseHard === null) add('INTENSITY_UNVERIFIABLE', 'block', `${hardCount} sesión(es) intensa(s) prevista(s) y no hay intensidad reciente confirmada para comprobar que no aumenta.`);
      else if (hardCount > baseHard) add('INTENSITY_INCREASE_BLOCKED', 'block', `${hardCount} sesiones intensas previstas frente a ${baseHard}/semana confirmadas, con una restricción de no aumentar la intensidad.`);
    }
  }
  // Sin progresión permitida: la exposición de carrera que el plan PERMITE (también opcionales) no supera lo tolerado.
  // Límite estricto (transición, vuelta, dolor, restricción, reevaluar): sin margen. «Mantener» normal: margen configurable.
  const exposure = Math.max(num(plannedRunMinutes) || 0, runExposure(list));
  const noIncrease = decision && decision.decision !== 'increase';
  const debut = Boolean((sg.athlete || {}).debut) || (decision && (decision.reason_codes || []).includes('DEBUT'));
  if (debut) {
    // Debut: la referencia es el protocolo de caminar y correr (primer paso), no un historial que no existe.
    const first = P.WALK_RUN_STEPS[0];
    list.filter(w => !isStrength(w) && ['run', 'trail'].includes(disciplineOf(w))).forEach((w, i) => {
      const ref = { index: i, date: w.workout_date || null, title: w.title || null };
      if (!F.isWalkRun(w)) add('DEBUT_CONTINUOUS_RUN', 'block', `${ref.date || ''} «${ref.title || 'Carrera'}»: empieza de cero y la sesión es de carrera continua (${num(w.planned_duration_min) ?? '?'} min). Primero, caminar y correr.`, { workout: ref });
      else if (runMinutesOf(w) > first.run_minutes) add('DEBUT_RUN_ABOVE_PROTOCOL', 'block', `${ref.date || ''} «${ref.title}»: ${runMinutesOf(w)} min corriendo; para empezar, como mucho ${first.run_minutes} (${first.reps} × ${first.run}').`, { workout: ref });
    });
  } else if (exposure && referenceRunMinutes !== null && referenceRunMinutes !== undefined && noIncrease) {
    // Orden explícita de no progresar (cualquier gravedad): sin margen. El margen solo vale para un «mantener» sin esa orden.
    const strict = Boolean(c('NO_PROGRESSION'));
    const margin = strict ? 1 : ((decision.rules || {}).hold_volume_margin || 1.1);
    let limit = Math.round(Math.max(referenceRunMinutes, 1) * margin);
    // Protocolo de caminar y correr (según los BLOQUES): sin orden de no progresar, se permite el paso siguiente del
    // protocolo, no un porcentaje. Con orden de no progresar (cumplimiento, dolor, vuelta…) no hay paso extra.
    const runSessions = list.filter(w => !isStrength(w) && ['run', 'trail'].includes(disciplineOf(w)));
    const protocolWeek = runSessions.length > 0 && runSessions.every(F.isWalkRun) && (num((sg.history || {}).walk_minutes_in_running) || 0) > 0;
    let protocolStep = null;
    if (!strict && protocolWeek) {
      protocolStep = P.WALK_RUN_STEPS.map(x => x.run_minutes * P.WALK_RUN_DAYS).find(m => m > referenceRunMinutes) ?? null;
      if (protocolStep !== null) limit = Math.max(limit, protocolStep);
    }
    if (exposure > limit) add('VOLUME_ABOVE_TOLERANCE', 'block', `El plan permite ${exposure} min de carrera (incluidos opcionales) frente a ${referenceRunMinutes} min tolerados recientes; límite ${limit} min (${strict ? 'límite estricto, sin margen' : protocolStep !== null ? `siguiente paso del protocolo de caminar y correr` : `mantener, margen ×${margin}`}) con la progresión bloqueada.`, { exposure, reference: referenceRunMinutes, limit, strict });
  }
  // Protocolo de caminar y correr completo (sesiones, separación también entre semanas, tramos, recuperaciones,
  // minutos por sesión y por semana, intensidad, disponibilidad): la misma definición que el generador.
  {
    const runSessions = list.filter(w => !isStrength(w) && ['run', 'trail'].includes(disciplineOf(w)));
    const novice = NOVICE.test(norm(((sg.athlete || {}).experience) || ''));
    const anyWalkRun = runSessions.some(w => F.isWalkRun(w) || metaOf(w).walk_run);
    if (runSessions.length && (debut || (novice && anyWalkRun))) {
      let stepIdx = 0;
      // Paso permitido: el completado con evidencia suficiente + 1 (un paso por semana, como el generador); con orden de
      // no progresar, el mismo paso. Sin paso completado identificable, por minutos de referencia.
      const done = ((sg.history || {}).walk_run_steps_completed || []);
      if (!debut && done.length) stepIdx = Math.min(Math.max(...done) + (c('NO_PROGRESSION') ? 0 : 1), P.WALK_RUN_STEPS.length - 1);
      else if (!debut && referenceRunMinutes !== null && referenceRunMinutes !== undefined) {
        const weekly = P.WALK_RUN_STEPS.map(x => x.run_minutes * P.WALK_RUN_DAYS);
        const lim = c('NO_PROGRESSION') ? referenceRunMinutes : (weekly.find(m => m > referenceRunMinutes) ?? referenceRunMinutes);
        stepIdx = P.walkRunStepForWeekly(lim);
      }
      const availability = (sg.availability || []).length ? avail : null;
      P.walkRunProtocolCheck(runSessions, { step: stepIdx, previousRunDate: sg.last_run_date || null, availability, measure: { exposure: F.runExposureOf, structure: F.runStructure, hard: w => plannedCost(w).hard } })
        .forEach(x => add(x.code, 'block', x.text, { protocol_step: stepIdx, ...(x.date ? { workout: { date: x.date } } : {}) }));
    }
  }
  const status = reasons.some(r => r.severity === 'block') ? 'block' : reasons.some(r => r.severity === 'warn') ? 'warn' : 'pass';
  return { structural: structuralOk === null ? 'not_run' : structuralOk ? 'pass' : 'fail', sporting: status, reasons, actions, ruleset_version: RULESET_VERSION };
}

// ---------- adaptador desde el contexto canónico ----------
const paceSec = v => { const m = String(v || '').match(/(\d+):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// Recuperación: solo se valora con cobertura suficiente (una medición por ventana no basta).
// status: 'insufficient_data' (no se sabe) | 'good' | 'mixed' (algún marcador peor) | 'poor' (≥ N marcadores peor).
function recoveryMarkers(rec, rules = DEFAULT_RULES) {
  const out = [];
  for (const [k, label] of [['sleep_h', 'sueño'], ['hrv', 'VFC'], ['resting_hr', 'pulso en reposo']]) {
    const x = rec && rec[k];
    if (!x || !x.last7 || !x.prev28 || num(x.last7.mean) === null || num(x.prev28.mean) === null) continue;
    const covered = (num(x.last7.n) || 0) >= rules.recovery_min_last7 && (num(x.prev28.n) || 0) >= rules.recovery_min_prev28;
    const now = num(x.last7.mean), base = num(x.prev28.mean);
    const worse = k === 'sleep_h' ? now < base - rules.recovery_sleep_drop_h : k === 'hrv' ? now < base * (1 - rules.recovery_hrv_drop_pct / 100) : now > base + rules.recovery_rhr_rise_bpm;
    out.push({ key: k, label, covered, worse, n_last7: num(x.last7.n) || 0, n_prev28: num(x.prev28.n) || 0 });
  }
  return out;
}
function recoveryStatus(rec, rules = DEFAULT_RULES) {
  const markers = recoveryMarkers(rec, rules);
  const covered = markers.filter(m => m.covered);
  const coverage = markers.map(m => `${m.label} ${m.n_last7}/7 · base ${m.n_prev28}/28`).join('; ') || 'sin datos';
  if (!covered.length) return { status: 'insufficient_data', good: null, poor: null, failing: [], coverage };
  const failing = covered.filter(m => m.worse).map(m => m.label);
  const poor = failing.length >= rules.poor_recovery_markers;
  return { status: poor ? 'poor' : failing.length ? 'mixed' : 'good', good: failing.length === 0, poor, failing, coverage };
}
function recoveryGood(rec, rules = DEFAULT_RULES) { return recoveryStatus(rec, rules).good; }

// Vuelta tras restricción o interrupción: ventana y referencia individualizadas (revisables, nunca progresión automática).
const NOVICE = /nuevo|ninguna|principiante|inicia|^0 años/;
function returnGuidance(s, rules = DEFAULT_RULES) {
  const a = (s && s.athlete) || {};
  const rel = ((s && s.recently_released) || [])[0] || null;
  const restricted = rel && num(rel.restricted_days) !== null ? num(rel.restricted_days) : null;
  const gap = num(s && s.days_since_last_run_as_of);
  const byDisc = ((s && s.history) || {}).minutes_by_discipline || {};
  const alternative = ['bike', 'walk', 'strength', 'other'].some(k => (num(byDisc[k]) || 0) >= 30);
  const novice = NOVICE.test(norm(a.experience));
  const long = (restricted !== null && restricted >= rules.return_long_after_days) || (gap !== null && gap >= rules.return_long_after_days);
  const factors = [];
  let window = rules.return_window_days;
  if (long) { window = rules.return_window_long_days; factors.push(`interrupción/restricción larga (${Math.max(restricted || 0, gap || 0)} días)`); }
  if (novice) { window = rules.return_window_long_days; factors.push('nivel inicial'); }
  if (rel && rel.text) factors.push(`causa: ${String(rel.text).slice(0, 60)}`);
  const fraction = alternative ? rules.return_reference_with_alternative : rules.return_reference_fallback;
  factors.push(alternative ? 'mantuvo actividad alternativa' : 'sin actividad alternativa registrada');
  if (!long && !novice) factors.push(`ventana base ${rules.return_window_days} días`);
  return { window_days: window, reference_fraction: fraction, factors, automatic_progression: false };
}

// Referencia de volumen «que ya tolera» para limitar una semana sin progresión.
// Vuelta: lo corrido la semana revisada (o, si no corrió, media de semanas activas × fracción individual).
// Resto: el mayor entre la semana revisada y la media de semanas con carrera (las semanas a cero no la hunden).
function recentRunReference(hist, review, extra = {}, rules = DEFAULT_RULES) {
  const last = num((((review || {}).summary || {}).executed || {}).running_minutes);
  const active = hist.filter(w => (w.running_minutes || 0) > 0);
  const activeAvg = active.length ? Math.round(active.reduce((t, w) => t + w.running_minutes, 0) / active.length) : null;
  if (Array.isArray(extra.recently_released) && extra.recently_released.length) {
    if (last) return last;
    const fraction = num(extra.return_reference_fraction) ?? rules.return_reference_fallback;
    return activeAvg === null ? null : Math.round(activeAvg * fraction);
  }
  if (last === null && activeAvg === null) return null;
  return Math.max(last || 0, activeAvg || 0);
}
// Exposición de carrera que el plan PERMITE (obligatorias + opcionales).
// Minutos corriendo según los BLOQUES efectivos (no según runflow_meta): solo los bloques de andar los rebajan.
const runMinutesOf = w => F.runExposureOf(w).run;
function runExposure(workouts) {
  return (workouts || []).filter(Boolean).filter(w => !isStrength(w) && ['run', 'trail'].includes(disciplineOf(w))).reduce((t, w) => t + runMinutesOf(w), 0);
}
function signalsFromWeeklyContext(ctx, extra = {}) {
  const c = ctx || {};
  const ath = c.athlete || {}, goals = c.goals || {}, cons = c.constraints || {};
  const fixed = c.fixed_commitments || [];
  const goalName = (goals.main && goals.main.name) || goals.objective_text || null;
  const lc = ath.last_confirmed || {};
  const hist = ((c.history || {}).weeks || []);
  const review = c.review || {};
  const units = review.executed_units || [];
  // Fútbol previsto: todo lo del programa (entrenos, partidos y fuerza), una vez por día/tipo/hora.
  const seen = new Set();
  const scheduled = [];
  for (const d of ((c.target_week || {}).days || [])) for (const x of d.football || []) {
    const k = `${d.date}|${x.kind}|${x.time_local || ''}|${x.title || ''}`;
    if (seen.has(k) || !['football_training', 'match', 'strength'].includes(x.kind)) continue;
    seen.add(k); scheduled.push({ date: d.date, kind: x.kind, minutes: x.minutes ?? null });
  }
  const programDetected = scheduled.length > 0 || fixed.some(x => /^football_/.test(x.kind)) || Boolean(extra.football_program_detected);
  const footballUnits = units.filter(u => u.discipline === 'football').length + hist.reduce((t, w) => t + (((w.by_discipline_minutes || {}).football || 0) > 0 ? 1 : 0), 0);
  const goalNorm = norm(goalName);
  const mode = extra.mode || (/futbol|football/.test(goalNorm) || footballUnits > 0 ? 'football'
    : /trail|montana|ultra/.test(goalNorm) ? 'trail'
      : /cicl|bici|bike|cycl|btt|gravel|gran fondo/.test(goalNorm) ? 'bike'
      : /senderismo|caminar|salud|fitness/.test(goalNorm) ? 'general_fitness'
        : (c.season && c.season.guided) || /10k|5k|media|maraton|carrera|correr|run/.test(goalNorm) ? 'running' : 'unknown');
  let consistent = 0;
  for (let i = hist.length - 1; i >= 0 && (hist[i].units || 0) > 0; i -= 1) consistent += 1;
  // Semanas con carrera: cuenta la actividad aunque sus minutos corriendo no se puedan determinar.
  const withRun = hist.filter(w => (w.running_minutes || 0) > 0 || (w.running_duration_minutes || 0) > 0);
  const byDisc = {};
  if (hist.length && (c.history || {}).coverage !== 'unknown') {
    for (const k of ['run', 'trail', 'bike', 'football', 'strength', 'walk']) byDisc[k] = Math.round(hist.reduce((t, w) => t + (num((w.by_discipline_minutes || {})[k]) || 0), 0) / hist.length);
  }
  const reviewExec = ((review.summary || {}).executed) || {};
  // Incertidumbre de la exposición: semana revisada y la anterior (las que forman la referencia reciente).
  const recentWeeks = [reviewExec, hist[hist.length - 1] || {}];
  const exposureUnknown = recentWeeks.reduce((t, w) => t + (num(w.running_exposure_unknown_units) || 0), 0);
  const exposureUnknownMinutes = recentWeeks.reduce((t, w) => t + (num(w.running_unknown_minutes) || 0), 0);
  const exposureLowConfidence = recentWeeks.reduce((t, w) => t + (num(w.running_exposure_low_confidence_units) || 0), 0);
  const exposureReasons = [...new Set(recentWeeks.flatMap(w => w.running_exposure_reasons || []))].slice(0, 6);
  const walkInRunning = hist.reduce((t, w) => t + (num(w.running_walk_minutes) || 0), 0) + (num(reviewExec.running_walk_minutes) || 0);
  const loadOf = s => { const list = units.filter(u => (s.unit_ids || []).includes(u.unit_id) && num(u.load_observed) !== null); return list.length ? list.reduce((t, u) => t + num(u.load_observed), 0) : null; };
  const sessions = (review.sessions || []).filter(x => x.feedback && x.feedback.rpe !== null && x.feedback.rpe !== undefined).map(x => ({ ref: x.workout_id, date: x.date, discipline: x.discipline, label: x.title, minutes: x.executed_minutes, planned_minutes: x.planned && x.planned.minutes, rpe: x.feedback.rpe, rpe_expected_max: x.planned && x.planned.rpe_expected_max, pain: x.feedback.pain, load_planned: x.planned && x.planned.load, load_actual: loadOf(x) }));
  // Unidades realizadas sin sesión prevista (fútbol, registros sueltos) con RPE/dolor.
  units.filter(u => u.feedback && (u.feedback.rpe !== null || u.feedback.pain !== null) && !(u.link && u.link.workout_id)).forEach(u => sessions.push({ ref: u.unit_id, date: u.date, discipline: u.discipline, label: u.subtype || u.name, minutes: u.minutes, planned_minutes: null, rpe: u.feedback.rpe, rpe_expected_max: null, pain: u.feedback.pain, load_planned: null, load_actual: num(u.load_observed) }));
  const structured = Array.isArray(extra.restrictions) ? extra.restrictions : [];
  const restrictionsText = cons.restrictions || null;
  const hrDomains = hist.filter(w => w.intensity_min);
  const zr = ((c.zones || {}).running) || {};
  const iv = zr.intervals || null;
  const est = (((c.history || {}).form_estimate || {}).threshold_estimate) || null;
  const localZ2 = ((zr.local && zr.local.hr) || []).find(z => z.zone === 2);
  const ivZ2 = iv && Array.isArray(iv.zonas_pulso) ? iv.zonas_pulso.find(z => z.zona === 'Z2') : null;
  const zones = extra.zones || (iv || est || localZ2 ? {
    threshold_active_sec_km: iv ? paceSec(iv.ritmo_umbral) : null,
    threshold_estimated_sec_km: est ? num(est.pace_sec_km) : null,
    sources_differ: Boolean(localZ2 && ivZ2 && num(localZ2.max_bpm) !== null && Math.abs(num(localZ2.max_bpm) - num(ivZ2.hasta)) > 2),
    last_measurement_days_ago: null,
    validity: iv ? 'unknown' : null,
  } : null);
  const out = {
    athlete_id: ath.id || null,
    as_of: (c.meta || {}).as_of || null, timezone: (c.meta || {}).timezone || 'Europe/Madrid',
    review_week_start: review.start || null, review_closure: (c.meta || {}).review_closure || null, target_week_start: (c.target_week || {}).start || null,
    phase: (c.season && c.season.target_week && c.season.target_week.phase) || null,
    athlete: {
      mode, mode_confirmed: mode === 'football' ? footballUnits > 0 || /futbol|football/.test(goalNorm) : mode !== 'unknown',
      is_minor: ath.is_minor === true ? true : ath.is_minor === false ? false : null,
      objective: goalName, experience: ath.level || (ath.experience_years !== null && ath.experience_years !== undefined ? `${ath.experience_years} años` : null),
      availability_configured: Boolean((c.availability || {}).configured), history_coverage: (c.history || {}).coverage || 'unknown', watch_connected: ath.intervals_status === 'connected',
      restrictions_known: restrictionsText !== null || structured.length || extra.restrictions_confirmed_none ? true : null,
      // Debut: nivel inicial y ninguna carrera confirmada en todo el periodo leído.
      debut: NOVICE.test(norm(ath.level || (ath.experience_years === 0 ? 'nuevo' : ''))) && !withRun.length && !lc.last_confirmed_run_date,
    },
    days_since_last_run_as_of: lc.days_since_last_confirmed_as_of ?? lc.days_since_last_run ?? null,
    last_run_date: lc.last_confirmed_run_date || null,
    recent_sessions: sessions,
    pain: { recent: cons.recent_pain || [], history: cons.pain_history || [] },
    active_incident: cons.active_incident || null,
    current_issues: cons.current_issues || null,
    restrictions: [...structured, ...(restrictionsText ? [{ id: 'ficha', text: restrictionsText, scope: ['unclassified'], active: true, no_increase: false, source: 'ficha (texto libre)' }] : [])],
    restrictions_status: extra.restrictions_status || 'ok',
    reservations: fixed.filter(x => x.kind === 'guided_strength').map(x => ({ date: x.date, kind: x.kind, duration_min: x.duration_min, start_local: x.start_local || null, status: x.status, gap_kind: x.gap_kind || null, required: x.required })),
    availability: ((c.availability || {}).target_days || []).map(d => ({ date: d.date, status: d.status, minutes: d.minutes, sports: d.sports, double: d.double })),
    football: { program_detected: programDetected, confirmed_units: footballUnits, scheduled, match_confirmed: scheduled.some(x => x.kind === 'match') ? true : null },
    history: { recent_run_minutes: recentRunReference(hist, review, extra), avg_run_minutes: withRun.length ? Math.round(withRun.reduce((t, w) => t + w.running_minutes, 0) / hist.length) : (hist.length && (c.history || {}).coverage === 'ok' ? 0 : null), minutes_by_discipline: byDisc, consistent_weeks: consistent, weeks_with_data: withRun.length,
      // Minutos de carrera = minutos CORRIENDO; lo andado dentro de caminar y correr va aparte.
      run_minutes_basis: 'minutos corriendo efectivos (bloques del plan vinculado); sin andar', walk_minutes_in_running: Math.round(walkInRunning), exposure_unknown_units: exposureUnknown,
      exposure_unknown_minutes: Math.round(exposureUnknownMinutes), exposure_low_confidence_units: exposureLowConfidence, exposure_reasons: exposureReasons,
      run_minutes_by_quality: reviewExec.running_minutes_by_quality || null, walk_run_steps_completed: reviewExec.walk_run_steps_completed || [] },
    intensity_sources: hrDomains.length ? [{ method: 'minutos por zonas de pulso (Z1-Z2 / Z3 / Z4+)', values: hrDomains[hrDomains.length - 1].intensity_min, source: 'Intervals (pulso)' }] : [],
    zones,
    recovery: extra.recovery || recoveryStatus(c.recovery),
    adherence: (review.summary || {}).adherence || null,
    recently_released: Array.isArray(extra.recently_released) ? extra.recently_released : [],
    transition: extra.transition || null,
    plan: extra.plan || null,
  };
  // Vuelta tras interrupción (sin restricción formal): la referencia es la de vuelta, no la media de antes.
  const gapDays = num(out.days_since_last_run_as_of);
  if (gapDays !== null && gapDays >= DEFAULT_RULES.interruption_days && !out.recently_released.length) {
    const g = returnGuidance(out);
    out.history.recent_run_minutes = recentRunReference(hist, review, { recently_released: [{ interruption: true }], return_reference_fraction: g.reference_fraction });
  }
  // Vuelta: ventana individual (nivel, duración, causa, actividad alternativa); fuera de ella ya no es «vuelta».
  if (out.recently_released.length) {
    const g = returnGuidance(out);
    out.recently_released = out.recently_released.filter(r => r.days_since_release === undefined || r.days_since_release === null || num(r.days_since_release) <= g.window_days);
    out.history.recent_run_minutes = recentRunReference(hist, review, { recently_released: out.recently_released, return_reference_fraction: g.reference_fraction });
  }
  return out;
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
  TOLERANCE_CODES, INTENSITY_BLOCKS, addDaysIso, recoveryStatus, recentRunReference, returnGuidance, runExposure,
  mode, decide, sportingCheck, blockSemanticIssues, plannedCost, disciplineOf, participationOf, signalsFromWeeklyContext, previewBatch, recoveryGood, isGuidedClass,
};
