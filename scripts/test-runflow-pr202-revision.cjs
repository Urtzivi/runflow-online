'use strict';
// Auditoría independiente del PR #202 · ae7ccb0 · 30/12/2026.
// Desde la raíz de la copia local de RunFlow, ejecutar node --test RUTA/test-runflow-pr202-revision.cjs
// Datos sintéticos. Sin credenciales, peticiones externas, escrituras de propuestas ni cambios de calendario.
// Los casos rojos expresan criterios de aceptación propuestos para revisar el borrador.
// Los tres controles verifican la configuración del banco de pruebas.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const local = file => require(path.resolve(process.cwd(), file));
const DE = local('decision-engine.js');
const service = local('decision-service.js');
const weekly = local('assistant-weekly-context.js');
const restrictions = local('coach-restrictions.js');
const {makeDb} = local('scripts/fake-postgrest.cjs');
const planner = local('assistant-planner.js');
const P = local('public/js/running-guided-plan.js');
const start = '2027-01-04';
const add = i => P.addDays(start, i);
const fixed = {date:start, duration_min:60, kind:'guided_strength', required:true, start_local:'18:00'};
const gym = (extra={}) => ({workout_date:start,sport:'Strength',is_strength:true,title:'Fuerza dirigida',
  planned_duration_min:60,blocks:[{type:'runflow_meta',guided_gym:true}],...extra});
const run = (m, i=1) => ({workout_date:add(i), sport:'Run', title:'Rodaje suave', planned_duration_min:m, blocks:[]});
const pain = {pain:{recent:[{date:add(-2),pain:3,area:'rodilla'}],history:[]}};
function profile(extra={}) {
  return {athlete_id:'synthetic',as_of:add(-1),review_week_start:add(-7),target_week_start:start,
    athlete:{mode:'running',mode_confirmed:true,is_minor:false,objective:'10K',experience:'regular',
      availability_configured:true,history_coverage:'ok',restrictions_known:true},
    days_since_last_run_as_of:1,
    recent_sessions:[{ref:'a',date:add(-2),discipline:'run',label:'Rodaje',minutes:40,planned_minutes:40,rpe:4,rpe_expected_max:5}],
    pain:{recent:[],history:[]},restrictions:[],restrictions_status:'ok',reservations:[],availability:[],football:{scheduled:[]},
    history:{avg_run_minutes:150,recent_run_minutes:150,minutes_by_discipline:{run:150,bike:30},consistent_weeks:6,weeks_with_data:6},
    recovery:{good:true,poor:false,failing:[]},adherence:{required_due:4,done:4,pct:100},...extra};
}
function verdict(opts,workouts) {
  const signals=profile(opts),decision=DE.decide(signals);
  return DE.sportingCheck({signals,decision,workouts,explicitPlan:true,referenceRunMinutes:150}).sporting;
}
test('Control 1 · la clase dirigida prevista conserva el horario',()=>{
  assert.equal(verdict({reservations:[fixed]},[gym({start_time:'18:00'})]),'pass');
});
test('Control 2 · la clase de 60 min recortada a 50 se detecta',()=>{
  assert.equal(verdict({reservations:[fixed]},[gym({start_time:'18:00',planned_duration_min:50})]),'block');
});
test('La hora de la reserva llega desde el contexto y se detecta un cambio de 18 a 19',()=>{
  const {reservations}=DE.signalsFromWeeklyContext({athlete:{},fixed_commitments:[fixed],review:{},history:{weeks:[]}});
  assert.equal(verdict({reservations},[gym({start_time:'19:00'})]),'block');
});
test('Si la reserva tiene hora y la propuesta la omite, no darla por verificada',()=>{
  assert.notEqual(verdict({reservations:[fixed]},[gym()]),'pass');
});
test('La fuerza libre en casa no cubre la plaza de gimnasio',()=>{
  assert.equal(verdict({reservations:[fixed]},[gym({title:'Fuerza libre en casa',blocks:[],start_time:'18:00'})]),'block');
});
test('Con un 60 % cumplido y orden expresa de no progresar, 165 supera los 150',()=>{
  const opts={adherence:{required_due:5,done:3,pct:60}};
  assert.ok(DE.decide(profile(opts)).constraints.some(c=>c.code==='NO_PROGRESSION'));
  assert.equal(verdict(opts,[run(55),run(55,3),run(55,5)]),'block');
});
test('Cuatro de cinco y una sin confirmar requieren aclaración antes de aumentar',()=>{
  const signals=profile({adherence:{required_due:5,done:4,pct:80,volume_pct:80,key_due:1,key_missed:0,unconfirmed:1}});
  assert.notEqual(DE.decide(signals).decision,'increase');
});
test('Dolor 3 y fuerza libre exigente a RPE 9 requieren revisión también fuera de la clase',()=>{
  assert.notEqual(verdict(pain,[gym({title:'Fuerza en casa',blocks:[],rpe_target:9})]),'pass');
});
test('Dolor 3 y prohibición global de aumentar carga también afectan a la bici de 30 a 120 min',()=>{
  assert.notEqual(verdict(pain,[{sport:'Ride',title:'Bici suave',workout_date:add(1),planned_duration_min:120,blocks:[]}]),'pass');
});

