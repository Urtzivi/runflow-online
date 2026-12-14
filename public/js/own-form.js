// Aptitud, fatiga y forma «según RunFlow», al lado de las de Intervals.icu.
// Misma fórmula que Intervals (aptitud = media exponencial de 42 días de la carga diaria, fatiga = de 7 días,
// forma = aptitud − fatiga), pero con la carga de RunFlow: lo que ya cuenta Intervals + lo que Intervals no ve
// (actividades apuntadas a mano en RunFlow, sesiones marcadas como hechas sin reloj, actividades que llegaron
// de Intervals con carga 0 y RunFlow estimó, y paseos estimados por pasos).
// Como el modelo es lineal, la de RunFlow = la de Intervals + el efecto de esa carga extra. Así cuadra exactamente
// con Intervals los días en que no hay nada extra y no hace falta «calentar» el cálculo con meses de historia.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowOwnForm = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RULE = { ctlDays: 42, atlDays: 7, historyDays: 150, fresh: 5, loaded: -10 };

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  function addDays(iso, days) {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
  function mondayOf(iso) {
    const d = new Date(`${iso}T12:00:00Z`);
    return addDays(iso, -((d.getUTCDay() + 6) % 7));
  }
  const r1 = v => (v === null ? null : Math.round(v * 10) / 10);

  // Estado de la forma con los mismos cortes que usa Intervals (zona gris entre −10 y +5).
  function formState(tsb) {
    if (tsb === null || tsb === undefined) return null;
    return tsb > RULE.fresh ? 'fresco' : tsb < RULE.loaded ? 'cargado' : 'normal';
  }
  // Chequeo diario del atleta (recuperación 1-5) al mismo lenguaje: 1-2 cargado, 3 normal, 4-5 fresco.
  function feelState(avg) {
    if (avg === null || avg === undefined) return null;
    return avg < 2.5 ? 'cargado' : avg < 3.5 ? 'normal' : 'fresco';
  }

  // ¿Qué carga ve RunFlow que Intervals no? Recibe los registros de coach-training-model (records) y las
  // actividades guardadas (con raw_summary) para saber cuáles llegaron de Intervals con carga 0.
  function extraLoads({ records = [], activities = [], walkDays = [] } = {}) {
    const out = [];
    const estimatedImported = new Map();
    for (const a of activities) {
      const id = String(a.intervals_activity_id || '');
      if (!id || id.startsWith('runflow-manual-')) continue;
      const est = a.raw_summary && a.raw_summary.runflow_load;
      if (est && num(est.original_imported_load) === 0 && num(a.load) > 0) estimatedImported.set(String(a.id), num(a.load));
    }
    const seen = new Set();
    for (const r of records) {
      const load = num(r.load);
      if (!r.date || !(load > 0)) continue;
      const act = r.activity || null;
      const sport = String((act && act.sport) || (r.workout && (r.workout.is_strength ? 'Strength' : r.workout.sport)) || '');
      const name = String((act && act.name) || (r.workout && r.workout.title) || '');
      if (r.type === 'manual') out.push({ date: r.date, load, kind: 'manual', sport, name });
      else if (act && String(act.intervals_activity_id || act.id || '').startsWith('runflow-manual-')) {
        if (seen.has(String(act.id))) continue; seen.add(String(act.id));
        out.push({ date: r.date, load, kind: 'manual', sport, name });
      } else if (act && estimatedImported.has(String(act.id))) {
        if (seen.has(String(act.id))) continue; seen.add(String(act.id));
        out.push({ date: r.date, load: estimatedImported.get(String(act.id)), kind: 'estimated', sport, name });
      }
    }
    for (const d of walkDays) {
      const load = num(d.load);
      if (d.walk && d.date && load > 0) out.push({ date: d.date, load, kind: 'walk', sport: 'Walk', name: 'Paseo (estimado por pasos)', steps: num(d.steps) });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  // intervalsRows: filas diarias con metric_date, fitness, fatigue (daily_metrics). extras: de extraLoads().
  // checkins: [{date, recovery}] del chequeo diario. Devuelve la serie diaria desde oldest y el resumen por semanas.
  function computeOwnForm({ intervalsRows = [], extras = [], checkins = [], oldest, newest, rule = {} } = {}) {
    const R = { ...RULE, ...rule };
    const kC = 1 / R.ctlDays, kA = 1 / R.atlDays;
    const byDate = new Map();
    for (const row of intervalsRows) {
      const date = String(row.metric_date || row.date || '').slice(0, 10);
      const ctl = num(row.fitness ?? row.ctl), atl = num(row.fatigue ?? row.atl);
      if (date && ctl !== null && atl !== null) byDate.set(date, { ctl, atl });
    }
    const extraByDate = new Map();
    for (const e of extras) extraByDate.set(e.date, (extraByDate.get(e.date) || 0) + num(e.load));
    const start = [...extraByDate.keys(), oldest].filter(Boolean).sort()[0];
    let eC = 0, eA = 0;
    const days = [];
    for (let date = start; date <= newest; date = addDays(date, 1)) {
      const x = extraByDate.get(date) || 0;
      eC += (x - eC) * kC; eA += (x - eA) * kA;
      if (date < oldest) continue;
      const iv = byDate.get(date) || null;
      days.push({
        date, extra: r1(x),
        intervals: iv ? { fitness: r1(iv.ctl), fatigue: r1(iv.atl), form: r1(iv.ctl - iv.atl) } : null,
        runflow: iv ? { fitness: r1(iv.ctl + eC), fatigue: r1(iv.atl + eA), form: r1(iv.ctl + eC - iv.atl - eA) } : null,
      });
    }
    const withData = days.filter(d => d.intervals);
    const latest = withData[withData.length - 1] || null;

    // Semanas: forma de las dos a final de semana (o el último día con datos) y cómo dijo sentirse el atleta.
    const feelByDate = new Map();
    for (const c of checkins) { const v = num(c.recovery); if (c.date && v !== null) feelByDate.set(c.date, v); }
    const weeks = [];
    for (let monday = mondayOf(oldest); monday <= newest; monday = addDays(monday, 7)) {
      const sunday = addDays(monday, 6);
      const inWeek = withData.filter(d => d.date >= monday && d.date <= sunday);
      if (!inWeek.length) continue;
      const end = inWeek[inWeek.length - 1];
      const feels = [...feelByDate.entries()].filter(([d]) => d >= monday && d <= sunday).map(([, v]) => v);
      const feel = feels.length ? feels.reduce((s, v) => s + v, 0) / feels.length : null;
      const fs = feelState(feel), is = formState(end.intervals.form), rs = formState(end.runflow.form);
      weeks.push({
        start: monday, date: end.date,
        intervals_form: end.intervals.form, runflow_form: end.runflow.form,
        intervals_state: is, runflow_state: rs,
        extra_load: r1(extras.filter(e => e.date >= monday && e.date <= sunday).reduce((s, e) => s + num(e.load), 0)),
        feel: r1(feel), feel_days: feels.length, feel_state: fs,
        intervals_match: fs ? is === fs : null, runflow_match: fs ? rs === fs : null,
      });
    }
    const judged = weeks.filter(w => w.feel_state);
    return {
      rule: R,
      latest: latest ? { date: latest.date, intervals: { ...latest.intervals, state: formState(latest.intervals.form) }, runflow: { ...latest.runflow, state: formState(latest.runflow.form) } } : null,
      days, weeks,
      extras: extras.filter(e => e.date >= oldest),
      score: { weeks: judged.length, intervals: judged.filter(w => w.intervals_match).length, runflow: judged.filter(w => w.runflow_match).length },
    };
  }

  return { RULE, formState, feelState, extraLoads, computeOwnForm, addDays };
}));
