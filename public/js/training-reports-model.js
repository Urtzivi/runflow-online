/* RunFlow · Análisis del entrenamiento y evolución de los umbrales (ene 2027). Reglas puras, sin DOM ni red.
 *
 * Separa cuatro conceptos en datos, cálculos y textos (02_UMBRALES):
 *   1. Intención de la sesión  → lo que el plan aprobado buscaba («previsto»).
 *   2. Ejecución y exposición  → lo registrado frente al rango prescrito y a referencias individuales pertinentes.
 *   3. Estímulo probable        → lectura «compatible con», con sus límites. Nunca una adaptación por una sesión.
 *   4. Cambio de rendimiento    → solo entre dos evaluaciones comparables del mismo indicador y método.
 *
 * Reglas fijas:
 * - Un umbral configurado (Intervals), un ritmo estimado (form-metrics), FTP, LT1/LT2 por lactato y VT1/VT2
 *   ventilatorios son indicadores distintos: no se intercambian ni se deriva uno de otro.
 * - Los informes nunca actualizan referencias, zonas ni prescripciones (updates_references = false siempre).
 * - Sin serie temporal no hay «segundos en zona»: solo medias de bloques y duración observada.
 * - null significa «no se sabe» y siempre lleva motivo; nunca se convierte en 0.
 * - Las referencias aplicables son las vigentes en la fecha de la sesión, nunca las posteriores.
 *
 * Navegador: window.RunflowReports · Node: require('./public/js/training-reports-model.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./athlete-movil-model.js'));
  else root.RunflowReports = factory(root.RunflowMovil);
})(typeof self !== 'undefined' ? self : this, function (Movil) {
  'use strict';

  const ALGORITHM_VERSION = 'informes-1.0.0';
  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const iso = v => String(v || '').slice(0, 10);
  const addDays = (day, n) => { const d = new Date(`${iso(day)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((new Date(`${iso(b)}T12:00:00Z`) - new Date(`${iso(a)}T12:00:00Z`)) / 86400000);
  const monday = day => { const d = new Date(`${iso(day)}T12:00:00Z`); return addDays(day, -((d.getUTCDay() + 6) % 7)); };
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const round = (v, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const dayLabel = d => { const x = iso(d); return x ? `${Number(x.slice(8, 10))} ${MONTHS_SHORT[Number(x.slice(5, 7)) - 1]}` : ''; };
  const dayLabelYear = d => { const x = iso(d); return x ? `${dayLabel(x)} ${x.slice(0, 4)}` : ''; };
  const monthLabel = ym => `${MONTHS[Number(String(ym).slice(5, 7)) - 1]} ${String(ym).slice(0, 4)}`;
  const pace = s => { const v = num(s); if (!v || v <= 0) return null; const r = Math.round(v); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
  const minutes = s => { const v = num(s); if (v === null) return null; const m = Math.round(v / 60); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')} min` : ''}` : `${m} min`; };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Huella corta y estable (FNV-1a) de las fuentes de un informe: si no cambia, no hay revisión nueva.
  function fingerprint(value) {
    const text = typeof value === 'string' ? value : stableStringify(value);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }
  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
    if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
    return `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  }

  // =====================================================================
  // Disciplinas e indicadores
  // =====================================================================
  function disciplineOf(sport, title = '') {
    const s = norm(`${sport || ''}`), t = norm(title);
    if (/trail/.test(s) || (/run|carrera/.test(s) && /trail|monte/.test(t))) return 'trail';
    if (/virtualride|ride|bike|cicl|bici|mtb|gravel/.test(s)) return 'ride';
    if (/weight|strength|fuerza|gym|crossfit|pilates|yoga/.test(s)) return 'strength';
    if (/soccer|football|futbol|futsal/.test(s)) return 'football';
    if (/walk|hike|caminar|paseo|senderismo/.test(s)) return 'walk';
    if (/run|carrera|correr|treadmill/.test(s)) return 'run';
    if (/swim|nata/.test(s)) return 'swim';
    return 'other';
  }
  const DISCIPLINE_LABEL = { run: 'Carrera', trail: 'Trail', ride: 'Bici', strength: 'Fuerza', football: 'Fútbol', walk: 'Caminar', swim: 'Natación', other: 'Otra actividad' };
  // Disciplinas donde tiene sentido una referencia de intensidad de resistencia.
  const ENDURANCE = new Set(['run', 'trail', 'ride', 'swim']);
  // Disciplinas cuyas referencias se comparten (misma métrica de ritmo). Trail y llano NO: no se usan ritmos de llano.
  const sameFamily = (a, b) => a === b;

  // kind: measured (prueba), config (ajuste en el reloj o Intervals), estimate (modelo de campo), efficiency.
  const INDICATORS = {
    LT1: { kind: 'measured', family: 'lactate', label: 'LT1 · primer umbral de lactato', short: 'LT1', disciplines: ['run', 'trail', 'ride', 'swim'] },
    LT2: { kind: 'measured', family: 'lactate', label: 'LT2 · segundo umbral de lactato', short: 'LT2', disciplines: ['run', 'trail', 'ride', 'swim'] },
    VT1: { kind: 'measured', family: 'ventilatory', label: 'VT1 · primer umbral ventilatorio', short: 'VT1', disciplines: ['run', 'trail', 'ride', 'swim'] },
    VT2: { kind: 'measured', family: 'ventilatory', label: 'VT2 · segundo umbral ventilatorio', short: 'VT2', disciplines: ['run', 'trail', 'ride', 'swim'] },
    FTP: { kind: 'measured', family: 'power', label: 'FTP · potencia umbral funcional', short: 'FTP', disciplines: ['ride'] },
    CP: { kind: 'measured', family: 'power', label: 'Potencia crítica', short: 'CP', disciplines: ['ride'] },
    CS: { kind: 'measured', family: 'speed', label: 'Velocidad crítica', short: 'CS', disciplines: ['run'] },
    THRESHOLD_CONFIG: { kind: 'config', family: 'config', label: 'Umbral configurado en Intervals', short: 'Umbral configurado', disciplines: ['run', 'trail', 'ride'] },
    LTHR_CONFIG: { kind: 'config', family: 'config', label: 'Pulso umbral configurado', short: 'Pulso umbral configurado', disciplines: ['run', 'trail', 'ride'] },
    THRESHOLD_ESTIMATE: { kind: 'estimate', family: 'model', label: 'Ritmo umbral estimado (modelo de campo)', short: 'Ritmo umbral estimado', disciplines: ['run'] },
    EFFICIENCY_HR: { kind: 'efficiency', family: 'efficiency', label: 'Ritmo a pulso constante', short: 'Ritmo a pulso fijo', disciplines: ['run'] },
  };
  const UNITS = { s_km: 's/km', w: 'W', ppm: 'ppm', m_s: 'm/s' };
  const UNIT_RANGE = { s_km: [120, 900], w: [40, 700], ppm: [60, 230], m_s: [1, 12] };
  const INDICATOR_UNITS = { LT1: ['s_km', 'w', 'ppm'], LT2: ['s_km', 'w', 'ppm'], VT1: ['s_km', 'w', 'ppm'], VT2: ['s_km', 'w', 'ppm'], FTP: ['w'], CP: ['w'], CS: ['s_km', 'm_s'], THRESHOLD_CONFIG: ['s_km', 'w'], LTHR_CONFIG: ['ppm'], THRESHOLD_ESTIMATE: ['s_km'], EFFICIENCY_HR: ['s_km'] };

  // Comprobación de unidades y coherencia antes de guardar una observación (introducción manual revisada).
  function validateObservation(o) {
    const errors = [];
    const ind = INDICATORS[o && o.indicator];
    if (!ind) errors.push('Indicador desconocido.');
    const disc = o && o.discipline;
    if (!DISCIPLINE_LABEL[disc]) errors.push('Disciplina desconocida.');
    else if (ind && !ind.disciplines.includes(disc)) errors.push(`${ind.short} no se usa en ${DISCIPLINE_LABEL[disc].toLowerCase()}.`);
    if (!UNITS[o && o.unit]) errors.push('Unidad desconocida.');
    else if (ind && !INDICATOR_UNITS[o.indicator].includes(o.unit)) errors.push(`La unidad ${UNITS[o.unit]} no vale para ${ind.short}.`);
    if (o && o.unit === 's_km' && disc === 'ride') errors.push('En bici no se usa ritmo por km.');
    if (o && o.unit === 'w' && ['run', 'trail'].includes(disc)) errors.push('La potencia de carrera no se mezcla con referencias de ritmo en esta versión.');
    const v = num(o && o.value);
    if (v === null) errors.push('Falta el valor.');
    else if (UNIT_RANGE[o.unit] && (v < UNIT_RANGE[o.unit][0] || v > UNIT_RANGE[o.unit][1])) errors.push(`Valor fuera de rango para ${UNITS[o.unit]} (${UNIT_RANGE[o.unit].join('–')}). Revisa la unidad.`);
    if (num(o && o.hr_ppm) !== null && (num(o.hr_ppm) < 60 || num(o.hr_ppm) > 230)) errors.push('Pulso asociado fuera de rango.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o && o.effective_date || ''))) errors.push('Falta la fecha efectiva de la medición.');
    if (ind && ind.kind === 'measured' && !(o && o.method)) errors.push('Falta el método (p. ej. lactato, protocolo escalonado).');
    if (o && o.indicator === 'EFFICIENCY_HR' && num(o.ref_hr) === null) errors.push('Falta el pulso de referencia.');
    return { ok: !errors.length, errors };
  }

  const isActive = o => o && !['superseded', 'rejected'].includes(o.status);
  const isAccepted = o => isActive(o) && (o.status === 'accepted' || Boolean(o.approved_at));
  // Referencia aceptada vigente en una fecha: la más reciente con fecha efectiva <= fecha. Nunca una posterior.
  function referenceAt(observations, { indicator, discipline, date }) {
    const rows = (observations || []).filter(o => isAccepted(o) && o.indicator === indicator && sameFamily(o.discipline, discipline) && iso(o.effective_date) <= iso(date))
      .sort((a, b) => iso(a.effective_date).localeCompare(iso(b.effective_date)) || String(a.recorded_at || '').localeCompare(String(b.recorded_at || '')));
    return rows.length ? rows[rows.length - 1] : null;
  }
  function referencesAt(observations, { discipline, date }) {
    const out = {};
    for (const key of Object.keys(INDICATORS)) {
      if (!INDICATORS[key].disciplines.includes(discipline)) continue;
      const r = referenceAt(observations, { indicator: key, discipline, date });
      if (r) out[key] = r;
    }
    return out;
  }

  // =====================================================================
  // Comparación de dos observaciones del mismo indicador
  // =====================================================================
  const majorOf = v => String(v || '1').split('.')[0];
  function comparable(prev, curr) {
    if (!prev || !curr) return { ok: false, reason: 'falta_dato' };
    if (prev.indicator !== curr.indicator) return { ok: false, reason: 'indicador_distinto' };
    if (prev.discipline !== curr.discipline) return { ok: false, reason: 'disciplina_distinta' };
    const ind = INDICATORS[curr.indicator];
    if (!ind) return { ok: false, reason: 'indicador_desconocido' };
    if (ind.kind === 'config') return { ok: false, reason: 'configuracion_no_es_medicion' };
    if (prev.unit !== curr.unit) return { ok: false, reason: 'unidad_distinta' };
    if (ind.kind === 'measured') {
      if (norm(prev.method) !== norm(curr.method)) return { ok: false, reason: 'metodo_distinto' };
      if (norm(prev.protocol) !== norm(curr.protocol)) return { ok: false, reason: 'protocolo_distinto' };
      if (majorOf(prev.protocol_version) !== majorOf(curr.protocol_version)) return { ok: false, reason: 'version_incompatible' };
    }
    if (ind.kind === 'estimate' && norm(prev.method) !== norm(curr.method)) return { ok: false, reason: 'algoritmo_distinto' };
    if (ind.kind === 'efficiency' && num(prev.ref_hr) !== num(curr.ref_hr)) return { ok: false, reason: 'pulso_de_referencia_distinto' };
    const tp = norm(prev.terrain || ''), tc = norm(curr.terrain || '');
    if (tp && tc && tp !== tc) return { ok: false, reason: 'terreno_distinto' };
    return { ok: true, reason: null };
  }
  const REASON_TEXT = {
    falta_dato: 'Falta una de las dos mediciones.',
    indicador_distinto: 'Son indicadores distintos (por ejemplo VT2 y LT2): no se restan.',
    disciplina_distinta: 'Son disciplinas distintas.',
    indicador_desconocido: 'Indicador desconocido.',
    configuracion_no_es_medicion: 'Cambiar el ajuste del reloj o de Intervals no es una medición nueva.',
    unidad_distinta: 'Las unidades no coinciden.',
    metodo_distinto: 'Se midieron con métodos distintos: la serie empieza de nuevo.',
    protocolo_distinto: 'Se midieron con protocolos distintos: no se muestra una resta.',
    version_incompatible: 'La versión del protocolo cambió: la serie empieza de nuevo.',
    algoritmo_distinto: 'El cálculo cambió de versión: no se comparan.',
    pulso_de_referencia_distinto: 'Son ritmos a pulsos distintos: no es el mismo esfuerzo.',
    terreno_distinto: 'Terreno o modalidad distintos (p. ej. cinta y exterior).',
  };
  // Diferencia en la dirección «favorable» propia de cada unidad. Ritmo: anterior − actual (s/km más rápido).
  function gain(prev, curr) {
    const a = num(prev.value), b = num(curr.value);
    if (a === null || b === null) return null;
    if (curr.unit === 's_km') return round(a - b, 1);
    if (curr.unit === 'w' || curr.unit === 'm_s') return round(b - a, 1);
    return null; // ppm: se muestra, pero sin dirección favorable
  }
  function compareObservations(prev, curr) {
    const c = comparable(prev, curr);
    const ind = curr && INDICATORS[curr.indicator];
    const out = { comparable: c.ok, reason: c.reason, reason_text: c.reason ? REASON_TEXT[c.reason] : null, delta: null, unit: curr ? curr.unit : null, kind: ind ? ind.kind : null, hr_change_ppm: null, speed_pct: null };
    if (!c.ok) return out;
    out.delta = gain(prev, curr);
    if (num(prev.hr_ppm) !== null && num(curr.hr_ppm) !== null) out.hr_change_ppm = num(curr.hr_ppm) - num(prev.hr_ppm);
    if (curr.unit === 's_km' && num(prev.value) && num(curr.value)) out.speed_pct = round((num(prev.value) / num(curr.value) - 1) * 100, 1);
    return out;
  }

  // =====================================================================
  // Sesión: ejecución por bloques, cobertura de señal, instrucción frente a dosis, umbral
  // =====================================================================
  // planned: [{ duration_s } | { distance_m }] bloques principales prescritos.
  // done: [{ duration_s, distance_m, pace_s_km, power_w, hr, source: 'lap'|'auto_lap'|'manual' }] repeticiones reales.
  // range: { metric: 'pace'|'power', min, max } inclusivo (ritmo en s/km: min = más rápido).
  // samples: { metric, in_range_s, total_s } solo si hay serie temporal válida.
  // pauses: [segundos] recuperaciones reales.
  function blockExecution({ planned = [], done = null, done_count = null, identity_known = true, range = null, samples = null, pauses = null } = {}) {
    const doneList = Array.isArray(done) ? done : null;
    const realized = doneList ? doneList.length : num(done_count);
    const durations = doneList ? doneList.map(d => num(d.duration_s)) : [];
    const work = doneList && doneList.length && durations.every(v => v !== null) ? durations.reduce((s, v) => s + v, 0) : null;
    const pauseSum = Array.isArray(pauses) && pauses.length && pauses.every(v => num(v) !== null) ? pauses.reduce((s, v) => s + num(v), 0) : null;
    const metricOf = d => (range && range.metric === 'power' ? num(d.power_w) : num(d.pace_s_km));
    let inside = null, outside = null, unmeasured = null;
    const reps = [];
    if (doneList && range && num(range.min) !== null && num(range.max) !== null) {
      inside = 0; outside = 0; unmeasured = 0;
      doneList.forEach((d, i) => {
        const v = metricOf(d);
        let st = 'sin_medida';
        if (v === null || d.source === 'auto_lap') unmeasured += 1;
        else if (v >= num(range.min) && v <= num(range.max)) { inside += 1; st = 'dentro'; }
        else { outside += 1; st = range.metric === 'power' ? (v > num(range.max) ? 'por_encima' : 'por_debajo') : (v < num(range.min) ? 'mas_rapida' : 'mas_lenta'); }
        const off = v === null || st === 'dentro' || st === 'sin_medida' ? null : range.metric === 'power' ? (v > num(range.max) ? v - num(range.max) : num(range.min) - v) : (v < num(range.min) ? num(range.min) - v : v - num(range.max));
        reps.push({ n: i + 1, value: v, status: st, off: round(off, 1), duration_s: num(d.duration_s), hr: num(d.hr), source: d.source || 'lap' });
      });
    } else if (doneList) doneList.forEach((d, i) => reps.push({ n: i + 1, value: metricOf(d) ?? num(d.pace_s_km), status: 'sin_rango', off: null, duration_s: num(d.duration_s), hr: num(d.hr), source: d.source || 'lap' }));
    // Dosis del bloque original: por tiempo si hay duraciones reales; por número si los bloques son iguales
    // o se sabe cuáles se hicieron. Con bloques distintos y sin identidad, no se puede saber: null.
    const plannedSec = planned.map(p => num(p.duration_s));
    const allSec = plannedSec.length && plannedSec.every(v => v !== null);
    const equal = planned.length > 0 && planned.every(p => stableStringify(p) === stableStringify(planned[0]));
    let dose = null, doseBasis = null, doseReason = null;
    if (!planned.length) doseReason = 'sin_plan';
    else if (realized === null) doseReason = 'sin_registro';
    else if (equal) { dose = Math.round(Math.min(1, realized / planned.length) * 100); doseBasis = 'repeticiones'; }
    else if (allSec && work !== null) { dose = Math.round(Math.min(1, work / plannedSec.reduce((s, v) => s + v, 0)) * 100); doseBasis = 'tiempo'; }
    else if (!identity_known) doseReason = 'bloques_distintos_sin_identidad';
    else doseReason = 'sin_duracion';
    const secondsInZone = samples && num(samples.in_range_s) !== null && num(samples.total_s) ? num(samples.in_range_s) : null;
    return {
      planned: planned.length, realized, work_s: work, pauses_s: pauseSum, inside, outside, unmeasured, reps,
      dose_pct: dose, dose_basis: doseBasis, dose_reason: doseReason,
      seconds_in_zone: secondsInZone, seconds_in_zone_reason: secondsInZone === null ? 'sin_serie_temporal' : null,
      physiological_change: null, // nunca se atribuye una adaptación a una única sesión
    };
  }

  // Cobertura: las categorías son excluyentes y el tiempo sin señal no se clasifica.
  function signalCoverage({ total_s, classifiable_s }) {
    const total = num(total_s), ok = num(classifiable_s);
    if (total === null) return { total_s: null, classified_max_s: null, unclassified_s: null };
    const classified = ok === null ? 0 : Math.max(0, Math.min(ok, total));
    return { total_s: total, classified_max_s: classified, unclassified_s: total - classified, coverage_pct: total ? Math.round((classified / total) * 100) : null };
  }

  // Instrucción, realización y dosis (reutiliza doseSummary del PR 203 para la dosis y la autorización).
  // variant: 'A' | 'B' | 'C' | 'stop'. planned_original: repeticiones del plan A. planned_variant: las del plan elegido.
  function instructionOutcome({ variant = null, planned_original = null, planned_variant = null, done = null, authorized = [], other_conditions_met = null, stop_confirmed = null, performed = null } = {}) {
    const base = Movil.doseSummary({ plan_variant: variant, planned: planned_original, done, authorized });
    const out = { variant: base.plan_variant, instruction_followed: base.instruction_followed, original_dose_pct: base.dose_pct, complete: null, state: null, recover_missing: false, reason: null };
    if (variant === 'stop') {
      out.instruction_followed = stop_confirmed === false ? null : true;
      out.complete = false; out.state = 'interrumpida';
      out.reason = stop_confirmed === false ? 'Falta confirmar que la indicación era parar.' : 'Parar era la instrucción ante esa señal. No hay que recuperar lo que faltó.';
      return out;
    }
    if (variant === 'B' || variant === 'C') {
      const isAuth = (authorized || []).some(a => String((a && (a.variant || a.key || a.id)) || a).toUpperCase() === variant);
      const pv = num(planned_variant), d = num(done);
      const didVariant = pv !== null && d !== null ? d >= pv : null;
      out.instruction_followed = !isAuth ? null : didVariant === false || other_conditions_met === false ? false : didVariant === null || other_conditions_met === null ? null : true;
      out.complete = didVariant; out.state = isAuth ? 'adaptada' : 'cambio_sin_autorizar';
      out.reason = !isAuth ? 'Esa alternativa no estaba autorizada en la sesión: la revisa el entrenador.' : null;
      return out;
    }
    if (variant === 'A' || variant === null) {
      out.complete = base.dose_pct === null ? (performed === 'full' ? true : performed ? false : null) : base.dose_pct >= 100;
      out.state = out.complete ? 'completa' : out.complete === false ? 'parcial' : 'sin_confirmar';
      out.instruction_followed = variant === 'A' ? base.instruction_followed : out.complete;
    }
    return out;
  }

  // Intención declarada por el plan (título, objetivo, propósito). No mira el pulso.
  function planIntent(plan) {
    const t = norm([plan && plan.title, plan && plan.session_objective, plan && plan.purpose, plan && plan.objective, plan && plan.adaptation_target].filter(Boolean).join(' '));
    if (!t.trim()) return null;
    if (/umbral|threshold|\blt2\b|tempo largo|sweet ?spot|\bvt2\b/.test(t)) return 'umbral';
    if (/vo2|vam|\bvo2max\b|series cortas|alta intensidad/.test(t)) return 'vo2';
    if (/\blt1\b|\bvt1\b|aerobic|base|rodaje|suave|regenerativ|z2/.test(t)) return 'aerobico';
    if (/cuesta|subida|hill/.test(t)) return 'cuestas';
    if (/fuerza|gym|strength/.test(t)) return 'fuerza';
    if (/tecnica|progresiv|strides|rectas/.test(t)) return 'tecnica';
    return 'otro';
  }
  const INTENT_TEXT = { umbral: 'trabajar cerca de tu segundo umbral', vo2: 'trabajar a alta intensidad', aerobico: 'sumar trabajo aeróbico suave', cuestas: 'trabajar la fuerza en subida', fuerza: 'trabajar la fuerza', tecnica: 'trabajar técnica y soltura', otro: 'lo que indica tu entrenador en la sesión' };

  // Relación de la ejecución con las referencias aplicables. refs: { LT1, LT2, FTP, ... } vigentes en la fecha.
  // band: { indicator, linked: true } si la sesión está vinculada explícitamente a una banda aprobada.
  function thresholdReading({ discipline, plan = null, refs = {}, execution = {}, band = null } = {}) {
    const intent = planIntent(plan);
    const out = { intent, applicable: true, reason: null, observed: null, below: {}, above: {}, near: null, evidence_level: intent ? 'previsto' : null, confirmed: false, references_used: [] };
    if (!ENDURANCE.has(discipline)) {
      out.applicable = false; out.observed = 'no_aplica';
      out.reason = discipline === 'strength' ? 'En fuerza no se asigna un umbral por el pulso del circuito.' : discipline === 'football' ? 'En fútbol se usan la carga del club y los esfuerzos intermitentes, no umbrales de carrera.' : 'No hay una referencia de intensidad pertinente para esta actividad.';
      return out;
    }
    const keys = Object.keys(refs || {}).filter(k => refs[k] && INDICATORS[k] && INDICATORS[k].kind === 'measured' && refs[k].discipline === discipline);
    if (!keys.length) { out.reason = 'Nos falta una referencia individual medida para situar esta sesión respecto a tus umbrales.'; return out; }
    const metric = discipline === 'ride' ? 'w' : 's_km';
    const value = metric === 'w' ? num(execution.power_w) : num(execution.pace_s_km);
    if (value === null) { out.reason = discipline === 'ride' ? 'Sin potencia fiable no podemos situar el trabajo respecto a tus referencias.' : 'Sin ritmo fiable en este terreno no podemos situar el trabajo respecto a tus referencias.'; return out; }
    for (const k of keys) {
      const r = refs[k];
      if (r.unit !== metric) continue;
      out.references_used.push({ indicator: k, value: num(r.value), unit: r.unit, date: iso(r.effective_date), method: r.method || null, protocol: r.protocol || null, id: r.id || null });
      // Ritmo: más segundos por km = más lento = por debajo. Potencia: menos vatios = por debajo.
      const below = metric === 's_km' ? value > num(r.value) : value < num(r.value);
      out.below[k] = below; out.above[k] = !below && value !== num(r.value);
    }
    for (const k of ['LT1', 'LT2', 'VT1', 'VT2']) if (!(k in out.below)) { out.below[k] = null; out.above[k] = null; }
    out.observed = out.references_used.length ? 'situado' : null;
    if (band && band.linked && band.indicator && out.references_used.some(r => r.indicator === band.indicator)) { out.near = band.indicator; out.evidence_level = 'compatible_con'; }
    else if (out.references_used.length) out.evidence_level = 'relacion';
    return out;
  }

  // =====================================================================
  // Semana
  // =====================================================================
  // Carga y minutos por disciplina con cobertura; opcionales realizadas cuentan sin penalizar su omisión.
  function weekBalance(workouts, { today, reflections = {}, activities = [] } = {}) {
    const compliance = Movil.weekCompliance(workouts || [], { today, reflections });
    const bySport = {};
    let walkMin = 0, runMin = 0, optionalLoad = 0, withLoad = 0, acts = 0;
    const seen = new Set();
    const addAct = (a, optional) => {
      const key = String(a.intervals_activity_id || a.id || '');
      if (key && seen.has(key)) return; // misma actividad enlazada y suelta: una sola vez
      if (key) seen.add(key);
      acts += 1;
      const d = disciplineOf(a.sport, a.name);
      const b = bySport[d] || (bySport[d] = { discipline: d, minutes: 0, km: 0, elevation_m: 0, load: 0, sessions: 0, load_known: 0 });
      const min = num(a.duration_sec) !== null ? num(a.duration_sec) / 60 : num(a.duration_min);
      b.minutes += min || 0; b.km += (num(a.distance_m) || 0) / 1000; b.elevation_m += num(a.elevation_gain_m) || 0; b.sessions += 1;
      if (num(a.load) !== null) { b.load += num(a.load); b.load_known += 1; withLoad += 1; if (optional) optionalLoad += num(a.load); }
      if (d === 'walk') walkMin += min || 0; if (d === 'run' || d === 'trail') runMin += min || 0;
    };
    for (const w of workouts || []) {
      const optional = Movil.sessionFacts(w).optional;
      for (const a of (w.activities || [])) addAct(a, optional);
    }
    for (const a of activities || []) addAct(a, false);
    const sports = Object.values(bySport).map(b => ({ ...b, minutes: Math.round(b.minutes), km: round(b.km, 1), elevation_m: Math.round(b.elevation_m), load: b.load_known ? Math.round(b.load) : null, load_coverage: b.sessions ? `${b.load_known}/${b.sessions}` : null }));
    return { compliance, sports, walk_min: Math.round(walkMin), run_min: Math.round(runMin), optional_load: Math.round(optionalLoad), activities: acts, load_coverage: acts ? `${withLoad}/${acts}` : null };
  }

  // =====================================================================
  // Periodos: semana local, mes natural, mesociclo y temporada
  // =====================================================================
  const monthBounds = ym => { const s = `${String(ym).slice(0, 7)}-01`; const d = new Date(`${s}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return { start: s, end: d.toISOString().slice(0, 10) }; };
  const prevMonth = ym => { const d = new Date(`${String(ym).slice(0, 7)}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
  // Índices (base cero) de las fechas que caen en un periodo, por fecha local de inicio de cada actividad.
  function periodIndices(dates, { start, end }) {
    return (dates || []).map((d, i) => [iso(d), i]).filter(([d]) => d >= iso(start) && d <= iso(end)).map(([, i]) => i);
  }
  // Fecha local efectiva de una actividad: la de inicio local del reloj (no se convierte de zona, así un cambio
  // de hora o una actividad que cruza la medianoche se imputa siempre al día en que empezó).
  function activityLocalDate(a) {
    const raw = a && a.raw_summary && a.raw_summary.start_date_local;
    return iso(raw || a.start_date_local || a.activity_date);
  }
  function isClosed({ end }, today) { return iso(end) < iso(today); }

  // =====================================================================
  // Mes: LT1/LT2 por separado, eficiencia y estimación del modelo
  // =====================================================================
  function lastIn(rows, start, end) {
    const r = rows.filter(o => iso(o.effective_date) >= start && iso(o.effective_date) <= end).sort((a, b) => iso(a.effective_date).localeCompare(iso(b.effective_date)));
    return r.length ? r[r.length - 1] : null;
  }
  function indicatorMonth(observations, { indicator, discipline, month }) {
    const { start, end } = monthBounds(month);
    const p = monthBounds(prevMonth(month));
    const rows = (observations || []).filter(o => isActive(o) && o.indicator === indicator && o.discipline === discipline && (o.quality || 'valida') !== 'no_valida');
    const curr = lastIn(rows, start, end);
    const card = { indicator, label: INDICATORS[indicator].label, month, state: null, current: curr, previous: null, comparison: null, last_reference: null, interval_days: null, note: null };
    if (!curr) {
      const last = rows.filter(o => iso(o.effective_date) < start).sort((a, b) => iso(a.effective_date).localeCompare(iso(b.effective_date))).pop() || null;
      card.state = last ? 'sin_nueva_evaluacion' : 'sin_datos';
      card.last_reference = last;
      card.note = last ? `Sin nueva evaluación este mes. Última referencia: ${dayLabelYear(last.effective_date)}.` : 'Todavía no hay ninguna medición de este indicador.';
      return card;
    }
    const prevSame = lastIn(rows, p.start, p.end);
    if (prevSame) {
      card.previous = prevSame;
      card.comparison = compareObservations(prevSame, curr);
      card.state = card.comparison.comparable ? 'comparado' : 'no_comparable';
      card.interval_days = daysBetween(prevSame.effective_date, curr.effective_date);
      if (!card.comparison.comparable) card.note = card.comparison.reason_text;
      return card;
    }
    const older = rows.filter(o => iso(o.effective_date) < p.start && comparable(o, curr).ok).sort((a, b) => iso(a.effective_date).localeCompare(iso(b.effective_date))).pop() || null;
    if (older) {
      card.previous = older; card.comparison = compareObservations(older, curr); card.state = 'ultima_comparacion';
      card.interval_days = daysBetween(older.effective_date, curr.effective_date);
      card.note = `No hubo medición el mes anterior. Comparamos con la del ${dayLabelYear(older.effective_date)} (${card.interval_days} días): no es una comparación mensual.`;
      return card;
    }
    card.state = 'punto_de_partida';
    card.note = 'Punto de partida: es la primera medición con este método.';
    return card;
  }
  // series: [{ date, ref_hr, pace_s_km, window_from, window_to, runs: [ids] }] (eficiencia o estimación al cierre).
  function seriesMonth(series, { month, indicator }) {
    const { start, end } = monthBounds(month);
    const p = monthBounds(prevMonth(month));
    const pick = (a, b) => (series || []).filter(x => iso(x.date) >= a && iso(x.date) <= b && num(x.pace_s_km) !== null).sort((x, y) => iso(x.date).localeCompare(iso(y.date))).pop() || null;
    const curr = pick(start, end), prev = pick(p.start, p.end);
    const out = { indicator, month, current: curr, previous: prev, gain_s_km: null, comparable: false, reason: null, overlap_runs: 0, overlapping_windows: false };
    if (!curr) { out.reason = 'sin_datos_nuevos'; return out; }
    if (!prev) { out.reason = 'sin_mes_anterior'; return out; }
    if (indicator === 'EFFICIENCY_HR' && num(prev.ref_hr) !== num(curr.ref_hr)) { out.reason = 'pulso_de_referencia_distinto'; return out; }
    if (prev.method && curr.method && norm(prev.method) !== norm(curr.method)) { out.reason = 'algoritmo_distinto'; return out; }
    out.comparable = true;
    out.gain_s_km = round(num(prev.pace_s_km) - num(curr.pace_s_km), 1);
    const a = new Set(prev.runs || []);
    out.overlap_runs = (curr.runs || []).filter(x => a.has(x)).length;
    out.overlapping_windows = Boolean(prev.window_to && curr.window_from && iso(curr.window_from) <= iso(prev.window_to));
    return out;
  }

  // =====================================================================
  // Mesociclo: cada objetivo por separado
  // =====================================================================
  // criterion: { text, indicator?, discipline?, direction: 'mejorar'|'mantener', target? } o texto libre.
  function objectiveStatus({ criterion, observations = [], block = null }) {
    const c = typeof criterion === 'string' ? { text: criterion } : (criterion || {});
    const out = { text: c.text || null, state: 'evidencia_insuficiente', evidence: null, limitation: null };
    const indicator = c.indicator || (/\blt1\b|primer umbral/i.test(c.text || '') ? 'LT1' : /\blt2\b|segundo umbral/i.test(c.text || '') ? 'LT2' : null);
    if (!indicator) { out.limitation = 'El criterio no tiene un indicador medible asociado: lo valora el entrenador.'; return out; }
    const disc = c.discipline || 'run';
    const rows = (observations || []).filter(o => isActive(o) && o.indicator === indicator && o.discipline === disc);
    const inBlock = block ? rows.filter(o => iso(o.effective_date) >= iso(block.start) && iso(o.effective_date) <= iso(block.end)) : rows;
    const before = block ? rows.filter(o => iso(o.effective_date) < iso(block.start)).pop() : null;
    const last = inBlock.sort((a, b) => iso(a.effective_date).localeCompare(iso(b.effective_date))).pop() || null;
    const first = before || (inBlock.length > 1 ? inBlock[0] : null);
    if (!last || !first || first === last) { out.limitation = `No hay dos mediciones comparables de ${INDICATORS[indicator].short} en el bloque.`; return out; }
    const cmp = compareObservations(first, last);
    if (!cmp.comparable) { out.limitation = cmp.reason_text; return out; }
    out.evidence = { from: first, to: last, delta: cmp.delta, unit: cmp.unit };
    const target = num(c.target);
    if (c.direction === 'mantener') out.state = Math.abs(cmp.delta) <= (target || 3) ? 'alcanzado' : 'no_alcanzado';
    else if (target !== null) out.state = cmp.delta >= target ? 'alcanzado' : cmp.delta > 0 ? 'en_progreso' : 'no_alcanzado';
    else out.state = cmp.delta > 0 ? 'en_progreso' : 'no_alcanzado';
    return out;
  }
  const OBJECTIVE_LABEL = { alcanzado: 'Alcanzado', en_progreso: 'En progreso', no_alcanzado: 'No alcanzado', evidencia_insuficiente: 'Sin evidencia suficiente' };

  // =====================================================================
  // Constructores de informes: primero las evidencias, después el texto (plantilla local determinista)
  // =====================================================================
  // Cada evidencia: { id, kind: 'dato'|'inferencia'|'validacion', text, value, unit, source, date, quality }.
  function ev(list, e) { const item = { id: `e${list.length + 1}`, quality: 'valida', ...e }; list.push(item); return item.id; }
  function missing(list, field, reason) { list.push({ field, value: null, reason }); }

  function baseReport({ type, athlete, key, period, discipline = null, cutoff }) {
    return {
      key, type, athlete_id: athlete.id, discipline, period: { start: period.start, end: period.end, tz: athlete.tz || 'Europe/Madrid' },
      algorithm_version: ALGORITHM_VERSION, cutoff_at: cutoff || null, updates_references: false,
      evidence: [], missing: [],
      athlete_view: { headline: '', summary: '', facts: [], idea: '', sections: [], details: [], lesson: null, pending: [] },
      coach_annex: { conflicts: [], pending_data: [], method: [], review_criteria: [], alerts: [], athlete_comment: null },
    };
  }
  function reportKey(type, athleteId, ref, discipline) { return [athleteId, type, discipline || 'todas', ref].join(':'); }

  // ---------- Sesión ----------
  // input: { athlete, workout, activities, log (sin nota privada), reflection (vista del entrenador), blocks (sessionBlockAnalysis),
  //          observations, previous: { date, summary } | null, cutoff, today }
  function buildSessionReport(input) {
    const { athlete, workout = null, activities = [], log = null, reflection = null, blocks = null, observations = [], previous = null, cutoff, today } = input;
    const act = activities[0] || null;
    const date = workout ? iso(workout.workout_date) : activityLocalDate(act);
    const discipline = disciplineOf((act && act.sport) || (workout && workout.sport), (act && act.name) || (workout && workout.title));
    const ref = workout ? `w:${workout.id}` : `a:${act && (act.intervals_activity_id || act.id)}`;
    const r = baseReport({ type: 'session', athlete, key: reportKey('session', athlete.id, ref, null), period: { start: date, end: date }, discipline, cutoff });
    r.ref = { workout_id: workout ? workout.id : null, activity_ids: activities.map(a => a.intervals_activity_id || a.id) };
    const E = r.evidence, av = r.athlete_view, annex = r.coach_annex;
    const facts = workout ? Movil.sessionFacts(workout) : { alternatives: [], optional: false, rpe_target: null };
    const outcome = workout ? Movil.sessionOutcome(workout, { today, reflection }) : null;

    // 1. Lo previsto
    if (workout) {
      ev(E, { kind: 'dato', source: 'plan', date, text: `Plan: ${workout.title || 'Sesión'}`, value: workout.title || null, version: workout.updated_at || workout.created_at || null });
      av.sections.push({ id: 'previsto', title: 'Lo previsto', rows: [
        { label: 'Disciplina', value: DISCIPLINE_LABEL[disciplineOf(workout.sport, workout.title)] },
        workout.session_objective || workout.purpose ? { label: 'Para qué', value: workout.session_objective || workout.purpose } : null,
        workout.summary ? { label: 'Trabajo principal', value: workout.summary } : null,
        num(workout.planned_duration_min) ? { label: 'Duración prevista', value: `${Math.round(num(workout.planned_duration_min))} min` } : null,
        facts.rpe_target ? { label: 'Esfuerzo previsto', value: `${Array.isArray(facts.rpe_target) ? facts.rpe_target.join('–') : facts.rpe_target}/10` } : null,
        facts.alternatives.length ? { label: 'Alternativas autorizadas', value: facts.alternatives.map(a => a.label || `Plan ${a.variant}`).join(', ') } : null,
      ].filter(Boolean) });
    } else {
      missing(r.missing, 'plan', 'Actividad libre: no había una sesión planificada para compararla.');
      av.sections.push({ id: 'previsto', title: 'Lo previsto', text: 'No había una sesión planificada. Esta actividad cuenta en tu semana y servirá de referencia.' });
    }

    // 2. Lo realizado (bloques reales)
    const work = blocks && Array.isArray(blocks.blocks) ? blocks.blocks.filter(b => b.main_work) : [];
    const totalSec = activities.reduce((s, a) => s + (num(a.duration_sec) || 0), 0) || (num(log && log.actual_duration_min) !== null ? num(log.actual_duration_min) * 60 : null);
    let exec = null;
    if (work.length) {
      const target = work.find(b => b.target && b.target.pace) ? work.find(b => b.target && b.target.pace).target.pace : null;
      const planned = (blocks.blocks || []).filter(b => b.kind === 'work' && (b.planned_duration_seconds || b.planned_distance_m)).map(b => (b.planned_duration_seconds ? { duration_s: b.planned_duration_seconds } : { distance_m: b.planned_distance_m }));
      exec = blockExecution({
        planned: planned.length ? planned : work.map(b => ({ duration_s: b.planned_duration_seconds || null })),
        done: work.map(b => ({ duration_s: num(b.duration_seconds), distance_m: num(b.distance_m), pace_s_km: num(b.pace_sec_per_km), hr: num(b.average_hr), source: b.source === 'intervals' ? 'lap' : b.source || 'lap' })),
        range: target ? { metric: 'pace', min: target.min, max: target.max } : null,
        pauses: (blocks.blocks || []).filter(b => b.kind === 'recovery').map(b => num(b.duration_seconds)),
        samples: null,
      });
      ev(E, { kind: 'dato', source: blocks.segmentation || 'actividad', date, text: `${exec.realized} repeticiones reales; ${exec.work_s !== null ? minutes(exec.work_s) : 'duración desconocida'} de trabajo`, value: exec.work_s, unit: 's' });
      if (target) ev(E, { kind: 'dato', source: 'plan', date, text: `Rango previsto ${pace(target.min)}–${pace(target.max)}/km`, value: [target.min, target.max], unit: 's_km' });
      av.sections.push({ id: 'realizado', title: 'Lo realizado', range: target ? `${pace(target.min)} a ${pace(target.max)} min/km` : null,
        reps: exec.reps.map(x => ({ n: x.n, value: x.value ? `${pace(x.value)}/km` : '—', duration: x.duration_s ? minutes(x.duration_s) : null, hr: x.hr ? `${Math.round(x.hr)} ppm` : null, status: x.status, off: x.off })),
        text: blocks.segmentation === 'streams' ? 'Series delimitadas con el registro segundo a segundo.' : blocks.segmentation === 'intervals' ? 'Series delimitadas con las vueltas del reloj emparejadas con el plan.' : 'Series leídas del resumen del reloj.' });
    } else if (act) {
      av.sections.push({ id: 'realizado', title: 'Lo realizado', rows: [
        { label: 'Duración', value: totalSec ? minutes(totalSec) : '—' },
        num(act.distance_m) ? { label: 'Distancia', value: `${round(num(act.distance_m) / 1000, 1)} km` } : null,
        num(act.elevation_gain_m) ? { label: 'Desnivel', value: `${Math.round(num(act.elevation_gain_m))} m` } : null,
        num(act.avg_hr) ? { label: 'Pulso medio', value: `${Math.round(num(act.avg_hr))} ppm` } : null,
      ].filter(Boolean), text: 'Sin detalle de series: el reloj no permite identificar las repeticiones.' });
      missing(r.missing, 'series', 'Sin detalle: el registro no permite separar las repeticiones.');
    } else if (log) {
      av.sections.push({ id: 'realizado', title: 'Lo realizado', text: `Sin detalle del reloj. Declarado por ti: ${log.actual_duration_min ?? '—'} min.`, source: 'declarado' });
      missing(r.missing, 'actividad', 'No hay actividad del reloj; se usa lo declarado por el atleta.');
    } else missing(r.missing, 'actividad', 'Todavía no hay actividad ni valoración.');

    // 3. Cumplimiento: tres preguntas independientes
    const variant = reflection && reflection.plan_variant;
    const instr = workout ? instructionOutcome({
      variant: variant || (outcome && outcome.status === 'completed' ? 'A' : null),
      planned_original: reflection ? reflection.planned_reps : null, planned_variant: null,
      done: reflection ? reflection.done_reps : null, authorized: facts.alternatives,
      performed: outcome ? outcome.performed : null,
    }) : null;
    const doseText = exec && exec.dose_pct !== null ? `${exec.dose_pct} % del bloque original` : outcome && outcome.dose_pct !== null ? `${outcome.dose_pct} % del bloque original` : 'Sin dato de dosis';
    const inRange = exec && exec.inside !== null ? `${exec.inside} de ${exec.realized} en el rango previsto` : 'Sin rango comparable';
    const followed = outcome ? outcome.instruction_followed : null;
    if (workout) av.sections.push({ id: 'cumplimiento', title: 'Cumplimiento', rows: [
      { label: '¿Seguiste la instrucción vigente?', value: followed === true ? 'Sí' : followed === false ? 'No' : 'Por confirmar', note: outcome && outcome.status === 'adapted' ? 'Con la alternativa autorizada.' : outcome && outcome.status === 'interrupted' ? 'Parar era lo indicado. No hay que recuperar lo que faltó.' : null },
      { label: '¿Cuánto hiciste del bloque original?', value: doseText },
      { label: '¿Qué repeticiones se ajustaron al objetivo?', value: inRange, note: exec && exec.outside ? 'Una serie fuera de ritmo también cuenta como realizada.' : null },
    ] });
    if (instr && instr.state === 'cambio_sin_autorizar') annex.conflicts.push('El atleta eligió una alternativa que no estaba autorizada en la sesión.');

    // 4. Qué se trabajó (umbrales, según 02_UMBRALES)
    const refs = referencesAt(observations, { discipline, date });
    const workPace = exec && exec.reps.length ? (() => { const v = exec.reps.map(x => x.value).filter(Boolean); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; })() : null;
    const band = workout && /lt2|umbral/i.test(`${workout.title} ${workout.session_objective || ''}`) && refs.LT2 && exec && exec.inside !== null ? { indicator: 'LT2', linked: Boolean(Movil.sessionFacts(workout) && (workout.threshold_link === 'LT2' || (Array.isArray(workout.blocks) && workout.blocks.some(b => b && b.type === 'runflow_meta' && b.threshold_link === 'LT2')))) } : null;
    const thr = thresholdReading({ discipline, plan: workout, refs, execution: { pace_s_km: workPace, power_w: act && act.raw_summary ? num(act.raw_summary.icu_average_watts || act.raw_summary.average_watts) : null }, band });
    r.threshold = thr;
    let worked;
    if (!thr.applicable) worked = thr.reason;
    else if (!thr.intent) worked = 'La sesión no indicaba un objetivo de intensidad concreto.';
    else if (!thr.references_used.length) worked = `${cap(INTENT_TEXT[thr.intent] || 'El objetivo de la sesión')} era lo previsto. ${thr.reason}`;
    else if (thr.near) { const rf = thr.references_used.find(x => x.indicator === thr.near); worked = `Buscábamos ${INTENT_TEXT[thr.intent]}. El ritmo de las series es compatible con ese objetivo. Tu referencia ${rf.indicator} del ${dayLabel(rf.date)} era ${pace(rf.value)}/km.`; }
    else { const parts = thr.references_used.map(x => `${thr.below[x.indicator] ? 'por debajo' : 'por encima'} de tu ${x.indicator} (${x.unit === 'w' ? `${x.value} W` : `${pace(x.value)}/km`}, ${dayLabel(x.date)})`); worked = `Buscábamos ${INTENT_TEXT[thr.intent]}. El trabajo quedó ${parts.join(' y ')}.${thr.below.LT2 && thr.below.LT1 === null ? ' Sin una medición de LT1 no podemos decir si estuvo por debajo del primer umbral.' : ''}`; }
    const zoneDetail = exec ? (exec.seconds_in_zone === null ? 'Tenemos el ritmo medio de cada serie. Para saber cuántos minutos estuviste dentro de la franja necesitaríamos el ritmo a lo largo de cada tramo.' : `${minutes(exec.seconds_in_zone)} dentro de la franja según el registro continuo.`) : null;
    av.sections.push({ id: 'trabajado', title: thr.applicable ? '¿Qué umbral trabajaste?' : 'Qué se trabajó', text: worked, learn: true });
    if (zoneDetail) av.details.push({ q: '¿Cuánto tiempo estuve en zona?', a: zoneDetail });
    if (thr.references_used.length) ev(E, { kind: thr.near ? 'inferencia' : 'dato', source: 'referencias', date, text: `Referencias vigentes el ${dayLabel(date)}: ${thr.references_used.map(x => `${x.indicator} ${x.unit === 'w' ? `${x.value} W` : `${pace(x.value)}/km`} (${x.method || 'método sin indicar'}, ${dayLabel(x.date)})`).join('; ')}` });
    if (discipline === 'football' && athlete.minor) annex.method.push('Deportista menor: no se aplican referencias de adultos.');

    // 5. Cómo respondió
    const rpe = log ? num(log.rpe) : null;
    const rpeTarget = facts.rpe_target ? (Array.isArray(facts.rpe_target) ? facts.rpe_target.join('–') : String(facts.rpe_target)) : null;
    if (!log) { av.pending.push({ kind: 'valorar', text: 'Valorar sesión' }); annex.pending_data.push('Pendiente de sensaciones'); missing(r.missing, 'valoracion', 'El atleta todavía no ha valorado la sesión.'); }
    const legs = reflection ? num(reflection.legs_load) : null;
    av.sections.push({ id: 'respuesta', title: 'Cómo te sentiste', rows: [
      rpeTarget ? { label: 'Esfuerzo previsto', value: `${rpeTarget}/10` } : null,
      { label: 'Esfuerzo registrado', value: rpe !== null ? `${rpe}/10` : 'Sin valorar' },
      legs !== null ? { label: 'Exigencia de piernas', value: `${legs}/5` } : null,
      log && log.feeling ? { label: 'Sensaciones', value: FEELING[log.feeling] || log.feeling } : null,
    ].filter(Boolean) });
    if (log && num(log.pain) !== null && num(log.pain) >= 4) annex.alerts.push(`Dolor ${log.pain}/10${log.pain_area ? ` (${log.pain_area})` : ''}: revisar según el circuito vigente. El informe no diagnostica ni propone recuperar trabajo.`);
    if (outcome && outcome.status === 'interrupted') annex.alerts.push('Sesión interrumpida por una señal de alarma.');
    if (log && log.comment) annex.athlete_comment = log.comment;
    const rpeHigh = rpe !== null && rpeTarget && rpe > Math.max(...rpeTarget.split(/[–-]/).map(Number).filter(Number.isFinite));

    // 6. Qué cambió
    if (previous && previous.date && previous.text) av.sections.push({ id: 'cambio', title: 'Qué cambió', text: `Frente a la sesión equivalente del ${dayLabel(previous.date)}: ${previous.text} Una sola sesión no demuestra una adaptación.` });
    else av.sections.push({ id: 'cambio', title: 'Qué cambió', text: 'Esta sesión servirá como referencia para las próximas equivalentes.' });

    // Titular y cifras (20 segundos)
    const title = workout ? workout.title : (act && act.name) || 'Actividad';
    if (exec && exec.realized !== null) {
      const fast = exec.reps.filter(x => x.status === 'mas_rapida'), slow = exec.reps.filter(x => x.status === 'mas_lenta');
      const all = exec.planned && exec.realized >= exec.planned;
      const nWord = n => ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'][n] || String(n);
      let s = `${all ? `Completaste ${exec.realized === 1 ? 'la repetición' : `las ${nWord(exec.realized)} repeticiones`}` : `Hiciste ${exec.realized} de ${exec.planned} repeticiones`}.`;
      if (exec.inside !== null) {
        if (exec.outside === 0 && exec.unmeasured === 0) s += ' Todas quedaron dentro del ritmo previsto.';
        else {
          const ord = n => ['primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava'][n - 1] || `${n}.ª`;
          const insideIdx = exec.reps.filter(x => x.status === 'dentro').map(x => x.n);
          const firstTwo = insideIdx.length === 2 && insideIdx[0] === 1 && insideIdx[1] === 2;
          s += exec.inside === 0 ? ' Ninguna quedó dentro del ritmo previsto.' : exec.inside === 1 ? ` La ${ord(insideIdx[0])} quedó dentro del ritmo previsto.` : firstTwo ? ' Las dos primeras quedaron dentro del ritmo previsto.' : ` ${exec.inside} quedaron dentro del ritmo previsto.`;
          const offText = x => (Math.round(x.off) >= 1 ? `${Math.round(x.off)} s/km` : 'apenas un segundo por km');
          const last = x => (x.n === exec.realized && exec.realized > 1 ? 'En la última' : `En la ${ord(x.n)}`);
          if (fast.length) s += ` ${fast.map(x => `${last(x)} corriste ${offText(x)} más rápido`).join('. ')} que el límite marcado.`;
          if (slow.length) s += ` ${slow.map(x => `${last(x)} fuiste ${offText(x)} más lento`).join('. ')} que el rango.`;
        }
      }
      av.headline = title; av.summary = s;
      av.facts = [[exec.work_s !== null ? minutes(exec.work_s) : '—', exec.work_s !== null && exec.planned ? `de trabajo${planned_total(blocks) ? ` · ${minutes(planned_total(blocks))} previstos` : ''}` : 'de trabajo'], [exec.inside !== null ? `${exec.inside} de ${exec.realized}` : `${exec.realized} de ${exec.planned}`, exec.inside !== null ? 'en el rango' : 'realizadas']];
    } else {
      const st = outcome ? Movil.STATUS_LABEL[outcome.status] : 'Actividad registrada';
      av.headline = title;
      av.summary = outcome && outcome.status === 'interrupted' ? 'Paraste la sesión. Era lo indicado ante esa señal y no hay que recuperar lo que faltó.'
        : outcome && outcome.status === 'adapted' ? `Seguiste la alternativa autorizada${outcome.dose_pct !== null ? ` e hiciste el ${outcome.dose_pct} % del bloque original` : ''}.`
        : discipline === 'strength' ? `Sesión de fuerza ${st ? st.toLowerCase() : 'registrada'}${legs !== null ? ` con exigencia de piernas ${legs}/5` : ''}.`
        : `${st}${totalSec ? ` · ${minutes(totalSec)}` : ''}.`;
      av.facts = [[totalSec ? minutes(totalSec) : '—', 'de actividad'], [rpe !== null ? `${rpe}/10` : 'Sin valorar', 'esfuerzo']];
    }
    // 7. Qué me llevo: una observación o una pregunta, nunca una promesa de calendario.
    av.idea = rpeHigh ? '¿En qué momento empezó a costarte más? Esa pista ayudará a interpretar la sesión con tu entrenador.'
      : !log ? 'Cuando valores la sesión, el informe incluirá cómo respondiste.'
      : exec && exec.outside ? 'Regular el ritmo desde la primera serie suele ayudar a terminar dentro del rango.'
      : 'Anota cómo te levantas mañana: ayuda a leer la respuesta a esta sesión.';
    av.lesson = thr.applicable && thr.intent === 'umbral' ? { id: 'umbrales', title: '¿Qué significan LT1 y LT2?' } : null;
    if (thr.applicable) av.details.push({ q: '¿Qué significan LT1 y LT2?', a: 'Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.' });

    annex.method.push(`Bloques: ${blocks && blocks.segmentation ? blocks.segmentation : 'sin segmentación'}; rango inclusivo; sin serie temporal no se calculan minutos en zona.`);
    annex.method.push('Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.');
    annex.review_criteria.push('Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.');
    if (thr.applicable && !thr.references_used.length) annex.review_criteria.push('Sin referencia individual: valorar si conviene revisar pruebas previas o proponer un protocolo.');
    r.metrics = { execution: exec, outcome, instruction: instr, coverage: null };
    r.sources = { workout: workout ? { id: workout.id, updated_at: workout.updated_at || null, title: workout.title, blocks: workout.blocks || null } : null, activities: activities.map(a => ({ id: a.intervals_activity_id || a.id, duration_sec: a.duration_sec, distance_m: a.distance_m, avg_hr: a.avg_hr })), log: log ? { status: log.status, rpe: log.rpe, minutes: log.actual_duration_min, pain: log.pain, feeling: log.feeling } : null, reflection: reflection ? { legs_load: reflection.legs_load, plan_variant: reflection.plan_variant, planned_reps: reflection.planned_reps, done_reps: reflection.done_reps } : null, refs: thr.references_used, blocks: work.map(b => [b.duration_seconds, b.pace_sec_per_km]) };
    r.source_fingerprint = fingerprint(r.sources);
    r.generation_status = r.missing.length ? 'parcial' : 'completo';
    return r;
  }
  function planned_total(blocks) { const w = (blocks && blocks.blocks || []).filter(b => b.kind === 'work' && b.planned_duration_seconds); return w.length ? w.reduce((s, b) => s + b.planned_duration_seconds, 0) : null; }
  const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
  const FEELING = { muy_bien: 'Muy bien', bien: 'Bien', normal: 'Normal', regular: 'Regular', mal: 'Mal' };

  // ---------- Semana ----------
  // input: { athlete, week: { week_start, title, workouts (decoradas) }, unplanned, reflections, next_week_published, today, cutoff }
  function buildWeekReport(input) {
    const { athlete, week, unplanned = [], reflections = {}, next_week_published = false, today, cutoff } = input;
    const start = week.week_start, end = addDays(start, 6);
    const r = baseReport({ type: 'week', athlete, key: reportKey('week', athlete.id, start, null), period: { start, end }, cutoff });
    const bal = weekBalance(week.workouts || [], { today, reflections, activities: unplanned });
    const c = bal.compliance, av = r.athlete_view, E = r.evidence;
    ev(E, { kind: 'dato', source: 'semana publicada', date: start, text: c.text });
    av.headline = c.main_total && c.completed === c.main_total ? 'Cumpliste el objetivo semanal' : c.main_total ? `${c.completed} de ${c.main_total} sesiones principales` : 'Semana sin sesiones principales';
    av.summary = `${c.text}${bal.optional_load ? ' Las opcionales que hiciste también cuentan en tu carga.' : ''}`;
    av.facts = [[`${c.completed} de ${c.main_total}`, 'principales'], [`${c.optional_done} de ${c.optional_total}`, 'opcionales']];
    const rows = (week.workouts || []).filter(w => !Movil.isRestWorkout(w)).map(w => {
      const o = Movil.sessionOutcome(w, { today, reflection: reflections[w.id] || null });
      const min = w.actual && num(w.actual.duration_min) !== null ? num(w.actual.duration_min) : (w.manual_log && num(w.manual_log.actual_duration_min));
      const legs = reflections[w.id] ? num(reflections[w.id].legs_load) : null;
      return { label: `${cap(new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso(w.workout_date)}T12:00:00Z`)))} · ${w.title || 'Sesión'}`, value: min !== null ? `${Math.round(min)} min` : Movil.STATUS_LABEL[o.status], note: [Movil.STATUS_LABEL[o.status], legs !== null ? `Exigencia de piernas ${legs}/5` : null, Movil.sessionFacts(w).optional ? 'Opcional' : null].filter(Boolean).join(' · '), status: o.status };
    });
    const totalMin = bal.sports.reduce((s, b) => s + b.minutes, 0);
    av.sections.push({ id: 'hecho', title: 'Qué hiciste', rows: [...rows, { label: 'Tiempo total registrado', value: minutes(totalMin * 60) || '0 min' }] });
    av.sections.push({ id: 'deporte', title: 'Por deporte', rows: bal.sports.map(b => ({ label: DISCIPLINE_LABEL[b.discipline], value: `${b.minutes} min`, note: [b.km ? `${b.km} km` : null, b.elevation_m ? `${b.elevation_m} m+` : null, b.load !== null ? `carga ${b.load} (${b.load_coverage} con dato)` : 'sin dato de carga'].filter(Boolean).join(' · ') })).concat(bal.walk_min ? [{ label: 'Andando / corriendo', value: `${bal.walk_min} / ${bal.run_min} min` }] : []) });
    // Señal de tolerancia: una coincidencia aislada es solo una observación.
    const heavyLegs = (week.workouts || []).filter(w => reflections[w.id] && num(reflections[w.id].legs_load) >= 4);
    const highRpe = (week.workouts || []).filter(w => w.manual_log && num(w.manual_log.rpe) !== null && Movil.sessionFacts(w).rpe_target && num(w.manual_log.rpe) > Math.max(...String(Movil.sessionFacts(w).rpe_target).split(/[–-]/).map(Number).filter(Number.isFinite)));
    const learn = highRpe.length ? `El ${highRpe.map(w => new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso(w.workout_date)}T12:00:00Z`))).join(' y el ')} valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión.`
      : heavyLegs.length ? `Anotaste las piernas cargadas después de ${heavyLegs.map(w => w.title).join(' y ')}. Si se repite, tu entrenador lo tendrá en cuenta.` : 'Sin señales que destacar esta semana.';
    av.idea = learn;
    av.sections.push({ id: 'aprendimos', title: 'Lo que aprendimos', text: learn, learn: true });
    av.details.push({ q: '¿Qué toca ahora?', a: next_week_published ? 'La siguiente semana ya está publicada. La tienes en Semana.' : 'La siguiente semana está pendiente de publicar. Podrás verla en Semana cuando tu entrenador la publique.' });
    if (c.unconfirmed) { r.coach_annex.pending_data.push(`${c.unconfirmed} sesión(es) por confirmar`); av.pending.push({ kind: 'confirmar', text: `${c.unconfirmed === 1 ? 'Una sesión' : `${c.unconfirmed} sesiones`} por confirmar` }); }
    r.coach_annex.method.push('Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.');
    r.coach_annex.method.push(`Cobertura de carga: ${bal.load_coverage || 'sin actividades'}.`);
    r.metrics = { balance: bal };
    r.sources = { workouts: (week.workouts || []).map(w => [w.id, w.execution_status, w.manual_log && w.manual_log.rpe, w.actual && w.actual.duration_min]), unplanned: unplanned.map(a => a.intervals_activity_id || a.id), reflections: Object.keys(reflections).sort().map(k => [k, reflections[k] && reflections[k].legs_load, reflections[k] && reflections[k].plan_variant]), next_week_published };
    r.source_fingerprint = fingerprint(r.sources);
    r.generation_status = 'completo';
    return r;
  }

  // ---------- Mes ----------
  // input: { athlete, month: 'AAAA-MM', discipline, observations, efficiency: [serie], estimates: [serie], activities_in_month, cutoff }
  function buildMonthReport(input) {
    const { athlete, month, discipline = 'run', observations = [], efficiency = [], estimates = [], activities_in_month = null, cutoff } = input;
    const { start, end } = monthBounds(month);
    const r = baseReport({ type: 'month', athlete, key: reportKey('month', athlete.id, month, discipline), period: { start, end }, discipline, cutoff });
    const av = r.athlete_view, E = r.evidence;
    // Datos hasta la fecha de corte: nada posterior entra en el informe del mes.
    const obs = (observations || []).filter(o => iso(o.effective_date) <= end && (!cutoff || String(o.recorded_at || o.effective_date) <= String(cutoff)));
    const family = obs.some(o => ['VT1', 'VT2'].includes(o.indicator) && o.discipline === discipline) && !obs.some(o => ['LT1', 'LT2'].includes(o.indicator) && o.discipline === discipline) ? ['VT1', 'VT2'] : ['LT1', 'LT2'];
    const indicators = discipline === 'ride' ? ['FTP', ...family] : family;
    const cards = indicators.map(k => indicatorMonth(obs, { indicator: k, discipline, month }));
    const eff = seriesMonth(efficiency, { month, indicator: 'EFFICIENCY_HR' });
    const est = seriesMonth(estimates, { month, indicator: 'THRESHOLD_ESTIMATE' });
    r.metrics = { cards, efficiency: eff, estimate: est };
    const compared = cards.filter(c => c.state === 'comparado');
    const unit = v => (v.unit === 'w' ? `${Math.round(num(v.value))} W` : `${pace(v.value)}/km`);
    const gainText = c => (c.current.unit === 'w' ? `${c.comparison.delta > 0 ? '+' : ''}${c.comparison.delta} W` : `${Math.abs(c.comparison.delta)} s/km ${c.comparison.delta >= 0 ? 'más rápido' : 'más lento'}`);
    const discLabel = DISCIPLINE_LABEL[discipline];
    if (compared.length) {
      const first = compared[0].current;
      const method = first.method ? first.method.toLowerCase() : 'prueba';
      av.headline = compared.every(c => c.comparison.delta > 0) ? `Más rápido en ${compared.length === 2 ? 'ambos umbrales' : compared.map(c => INDICATORS[c.indicator].short).join(' y ')}` : 'Cambios en tus referencias';
      av.summary = `Comparamos las pruebas del ${dayLabel(compared[0].previous.effective_date)} y del ${dayLabel(first.effective_date)}, realizadas con el mismo protocolo.`;
      av.facts = compared.slice(0, 2).map(c => [c.current.unit === 'w' ? `${c.comparison.delta > 0 ? '+' : ''}${c.comparison.delta} W` : `${Math.abs(c.comparison.delta)} s/km`, `${c.comparison.delta >= 0 ? (c.current.unit === 'w' ? 'más en' : 'más rápido en') : 'más lento en'} ${INDICATORS[c.indicator].short}`]);
      av.kicker = `${discLabel} · Evaluación de ${method}`;
    } else {
      const last = cards.map(c => c.current || c.last_reference).filter(Boolean);
      av.headline = last.length ? `Tu último test fue en ${MONTHS[Number(iso(last[0].effective_date).slice(5, 7)) - 1]}` : 'Todavía no hay una prueba de umbrales';
      av.summary = last.length ? (eff.comparable ? 'Este mes tenemos rodajes comparables. Falta una segunda prueba para saber si tus umbrales han cambiado.' : 'Sin nueva evaluación este mes. Tus referencias siguen siendo las de la última prueba.') : 'Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo.';
      av.facts = cards.filter(c => c.current || c.last_reference).slice(0, 2).map(c => { const o = c.current || c.last_reference; return [unit(o), `${INDICATORS[c.indicator].short} · ${dayLabel(o.effective_date)}`]; });
      av.kicker = `${discLabel} · Sin nueva evaluación`;
    }
    av.sections.push({ id: 'sabemos', title: 'Qué sabemos y qué no', text: [
      compared.length ? `Hay dos mediciones comparables de ${compared.map(c => INDICATORS[c.indicator].short).join(' y ')}.` : 'No hay dos mediciones comparables de tus umbrales este mes.',
      cards.filter(c => ['sin_nueva_evaluacion', 'sin_datos'].includes(c.state)).length ? `Sin nueva evaluación de ${cards.filter(c => ['sin_nueva_evaluacion', 'sin_datos'].includes(c.state)).map(c => INDICATORS[c.indicator].short).join(' ni ')}.` : null,
      cards.filter(c => c.state === 'no_comparable').map(c => `${INDICATORS[c.indicator].short}: ${c.note}`).join(' ') || null,
    ].filter(Boolean).join(' ') });
    for (const c of cards) {
      if (c.state === 'comparado' || c.state === 'ultima_comparacion') {
        ev(E, { kind: 'dato', source: c.current.source || 'prueba', date: iso(c.current.effective_date), text: `${c.indicator} ${unit(c.previous)} (${dayLabel(c.previous.effective_date)}) → ${unit(c.current)} (${dayLabel(c.current.effective_date)})`, method: c.current.method, protocol: c.current.protocol });
        av.sections.push({ id: `card-${c.indicator}`, kind: 'change', title: INDICATORS[c.indicator].label.replace(' · ', ' · '), from: c.previous.unit === 'w' ? `${Math.round(num(c.previous.value))}` : pace(c.previous.value), to: unit(c.current), tag: num(c.previous.hr_ppm) && num(c.current.hr_ppm) ? `${c.previous.hr_ppm} → ${c.current.hr_ppm} ppm` : gainText(c),
          text: `${c.comparison.delta > 0 ? `En la segunda prueba alcanzaste ${INDICATORS[c.indicator].short} a un ritmo más rápido` : c.comparison.delta < 0 ? `En la segunda prueba ${INDICATORS[c.indicator].short} salió a un ritmo más lento` : `${INDICATORS[c.indicator].short} salió al mismo ritmo`}${c.comparison.hr_change_ppm === 0 ? '. El pulso en ese punto fue el mismo.' : c.comparison.hr_change_ppm !== null ? ` con un pulso ${Math.abs(c.comparison.hr_change_ppm) <= 2 ? 'parecido' : c.comparison.hr_change_ppm > 0 ? 'más alto' : 'más bajo'}.` : '.'}${c.state === 'ultima_comparacion' ? ` ${c.note}` : ''}`, dates: [iso(c.previous.effective_date), iso(c.current.effective_date)] });
      } else {
        const o = c.current || c.last_reference;
        av.sections.push({ id: `card-${c.indicator}`, kind: 'reference', title: INDICATORS[c.indicator].label, to: o ? unit(o) : '—', tag: o ? dayLabelYear(o.effective_date) : 'Sin dato', text: c.state === 'sin_nueva_evaluacion' ? `${o.method ? `Medido con ${o.method.toLowerCase()}. ` : ''}Sin nueva evaluación este mes.` : c.note, state: c.state });
        if (!o) missing(r.missing, c.indicator, 'Sin ninguna medición registrada.');
      }
    }
    // Eficiencia a pulso constante: su propia serie y método; no mide LT1.
    if (eff.current) {
      av.sections.push({ id: 'eficiencia', kind: 'change', title: `Ritmo a ${eff.current.ref_hr} ppm`, from: eff.previous && eff.comparable ? pace(eff.previous.pace_s_km) : null, to: `${pace(eff.current.pace_s_km)}/km`,
        tag: eff.comparable ? (Math.round(eff.gain_s_km) === 0 ? 'Sin cambio' : `${Math.abs(Math.round(eff.gain_s_km))} s/km ${eff.gain_s_km > 0 ? 'más rápido' : 'más lento'}`) : 'Sin comparación',
        text: eff.comparable ? `Comparación de rodajes similares de ${MONTHS[Number(prevMonth(month).slice(5, 7)) - 1]} y ${MONTHS[Number(month.slice(5, 7)) - 1]}. ${eff.gain_s_km > 0 ? 'Es una señal favorable de eficiencia a ese pulso.' : 'No muestra una mejora de eficiencia a ese pulso.'} Por sí sola no indica dónde está tu primer umbral.` : eff.reason === 'pulso_de_referencia_distinto' ? 'El pulso de referencia cambió: no es el mismo esfuerzo y no se comparan.' : 'Todavía no hay un mes anterior comparable.' });
      ev(E, { kind: 'inferencia', source: 'form-metrics (ritmo a pulso fijo)', date: iso(eff.current.date), text: `Ritmo a ${eff.current.ref_hr} ppm: ${pace(eff.current.pace_s_km)}/km${eff.comparable ? ` (antes ${pace(eff.previous.pace_s_km)}/km)` : ''}` });
    } else missing(r.missing, 'eficiencia', 'Sin rodajes válidos con pulso este mes.');
    if (est.current) {
      av.details.push({ q: '¿Y el ritmo umbral estimado?', a: est.comparable
        ? `${Math.round(est.gain_s_km) === 0 ? `El modelo de carrera se mantuvo en ${pace(est.current.pace_s_km)} min/km en los dos cierres mensuales. Es` : `El modelo de carrera pasó de ${pace(est.previous.pace_s_km)} a ${pace(est.current.pace_s_km)} min/km en los dos cierres mensuales. Esa diferencia de ${Math.abs(Math.round(est.gain_s_km))} s/km es`} una estimación de rendimiento. Se guarda aparte de las mediciones de lactato.${est.overlapping_windows ? ` Las dos ventanas se solapan y comparten ${est.overlap_runs} sesiones: no son dos pruebas independientes.` : ''}`
        : `El modelo de carrera estima ${pace(est.current.pace_s_km)} min/km al cierre del mes. Es una estimación de rendimiento, no una medición de lactato.` });
      ev(E, { kind: 'inferencia', source: 'form-metrics.threshold.estimate', date: iso(est.current.date), text: `Ritmo umbral estimado ${pace(est.current.pace_s_km)}/km (ventana ${dayLabel(est.current.window_from)}–${dayLabel(est.current.window_to)}, ${(est.current.runs || []).length} carreras)` });
    }
    av.details.push({ q: '¿Cuánta confianza merece el cambio?', a: compared.length ? 'Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador.' : 'Sin dos pruebas comparables no hay cambio que valorar. Los informes nunca cambian tus zonas por sí solos.' });
    av.details.push({ q: '¿Qué significan LT1 y LT2?', a: 'Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.' });
    av.history = { available: [3, 6, 12], indicators };
    r.coach_annex.method.push('Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.');
    r.coach_annex.method.push('La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.');
    if (!compared.length) r.coach_annex.review_criteria.push('Sin evaluación nueva: valorar revisar pruebas previas, aprovechar un rodaje comparable o proponer un protocolo. No se programan tests máximos automáticamente.');
    r.coach_annex.review_criteria.push('Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.');
    if (activities_in_month !== null) r.coach_annex.method.push(`Actividades del mes usadas: ${activities_in_month}.`);
    r.sources = { obs: obs.filter(o => o.discipline === discipline).map(o => [o.id, o.indicator, o.value, o.effective_date, o.status]), eff: [eff.current && eff.current.pace_s_km, eff.previous && eff.previous.pace_s_km], est: [est.current && est.current.pace_s_km, est.previous && est.previous.pace_s_km] };
    r.source_fingerprint = fingerprint(r.sources);
    r.generation_status = r.missing.length ? 'parcial' : 'completo';
    return r;
  }

  // ---------- Mesociclo ----------
  // input: { athlete, block: { id, name, start, end, primary_adaptation, success_criteria: [] | texto }, weeks (balances), observations, milestones, cutoff }
  function buildBlockReport(input) {
    const { athlete, block, observations = [], weeks = [], milestones = [], cutoff } = input;
    const r = baseReport({ type: 'block', athlete, key: reportKey('block', athlete.id, block.id || `${block.start}_${block.end}`, null), period: { start: block.start, end: block.end }, cutoff });
    const av = r.athlete_view;
    const criteria = Array.isArray(block.success_criteria) ? block.success_criteria : String(block.success_criteria || '').split(/\n|;/).map(s => s.trim()).filter(Boolean);
    const objectives = criteria.map(cr => {
      if (cr && typeof cr === 'object' && cr.manual_state) return { text: cr.text, state: cr.manual_state, evidence: cr.evidence || null, limitation: cr.limitation || null };
      return objectiveStatus({ criterion: cr, observations, block: { start: block.start, end: block.end } });
    });
    const nWeeks = Math.round((daysBetween(block.start, block.end) + 1) / 7);
    const reached = objectives.filter(o => o.state === 'alcanzado').length;
    av.kicker = `${dayLabel(block.start)} al ${dayLabel(block.end)} · ${plural(nWeeks, 'semana', 'semanas')}`;
    av.headline = block.primary_adaptation ? cap(block.primary_adaptation) : (block.name || 'Balance del bloque');
    av.summary = objectives.length ? `${reached} de ${objectives.length} objetivos alcanzados. Cada uno se valora por separado con su evidencia.` : 'El bloque no tenía criterios de éxito definidos. El entrenador hará el balance.';
    const ms = milestones.filter(m => m && m.value);
    av.facts = ms.length >= 2 ? [[ms[0].value, ms[0].label], [ms[ms.length - 1].value, ms[ms.length - 1].label]] : [[`${reached} de ${objectives.length}`, 'objetivos alcanzados'], [plural(nWeeks, 'semana', 'semanas'), 'de bloque']];
    av.sections.push({ id: 'objetivos', title: 'Objetivos del bloque', rows: objectives.map(o => ({ label: o.text, value: OBJECTIVE_LABEL[o.state], note: o.limitation || (o.evidence ? `${o.evidence.from.indicator} ${pace(o.evidence.from.value)} → ${pace(o.evidence.to.value)}/km` : null), status: o.state })) });
    const deload = weeks.filter(w => /descarga|recuper/i.test(w.type || '')).length;
    const interrupted = weeks.reduce((s, w) => s + (w.interrupted || 0), 0);
    av.sections.push({ id: 'contexto', title: 'Cómo fue el bloque', rows: [
      { label: 'Semanas', value: String(nWeeks) },
      deload ? { label: 'Semanas de descarga', value: String(deload) } : null,
      { label: 'Sesiones principales completas', value: `${weeks.reduce((s, w) => s + (w.completed || 0), 0)} de ${weeks.reduce((s, w) => s + (w.main_total || 0), 0)}` },
      interrupted ? { label: 'Interrumpidas', value: String(interrupted) } : null,
      block.adjusted_mid_block ? { label: 'Ajuste a mitad de bloque', value: 'Sí' } : null,
    ].filter(Boolean) });
    av.idea = objectives.some(o => o.state === 'evidencia_insuficiente') ? 'Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos.' : 'El siguiente paso lo decide tu entrenador con este balance.';
    av.details.push({ q: '¿Y los umbrales?', a: 'El balance del bloque usa solo las mediciones hechas dentro de sus fechas. El informe del mes recoge por separado las pruebas posteriores.' });
    r.coach_annex.method.push('No se premia el aumento de carga por sí solo. Cada criterio se califica con su evidencia o queda sin evidencia suficiente.');
    r.metrics = { objectives };
    r.sources = { block: [block.id, block.start, block.end, criteria.length], obs: observations.map(o => [o.id, o.value]), weeks: weeks.map(w => [w.week_start, w.completed, w.main_total]) };
    r.source_fingerprint = fingerprint(r.sources);
    r.generation_status = 'completo';
    return r;
  }

  // ---------- Temporada ----------
  function buildSeasonReport(input) {
    const { athlete, season, milestones = [], setbacks = [], disciplines = [], goals = [], learnings = [], cutoff } = input;
    const r = baseReport({ type: 'season', athlete, key: reportKey('season', athlete.id, season.id || season.start, null), period: { start: season.start, end: season.end }, cutoff });
    const av = r.athlete_view;
    av.kicker = `${cap(MONTHS[Number(iso(season.start).slice(5, 7)) - 1])} a ${MONTHS[Number(iso(season.end).slice(5, 7)) - 1]} · ${iso(season.end).slice(0, 4)}`;
    av.headline = season.headline || season.name || 'Balance de temporada';
    av.summary = season.summary || `Del ${dayLabelYear(season.start)} al ${dayLabelYear(season.end)}.`;
    const ms = milestones.filter(m => m && m.value);
    av.facts = ms.length >= 2 ? [[ms[0].value, ms[0].label], [ms[ms.length - 1].value, ms[ms.length - 1].label]] : [[String(goals.length), 'objetivos'], [String(milestones.length), 'hitos']];
    if (ms.length) av.sections.push({ id: 'hitos', title: 'Tus hitos', rows: ms.map(m => ({ label: m.when, value: m.text || m.value })) });
    if (disciplines.length) av.sections.push({ id: 'disciplinas', title: 'Por disciplina', rows: disciplines.map(d => ({ label: DISCIPLINE_LABEL[d.discipline] || d.discipline, value: d.value, note: d.note || null })) });
    if (goals.length) av.sections.push({ id: 'objetivos', title: 'Objetivos', rows: goals.map(g => ({ label: `${g.priority ? `${g.priority} · ` : ''}${g.name}`, value: OBJECTIVE_LABEL[g.state] || g.state || 'Sin evidencia suficiente' })) });
    if (setbacks.length) av.sections.push({ id: 'contratiempos', title: 'Contratiempos', rows: setbacks.map(s => ({ label: s.when, value: s.text })) });
    const learnt = learnings.find(l => l.evidence) || null;
    av.idea = learnt ? learnt.text : 'Los aprendizajes de la temporada los cierra tu entrenador contigo.';
    av.sections.push({ id: 'llevas', title: 'Qué te llevas', text: av.idea, learn: true });
    av.share = { available: true, excludes: ['ubicaciones', 'notas', 'dolor', 'datos de salud'] };
    r.coach_annex.method.push('Vista para compartir solo con acción explícita del atleta; excluye ubicaciones, notas y datos sensibles.');
    r.metrics = { milestones, goals };
    r.sources = { season: [season.id, season.start, season.end], milestones: milestones.map(m => [m.when, m.value]), goals: goals.map(g => [g.name, g.state]) };
    r.source_fingerprint = fingerprint(r.sources);
    r.generation_status = 'completo';
    return r;
  }

  // =====================================================================
  // Vista del atleta: lista cerrada de campos (nada del anexo del entrenador)
  // =====================================================================
  const ATHLETE_FIELDS = ['headline', 'summary', 'facts', 'idea', 'sections', 'details', 'lesson', 'kicker', 'history', 'share'];
  function athleteView(report, edits = null, meta = {}) {
    const v = report && report.athlete_view ? report.athlete_view : {};
    const out = {};
    for (const k of ATHLETE_FIELDS) if (v[k] !== undefined) out[k] = JSON.parse(JSON.stringify(v[k]));
    if (edits) for (const k of ['headline', 'summary', 'idea']) if (typeof edits[k] === 'string' && edits[k].trim()) out[k] = edits[k].trim();
    return { id: meta.id || null, key: report.key, type: report.type, discipline: report.discipline, period: report.period, revision: meta.revision || null, published_at: meta.published_at || null, algorithm_version: report.algorithm_version, ...out };
  }
  // Textos que ve el atleta: lo que se compara con los cálculos en las pruebas de integración.
  function athleteTexts(view) {
    const parts = [view.kicker, view.headline, view.summary, view.idea, ...(view.facts || []).flat(), ...(view.sections || []).flatMap(s => [s.title, s.text, s.range, s.from, s.to, s.tag, ...(s.rows || []).flatMap(r => [r.label, r.value, r.note]), ...(s.reps || []).flatMap(r => [r.value, r.duration, r.hr])]), ...(view.details || []).flatMap(d => [d.q, d.a])];
    return parts.filter(x => x !== null && x !== undefined && x !== '').map(String).join('\n');
  }

  const TYPE_LABEL = { session: 'Sesión', week: 'Semana', month: 'Mes', block: 'Mesociclo', season: 'Temporada' };
  return {
    ALGORITHM_VERSION, INDICATORS, DISCIPLINE_LABEL, TYPE_LABEL, OBJECTIVE_LABEL, REASON_TEXT,
    disciplineOf, validateObservation, referenceAt, referencesAt, comparable, compareObservations,
    blockExecution, signalCoverage, instructionOutcome, planIntent, thresholdReading,
    weekBalance, periodIndices, activityLocalDate, monthBounds, prevMonth, monday, isClosed,
    indicatorMonth, seriesMonth, objectiveStatus,
    buildSessionReport, buildWeekReport, buildMonthReport, buildBlockReport, buildSeasonReport,
    athleteView, athleteTexts, reportKey, fingerprint, stableStringify, pace, minutes, dayLabel, monthLabel, addDays,
  };
});
