// Los 21 casos de aceptación del paquete «Análisis del entrenamiento» (04_CASOS.json), como pruebas automáticas
// contra las funciones del producto (public/js/training-reports-model.js y athlete-movil-model.js).
// Cada caso pasa por un adaptador que traduce los nombres de campo del paquete al contrato real; el producto no
// conoce los identificadores de los casos. Después se comprueba cada campo esperado, uno a uno.
// Uso: node --test scripts/test-informes-casos.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const R = require('../public/js/training-reports-model.js');
const M = require('../public/js/athlete-movil-model.js');

const CASES = require(path.join(__dirname, 'fixtures/informes/04_CASOS.json'));
const obs = (indicator, value, date, extra = {}) => ({ id: `${indicator}-${date}`, discipline: 'run', indicator, unit: 's_km', value, effective_date: date, status: 'accepted', method: 'Lactato', protocol: 'P1', protocol_version: '1', ...extra });

// Adaptadores: entrada del paquete → llamada real → objeto con los nombres de campo del paquete.
const ADAPT = {
  S01: i => {
    const out = R.blockExecution({ planned: i.duracion_s.map(d => ({ duration_s: d })), done: i.ritmos.map((p, k) => ({ duration_s: i.duracion_s[k], pace_s_km: p })), range: { metric: 'pace', min: i.rango_inclusivo[0], max: i.rango_inclusivo[1] } });
    return { trabajo_s: out.work_s, dentro: out.inside, fuera: out.outside, dosis_pct: out.dose_pct, segundos_en_zona: out.seconds_in_zone, mejora_fisiologica: out.physiological_change };
  },
  S02: i => {
    const out = R.instructionOutcome({ variant: i.plan, planned_original: i.previstas_A, planned_variant: i.previstas_B, done: i.realizadas, authorized: i.autorizado ? [{ variant: i.plan }] : [], other_conditions_met: i.otras_condiciones_cumplidas });
    return { instruccion: out.instruction_followed, dosis_original_pct: out.original_dose_pct, estado: out.state === 'adaptada' ? 'adaptada' : out.state };
  },
  S03: i => {
    const out = R.blockExecution({ planned: i.previstas_s.map(d => ({ duration_s: d })), done_count: i.realizadas, identity_known: i.identidad_bloques !== null });
    return { dosis_tiempo_pct: out.dose_pct };
  },
  S04: i => {
    const out = R.thresholdReading({ discipline: 'run', plan: { title: i.titulo }, refs: {}, execution: { pace_s_km: 260 } });
    return { intencion: out.intent, umbral_observado: out.observed };
  },
  S05: i => {
    const refs = { LT2: obs('LT2', i.LT2_s_km, '2026-11-27') };
    if (i.LT1_s_km !== null) refs.LT1 = obs('LT1', i.LT1_s_km, '2026-11-27');
    const out = R.thresholdReading({ discipline: 'run', plan: { title: 'Rodaje' }, refs, execution: { pace_s_km: i.ritmo_s_km } });
    return { por_debajo_LT2: out.below.LT2, por_debajo_LT1: out.below.LT1 };
  },
  S06: i => {
    // Solo pulso medio: no hay ritmo ni potencia fiables para situar las series.
    const out = R.blockExecution({ planned: Array.from({ length: i.vueltas }, () => ({ duration_s: i.trabajo_s })), done: Array.from({ length: i.vueltas }, () => ({ duration_s: i.trabajo_s, pace_s_km: null, hr: 165 })), pauses: Array.from({ length: i.vueltas }, () => i.pausa_s), range: null });
    const thr = R.thresholdReading({ discipline: 'run', plan: { title: 'Series cortas' }, refs: { LT2: obs('LT2', 256, '2026-11-27') }, execution: { pace_s_km: null } });
    return { trabajo_s: out.work_s, pausas_s: out.pauses_s, LT2_confirmado: thr.confirmed || thr.near === 'LT2' };
  },
  S07: i => {
    const out = R.thresholdReading({ discipline: R.disciplineOf('WeightTraining'), plan: { title: 'Fuerza' }, refs: { LT2: obs('LT2', 256, '2026-11-27') }, execution: {} });
    const rpt = R.buildSessionReport({ athlete: { id: 'x' }, workout: { id: 'w1', workout_date: '2026-12-15', sport: 'WeightTraining', title: 'Fuerza', blocks: [{ type: 'runflow_meta', rpe_target: '6-7' }] }, activities: [], log: { status: 'completed', rpe: i.rpe, actual_duration_min: 45 }, reflection: { legs_load: i.piernas }, today: '2026-12-16' });
    const legsRow = rpt.athlete_view.sections.find(s => s.id === 'respuesta').rows.find(r => /piernas/.test(r.label));
    return { umbral: out.observed, piernas: Number(legsRow.value.split('/')[0]) };
  },
  S08: i => { const out = R.signalCoverage({ total_s: i.total_s, classifiable_s: i.clasificables_s }); assert.equal(out.unclassified_s, i.sin_senal_s); return { clasificados_max_s: out.classified_max_s, sin_clasificar_s: out.unclassified_s }; },
  S09: i => {
    const out = R.instructionOutcome({ variant: i.plan, stop_confirmed: i.indicacion_confirmada, performed: i.realizada });
    return { instruccion: out.instruction_followed, completa: out.complete, recuperar_pendiente: out.recover_missing };
  },
  W01: i => {
    // Semana real: dos principales completas y tres opcionales (una hecha, con carga).
    const mk = (n, optional, done, load) => ({ id: `w${n}`, workout_date: `2026-12-1${n}`, sport: 'Run', title: optional ? 'Paseo opcional' : 'Rodaje', execution_status: done ? 'completed' : 'planned', blocks: [{ type: 'central', repetitions: 1, work_value: 30, work_unit: 'm' }, { type: 'runflow_meta', ...(optional ? { optional: true } : {}) }], activities: done ? [{ id: `a${n}`, sport: optional ? 'Walk' : 'Run', duration_sec: 1800, load }] : [] });
    const ws = [mk(1, false, true, 40), mk(2, false, true, 35), mk(3, true, true, i.carga_opcional), mk(4, true, false), mk(5, true, false)];
    const b = R.weekBalance(ws, { today: '2026-12-21' });
    assert.equal(b.compliance.optional_total, i.opcionales); assert.equal(b.compliance.optional_done, i.completas_opcionales);
    return { completas_sobre_principales: `${b.compliance.completed}/${b.compliance.main_total}`, carga_opcional_contada: b.optional_load };
  },
  W02: i => {
    const w = { id: 'w', workout_date: i.fecha, sport: 'Run', title: 'Rodaje adaptado', execution_status: i.ejecutada ? 'completed' : 'planned', blocks: [{ type: 'central', repetitions: 1, work_value: 30, work_unit: 'm' }, { type: 'runflow_meta', participation: i.adaptada ? 'adapted' : null }] };
    const out = M.sessionOutcome(w, { today: i.hoy });
    return { estado: out.status === 'pending' ? 'pendiente' : out.status, completa: out.performed === 'full' };
  },
  M01: i => {
    const all = ['LT1', 'LT2'].flatMap(k => i[k].map((v, n) => obs(k, v, i.fechas[n], { protocol: i.protocolo[n] })));
    const rpt = R.buildMonthReport({ athlete: { id: 'x' }, month: i.fechas[1].slice(0, 7), observations: all });
    const card = k => rpt.metrics.cards.find(c => c.indicator === k);
    return { LT1_ganancia_s_km: card('LT1').comparison.delta, LT2_ganancia_s_km: card('LT2').comparison.delta, actualizar_zonas: rpt.updates_references };
  },
  // Contrato 1.1 (revisión del PR 204, caso 06): una variación de eficiencia o de estimación solo se compara si el
  // cierre nuevo incluye alguna sesión que no estaba en el anterior. El paquete no da la lista de sesiones: el caso
  // describe meses distintos con rodajes propios, así que cada cierre lleva sus propios identificadores.
  M02: i => {
    const series = [{ date: '2026-11-28', ref_hr: i.fc[0], pace_s_km: i.ritmo[0], runs: ['nov-1', 'nov-2'] }, { date: '2026-12-28', ref_hr: i.fc[1], pace_s_km: i.ritmo[1], runs: ['dic-1', 'dic-2'] }];
    const prior = [obs('LT1', 306, '2026-11-27'), obs('LT2', 256, '2026-11-27')]; // referencias antiguas, sin pruebas nuevas
    const rpt = R.buildMonthReport({ athlete: { id: 'x' }, month: '2026-12', observations: [...prior, ...i.evaluaciones_nuevas], efficiency: series });
    const card = k => rpt.metrics.cards.find(c => c.indicator === k);
    return { ganancia_eficiencia_s_km: rpt.metrics.efficiency.gain_s_km, delta_LT1: card('LT1').comparison ? card('LT1').comparison.delta : null, delta_LT2: card('LT2').comparison ? card('LT2').comparison.delta : null };
  },
  M03: i => {
    const out = R.compareObservations(obs(i.indicador[0], i.ritmo[0], '2026-11-27', { method: i.indicador[0].startsWith('VT') ? 'Ventilatorio' : 'Lactato' }), obs(i.indicador[1], i.ritmo[1], '2026-12-28'));
    return { comparables: out.comparable, delta: out.delta };
  },
  M04: i => {
    const out = R.seriesMonth([{ date: '2026-11-28', ref_hr: i.fc[0], pace_s_km: i.ritmo[0], runs: ['nov-1', 'nov-2'] }, { date: '2026-12-28', ref_hr: i.fc[1], pace_s_km: i.ritmo[1], runs: ['dic-1', 'dic-2'] }], { month: '2026-12', indicator: 'EFFICIENCY_HR' });
    return { delta_eficiencia: out.gain_s_km };
  },
  M05: i => {
    const all = Object.entries(i.LT2_por_fecha).map(([d, v]) => obs('LT2', v, d));
    return { LT2_aplicable_s_km: R.referenceAt(all, { indicator: 'LT2', discipline: 'run', date: i.sesion }).value };
  },
  M06: i => {
    const est = [{ date: '2026-11-30', pace_s_km: i.ritmo[0], method: i.fuente, window_from: '2026-10-20', window_to: '2026-11-30', runs: ['r1', 'r2', 'r3'] }, { date: '2026-12-31', pace_s_km: i.ritmo[1], method: i.fuente, window_from: '2026-11-20', window_to: '2026-12-31', runs: ['r3', 'r4', 'r5'] }];
    const rpt = R.buildMonthReport({ athlete: { id: 'x' }, month: '2026-12', observations: [], estimates: est });
    const card = k => rpt.metrics.cards.find(c => c.indicator === k);
    assert.equal(rpt.metrics.estimate.overlapping_windows, true);
    return { ganancia_estimada_s_km: rpt.metrics.estimate.gain_s_km, delta_LT2_medido: card('LT2').comparison ? card('LT2').comparison.delta : null, delta_LT1_medido: card('LT1').comparison ? card('LT1').comparison.delta : null };
  },
  M07: i => {
    const cfg = i.configuracion_s_km.map((v, n) => ({ id: `c${n}`, discipline: 'run', indicator: 'THRESHOLD_CONFIG', unit: 's_km', value: v, effective_date: n ? '2026-12-20' : '2026-11-20', status: 'accepted', source: 'intervals' }));
    const out = R.compareObservations(cfg[0], cfg[1]);
    const measured = [...cfg, ...i.pruebas].filter(o => R.INDICATORS[o.indicator].kind === 'measured');
    return { mejora_confirmada: out.comparable && out.delta > 0, nuevas_pruebas: measured.length + i.nuevas_actividades };
  },
  M08: i => {
    const refs = { LT2: { id: 'x', discipline: 'run', indicator: 'LT2', unit: 'ppm', value: i.referencias_carrera.LT2_ppm, effective_date: '2026-11-27', status: 'accepted' }, FTP: { id: 'f', discipline: 'ride', indicator: 'FTP', unit: 'w', value: i.ftp_w, effective_date: '2026-11-27', status: 'accepted', method: 'Test 20 min' } };
    const disc = R.disciplineOf(i.deporte === 'ciclismo' ? 'Ride' : i.deporte);
    const applicable = R.referencesAt(Object.values(refs), { discipline: disc, date: '2026-12-15' });
    return { LT2_ciclismo: applicable.LT2 ? applicable.LT2.value : null, ftp_w: applicable.FTP ? applicable.FTP.value : null };
  },
  B01: i => {
    const m = R.monthBounds(i.mes);
    return { indices_bloque_base_cero: R.periodIndices(i.dias_actividad, { start: i.inicio_bloque, end: i.fin_bloque }), indices_mes_base_cero: R.periodIndices(i.dias_actividad, m) };
  },
  B02: i => ({ estado: R.objectiveStatus({ criterion: i.criterio, observations: i.observaciones }).state }),
};

test('el paquete tiene 21 casos con identificador único', () => {
  assert.equal(CASES.length, 21);
  assert.equal(new Set(CASES.map(c => c.id)).size, 21);
});
for (const c of CASES) {
  test(`${c.id} · ${c.caso}`, () => {
    const adapter = ADAPT[c.id];
    assert.ok(adapter, `Falta el adaptador de ${c.id}`);
    const got = adapter(c.entrada);
    for (const [k, v] of Object.entries(c.esperado)) assert.deepEqual(got[k], v, `${c.id}.${k}: esperado ${JSON.stringify(v)}, obtenido ${JSON.stringify(got[k])}`);
  });
}
