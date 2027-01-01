// Estado de demostración SINTÉTICO para probar la experiencia móvil del deportista (capturas y pruebas manuales).
// Uso: node scripts/fixtures/atleta-movil-demo.cjs /tmp/rf-demo [AAAA-MM-DD]
//      DEMO_MODE=1 DATA_DIR=/tmp/rf-demo PORT=8799 node server.js
// Nadie real: nombres, correos y cifras inventados. No escribe en data/.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const out = process.argv[2];
if (!out) { console.error('Indica la carpeta de salida.'); process.exit(1); }
const TODAY = process.argv[3] || new Date().toISOString().slice(0, 10);
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'demo-state.json'), 'utf8'));
const add = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monday = iso => { const d = new Date(`${iso}T12:00:00Z`); return add(iso, -((d.getUTCDay() + 6) % 7)); };
const id = () => crypto.randomUUID();
const W = monday(TODAY);

const walkRun = (reps, run, walk, extra = {}) => ({
  sport: 'Run', title: 'Caminar y correr', summary: `${reps} × (${run} min corriendo suave + ${walk} min andando)`,
  planned_duration_min: 10 + reps * (run + walk), planned_load: 22,
  session_objective: 'Sumar minutos corriendo sin acabar cansado.', purpose: 'Crear el hábito y que las piernas se acostumbren al impacto.',
  blocks: [
    { type: 'warmup', duration_min: 5, target: 'Caminar', kind: 'walk' },
    { type: 'central', repetitions: reps, work_value: run, work_unit: 'm', target: 'Correr suave, puedes hablar', recovery_value: walk, recovery_unit: 'm', recovery_target: 'Caminar', recovery_kind: 'walk' },
    { type: 'cooldown', duration_min: 5, target: 'Caminar', kind: 'walk' },
    { type: 'runflow_meta', rpe_target: '3-4', ...extra },
  ],
});
const strength = { sport: 'WeightTraining', title: 'Fuerza en casa', summary: 'Circuito de 30 min: sentadilla, puente de glúteo, plancha, elevación de talones', planned_duration_min: 30, planned_load: 18, session_objective: 'Piernas más fuertes para correr.', blocks: [{ type: 'runflow_meta', rpe_target: '5-6' }] };
const rest = { sport: 'Run', title: 'Descanso', summary: 'Descanso completo', planned_load: 0, planned_duration_min: 0, blocks: [] };
const walkOpt = { sport: 'Walk', title: 'Paseo opcional', summary: '40 min caminando a ritmo vivo', planned_duration_min: 40, planned_load: 10, blocks: [{ type: 'runflow_meta', optional: true }] };

const plan = [rest, walkRun(6, 2, 1), strength, walkRun(6, 2, 1), walkRun(6, 2, 1, { alternatives: [{ variant: 'B', label: 'Plan B', text: 'Si te cuesta: 5 repeticiones en lugar de 6.' }, { variant: 'C', label: 'Plan C', text: 'Si sigue costando: 30 min caminando.' }] }), walkOpt, walkRun(5, 3, 1)];
const workouts = plan.map((w, i) => ({ id: id(), workout_date: add(W, i), ...JSON.parse(JSON.stringify(w)) }));

const athleteId = 'a-demo';
const userId = 'u-demo';
const src = base.athletes.find(a => a.id === 'a-urtzi');
const athlete = {
  ...src, id: athleteId, user_id: userId, display_name: 'Aitor Demo', email: 'aitor@ejemplo.test', intervals_status: 'connected',
  profile: { birth_date: '', sex: '', weight_kg: '', height_cm: '', watch_brand: 'Reloj', watch_model: 'Demo', level: 'Iniciación', objective: 'Correr 30 minutos seguidos', coach_notes: '', custom_fields: [] },
  zones: {
    hr: [['Z1 Recuperación', 100, 125], ['Z2 Aeróbica', 126, 145], ['Z3 Tempo', 146, 158], ['Z4 Umbral', 159, 170], ['Z5 Alta intensidad', 171, 186]].map(([name, min_value, max_value]) => ({ name, min_value, max_value })),
    pace: [['Z1 Recuperación', '09:30', '08:30'], ['Z2 Aeróbica', '08:30', '07:40'], ['Z3 Tempo', '07:40', '07:00'], ['Z4 Umbral', '07:00', '06:30'], ['Z5 VO2', '06:30', '05:50']].map(([name, slow_pace, fast_pace]) => ({ name, slow_pace, fast_pace })),
  },
  metrics: { fitness: 21, fatigue: 20, form: 1, week_load: 60, planned_load: 120, readiness_score: null, readiness_label: null },
  goals: [{ id: id(), name: 'Carrera popular 5K', goal_date: add(W, 77), priority: 'Principal', status: 'active' }],
  week: { id: 'w-demo', week_start: W, week_type: 'Adaptación', title: 'Sumar minutos corriendo sin prisa', coach_comment: 'Si un día cuesta, haz el plan B. Lo importante es la regularidad.', target_load: 120, status: 'published', published_at: `${W}T08:00:00Z`, workouts },
};
delete athlete.microcycles;

