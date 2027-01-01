'use strict';
// Guardar en scripts/ del repositorio. Ejecutar node --test scripts/test-runflow-p0-limites.cjs
// Propuesta de criterios de aceptación para el piloto. Solo datos ficticios.
// El primer grupo reproduce invariantes de negocio. El segundo añade criterios propuestos.
// No invoca Supabase, el asistente ni el calendario. Los fallos son deliberadamente visibles.
// Contrastar después con previewForAthlete y la ruta completa de propuestas en local.
const test = require('node:test');
const assert = require('node:assert/strict');
const DE = require('../decision-engine.js');

function profile(overrides = {}) {
  return {
    athlete_id:'synthetic', as_of:'2027-02-07', review_week_start:'2027-02-01', target_week_start:'2027-02-08',
    athlete:{mode:'running',mode_confirmed:true,is_minor:false,objective:'10K',experience:'regular',
      availability_configured:true,history_coverage:'ok',restrictions_known:true},
    days_since_last_run_as_of:1,
    recent_sessions:[{ref:'a',date:'2027-02-02',discipline:'run',label:'Rodaje',minutes:40,planned_minutes:40,rpe:4,rpe_expected_max:5}],
    pain:{recent:[],history:[]},restrictions:[],restrictions_status:'ok', reservations:[], availability:[],
    football:{scheduled:[]},history:{avg_run_minutes:150,recent_run_minutes:150,minutes_by_discipline:{run:150},consistent_weeks:6,weeks_with_data:6},
    recovery:{good:true,poor:false,failing:[]},adherence:{required_due:4,done:4,pct:100},...overrides
  };
}
const low = {adherence:{required_due:5,done:3,pct:60}};
const pain = {pain:{recent:[{date:'2027-02-05',pain:3,area:'rodilla'}],history:[]}};
const released = {recently_released:[{id:'r',released_at:'2027-02-05',scope:['run'],text:'No aumentar carrera'}]};
const transition = {transition:{previous_decision:'reassess',previous_codes:['EXCESS_RPE']}};
const gym = {reservations:[{date:'2027-02-08',duration_min:60,kind:'guided_strength',required:true}]};
function run(minutes, optional=0) {
  const values = [minutes/3, minutes/3, minutes/3];
  if(optional) values.push(optional);
  return values.map((m,i)=>({workout_date:['2027-02-08','2027-02-10','2027-02-12','2027-02-14'][i],
    sport:'Run',title:'Rodaje suave',planned_duration_min:m,optional:i===3,blocks:[]}));
}
function strength(overrides={}) {
  return [{workout_date:'2027-02-08',sport:'Strength',is_strength:true,title:'Fuerza dirigida',
    blocks:[{type:'runflow_meta',guided_gym:true}],planned_duration_min:60,...overrides}];
}
function check(overrides,workouts) {
  const signals=profile(overrides);
  const decision=DE.decide(signals);
  // Replica el argumento que entrega decision-service.js en p0-sim1. El verificador
  // debe comprobar por sí mismo la exposición total permitida, incluidos opcionales.
  const plannedRunMinutes=workouts.filter(w=>w.sport==='Run'&&!w.optional).reduce((s,w)=>s+w.planned_duration_min,0);
  const result=DE.sportingCheck({workouts,signals,decision,plannedRunMinutes,referenceRunMinutes:150});
  return {decision:decision.decision,verdict:result.sporting,reasons:result.reasons.map(x=>x.code)};
}
const expect=(v,status)=>assert.equal(v.verdict,status,JSON.stringify(v));

test('Control positivo. Clase fija conservada íntegra',()=>expect(check(gym,strength()),'pass'));
test('Control positivo. Vuelta a 150 min fáciles con referencia 150',()=>expect(check(released,run(150)),'pass'));
test('Control negativo. Vuelta a 180 min con referencia 150',()=>expect(check(released,run(180)),'block'));
test('Reserva de 60 min no se recorta a 50',()=>expect(check(gym,strength({planned_duration_min:50})),'block'));
test('Reserva obligatoria no se convierte en opcional',()=>expect(check(gym,strength({optional:true})),'block'));
test('Adaptar el contenido no cambia los 60 minutos reservados',()=>expect(check(gym,strength({participation:'adapted',planned_duration_min:20})),'block'));
test('Vuelta sin aumento. 165 supera los 150 confirmados',()=>expect(check(released,run(165)),'block'));
test('Vuelta. 150 obligatorios y 30 opcionales superan el límite',()=>expect(check(released,run(150,30)),'block'));

// Criterios adicionales a acordar. Estos tests evalúan el veredicto deportivo,
// no que el modo sombra haga cumplir un bloqueo en el servidor.
test('Con cumplimiento del 60 %, el verificador no acepta 180 frente a 150',()=>expect(check(low,run(180)),'block'));
test('Dolor reciente 3. No aumentar de 150 a 180 aunque sean rodajes fáciles',()=>expect(check(pain,run(180)),'block'));
test('Transición sin progresión. 165 supera los 150 confirmados',()=>expect(check(transition,run(165)),'block'));
test('Dolor 3. Conservar clase, revisar esfuerzo de fuerza 9/10 sin adaptar',()=>expect(check({...gym,...pain},strength({rpe_target:9})),'block'));
test('Un dato por ventana no confirma mala recuperación',()=>{
  const metric=(now,base)=>({last7:{n:1,mean:now},prev28:{n:1,mean:base}});
  const r=DE.recoveryStatus({sleep_h:metric(6,7),resting_hr:metric(56,50)});
  assert.notEqual(r.poor,true,JSON.stringify(r));
});
