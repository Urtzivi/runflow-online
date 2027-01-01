// RunFlow Athlete · experiencia móvil: reglas puras (escalas, estados, cumplimiento, dosis, guía, comparaciones,
// marcas y lecciones). Casos M04–M11, M15 y A17/A20 del guion y la auditoría. Datos sintéticos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../public/js/athlete-movil-model.js');
const Seq = require('../public/js/session-sequence.js');
const Facts = require('../workout-facts.js');
const Export = require('../intervals-export.js');
const Form = require('../public/js/form-metrics.js');
const { LESSONS } = require('../public/js/athlete-lessons.js');

const TODAY = '2027-01-01';
const walkRun = {
  id: 'w-wr', workout_date: TODAY, sport: 'Run', title: 'Caminar y correr', planned_duration_min: 28,
  blocks: [
    { type: 'warmup', duration_min: 5, target: 'Caminar', kind: 'walk' },
    { type: 'central', repetitions: 6, work_value: 2, work_unit: 'm', target: 'Correr suave', recovery_value: 1, recovery_unit: 'm', recovery_target: 'Caminar', recovery_kind: 'walk' },
    { type: 'cooldown', duration_min: 5, target: 'Caminar', kind: 'walk' },
  ],
};

test('bienestar: caras de la maqueta → anexo A y contrato vigente por etiqueta, extremos y nulo', () => {
  assert.deepEqual(M.FACES.map(f => f.label), ['Muy cansado', 'Cansado', 'Normal', 'Bien', 'Con energía']);
  assert.deepEqual(M.faceToContract('muy_cansado'), { recovery_score: 1, energy_anexo_a: 5, label: 'Muy cansado' });
  assert.deepEqual(M.faceToContract('con_energia'), { recovery_score: 5, energy_anexo_a: 1, label: 'Con energía' });
  assert.equal(M.faceToContract(null), null);
  assert.equal(M.faceToContract(0), null, 'el índice del botón no vale como respuesta');
  assert.equal(M.contractToFace(5).id, 'con_energia');
  assert.equal(M.contractToFace(1).id, 'muy_cansado');
  assert.equal(M.contractToFace(null), null);
  // Anexo A: 1 favorable, 5 desfavorable; 0 o vacío = sin respuesta.
  assert.equal(M.scale5(1), 1); assert.equal(M.scale5(5), 5);
  assert.equal(M.scale5(0), null); assert.equal(M.scale5(''), null); assert.equal(M.scale5(6), null); assert.equal(M.scale5(2.5), null);
  assert.equal(M.WELLNESS_QUESTIONS.find(q => q.key === 'legs').labels[0], 'Frescas');
});

test('M05 · 5 andando + 6 × (2 corriendo + 1 andando) + 5 andando = 12 + 16 = 28 en app, motor, exportación y comprobador', () => {
  const seq = Seq.sessionSequence(walkRun);
  assert.equal(seq.total, 28); assert.equal(seq.run, 12); assert.equal(seq.walk, 16);
  assert.equal(Seq.isWalkRunSequence(seq), true);
  assert.equal(Export.structuredWorkoutDurationMin(walkRun), 28);
  const exp = Facts.blockExposure(walkRun);
  assert.equal(exp.run, 12); assert.equal(exp.walk, 16); assert.equal(exp.total, 28);
  const steps = M.guideSteps(walkRun);
  assert.equal(steps.reduce((s, x) => s + x.sec, 0), 28 * 60);
  assert.equal(steps.filter(s => s.gesture === 'run').reduce((s, x) => s + x.sec, 0), 12 * 60);
  // La pausa tras la sexta repetición existe y es andando: andar no hereda el ritmo de carrera.
  const recs = steps.filter(s => s.role === 'recovery');
  assert.equal(recs.length, 6); assert.ok(recs.every(s => s.gesture === 'walk'));
});

