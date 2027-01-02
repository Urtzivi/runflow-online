// RunFlow · Informes: los 25 escenarios de la «Filosofía de análisis y aprendizaje» (PR 204).
// Datos ficticios. Cada escenario devuelve la entrada de buildSessionReport (o de buildWeekReport en el 24).
// Lo usan scripts/test-informes-escenarios.cjs y scripts/informes-escenarios-ejemplos.cjs (documentación).
'use strict';
const athlete = { id: 'ficticio', name: 'Deportista ficticio' };
const obs = (indicator, value, date = '2026-11-27', patch = {}) => ({ id: `${indicator}-${date}-${value}`, discipline: 'run', indicator, unit: 's_km', value, effective_date: date, status: 'accepted', method: 'Lactato', protocol: 'P1', protocol_version: '1', terrain: 'llano', hr_ppm: indicator === 'LT1' ? 150 : 168, ...patch });
const REFS = [obs('LT1', 300), obs('LT2', 256)];
// Zonas aprobadas de ritmo (s/km): la zona 2 contiene LT1 (5:00) y la 4 contiene LT2 (4:16).
const ZONES = { pace: [{ n: 1, min_pace_sec: 330, max_pace_sec: 420 }, { n: 2, min_pace_sec: 296, max_pace_sec: 329 }, { n: 3, min_pace_sec: 266, max_pace_sec: 295 }, { n: 4, min_pace_sec: 250, max_pace_sec: 265 }, { n: 5, min_pace_sec: 200, max_pace_sec: 249 }] };

function session({ title, sport = 'Run', meta = {}, reps = null, range = null, observations = REFS, log = { status: 'completed', actual_duration_min: 50, rpe: 5 }, reflection = null, activity = {}, noActivity = false, rpe_target = null, zones = ZONES, previous = null, learning = {}, date = '2026-12-15', duration_min = 50, minor = false }) {
  const m = { type: 'runflow_meta', ...meta, ...(rpe_target ? { rpe_target } : {}) };
  const blocks = reps ? { segmentation: 'intervals', blocks: reps.flatMap((x, i) => [
    // Una serie no realizada queda en el plan (kind work, duración prevista) pero no como trabajo real.
    x.missing ? { n: i + 1, main_work: false, kind: 'work', planned_duration_seconds: x.pd ?? 300, duration_seconds: null } : { n: i + 1, main_work: true, kind: 'work', duration_seconds: x.d ?? 300, planned_duration_seconds: x.pd ?? x.d ?? 300, pace_sec_per_km: x.p ?? null, average_hr: x.hr ?? null, target: range ? { pace: range } : null },
    ...(x.missing ? [] : [{ kind: 'recovery', duration_seconds: 120 }]),
  ]) } : null;
  return {
    athlete: { ...athlete, minor }, today: '2027-01-02', cutoff: '2027-01-02T12:00:00Z', log, reflection, observations, zones, previous, learning,
    workout: { id: 'w', title, sport, workout_date: date, planned_duration_min: duration_min, manual_log: log, execution_status: log ? log.status : 'planned', blocks: [{ type: 'central', repetitions: reps ? reps.length : 1 }, m] },
    activities: noActivity ? [] : [{ id: 'a', sport, activity_date: date, duration_sec: duration_min * 60, distance_m: 10000, avg_hr: 145, ...activity }],
    blocks,
  };
}
const rep = (p, n, extra = {}) => Array.from({ length: n }, () => ({ p, ...extra }));

