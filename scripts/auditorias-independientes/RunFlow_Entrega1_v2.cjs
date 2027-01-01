'use strict';
// Auditoría privada de RunFlow. Revisión 414552ef02ddc4f548d250889d0238a1c7478df4.
// Ejecutar desde la raíz de la copia local aislada con node --test RUTA/RunFlow_Entrega1_v2.cjs
// Sin red ni escrituras. A–G verifican el alcance inicial, H es la propuesta de la entrega 2.
// E comprueba la recuperación por el gesto y por su posición. La prueba anterior exigía kind=rec.
// I–K son controles nuevos. No modificar la copia independiente original ni los archivos de producción.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = file => require(path.resolve(process.cwd(), file));
const P = load('public/js/running-guided-plan.js');
const I = load('public/js/athlete-insights.js');
const X = load('intervals-export.js');
const DE = load('decision-engine.js');
const start = '2027-01-04';
const day = n => P.addDays(start,n);
const wr = (history, cap = 45) => P.walkRunSession(P.walkRunStartStep(history),day(1),cap);
const zones = {pace:[{zone_order:1,slow_pace:'7:40',fast_pace:'6:30'},{zone_order:2,slow_pace:'6:29',fast_pace:'5:50'}]};
function week(minutes) {
  const availability = {configured:true,days:[1,2,3,4,5,6,7].map(d=>{
    if ([1,3].includes(d)) return {day:d,can_train:true,max_minutes:60,activity_types:['gym'],strength_minutes:60,strength_start:'18:00'};
    if (minutes && [2,4,6].includes(d)) return {day:d,can_train:true,max_minutes:minutes,activity_types:['run']};
    return {day:d,can_train:false,activity_types:['unavailable']};
  })};
  const answers = {level:'nuevo',race:'10K',race_date:day(188),race_name:'10K en seis meses',start_date:start,long_day:5,strength:0,history_minutes:0,days:P.daysFromProfile({availability})};
  const st = P.buildStructure(answers);
  return P.buildWeekSessions(answers,st,st.weeks[0],[]);
}
function bikeVerdict(minutes) {
  const signals = {athlete_id:'synthetic',as_of:day(-1),review_week_start:day(-7),target_week_start:start,
    athlete:{mode:'running',mode_confirmed:true,is_minor:false,objective:'10K',experience:'regular',availability_configured:true,history_coverage:'ok',restrictions_known:true},
    days_since_last_run_as_of:1,recent_sessions:[{ref:'a',date:day(-2),discipline:'run',label:'Rodaje',minutes:40,planned_minutes:40,rpe:4,rpe_expected_max:5}],
    pain:{recent:[],history:[]},restrictions:[{scope:['bike'],no_increase:true,active:true}],restrictions_status:'ok',
    reservations:[],availability:[],football:{scheduled:[]},
    history:{avg_run_minutes:150,recent_run_minutes:150,minutes_by_discipline:{run:150,bike:30},consistent_weeks:6,weeks_with_data:6},
    recovery:{good:true,poor:false,failing:[]},adherence:{required_due:4,done:4,pct:100}};
  const workouts = [{sport:'Ride',title:'Bici suave',workout_date:day(1),planned_duration_min:minutes,blocks:[]}];
  return DE.sportingCheck({signals,decision:DE.decide(signals),workouts,explicitPlan:true,referenceRunMinutes:150}).sporting;
}
test('A · Control de las clases, de la exposición y de la exportación local',()=>{
  const ws = week(45);
  assert.equal(ws.filter(w=>w.is_strength).length,2);
  assert.equal(DE.runExposure(ws),18);
  for(const [prior,total] of [[0,28],[45,35]]) {
    const ev=X.buildIntervalsEvent({...wr(prior),id:'synthetic'});
    assert.equal(ev.moving_time,total*60);
    assert.doesNotMatch(ev.description,/Z1 Pace/);
  }
});
test('B · Control de los límites de bicicleta',()=>{
  assert.equal(bikeVerdict(30),'pass');
  assert.equal(bikeVerdict(36),'block');
});
test('C · El gráfico del debut conserva los 28 minutos de la sesión',()=>{
  assert.equal(I.sessionPlan(wr(0),zones).total,28);
});
test('D · El gráfico con 45 minutos previos conserva los 35 minutos',()=>{
  assert.equal(I.sessionPlan(wr(45),zones).total,35);
});
test('E · La recuperación andando no recibe un ritmo de carrera',()=>{
  const plan=I.sessionPlan(wr(0),{...zones,hr:[{min_value:100,max_value:130},{min_value:131,max_value:150}]});
  const rows=plan.rows;
  assert.deepEqual(rows.map(r=>r.gesture),['walk','run','walk','walk']);
  assert.ok(rows[1].pace && rows[1].hr, 'El control de carrera debe usar sus zonas');
  for(const row of rows.filter(r=>r.gesture==='walk')){
    assert.equal(row.pace || '','');
    assert.equal(row.hr || '','');
  }
  const walks=plan.segments.filter(s=>s.gesture==='walk');
  assert.deepEqual(walks.map(s=>s.minutes),[5,2,2,2,2,2,2,5]);
});
test('F · El resumen no trata caminar y correr como un paseo',()=>{
  assert.notEqual(I.classifySession(wr(0)),'walk');
});
test('G · Sin días de carrera se mantienen las dos clases fijas',()=>{
  const classes=week(null).filter(w=>w.is_strength);
  assert.deepEqual(classes.map(w=>[w.workout_date,w.planned_duration_min]).sort(),[[start,60],[day(2),60]]);
});
test('H · Propuesta de criterio estricto cuando el entrenador prohíbe subir la bici',()=>{
  assert.equal(bikeVerdict(35),'block');
});
const intervals = (count,work,unit,target,recovery,recUnit,recTarget,duration) => ({
  id:'synthetic',sport:'Run',workout_date:day(1),title:'Series de velocidad',planned_duration_min:duration,
  blocks:[{type:'central',repetitions:count,work_value:work,work_unit:unit,target,
    recovery_value:recovery,recovery_unit:recUnit,recovery_target:recTarget,
    ...(recTarget==='andar'?{recovery_kind:'walk'}:{})}]
});
test('I · 6 × 2 min Z5 con marcha no se presentan al deportista como debut suave',()=>{
  const w=intervals(6,2,'min','Z5',2,'min','andar',24);
  assert.equal(DE.plannedCost(w).hard,true);
  const key=I.classifySession(w);
  assert.notEqual(key,'walkrun','La app presenta las series como caminar y correr a RPE 3–4');
  assert.ok(I.isHard(key) || !I.SESSION_INFO[key]?.rpe,'Debe reflejar intensidad o exigir revisión');
});
test('J · Con tramos en km y pausas andando se conserva el gesto aunque la duración sea desconocida',()=>{
  const w=intervals(5,1,'km','Z4',2,'min','andar',35);
  const plan=I.sessionPlan(w,{...zones,hr:[{min_value:100,max_value:130}]});
  const pause=plan.rows.find(r=>r.target==='andar'||r.gesture==='walk');
  assert.ok(pause,'Debe conservarse la fila de andar');
  assert.equal(pause.pace || '','');
  assert.equal(pause.hr || '','');
  assert.match(X.buildIntervalsEvent(w).description,/Andar 2m/);
});
test('K · 12 × (20 s + 20 s) suman 480 s exactos sin redondear cada tramo',()=>{
  const w=intervals(12,20,'s','Z4',20,'s','Z1',8);
  assert.equal(X.buildIntervalsEvent(w).moving_time,480);
  assert.equal(Math.round(I.sessionPlan(w,zones).total*60),480);
});