// Actividades: 10 semanas caminando y corriendo (progresión suave) + las de esta semana hasta ayer.
const activities = [];
for (let wk = 10; wk >= 0; wk -= 1) {
  for (const dayOffset of [1, 3, 6]) {
    const date = add(add(W, -7 * wk), dayOffset);
    if (date >= TODAY) continue;
    const runMin = 10 + (10 - wk) * 1.2;
    const sec = Math.round((runMin + 16) * 60);
    const pace = 455 - (10 - wk) * 4;
    const dist = Math.round(sec / pace * 1000 * 0.85);
    const aid = `demo-${date}`;
    activities.push({ id: id(), athlete_id: athleteId, intervals_activity_id: aid, activity_date: `${date}T18:00:00Z`, sport: 'Run', name: 'Caminar y correr', duration_sec: sec, distance_m: dist, load: Math.round(sec / 60 * 0.8), avg_hr: 142 - Math.round((10 - wk) * 0.6), max_hr: 158, avg_pace_sec_per_km: sec / (dist / 1000), raw_summary: { id: aid, name: 'Caminar y correr', type: 'Run', start_date_local: `${date}T18:00:00`, moving_time: sec, distance: dist, average_heartrate: 142 - Math.round((10 - wk) * 0.6), icu_resting_hr: 56, athlete_max_hr: 186, icu_hr_zone_times: [Math.round(sec * 0.4), Math.round(sec * 0.5), Math.round(sec * 0.1), 0, 0] } });
  }
}
const metrics = [];
for (let d = 84; d >= 1; d -= 1) {
  const date = add(TODAY, -d);
  const f = 14 + (84 - d) * 0.09;
  metrics.push({ id: id(), athlete_id: athleteId, metric_date: date, fitness: Math.round(f), fatigue: Math.round(f + (d % 7 === 2 ? 4 : -1)), form: d % 7 === 2 ? -4 : 1, load: 0, week_load: 90, planned_load: 110, sleep_sec: 26000 + (d % 5) * 600, resting_hr: 56 + (d % 4 === 0 ? 2 : 0), hrv: null, readiness_score: null, readiness_label: null, source: 'demo' });
}
const performance_snapshots = metrics.filter((m, i) => i % 2 === 0).map(m => ({ id: id(), athlete_id: athleteId, snapshot_date: m.metric_date, raw_fitness: m.fitness, raw_fatigue: m.fatigue, raw_form: m.form, source: 'demo' }));
const yesterday = add(TODAY, -1);
const thu = workouts.find(w => w.workout_date === yesterday);
const state = {
  users: [{ id: userId, email: 'aitor@ejemplo.test', password: 'demo', display_name: 'Aitor Demo', roles: ['athlete'], athlete_id: athleteId }, { id: 'u-coach', email: 'coach@ejemplo.test', password: 'demo', display_name: 'Entrenador Demo', roles: ['coach'], athlete_id: null }],
  athletes: [athlete],
  coach_athletes: [{ coach_user_id: 'u-coach', athlete_id: athleteId }],
  manual_logs: thu ? [{ id: id(), athlete_id: athleteId, workout_id: thu.id, intervals_activity_id: null, status: 'completed', actual_duration_min: 28, rpe: 4, pain: null, pain_area: null, feeling: 'bien', comment: 'Me ha costado menos que el martes.', created_at: `${yesterday}T19:00:00Z` }] : [],
  messages: [{ id: id(), athlete_id: athleteId, coach_user_id: 'u-coach', sender_user_id: 'u-coach', sender_role: 'coach', workout_id: null, message: '¡Buen inicio de año! Si hace frío, calienta andando un poco más.', created_at: `${yesterday}T19:30:00Z`, read_by_coach_at: `${yesterday}T19:30:00Z`, read_by_athlete_at: null }],
  activities, daily_metrics: metrics, performance_snapshots, activity_reviews: [],
};
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'demo-state.json'), JSON.stringify(state, null, 2));
console.log(`Estado sintético escrito en ${out} (semana ${W}, hoy ${TODAY}). Usuario: cookie rf_demo_user=${userId}.`);
