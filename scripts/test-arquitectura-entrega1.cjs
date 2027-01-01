'use strict';
// Auditoría de arquitectura del PR #202 · entrega 1 «Sesiones y clases».
// Casos A–G: una misma sesión tiene la misma duración, gesto (correr/andar), pausas, intensidad y clase en el
// generador, el verificador, la exportación a Intervals y la app del atleta; y las clases fijas se conservan aunque
// no haya días de carrera. Más los escenarios de 10, 13 y 16 min disponibles.
// Datos sintéticos; sin red ni base de datos. Los módulos se cargan dentro de cada prueba para que, en una versión
// anterior sin alguno de ellos, falle la prueba y no el archivo entero.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '..');
const load = rel => require(path.join(root, rel));
const P = () => load('public/js/running-guided-plan.js');
const F = () => load('workout-facts.js');
const X = () => load('intervals-export.js');
const I = () => load('public/js/athlete-insights.js');
const DE = () => load('decision-engine.js');

const OFF = d => ({ day: d, can_train: false, activity_types: ['unavailable'] });
const gymDay = d => ({ day: d, can_train: true, activity_types: ['gym'], strength_minutes: 60, strength_start: '18:00', max_minutes: 60 });
const runDay = (d, m) => ({ day: d, can_train: true, activity_types: ['run'], max_minutes: m });
const avail = map => ({ configured: true, days: [1, 2, 3, 4, 5, 6, 7].map(d => (map[d] ? map[d](d) : OFF(d))) });
const START = '2027-01-04'; // lunes
const answers = (map, history = 0) => ({ race: '10K', race_date: '2027-07-11', race_name: '10K', level: 'nuevo', long_day: 5, strength: 1, start_date: START, days: P().daysFromProfile({ availability: avail(map) }), history_minutes: history });
const firstWeek = a => { const st = P().buildStructure(a); return P().buildWeekSessions(a, st, st.weeks[0], []); };
// Diez K en seis meses, clases dirigidas lunes y miércoles a las 18:00, salidas martes, jueves y sábado.
const profile = { 1: gymDay, 2: d => runDay(d, 45), 3: gymDay, 4: d => runDay(d, 45), 6: d => runDay(d, 45) };
const zones = { pace: [{ zone_order: 1, slow_pace: '7:40', fast_pace: '6:30' }, { zone_order: 2, slow_pace: '6:30', fast_pace: '6:00' }], hr: [{ zone_order: 1, min_value: 100, max_value: 130 }, { zone_order: 2, min_value: 130, max_value: 150 }] };
const measure = () => ({ exposure: F().runExposureOf, structure: F().runStructure, hard: w => F().intensityProfile(w).hard });

test('A · Duración: generador, verificador, exportación y gráfico del atleta dan la misma cifra (0 y 45 min previos)', () => {
  for (const [history, minutes, run, walk] of [[0, 28, 6, 22], [45, 35, 15, 20]]) {
    const week = firstWeek(answers(profile, history));
    const runs = week.filter(w => !w.is_strength);
    assert.equal(runs.length, 3, `historial ${history}`);
    for (const w of runs) {
      assert.equal(w.planned_duration_min, minutes, 'generador');
      assert.equal(X().structuredWorkoutDurationMin(w), minutes, 'exportación');
      assert.equal(X().buildIntervalsEvent({ ...w, id: 'x' }).moving_time, minutes * 60, 'evento Intervals');
      assert.equal(I().sessionPlan(w, zones).total, minutes, 'gráfico del atleta');
      assert.equal(I().sessionMinutes(w), minutes, 'cifra de la tarjeta');
      const e = F().runExposureOf(w);
      assert.deepEqual([e.total, e.run, e.walk], [minutes, run, walk], 'verificador: total, corriendo, andando');
    }
    // Semana: 3 sesiones; los minutos corriendo y andando cuadran con la suma por sesión.
    const sum = k => runs.reduce((s, w) => s + F().runExposureOf(w)[k], 0);
    assert.deepEqual([sum('run'), sum('walk')], [run * 3, walk * 3]);
  }
});

test('B · Pausas: la recuperación andando de la última repetición está en todas las vistas', () => {
  const w = firstWeek(answers(profile, 0)).find(x => !x.is_strength);
  const seq = load('public/js/session-sequence.js').sessionSequence(w);
  const recs = seq.steps.filter(s => s.role === 'recovery');
  assert.equal(recs.length, 6, 'seis recuperaciones para seis repeticiones');
  assert.ok(recs.every(s => s.gesture === 'walk'));
  const graphWalk = I().sessionPlan(w, zones).segments.filter(s => s.gesture === 'walk').reduce((s, x) => s + x.minutes, 0);
  assert.equal(graphWalk, F().runExposureOf(w).walk, 'minutos andando del gráfico = verificador');
  const text = X().compileIntervalsWorkoutDescription(w);
  assert.match(text, /6x\n- 1m Z2 Pace\n- Andar 2m/);
});

