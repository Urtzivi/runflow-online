// Estado de demostración SINTÉTICO para probar la experiencia móvil del deportista (capturas, simulación y pruebas
// manuales). Seis perfiles inventados: principiante (u-demo), experimentado, trail, ciclismo, fuerza dirigida y fútbol.
// Uso: node scripts/fixtures/atleta-movil-demo.cjs /tmp/rf-demo [AAAA-MM-DD]
//      DEMO_MODE=1 DATA_DIR=/tmp/rf-demo PORT=8799 node server.js      (cookie rf_demo_user=<usuario>)
// Nadie real: nombres, correos y cifras inventados. No lee ni escribe data/.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const out = process.argv[2];
if (!out) { console.error('Indica la carpeta de salida.'); process.exit(1); }
const TODAY = process.argv[3] || new Date().toISOString().slice(0, 10);
const add = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monday = iso => { const d = new Date(`${iso}T12:00:00Z`); return add(iso, -((d.getUTCDay() + 6) % 7)); };
const id = () => crypto.randomUUID();
const W = monday(TODAY);
const yesterday = add(TODAY, -1);
const clone = x => JSON.parse(JSON.stringify(x));

// ---------- Sesiones tipo ----------
const rest = { sport: 'Run', title: 'Descanso', summary: 'Descanso completo', planned_load: 0, planned_duration_min: 0, blocks: [] };
const walkRun = (reps, run, walk, meta = {}) => ({
  sport: 'Run', title: 'Caminar y correr', summary: `${reps} × (${run} min corriendo suave + ${walk} min andando)`,
  planned_duration_min: 10 + reps * (run + walk), planned_load: 22,
  session_objective: 'Sumar minutos corriendo sin acabar cansado.', purpose: 'Crear el hábito y que las piernas se acostumbren al impacto.',
  blocks: [
    { type: 'warmup', duration_min: 5, target: 'Caminar', kind: 'walk' },
    { type: 'central', repetitions: reps, work_value: run, work_unit: 'm', target: 'Correr suave, puedes hablar', recovery_value: walk, recovery_unit: 'm', recovery_target: 'Caminar', recovery_kind: 'walk' },
    { type: 'cooldown', duration_min: 5, target: 'Caminar', kind: 'walk' },
    { type: 'runflow_meta', rpe_target: '3-4', ...meta },
  ],
});
const easyRun = (min, title = 'Rodaje suave') => ({ sport: 'Run', title, summary: `${min} min en Z2`, planned_duration_min: min, planned_load: Math.round(min * 0.8), blocks: [{ type: 'warmup', duration_min: 10, target: 'Z1' }, { type: 'central', repetitions: 1, work_value: min - 20, work_unit: 'm', target: 'Z2', recovery_value: 0, recovery_unit: 'm', recovery_target: '' }, { type: 'cooldown', duration_min: 10, target: 'Z1' }, { type: 'runflow_meta', rpe_target: '3-4' }] });
const intervals = { sport: 'Run', title: '6 × 1000 m a ritmo 10K', summary: '6 × 1000 m con 2 min de trote', planned_duration_min: 60, planned_load: 70, blocks: [{ type: 'warmup', duration_min: 15, target: 'Z1-Z2' }, { type: 'central', repetitions: 6, work_value: 1, work_unit: 'km', target: 'Z4', recovery_value: 2, recovery_unit: 'm', recovery_target: 'Z1' }, { type: 'cooldown', duration_min: 10, target: 'Z1' }, { type: 'runflow_meta', rpe_target: '7-8', alternatives: [{ variant: 'B', label: 'Plan B', text: 'Si las piernas no responden: 4 × 1000 m.' }] }] };
const trailLong = { sport: 'TrailRun', title: 'Trail largo', summary: '2 h por montaña, subidas andando si el pulso pasa de Z3', planned_duration_min: 120, planned_load: 130, blocks: [{ type: 'steady', duration_min: 120, target: 'Z2 · subidas andando' }, { type: 'runflow_meta', rpe_target: '5-6' }] };
const hills = { sport: 'TrailRun', title: 'Cuestas', summary: '8 × 90 s en cuesta, bajada trotando', planned_duration_min: 55, planned_load: 65, blocks: [{ type: 'warmup', duration_min: 15, target: 'Z2' }, { type: 'central', repetitions: 8, work_value: 90, work_unit: 's', target: 'Z4 en cuesta', recovery_value: 2, recovery_unit: 'm', recovery_target: 'Bajar trotando' }, { type: 'cooldown', duration_min: 10, target: 'Z1' }, { type: 'runflow_meta', rpe_target: '7' }] };
const ride = (min, title = 'Bici suave') => ({ sport: 'Ride', title, summary: `${min} min de rodillo o carretera en Z2`, planned_duration_min: min, planned_load: Math.round(min * 0.7), blocks: [{ type: 'steady', duration_min: min, target: 'Z2' }, { type: 'runflow_meta', rpe_target: '3-4' }] });
const guidedGym = (start = '18:00') => ({ sport: 'WeightTraining', title: 'Clase de fuerza', summary: 'Clase dirigida en el gimnasio', planned_duration_min: 55, planned_load: 40, blocks: [{ type: 'runflow_meta', guided_gym: true, start_local: start, rpe_target: '5-6' }] });
const homeStrength = { sport: 'WeightTraining', title: 'Fuerza en casa', summary: 'Circuito de 30 min: sentadilla, puente de glúteo, plancha, elevación de talones', planned_duration_min: 30, planned_load: 18, session_objective: 'Piernas más fuertes para correr.', blocks: [{ type: 'runflow_meta', rpe_target: '5-6' }] };
const walkOpt = { sport: 'Walk', title: 'Paseo opcional', summary: '40 min caminando a ritmo vivo', planned_duration_min: 40, planned_load: 10, blocks: [{ type: 'runflow_meta', optional: true }] };
const football = (title = 'Entrenamiento de equipo') => ({ sport: 'Soccer', title, summary: 'Entrenamiento con el equipo', planned_duration_min: 90, planned_load: 60, blocks: [{ type: 'runflow_meta', rpe_target: '6-7' }] });