test('M06 · series intensas con pausa andando no son iniciación; 12 × (20 s + 20 s) = 480 s', () => {
  const hard = { sport: 'Run', blocks: [{ type: 'warmup', duration_min: 10, target: 'Z1' }, { type: 'central', repetitions: 6, work_value: 2, work_unit: 'm', target: 'Z5', recovery_value: 2, recovery_unit: 'm', recovery_target: 'andando', recovery_kind: 'walk' }] };
  assert.equal(Seq.isWalkRunSequence(Seq.sessionSequence(hard)), false);
  const short = { sport: 'Run', blocks: [{ type: 'central', repetitions: 12, work_value: 20, work_unit: 's', target: 'Z4', recovery_value: 20, recovery_unit: 's', recovery_target: 'Z1' }] };
  assert.equal(M.guideSteps(short).reduce((s, x) => s + x.sec, 0), 480);
  assert.equal(Seq.sessionSequence(short).total, 8);
});

test('M11 · guía por marcas de tiempo: pausa, reanudar, pantalla bloqueada y restauración', () => {
  const steps = M.guideSteps(walkRun);
  const t0 = 1_000_000;
  let st = M.guideStart(steps, t0);
  let v = M.guideView(st, t0 + 60_000);
  assert.equal(v.step.label, 'Camina para empezar'); assert.equal(v.remaining, 240);
  st = M.guidePause(st, t0 + 60_000);
  v = M.guideView(st, t0 + 600_000); // 9 min en pausa: no avanza
  assert.equal(v.paused, true); assert.equal(v.remaining, 240); assert.equal(v.elapsed_total, 60);
  st = M.guideResume(st, t0 + 600_000);
  // Pantalla bloqueada 6 min: al volver, la guía ha pasado por los tramos correctos sin duplicar tiempo.
  v = M.guideView(st, t0 + 600_000 + 360_000);
  assert.equal(v.elapsed_total, 420);
  assert.equal(v.step.label, 'Caminar'); assert.equal(v.step.rep, 1); assert.equal(v.remaining, 60);
  // Restauración: el estado es JSON y da lo mismo tras serializar.
  const restored = JSON.parse(JSON.stringify(v.state));
  assert.deepEqual(M.guideView(restored, t0 + 960_000 + 30_000).elapsed_total, 450);
  // Al final, terminada; minutos propuestos = los hechos (el atleta los confirma).
  const end = M.guideView(st, t0 + 540_000 + 28 * 60_000 + 5_000);
  assert.equal(end.finished, true);
  assert.equal(M.guideMinutes(st, t0 + 540_000 + 10 * 60_000), 10);
});

test('M11 · un tramo por distancia no se convierte en segundos: avance manual', () => {
  const km = { sport: 'Run', blocks: [{ type: 'warmup', duration_min: 10, target: 'Z1' }, { type: 'steady', work_value: 5, work_unit: 'km', target: 'Z3' }, { type: 'cooldown', duration_min: 5, target: 'Z1' }] };
  const steps = M.guideSteps(km);
  assert.equal(steps[1].sec, null); assert.equal(steps[1].distance_km, 5);
  let st = M.guideStart(steps, 0);
  let v = M.guideView(st, 3_600_000); // una hora después sigue esperando en el tramo de 5 km
  assert.equal(v.manual, true); assert.equal(v.step.distance_km, 5); assert.equal(v.remaining, null);
  st = M.guideNextManual(v.state, 3_600_000);
  v = M.guideView(st, 3_600_000 + 60_000);
  assert.equal(v.step.label, 'Vuelta a la calma'); assert.equal(v.remaining, 240);
});

