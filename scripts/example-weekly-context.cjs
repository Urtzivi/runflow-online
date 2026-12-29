// Genera el ejemplo sintético completo de entrada y salida de get_weekly_coaching_context
// (docs/conector-chatgpt/ejemplo-*.json) y lo valida contra el esquema. Reloj fijo, sin red.
const fs = require('fs');
const path = require('path');
const W = require('../assistant-weekly-context.js');
const { makeDb } = require('./fake-postgrest.cjs');
const A = '11111111-1111-4111-8111-111111111111', COACH = 'coach-demo';
const off = { can_train: false, activity_types: ['unavailable'] };
const tables = {
  coach_athletes: [{ coach_user_id: COACH, athlete_id: A }],
  athletes: [{ id: A, display_name: 'Atleta sintético', intervals_status: 'connected', lifecycle_status: 'active' }],
  athlete_profiles: [{ athlete_id: A, level: 'regular', experience_years: 4, weekly_km: 35, weekly_hours: 5, weekly_sessions: 5, birth_date: '1988-04-02', objective: 'Media maratón en mayo, bajar de 1:45', restrictions: 'Sin series en cuesta hasta febrero', current_issues: null, injury_history: 'Periostitis en 2024', updated_at: '2026-12-20T10:00:00Z',
    availability: { configured: true, days: [
      { day: 1, ...off },
      { day: 2, can_train: true, activity_types: ['gym', 'run'], strength_minutes: 55, double_session: true, extra_minutes: 30 },
      { day: 3, can_train: true, activity_types: ['run'], max_minutes: 60 },
      { day: 4, can_train: true, activity_types: ['gym'], strength_minutes: 45 },
      { day: 5, can_train: true, activity_types: ['run'], max_minutes: 50 },
      { day: 6, can_train: true, activity_types: ['run'], max_minutes: 120 },
      { day: 7, ...off },
    ] } }],
  training_weeks: [{ id: 'tw-r', athlete_id: A, week_start: '2026-12-28', status: 'published', title: 'Semana de carga', week_type: 'Carga' }],
  workouts: [
    { id: 'w-g1', athlete_id: A, training_week_id: 'tw-r', workout_date: '2026-12-29', sport: 'Strength', is_strength: true, title: 'Fuerza guiada en el gimnasio', planned_duration_min: 55, blocks: [{ type: 'runflow_meta', guided_gym: true }] },
    { id: 'w-r1', athlete_id: A, training_week_id: 'tw-r', workout_date: '2026-12-30', sport: 'Run', title: 'Rodaje suave', planned_duration_min: 50 },
    { id: 'w-g2', athlete_id: A, training_week_id: 'tw-r', workout_date: '2026-12-31', sport: 'Strength', is_strength: true, title: 'Fuerza guiada en el gimnasio', planned_duration_min: 45, blocks: [{ type: 'runflow_meta', guided_gym: true }] },
    { id: 'w-q1', athlete_id: A, training_week_id: 'tw-r', workout_date: '2027-01-01', sport: 'Run', title: 'Series 5 x 4 min', planned_duration_min: 50 },
    { id: 'w-l1', athlete_id: A, training_week_id: 'tw-r', workout_date: '2027-01-02', sport: 'Run', title: 'Tirada larga', planned_duration_min: 100 },
  ],
  activities: [
    { id: 'a1', athlete_id: A, intervals_activity_id: 'i1001', workout_id: 'w-r1', activity_date: '2026-12-30T07:30:00Z', sport: 'Run', name: 'Rodaje', duration_sec: 2940, distance_m: 9100, elevation_gain_m: 60, load: 41, avg_hr: 138, raw_summary: { start_date_local: '2026-12-30T08:30:00', icu_hr_zone_times: [600, 2100, 240, 0, 0] } },
    { id: 'a2', athlete_id: A, intervals_activity_id: 'i1002', workout_id: null, activity_date: '2027-01-01T10:00:00Z', sport: 'Run', name: 'Series', duration_sec: 3060, distance_m: 9800, elevation_gain_m: 40, load: 62, avg_hr: 151, raw_summary: { start_date_local: '2027-01-01T11:00:00', icu_hr_zone_times: [900, 1200, 300, 660, 0] } },
    { id: 'a3', athlete_id: A, intervals_activity_id: 'i1003', workout_id: 'w-l1', activity_date: '2027-01-02T08:00:00Z', sport: 'Run', name: 'Tirada', duration_sec: 6300, distance_m: 18200, elevation_gain_m: 210, load: 98, avg_hr: 142, raw_summary: { start_date_local: '2027-01-02T09:00:00', icu_hr_zone_times: [1200, 4500, 600, 0, 0] } },
    { id: 'a4', athlete_id: A, intervals_activity_id: 'i1004', workout_id: null, activity_date: '2027-01-03T16:00:00Z', sport: 'Walk', name: 'Paseo', duration_sec: 2400, distance_m: 3200, raw_summary: { start_date_local: '2027-01-03T17:00:00' } },
  ],
  manual_session_logs: [
    { id: 'l1', athlete_id: A, workout_id: 'w-g1', status: 'completed', actual_duration_min: 55, rpe: 6, pain: 0, created_at: '2026-12-29T20:00:00Z' },
    { id: 'l2', athlete_id: A, workout_id: 'w-q1', status: 'completed', actual_duration_min: 51, rpe: 8, pain: 2, pain_area: 'gemelo', created_at: '2027-01-01T13:00:00Z' },
    { id: 'l3', athlete_id: A, workout_id: null, status: 'completed', comment: 'RUNFLOW_DAILY_CHECKIN:{"date":"2027-01-02","recovery_score":3}', created_at: '2027-01-02T07:00:00Z' },
  ],
  daily_metrics: Array.from({ length: 35 }, (_, i) => { const d = new Date(Date.UTC(2026, 10, 30 + i)); return { athlete_id: A, metric_date: d.toISOString().slice(0, 10), sleep_sec: i % 5 === 0 ? null : 25200 + (i % 3) * 900, resting_hr: 48 + (i % 4), hrv: i > 28 ? 58 : 64, updated_at: '2027-01-03T06:10:00Z' }; }),
  goals: [{ id: 'g1', athlete_id: A, name: 'Media de Vitoria', goal_date: '2027-05-09', priority_code: 'A', status: 'active', distance_km: 21.1 }],
  macrocycles: [], mesocycles: [],
  training_zones: [{ athlete_id: A, kind: 'hr', zone_order: 1, name: 'Z1', min_value: 100, max_value: 135 }, { athlete_id: A, kind: 'hr', zone_order: 2, name: 'Z2', min_value: 136, max_value: 150 }],
  workout_templates: [],
};
const input = { athlete_id: A, review_week_start: '2026-12-28', history_weeks: 6 };
(async () => {
  const db = makeDb(tables);
  const out = await W.weeklyContext({ db, coachId: COACH, authorize: async () => {}, now: () => new Date('2027-01-03T20:00:00Z'), runZones: async () => ({ status: 'not_configured' }), serviceVersion: '1.1.0' }, input);
  out.meta.duration_ms = 0;
  const errors = W.validateOutput(out);
  if (errors.length) { console.error(errors); process.exit(1); }
  const dir = path.join(__dirname, '..', 'docs', 'conector-chatgpt');
  fs.writeFileSync(path.join(dir, 'ejemplo-entrada.json'), `${JSON.stringify(input, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'ejemplo-salida.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(`Ejemplo válido contra el esquema ${W.SCHEMA_VERSION}: ${Buffer.byteLength(JSON.stringify(out))} bytes, ${db.stats.calls} consultas.`);
  console.log(W.textSummary(out));
})();
