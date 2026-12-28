// Señal del día: «Aprieta», «Normal», «Suave» o «Descansa», con el porqué.
// Cada dato del reloj (sueño, pulso en reposo y variabilidad del pulso si llega) se compara con LO NORMAL DE ESE
// ATLETA (la media de sus 30 días anteriores), no con una tabla general. Se suman la forma de Intervals y el
// chequeo de la mañana (recuperación 1-5) si lo ha hecho.
// Reglas (se parte de «Normal» y cada aviso baja un nivel):
//   · Pulso en reposo 3 o más por encima de lo normal → baja un nivel; 6 o más → baja dos.
//   · Sueño 1 h 30 o más por debajo de lo normal → baja un nivel.
//   · Variabilidad del pulso un 15 % o más por debajo de lo normal → baja un nivel (solo si llega).
//   · Forma por debajo de −20 → baja un nivel.
//   · Chequeo de la mañana 1 o 2 sobre 5 → baja un nivel.
//   Sin ningún aviso, con forma fresca (más de +5), sueño en lo normal y chequeo 4-5 o sin chequeo → «Aprieta».
// Lo usan la app (Hoy), el coach («Para revisar») y los asistentes. Sin dependencias: navegador y Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowDailySignal = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RULE = { baselineDays: 30, minBaseline: 7, rhrUp: 3, rhrUp2: 6, sleepDownH: 1.5, hrvDownPct: 0.15, formLow: -20, formFresh: 5 };
  const LEVELS = ['aprieta', 'normal', 'suave', 'descansa'];
  const LABEL = { aprieta: 'Aprieta', normal: 'Normal', suave: 'Suave', descansa: 'Descansa' };
  const COLOR = { aprieta: '#C6F24E', normal: '#3E9B4F', suave: '#E9A23B', descansa: '#D9534A' };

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
  const avg = list => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null);
  const pos = v => (v !== null && v > 0 ? v : null);
  const dateOf = row => String(row?.metric_date || row?.date || '').slice(0, 10);

  function hoursLabel(hours) {
    if (hours === null) return '—';
    const total = Math.round(hours * 60);
    return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}`;
  }

  // Lo normal de cada atleta: media de los 30 días anteriores a `date` (sin contar ese día). Hacen falta 7 datos.
  function baselines(rows, date) {
    const from = addDays(date, -RULE.baselineDays);
    const prev = (rows || []).filter(r => { const d = dateOf(r); return d && d >= from && d < date; });
    const series = key => prev.map(r => pos(num(r[key]))).filter(v => v !== null);
    const base = key => { const v = series(key); return v.length >= RULE.minBaseline ? avg(v) : null; };
    const sleep = base('sleep_sec');
    return { sleep_hours: sleep === null ? null : sleep / 3600, resting_hr: base('resting_hr'), hrv: base('hrv') };
  }

  // rows: filas diarias (daily_metrics) ordenadas o no; checkin: recuperación 1-5 de esa mañana (o null).
  function computeSignal({ rows = [], date, checkin = null } = {}) {
    const list = (rows || []).filter(r => dateOf(r)).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
    const day = date || (list.length ? dateOf(list[list.length - 1]) : null);
    if (!day) return empty(null);
    const row = list.find(r => dateOf(r) === day) || {};
    const base = baselines(list, day);
    const sleepSec = pos(num(row.sleep_sec));
    const sleep = sleepSec === null ? null : sleepSec / 3600;
    const rhr = pos(num(row.resting_hr));
    const hrv = pos(num(row.hrv));
    const form = num(row.form);
    const feel = num(checkin);
    const reasons = [];
    let down = 0;

    // Pulso en reposo
    if (rhr !== null) {
      const diff = base.resting_hr === null ? null : Math.round(rhr - base.resting_hr);
      let status = 'ok', text = base.resting_hr === null ? 'Aún no sabemos lo normal en ti' : `Normal en ti: ${Math.round(base.resting_hr)}`;
      if (diff !== null && diff >= RULE.rhrUp2) { down += 2; status = 'bad'; text += `. Hoy ${diff} más.`; }
      else if (diff !== null && diff >= RULE.rhrUp) { down += 1; status = 'warn'; text += `. Hoy ${diff} más.`; }
      else if (diff !== null && diff <= -2) text += `. Hoy ${-diff} menos.`;
      reasons.push({ key: 'rhr', label: 'Pulso en reposo', value: `${Math.round(rhr)}`, unit: 'ppm', normal: base.resting_hr === null ? null : Math.round(base.resting_hr), diff, status, text });
    } else reasons.push({ key: 'rhr', label: 'Pulso en reposo', value: null, status: 'none', text: 'No ha llegado del reloj' });

    // Sueño
    if (sleep !== null) {
      const diff = base.sleep_hours === null ? null : sleep - base.sleep_hours;
      let status = 'ok';
      if (diff !== null && diff <= -RULE.sleepDownH) { down += 1; status = 'warn'; }
      reasons.push({ key: 'sleep', label: 'Sueño', value: hoursLabel(sleep), normal: base.sleep_hours === null ? null : hoursLabel(base.sleep_hours), diff: diff === null ? null : Math.round(diff * 60), status,
        text: base.sleep_hours === null ? 'Aún no sabemos lo normal en ti' : `Normal en ti: ${hoursLabel(base.sleep_hours)}` });
    } else reasons.push({ key: 'sleep', label: 'Sueño', value: null, status: 'none', text: 'El sueño de esta noche aún no ha llegado' });

    // Variabilidad del pulso (solo si el reloj la manda)
    if (hrv !== null) {
      const diff = base.hrv === null ? null : (hrv - base.hrv) / base.hrv;
      let status = 'ok';
      if (diff !== null && diff <= -RULE.hrvDownPct) { down += 1; status = 'warn'; }
      reasons.push({ key: 'hrv', label: 'Variabilidad del pulso', value: `${Math.round(hrv)}`, unit: 'ms', normal: base.hrv === null ? null : Math.round(base.hrv), diff: diff === null ? null : Math.round(diff * 100), status,
        text: base.hrv === null ? 'Aún no sabemos lo normal en ti' : `Normal en ti: ${Math.round(base.hrv)} ms` });
    } else reasons.push({ key: 'hrv', label: 'Variabilidad del pulso', value: null, status: 'none', text: 'Tu reloj no la manda a Intervals' });

    // Forma (Intervals)
    if (form !== null) {
      let status = 'ok', text = form > RULE.formFresh ? 'Fresco (por encima de +5)' : form < -10 ? 'Con carga acumulada' : 'Normal';
      if (form < RULE.formLow) { down += 1; status = 'warn'; text = 'Mucha carga acumulada (por debajo de −20)'; }
      reasons.push({ key: 'form', label: 'Forma', value: `${form > 0 ? '+' : ''}${Math.round(form)}`, status, text });
    }

    // Chequeo de la mañana
    if (feel !== null) {
      const status = feel <= 2 ? 'bad' : 'ok';
      if (feel <= 2) down += 1;
      reasons.push({ key: 'checkin', label: 'Cómo te sientes', value: `${Math.round(feel)}/5`, status, text: 'Tu chequeo de esta mañana' });
    } else reasons.push({ key: 'checkin', label: 'Cómo te sientes', value: null, status: 'none', text: 'Aún no has hecho el chequeo de hoy' });

    const hasDevice = rhr !== null || sleep !== null || hrv !== null;
    if (!hasDevice && feel === null) return { ...empty(day), reasons, baselines: base };
    let level;
    if (down >= 2) level = 'descansa';
    else if (down === 1) level = 'suave';
    else {
      const sleepOk = sleep === null || base.sleep_hours === null || sleep >= base.sleep_hours - 0.5;
      const fresh = form !== null && form > RULE.formFresh;
      level = fresh && sleepOk && hasDevice && (feel === null || feel >= 4) ? 'aprieta' : 'normal';
    }
    return { date: day, level, label: LABEL[level], color: COLOR[level], headline: headline(level, reasons), reasons, baselines: base, has_device: hasDevice, partial: hasDevice && (rhr === null || sleep === null) };
  }

  function empty(day) {
    return { date: day, level: null, label: 'Sin datos', color: '#D5D9D0', headline: 'Aún no hay datos de hoy. Cuando llegue lo de tu reloj o hagas el chequeo, te decimos cómo llegas.', reasons: [], baselines: null, has_device: false };
  }

  // Frase de arriba: lo bueno y lo malo en palabras sencillas, y la consigna.
  function headline(level, reasons) {
    const by = key => reasons.find(r => r.key === key) || {};
    const good = [], bad = [];
    const sleep = by('sleep'), rhr = by('rhr'), hrv = by('hrv'), form = by('form'), feel = by('checkin');
    if (sleep.status === 'warn') bad.push('has dormido poco'); else if (sleep.diff !== null && sleep.diff !== undefined && sleep.diff >= 60) good.push('has dormido mucho'); else if (sleep.status === 'ok') good.push('has dormido bien');
    if (rhr.status === 'bad' || rhr.status === 'warn') bad.push('tu pulso en reposo está alto'); else if (rhr.status === 'ok' && rhr.diff !== null && rhr.diff !== undefined) good.push('tu pulso está en lo normal');
    if (hrv.status === 'warn') bad.push('tu variabilidad está baja');
    if (form.status === 'warn') bad.push('llevas mucha carga');
    if (feel.status === 'bad') bad.push('no te sientes bien');
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const join = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}` : list[0] || '');
    const end = { aprieta: 'Hoy, aprieta.', normal: 'Hoy, normal.', suave: 'Hoy, suave.', descansa: 'Hoy, descansa.' }[level];
    let first;
    if (good.length && bad.length) first = `${cap(join(good.slice(0, 1)))}, pero ${join(bad)}.`;
    else if (bad.length) first = `${cap(join(bad))}.`;
    else if (good.length) first = `${cap(join(good))}.`;
    else first = level === 'normal' ? 'Todo en tu normal.' : '';
    return `${first} ${end}`.trim();
  }

  // Consejo para la sesión de hoy (solo texto: el plan lo cambia el coach).
  function sessionAdvice(level, session) {
    if (!session || !level) return null;
    const minutes = num(session.planned_duration_min);
    const hard = Boolean(session.hard);
    if (level === 'descansa') return { cut: true, minutes: 0, text: 'Hoy mejor descansar o, como mucho, 20-30 min muy suaves andando o en bici. Si mañana se normaliza, seguimos el plan.' };
    if (level === 'suave' && hard) return { cut: true, minutes: minutes ? Math.round(minutes * 0.8 / 5) * 5 : null, text: `Mejor cambiar la calidad por un rodaje suave${minutes ? ` de ${Math.round(minutes * 0.8 / 5) * 5} min` : ''}, sin cambios de ritmo. Si mañana estás en tu normal, la recuperamos.` };
    if (level === 'suave') return { cut: true, minutes: minutes ? Math.round(minutes * 0.8 / 5) * 5 : null, text: `Hazla muy suave${minutes ? ` y acórtala a ${Math.round(minutes * 0.8 / 5) * 5} min` : ''}. Si mañana estás en tu normal, seguimos el plan.` };
    if (level === 'aprieta' && hard) return { cut: false, text: 'Buen día para la calidad: llegas fresco.' };
    return null;
  }

  // Últimos N días con la señal de cada día (con lo que se sabía ese día).
  function history({ rows = [], checkins = [], date, days = 14 } = {}) {
    const byDate = new Map((checkins || []).map(c => [c.date, num(c.recovery)]));
    const out = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = addDays(date, -i);
      const s = computeSignal({ rows, date: d, checkin: byDate.has(d) ? byDate.get(d) : null });
      out.push({ date: d, level: s.level });
    }
    return out;
  }

  return { RULE, LEVELS, LABEL, COLOR, computeSignal, baselines, history, sessionAdvice, headline, hoursLabel, addDays };
}));