test('C · Clase y esfuerzo: «caminar y correr» no es un paseo y el esfuerzo coincide con el del generador', () => {
  const w = firstWeek(answers(profile, 0)).find(x => !x.is_strength);
  assert.match(w.summary, /RPE 3-4/);
  const key = I().classifySession(w);
  assert.equal(key, 'walkrun');
  assert.deepEqual(I().SESSION_INFO[key].rpe, [3, 4]);
  assert.ok(F().isWalkRun(w));
  // El título solo es respaldo: un paseo de verdad sigue siendo paseo; un rodaje titulado «caminar» con bloques de carrera no.
  assert.equal(I().classifySession({ sport: 'Walk', title: 'Paseo', planned_duration_min: 40 }), 'walk');
  assert.notEqual(I().classifySession({ sport: 'Run', title: 'Rodaje tras caminar', blocks: [{ type: 'steady', duration_min: 40, target: 'Z2' }] }), 'walk');
});

test('D · Ritmo: andar no hereda el ritmo ni el pulso de carrera en la app del atleta', () => {
  const w = firstWeek(answers(profile, 0)).find(x => !x.is_strength);
  const plan = I().sessionPlan(w, zones);
  const walkRows = plan.rows.filter(r => r.gesture === 'walk');
  assert.equal(walkRows.length, 3, 'calentamiento, recuperaciones y vuelta a la calma andando');
  for (const r of walkRows) { assert.equal(r.pace, ''); assert.equal(r.hr, ''); }
  const runRow = plan.rows.find(r => r.gesture === 'run');
  assert.equal(runRow.pace, '6:30–6:00', 'el tramo corriendo sí usa su zona');
});

test('E · Exportación: andar va sin ritmo y una recuperación andando con objetivo intenso no se exporta', () => {
  const w = { ...firstWeek(answers(profile, 0)).find(x => !x.is_strength), id: 'e1' };
  const ev = X().buildIntervalsEvent(w);
  assert.doesNotMatch(ev.description, /Andar[^\n]*(Pace|HR|%)/);
  assert.match(ev.description, /- Andar 5m/);
  const bad = JSON.parse(JSON.stringify(w)); bad.blocks[1].recovery_target = 'andar Z5';
  assert.throws(() => X().buildIntervalsEvent(bad), e => e.code === 'INTERVALS_EXPORT_CONTRADICTION');
});

test('F · Una sola cifra de duración en la app aunque la declarada no cuadre con los bloques', () => {
  // Sesión de biblioteca con 36 min declarados y bloques que suman 30: la tarjeta y el gráfico dicen lo mismo
  // (y lo mismo que se exporta).
  const w = { sport: 'Run', title: 'Rectas', planned_duration_min: 36, blocks: [{ type: 'warmup', duration_min: 15, target: 'Z1-Z2' }, { type: 'central', repetitions: 4, work_value: 15, work_unit: 's', recovery_value: 45, recovery_unit: 's', target: 'rápido' }, { type: 'cooldown', duration_min: 11, target: 'Z1' }] };
  const graph = I().sessionPlan(w, zones).total;
  assert.equal(I().sessionMinutes(w), Math.round(graph));
  assert.equal(Math.round(X().structuredWorkoutDurationMin(w)), Math.round(graph));
});

test('G · Solo gimnasio: sin días de carrera se conservan las dos clases reservadas (con su hora)', () => {
  const week = firstWeek(answers({ 1: gymDay, 3: gymDay }, 0));
  const classes = week.filter(w => w.is_strength);
  assert.equal(classes.length, 2);
  assert.deepEqual(classes.map(w => [w.workout_date, F().guidedClassKind(w), F().decisionFields(w).start_local]), [['2027-01-04', 'guided', '18:00'], ['2027-01-06', 'guided', '18:00']]);
  assert.equal(week.filter(w => !w.is_strength).length, 0);
  // El verificador no las echa en falta.
  const reservations = classes.map(w => ({ date: w.workout_date, kind: 'guided_strength', required: true, start_local: '18:00', duration_min: 60 }));
  const check = DE().sportingCheck({ workouts: week, decision: { decision: 'hold', constraints: [], reason_codes: [] }, reservations, signals: { athlete: { mode: 'running', experience: 'nuevo' }, history: {}, availability: [] }, explicitPlan: true });
  assert.ok(!check.reasons.some(r => /FIXED_COMMITMENT|RESERVATION/.test(r.code)), JSON.stringify(check.reasons));
});