test('M07/M10 · estados independientes: dos sesiones, clase reservada, opcional omitida, descanso y desconocido', () => {
  const mk = (id, date, extra = {}) => ({ id, workout_date: date, sport: 'Run', title: 'Rodaje', blocks: [{ type: 'steady', duration_min: 30, target: 'Z2' }], execution_status: 'planned', ...extra });
  const guided = mk('g', '2026-12-28', { sport: 'Strength', title: 'Clase de fuerza', blocks: [{ type: 'runflow_meta', guided_gym: true, start_local: '18:00' }] });
  const opt = mk('o', '2026-12-29', { blocks: [{ type: 'steady', duration_min: 20, target: 'andar' }, { type: 'runflow_meta', optional: true }] });
  const rest = { id: 'r', workout_date: '2026-12-30', sport: 'Rest', title: 'Descanso', blocks: [] };
  const am = mk('am', TODAY, { execution_status: 'completed' });
  const pm = mk('pm', TODAY);
  assert.equal(M.sessionStatus(guided, { today: TODAY }), 'unconfirmed', 'reserva sin evidencia: por confirmar');
  assert.equal(M.sessionFacts(guided).start_local, '18:00');
  assert.equal(M.sessionStatus(opt, { today: TODAY }), 'optional_skipped');
  assert.equal(M.sessionStatus(rest, { today: TODAY }), 'rest_planned');
  assert.equal(M.sessionStatus(am, { today: TODAY }), 'completed');
  assert.equal(M.sessionStatus(pm, { today: TODAY }), 'today', 'tras completar una, la otra sigue visible y pendiente');
  assert.equal(M.sessionStatus(mk('p', '2027-01-03'), { today: TODAY }), 'pending');
  assert.equal(M.sessionStatus(mk('s', '2026-12-31', { execution_status: 'completed' }), { today: TODAY, reflection: { plan_variant: 'stop' } }), 'interrupted');
  assert.equal(M.sessionStatus(mk('b', '2026-12-31', { execution_status: 'partial' }), { today: TODAY, reflection: { plan_variant: 'B' } }), 'adapted');
});

test('A17 · 2 de 2 principales con 3 opcionales; hacer una opcional no cambia el cumplimiento', () => {
  const mk = (id, date, ex, optional = false) => ({ id, workout_date: date, sport: 'Run', title: 'Sesión', execution_status: ex, blocks: [{ type: 'steady', duration_min: 30, target: 'Z2' }, ...(optional ? [{ type: 'runflow_meta', optional: true }] : [])] });
  const week = [mk('a', '2026-12-28', 'completed'), mk('b', '2026-12-30', 'completed'), mk('o1', '2026-12-29', 'planned', true), mk('o2', '2026-12-31', 'planned', true), mk('o3', TODAY, 'planned', true)];
  let c = M.weekCompliance(week, { today: TODAY });
  assert.equal(c.main_total, 2); assert.equal(c.main_done, 2); assert.equal(c.pct, 100); assert.equal(c.optional_total, 3); assert.equal(c.unconfirmed, 0);
  assert.match(c.text, /^Has completado 2 de 2 sesiones previstas\. Tenías también 3 opcionales\./);
  week[2].execution_status = 'completed';
  c = M.weekCompliance(week, { today: TODAY });
  assert.equal(c.main_done, 2); assert.equal(c.pct, 100); assert.equal(c.optional_done, 1);
  // Solo opcionales: sin porcentaje.
  assert.equal(M.weekCompliance(week.slice(2), { today: TODAY }).pct, null);
  // Principal pasada sin evidencia: por confirmar, no ausencia.
  const unk = M.weekCompliance([mk('x', '2026-12-28', 'planned')], { today: TODAY });
  assert.equal(unk.unconfirmed, 1); assert.equal(unk.main_done, 0); assert.match(unk.text, /por confirmar/);
});

test('M08 · plan B autorizado con 3 de 5 repeticiones: instrucción cumplida y 60 %, sin recuperar lo pendiente', () => {
  const d = M.doseSummary({ plan_variant: 'B', planned: 5, done: 3, authorized: [{ key: 'B' }, { key: 'C' }] });
  assert.deepEqual(d, { plan_variant: 'B', instruction_followed: true, dose_pct: 60, recover_missing: false });
  // Sin plan B autorizado no se afirma que siguió una instrucción.
  assert.equal(M.doseSummary({ plan_variant: 'B', planned: 5, done: 3, authorized: [] }).instruction_followed, null);
  assert.equal(M.doseSummary({ plan_variant: 'A', planned: 5, done: 5 }).instruction_followed, true);
  assert.equal(M.doseSummary({ plan_variant: 'stop', planned: 5, done: 1 }).instruction_followed, true);
});

