// Estado SINTÉTICO para probar los informes de entrenamiento (sesión, semana, mes, mesociclo y temporada).
// Parte del estado de la experiencia móvil (scripts/fixtures/atleta-movil-demo.cjs, seis perfiles inventados) y añade:
//   - dos semanas anteriores publicadas con sesiones enlazadas a sus actividades, valoraciones y reflexiones;
//   - referencias de umbral ficticias (lactato de Marta, FTP de Nerea) en el registro nuevo;
//   - temporadas y mesociclos cerrados para Aitor y Marta.
// Casos pedidos por el encargo: plan B autorizado (Aitor), umbrales medidos comparables (Marta), datos insuficientes
// (Iker, trail sin pruebas ni rodajes válidos para el modelo). Nadie real: nombres, correos y cifras inventados.
// Uso: node scripts/fixtures/informes-demo.cjs /tmp/rf-informes [AAAA-MM-DD]
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const out = process.argv[2];
if (!out) { console.error('Indica la carpeta de salida.'); process.exit(1); }
const TODAY = process.argv[3] || '2027-01-02';
execFileSync(process.execPath, [path.join(__dirname, 'atleta-movil-demo.cjs'), out, TODAY], { stdio: 'ignore' });
const file = path.join(out, 'demo-state.json');
const state = JSON.parse(fs.readFileSync(file, 'utf8'));
const add = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const id = () => crypto.randomUUID();
const clone = x => JSON.parse(JSON.stringify(x));
const sportKey = s => (/ride/i.test(s) ? 'ride' : /weight/i.test(s) ? 'gym' : /soccer/i.test(s) ? 'soccer' : /walk/i.test(s) ? 'walk' : 'run');
const A = key => state.athletes.find(a => a.id === `a-${key}`);
const W = A('demo').week.week_start; // lunes de la semana actual

// ---------- Semanas anteriores publicadas con sus actividades enlazadas ----------
for (const a of state.athletes) {
  a.microcycles = [];
  for (const back of [2, 1]) {
    const ws = add(W, -7 * back);
    const workouts = a.week.workouts.map((w, i) => ({ ...clone(w), id: id(), workout_date: add(ws, i) }));
    a.microcycles.push({ id: `w-${a.id}-${ws}`, week_start: ws, week_type: back === 2 ? 'Desarrollo' : 'Descarga', title: a.week.title, coach_comment: a.week.coach_comment, target_load: 200, status: 'published', published_at: `${ws}T08:00:00Z`, workouts });
    for (const w of workouts) {
      const acts = state.activities.filter(x => x.athlete_id === a.id && x.activity_date.slice(0, 10) === w.workout_date && sportKey(x.sport) === sportKey(w.sport) && !x.workout_id);
      if (acts[0] && !/descanso/i.test(w.title)) acts[0].workout_id = w.id;
    }
  }
}
const week = (key, back) => A(key).microcycles.find(m => m.week_start === add(W, -7 * back));
const log = (athleteId, w, extra) => state.manual_logs.push({ id: id(), athlete_id: athleteId, workout_id: w.id, intervals_activity_id: null, status: 'completed', actual_duration_min: w.planned_duration_min, rpe: 5, feeling: 'bien', pain: null, pain_area: null, comment: null, created_at: `${w.workout_date}T20:00:00Z`, ...extra });
const reflection = (athleteId, w, extra) => { state.session_reflections = state.session_reflections || []; state.session_reflections.push({ id: id(), athlete_id: athleteId, workout_id: w.id, activity_id: null, ref_key: `w:${w.id}`, legs_load: null, strength_focus: null, plan_variant: null, instruction_followed: null, planned_reps: null, done_reps: null, dose_pct: null, private_note: null, updated_at: `${w.workout_date}T20:05:00Z`, ...extra }); };

