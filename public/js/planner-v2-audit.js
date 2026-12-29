/*
 * RunFlow Planificador V2 · Auditor (M6, entrega 1).
 *
 * Funciones puras, sin red ni escrituras, compartidas por el servidor, el Coach
 * y el Asistente. Reconstruye cada sesión desde sus bloques (no se fía del
 * título, la prioridad ni los totales ya calculados) y devuelve hallazgos con
 * un código estable. Tres severidades:
 *   bloqueo  → hay que corregir antes de guardar o publicar
 *   revision → el entrenador decide con un motivo
 *   aviso    → informa, no impide
 * La política (umbrales) está versionada: cada hallazgo dice de qué versión sale.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowPlannerV2Audit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const POLICY = Object.freeze({
    version: 'v2-piloto-2026-12-29',
    // Minutos extra admitidos sobre el máximo diario de la ficha: ninguno (P01).
    dayToleranceSec: 0,
    // Diferencia admitida entre la duración declarada y la que suman los bloques.
    declaredVsBlocksSec: 30,
    // Zona a partir de la cual un bloque principal es exigente.
    hardZone: 4,
    hardRpe: 7,
  });

  const SEVERITY = Object.freeze({ BLOCK: 'bloqueo', REVIEW: 'revision', WARN: 'aviso' });
  const RANK = { bloqueo: 3, revision: 2, aviso: 1 };

  const RULES = Object.freeze({
    S01: 'Dolor creciente, función alterada o restricción incompatible',
    P01: 'Fuera de fecha, día, tipo de actividad o máximo diario',
    P02: 'Recuperación insuficiente o sesión doble no permitida',
    D01: 'Bloques incoherentes: duración, pausas, unidades o bloque central',
    D02: 'Precisión o etiqueta que los bloques no respaldan',
    G01: 'Calendario realizado o pasado reescrito',
    Q01: 'Falta propósito de la sesión',
  });

  const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
  const toUtc = date => { const [y, m, d] = String(date).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (date, days) => new Date(toUtc(date) + days * 86400000).toISOString().slice(0, 10);
  const dayIndex = date => (new Date(toUtc(date)).getUTCDay() + 6) % 7; // 0 = lunes
  const num = value => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : 0; };
  const label = w => String((w && w.title) || 'Sesión').slice(0, 120);
  const fmtMin = sec => { const m = Math.floor(sec / 60), s = Math.round(sec % 60); return s ? `${m} min ${s} s` : `${m} min`; };

  // ---- Lectura de una sesión ------------------------------------------------

  const contentBlocks = w => (Array.isArray(w && w.blocks) ? w.blocks : []).filter(b => b && typeof b === 'object' && b.type !== 'runflow_meta');
  const metaOf = w => (Array.isArray(w && w.blocks) ? w.blocks : []).find(b => b && b.type === 'runflow_meta') || {};

  function isOptional(w) {
    return Boolean(w && (w.optional || metaOf(w).optional || /^Opcional\s*·/i.test(String(w.title || ''))));
  }

  function kindOf(w) {
    const sport = String((w && w.sport) || 'Run').toLowerCase();
    if ((w && w.is_strength) || /strength|fuerza|weight|gym/.test(sport)) return 'strength';
    if (/ride|bike|bici|cycl/.test(sport)) return 'bike';
    if (/walk|hike|paseo|camin/.test(sport)) return 'walk';
    if (/trail/.test(sport) || /^RUN-(TR|LTR|DOWN|HIKE|TRI)/.test(String(metaOf(w).library_id || ''))) return 'trail';
    return 'run';
  }

  const unitSec = unit => (String(unit || 'm') === 's' ? 1 : String(unit || 'm') === 'm' ? 60 : null);

  // Segundos de cada bloque. Convención actual de RunFlow (y del exportador a
  // Intervals): con varias repeticiones hay una pausa tras cada una, salvo que
  // el bloque diga recovery_after_last: false (n × trabajo + (n−1) × pausa).
  // null si un bloque va por distancia y no se puede saber su tiempo.
  function blockSeconds(w) {
    const out = [];
    for (const b of contentBlocks(w)) {
      if (b.type === 'warmup' || b.type === 'cooldown') { out.push(Math.round(num(b.duration_min) * 60)); continue; }
      if (b.type === 'activation') {
        const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
        out.push(Math.round(reps * (num(b.work_sec) + num(b.recovery_sec))));
        continue;
      }
      if (b.type === 'central') {
        const work = unitSec(b.work_unit), rec = unitSec(b.recovery_unit);
        if (work === null) return null;
        const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
        const pauses = reps > 1 ? (b.recovery_after_last === false ? reps - 1 : reps) : 0;
        out.push(Math.round(reps * num(b.work_value) * work + pauses * num(b.recovery_value) * (rec === null ? 60 : rec)));
        continue;
      }
      if (b.type === 'steady') {
        if (num(b.duration_min)) { out.push(Math.round(num(b.duration_min) * 60)); continue; }
        const unit = unitSec(b.work_unit);
        if (unit === null) return null;
        out.push(Math.round(num(b.work_value) * unit));
        continue;
      }
      out.push(0);
    }
    return out;
  }

  const zoneOf = target => {
    const zones = String(target || '').toUpperCase().match(/Z([1-7])/g);
    return zones ? Math.max(...zones.map(z => Number(z.slice(1)))) : 0;
  };
  const rpeOf = text => {
    const m = String(text || '').match(/rpe\s*(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*(\d+(?:[.,]\d+)?))?/i);
    return m ? Number(String(m[2] || m[1]).replace(',', '.')) : 0;
  };
  const WALK = /andar|andando|camin|walk|marcha/i;
  const DOWNHILL = /bajada|descenso|downhill|excéntric|excentric/i;
  const EASY_TITLE = /\b(suave|f[áa]cil|regenerativ|recuperaci[óo]n|easy|recovery)\b/i;

  function sessionFacts(w) {
    const kind = kindOf(w);
    const blocks = contentBlocks(w);
    const seconds = blocks.length ? blockSeconds(w) : [];
    const blocksSec = seconds === null ? null : seconds.reduce((s, v) => s + v, 0);
    const declaredSec = num(w && w.planned_duration_min) ? Math.round(num(w.planned_duration_min) * 60) : null;
    const totalSec = blocksSec || declaredSec || 0;
    let walkSec = 0;
    if (seconds && kind !== 'strength') blocks.forEach((b, i) => {
      if ((b.type === 'warmup' || b.type === 'cooldown' || b.type === 'steady') && WALK.test(`${b.target || ''} ${b.name || ''}`)) walkSec += seconds[i];
      if (b.type === 'central' && WALK.test(`${b.recovery_target || ''} ${b.name || ''}`)) {
        const reps = Math.max(1, Math.round(num(b.repetitions) || 1));
        const pauses = reps > 1 ? (b.recovery_after_last === false ? reps - 1 : reps) : 0;
        walkSec += Math.round(pauses * num(b.recovery_value) * (unitSec(b.recovery_unit) || 60));
      }
    });
    if (kind === 'walk') walkSec = totalSec;
    const impact = kind === 'run' || kind === 'trail';
    const runSec = impact ? Math.max(0, totalSec - walkSec) : 0;
    const otherSec = impact || kind === 'walk' ? 0 : totalSec;
    const main = blocks.filter(b => b.type === 'central' || b.type === 'steady');
    const hard = impact && main.some(b => zoneOf(b.target) >= POLICY.hardZone || rpeOf(b.target) >= POLICY.hardRpe || rpeOf(b.name) >= POLICY.hardRpe);
    const family = String(metaOf(w).library_id || '');
    const hardDownhill = impact && (/^RUN-DOWN/.test(family) || main.some(b => DOWNHILL.test(`${b.name || ''} ${b.target || ''}`)));
    return {
      date: String((w && w.workout_date) || ''), kind, optional: isOptional(w), title: label(w),
      totalSec, runSec, walkSec: Math.min(walkSec, totalSec), otherSec, blockSeconds: seconds, blocksSec, declaredSec,
      hard, hardDownhill, structured: blocks.length > 0, hasMain: main.length > 0,
      hasPurpose: Boolean(String((w && (w.session_objective || w.purpose || w.summary)) || '').trim()),
    };
  }

  // ---- Días de la ficha -----------------------------------------------------
  // Formato del motor (daysFromProfile): {day 0-6, minutes, types[], strength_minutes?, gym?, double?, extra?}
  const dayAllows = (day, kind, optional = false) => {
    const extra = day && day.double && day.extra && Array.isArray(day.extra.types) ? day.extra.types : [];
    const types = [...(Array.isArray(day && day.types) ? day.types : []), ...(optional && kind !== 'strength' ? extra : [])];
    if (kind === 'strength') return types.includes('strength');
    if (kind === 'run') return types.includes('run');
    if (kind === 'trail') return types.includes('trail') || types.includes('run');
    return types.includes(kind);
  };

  // ---- Auditoría de una semana ----------------------------------------------
  /**
   * @param {object} input
   *   weekStart  lunes YYYY-MM-DD
   *   workouts   sesiones propuestas para la semana
   *   days       disponibilidad en formato del motor (null = ficha sin configurar)
   *   previous   sesiones o actividades de los días anteriores ({workout_date|date, sport, blocks, hard?})
   *   saved      sesiones ya guardadas de esa semana (para G01)
   *   today      fecha local YYYY-MM-DD (para G01)
   *   restrictions { stopRunning: bool, reason: string }  (S01)
   *   policy     para pruebas; por defecto POLICY
   */
  function auditWeek(input = {}) {
    const policy = { ...POLICY, ...(input.policy || {}) };
    const findings = [];
    const add = (ruleId, severity, text, extra = {}) => findings.push({ ruleId, severity, text, policyVersion: policy.version, ...extra });
    const weekStart = input.weekStart;
    const end = isDate(weekStart) ? addDays(weekStart, 6) : null;
    const list = (Array.isArray(input.workouts) ? input.workouts : []).filter(Boolean);
    const facts = list.map(sessionFacts);
    const days = Array.isArray(input.days) && input.days.length ? input.days : null;

    // S01 · Restricción activa: nada de impacto.
    if (input.restrictions && input.restrictions.stopRunning) {
      facts.filter(f => f.kind === 'run' || f.kind === 'trail').forEach(f => add('S01', SEVERITY.BLOCK,
        `“${f.title}” (${f.date}): ${input.restrictions.reason || 'hay una restricción activa'}. No se propone carrera hasta revisarlo.`, { date: f.date, path: 'restrictions' }));
    }

    const perDay = new Map();
    facts.forEach(f => {
      if (!isDate(f.date) || !end || f.date < weekStart || f.date > end) {
        add('P01', SEVERITY.BLOCK, `“${f.title}” (${f.date || 'sin fecha'}) está fuera de la semana ${weekStart} – ${end}.`, { date: f.date, path: 'workout_date' });
        return;
      }
      if (!perDay.has(f.date)) perDay.set(f.date, []);
      perDay.get(f.date).push(f);
    });

    // D01 / D02 / Q01 por sesión.
    facts.forEach(f => {
      if (f.structured && f.blockSeconds === null) add('D01', SEVERITY.REVIEW, `“${f.title}” (${f.date}) tiene un bloque por distancia: no se puede garantizar el tiempo. Mejor por tiempo.`, { date: f.date, path: 'blocks' });
      if (f.structured && f.kind !== 'strength' && !f.hasMain) add('D01', SEVERITY.BLOCK, `“${f.title}” (${f.date}) no tiene bloque principal.`, { date: f.date, path: 'blocks' });
      if (f.blocksSec !== null && f.blocksSec > 0 && f.declaredSec !== null && Math.abs(f.blocksSec - f.declaredSec) > policy.declaredVsBlocksSec) {
        add('D01', SEVERITY.BLOCK, `“${f.title}” (${f.date}) dice ${fmtMin(f.declaredSec)} y sus bloques suman ${fmtMin(f.blocksSec)}.`,
          { date: f.date, path: 'planned_duration_min', observed: f.declaredSec, limit: f.blocksSec });
      }
      if (f.hard && EASY_TITLE.test(f.title)) add('D02', SEVERITY.REVIEW, `“${f.title}” (${f.date}) se llama suave pero sus bloques son exigentes.`, { date: f.date, path: 'title' });
      if (!f.optional && f.kind !== 'strength' && !f.hasPurpose) add('Q01', SEVERITY.WARN, `“${f.title}” (${f.date}) no explica para qué es.`, { date: f.date, path: 'session_objective' });
    });

    // P01 / P02 por día, contando también lo opcional (exposición máxima).
    if (days) perDay.forEach((items, date) => {
      const idx = dayIndex(date);
      const day = days.find(d => Number(d.day) === idx) || { day: idx, minutes: 0, types: [] };
      const name = `${DAY_NAMES[idx]} ${date}`;
      if (!(num(day.minutes) > 0) || !(day.types || []).length) {
        add('P01', SEVERITY.BLOCK, `${name}: la ficha dice que ese día no puede entrenar.`, { date, path: 'availability' });
        return;
      }
      items.forEach(f => {
        if (!dayAllows(day, f.kind, f.optional)) add('P01', SEVERITY.BLOCK, `${name}: “${f.title}” no es una actividad que la ficha admita ese día.`, { date, path: 'availability.types' });
      });
      const strength = items.filter(f => f.kind === 'strength');
      const other = items.filter(f => f.kind !== 'strength');
      const sum = arr => arr.reduce((s, f) => s + f.totalSec, 0);
      if (num(day.strength_minutes)) {
        const strengthCap = Math.round(num(day.strength_minutes) * 60) + policy.dayToleranceSec;
        if (sum(strength) > strengthCap) add('P01', SEVERITY.BLOCK, `${name}: ${fmtMin(sum(strength))} de fuerza y la ficha permite ${day.strength_minutes} min.`, { date, path: 'availability.strength_minutes', observed: sum(strength), limit: strengthCap });
        if (strength.length && other.length) {
          const extraCap = day.double && day.extra ? Math.round(num(day.extra.minutes) * 60) : 0;
          if (!day.double) add('P02', SEVERITY.BLOCK, `${name}: fuerza y otra actividad el mismo día y la ficha no permite doblar.`, { date, path: 'availability.double_session' });
          else if (other.some(f => !f.optional)) add('P02', SEVERITY.BLOCK, `${name}: al doblar solo cabe una salida regenerativa opcional.`, { date, path: 'availability.double_session' });
          else if (sum(other) > extraCap + policy.dayToleranceSec) add('P01', SEVERITY.BLOCK, `${name}: la salida extra suma ${fmtMin(sum(other))} y la ficha permite ${day.extra.minutes} min.`, { date, path: 'availability.extra_minutes', observed: sum(other), limit: extraCap });
        } else if (sum(other) > Math.round(num(day.minutes) * 60) + policy.dayToleranceSec) {
          add('P01', SEVERITY.BLOCK, `${name}: ${fmtMin(sum(other))} y la ficha permite ${day.minutes} min.`, { date, path: 'availability.max_minutes', observed: sum(other), limit: Math.round(num(day.minutes) * 60) });
        }
      } else {
        const cap = Math.round(num(day.minutes) * 60) + policy.dayToleranceSec;
        const total = sum(items);
        if (total > cap) add('P01', SEVERITY.BLOCK, `${name}: entre todo (opcionales incluidas) suma ${fmtMin(total)} y la ficha permite ${day.minutes} min.`, { date, path: 'availability.max_minutes', observed: total, limit: cap });
        const impactRequired = items.filter(f => !f.optional && (f.kind === 'run' || f.kind === 'trail'));
        if (impactRequired.length > 1) add('P02', SEVERITY.REVIEW, `${name}: dos salidas de carrera obligatorias el mismo día.`, { date, path: 'workouts' });
      }
    });

    // P02 · Dos días exigentes seguidos, también con el domingo anterior.
    const prev = (Array.isArray(input.previous) ? input.previous : []).filter(Boolean).map(p => {
      const f = sessionFacts({ ...p, workout_date: p.workout_date || p.date });
      return { ...f, hard: Boolean(p.hard) || f.hard, hardDownhill: Boolean(p.hardDownhill) || f.hardDownhill };
    });
    const hardDates = new Set([...prev, ...facts].filter(f => f.hard || f.hardDownhill).map(f => f.date));
    [...perDay.keys()].sort().forEach(date => {
      const today = (perDay.get(date) || []).some(f => f.hard || f.hardDownhill);
      const before = addDays(date, -1);
      if (today && hardDates.has(before)) add('P02', SEVERITY.BLOCK, `${before} y ${date}: dos días exigentes seguidos (cuenta lo opcional y la semana anterior).`, { date, path: 'workouts' });
    });

    // G01 · Pasado o realizado reescrito.
    if (isDate(input.today) && Array.isArray(input.saved)) {
      const saved = new Map(input.saved.filter(Boolean).map(w => [String(w.id), w]));
      const sig = w => JSON.stringify([w.workout_date, w.sport, w.title, Number(w.planned_duration_min) || 0, contentBlocks(w)]);
      const incomingIds = new Set();
      list.forEach(w => {
        const old = w.id != null ? saved.get(String(w.id)) : null;
        if (old) incomingIds.add(String(w.id));
        const date = String(w.workout_date || '');
        const touchedPast = date < input.today || (old && String(old.workout_date || '') < input.today);
        if (touchedPast && (!old || sig(old) !== sig(w))) add('G01', SEVERITY.BLOCK, `“${label(w)}” (${date}) es de un día pasado: no se cambia desde la planificación.`, { date, path: 'workout_date' });
      });
      saved.forEach((w, id) => {
        if (!incomingIds.has(id) && String(w.workout_date || '') < input.today) add('G01', SEVERITY.BLOCK, `“${label(w)}” (${w.workout_date}) es de un día pasado: no se puede quitar.`, { date: w.workout_date, path: 'workouts' });
      });
    }

    const worst = findings.reduce((m, f) => Math.max(m, RANK[f.severity] || 0), 0);
    const verdict = worst === 3 ? SEVERITY.BLOCK : worst === 2 ? SEVERITY.REVIEW : worst === 1 ? SEVERITY.WARN : 'ok';
    const required = facts.filter(f => !f.optional);
    return {
      policyVersion: policy.version, verdict, ok: worst < 3, findings,
      totals: {
        totalSec: facts.reduce((s, f) => s + f.totalSec, 0),
        requiredSec: required.reduce((s, f) => s + f.totalSec, 0),
        runSec: facts.reduce((s, f) => s + f.runSec, 0),
        walkSec: facts.reduce((s, f) => s + f.walkSec, 0),
      },
      sessions: facts,
    };
  }

  // Incidencia abierta del motor guiado (RUNFLOW_GUIDED_INCIDENTS) → restricción S01.
  // guided = running-guided-plan.js (activeIncident, initialState, STATES); se inyecta para no duplicar reglas.
  function restrictionsFromIncidents(incidents, guided) {
    const incident = guided.activeIncident(incidents || []);
    if (!incident) return null;
    const state = incident.state || guided.initialState(incident);
    if (state !== 'parado' && state !== 'sin_correr') return null;
    return { stopRunning: true, reason: `hay una incidencia abierta (${(guided.STATES[state] || {}).label || state})`, state };
  }

  // Texto corto para un error 409 o una tarjeta.
  function summary(audit, max = 3) {
    const blocks = (audit && audit.findings || []).filter(f => f.severity === SEVERITY.BLOCK);
    if (!blocks.length) return '';
    const more = blocks.length > max ? ` (y ${blocks.length - max} más)` : '';
    return `Auditor RunFlow: ${blocks.slice(0, max).map(f => `[${f.ruleId}] ${f.text}`).join(' ')}${more}`;
  }

  return { POLICY, SEVERITY, RULES, auditWeek, restrictionsFromIncidents, sessionFacts, blockSeconds, isOptional, kindOf, summary, addDays, dayIndex };
});