test('M04 · 4/8/12 semanas: mismo valor de hoy, extremo ausente sin variación, un solo dato sin tendencia', () => {
  const series = []; for (let i = 0; i <= 84; i += 1) series.push({ date: M.addDays('2026-10-09', i), value: 30 + i * 0.1 });
  const c4 = M.windowChange(series, 4), c8 = M.windowChange(series, 8), c12 = M.windowChange(series, 12);
  assert.equal(c4.now.value, c8.now.value); assert.equal(c8.now.value, c12.now.value);
  assert.equal(c4.then.date, M.addDays(TODAY, -28)); assert.equal(c4.delta, 2.8);
  assert.equal(c12.then.date, M.addDays(TODAY, -84)); assert.equal(c12.delta, 8.4);
  // Hueco en la fecha de hace 8 semanas: no se interpola.
  const gap = series.filter(p => Math.abs((new Date(p.date) - new Date(M.addDays(TODAY, -56))) / 86400000) > 5);
  const g8 = M.windowChange(gap, 8);
  assert.equal(g8.then, null); assert.equal(g8.delta, null); assert.equal(g8.reason, 'sin_dato_en_esa_fecha');
  const one = M.windowChange([{ date: TODAY, value: 40 }], 4);
  assert.equal(one.now.value, 40); assert.equal(one.delta, null); assert.equal(one.reason, 'un_solo_dato');
  // Semanal (umbral): misma definición en ambas fechas.
  const weekly = [{ week_start: '2026-11-30', threshold_pace_sec: 280 }, { week_start: '2026-12-28', threshold_pace_sec: 272 }];
  assert.equal(M.weeklyChange(weekly, 'threshold_pace_sec', 4).delta, -8);
  assert.equal(M.weeklyChange(weekly, 'threshold_pace_sec', 8).delta, null);
});

test('A20 · marcas: 5K, 10K y media con cifra; maratón sin criterio validado no genera cifra', () => {
  // Carreras sintéticas en llano con pulso: suficiente para 5K/10K/media.
  const acts = [];
  for (let i = 0; i < 8; i += 1) acts.push({ activity_date: M.addDays('2026-11-25', i * 4), sport: 'Run', name: 'Rodaje', duration_sec: 3000, distance_m: 10000, avg_hr: 150, max_hr: 175, raw_summary: { moving_time: 3000, lthr: 170, athlete_max_hr: 190, icu_resting_hr: 48, total_elevation_gain: 40 } });
  const form = Form.computeForm({ activities: acts, today: TODAY });
  assert.equal(form.has_data, true);
  assert.equal(form.races.length, 3, 'consumidores existentes: siguen siendo 3');
  assert.equal(form.race_coverage.length, 4);
  const rows = M.raceRows(form);
  assert.deepEqual(rows.map(r => r.available), [true, true, true, false]);
  assert.ok(rows[0].seconds > 0 && rows[0].pace_sec > 0);
  assert.equal(rows[3].seconds, null); assert.match(rows[3].reason, /media maratón/);
  // Sin datos: ninguna cifra y motivo.
  const empty = M.raceRows(Form.computeForm({ activities: [], today: TODAY }));
  assert.ok(empty.every(r => !r.available && r.reason));
});

test('M15 · lecciones: abrir no marca, fallar queda para repasar, acertar completa; independiente del plan', () => {
  assert.equal(LESSONS.length, 4);
  const l = LESSONS[0];
  let p = {};
  p = M.lessonAnswer(p, l, 0, 't1');
  assert.equal(p[l.id].status, 'review'); assert.equal(p[l.id].attempts, 1);
  p = M.lessonAnswer(p, l, l.correct, 't2');
  assert.equal(p[l.id].status, 'done'); assert.equal(p[l.id].attempts, 2);
  p = M.lessonAnswer(p, l, 0, 't3');
  assert.equal(p[l.id].status, 'done', 'repasar y fallar no borra lo aprendido');
  assert.match(l.body({ run: 12, walk: 16 }), /12 minutos de carrera y 16 minutos andando/);
  assert.equal(M.lessonsForSession(LESSONS, walkRun).length, 4);
  assert.equal(M.lessonsForSession(LESSONS, { sport: 'Run', blocks: [{ type: 'steady', duration_min: 40, target: 'Z2' }] }).length, 3);
});

test('destinos: la nota privada nunca va al entrenador', () => {
  assert.equal(M.FIELD_DESTINATION.private_note, 'athlete_only');
  assert.equal(M.FIELD_DESTINATION.comment, 'coach');
  assert.match(M.feedbackReading({ status: 'completed', rpe: 8 }, { rpe_target: 5 }), /La idea era un esfuerzo de 5 sobre 10 y lo valoraste en 8/);
  assert.equal(M.feedbackReading(null), '');
});
