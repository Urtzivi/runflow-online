'use strict';

const Route = require('./public/js/route-compare');
const { feedbackFromLog } = require('./assistant-football');
const { fromRpe } = require('./public/js/load-scale');
const enc = encodeURIComponent;
const COURSE = '__runflow_race_profile__';
const bad = message => Object.assign(new Error(message), { status: 400 });

const METHOD = {
  sesion: 'Cita los ID, fecha, objetivo y bloques observados. Separa el estímulo estimado de la adaptación demostrada. Contrasta ritmo, terreno, pulso, RPE y contexto. Ante discrepancia da dos explicaciones plausibles y el dato que las distinguiría. Si falta información decisiva, pregunta.',
  semana: 'Revisa objetivo, sesiones clave, carga por fuente y registros pendientes. Compara con semanas comparables del atleta. Consulta seguimientos respondidos. Distingue ausencia de exposición de ausencia de datos. Una sesión aislada o el reloj por sí solos no justifican subir carga.',
  plan: 'Parte de la semana base y del informe anterior. Explica qué mantienes o cambias y cita sesiones. Asfalto: usa marcas y zonas vigentes, volumen a ritmo específico y tolerancia. Trail: contrasta tramos sostenidos, bajadas, terreno y tiempo en pies; prescribe por esfuerzo. Respeta fase, objetivo A/B, disponibilidad, fuerza y recuperación. Define éxito y regla de ajuste. En taper protege frescura.',
  prudencia: 'Dolor nuevo o creciente, zancada alterada o pérdida de función: detener el trabajo exigente y pedir valoración según los síntomas. No diagnosticar. Contraindicaciones y contexto de menores prevalecen. Si faltan zonas vigentes, evita ritmos o pulsos exactos inventados.',
};

// Observations for the coach, never diagnoses or estimates of current fitness.
function sessionDecision(facts) {
  const feedback=facts.valoracion_atleta || {}, ref=facts.actividad?.id;
  const evidence=ref ? [ref] : [];
  const expected=String(facts.planificado?.rpe_esperado || '').match(/\d+(?:[.,]\d+)?/g)?.map(Number);
  const exertion=feedback.esfuerzo_rpe_1a10;
  const flags=[];
  if (feedback.molestias_0a10>0) flags.push('Aclarar evolución y efecto sobre la zancada antes de intensificar.');
  if (expected?.length && Number.isFinite(exertion) && exertion>Math.max(...expected)) flags.push('El RPE supera el rango esperado para este estímulo. Comprobar contexto y recuperación.');
  if (!facts.planificado) flags.push('Sin objetivo planificado: describir el esfuerzo observado.');
  if (!facts.valoracion_atleta) flags.push('Falta el coste percibido por el deportista.');
  return {fuentes:evidence,observaciones:flags,prioridad:flags.length?'revisar antes de progresar':'contrastar con sesiones comparables',criterio:METHOD.sesion};
}

function evidence(rows, logs, workouts, from, to) {
  const sources = rows.map(a => ({
    fuente: 'actividad', id: a.id, intervals_id: a.intervals_activity_id, fecha: String(a.activity_date).slice(0, 10),
    titulo: a.name, workout_id: a.workout_id, carga: a.load ?? null, en_total: a.load != null,
  }));
  for (const log of logs) {
    if (/^RUNFLOW_[A-Z_]+:/.test(log.comment || '') || log.status === 'skipped') continue;
    const football = feedbackFromLog(log);
    if (football?.kind === 'wellbeing') continue;
    const workout = workouts.find(w => w.id === log.workout_id);
    const date = football?.fecha || workout?.workout_date || String(log.created_at || '').slice(0, 10);
    if (!date || date < from || date > to) continue;
    const minutes = football?.minutos_jugados ?? log.actual_duration_min;
    const linked = log.workout_id && rows.filter(a => a.workout_id === log.workout_id);
    sources.push({
      fuente: 'registro_manual', id: log.id, fecha: date, titulo: football?.titulo || workout?.title || football?.tipo || 'Registro manual',
      workout_id: log.workout_id, actividades_vinculadas: linked ? linked.map(a => a.id) : [],
      minutos: minutes ?? null, rpe: log.rpe ?? null, en_total: false,
      carga_estimada: fromRpe(minutes, log.rpe, football?.kind || workout?.sport),
      motivo: linked?.length ? 'La actividad vinculada figura por separado.' : 'Fuera del total de actividades. Contrastar posibles coincidencias antes de sumar.',
    });
  }
  return sources;
}