// ---------- Aitor (principiante): plan B autorizado, bloque y temporada cerrados ----------
{
  const a = A('demo'), wk = week('demo', 1);
  const fri = wk.workouts.find(w => w.workout_date === add(wk.week_start, 4)); // viernes con alternativas B y C
  log(a.id, fri, { status: 'partial', actual_duration_min: 25, rpe: 5, feeling: 'normal', comment: 'Hice el plan B, me costaba.' });
  reflection(a.id, fri, { plan_variant: 'B', planned_reps: 6, done_reps: 5, instruction_followed: true, dose_pct: 83, legs_load: 3, private_note: 'NOTA PRIVADA DE PRUEBA: no debe salir nunca' });
  const tue = wk.workouts.find(w => w.workout_date === add(wk.week_start, 1));
  log(a.id, tue, { rpe: 4, feeling: 'bien' });
  a.seasons = [{ id: 'season-demo-2026', name: 'Temporada de iniciación 2026', start_date: '2026-10-19', end_date: '2026-12-27', status: 'completed', season_objective: 'De alternar a correr seguido' }];
  a.mesocycles = [{ id: 'meso-demo-1', macrocycle_id: 'macro-demo', name: 'Más tiempo a ritmo cómodo', start_date: '2026-11-23', end_date: '2026-12-20', duration_weeks: 4, primary_adaptation: 'Más tiempo a ritmo cómodo', success_criteria: 'Rodaje cómodo de 30 min seguidos\nFuerza en casa todas las semanas' }];
}

// ---------- Marta (asfalto): umbrales medidos comparables y series de 3 × 8 min ----------
{
  const a = A('experimentado');
  const wk = week('experimentado', 2); // semana del 14 al 20 de diciembre
  const tue = wk.workouts.find(w => w.workout_date === add(wk.week_start, 1));
  Object.assign(tue, { title: 'Tres series de 8 minutos', summary: '3 × 8 min a ritmo umbral con 2 min de trote', session_objective: 'Sostener un esfuerzo cerca del segundo umbral (LT2).', planned_duration_min: 50, planned_load: 65,
    blocks: [{ type: 'warmup', duration_min: 12, target: 'Z1-Z2' }, { type: 'central', repetitions: 3, work_value: 8, work_unit: 'm', target: '4:14-4:18', recovery_value: 2, recovery_unit: 'm', recovery_target: 'Trote' }, { type: 'cooldown', duration_min: 10, target: 'Z1' }, { type: 'runflow_meta', rpe_target: '6-7', threshold_link: 'LT2' }] });
  const act = state.activities.find(x => x.athlete_id === a.id && x.workout_id === tue.id) || state.activities.find(x => x.athlete_id === a.id && x.activity_date.slice(0, 10) === tue.workout_date);
  act.workout_id = tue.id; act.name = 'Series 3 × 8'; act.duration_sec = 3000; act.distance_m = 10400; act.avg_hr = 152;
  const iv = (type, start, sec, dist, hr) => ({ type, start_time: start, end_time: start + sec, elapsed_time: sec, moving_time: sec, distance: dist, average_heartrate: hr });
  act.raw_summary = { ...act.raw_summary, moving_time: 3000, distance: 10400, start_date_local: `${tue.workout_date}T18:00:00`, lthr: 160, threshold_pace: 3.906,
    icu_intervals: [iv('WARMUP', 0, 720, 2200, 130), iv('WORK', 720, 480, 1861, 156), iv('RECOVERY', 1200, 120, 320, 140), iv('WORK', 1320, 480, 1882.4, 158), iv('RECOVERY', 1800, 120, 320, 141), iv('WORK', 1920, 480, 1904.8, 161), iv('COOLDOWN', 2400, 600, 1900, 135)] };
  log(a.id, tue, { rpe: 8, feeling: 'normal', comment: 'La última se me fue un poco.' });
  reflection(a.id, tue, { legs_load: 3 });
  const P = { discipline: 'run', method: 'Lactato en sangre', protocol: 'Escalonado 1 km · P1', protocol_version: '1', source: 'Informe de laboratorio (ficticio)', terrain: 'pista', unit: 's_km', quality: 'valida', status: 'accepted', approved_by: 'coach@ejemplo.test', limitations: 'Datos ficticios de prueba.' };
  state.threshold_observations = [
    { id: id(), athlete_id: a.id, indicator: 'LT1', value: 306, pace_s_km: 306, hr_ppm: 138, effective_date: '2026-11-27', recorded_at: '2026-11-28T10:00:00Z', approved_at: '2026-11-28T10:00:00Z', valid_from: '2026-11-27', ...P },
    { id: id(), athlete_id: a.id, indicator: 'LT2', value: 256, pace_s_km: 256, hr_ppm: 158, effective_date: '2026-11-27', recorded_at: '2026-11-28T10:00:00Z', approved_at: '2026-11-28T10:00:00Z', valid_from: '2026-11-27', ...P },
    { id: id(), athlete_id: a.id, indicator: 'LT1', value: 299, pace_s_km: 299, hr_ppm: 139, effective_date: '2026-12-28', recorded_at: '2026-12-29T10:00:00Z', approved_at: '2026-12-29T10:00:00Z', valid_from: '2026-12-28', ...P },
    { id: id(), athlete_id: a.id, indicator: 'LT2', value: 252, pace_s_km: 252, hr_ppm: 158, effective_date: '2026-12-28', recorded_at: '2026-12-29T10:00:00Z', approved_at: '2026-12-29T10:00:00Z', valid_from: '2026-12-28', ...P },
  ];
  a.mesocycles = [{ id: 'meso-marta-1', macrocycle_id: 'macro-marta', name: 'Umbral y volumen', start_date: '2026-11-23', end_date: '2026-12-20', duration_weeks: 4, primary_adaptation: 'Subir el segundo umbral sin perder volumen', success_criteria: 'Mejorar el ritmo en LT1\nTirada larga de 80 min cómoda' }];
  a.seasons = [{ id: 'season-marta-2027', name: 'Temporada 2027', start_date: '2026-11-23', end_date: '2027-05-30', status: 'active', season_objective: 'Bajar de 40 min en 10K' }];
}