// ---------- Perfiles ----------
// act: sesiones de las últimas 10 semanas (días de la semana, minutos, ritmo s/km, pulso, desnivel m, deporte).
const PROFILES = [
  { key: 'demo', name: 'Aitor Demo', level: 'Iniciación', objective: 'Correr 30 minutos seguidos', goal: 'Carrera popular 5K', weekTitle: 'Sumar minutos corriendo sin prisa',
    plan: [rest, walkRun(6, 2, 1), homeStrength, walkRun(6, 2, 1), walkRun(6, 2, 1, { alternatives: [{ variant: 'B', label: 'Plan B', text: 'Si te cuesta: 5 repeticiones en lugar de 6.' }, { variant: 'C', label: 'Plan C', text: 'Si sigue costando: 30 min caminando.' }] }), walkOpt, walkRun(5, 3, 1)],
    act: wk => [1, 3, 6].map(d => ({ d, min: 26 + (10 - wk) * 1.2, pace: 455 - (10 - wk) * 4, hr: 142 - Math.round((10 - wk) * 0.6), elev: 10, sport: 'Run', name: 'Caminar y correr' })),
    loggedYesterday: { status: 'completed', actual_duration_min: 28, rpe: 4, feeling: 'bien', comment: 'Me ha costado menos que el martes.' } },
  { key: 'experimentado', name: 'Marta Ejemplo', level: 'Avanzado', objective: 'Bajar de 40 min en 10K', goal: '10K en ruta', weekTitle: 'Calidad y volumen estable',
    plan: [rest, intervals, easyRun(50), easyRun(45, 'Rodaje + técnica'), rest, easyRun(80, 'Tirada larga'), easyRun(40, 'Regenerativo')],
    act: wk => [{ d: 1, min: 60, pace: 250, hr: 162 }, { d: 2, min: 50, pace: 300, hr: 140 }, { d: 3, min: 45, pace: 298, hr: 141 }, { d: 5, min: 80 + (10 - wk), pace: 305, hr: 143 }].map(x => ({ ...x, elev: 40, sport: 'Run', name: x.min >= 80 ? 'Tirada larga' : x.hr > 150 ? 'Series' : 'Rodaje' })),
    loggedYesterday: { status: 'partial', actual_duration_min: 30, rpe: 7, feeling: 'normal', comment: 'Corté antes: gemelo cargado.', pain: 3, pain_area: 'gemelo izquierdo' } },
  { key: 'trail', name: 'Iker Prueba', level: 'Intermedio', objective: 'Trail de 30 km', goal: 'Trail 30 km', weekTitle: 'Subidas y tirada larga',
    plan: [rest, hills, easyRun(50), homeStrength, rest, trailLong, easyRun(45, 'Rodaje por pista')],
    act: wk => [{ d: 1, min: 55, pace: 390, hr: 150, elev: 450 }, { d: 2, min: 50, pace: 340, hr: 138, elev: 120 }, { d: 5, min: 110 + wk, pace: 480, hr: 142, elev: 1100 }].map(x => ({ ...x, sport: 'TrailRun', name: x.elev > 800 ? 'Trail largo' : 'Monte' })) },
  { key: 'ciclista', name: 'Nerea Ficticia', level: 'Intermedio', objective: 'Marcha cicloturista', goal: 'Marcha 120 km', weekTitle: 'Volumen aeróbico en bici',
    plan: [rest, ride(75), homeStrength, ride(60, 'Bici con cambios de ritmo'), rest, ride(150, 'Salida larga'), ride(45, 'Rodillo suave')],
    act: wk => [{ d: 1, min: 75, hr: 132 }, { d: 3, min: 60, hr: 145 }, { d: 5, min: 140 + wk * 2, hr: 135 }].map(x => ({ ...x, pace: 120, elev: 600, sport: 'Ride', name: 'Bici' })) },
  { key: 'fuerza', name: 'Laura Simulada', level: 'Intermedio', objective: 'Ganar fuerza y correr sin molestias', goal: 'Carrera de 10K', weekTitle: 'Clases de fuerza y rodajes suaves',
    plan: [guidedGym('18:00'), easyRun(40), guidedGym('19:00'), easyRun(45), guidedGym('18:00'), { ...easyRun(30), blocks: [...easyRun(30).blocks.slice(0, -1), { type: 'runflow_meta', optional: true }] }, rest],
    act: wk => [{ d: 1, min: 40, pace: 360, hr: 140 }, { d: 3, min: 45, pace: 355, hr: 141 }].map(x => ({ ...x, elev: 30, sport: 'Run', name: 'Rodaje' })).concat([0, 2, 4].map(d => ({ d, min: 55, hr: 118, pace: null, elev: 0, sport: 'WeightTraining', name: 'Clase de fuerza' }))) },
  { key: 'futbol', name: 'Jon Inventado', level: 'Juvenil', objective: 'Llegar bien a los partidos', goal: 'Liga', weekTitle: 'Semana de partido',
    plan: [rest, football(), homeStrength, football(), rest, football('Partido'), rest],
    act: wk => [1, 3].map(d => ({ d, min: 90, hr: 148, pace: null, elev: 0, sport: 'Soccer', name: 'Entrenamiento' })).concat([{ d: 5, min: 80, hr: 160, pace: null, elev: 0, sport: 'Soccer', name: 'Partido' }]) },
];