// Misma ruta del servicio que revisa una semana. El reloj y la base de datos se simulan.
async function fixture(gap) {
  const id='00000000-0000-4000-8000-000000000033', coachId='coach-sim';
  const availability={configured:true,days:[1,2,3,4,5,6,7].map(day=>{
    if(!gap && [1,3].includes(day)) return {day,can_train:true,activity_types:['gym'],strength_minutes:60,max_minutes:60};
    if([2,4,6].includes(day))return {day,can_train:true,activity_types:['run'],max_minutes:gap?60:day===6?50:40};
    return {day,can_train:false,activity_types:['unavailable']};
  })};
  const level=gap?'regular':'nuevo', objective='10K en seis meses';
  const t={workout_templates:[],coach_athletes:[{coach_user_id:coachId,athlete_id:id}],
    athletes:[{id,display_name:'Sintético',intervals_status:'connected',lifecycle_status:'active'}],
    athlete_profiles:[{athlete_id:id,availability,level,experience_years:gap?4:0,objective,birth_date:'1988-04-10',restrictions:null}],
    training_weeks:[],workouts:[],daily_metrics:[],goals:[],macrocycles:[],mesocycles:[],training_zones:[],activities:[],manual_session_logs:[],seasons:[]};
  if(gap) [40,50,60].forEach((m,i)=>t.activities.push({id:'a'+i,athlete_id:id,intervals_activity_id:'i'+i,
    activity_date:add(-41+2*i)+'T08:00:00',sport:'Run',name:'run',duration_sec:m*60,load:Math.round(m*.9),raw_summary:{}}));
  for(let d=1;d<=35;d++)t.daily_metrics.push({athlete_id:id,metric_date:add(-7-d),sleep_sec:27000,hrv:62,resting_hr:50});
  const answers={race:'10K',race_date:add(188),race_name:objective,level,long_day:5,strength:gap?1:0,
    start_date:start,days:P.daysFromProfile({availability}),history_minutes:0};
  const st=P.buildStructure(answers);
  t.macrocycles.push({id:'m',athlete_id:id,season_id:'s',name:objective,start_date:st.start,end_date:st.end,...P.macroPayload(answers,st,null)});
  st.mesos.forEach((m,i)=>{
    t.mesocycles.push({id:'me'+i,athlete_id:id,macrocycle_id:'m',...P.mesoPayload(m)});
    m.weeks.forEach((w,j)=>{
      const micro=P.microPayload(m,w,null,answers);
      t.training_weeks.push({id:'tw'+i+'-'+j,athlete_id:id,mesocycle_id:'me'+i,week_start:w.start,end_date:w.end,
        microcycle_type:w.type,planned_hours:micro.planned.hours,target_load:micro.planned.load,
        planned_strength_sessions:micro.planned.strength_sessions,coach_comment:micro.notes,status:'draft'});
    });
  });
  const db=makeDb(t);
  await restrictions.confirmNone(db,{coachId,athleteId:id,now:new Date(add(-8)+'T10:00:00Z')});
  const deps={db,authorize:async()=>{},coachId,now:()=>new Date(add(-1)+'T19:00:00Z'),runZones:async()=>({status:'not_configured'}),serviceVersion:'sim',mode:'shadow'};
  const args={athlete_id:id,review_week_start:add(-7)};
  return {deps,args,base:()=>planner.weekBase(db,id,start,add(-1))};
}
test('Control 3 · desde cero se generan las dos clases fijas de 60 min',async()=>{
  const {base}=await fixture(false);
  const classes=(await base()).workouts.filter(w=>w.blocks?.some(b=>b.guided_gym));
  assert.deepEqual(classes.map(w=>[w.workout_date,w.planned_duration_min]).sort(),[[start,60],[add(2),60]]);
});
test('10K desde cero · el generador y el verificador deben ofrecer una primera semana compatible',async()=>{
  const {deps,args,base}=await fixture(false);
  const plan=await base();
  const result=await service.previewForAthlete(deps,args);
  assert.notEqual(result.plan_check.sporting,'block',JSON.stringify({plan:plan.workouts.map(w=>w.title),motivos:result.plan_check.reasons}));
});
test('Tras 36 días sin correr y sin alta formal, revisar 150 minutos con series',async()=>{
  const {deps,args}=await fixture(true);
  const ctx=await weekly.weeklyContext(deps,args);
  assert.equal(ctx.athlete.last_confirmed.days_since_last_confirmed_as_of,36);
  const workouts=[run(50),{...run(50,3),title:'Series 6x400'},run(50,5)];
  const result=await service.previewForAthlete(deps,{...args,workouts,explicitPlan:true});
  assert.notEqual(result.plan_check.sporting,'pass',JSON.stringify(result.decision.reason_codes));
});