// Summarise continuous ascents / descents independently for each recorded segment.
// Sample by distance to avoid treating every metre of altimeter noise as a new climb.
function profile(segments) {
  const runs = [];
  let distance = 0, vertical = 0, covered = 0;
  for (const points of segments) {
    let start = null, previous = null, travelled = 0, run = null, altitudeKnown = true;
    const finish = () => { if (run && run.distance_m >= 200) runs.push(run); run = null; };
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!Array.isArray(p) || p.length < 3 || !p.slice(0, 2).every(Number.isFinite) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180) throw bad('Coordenadas GPX inválidas.');
      altitudeKnown = altitudeKnown && Number.isFinite(p[2]);
      if (previous) travelled += Route.haversine(previous, p);
      previous = p;
      if (!start) { start = p; continue; }
      if (travelled < 100 && i < points.length - 1) continue;
      distance += travelled;
      if (altitudeKnown && travelled > 0) {
        covered += travelled;
        const dz = p[2] - start[2], grade = dz / travelled;
        vertical += Math.max(0, dz);
        const dir = grade >= .03 ? 'subida' : grade <= -.03 ? 'bajada' : null;
        if (dir !== run?.tipo) finish();
        if (dir) {
          if (!run) run = { tipo: dir, inicio_m: Math.round(distance - travelled), distance_m: 0, desnivel_m: 0 };
          run.distance_m += travelled;
          run.desnivel_m += Math.abs(dz);
        }
      } else finish();
      travelled = 0; start = p; altitudeKnown = Number.isFinite(p[2]);
    }
    finish();
  }
  const tramos = runs.map(r => ({ ...r, distance_m: Math.round(r.distance_m), desnivel_m: Math.round(r.desnivel_m), pendiente_pct: Math.round(1000 * r.desnivel_m / r.distance_m) / 10 }));
  return { distance_m: Math.round(distance), desnivel_observado_m: covered ? Math.round(vertical) : null, cobertura_altitud_pct: distance ? Math.round(100 * covered / distance) : 0, tramos };
}

function streamProfile(streams) {
  const coords = Route.latlngOf(streams);
  const alt = streams?.find(x => x.type === 'fixed_altitude')?.data || streams?.find(x => x.type === 'altitude')?.data || [];
  const segments = []; let segment = [];
  for (const [i, pair] of coords.entries()) {
    if (!pair.every(Number.isFinite) || pair.every(x => x === 0)) { if (segment.length) segments.push(segment); segment = []; continue; }
    if (segment.length && Route.haversine(segment.at(-1), pair) > 500) { segments.push(segment); segment = []; }
    segment.push([...pair, alt[i] ?? null]);
  }
  if (segment.length) segments.push(segment);
  return profile(segments);
}

function keySections(tramos) {
  return ['subida', 'bajada'].flatMap(tipo => tramos.filter(r => r.tipo === tipo)
    .sort((a,b) => b.desnivel_m - a.desnivel_m).slice(0, 2)).sort((a,b) => a.inicio_m - b.inicio_m);
}

async function saveCourse(db, coach, athlete, goalId, body) {
  const goals = await db('goals', 'athlete_id=eq.' + enc(athlete) + '&id=eq.' + enc(goalId) + '&select=id,name,goal_date&limit=1');
  if (!goals.length) throw bad('La carrera no pertenece al deportista seleccionado.');
  if (!Array.isArray(body.segments) || !body.segments.length || !body.segments.every(Array.isArray) || body.segments.reduce((n,s) => n+s.length,0) > 30000) throw bad('El recorrido debe tener entre 2 y 30.000 puntos.');
  const data = profile(body.segments);
  if (!data.distance_m || data.cobertura_altitud_pct < 80) throw bad('Se necesita un recorrido con altitud en al menos el 80 % de su longitud.');
  const summary = { ...data, tramos: keySections(data.tramos), objetivo: goals[0], edicion: String(body.edition || '').trim().slice(0,100), terreno_declarado: String(body.terrain || '').trim().slice(0,300) || null };
  if (!summary.edicion) throw bad('Indica la edición o fecha del recorrido.');
  // The goal UUID uniquely identifies this profile. Store derived distances, never GPS coordinates.
  await db('workout_templates','on_conflict=id',{method:'POST',prefer:'resolution=merge-duplicates,return=minimal',body:{
    id:goalId, coach_user_id:coach, athlete_id:athlete, category:COURSE, sport:'Internal', stimulus:'race_profile',
    name:'Perfil · ' + goals[0].name, template_data:summary, updated_at:new Date().toISOString(),
  }});
  return summary;
}