const zones = {
  hr: [['Z1 Recuperación', 100, 125], ['Z2 Aeróbica', 126, 145], ['Z3 Tempo', 146, 158], ['Z4 Umbral', 159, 170], ['Z5 Alta intensidad', 171, 186]].map(([name, min_value, max_value]) => ({ name, min_value, max_value })),
  pace: [['Z1 Recuperación', '09:30', '08:30'], ['Z2 Aeróbica', '08:30', '07:40'], ['Z3 Tempo', '07:40', '07:00'], ['Z4 Umbral', '07:00', '06:30'], ['Z5 VO2', '06:30', '05:50']].map(([name, slow_pace, fast_pace]) => ({ name, slow_pace, fast_pace })),
};

const state = { users: [], athletes: [], coach_athletes: [], manual_logs: [], messages: [], activities: [], daily_metrics: [], performance_snapshots: [], activity_reviews: [] };
state.users.push({ id: 'u-coach', email: 'coach@ejemplo.test', password: 'demo', display_name: 'Entrenador Demo', roles: ['coach'], athlete_id: null });

for (const p of PROFILES) {
  const athleteId = `a-${p.key}`, userId = `u-${p.key}`, email = `${p.key}@ejemplo.test`;
  const workouts = p.plan.map((w, i) => ({ id: id(), workout_date: add(W, i), ...clone(w) }));
  state.users.push({ id: userId, email, password: 'demo', display_name: p.name, roles: ['athlete'], athlete_id: athleteId });
  state.coach_athletes.push({ coach_user_id: 'u-coach', athlete_id: athleteId });
  state.athletes.push({
    id: athleteId, user_id: userId, display_name: p.name, email, intervals_status: 'connected',
    profile: { birth_date: '', sex: '', weight_kg: '', height_cm: '', watch_brand: 'Reloj', watch_model: 'Demo', level: p.level, objective: p.objective, coach_notes: '', custom_fields: [] },
    zones: clone(zones),
    metrics: { fitness: 30, fatigue: 28, form: 2, week_load: 120, planned_load: 200, readiness_score: null, readiness_label: null },
    goals: [{ id: id(), name: p.goal, goal_date: add(W, 77), priority: 'Principal', status: 'active' }],
    week: { id: `w-${p.key}`, week_start: W, week_type: 'Desarrollo', title: p.weekTitle, coach_comment: 'Si un día cuesta, usa la alternativa que te dejo. Lo importante es la regularidad.', target_load: 200, status: 'published', published_at: `${W}T08:00:00Z`, workouts },
  });
  for (let wk = 10; wk >= 0; wk -= 1) {
    for (const a of p.act(wk)) {
      const date = add(add(W, -7 * wk), a.d);
      if (date >= TODAY) continue;
      const sec = Math.round(a.min * 60);
      const dist = a.sport === 'Ride' ? Math.round(sec * 7.5) : a.pace ? Math.round(sec / a.pace * 1000 * (a.sport === 'Run' && p.key === 'demo' ? 0.85 : 1)) : 0;
      const aid = `demo-${p.key}-${date}-${a.sport}`;
      state.activities.push({ id: id(), athlete_id: athleteId, intervals_activity_id: aid, activity_date: `${date}T18:00:00Z`, sport: a.sport, name: a.name, duration_sec: sec, distance_m: dist, elevation_gain_m: a.elev || 0, load: Math.round(a.min * (a.hr > 150 ? 1.2 : 0.8)), avg_hr: a.hr, max_hr: a.hr + 16, avg_pace_sec_per_km: dist ? sec / (dist / 1000) : null, raw_summary: { id: aid, name: a.name, type: a.sport, start_date_local: `${date}T18:00:00`, moving_time: sec, distance: dist, total_elevation_gain: a.elev || 0, average_heartrate: a.hr, icu_resting_hr: 52, athlete_max_hr: 186, icu_hr_zone_times: [Math.round(sec * 0.3), Math.round(sec * 0.5), Math.round(sec * 0.15), Math.round(sec * 0.05), 0] } });
    }
  }
  for (let d = 84; d >= 1; d -= 1) {
    const date = add(TODAY, -d);
    const f = 20 + (84 - d) * 0.12;
    const m = { id: id(), athlete_id: athleteId, metric_date: date, fitness: Math.round(f), fatigue: Math.round(f + (d % 7 === 2 ? 5 : -1)), form: d % 7 === 2 ? -5 : 1, load: 0, week_load: 150, planned_load: 180, sleep_sec: 26000 + (d % 5) * 600, resting_hr: 52 + (d % 4 === 0 ? 2 : 0), hrv: p.key === 'experimentado' ? 60 + (d % 6) : null, readiness_score: null, readiness_label: null, source: 'demo' };
    state.daily_metrics.push(m);
    if (d % 2 === 0) state.performance_snapshots.push({ id: id(), athlete_id: athleteId, snapshot_date: date, raw_fitness: m.fitness, raw_fatigue: m.fatigue, raw_form: m.form, source: 'demo' });
  }
  const yw = workouts.find(w => w.workout_date === yesterday && w.title !== 'Descanso');
  if (yw && p.loggedYesterday) state.manual_logs.push({ id: id(), athlete_id: athleteId, workout_id: yw.id, intervals_activity_id: null, pain: null, pain_area: null, created_at: `${yesterday}T19:00:00Z`, ...p.loggedYesterday });
  state.messages.push({ id: id(), athlete_id: athleteId, coach_user_id: 'u-coach', sender_user_id: 'u-coach', sender_role: 'coach', workout_id: null, message: '¡Buen inicio de año! Si hace frío, calienta un poco más.', created_at: `${yesterday}T19:30:00Z`, read_by_coach_at: `${yesterday}T19:30:00Z`, read_by_athlete_at: null });
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'demo-state.json'), JSON.stringify(state, null, 2));
console.log(`Estado sintético escrito en ${out} (semana ${W}, hoy ${TODAY}). Usuarios: ${PROFILES.map(p => `u-${p.key}`).join(', ')}.`);