const SCENARIOS = [
  ['01', 'LT1 correcto', () => session({ title: 'Bloques en LT1', meta: { threshold_link: 'LT1' }, reps: rep(305, 3, { d: 600 }), range: { min: 298, max: 312 }, log: { status: 'completed', actual_duration_min: 60, rpe: 4 }, rpe_target: '3-5' })],
  ['02', 'LT1 realizado cerca de LT2 con evidencia', () => session({ title: 'Bloques en LT1', meta: { threshold_link: 'LT1' }, reps: rep(258, 3, { d: 600 }), range: { min: 298, max: 312 }, log: { status: 'completed', actual_duration_min: 60, rpe: 7 }, rpe_target: '3-5' })],
  ['03', 'LT1 demasiado intenso sin evidencia de otro umbral', () => session({ title: 'Bloques en LT1', meta: { threshold_link: 'LT1' }, reps: rep(285, 3, { d: 600 }), range: { min: 298, max: 312 }, zones: null, log: { status: 'completed', actual_duration_min: 60, rpe: 6 }, rpe_target: '3-5' })],
  ['04', 'LT2 demasiado lento', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: rep(270, 3, { d: 480 }), range: { min: 252, max: 260 }, log: { status: 'completed', actual_duration_min: 50, rpe: 6 }, rpe_target: '7-8' })],
  ['05', 'VO2máx correcto', () => session({ title: 'Series VO2máx 6 x 3 min', meta: { stimulus: 'vo2max' }, reps: rep(232, 6, { d: 180 }), range: { min: 228, max: 236 }, log: { status: 'completed', actual_duration_min: 45, rpe: 8 }, rpe_target: '8-9' })],
  ['06', 'VO2máx con pérdida progresiva', () => session({ title: 'Series VO2máx 6 x 3 min', meta: { stimulus: 'vo2max' }, reps: [{ p: 233, d: 180 }, { p: 236, d: 180 }, { p: 242, d: 180 }, { missing: true, pd: 180 }, { missing: true, pd: 180 }, { missing: true, pd: 180 }], range: { min: 228, max: 236 }, log: { status: 'partial', actual_duration_min: 30, rpe: 9 }, reflection: { plan_variant: 'A', planned_reps: 6, done_reps: 3 }, rpe_target: '8-9' })],
  ['07', 'Repeticiones cortas con retraso del pulso', () => session({ title: 'Series VO2máx 10 x 1 min', meta: { stimulus: 'vo2max' }, reps: rep(225, 10, { d: 60, hr: 150 }), range: { min: 220, max: 230 }, log: { status: 'completed', actual_duration_min: 40, rpe: 8 }, rpe_target: '8-9' })],
  ['08', 'Regenerativo demasiado intenso', () => session({ title: 'Rodaje regenerativo', meta: { stimulus: 'recuperacion_activa' }, activity: { avg_pace_s_km: 285, avg_hr: 158 }, log: { status: 'completed', actual_duration_min: 40, rpe: 5 }, rpe_target: '2-3', duration_min: 40 })],
  ['09', 'Tirada larga con deriva cardiaca', () => session({ title: 'Tirada larga', meta: { stimulus: 'base_aerobica', secondary_stimuli: ['durabilidad'] }, activity: { avg_pace_s_km: 320, avg_hr: 146, raw_summary: { decoupling: 7.4 } }, log: { status: 'completed', actual_duration_min: 100, rpe: 5 }, rpe_target: '3-5', duration_min: 100 })],
  ['10', 'Sesión interrumpida siguiendo instrucciones', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: [{ p: 256, d: 480 }, { missing: true, pd: 480 }, { missing: true, pd: 480 }], range: { min: 252, max: 260 }, log: { status: 'partial', actual_duration_min: 20, rpe: 6 }, reflection: { plan_variant: 'stop', planned_reps: 3, done_reps: 1 }, rpe_target: '7-8' })],
  ['11', 'Plan B autorizado y ejecutado', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2', alternatives: [{ variant: 'B', label: 'Plan B: rodaje suave 40 min' }] }, log: { status: 'completed', actual_duration_min: 40, rpe: 3 }, reflection: { plan_variant: 'B', instruction_followed: true }, rpe_target: '7-8', activity: { avg_pace_s_km: 330 } })],
  ['12', 'Sesión sin frecuencia cardiaca', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: rep(255, 3, { d: 480 }), range: { min: 252, max: 260 }, activity: { avg_hr: null }, log: { status: 'completed', actual_duration_min: 50, rpe: 7 }, rpe_target: '7-8' })],
  ['13', 'Sin referencias individuales válidas', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: rep(255, 3, { d: 480 }), observations: [], log: { status: 'completed', actual_duration_min: 50, rpe: 7 }, rpe_target: '7-8' })],
  ['14', 'Trail con gran desnivel y ritmo no representativo', () => session({ title: 'Trail subida larga', sport: 'TrailRun', meta: { stimulus: 'trail_resistencia_subida' }, activity: { distance_m: 12000, elevation_gain_m: 900, avg_pace_s_km: 540 }, log: { status: 'completed', actual_duration_min: 110, rpe: 5 }, rpe_target: '4-6', duration_min: 110 })],
  ['15', 'Ciclismo con potencia y referencias propias', () => session({ title: 'Bici sweet spot 3 x 12', sport: 'Ride', meta: { stimulus: 'bici_sweet_spot' }, observations: [{ id: 'ftp', discipline: 'ride', indicator: 'FTP', unit: 'w', value: 250, effective_date: '2026-11-20', status: 'accepted', method: 'Test 20 min', protocol: 'FTP20', protocol_version: '1' }], activity: { raw_summary: { icu_work_watts: 228 } }, log: { status: 'completed', actual_duration_min: 75, rpe: 6 }, rpe_target: '6-7', duration_min: 75 })],
  ['16', 'Fuerza con frecuencia cardiaca elevada', () => session({ title: 'Fuerza general', sport: 'WeightTraining', meta: { stimulus: 'fuerza_general' }, activity: { avg_hr: 152, distance_m: null }, log: { status: 'completed', actual_duration_min: 45, rpe: 6 }, rpe_target: '6-7', duration_min: 45 })],
  ['17', 'Fútbol juvenil intermitente', () => session({ title: 'Entrenamiento fútbol', sport: 'Soccer', minor: true, meta: { stimulus: 'futbol_resistencia_intermitente' }, observations: [], activity: { avg_hr: 165, distance_m: 6000 }, log: { status: 'completed', actual_duration_min: 75, rpe: 6 }, rpe_target: '5-7', duration_min: 75 })],
  ['18', 'Principiante caminar-correr', () => session({ title: 'Caminar y correr 8 x (1 min + 2 min)', meta: { stimulus: 'base_aerobica' }, observations: [], zones: null, activity: { avg_pace_s_km: 480, avg_hr: 138, distance_m: 4000 }, log: { status: 'completed', actual_duration_min: 30, rpe: 4 }, rpe_target: '3-5', duration_min: 30 })],
  ['19', 'Sesión con varios estímulos', () => session({ title: 'Rodaje suave + rectas', meta: { stimulus: 'base_aerobica', secondary_stimuli: ['velocidad_neuromuscular'] }, reps: rep(200, 6, { d: 20 }), activity: { avg_pace_s_km: 318, avg_hr: 142 }, log: { status: 'completed', actual_duration_min: 50, rpe: 4 }, rpe_target: '3-4' })],
  ['20', 'Sesión completa que no cumple el objetivo', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: rep(240, 3, { d: 480 }), range: { min: 252, max: 260 }, zones: null, log: { status: 'completed', actual_duration_min: 50, rpe: 9 }, rpe_target: '7-8' })],
  ['21', 'Sesión parcial que cumple el objetivo adaptado', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2', alternatives: [{ variant: 'C', label: 'Plan C: 2 series' }] }, reps: [{ p: 256, d: 480 }, { p: 255, d: 480 }, { missing: true, pd: 480 }], range: { min: 252, max: 260 }, log: { status: 'partial', actual_duration_min: 38, rpe: 7 }, reflection: { plan_variant: 'C', planned_reps: 3, done_reps: 2, instruction_followed: true }, rpe_target: '7-8' })],
  ['22', 'Pulso, ritmo y RPE contradictorios', () => session({ title: 'Rodaje suave', meta: { stimulus: 'base_aerobica' }, activity: { avg_pace_s_km: 320, avg_hr: 162 }, log: { status: 'completed', actual_duration_min: 50, rpe: 8 }, rpe_target: '3-4' })],
  ['23', 'Sesión comparable con mejora aparente en otras condiciones', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: rep(254, 3, { d: 480 }), range: { min: 252, max: 260 }, activity: { raw_summary: { average_temp: 8 } }, previous: { date: '2026-11-10', text: 'las series fueron 4 s/km más rápidas con un esfuerzo parecido.', conditions: { temp_c: 24 } }, log: { status: 'completed', actual_duration_min: 50, rpe: 7 }, rpe_target: '7-8' })],
  ['25', 'Información insuficiente', () => session({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, noActivity: true, log: null, rpe_target: '7-8', date: '2026-12-30' })],
];