function matchesSection(tramo, goal) {
  return tramo.tipo === goal.tipo && tramo.distance_m >= goal.distance_m*.8 &&
    tramo.desnivel_m >= goal.desnivel_m*.8 && tramo.pendiente_pct >= goal.pendiente_pct*.8;
}

function pairedExposures(goals, activities) {
  const pairs = [];
  for (let i=1;i<goals.length;i++) {
    const first=goals[i-1], second=goals[i];
    if (first.tipo !== 'subida' || second.tipo !== 'bajada') continue;
    const goalGap=second.inicio_m-(first.inicio_m+first.distance_m);
    const matches=activities.filter(a=>a.tramos.some((up,u)=>matchesSection(up,first) &&
      a.tramos.slice(u+1).some(down=>matchesSection(down,second) &&
        down.inicio_m-(up.inicio_m+up.distance_m) <= Math.max(250, goalGap*1.25))));
    pairs.push({subida_km:first.inicio_m/1000,bajada_km:second.inicio_m/1000,actividades:matches.map(a=>a.id)});
  }
  return pairs;
}

async function courseComparison(db, athlete, goalId, asOf, getStreams) {
  const filter = 'athlete_id=eq.' + enc(athlete);
  const [stored] = await db('workout_templates',filter + '&category=eq.'+COURSE+'&id=eq.'+enc(goalId)+'&select=template_data&limit=1');
  if (!stored) return { disponible:false, motivo:'Falta el GPX de esta edición. Se carga en Coach → Conexiones.' };
  const course = stored.template_data;
  const start = new Date(asOf + 'T12:00:00Z'); start.setUTCDate(start.getUTCDate()-41);
  const activities = await db('activities',filter+'&sport=in.(Run,TrailRun,VirtualRun)&activity_date=gte.'+start.toISOString().slice(0,10)+'&activity_date=lt.'+new Date(Date.parse(asOf+'T12:00:00Z')+86400000).toISOString().slice(0,10)+'&select=id,intervals_activity_id,activity_date,name&order=activity_date.desc&limit=25');
  const observed = [], missing = [];
  for (const a of activities.slice(0,24)) {
    try {
      const p = a.intervals_activity_id && streamProfile(await getStreams(a.intervals_activity_id));
      if (!p || p.cobertura_altitud_pct < 80) { missing.push(a.id); continue; }
      observed.push({id:a.id, fecha:a.activity_date, tramos:p.tramos});
    } catch { missing.push(a.id); }
  }
  return { disponible:true, recorrido:course, desde:start.toISOString().slice(0,10), hasta:asOf, actividades_con_perfil:observed.length, sin_perfil:missing, muestra_limitada:activities.length>24,
    secuencias_en_la_misma_salida:pairedExposures(course.tramos,observed),
    comparacion:course.tramos.map(section => ({ tramo:section, coincidencias:observed.flatMap(a => {
      const similar=a.tramos.filter(t => matchesSection(t,section));
      return similar.length ? [{id:a.id, fecha:a.fecha, tramo:similar.sort((a,b)=>b.desnivel_m-a.desnivel_m)[0]}] : [];
    })})), criterio:'Referencia descriptiva: tramo del mismo sentido con al menos el 80 % de longitud, desnivel y pendiente del objetivo. No equivale a preparación demostrada. Solo se describe la tecnicidad declarada.' };
}

module.exports={ METHOD, COURSE, sessionDecision, profile, streamProfile, evidence, courseComparison, saveCourse, keySections, pairedExposures };