// ---------- Nerea (bici): FTP medido, sin mezclar referencias de carrera ----------
{
  const a = A('ciclista');
  const F = { discipline: 'ride', indicator: 'FTP', method: 'Test de 20 minutos', protocol: 'FTP 20 min × 0,95', protocol_version: '1', source: 'Potenciómetro (ficticio)', terrain: 'rodillo', unit: 'w', quality: 'valida', status: 'accepted', approved_by: 'coach@ejemplo.test' };
  state.threshold_observations.push(
    { id: id(), athlete_id: a.id, value: 230, power_w: 230, hr_ppm: 162, effective_date: '2026-11-20', recorded_at: '2026-11-20T19:00:00Z', approved_at: '2026-11-21T09:00:00Z', ...F },
    { id: id(), athlete_id: a.id, value: 238, power_w: 238, hr_ppm: 163, effective_date: '2026-12-18', recorded_at: '2026-12-18T19:00:00Z', approved_at: '2026-12-19T09:00:00Z', ...F },
  );
  for (const x of state.activities.filter(x => x.athlete_id === a.id)) x.raw_summary.icu_average_watts = x.avg_hr > 140 ? 196 : 168;
}

// ---------- Laura (fuerza): piernas cargadas tras la clase y rodaje costoso al día siguiente ----------
{
  const a = A('fuerza'), wk = week('fuerza', 1);
  const mon = wk.workouts.find(w => w.workout_date === wk.week_start);
  const tue = wk.workouts.find(w => w.workout_date === add(wk.week_start, 1));
  log(a.id, mon, { actual_duration_min: 55, rpe: 7, feeling: 'normal' });
  reflection(a.id, mon, { legs_load: 4, strength_focus: ['sentadilla', 'cargas_pesadas'] });
  log(a.id, tue, { actual_duration_min: 40, rpe: 6, feeling: 'mal', comment: 'Piernas pesadas.' });
}

// ---------- Jon (fútbol, menor): carga del club y partido; sin referencias de adultos ----------
{
  const a = A('futbol');
  a.profile.minor = true; a.profile.birth_date = '2011-05-10';
  const wk = week('futbol', 1);
  const sat = wk.workouts.find(w => w.workout_date === add(wk.week_start, 5));
  log(a.id, sat, { actual_duration_min: 80, rpe: 8, feeling: 'bien' });
}

// ---------- Iker (trail): datos insuficientes (sin pruebas; subidas con mucho desnivel) ----------
// Se deja como está: las actividades del perfil tienen 450–1100 m de desnivel y el modelo de campo las descarta.

fs.writeFileSync(file, JSON.stringify(state, null, 2));
console.log(`Estado de informes escrito en ${out} (hoy ${TODAY}, semana ${W}).`);