test('Tiempo disponible · 10 min: sin sesión que no cabe y caso a revisión; 13 min: una repetición válida; 16 min: dos', () => {
  const only = m => answers({ 2: d => runDay(d, m), 4: d => runDay(d, m), 6: d => runDay(d, m) }, 0);
  // 10 min: la sesión mínima (5' + 1' + 2' + 5' = 13) no cabe. No se propone nada que el verificador rechazaría.
  const w10 = firstWeek(only(10));
  assert.equal(w10.filter(w => !w.is_strength).length, 0);
  assert.ok(w10.review.some(r => r.code === 'WALK_RUN_NO_VALID_SESSION'));
  assert.equal(w10.review.filter(r => r.code === 'WALK_RUN_SESSION_DOES_NOT_FIT').length, 3);
  const c10 = DE().sportingCheck({ workouts: [], decision: { decision: 'hold', constraints: [], reason_codes: [] }, reservations: [], signals: { athlete: { mode: 'running' } }, planReview: w10.review });
  assert.equal(c10.sporting, 'warn');
  assert.ok(c10.reasons.some(r => r.code === 'WALK_RUN_NO_VALID_SESSION' && r.question));
  for (const [m, reps] of [[13, 1], [16, 2]]) {
    const runs = firstWeek(only(m)).filter(w => !w.is_strength);
    assert.equal(runs.length, 3, `${m} min`);
    for (const w of runs) {
      assert.equal(w.planned_duration_min, m);
      assert.equal(X().structuredWorkoutDurationMin(w), m, 'exportación');
      assert.equal(I().sessionPlan(w, zones).total, m, 'gráfico');
      assert.equal(w.blocks.find(b => b.type === 'central').repetitions, reps);
      assert.ok(F().isWalkRun(w), `${m} min: el verificador lo reconoce como caminar y correr`);
    }
    // Generador y verificador: el mismo protocolo, sin rechazos (también con la disponibilidad del día).
    const availability = new Map(runs.map(w => [w.workout_date, { status: 'available', minutes: m }]));
    assert.deepEqual(P().walkRunProtocolCheck(runs, { step: 0, measure: measure(), availability }), [], `${m} min`);
    // Y el verificador deportivo de debut no lo trata como carrera continua.
    const chk = DE().sportingCheck({ workouts: runs, decision: { decision: 'hold', constraints: [], reason_codes: ['DEBUT'] }, reservations: [], signals: { athlete: { mode: 'running', experience: 'nuevo', debut: true }, history: {}, availability: [] }, explicitPlan: true });
    assert.ok(!chk.reasons.some(r => /^DEBUT_|^WALK_RUN_PROTOCOL/.test(r.code)), `${m} min: ${chk.reasons.map(r => r.code).join()}`);
  }
  // Una sesión que no cabe en el día también la para el protocolo compartido (no solo el generador).
  const big = P().walkRunSession(0, '2027-01-05', 45);
  const codes = P().walkRunProtocolCheck([big], { step: 0, measure: measure(), availability: new Map([['2027-01-05', { status: 'available', minutes: 20 }]]) }).map(x => x.code);
  assert.ok(codes.includes('WALK_RUN_PROTOCOL_AVAILABILITY'), codes.join());
});

// Casos I–K de la auditoría independiente (RunFlow_Entrega1_v2.cjs sobre 414552e).
const series = (count, work, unit, target, recovery, recUnit, recTarget, duration) => ({ id: 'x', sport: 'Run', workout_date: '2027-01-05', title: 'Series de velocidad', planned_duration_min: duration,
  blocks: [{ type: 'central', repetitions: count, work_value: work, work_unit: unit, target, recovery_value: recovery, recovery_unit: recUnit, recovery_target: recTarget, ...(recTarget === 'andar' ? { recovery_kind: 'walk' } : {}) }] });

test('I · Series intensas con pausa andando no son «caminar y correr» en ninguna vista', () => {
  const w = series(6, 2, 'min', 'Z5', 2, 'min', 'andar', 24);
  assert.equal(DE().plannedCost(w).hard, true);
  const key = I().classifySession(w);
  assert.notEqual(key, 'walkrun');
  assert.ok(I().isHard(key));
  assert.equal(F().isWalkRun(w), false);
  assert.equal(load('public/js/session-sequence.js').isWalkRunSequence(load('public/js/session-sequence.js').sessionSequence(w)), false);
});

test('J · Tramos en km con pausa andando: duración desconocida, pero el gesto de andar se conserva', () => {
  const w = series(5, 1, 'km', 'Z4', 2, 'min', 'andar', 35);
  const plan = I().sessionPlan(w, { ...zones, hr: [{ min_value: 100, max_value: 130 }] });
  const pause = plan.rows.find(r => r.gesture === 'walk');
  assert.ok(pause);
  assert.equal(pause.pace, ''); assert.equal(pause.hr, '');
  assert.equal(X().structuredWorkoutDurationMin(w), null, 'en km no se inventa una duración');
  assert.match(X().buildIntervalsEvent(w).description, /Andar 2m/);
});

test('K · 12 × (20" + 20") son 480 s exactos en la exportación y en el gráfico', () => {
  const w = series(12, 20, 's', 'Z4', 20, 's', 'Z1', 8);
  assert.equal(X().buildIntervalsEvent(w).moving_time, 480);
  assert.equal(Math.round(I().sessionPlan(w, zones).total * 60), 480);
});
