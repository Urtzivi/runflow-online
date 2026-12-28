'use strict';

const crypto = require('node:crypto');
const I = require('./public/js/athlete-insights');
const CATEGORY = '__runflow_questionnaire__';
const enc = encodeURIComponent;
const error = message => Object.assign(new Error(message), { status: 400 });

function comparable(source, activity, types) {
  if (activity.id === source.id || String(activity.activity_date) <= String(source.activity_date)) return false;
  if (activity.sport !== source.sport || !(activity.duration_sec > 0) || !(source.duration_sec > 0)) return false;
  const ratio = activity.duration_sec / source.duration_sec;
  if (ratio < .75 || ratio > 1.35) return false;
  return !source.tipo || types.get(activity.workout_id) === source.tipo;
}

async function workoutTypes(db, athleteId, ids) {
  const keys = [...new Set(ids.filter(Boolean))];
  if (!keys.length) return new Map();
  const workouts = [];
  for (let i=0;i<keys.length;i+=75) {
    workouts.push(...await db('workouts','athlete_id=eq.'+enc(athleteId)+'&id=in.('+keys.slice(i,i+75).map(enc).join(',')+')&select=*'));
  }
  return new Map(workouts.map(w=>[w.id, I.classifySession(w)]));
}

async function schedule(db, coach, athlete, args) {
  const question = String(args.question || '').trim();
  if (!question || question.length>400) throw error('La pregunta debe tener entre 1 y 400 caracteres.');
  const [a] = await db('activities','athlete_id=eq.'+enc(athlete)+'&id=eq.'+enc(args.activity_id)+'&select=id,activity_date,sport,workout_id,duration_sec,name&limit=1');
  if (!a?.sport || !(a.duration_sec>0)) throw error('Se necesita una actividad del atleta con deporte y duración.');
  const types = await workoutTypes(db,athlete,[a.workout_id]);
  const source = {...a,tipo:types.get(a.workout_id)||null};
  const key = crypto.createHash('sha256').update(JSON.stringify([CATEGORY,coach,athlete,a.id,question])).digest('hex').slice(0,32);
  const id = key.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
  const now = new Date().toISOString();
  const template_data = {template_id:'seguimiento-sesion',title:'Seguimiento de tu sesión',intro:'Sobre '+a.name+' del '+String(a.activity_date).slice(0,10),status:'pending',assigned_at:now,
    followup_source:source,questions:[{id:'q1',type:'choice',text:question,options:['Se ha resuelto','Sigue igual','Ha mejorado en parte','Ha empeorado','No lo he podido comprobar']}]};
  await db('workout_templates','on_conflict=id',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:{
    id,coach_user_id:coach,athlete_id:athlete,name:'Seguimiento de sesión',sport:'Internal',stimulus:'questionnaire',category:CATEGORY,template_data,created_at:now,updated_at:now}});
  return {id,actividad_origen:a.id,criterio:'Próxima actividad posterior del mismo deporte, duración entre el 75 y el 135 % y mismo tipo de sesión cuando el origen está planificado.'};
}

async function eligible(db, athlete, items) {
  const waiting = items.filter(q=>q.followup_source && q.status==='pending');
  if (!waiting.length) return items;
  const from = waiting.map(q=>q.followup_source.activity_date).sort()[0];
  const activities = await db('activities','athlete_id=eq.'+enc(athlete)+'&activity_date=gte.'+enc(from)+'&select=id,activity_date,sport,workout_id,duration_sec&order=activity_date.desc&limit=1000');
  const types = waiting.some(q=>q.followup_source.tipo) ? await workoutTypes(db,athlete,activities.map(a=>a.workout_id)) : new Map();
  return items.filter(q=>!waiting.includes(q) || activities.some(a=>comparable(q.followup_source,a,types)));
}

module.exports={schedule,eligible,comparable};
