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
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./athlete-movil-model.js'), require('./training-stimuli.js'), require('./athlete-lessons.js'), require('./athlete-insights.js'));
  else root.RunflowReports = factory(root.RunflowMovil, root.RunflowStimuli, root.RunflowLessons, root.RunflowInsights);
})(typeof self !== 'undefined' ? self : this, function (Movil, Stimuli, LessonsMod, Insights) {
  'use strict';

  const ALGORITHM_VERSION = 'informes-1.2.0';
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
    if ((prev.quality || 'valida') === 'no_valida' || (curr.quality || 'valida') === 'no_valida') return { ok: false, reason: 'medicion_no_valida' };
    if (ind.kind === 'measured') {
      // Restar exige evidencia de que se usó el mismo método y protocolo: si falta en una de las dos, no se resta.
      if (!norm(prev.method).trim() || !norm(curr.method).trim()) return { ok: false, reason: 'metodo_desconocido' };
      if (!norm(prev.protocol).trim() || !norm(curr.protocol).trim()) return { ok: false, reason: 'protocolo_desconocido' };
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
    protocolo_desconocido: 'No consta el protocolo de una o de las dos pruebas: no sabemos si son comparables y se muestran por separado.',
    metodo_desconocido: 'No consta el método de una o de las dos pruebas: se muestran por separado.',
    medicion_no_valida: 'Una de las mediciones está marcada como no válida.',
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
  // Indicador concreto al que apunta la sesión. Primero los datos estructurados (threshold_link del plan); después
  // el texto solo si nombra un indicador sin ambigüedad. «Umbral» a secas no se convierte en LT2.
  const THRESHOLD_KEYS = ['LT1', 'LT2', 'VT1', 'VT2'];
  function thresholdTarget(plan) {
    if (!plan) return { indicator: null, source: null, ambiguous: false };
    const metas = Array.isArray(plan.blocks) ? plan.blocks.filter(b => b && b.type === 'runflow_meta' && b.threshold_link) : [];
    const structured = [plan.threshold_link, ...metas.map(b => b.threshold_link)].map(x => String(x || '').toUpperCase()).filter(x => THRESHOLD_KEYS.includes(x));
    const uniq = [...new Set(structured)];
    if (uniq.length === 1) return { indicator: uniq[0], source: 'plan', ambiguous: false };
    if (uniq.length > 1) return { indicator: null, source: 'plan', ambiguous: true, candidates: uniq };
    const t = norm([plan.title, plan.session_objective, plan.purpose, plan.objective, plan.adaptation_target].filter(Boolean).join(' '));
    const found = [];
    if (/\blt1\b|primer umbral de lactato/.test(t)) found.push('LT1');
    if (/\blt2\b|segundo umbral de lactato/.test(t)) found.push('LT2');
    if (/\bvt1\b|primer umbral ventilatorio/.test(t)) found.push('VT1');
    if (/\bvt2\b|segundo umbral ventilatorio/.test(t)) found.push('VT2');
    if (!found.length && /primer umbral/.test(t)) return { indicator: null, source: 'texto', ambiguous: true, candidates: ['LT1', 'VT1'] };
    if (!found.length && /segundo umbral/.test(t)) return { indicator: null, source: 'texto', ambiguous: true, candidates: ['LT2', 'VT2'] };
    if (found.length === 1) return { indicator: found[0], source: 'texto', ambiguous: false };
    if (found.length > 1) return { indicator: null, source: 'texto', ambiguous: true, candidates: found };
    return { indicator: null, source: null, ambiguous: /umbral|threshold/.test(t) };
  }
  const TARGET_TEXT = { LT1: 'tu primer umbral de lactato (LT1)', LT2: 'tu segundo umbral de lactato (LT2)', VT1: 'tu primer umbral ventilatorio (VT1)', VT2: 'tu segundo umbral ventilatorio (VT2)' };
  const INTENT_TEXT = { umbral: 'trabajar en una intensidad de umbral (la sesión no indica cuál)', vo2: 'trabajar a alta intensidad', aerobico: 'sumar trabajo aeróbico suave', cuestas: 'trabajar la fuerza en subida', fuerza: 'trabajar la fuerza', tecnica: 'trabajar técnica y soltura', otro: 'lo que indica tu entrenador en la sesión' };
  const intentText = (intent, target) => (target && target.indicator ? `trabajar cerca de ${TARGET_TEXT[target.indicator]}` : INTENT_TEXT[intent] || INTENT_TEXT.otro);

  // Relación de un valor con una referencia: tres resultados explícitos y «sin dato». Ritmo (s/km): más segundos es
  // más lento; potencia (W): menos vatios es menos intensidad. La diferencia se guarda en la unidad de la referencia.
  function relationTo(value, ref, unit) {
    const v = num(value), r = num(ref);
    if (v === null || r === null) return { relation: null, diff: null, unit };
    if (unit === 's_km') { const d = round(v - r, 1); return { relation: d === 0 ? 'coincide' : d > 0 ? 'por_debajo' : 'por_encima', diff: Math.abs(d), unit, text: d === 0 ? 'al mismo ritmo' : `${Math.abs(Math.round(d)) || '<1'} s/km ${d > 0 ? 'más lento' : 'más rápido'}` }; }
    const d = round(v - r, 1);
    return { relation: d === 0 ? 'coincide' : d < 0 ? 'por_debajo' : 'por_encima', diff: Math.abs(d), unit, text: d === 0 ? 'con la misma potencia' : `${Math.abs(Math.round(d)) || '<1'} W ${d < 0 ? 'menos' : 'más'}` };
  }

  // Relación de la ejecución con las referencias aplicables. refs: { LT1, LT2, FTP, ... } vigentes en la fecha de la
  // actividad. band: { indicator, linked, range: { min, max }, reps: [{ n, status, value, off }] } cuando el plan
  // vincula explicitamente una banda aprobada a un indicador. «Cerca de» solo se afirma si todas las repeticiones
  // observadas quedaron dentro de esa banda: el vínculo del plan no demuestra la ejecución.
  function thresholdReading({ discipline, plan = null, refs = {}, execution = {}, band = null } = {}) {
    const intent = planIntent(plan);
    const target = thresholdTarget(plan);
    const out = { intent, target, applicable: true, reason: null, observed: null, relation: {}, below: {}, above: {}, equal: {}, near: null, band_result: null, band: null, evidence_level: intent ? 'previsto' : null, confirmed: false, exposure: 'desconocida', references_used: [] };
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
      const rel = relationTo(value, r.value, metric);
      out.relation[k] = rel;
      out.below[k] = rel.relation === 'por_debajo'; out.above[k] = rel.relation === 'por_encima'; out.equal[k] = rel.relation === 'coincide';
    }
    for (const k of THRESHOLD_KEYS) if (!(k in out.relation)) { out.relation[k] = null; out.below[k] = null; out.above[k] = null; out.equal[k] = null; }
    out.observed = out.references_used.length ? 'situado' : null;
    out.evidence_level = out.references_used.length ? 'relacion' : out.evidence_level;
    if (band && band.linked && band.indicator && out.references_used.some(r => r.indicator === band.indicator)) {
      const reps = Array.isArray(band.reps) ? band.reps : [];
      const measured = reps.filter(x => ['dentro', 'mas_rapida', 'mas_lenta'].includes(x.status));
      const inside = measured.filter(x => x.status === 'dentro');
      out.band = { indicator: band.indicator, range: band.range || null, inside: inside.map(x => x.n), outside: measured.filter(x => x.status !== 'dentro').map(x => ({ n: x.n, status: x.status, off: x.off })), unmeasured: reps.filter(x => !measured.includes(x)).map(x => x.n) };
      out.band_result = !measured.length ? 'sin_dato' : inside.length === reps.length ? 'todas' : inside.length ? 'mixto' : 'ninguna';
      if (out.band_result === 'todas') { out.near = band.indicator; out.evidence_level = 'compatible_con'; }
    }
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
    const same = (observations || []).filter(o => o.indicator === indicator && o.discipline === discipline);
    // Solo referencias aceptadas y válidas; las pendientes de revisar y las no válidas se muestran aparte.
    const rows = same.filter(o => isAccepted(o) && (o.quality || 'valida') !== 'no_valida');
    const curr = lastIn(rows, start, end);
    const card = { indicator, label: INDICATORS[indicator].label, month, state: null, current: curr, previous: null, comparison: null, last_reference: null, interval_days: null, note: null,
      pending: same.filter(o => isActive(o) && !isAccepted(o) && iso(o.effective_date) >= start && iso(o.effective_date) <= end),
      invalid: same.filter(o => (o.quality || 'valida') === 'no_valida' && iso(o.effective_date) >= start && iso(o.effective_date) <= end) };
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
    // Evidencia nueva: fechas distintas y al menos una sesión que no estaba en el cierre anterior. Sin la lista de
    // sesiones no se puede comprobar la cobertura: no se presenta como comparación.
    const uniq = xs => [...new Set((xs || []).map(String))];
    const a = uniq(prev.runs), b = uniq(curr.runs);
    out.overlap_runs = b.filter(x => a.includes(x)).length;
    out.new_runs = b.filter(x => !a.includes(x)).length;
    out.overlapping_windows = Boolean(prev.window_to && curr.window_from && iso(curr.window_from) <= iso(prev.window_to));
    out.last = curr;
    if (iso(curr.date) === iso(prev.date)) { out.reason = 'sin_evidencia_nueva'; return out; }
    if (!Array.isArray(curr.runs) || !Array.isArray(prev.runs) || !b.length) { out.reason = 'cobertura_desconocida'; return out; }
    if (!out.new_runs) { out.reason = 'sin_evidencia_nueva'; return out; }
    out.comparable = true;
    out.gain_s_km = round(num(prev.pace_s_km) - num(curr.pace_s_km), 1);
    return out;
  }

  // =====================================================================
  // Historial mensual (3, 6 o 12 meses) a partir de cierres PUBLICADOS. Tres familias separadas:
  // «prueba» (LT1, LT2, VT1, VT2, FTP…), «eficiencia» (ritmo a pulso fijo) y «estimacion» (modelo de campo).
  // Un cambio de método, protocolo o pulso de referencia corta la serie. Un mes sin informe publicado o sin dato
  // nuevo se muestra como hueco: nunca se rellena ni se interpola.
  // =====================================================================
  const HISTORY_FAMILY = s => (s === 'EFFICIENCY_HR' ? 'eficiencia' : s === 'THRESHOLD_ESTIMATE' ? 'estimacion' : 'prueba');
  function monthHistory(reports, { discipline = 'run', series = 'LT2', months = 6, until }) {
    const n = [3, 6, 12].includes(Number(months)) ? Number(months) : 6;
    const family = HISTORY_FAMILY(series);
    const slots = [];
    let m = String(until).slice(0, 7);
    for (let k = 0; k < n; k += 1) { slots.unshift(m); m = prevMonth(m); }
    const mine = (reports || []).filter(r => (r.discipline || 'run') === discipline);
    const byMonth = {};
    for (const r of mine) { const k = iso(r.period_start).slice(0, 7); if (!byMonth[k] || (r.revision || 0) > (byMonth[k].revision || 0)) byMonth[k] = r; }
    const available = new Set();
    for (const r of mine) {
      for (const c of (r.report && r.report.metrics && r.report.metrics.cards) || []) if (c.current || c.last_reference) available.add(c.indicator);
      if (r.report && r.report.metrics && r.report.metrics.efficiency && r.report.metrics.efficiency.current) available.add('EFFICIENCY_HR');
      if (r.report && r.report.metrics && r.report.metrics.estimate && r.report.metrics.estimate.current) available.add('THRESHOLD_ESTIMATE');
    }
    const points = slots.map(month => {
      const r = byMonth[month];
      if (!r) return { month, state: 'sin_informe', text: 'Sin cierre publicado' };
      const met = (r.report && r.report.metrics) || {};
      if (family === 'prueba') {
        const c = (met.cards || []).find(x => x.indicator === series);
        if (!c) return { month, state: 'sin_dato', text: 'Este indicador no se evaluó' };
        if (!c.current) return { month, state: 'sin_dato', text: c.last_reference ? `Sin prueba nueva (última: ${dayLabel(c.last_reference.effective_date)})` : 'Sin medición' };
        const o = c.current;
        return { month, state: 'dato', value: num(o.value), unit: o.unit, label: o.unit === 'w' ? `${Math.round(num(o.value))} W` : `${pace(o.value)}/km`, date: iso(o.effective_date), method: o.method || null, protocol: o.protocol || null, protocol_version: o.protocol_version || null, card_state: c.state };
      }
      const x = family === 'eficiencia' ? met.efficiency : met.estimate;
      if (!x || !x.current) return { month, state: 'sin_dato', text: 'Sin rodajes válidos' };
      if (x.reason === 'sin_evidencia_nueva') return { month, state: 'sin_dato', text: 'Sin datos nuevos ese mes' };
      return { month, state: 'dato', value: num(x.current.pace_s_km), unit: 's_km', label: `${pace(x.current.pace_s_km)}/km`, date: iso(x.current.date), method: x.current.method || null, ref_hr: x.current.ref_hr || null };
    });
    // Cortes de serie: solo se comparan puntos seguidos del mismo método, protocolo (versión mayor) y pulso.
    let prev = null;
    for (const p of points) {
      if (p.state !== 'dato') continue;
      if (prev) {
        const changed = family === 'prueba' ? (norm(prev.method) !== norm(p.method) || norm(prev.protocol) !== norm(p.protocol) || majorOf(prev.protocol_version) !== majorOf(p.protocol_version) || !norm(p.protocol).trim())
          : family === 'eficiencia' ? (num(prev.ref_hr) !== num(p.ref_hr) || norm(prev.method) !== norm(p.method)) : norm(prev.method) !== norm(p.method);
        if (changed) { p.break = true; p.break_text = family === 'prueba' && !norm(p.protocol).trim() ? 'Sin protocolo registrado: no se une con el punto anterior.' : 'Cambio de método o protocolo: la serie empieza de nuevo.'; }
        else { p.delta = family === 'prueba' && p.unit === 'w' ? round(p.value - prev.value, 1) : round(prev.value - p.value, 1); p.since = prev.month; }
      }
      prev = p;
    }
    return { discipline, series, family, months: n, until: slots[slots.length - 1], points, available: [...available], label: series === 'EFFICIENCY_HR' ? 'Ritmo a pulso fijo' : series === 'THRESHOLD_ESTIMATE' ? 'Ritmo umbral estimado (modelo)' : (INDICATORS[series] ? INDICATORS[series].label : series) };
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

  // =====================================================================
  // Estímulo previsto frente a estímulo realizado, cinco dimensiones de cumplimiento y estado global
  // (catálogo y criterios en public/js/training-stimuli.js; pendientes de validación deportiva)
  // =====================================================================
  const CAT = (Stimuli && Stimuli.byId) || {};
  const CRIT = (Stimuli && Stimuli.CRITERIA) || {};
  const stimName = id => (CAT[id] ? CAT[id].athlete : id);
  const THR_STIM = { LT1: 'lt1', VT1: 'lt1', LT2: 'lt2', VT2: 'lt2' };
  // Sesiones con un objetivo de intensidad (se juzga la intensidad) frente a sesiones con un techo (no pasarse).
  const TARGET_STIMULI = new Set(['lt1', 'entre_umbrales', 'tempo', 'lt2', 'vo2max', 'capacidad_anaerobica', 'bici_tempo', 'bici_sweet_spot', 'bici_umbral', 'bici_potencia_aerobica', 'bici_anaerobica', 'trail_potencia_subida']);
  const CEILING_STIMULI = new Set(['recuperacion_activa', 'base_aerobica', 'durabilidad', 'bici_resistencia', 'trail_resistencia_subida', 'trail_durabilidad', 'trail_marcha_pendiente', 'futbol_recuperacion']);

  // Estímulo previsto. Orden: dato estructurado del plan (runflow_meta.stimulus), indicador vinculado, clasificador
  // existente de la sesión (RunflowInsights.classifySession) traducido al catálogo. No se inventa otro clasificador.
  function plannedStimulus(workout, discipline) {
    const out = { main: null, secondary: [], source: null, indicator: null };
    if (!workout) return out;
    const metas = Array.isArray(workout.blocks) ? workout.blocks.filter(b => b && b.type === 'runflow_meta') : [];
    const st = metas.map(b => b.stimulus).find(x => x && CAT[x]);
    const sec = metas.flatMap(b => (Array.isArray(b.secondary_stimuli) ? b.secondary_stimuli : [])).filter(x => CAT[x]);
    if (st) return { main: st, secondary: sec, source: 'plan', indicator: null };
    const target = thresholdTarget(workout);
    const t = norm([workout.title, workout.session_objective, workout.summary].filter(Boolean).join(' '));
    if (/rectas|strides|tecnica/.test(t) && !/^rectas|^tecnica/.test(t)) out.secondary.push('velocidad_neuromuscular');
    if (discipline === 'strength') return { ...out, main: 'fuerza_general', source: 'clasificador' };
    if (discipline === 'football') return { ...out, main: /recupera|regenera/.test(t) ? 'futbol_recuperacion' : /esprint|sprint|velocidad/.test(t) ? 'futbol_velocidad_maxima' : 'futbol_resistencia_intermitente', source: 'clasificador' };
    if (discipline === 'ride') {
      const main = /sweet/.test(t) ? 'bici_sweet_spot' : /umbral|ftp|threshold/.test(t) ? 'bici_umbral' : /vo2|vo₂|potencia aerobica/.test(t) ? 'bici_potencia_aerobica' : /tempo/.test(t) ? 'bici_tempo' : /cadencia/.test(t) ? 'bici_cadencia' : 'bici_resistencia';
      return { ...out, main, source: 'clasificador', indicator: 'FTP' };
    }
    if (target.indicator) return { ...out, main: THR_STIM[target.indicator], source: target.source === 'plan' ? 'plan' : 'texto', indicator: target.indicator };
    const key = Insights && Insights.classifySession ? Insights.classifySession(workout) : null;
    if (discipline === 'trail') {
      const main = key === 'hills' ? 'trail_resistencia_subida' : key === 'vo2' ? 'trail_potencia_subida' : key === 'long' ? 'trail_durabilidad' : 'trail_resistencia_subida';
      return { ...out, main, source: 'clasificador' };
    }
    const MAP = { recovery: 'recuperacion_activa', easy: 'base_aerobica', walkrun: 'base_aerobica', long: 'base_aerobica', tempo: 'tempo', progressive: 'entre_umbrales', threshold: null, vo2: 'vo2max', speed: 'velocidad_neuromuscular', hills: 'trail_fuerza_subida', fartlek: null };
    const main = key && key in MAP ? MAP[key] : null;
    if (key === 'long') out.secondary.push('durabilidad');
    return { ...out, main, source: main ? 'clasificador' : null };
  }

  const SIGNALS_TEXT = { superior: 'más intensa de lo previsto', inferior: 'menos intensa de lo previsto', mixta: 'con series dentro y fuera de lo previsto', prevista: 'en la intensidad prevista', desconocida: 'sin datos para comprobar la intensidad' };

  // Estímulo observado o probable. Nunca se usa solo el pulso medio, el título ni la zona programada.
  function observedStimulus(ctx) {
    const { discipline, planned, exec, thr, act, log, rpeTarget, zones = null, refs = {}, workPower = null, outcome = null } = ctx;
    const out = { main: null, secondary: [], confidence: null, intensity: 'desconocida', evidence: [], missing: [], conflicts: [], notes: [], fade: false, drift_pct: null, pace_representative: true };
    const raw = (act && act.raw_summary) || {};
    const rpe = log ? num(log.rpe) : null;
    const rpeMax = rpeTarget ? Math.max(...String(rpeTarget).split(/[–-]/).map(Number).filter(Number.isFinite)) : null;
    const rpeHigh = rpe !== null && rpeMax !== null && rpe > rpeMax;
    if (rpe !== null) out.evidence.push(`Esfuerzo percibido ${rpe}/10${rpeMax !== null ? ` (previsto hasta ${rpeMax})` : ''}`); else out.missing.push('Valoración del esfuerzo (RPE)');
    if (!act && !log) { out.missing.push('Actividad del reloj'); return out; }
    if (!act) out.missing.push('Actividad del reloj: solo hay lo declarado');
    // Deriva cardiovascular (desacople de Intervals).
    const dec = num(raw.decoupling ?? raw.icu_decoupling);
    if (dec !== null) { out.drift_pct = round(dec, 1); out.evidence.push(`Desacople ritmo:pulso ${round(dec, 1)} %`); if (dec > (CRIT.drift_pct || 5)) { out.notes.push('deriva'); out.secondary.push('durabilidad'); } }
    const hasHr = act && (num(act.avg_hr) !== null || (exec && exec.reps.some(x => num(x.hr) !== null)));
    if (act && !hasHr) out.missing.push('Frecuencia cardiaca');
    // Fuerza y fútbol: el estímulo lo define la tarea. El pulso no indica umbrales; en menores no hay referencias de adulto.
    if (discipline === 'strength' || discipline === 'football') {
      out.main = planned.main; out.confidence = 'baja';
      out.intensity = rpe !== null ? (rpeHigh ? 'superior' : 'prevista') : 'desconocida';
      out.notes.push(discipline === 'strength' ? 'pulso_no_indica' : 'intermitente');
      out.evidence.push(discipline === 'strength' ? 'Sesión de fuerza: el pulso no se usa para identificar el estímulo' : 'Esfuerzos intermitentes: carga por minutos × RPE, sin umbrales de carrera');
      return out;
    }
    // Trail con mucho desnivel: el ritmo no es representativo.
    const gainPerKm = act && num(act.distance_m) ? (num(act.elevation_gain_m ?? raw.total_elevation_gain) || 0) / (num(act.distance_m) / 1000) : null;
    if (discipline === 'trail' && gainPerKm !== null && gainPerKm >= (CRIT.trail_gain_m_per_km || 25)) {
      out.pace_representative = false;
      out.evidence.push(`Desnivel ${Math.round(gainPerKm)} m por km: el ritmo no sirve para juzgar la intensidad`);
      if (raw.gap === undefined && raw.icu_gap === undefined) out.missing.push('Ritmo ajustado por pendiente');
    }
    // 1. Series con banda: del plan o de la zona aprobada. Pulso excluido en series cortas.
    const reps = exec ? exec.reps : [];
    const shortReps = reps.length && reps.every(x => num(x.duration_s) !== null && num(x.duration_s) < (CRIT.short_rep_s || 120));
    if (shortReps) { out.notes.push('series_cortas'); out.evidence.push('Series cortas: el pulso tarda en subir y no se usa para juzgar su intensidad'); }
    const strides = CEILING_STIMULI.has(planned.main) && reps.length && reps.every(x => num(x.duration_s) !== null && num(x.duration_s) <= 30);
    if (strides) { out.secondary.push('velocidad_neuromuscular'); out.evidence.push(`${reps.length} rectas cortas registradas`); }
    const measured = strides ? [] : reps.filter(x => ['dentro', 'mas_rapida', 'mas_lenta'].includes(x.status));
    if (measured.length && out.pace_representative) {
      const inside = measured.filter(x => x.status === 'dentro').length, fast = measured.filter(x => x.status === 'mas_rapida').length, slow = measured.filter(x => x.status === 'mas_lenta').length;
      out.intensity = inside === measured.length ? 'prevista' : fast === measured.length ? 'superior' : slow === measured.length ? 'inferior' : 'mixta';
      out.evidence.push(`${inside} de ${measured.length} series dentro de la banda prevista`);
      // Pérdida progresiva: cada serie más lenta que la anterior y la última fuera por lenta.
      const v = reps.map(x => num(x.value)).filter(x => x !== null);
      if (v.length >= 3 && v.every((x, i) => i === 0 || x > v[i - 1]) && reps[reps.length - 1].status === 'mas_lenta') { out.fade = true; out.notes.push('perdida_progresiva'); out.evidence.push('El ritmo cayó serie a serie'); }
    } else if ((!reps.length || strides) && act && CEILING_STIMULI.has(planned.main)) {
      // 2. Sesión continua con techo: ritmo o potencia media frente a LT1 medido o a la zona aprobada.
      const lt1 = refs.LT1 || refs.VT1;
      const avgPace = num(act.avg_pace_s_km ?? raw.pace_s_km) || (num(act.distance_m) && num(act.duration_sec) ? num(act.duration_sec) / (num(act.distance_m) / 1000) : null);
      if (lt1 && lt1.unit === 's_km' && avgPace !== null && out.pace_representative) {
        const rel = relationTo(avgPace, lt1.value, 's_km');
        out.evidence.push(`Ritmo medio ${pace(avgPace)}/km frente a ${lt1.indicator} ${pace(lt1.value)}/km (${dayLabel(lt1.effective_date)})`);
        out.intensity = rel.relation === 'por_encima' ? 'superior' : 'prevista';
        if (lt1.hr_ppm && num(act.avg_hr) !== null && num(act.avg_hr) > num(lt1.hr_ppm) && rel.relation !== 'por_encima') out.conflicts.push(`El ritmo fue más lento que tu ${lt1.indicator}, pero el pulso medio (${Math.round(num(act.avg_hr))} ppm) superó el de esa referencia (${lt1.hr_ppm} ppm).`);
      } else if (!lt1) out.missing.push('LT1 medido para situar el rodaje');
    } else if (reps.length && !measured.length) out.missing.push('Ritmo comparable por serie');
    if (TARGET_STIMULI.has(planned.main) && thr && thr.applicable && !thr.references_used.length && discipline !== 'ride') out.missing.push(`Una referencia individual válida${planned.indicator ? ` (${planned.indicator})` : ''}`);
    if (discipline === 'ride' && workPower !== null) {
      const ftp = refs.FTP;
      if (ftp) {
        const pct = Math.round((workPower / num(ftp.value)) * 100);
        const R2 = CRIT.ride_pct_ftp || {};
        const cat = pct >= (R2.potencia_aerobica || [106])[0] ? 'bici_potencia_aerobica' : pct >= (R2.umbral || [95])[0] ? 'bici_umbral' : pct >= (R2.sweet_spot || [88])[0] ? 'bici_sweet_spot' : pct >= (R2.tempo || [76])[0] ? 'bici_tempo' : 'bici_resistencia';
        out.evidence.push(`Potencia media de trabajo ${Math.round(workPower)} W = ${pct} % de tu FTP (${Math.round(num(ftp.value))} W, ${dayLabel(ftp.effective_date)}). Rangos orientativos.`);
        const order = ['bici_resistencia', 'bici_tempo', 'bici_sweet_spot', 'bici_umbral', 'bici_potencia_aerobica'];
        if (out.intensity === 'desconocida') out.intensity = cat === planned.main ? 'prevista' : order.indexOf(cat) > order.indexOf(planned.main) ? 'superior' : 'inferior';
        out.main = cat; out.confidence = 'media'; out.ftp_pct = pct;
      } else out.missing.push('FTP aceptada');
    }
    // 3. Contradicciones: ritmo dentro y esfuerzo mucho más alto, o al revés.
    if (out.intensity === 'prevista' && rpe !== null && rpeMax !== null && rpe >= rpeMax + 2) out.conflicts.push(`El ritmo fue el previsto, pero valoraste el esfuerzo en ${rpe}/10 (previsto hasta ${rpeMax}).`);
    // 4. Estímulo principal observado, solo con evidencia.
    if (!out.main) {
      if (out.intensity === 'prevista') { out.main = planned.main; out.confidence = thr && thr.references_used.length ? 'alta' : 'media'; }
      else if (out.intensity === 'superior' || out.intensity === 'inferior') {
        // ¿Otro umbral? Solo si todas las series caen en la banda aprobada de esa referencia (zona aprobada).
        const alt = alternativeBand(reps, refs, zones, planned.main);
        if (alt) { out.main = alt.stimulus; out.alt_indicator = alt.indicator; out.confidence = 'media'; out.evidence.push(alt.text); }
        else out.main = null;
      } else if (out.intensity === 'mixta') { out.main = planned.main; out.confidence = 'baja'; }
    }
    if (!out.pace_representative && out.intensity === 'desconocida') { out.main = planned.main; out.confidence = 'baja'; }
    if (out.conflicts.length) { out.confidence = 'baja'; out.main = null; }
    if (out.intensity === 'desconocida' && !TARGET_STIMULI.has(planned.main) && rpe !== null && !rpeHigh && outcome && outcome.performed !== 'none') { out.main = planned.main; out.confidence = 'baja'; out.intensity = 'prevista_por_rpe'; }
    if (out.intensity === 'desconocida' && !TARGET_STIMULI.has(planned.main) && rpeHigh) out.intensity = 'posible_superior';
    for (const s2 of planned.secondary) if (!out.secondary.includes(s2)) out.missing.push(`Evidencia de ${stimName(s2).toLowerCase()}`);
    out.secondary = [...new Set(out.secondary)];
    if (!out.confidence && ['prevista', 'superior', 'inferior', 'mixta'].includes(out.intensity)) out.confidence = 'media';
    return out;
  }
  // Banda aprobada de otra referencia: la zona del atleta que contiene esa referencia (p. ej. la zona de LT2).
  // Zonas de ritmo aprobadas: admite el formato de training_zones (fast_pace/slow_pace «m:ss») y segundos por km.
  const mmss = v => { if (typeof v === 'number') return v; const m = String(v || '').match(/(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : num(v); };
  function paceZoneBounds(zones) {
    const list = zones && Array.isArray(zones.pace) ? zones.pace : [];
    return list.map(z => { const a = mmss(z.min_pace_sec ?? z.fast_pace ?? z.min), b = mmss(z.max_pace_sec ?? z.slow_pace ?? z.max); return a && b ? { lo: Math.min(a, b), hi: Math.max(a, b) } : null; }).filter(Boolean);
  }
  function alternativeBand(reps, refs, zones, plannedMain) {
    const measured = reps.filter(x => num(x.value) !== null);
    const bounds = paceZoneBounds(zones);
    if (!measured.length || !bounds.length) return null;
    for (const k of ['LT2', 'VT2', 'LT1', 'VT1']) {
      const r = refs[k]; if (!r || r.unit !== 's_km' || THR_STIM[k] === plannedMain) continue;
      const z = bounds.find(zz => num(r.value) >= zz.lo && num(r.value) <= zz.hi);
      if (!z) continue;
      const { lo, hi } = z;
      if (measured.every(x => num(x.value) >= lo && num(x.value) <= hi)) return { stimulus: THR_STIM[k], indicator: k, text: `Todas las series quedaron en tu zona aprobada que contiene ${k} (${pace(lo)}–${pace(hi)}/km)` };
    }
    return null;
  }

  // Cinco dimensiones independientes y estado global. Criterios por tipo de sesión (ver docs/INFORMES_ESTIMULOS.md).
  const STATUS = {
    verde: { emoji: '🟢', label: 'Objetivo conseguido' },
    naranja: { emoji: '🟠', label: 'Objetivo parcialmente conseguido' },
    rojo: { emoji: '🔴', label: 'Objetivo no conseguido' },
    azul: { emoji: '🔵', label: 'Adaptación o interrupción correcta' },
    blanco: { emoji: '⚪', label: 'Información insuficiente' },
  };
  function complianceDimensions({ planned, observed, exec, outcome, instr, dosePlanned = null }) {
    const D = {};
    const realized = exec ? exec.realized : null, plannedReps = exec ? exec.planned : null;
    const performed = outcome ? outcome.performed : null;
    D.ejecucion = exec && plannedReps ? { state: realized >= plannedReps ? 'ok' : realized > 0 ? 'parcial' : 'no', text: `${realized} de ${plannedReps} series realizadas` }
      : outcome ? { state: outcome.status === 'completed' ? 'ok' : ['adapted', 'interrupted', 'partial'].includes(outcome.status) ? 'parcial' : performed === 'none' ? 'no' : 'desconocido', text: Movil.STATUS_LABEL[outcome.status] || 'Sin dato' } : { state: 'desconocido', text: 'Sin dato' };
    const I = observed.conflicts.length ? 'desconocida' : observed.intensity;
    D.intensidad = { state: I === 'prevista' ? 'ok' : I === 'prevista_por_rpe' ? 'ok' : I === 'mixta' ? 'parcial' : I === 'superior' || I === 'inferior' ? 'no' : 'desconocido', text: I === 'prevista_por_rpe' ? 'Dentro de lo previsto según tu esfuerzo percibido' : cap(SIGNALS_TEXT[I] || 'sin datos para comprobarla') };
    if (exec && exec.inside !== null) {
      const insideS = exec.reps.filter(x => x.status === 'dentro').reduce((s2, x) => s2 + (num(x.duration_s) || 0), 0);
      const plannedS = num(dosePlanned);
      D.dosis = { state: exec.inside === exec.planned ? 'ok' : exec.inside > 0 ? 'parcial' : 'no', text: `${minutes(insideS) || '0 min'} dentro de la banda${plannedS ? ` de ${minutes(plannedS)} previstos` : ''}` };
    } else D.dosis = { state: 'desconocido', text: 'Sin banda con la que medir el trabajo específico' };
    const followed = outcome ? outcome.instruction_followed : null;
    D.instrucciones = { state: instr && instr.state === 'cambio_sin_autorizar' ? 'no' : followed === true ? 'ok' : followed === false ? 'no' : 'desconocido', text: outcome && outcome.status === 'interrupted' ? 'Paraste siguiendo las indicaciones' : outcome && outcome.status === 'adapted' ? 'Seguiste la alternativa autorizada' : followed === true ? 'Seguiste las indicaciones' : followed === false ? 'No se siguieron las indicaciones' : 'Por confirmar' };
    return D;
  }
  function statusRules({ planned, observed, dims, outcome, hasData, exec = null }) {
    const why = [];
    if (!hasData) return { code: 'blanco', rule: 'sin_datos', why: ['No hay actividad ni valoración.'] };
    if (outcome && outcome.status === 'interrupted' && dims.instrucciones.state === 'ok') return { code: 'azul', rule: 'interrupcion_correcta', why: ['Interrupción siguiendo la instrucción de parada.'] };
    if (outcome && outcome.status === 'adapted' && dims.instrucciones.state === 'ok') return { code: 'azul', rule: 'adaptacion_correcta', why: ['Alternativa autorizada ejecutada.'] };
    if (observed.conflicts.length) return { code: 'blanco', rule: 'datos_contradictorios', why: observed.conflicts };
    const E = dims.ejecucion.state, I = dims.intensidad.state;
    if (TARGET_STIMULI.has(planned.main)) {
      // Objetivo de intensidad: hace falta comprobar la intensidad con una banda o una referencia.
      if (I === 'desconocido') return { code: 'blanco', rule: 'intensidad_sin_comprobar', why: ['No hay datos para comprobar la intensidad de las series.'] };
      if (I === 'ok' && E === 'ok') return { code: 'verde', rule: 'intensidad_y_ejecucion', why: ['Series completas y dentro de la banda.'] };
      if (I === 'ok' || I === 'parcial') {
        const share = exec && exec.planned ? (exec.inside || 0) / exec.planned : null;
        const min = CRIT.partial_min_inside_share ?? 0.5;
        if (E === 'no' || (share !== null && share < min)) return { code: 'rojo', rule: 'poco_trabajo_en_intensidad', why: [`Series dentro de la banda: ${exec ? exec.inside : 0} de ${exec ? exec.planned : '?'} previstas (mínimo configurado ${Math.round(min * 100)} %).`] };
        return { code: 'naranja', rule: 'parte_del_objetivo', why: ['Parte del trabajo quedó en la intensidad buscada.'] };
      }
      return { code: 'rojo', rule: observed.main && observed.main !== planned.main ? 'estimulo_diferente' : 'intensidad_fuera', why: ['Ninguna serie en la intensidad buscada.'] };
    }
    if (CEILING_STIMULI.has(planned.main) || ['velocidad_neuromuscular', 'fuerza_general', 'futbol_resistencia_intermitente', 'futbol_velocidad_maxima', 'trail_fuerza_subida'].includes(planned.main) || !planned.main) {
      if (observed.intensity === 'superior' && observed.confidence !== 'baja') return { code: 'rojo', rule: 'techo_superado', why: ['Intensidad por encima del techo con evidencia medida.'] };
      if (observed.intensity === 'superior' || observed.intensity === 'posible_superior') return { code: 'blanco', rule: 'solo_esfuerzo_percibido', why: ['Solo el esfuerzo percibido indica que fue más duro.'] };
      if (E === 'desconocido' || I === 'desconocido') return { code: 'blanco', rule: 'sin_comprobar', why: ['Falta la valoración o una referencia para comprobarla.'] };
      if (E === 'ok') return { code: 'verde', rule: 'completa_sin_pasarse', why: ['Sesión completa sin pasar el techo previsto.'] };
      return { code: E === 'parcial' ? 'naranja' : 'rojo', rule: 'incompleta', why: ['Sesión no completada sin una alternativa autorizada.'] };
    }
    return { code: 'blanco', rule: 'sin_criterio', why: ['Tipo de sesión sin criterio definido.'] };
  }

  // Píldora de aprendizaje: la primera pertinente que no se haya mostrado hace poco; el nivel sube con cada vez que
  // se ha visto. No es obligatoria y no cuenta para el cumplimiento.
  const LESSON_BY_ID = Object.fromEntries(((LessonsMod && (LessonsMod.ALL_LESSONS || LessonsMod.LESSONS)) || []).map(l => [l.id, l]));
  function pickPill(candidates, learning = {}) {
    const recent = new Set(learning.recent || []), seen = learning.seen || {}, done = new Set(learning.done || []);
    for (const id of [...new Set(candidates)]) {
      const l = LESSON_BY_ID[id]; if (!l || recent.has(id)) continue;
      const level = Math.min(3, (seen[id] || 0) + (done.has(id) ? 2 : 1));
      const levels = l.levels || [l.body ? l.body() : l.sub];
      return { id, title: l.title, text: levels[Math.min(level, levels.length) - 1], level, lesson: id };
    }
    return null;
  }

  // Texto educativo para el atleta: cuatro preguntas. Nunca afirma una mejora fisiológica por una sola sesión.
  function sessionStory({ planned, observed, dims, status, exec, outcome, workout, discipline, thr, act }) {
    const P = planned.main ? CAT[planned.main] : null;
    const nW = n => ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'][n] || String(n);
    const Q = {};
    // 1. ¿Qué queríamos trabajar hoy?
    if (!workout) Q.queriamos = 'Era una actividad libre: no había un objetivo planificado.';
    else if (!P) Q.queriamos = thr && thr.target && thr.target.ambiguous ? 'Trabajar en una intensidad de umbral. La sesión no indica cuál, así que no lo suponemos.' : 'La sesión no indicaba un estímulo concreto.';
    else Q.queriamos = `${P.athlete}. ${P.simple}${planned.secondary.length ? ` Además: ${planned.secondary.map(x => stimName(x).toLowerCase()).join(', ')}.` : ''}`;
    // 2. ¿Qué hemos trabajado realmente?
    const w = [];
    const O = observed;
    const reps = exec ? exec.reps : [];
    const measured = reps.filter(x => ['dentro', 'mas_rapida', 'mas_lenta'].includes(x.status));
    const lcFirst = t => String(t).replace(/^./, c => c.toLowerCase());
    const stopped = outcome && ['interrupted', 'adapted'].includes(outcome.status);
    if (outcome && outcome.status === 'interrupted') w.push(exec && exec.realized !== null ? `Hiciste ${nW(exec.realized)} de ${nW(exec.planned)} series y paraste.` : 'Empezaste la sesión y paraste antes de terminar.');
    else if (outcome && outcome.status === 'adapted') w.push(exec && exec.realized !== null ? `Hiciste la alternativa autorizada: ${nW(exec.realized)} de ${nW(exec.planned)} series.` : 'Hiciste la alternativa autorizada en lugar de la sesión original.');
    if (discipline === 'strength') w.push('Hiciste la sesión de fuerza. En fuerza el pulso alto es normal y no indica el estímulo: lo definen el ejercicio, la carga y la técnica.');
    else if (discipline === 'football') w.push('Hiciste la sesión con esfuerzos intermitentes. Aquí no usamos umbrales de carrera: contamos los minutos y cómo lo notaste.');
    else if (O.conflicts.length) w.push(`Los datos no cuadran entre sí. ${O.conflicts[0]} Por eso no sacamos conclusiones sobre la intensidad.`);
    else if (!O.pace_representative) w.push('Con tanto desnivel el ritmo no sirve para saber la intensidad. Nos fijamos en el esfuerzo que anotaste.');
    else if (measured.length) {
      const inside = measured.filter(x => x.status === 'dentro').length;
      const doneWord = stopped ? (measured.length === 1 ? 'La serie que hiciste quedó' : `Las ${nW(inside)} series que hiciste quedaron`) : (inside === 1 ? 'La serie quedó' : `Las ${nW(inside)} series quedaron`);
      if (O.intensity === 'prevista') w.push(`${doneWord} dentro de la intensidad prevista.`);
      else if (O.intensity === 'mixta') {
        const outs = measured.filter(x => x.status !== 'dentro');
        const how = outs.every(x => x.status === 'mas_rapida') ? 'más rápida' : outs.every(x => x.status === 'mas_lenta') ? 'más lenta' : null;
        w.push(`${cap(nW(inside))} de ${nW(measured.length)} series ${inside === 1 ? 'quedó' : 'quedaron'} dentro de la intensidad prevista; ${outs.length === 1 ? `la ${outs[0].n}.ª fue ${how || 'distinta'}` : `${outs.map(x => `la ${x.n}.ª`).join(' y ')} fueron ${how ? how.replace(/a$/, 'as') : 'distintas'}`}.`);
      }
      else if (O.intensity === 'superior') w.push(O.main && O.main !== planned.main ? `Fuiste más rápido de lo previsto. Todas las series quedaron en tu zona de ${O.alt_indicator}: el estímulo se pareció más al de ${stimName(O.main).toLowerCase()} que al que buscábamos.` : 'Fuiste más rápido de lo previsto. Con estos datos solo podemos decir que la intensidad fue mayor, no qué otro estímulo trabajaste.');
      else if (O.intensity === 'inferior') w.push('Fuiste más despacio de lo previsto: la intensidad fue menor que la buscada.');
      if (O.fade) w.push(`${exec.realized < exec.planned ? `Hiciste ${nW(exec.realized)} de ${nW(exec.planned)} series y el` : 'El'} ritmo fue cayendo serie a serie.`);
      else if (!stopped && exec && exec.planned && exec.realized < exec.planned) w.push(`Hiciste ${nW(exec.realized)} de ${nW(exec.planned)} series.`);
      if (O.missing.includes('Frecuencia cardiaca')) w.push('No había pulso: lo hemos leído con el ritmo de cada serie.');
    } else if (discipline === 'ride' && O.ftp_pct != null) {
      w.push(`La potencia de trabajo fue el ${O.ftp_pct} % de tu FTP: ${O.intensity === 'prevista' ? `dentro de la franja de ${P ? P.athlete.toLowerCase() : 'lo previsto'}` : O.intensity === 'superior' ? 'por encima de la franja prevista' : 'por debajo de la franja prevista'}.`);
    } else if (O.intensity === 'prevista') w.push(`Rodaste dentro de lo previsto${O.evidence.some(e => /LT1|VT1/.test(e)) ? ', por debajo de tu primer umbral' : ''}.`);
    else if (O.intensity === 'superior') w.push('Fuiste más rápido de lo previsto para este día: la intensidad fue mayor que la buscada.');
    else if (O.intensity === 'prevista_por_rpe') w.push('Lo hiciste con el esfuerzo previsto, según tu valoración.');
    else if (O.intensity === 'posible_superior') w.push('Lo notaste más duro de lo previsto. Sin otra medida no sabemos si la intensidad fue mayor.');
    else if (!stopped) w.push(`No tenemos datos suficientes para saber qué intensidad trabajaste${O.missing.length ? ` (falta: ${O.missing.filter(x => !/^Evidencia/.test(x)).slice(0, 2).map(lcFirst).join(' y ')})` : ''}.`);
    if (O.notes.includes('series_cortas') && discipline !== 'strength' && !O.secondary.includes('velocidad_neuromuscular')) w.push('En series tan cortas el pulso no llega a subir: no lo usamos para juzgarlas.');
    if (O.notes.includes('deriva')) w.push(`Al final el pulso subió aunque el ritmo se mantuvo (deriva cardiaca del ${String(O.drift_pct).replace('.', ',')} %).`);
    if (O.secondary.includes('velocidad_neuromuscular') && planned.main !== 'velocidad_neuromuscular') w.push('También hiciste las rectas: un estímulo corto de velocidad.');
    Q.trabajado = w.join(' ');
    // 3. ¿Hemos conseguido el objetivo?
    const S = STATUS[status.code];
    const reason = {
      intensidad_y_ejecucion: 'Hiciste todo el trabajo en la intensidad buscada.',
      parte_del_objetivo: 'Parte del trabajo quedó en la intensidad buscada.',
      estimulo_diferente: 'El trabajo se hizo, pero en otra intensidad: el estímulo fue distinto del buscado.',
      intensidad_fuera: 'El trabajo no quedó en la intensidad buscada.',
      poco_trabajo_en_intensidad: 'Solo una parte pequeña del trabajo previsto quedó en la intensidad buscada.',
      techo_superado: 'La sesión pedía ir suave y la intensidad fue mayor.',
      completa_sin_pasarse: 'Hiciste la sesión sin pasarte de la intensidad prevista.',
      incompleta: 'La sesión quedó a medias sin una alternativa autorizada.',
      interrupcion_correcta: 'Parar era lo indicado. No hay que recuperar lo que faltó.',
      adaptacion_correcta: 'Cambiar a la alternativa autorizada era una opción válida y la cumpliste.',
      datos_contradictorios: 'Los datos se contradicen y no permiten saberlo.',
      intensidad_sin_comprobar: 'Sin datos de intensidad no podemos comprobarlo.',
      solo_esfuerzo_percibido: 'Solo tenemos tu sensación de esfuerzo: no basta para decidirlo.',
      sin_comprobar: 'Falta información para comprobarlo.',
      sin_datos: 'Todavía no hay actividad ni valoración.',
      sin_criterio: 'Este tipo de sesión aún no tiene un criterio definido.',
    }[status.rule] || '';
    const complete = exec && exec.planned && exec.realized >= exec.planned;
    Q.conseguido = `${S.label}. ${reason}${status.code === 'rojo' && complete ? ' Completar la sesión no basta si la intensidad no fue la buscada.' : ''}${status.code === 'verde' && O.confidence === 'baja' ? ' Lo decimos con pocos datos: tómalo con prudencia.' : ''}`;
    // 4. ¿Qué puedo aprender?
    const L = [];
    if (status.rule === 'interrupcion_correcta') L.push('Saber parar a tiempo también es entrenar bien.');
    else if (status.rule === 'adaptacion_correcta') L.push('Adaptar la sesión con la alternativa prevista protege la semana.');
    else if (O.conflicts.length) L.push('Si el ritmo y tus sensaciones no coinciden, anótalo: tu entrenador lo tendrá en cuenta.');
    else if (O.fade) L.push('Empezar un poco más controlado ayuda a mantener el ritmo hasta la última serie.');
    else if (O.intensity === 'superior' && planned.main === 'lt1') L.push('En una sesión de primer umbral, ir más rápido no suma más: cambia el estímulo y añade fatiga.');
    else if (O.intensity === 'superior' && CEILING_STIMULI.has(planned.main)) L.push('En los días suaves, ir más rápido no suma más: cambia el estímulo y añade fatiga.');
    else if (O.intensity === 'superior') L.push('Más intenso no es mejor: cada sesión busca un estímulo concreto.');
    else if (O.intensity === 'mixta' && measured.some(x => x.status === 'mas_rapida')) L.push('Regular el ritmo desde la primera serie ayuda a que todas queden dentro de lo previsto.');
    else if (O.intensity === 'mixta') L.push('Si las últimas series se hacen muy cuesta arriba, empezar un poco más controlado suele ayudar.');
    else if (O.intensity === 'inferior') L.push('Si el ritmo previsto se te hace muy difícil, coméntalo: quizá tu referencia necesite una revisión.');
    else if (O.notes.includes('deriva')) L.push('En las tiradas largas, beber y empezar tranquilo ayuda a que el pulso no se dispare al final.');
    else if (discipline === 'strength') L.push('La fuerza te ayuda a correr mejor y a lesionarte menos, aunque el reloj no lo muestre el mismo día.');
    else if (!O.pace_representative) L.push('En subida, caminar a tiempo puede ser la forma más eficaz de avanzar.');
    else if (status.code === 'blanco') L.push('Cuantos más datos registres (reloj, esfuerzo y sensaciones), mejor podremos leer tus sesiones.');
    else if (status.code === 'verde') L.push('Repetir sesiones así, semana tras semana, es lo que produce la mejora.');
    if (P && TARGET_STIMULI.has(planned.main) && !['interrupcion_correcta', 'adaptacion_correcta'].includes(status.rule)) L.push('Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.');
    Q.aprender = L.join(' ') || 'Anota cómo te levantas mañana: ayuda a leer la respuesta a esta sesión.';
    return Q;
  }
  // Frases que nunca pueden salir en un informe de sesión (mejora fisiológica atribuida a una sola sesión).
  const FORBIDDEN_SESSION = [/has mejorado tu/i, /hoy has mejorado/i, /has aumentado tu (lt1|lt2|vo2|umbral)/i, /has ganado un \d/i, /mejorado tu (vo₂|vo2|econom|umbral|lt)/i];

  function pillCandidates({ planned, observed, status, discipline, outcome }) {
    const c = [];
    if (status.rule === 'interrupcion_correcta') c.push('saber-parar');
    if (observed.notes.includes('deriva')) c.push('deriva-cardiaca');
    if (observed.fade) c.push('no-todas-al-maximo', 'recuperar-entre-series');
    if (observed.intensity === 'superior' && ['lt1', 'base_aerobica', 'recuperacion_activa', 'durabilidad'].includes(planned.main)) c.push('por-que-despacio');
    if (observed.main === 'lt2' && planned.main !== 'lt2') c.push('que-es-lt2');
    if (!observed.pace_representative) c.push('caminar-en-subida');
    if (discipline === 'strength') c.push('fuerza-para-correr');
    const P = planned.main ? CAT[planned.main] : null;
    if (P && status.code !== 'blanco') c.push(...(P.lessons || []));
    return c;
  }

  // ---------- Sesión ----------
  // input: { athlete, workout, activities, log (sin nota privada), reflection (vista del entrenador), blocks (sessionBlockAnalysis),
  //          observations, previous: { date, summary } | null, cutoff, today }
  function buildSessionReport(input) {
    const { athlete, workout = null, activities = [], log = null, reflection = null, blocks = null, observations = [], previous = null, cutoff, today } = input;
    const act = activities[0] || null;
    // La fecha del trabajo realizado es la fecha local efectiva de la actividad; el plan conserva la suya.
    const plannedDate = workout ? iso(workout.workout_date) : null;
    const actualDate = act ? activityLocalDate(act) : null;
    const date = actualDate || plannedDate;
    const discipline = disciplineOf((act && act.sport) || (workout && workout.sport), (act && act.name) || (workout && workout.title));
    const ref = workout ? `w:${workout.id}` : `a:${act && (act.intervals_activity_id || act.id)}`;
    const r = baseReport({ type: 'session', athlete, key: reportKey('session', athlete.id, ref, null), period: { start: date, end: date }, discipline, cutoff });
    r.ref = { workout_id: workout ? workout.id : null, activity_ids: activities.map(a => a.intervals_activity_id || a.id) };
    r.dates = { planned: plannedDate, actual: actualDate, moved_days: plannedDate && actualDate ? daysBetween(plannedDate, actualDate) : null };
    const E = r.evidence, av = r.athlete_view, annex = r.coach_annex;
    const facts = workout ? Movil.sessionFacts(workout) : { alternatives: [], optional: false, rpe_target: null };
    const outcome = workout ? Movil.sessionOutcome(workout, { today, reflection }) : null;

    // 1. Lo previsto
    if (workout) {
      ev(E, { kind: 'dato', source: 'plan', date: plannedDate, text: `Plan: ${workout.title || 'Sesión'}`, value: workout.title || null, version: workout.updated_at || workout.created_at || null });
      if (r.dates.moved_days) ev(E, { kind: 'dato', source: 'actividad', date: actualDate, text: `Prevista el ${dayLabel(plannedDate)}, realizada el ${dayLabel(actualDate)} (fecha local de inicio). Las referencias se aplican a la fecha realizada.` });
      av.sections.push({ id: 'previsto', title: 'Lo previsto', rows: [
        { label: 'Disciplina', value: DISCIPLINE_LABEL[disciplineOf(workout.sport, workout.title)] },
        r.dates.moved_days ? { label: 'Fecha', value: `Prevista el ${dayLabel(plannedDate)} · hecha el ${dayLabel(actualDate)}` } : null,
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

    // 4. Qué se trabajó (umbrales, según 02_UMBRALES). La ejecución se lee con las referencias vigentes en la fecha
    // realizada; el plan y sus referencias se guardan aparte.
    const refs = referencesAt(observations, { discipline, date });
    const planRefs = plannedDate && plannedDate !== date ? referencesAt(observations, { discipline, date: plannedDate }) : null;
    const workPace = exec && exec.reps.length ? (() => { const v = exec.reps.map(x => x.value).filter(Boolean); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; })() : null;
    const target = thresholdTarget(workout);
    const bandRange = work.find(b => b.target && b.target.pace) ? work.find(b => b.target && b.target.pace).target.pace : null;
    const band = target.indicator && target.source === 'plan' && exec && bandRange ? { indicator: target.indicator, linked: true, range: bandRange, reps: exec.reps } : null;
    const thr = thresholdReading({ discipline, plan: workout, refs, execution: { pace_s_km: workPace, power_w: act && act.raw_summary ? num(act.raw_summary.icu_average_watts || act.raw_summary.average_watts) : null }, band });
    if (planRefs) thr.plan_references = Object.values(planRefs).filter(x => INDICATORS[x.indicator] && INDICATORS[x.indicator].kind === 'measured').map(x => ({ indicator: x.indicator, value: num(x.value), unit: x.unit, date: iso(x.effective_date) }));
    r.threshold = thr;
    const refText = x => `${x.indicator} (${x.unit === 'w' ? `${x.value} W` : `${pace(x.value)}/km`}, ${dayLabel(x.date)})`;
    const ordinalList = ns => (ns.length === 1 ? `la ${ns[0]}.ª serie` : `${ns.slice(0, -1).map(n => `la ${n}.ª`).join(', ')} y la ${ns[ns.length - 1]}.ª serie`);
    const words = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
    const offWord = o => `${o.status === 'mas_rapida' ? 'más rápida' : 'más lenta'}${num(o.off) !== null ? ` (${Math.round(o.off) >= 1 ? `${Math.round(o.off)} s/km` : 'menos de 1 s/km'})` : ''}`;
    let worked;
    const goal = thr.intent ? `Buscábamos ${intentText(thr.intent, thr.target)}.` : '';
    if (!thr.applicable) worked = thr.reason;
    else if (!thr.intent) worked = 'La sesión no indicaba un objetivo de intensidad concreto.';
    else if (!thr.references_used.length) worked = `${cap(intentText(thr.intent, thr.target))} era lo previsto. ${thr.reason}`;
    else {
      const parts = [goal];
      if (thr.target.ambiguous && !thr.target.indicator) parts.push('El plan no indica a qué umbral se refería: no lo asumimos.');
      if (thr.band) {
        const bandTxt = thr.band.range ? ` (${pace(thr.band.range.min)}–${pace(thr.band.range.max)}/km)` : '';
        if (thr.band_result === 'todas') parts.push(`${thr.band.inside.length === 1 ? 'La serie quedó' : `Las ${words[thr.band.inside.length] || thr.band.inside.length} series quedaron`} dentro de la banda prevista para ${thr.band.indicator}${bandTxt}: el ritmo es compatible con ese objetivo.`);
        else if (thr.band_result === 'mixto') parts.push(`${cap(ordinalList(thr.band.inside))} ${thr.band.inside.length === 1 ? 'quedó' : 'quedaron'} dentro de la banda prevista para ${thr.band.indicator}${bandTxt}; ${thr.band.outside.map(o => `la ${o.n}.ª fue ${offWord(o)}`).join(' y ')}.`);
        else if (thr.band_result === 'ninguna') parts.push(`Ninguna serie quedó dentro de la banda prevista para ${thr.band.indicator}${bandTxt}: ${thr.band.outside.every(o => o.status === 'mas_lenta') ? 'todas fueron más lentas' : thr.band.outside.every(o => o.status === 'mas_rapida') ? 'todas fueron más rápidas' : thr.band.outside.map(o => `la ${o.n}.ª fue ${offWord(o)}`).join(', ')}. No podemos decir que trabajaras cerca de ${thr.band.indicator}.`);
        else parts.push(`No hay ritmo por serie para compararlo con la banda prevista para ${thr.band.indicator}.`);
      }
      const rels = thr.references_used.map(x => ({ x, rel: thr.relation[x.indicator] })).filter(o => o.rel && o.rel.relation);
      const unitWord = thr.references_used[0] && thr.references_used[0].unit === 'w' ? 'La potencia media de las series' : 'El ritmo medio de las series';
      if (rels.length) parts.push(`${unitWord} ${rels.map(({ x, rel }) => (rel.relation === 'coincide' ? `coincidió con tu ${refText(x)}` : `fue ${rel.text} que tu ${refText(x)}`)).join(' y ')}.`);
      if (thr.relation.LT2 && thr.relation.LT2.relation === 'por_debajo' && thr.relation.LT1 === null && !thr.near) parts.push('Sin una medición de LT1 no podemos decir si estuvo por debajo del primer umbral.');
      if (thr.band && thr.band_result === 'mixto') parts.push('Sin el registro continuo no sabemos cuánto tiempo pasaste dentro de la banda.');
      worked = parts.filter(Boolean).join(' ');
    }
    const zoneDetail = exec ? (exec.seconds_in_zone === null ? 'Tenemos el ritmo medio de cada serie. Para saber cuántos minutos estuviste dentro de la franja necesitaríamos el ritmo a lo largo de cada tramo.' : `${minutes(exec.seconds_in_zone)} dentro de la franja según el registro continuo.`) : null;
    av.sections.push({ id: 'trabajado', title: thr.applicable ? '¿Qué umbral trabajaste?' : 'Qué se trabajó', text: worked, learn: true });
    if (zoneDetail) av.details.push({ q: '¿Cuánto tiempo estuve en zona?', a: zoneDetail });
    if (thr.references_used.length) ev(E, { kind: 'dato', source: 'referencias', date, text: `Referencias vigentes el ${dayLabel(date)} (fecha realizada): ${thr.references_used.map(x => `${x.indicator} ${x.unit === 'w' ? `${x.value} W` : `${pace(x.value)}/km`} (${x.method || 'método sin indicar'}, ${dayLabel(x.date)})`).join('; ')}` });
    if (thr.band) ev(E, { kind: thr.near ? 'inferencia' : 'dato', source: 'plan + series', date, text: `Banda prevista para ${thr.band.indicator}: dentro ${thr.band.inside.length} de ${thr.band.inside.length + thr.band.outside.length + thr.band.unmeasured.length} series${thr.near ? '; compatible con el objetivo' : '; no se afirma cercanía'}.` });
    if (thr.target.ambiguous && !thr.target.indicator) annex.review_criteria.push('El plan habla de «umbral» sin indicar LT1, LT2, VT1 o VT2: conviene vincular la sesión al indicador concreto.');
    if (thr.plan_references && thr.plan_references.length) annex.method.push(`Sesión movida: el plan era del ${dayLabel(plannedDate)} y se hizo el ${dayLabel(date)}. La ejecución se lee con las referencias vigentes el ${dayLabel(date)}; las del día previsto se guardan aparte.`);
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
    av.lesson = thr.applicable && (thr.intent === 'umbral' || thr.target.indicator) ? { id: 'umbrales', title: '¿Qué significan LT1 y LT2?' } : null;
    if (thr.applicable) av.details.push({ q: '¿Qué significan LT1 y LT2?', a: 'Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.' });

    // 8. Estímulo previsto frente a realizado, cumplimiento en cinco dimensiones y estado global.
    const plannedSt = plannedStimulus(workout, discipline);
    const workPower = discipline === 'ride' && act ? (num(act.raw_summary && (act.raw_summary.icu_work_watts ?? act.raw_summary.icu_average_watts ?? act.raw_summary.average_watts))) : null;
    const observedSt = observedStimulus({ discipline, planned: plannedSt, exec, thr, act, log, rpeTarget, zones: input.zones || null, refs, workPower, outcome });
    const dims = complianceDimensions({ planned: plannedSt, observed: observedSt, exec, outcome, instr, dosePlanned: planned_total(blocks) });
    const hasData = Boolean(act || log || (outcome && outcome.performed === 'none'));
    const status = workout ? statusRules({ planned: plannedSt, observed: observedSt, dims, outcome, hasData, exec }) : { code: 'blanco', rule: 'sin_criterio', why: ['Actividad libre sin objetivo.'] };
    if (outcome && outcome.performed === 'none' && status.code !== 'azul') Object.assign(status, { code: 'rojo', rule: 'incompleta', why: ['Sesión no realizada.'] });
    dims.objetivo = { state: { verde: 'ok', naranja: 'parcial', rojo: 'no', azul: 'adaptado', blanco: 'desconocido' }[status.code], text: STATUS[status.code].label };
    const story = sessionStory({ planned: plannedSt, observed: observedSt, dims, status, exec, outcome, workout, discipline, thr, act });
    av.status = { code: status.code, emoji: STATUS[status.code].emoji, label: STATUS[status.code].label };
    av.questions = [
      { id: 'queriamos', q: '¿Qué queríamos trabajar hoy?', a: story.queriamos },
      { id: 'trabajado', q: '¿Qué hemos trabajado realmente?', a: story.trabajado },
      { id: 'conseguido', q: '¿Hemos conseguido el objetivo?', a: story.conseguido },
      { id: 'aprender', q: '¿Qué puedo aprender de este entrenamiento?', a: story.aprender },
    ];
    av.stimulus = { planned: plannedSt.main ? { id: plannedSt.main, name: stimName(plannedSt.main) } : null, observed: observedSt.main ? { id: observedSt.main, name: stimName(observedSt.main) } : null };
    if (plannedSt.main && CAT[plannedSt.main]) av.details.unshift({ q: `¿Para qué sirve ${CAT[plannedSt.main].athlete.toLowerCase()}?`, a: `${CAT[plannedSt.main].purpose} Con semanas de trabajo parecido suele traer: ${CAT[plannedSt.main].adaptations.join('; ').toLowerCase()}. Una sola sesión no lo consigue por sí misma.` });
    av.pill = pickPill(pillCandidates({ planned: plannedSt, observed: observedSt, status, discipline, outcome }), input.learning || {});
    av.idea = story.aprender;
    if (discipline !== 'strength' && discipline !== 'football' && plannedSt.main) av.lesson = av.pill ? { id: av.pill.id, title: av.pill.title } : av.lesson;
    annex.stimulus = { planned: { ...plannedSt, technical: plannedSt.main && CAT[plannedSt.main] ? CAT[plannedSt.main].technical : null }, observed: { ...observedSt, technical: observedSt.main && CAT[observedSt.main] ? CAT[observedSt.main].technical : null }, match: plannedSt.main && observedSt.main ? (plannedSt.main === observedSt.main ? 'coincide' : 'distinto') : 'sin_determinar' };
    annex.compliance = { dimensions: dims, status: status.code, rule: status.rule, why: status.why, criteria_version: CRIT.version || null, validated: CRIT.validated === true };
    if (observedSt.conflicts.length) annex.conflicts.push(...observedSt.conflicts);
    annex.review_criteria.push('Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).');
    if (previous && previous.conditions && act) {
      const cur = { temp_c: num(act.raw_summary && (act.raw_summary.average_temp ?? act.raw_summary.icu_average_temp)), elevation_m: num(act.elevation_gain_m ?? (act.raw_summary && act.raw_summary.total_elevation_gain)), surface: (act.raw_summary && act.raw_summary.surface) || null };
      const diffs = [];
      if (cur.temp_c !== null && num(previous.conditions.temp_c) !== null && Math.abs(cur.temp_c - num(previous.conditions.temp_c)) >= 5) diffs.push(`temperatura ${Math.round(num(previous.conditions.temp_c))} °C frente a ${Math.round(cur.temp_c)} °C`);
      if (cur.elevation_m !== null && num(previous.conditions.elevation_m) !== null && Math.abs(cur.elevation_m - num(previous.conditions.elevation_m)) >= 50) diffs.push(`desnivel ${Math.round(num(previous.conditions.elevation_m))} m frente a ${Math.round(cur.elevation_m)} m`);
      if (cur.surface && previous.conditions.surface && cur.surface !== previous.conditions.surface) diffs.push(`superficie ${previous.conditions.surface} frente a ${cur.surface}`);
      if (diffs.length) { const qw = av.questions.find(x => x.id === 'trabajado'); qw.a += ` Frente a la sesión del ${dayLabel(previous.date)} parece mejor, pero las condiciones fueron distintas (${diffs.join('; ')}): no es una mejora comprobada.`; const sec = av.sections.find(x => x.id === 'cambio'); sec.text = `Frente a la sesión equivalente del ${dayLabel(previous.date)}: ${previous.text} Pero las condiciones fueron distintas (${diffs.join('; ')}): la comparación no es directa y no indica una mejora. Una sola sesión no demuestra una adaptación.`; annex.method.push(`Comparación con condiciones distintas: ${diffs.join('; ')}.`); }
    }
    annex.method.push(`Bloques: ${blocks && blocks.segmentation ? blocks.segmentation : 'sin segmentación'}; rango inclusivo; sin serie temporal no se calculan minutos en zona.`);
    annex.method.push('Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.');
    annex.review_criteria.push('Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.');
    if (thr.applicable && !thr.references_used.length) annex.review_criteria.push('Sin referencia individual: valorar si conviene revisar pruebas previas o proponer un protocolo.');
    r.metrics = { execution: exec, outcome, instruction: instr, coverage: null };
    r.sources = { workout: workout ? { id: workout.id, updated_at: workout.updated_at || null, title: workout.title, blocks: workout.blocks || null } : null, activities: activities.map(a => ({ id: a.intervals_activity_id || a.id, duration_sec: a.duration_sec, distance_m: a.distance_m, avg_hr: a.avg_hr })), log: log ? { status: log.status, rpe: log.rpe, minutes: log.actual_duration_min, pain: log.pain, pain_area: log.pain_area || null, feeling: log.feeling, comment: log.comment || null } : null, reflection: reflection ? { legs_load: reflection.legs_load, strength_focus: reflection.strength_focus ?? null, plan_variant: reflection.plan_variant, instruction_followed: reflection.instruction_followed ?? null, planned_reps: reflection.planned_reps, done_reps: reflection.done_reps, dose_pct: reflection.dose_pct ?? null } : null, dates: r.dates, refs: thr.references_used, blocks: work.map(b => [b.duration_seconds, b.pace_sec_per_km]) };
    r.source_fingerprint = fingerprint(r.sources);
    r.generation_status = r.missing.length ? 'parcial' : 'completo';
    return r;
  }
  function planned_total(blocks) { const w = (blocks && blocks.blocks || []).filter(b => b.kind === 'work' && b.planned_duration_seconds); return w.length ? w.reduce((s, b) => s + b.planned_duration_seconds, 0) : null; }
  const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
  const FEELING = { muy_bien: 'Muy bien', bien: 'Bien', normal: 'Normal', regular: 'Regular', mal: 'Mal' };

  // ---------- «¿Qué hemos trabajado?» (semana y mes) ----------
  // Cada sesión cuenta una vez, por su estímulo principal; los secundarios se listan aparte y no se suman. Se
  // distinguen: número de sesiones, duración de las sesiones (no es tiempo en zona), tiempo medido en zona (solo si
  // hay registro continuo) y estímulo probable (solo si hay un informe de sesión con evidencia).
  const WORK_GROUPS = [
    ['suave', 'Base y recuperación', ['recuperacion_activa', 'base_aerobica', 'bici_resistencia', 'futbol_recuperacion', 'trail_marcha_pendiente', 'descarga']],
    ['lt1', 'Hacia tu primer umbral (LT1)', ['lt1']],
    ['entre', 'Entre umbrales y tempo', ['entre_umbrales', 'tempo', 'bici_tempo']],
    ['lt2', 'Hacia tu segundo umbral (LT2)', ['lt2', 'bici_umbral', 'bici_sweet_spot']],
    ['vo2', 'VO₂máx', ['vo2max', 'bici_potencia_aerobica', 'trail_potencia_subida']],
    ['anaerobico', 'Anaeróbico', ['capacidad_anaerobica', 'potencia_anaerobica', 'bici_anaerobica', 'futbol_rsa']],
    ['fuerza', 'Fuerza', ['fuerza_general', 'fuerza_maxima', 'fuerza_resistencia', 'fuerza_explosiva', 'potencia', 'pliometria', 'estabilidad_control_motor', 'preventivo_estructural']],
    ['neuromuscular', 'Velocidad y neuromuscular', ['velocidad_neuromuscular', 'economia_carrera', 'futbol_aceleracion', 'futbol_velocidad_maxima']],
    ['especifico', 'Específico de tu deporte', ['durabilidad', 'trail_resistencia_subida', 'trail_fuerza_subida', 'trail_excentrica_bajada', 'trail_tecnica_subida', 'trail_tecnica_bajada', 'trail_durabilidad', 'bici_cadencia', 'bici_fuerza_especifica', 'futbol_frenada', 'futbol_cambios_direccion', 'futbol_agilidad_reactiva', 'futbol_resistencia_intermitente', 'futbol_fuerza_potencia']],
  ];
  const groupOf = id => (WORK_GROUPS.find(g => g[2].includes(id)) || ['otro', 'Otras sesiones'])[0];
  const GROUP_LABEL = Object.fromEntries([...WORK_GROUPS.map(g => [g[0], g[1]]), ['otro', 'Otras sesiones']]);
  // items: [{ workout, outcome, session_report: { stimulus, status } | null }], zone_minutes: { dominio: min } | null
  function workedSummary({ workouts = [], today, reflections = {}, session_reports = {}, zone_minutes = null, discipline = null, deload = null }) {
    const groups = {};
    const deviations = [];
    const secondary = {};
    let probable = 0, sessions = 0;
    for (const w of workouts) {
      if (Movil.isRestWorkout(w)) continue;
      const d = disciplineOf(w.sport, w.title);
      if (discipline && d !== discipline && !(discipline === 'run' && d === 'strength')) continue;
      const p = plannedStimulus(w, d);
      const o = Movil.sessionOutcome(w, { today, reflection: reflections[w.id] || null });
      const g = groupOf(p.main);
      const G = groups[g] || (groups[g] = { group: g, label: GROUP_LABEL[g], planned: 0, done: 0, minutes: 0, probable: {} });
      G.planned += 1; sessions += 1;
      const done = ['completed', 'adapted', 'partial', 'interrupted'].includes(o.status);
      if (done) {
        G.done += 1;
        const min = w.actual && num(w.actual.duration_min) !== null ? num(w.actual.duration_min) : w.manual_log && num(w.manual_log.actual_duration_min);
        if (min !== null && min !== undefined) G.minutes += Math.round(min);
      }
      for (const s2 of p.secondary) secondary[s2] = (secondary[s2] || 0) + (done ? 1 : 0);
      const sr = session_reports[w.id];
      if (sr && sr.stimulus && sr.stimulus.observed) {
        probable += 1;
        const om = sr.stimulus.observed.main;
        if (om) G.probable[om] = (G.probable[om] || 0) + 1;
        if (om && p.main && om !== p.main) deviations.push({ workout_id: w.id, date: iso(w.workout_date), title: w.title, planned: p.main, observed: om, text: `${cap(new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso(w.workout_date)}T12:00:00Z`)))}: ${w.title || 'la sesión'} buscaba ${stimName(p.main).toLowerCase()} y se pareció más a ${stimName(om).toLowerCase()}.` });
        else if (p.main && sr.stimulus.observed.intensity === 'superior') deviations.push({ workout_id: w.id, date: iso(w.workout_date), title: w.title, planned: p.main, observed: null, text: `${cap(new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso(w.workout_date)}T12:00:00Z`)))}: ${w.title || 'la sesión'} fue más intensa de lo previsto.` });
      } else if (!done && ['skipped'].includes(o.status)) deviations.push({ workout_id: w.id, date: iso(w.workout_date), title: w.title, planned: p.main, observed: null, text: `${w.title || 'Una sesión'} no se hizo.` });
    }
    const order = WORK_GROUPS.map(g => g[0]).concat('otro');
    const rows = order.filter(k => groups[k]).map(k => { const G = groups[k]; return { label: G.label, value: `${G.done} de ${G.planned} ${G.planned === 1 ? 'sesión' : 'sesiones'}`, note: G.minutes ? `${minutes(G.minutes * 60)} de sesión (no es tiempo en zona)` : null, group: k, planned: G.planned, done: G.done, minutes: G.minutes }; });
    const sec = Object.entries(secondary).filter(([, n]) => n).map(([id, n]) => ({ label: `Además: ${stimName(id).toLowerCase()}`, value: `${n} ${n === 1 ? 'vez' : 'veces'}`, note: 'Dentro de sesiones ya contadas arriba' }));
    const ZN = { rec: 'Recuperación', aer: 'Aeróbico', tempo: 'Tempo', thr: 'Umbral', vo2: 'VO₂máx', speed: 'Velocidad' };
    const zrows = zone_minutes ? Object.entries(zone_minutes).filter(([, v]) => num(v)).map(([k, v]) => ({ label: `${ZN[k] || k} (medido)`, value: `${Math.round(num(v))} min` })) : [];
    const texts = [];
    if (deload) texts.push(deload.text);
    texts.push(probable ? `El estímulo probable está analizado en ${probable} de ${sessions} sesiones; el resto se cuenta por lo que estaba previsto.` : 'Cada sesión se cuenta por lo que estaba previsto: todavía no hay análisis de estímulo de estas sesiones.');
    texts.push(zrows.length ? 'El tiempo medido por zonas viene del registro continuo del reloj.' : 'Sin registro continuo no mostramos minutos en cada zona: la duración de una sesión no es tiempo en zona.');
    return { rows: [...rows, ...sec, ...zrows], deviations, text: texts.join(' '), sessions, probable, groups, deload: deload || null };
  }
  function deloadInfo(week, previous) {
    const t = norm(`${week.week_type || ''} ${week.phase || ''} ${week.name || ''}`);
    if (!/descarga|deload|recupera/.test(t)) return null;
    const cur = (week.workouts || []).reduce((s2, w) => s2 + (w.actual && num(w.actual.duration_min) !== null ? num(w.actual.duration_min) : w.manual_log && num(w.manual_log.actual_duration_min) || 0), 0);
    const prev = previous && num(previous.minutes);
    const pct = prev ? Math.round((1 - cur / prev) * 100) : null;
    const planned = num(week.planned_load_change_pct);
    // Tolerancia de trabajo (configurable en CRITERIA.deload_tolerance_pts, pendiente de validación): ±10 puntos.
    const tol = CRIT.deload_tolerance_pts ?? 10;
    const ok = pct !== null && planned !== null ? Math.abs(pct - Math.abs(planned)) <= tol : null;
    const text = pct === null ? 'Semana de descarga: menos carga para asimilar el trabajo anterior.' : `Semana de descarga: ${Math.round(cur)} min frente a ${Math.round(prev)} la semana anterior (${pct} % menos${planned !== null ? `; previsto ${Math.abs(planned)} % menos` : ''}). Bajar la carga a propósito ayuda a asimilar el trabajo, no es perder forma.`;
    return { minutes: Math.round(cur), previous_minutes: prev, reduction_pct: pct, planned_pct: planned, done_as_planned: ok, text };
  }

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
    const deload = deloadInfo(week, input.previous_week || null);
    const wk = workedSummary({ workouts: week.workouts || [], today, reflections, session_reports: input.session_reports || {}, zone_minutes: input.zone_minutes || null, deload });
    av.worked = { title: '¿Qué hemos trabajado?', rows: wk.rows, deviations: wk.deviations.map(x => x.text), text: wk.text };
    av.sections.push({ id: 'trabajado_periodo', title: '¿Qué hemos trabajado?', rows: [...wk.rows, ...wk.deviations.map(x => ({ label: 'Diferencia con el plan', value: '', note: x.text }))], text: wk.text });
    if (deload) {
      av.kicker = 'Semana de descarga';
      if (deload.done_as_planned) av.status = { code: 'verde', emoji: STATUS.verde.emoji, label: 'Descarga bien hecha' };
      av.pill = pickPill(['por-que-descarga'], input.learning || {});
      r.coach_annex.method.push(`Descarga: ${deload.text}`);
    }
    av.sections.push({ id: 'hecho', title: 'Qué hiciste', rows: [...rows, { label: 'Tiempo total registrado', value: minutes(totalMin * 60) || '0 min' }] });
    av.sections.push({ id: 'deporte', title: 'Por deporte', rows: bal.sports.map(b => ({ label: DISCIPLINE_LABEL[b.discipline], value: `${b.minutes} min`, note: [b.km ? `${b.km} km` : null, b.elevation_m ? `${b.elevation_m} m+` : null, b.load !== null ? `carga ${b.load} (${b.load_coverage} con dato)` : 'sin dato de carga'].filter(Boolean).join(' · ') })).concat(bal.walk_min ? [{ label: 'Andando / corriendo', value: `${bal.walk_min} / ${bal.run_min} min` }] : []) });
    // Señal de tolerancia: una coincidencia aislada es solo una observación.
    const heavyLegs = (week.workouts || []).filter(w => reflections[w.id] && num(reflections[w.id].legs_load) >= 4);
    const highRpe = (week.workouts || []).filter(w => w.manual_log && num(w.manual_log.rpe) !== null && Movil.sessionFacts(w).rpe_target && num(w.manual_log.rpe) > Math.max(...String(Movil.sessionFacts(w).rpe_target).split(/[–-]/).map(Number).filter(Number.isFinite)));
    const learn = highRpe.length ? `El ${highRpe.map(w => new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso(w.workout_date)}T12:00:00Z`))).join(' y el ')} valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión.`
      : heavyLegs.length ? `Anotaste las piernas cargadas después de ${heavyLegs.map(w => w.title).join(' y ')}. Si se repite, tu entrenador lo tendrá en cuenta.` : 'Sin señales que destacar esta semana.';
    av.idea = deload && deload.done_as_planned && /^Sin señales/.test(learn) ? 'Bajar la carga a propósito es parte del plan: el cuerpo asimila el trabajo de las semanas anteriores.' : learn;
    av.sections.push({ id: 'aprendimos', title: 'Lo que aprendimos', text: learn, learn: true });
    av.details.push({ q: '¿Qué toca ahora?', a: next_week_published ? 'La siguiente semana ya está publicada. La tienes en Semana.' : 'La siguiente semana está pendiente de publicar. Podrás verla en Semana cuando tu entrenador la publique.' });
    if (c.unconfirmed) { r.coach_annex.pending_data.push(`${c.unconfirmed} sesión(es) por confirmar`); av.pending.push({ kind: 'confirmar', text: `${c.unconfirmed === 1 ? 'Una sesión' : `${c.unconfirmed} sesiones`} por confirmar` }); }
    r.coach_annex.method.push('Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.');
    r.coach_annex.method.push(`Cobertura de carga: ${bal.load_coverage || 'sin actividades'}.`);
    r.metrics = { balance: bal };
    r.coach_annex.worked = wk;
    r.sources = { worked: wk.rows.map(x => [x.label, x.value]).concat(wk.deviations.map(x => [x.workout_id, x.observed])), workouts: (week.workouts || []).map(w => [w.id, w.execution_status, w.manual_log && w.manual_log.rpe, w.actual && w.actual.duration_min]), unplanned: unplanned.map(a => a.intervals_activity_id || a.id), reflections: Object.keys(reflections).sort().map(k => [k, reflections[k] && reflections[k].legs_load, reflections[k] && reflections[k].plan_variant]), next_week_published };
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
    // Diferencia con el signo propio de cada unidad: ritmo en s/km (más rápido/más lento), potencia en W (más/menos).
    const gainText = c => (c.comparison.delta === 0 ? (c.current.unit === 'w' ? 'Misma potencia' : 'Mismo ritmo') : c.current.unit === 'w' ? `${Math.abs(c.comparison.delta)} W ${c.comparison.delta > 0 ? 'más' : 'menos'}` : `${Math.abs(c.comparison.delta)} s/km ${c.comparison.delta > 0 ? 'más rápido' : 'más lento'}`);
    const short = c => INDICATORS[c.indicator].short;
    const names = list => list.map(short).join(' y ');
    const discLabel = DISCIPLINE_LABEL[discipline];
    // La cabecera se construye a partir de cada tarjeta, en este orden de prioridad.
    const by = st => cards.filter(c => c.state === st);
    const firsts = by('punto_de_partida'), lastCmp = by('ultima_comparacion'), notCmp = by('no_comparable'), none = cards.filter(c => ['sin_nueva_evaluacion', 'sin_datos'].includes(c.state));
    const rest = [];
    for (const c of firsts) rest.push(`${short(c)}: primera medición el ${dayLabel(c.current.effective_date)}, punto de partida.`);
    for (const c of lastCmp) rest.push(`${short(c)}: comparación con la prueba del ${dayLabel(c.previous.effective_date)} (${c.interval_days} días), no mensual.`);
    for (const c of notCmp) rest.push(`${short(c)}: nueva medición, sin comparación posible.`);
    for (const c of none) rest.push(c.last_reference ? `${short(c)} sigue con la referencia del ${dayLabel(c.last_reference.effective_date)}.` : `Todavía no hay medición de ${short(c)}.`);
    if (compared.length) {
      const first = compared[0].current;
      const method = first.method ? first.method.toLowerCase() : 'prueba';
      const allUp = compared.every(c => c.comparison.delta > 0), allSame = compared.every(c => c.comparison.delta === 0);
      av.headline = allUp ? (first.unit === 'w' ? `Más potencia en ${names(compared)}` : `Más rápido en ${compared.length === 2 && compared.every(c => ['LT1', 'LT2'].includes(c.indicator)) ? 'ambos umbrales' : names(compared)}`) : allSame ? `Sin cambios en ${names(compared)}` : 'Cambios en tus referencias';
      av.summary = [`Comparamos las pruebas del ${dayLabel(compared[0].previous.effective_date)} y del ${dayLabel(first.effective_date)}, realizadas con el mismo protocolo.`, ...rest].join(' ');
      av.facts = compared.slice(0, 2).map(c => [c.comparison.delta === 0 ? '=' : c.current.unit === 'w' ? `${c.comparison.delta > 0 ? '+' : '−'}${Math.abs(c.comparison.delta)} W` : `${Math.abs(c.comparison.delta)} s/km`, c.comparison.delta === 0 ? `igual en ${short(c)}` : `${c.current.unit === 'w' ? (c.comparison.delta > 0 ? 'más en' : 'menos en') : c.comparison.delta > 0 ? 'más rápido en' : 'más lento en'} ${short(c)}`]);
      av.kicker = `${discLabel} · Evaluación de ${method}`;
    } else if (lastCmp.length) {
      const c = lastCmp[0];
      av.headline = `Cambio desde tu prueba de ${MONTHS[Number(iso(c.previous.effective_date).slice(5, 7)) - 1]}`;
      av.summary = rest.join(' ');
      av.facts = lastCmp.slice(0, 2).map(x => [gainText(x), `${short(x)} · ${x.interval_days} días`]);
      av.kicker = `${discLabel} · Comparación no mensual`;
    } else if (firsts.length) {
      av.headline = `Primera prueba de ${names(firsts)}`;
      av.summary = [`La prueba del ${dayLabel(firsts[0].current.effective_date)} es tu punto de partida. Con la próxima, hecha con el mismo protocolo, podremos comparar.`, ...rest.filter(t => !/punto de partida/.test(t))].join(' ');
      av.facts = firsts.slice(0, 2).map(x => [unit(x.current), `${short(x)} · ${dayLabel(x.current.effective_date)}`]);
      av.kicker = `${discLabel} · Primera medición`;
    } else if (notCmp.length) {
      av.headline = `Nueva prueba de ${names(notCmp)}`;
      av.summary = [`No se puede restar a la anterior: ${notCmp[0].note}`, ...rest.filter(t => !/sin comparación posible/.test(t))].join(' ');
      av.facts = notCmp.slice(0, 2).map(x => [unit(x.current), `${short(x)} · ${dayLabel(x.current.effective_date)}`]);
      av.kicker = `${discLabel} · Comparación imposible`;
    } else {
      const last = cards.map(c => c.last_reference).filter(Boolean).sort((a, b) => iso(b.effective_date).localeCompare(iso(a.effective_date)));
      av.headline = last.length ? `Tu último test fue en ${MONTHS[Number(iso(last[0].effective_date).slice(5, 7)) - 1]}` : 'Todavía no hay una prueba de umbrales';
      av.summary = last.length ? (eff.comparable ? 'Este mes tenemos rodajes comparables. Falta una segunda prueba para saber si tus umbrales han cambiado.' : 'Sin nueva evaluación este mes. Tus referencias siguen siendo las de la última prueba.') : 'Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo.';
      av.facts = cards.filter(c => c.last_reference).slice(0, 2).map(c => [unit(c.last_reference), `${short(c)} · ${dayLabel(c.last_reference.effective_date)}`]);
      av.kicker = `${discLabel} · Sin nueva evaluación`;
    }
    av.sections.push({ id: 'sabemos', title: 'Qué sabemos y qué no', text: [
      compared.length ? `Hay dos mediciones comparables de ${names(compared)}.` : 'No hay dos mediciones comparables del mismo mes seguido.',
      ...rest,
      cards.some(c => c.pending.length) ? `Hay ${cards.reduce((n, c) => n + c.pending.length, 0)} medición(es) pendientes de que tu entrenador las revise: todavía no cuentan como referencia.` : null,
    ].filter(Boolean).join(' ') });
    for (const c of cards) {
      if (c.state === 'comparado' || c.state === 'ultima_comparacion') {
        ev(E, { kind: 'dato', source: c.current.source || 'prueba', date: iso(c.current.effective_date), text: `${c.indicator} ${unit(c.previous)} (${dayLabel(c.previous.effective_date)}) → ${unit(c.current)} (${dayLabel(c.current.effective_date)})`, method: c.current.method, protocol: c.current.protocol });
        const d = c.comparison.delta, w = c.current.unit === 'w';
        av.sections.push({ id: `card-${c.indicator}`, kind: 'change', state: c.state, title: INDICATORS[c.indicator].label, from: w ? `${Math.round(num(c.previous.value))}` : pace(c.previous.value), to: unit(c.current), tag: num(c.previous.hr_ppm) && num(c.current.hr_ppm) ? `${c.previous.hr_ppm} → ${c.current.hr_ppm} ppm` : gainText(c),
          text: `${d > 0 ? `En la segunda prueba alcanzaste ${short(c)} ${w ? 'con más potencia' : 'a un ritmo más rápido'}` : d < 0 ? `En la segunda prueba ${short(c)} salió ${w ? 'con menos potencia' : 'a un ritmo más lento'}` : `${short(c)} salió ${w ? 'con la misma potencia' : 'al mismo ritmo'}`}${c.comparison.hr_change_ppm === 0 ? '. El pulso en ese punto fue el mismo.' : c.comparison.hr_change_ppm !== null ? ` con un pulso ${Math.abs(c.comparison.hr_change_ppm) <= 2 ? 'parecido' : c.comparison.hr_change_ppm > 0 ? 'más alto' : 'más bajo'}.` : '.'}${c.state === 'ultima_comparacion' ? ` ${c.note}` : ''}`, dates: [iso(c.previous.effective_date), iso(c.current.effective_date)] });
      } else if (c.state === 'no_comparable') {
        ev(E, { kind: 'dato', source: c.current.source || 'prueba', date: iso(c.current.effective_date), text: `${c.indicator} ${unit(c.previous)} (${dayLabel(c.previous.effective_date)}) y ${unit(c.current)} (${dayLabel(c.current.effective_date)}) por separado: ${c.note}` });
        av.sections.push({ id: `card-${c.indicator}`, kind: 'reference', state: c.state, title: INDICATORS[c.indicator].label, to: unit(c.current), tag: 'Sin comparación',
          text: `${dayLabel(c.previous.effective_date)}: ${unit(c.previous)}${c.previous.protocol ? ` (${c.previous.protocol})` : ''}. ${dayLabel(c.current.effective_date)}: ${unit(c.current)}${c.current.protocol ? ` (${c.current.protocol})` : ''}. ${c.note} Falta confirmar que se midieron igual.` });
      } else {
        const o = c.current || c.last_reference;
        av.sections.push({ id: `card-${c.indicator}`, kind: 'reference', title: INDICATORS[c.indicator].label, to: o ? unit(o) : '—', tag: o ? dayLabelYear(o.effective_date) : 'Sin dato', text: c.state === 'sin_nueva_evaluacion' ? `${o.method ? `Medido con ${o.method.toLowerCase()}. ` : ''}Sin nueva evaluación este mes.` : c.note, state: c.state });
        if (!o) missing(r.missing, c.indicator, 'Sin ninguna medición registrada.');
      }
      if (c.pending.length) r.coach_annex.pending_data.push(`${short(c)}: ${c.pending.length} medición(es) pendientes de aceptar.`);
      if (c.invalid.length) r.coach_annex.method.push(`${short(c)}: ${c.invalid.length} medición(es) marcadas como no válidas, descartadas.`);
    }
    // Eficiencia a pulso constante: su propia serie y método; no mide LT1.
    if (eff.current) {
      av.sections.push({ id: 'eficiencia', kind: 'change', title: `Ritmo a ${eff.current.ref_hr} ppm`, from: eff.previous && eff.comparable ? pace(eff.previous.pace_s_km) : null, to: `${pace(eff.current.pace_s_km)}/km`,
        tag: eff.comparable ? (Math.round(eff.gain_s_km) === 0 ? 'Sin cambio' : `${Math.abs(Math.round(eff.gain_s_km))} s/km ${eff.gain_s_km > 0 ? 'más rápido' : 'más lento'}`) : eff.reason === 'sin_evidencia_nueva' ? 'Sin datos nuevos' : 'Sin comparación',
        text: eff.comparable ? `Comparación de rodajes similares de ${MONTHS[Number(prevMonth(month).slice(5, 7)) - 1]} y ${MONTHS[Number(month.slice(5, 7)) - 1]} (${eff.new_runs} rodaje${eff.new_runs === 1 ? '' : 's'} nuevo${eff.new_runs === 1 ? '' : 's'}${eff.overlap_runs ? `, ${eff.overlap_runs} compartido${eff.overlap_runs === 1 ? '' : 's'} con el cierre anterior` : ''}). ${eff.gain_s_km > 0 ? 'Es una señal favorable de eficiencia a ese pulso.' : 'No muestra una mejora de eficiencia a ese pulso.'} Por sí sola no indica dónde está tu primer umbral.`
          : eff.reason === 'pulso_de_referencia_distinto' ? 'El pulso de referencia cambió: no es el mismo esfuerzo y no se comparan.'
          : eff.reason === 'sin_evidencia_nueva' ? `Este mes no entró ningún rodaje nuevo comparable. La última cifra es la del ${dayLabel(eff.previous.date)}; falta información para saber si ha cambiado.`
          : eff.reason === 'cobertura_desconocida' ? 'No sabemos qué rodajes entran en cada cierre: no se presenta como comparación.'
          : 'Todavía no hay un mes anterior comparable.' });
      ev(E, { kind: 'inferencia', source: 'form-metrics (ritmo a pulso fijo)', date: iso(eff.current.date), text: `Ritmo a ${eff.current.ref_hr} ppm: ${pace(eff.current.pace_s_km)}/km${eff.comparable ? ` (antes ${pace(eff.previous.pace_s_km)}/km)` : ''}` });
    } else missing(r.missing, 'eficiencia', 'Sin rodajes válidos con pulso este mes.');
    if (est.current) {
      av.details.push({ q: '¿Y el ritmo umbral estimado?', a: est.reason === 'sin_evidencia_nueva' ? `El modelo de carrera no recibió carreras nuevas este mes: sigue en ${pace(est.current.pace_s_km)} min/km, la cifra del ${dayLabel(est.previous.date)}. No es una evaluación nueva.` : est.comparable
        ? `${Math.round(est.gain_s_km) === 0 ? `El modelo de carrera se mantuvo en ${pace(est.current.pace_s_km)} min/km en los dos cierres mensuales. Es` : `El modelo de carrera pasó de ${pace(est.previous.pace_s_km)} a ${pace(est.current.pace_s_km)} min/km en los dos cierres mensuales. Esa diferencia de ${Math.abs(Math.round(est.gain_s_km))} s/km es`} una estimación de rendimiento. Se guarda aparte de las mediciones de lactato.${est.overlapping_windows ? ` Las dos ventanas se solapan y comparten ${est.overlap_runs} sesiones: no son dos pruebas independientes.` : ''}`
        : `El modelo de carrera estima ${pace(est.current.pace_s_km)} min/km al cierre del mes. Es una estimación de rendimiento, no una medición de lactato.` });
      ev(E, { kind: 'inferencia', source: 'form-metrics.threshold.estimate', date: iso(est.current.date), text: `Ritmo umbral estimado ${pace(est.current.pace_s_km)}/km (ventana ${dayLabel(est.current.window_from)}–${dayLabel(est.current.window_to)}, ${(est.current.runs || []).length} carreras)` });
    }
    av.details.push({ q: '¿Cuánta confianza merece el cambio?', a: compared.length ? 'Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador.' : 'Sin dos pruebas comparables no hay cambio que valorar. Los informes nunca cambian tus zonas por sí solos.' });
    av.details.push({ q: '¿Qué significan LT1 y LT2?', a: 'Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.' });
    av.history = { available: [3, 6, 12], indicators, series: [...indicators, 'EFFICIENCY_HR', 'THRESHOLD_ESTIMATE'], discipline };
    r.coach_annex.method.push('Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.');
    r.coach_annex.method.push('La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.');
    if (!compared.length) r.coach_annex.review_criteria.push('Sin evaluación nueva: valorar revisar pruebas previas, aprovechar un rodaje comparable o proponer un protocolo. No se programan tests máximos automáticamente.');
    r.coach_annex.review_criteria.push('Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.');
    if (activities_in_month !== null) r.coach_annex.method.push(`Actividades del mes usadas: ${activities_in_month}.`);
    // «¿Qué hemos trabajado?» del mes: sesiones publicadas de esta disciplina (en carrera, también la fuerza).
    let wkM = null;
    if (Array.isArray(input.workouts)) {
      wkM = workedSummary({ workouts: input.workouts, today: input.today || String(input.cutoff || '').slice(0, 10), reflections: input.reflections || {}, session_reports: input.session_reports || {}, zone_minutes: input.zone_minutes || null, discipline });
      av.worked = { title: '¿Qué hemos trabajado?', rows: wkM.rows, deviations: wkM.deviations.map(x => x.text), text: wkM.text };
      av.sections.push({ id: 'trabajado_periodo', title: '¿Qué hemos trabajado?', rows: [...wkM.rows, ...wkM.deviations.map(x => ({ label: 'Diferencia con el plan', value: '', note: x.text }))], text: wkM.text });
      r.coach_annex.worked = wkM;
    }
    r.sources = { worked: wkM ? wkM.rows.map(x => [x.label, x.value]).concat(wkM.deviations.map(x => [x.workout_id, x.observed])) : null, acts: input.activity_ids || null, obs: obs.filter(o => o.discipline === discipline).map(o => [o.id, o.indicator, o.value, o.effective_date, o.status, o.quality || 'valida', o.method || null, o.protocol || null]), eff: [eff.current && eff.current.pace_s_km, eff.previous && eff.previous.pace_s_km], est: [est.current && est.current.pace_s_km, est.previous && est.previous.pace_s_km] };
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
  const ATHLETE_FIELDS = ['headline', 'summary', 'facts', 'idea', 'sections', 'details', 'lesson', 'kicker', 'history', 'share', 'status', 'questions', 'pill', 'stimulus', 'worked'];
  function athleteView(report, edits = null, meta = {}) {
    const v = report && report.athlete_view ? report.athlete_view : {};
    const out = {};
    for (const k of ATHLETE_FIELDS) if (v[k] !== undefined) out[k] = JSON.parse(JSON.stringify(v[k]));
    if (edits) for (const k of ['headline', 'summary', 'idea']) if (typeof edits[k] === 'string' && edits[k].trim()) out[k] = edits[k].trim();
    return { id: meta.id || null, key: report.key, type: report.type, discipline: report.discipline, period: report.period, revision: meta.revision || null, published_at: meta.published_at || null, algorithm_version: report.algorithm_version, ...out };
  }
  // Textos que ve el atleta: lo que se compara con los cálculos en las pruebas de integración.
  function athleteTexts(view) {
    const parts = [view.kicker, view.headline, view.summary, view.idea, view.status && view.status.label, ...(view.questions || []).flatMap(x => [x.q, x.a]), view.pill && view.pill.title, view.pill && view.pill.text, ...((view.worked && view.worked.rows) || []).flatMap(x => [x.label, x.value, x.note]), view.worked && view.worked.text, ...(view.facts || []).flat(), ...(view.sections || []).flatMap(s => [s.title, s.text, s.range, s.from, s.to, s.tag, ...(s.rows || []).flatMap(r => [r.label, r.value, r.note]), ...(s.reps || []).flatMap(r => [r.value, r.duration, r.hr])]), ...(view.details || []).flatMap(d => [d.q, d.a])];
    return parts.filter(x => x !== null && x !== undefined && x !== '').map(String).join('\n');
  }

  const TYPE_LABEL = { session: 'Sesión', week: 'Semana', month: 'Mes', block: 'Mesociclo', season: 'Temporada' };
  return {
    ALGORITHM_VERSION, INDICATORS, DISCIPLINE_LABEL, TYPE_LABEL, OBJECTIVE_LABEL, REASON_TEXT,
    disciplineOf, validateObservation, referenceAt, referencesAt, comparable, compareObservations,
    blockExecution, signalCoverage, instructionOutcome, planIntent, thresholdTarget, relationTo, thresholdReading, plannedStimulus, observedStimulus, complianceDimensions, statusRules, sessionStory, pickPill, pillCandidates, STATUS, FORBIDDEN_SESSION, TARGET_STIMULI, CEILING_STIMULI,
    weekBalance, workedSummary, deloadInfo, paceZoneBounds, periodIndices, activityLocalDate, monthBounds, prevMonth, monday, isClosed,
    indicatorMonth, seriesMonth, monthHistory, objectiveStatus,
    buildSessionReport, buildWeekReport, buildMonthReport, buildBlockReport, buildSeasonReport,
    athleteView, athleteTexts, reportKey, fingerprint, stableStringify, pace, minutes, dayLabel, monthLabel, addDays,
  };
});