// 24 · semana de descarga realizada correctamente (informe semanal).
function deloadWeek() {
  const day = (d, title, min, rpe, extra = {}) => ({ id: `w${d}`, title, sport: 'Run', workout_date: `2026-12-${d}`, execution_status: 'completed', planned_duration_min: min, manual_log: { status: 'completed', actual_duration_min: min, rpe }, actual: { duration_min: min }, blocks: [{ type: 'central' }, { type: 'runflow_meta', rpe_target: '2-4', ...extra }] });
  return {
    athlete, today: '2027-01-02', cutoff: '2027-01-02T12:00:00Z', next_week_published: true,
    week: { week_start: '2026-12-14', phase: 'descarga', week_type: 'descarga', planned_load_change_pct: -35, workouts: [day(14, 'Rodaje suave', 40, 3, { stimulus: 'base_aerobica' }), day(16, 'Rodaje suave + rectas', 40, 3, { stimulus: 'base_aerobica', secondary_stimuli: ['velocidad_neuromuscular'] }), day(18, 'Fuerza general', 30, 4, { stimulus: 'fuerza_general' }), day(20, 'Rodaje largo suave', 60, 3, { stimulus: 'base_aerobica' })] },
    previous_week: { minutes: 260, load: 310 },
    session_reports: [],
  };
}

module.exports = { SCENARIOS, deloadWeek, session, REFS, ZONES, obs };
