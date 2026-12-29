// Planificador V2 · entrega 1: auditor común (public/js/planner-v2-audit.js).
// Datos sintéticos. Ejecutar: node --test scripts/test-planner-v2-audit.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');
const zlib=require('zlib');
const A=require('../public/js/planner-v2-audit.js');
const P=require('../public/js/running-guided-plan.js');

const dataDir=path.join(__dirname,'..','data');
const library=JSON.parse(zlib.gunzipSync(Buffer.from(fs.readdirSync(dataDir).filter(n=>/^runflow-v9-library\.part\d+\.b64$/.test(n))
  .sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0])).map(n=>fs.readFileSync(path.join(dataDir,n),'utf8').trim()).join(''),'base64'))).s;

const WEEK='2027-01-04';
const days=(minutes=60,types=['run','strength'])=>[0,1,2,3,4,5,6].map(day=>({day,minutes,types}));
const easy=(date,min=30,extra={})=>({workout_date:date,sport:'Run',title:`Rodaje ${min}'`,planned_duration_min:min,session_objective:'Base aeróbica',
  blocks:[{type:'central',name:`${min}' fácil`,repetitions:1,work_value:min,work_unit:'m',target:'Z2'}],...extra});
const threshold=(date,extra={})=>({workout_date:date,sport:'Run',title:'Umbral 3x6',planned_duration_min:44,session_objective:'Ritmo sostenible',
  blocks:[{type:'warmup',duration_min:12,target:'Z1-Z2'},{type:'central',name:'3x6 umbral',repetitions:3,work_value:6,work_unit:'m',recovery_value:2,recovery_unit:'m',recovery_after_last:false,target:'Z4',recovery_target:'Z1'},{type:'cooldown',duration_min:10,target:'Z1'}],...extra});
const rules=audit=>audit.findings.map(f=>`${f.ruleId}:${f.severity}`);
const has=(audit,rule,severity='bloqueo')=>audit.findings.some(f=>f.ruleId===rule&&f.severity===severity);

test('3 × 6 min con dos pausas de 2, 12 de calentamiento y 10 al final son 44 min exactos',()=>{
  const f=A.sessionFacts(threshold('2027-01-05'));
  assert.deepEqual(f.blockSeconds,[720,1320,600]);
  assert.equal(f.totalSec,2640);
  assert.equal(f.hard,true);
  const audit=A.auditWeek({weekStart:WEEK,workouts:[threshold('2027-01-05')],days:days(60)});
  assert.equal(audit.verdict,'ok',rules(audit).join(' '));
});

test('la convención antigua (pausa también tras la última) da 46 y choca con 44 declarados',()=>{
  const w=threshold('2027-01-05');w.blocks[1]={...w.blocks[1]};delete w.blocks[1].recovery_after_last;
  assert.equal(A.sessionFacts(w).totalSec,2760);
  const audit=A.auditWeek({weekStart:WEEK,workouts:[w],days:days(60)});
  assert.ok(has(audit,'D01'),rules(audit).join(' '));
  assert.equal(audit.ok,false);
});

test('cero minutos de tolerancia sobre el máximo del día, y las opcionales cuentan',()=>{
  const day30=days(30);
  assert.ok(A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-05',30)],days:day30}).ok);
  const over=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-05',31)],days:day30});
  assert.ok(has(over,'P01'));
  const withOptional=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-05',20),easy('2027-01-05',20,{title:'Opcional · Rodaje 20'})],days:day30});
  assert.ok(has(withOptional,'P01'),'20 + 20 opcional no caben en 30');
});

test('el fallo original: 7 huecos de 30 min generan días que no caben y el auditor lo bloquea',()=>{
  const answers={race:'10K',race_date:'2027-07-04',goal_mode:'terminar',level:'nuevo',long_day:6,strength:2,start_date:WEEK,equipment:'gimnasio',
    days:[0,1,2,3,4,5,6].map(day=>({day,minutes:30}))};
  const st=P.buildStructure(answers);
  const sessions=P.buildWeekSessions(answers,st,st.weeks[0],library);
  const audit=A.auditWeek({weekStart:WEEK,workouts:sessions,days:answers.days.map(d=>({...d,types:['run','strength']}))});
  assert.equal(audit.ok,false);
  assert.ok(audit.findings.filter(f=>f.ruleId==='P01').length>=1,rules(audit).join(' '));
  // El Verificador actual lo deja pasar: esta es la diferencia que aporta V2.
  assert.equal(P.verifyWeek({weekStart:WEEK,workouts:sessions,days:answers.days}).ok,true);
});

test('día sin disponibilidad, actividad no admitida y fecha fuera de la semana',()=>{
  const d=days(60);d[2]={day:2,minutes:0,types:[]};d[3]={day:3,minutes:60,types:['strength']};
  const audit=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-06'),easy('2027-01-07'),easy('2027-01-12')],days:d});
  assert.equal(audit.findings.filter(f=>f.ruleId==='P01').length,3,rules(audit).join(' '));
});

test('no se fía del título: «Suave» con bloque en Z4 es exigente y pide revisión',()=>{
  const w=threshold('2027-01-05',{title:'Rodaje suave'});
  const audit=A.auditWeek({weekStart:WEEK,workouts:[w],days:days(60)});
  assert.ok(has(audit,'D02','revision'));
  assert.equal(A.sessionFacts(w).hard,true);
  assert.equal(A.sessionFacts({...easy('2027-01-05'),title:'Series VO2'}).hard,false,'el título tampoco lo hace duro');
});

test('dos días exigentes seguidos, también con el domingo anterior y con una opcional',()=>{
  const sunday=[{date:'2027-01-03',sport:'Run',hard:true}];
  const a=A.auditWeek({weekStart:WEEK,workouts:[threshold('2027-01-04')],days:days(60),previous:sunday});
  assert.ok(has(a,'P02'),rules(a).join(' '));
  const b=A.auditWeek({weekStart:WEEK,workouts:[threshold('2027-01-05'),threshold('2027-01-06',{title:'Opcional · Umbral'})],days:days(60)});
  assert.ok(has(b,'P02'));
  const c=A.auditWeek({weekStart:WEEK,workouts:[threshold('2027-01-05'),threshold('2027-01-07')],days:days(60)});
  assert.equal(c.ok,true);
});

test('bajada intensa cuenta como día exigente aunque el pulso sea bajo',()=>{
  const down={...easy('2027-01-05',40),title:'Técnica de bajada',blocks:[{type:'central',name:'4 × 2 min de descenso controlado',repetitions:4,work_value:2,work_unit:'m',recovery_value:3,recovery_unit:'m',target:'Z2',recovery_target:'andando'}]};
  const f=A.sessionFacts(down);
  assert.equal(f.hard,false);assert.equal(f.hardDownhill,true);
  assert.equal(f.walkSec,720);assert.equal(f.runSec,480);
  const audit=A.auditWeek({weekStart:WEEK,workouts:[down,threshold('2027-01-06')],days:days(60)});
  assert.ok(has(audit,'P02'));
});

test('día de fuerza de la ficha: sin doblar no cabe otra actividad; doblando solo regenerativa opcional',()=>{
  const slot={day:1,minutes:45,types:['run','strength'],strength_minutes:60};
  const gym={workout_date:'2027-01-05',sport:'Strength',is_strength:true,title:'Gimnasio',planned_duration_min:60,blocks:[]};
  const a=A.auditWeek({weekStart:WEEK,workouts:[gym,easy('2027-01-05',30)],days:days(60).map(d=>d.day===1?slot:d)});
  assert.ok(has(a,'P02'));
  const doubleDay={...slot,double:true,extra:{minutes:30,types:['run']}};
  const b=A.auditWeek({weekStart:WEEK,workouts:[gym,easy('2027-01-05',30,{title:'Opcional · Regenerativo'})],days:days(60).map(d=>d.day===1?doubleDay:d)});
  assert.equal(b.ok,true,rules(b).join(' '));
  const c=A.auditWeek({weekStart:WEEK,workouts:[gym,easy('2027-01-05',35,{title:'Opcional · Regenerativo'})],days:days(60).map(d=>d.day===1?doubleDay:d)});
  assert.ok(has(c,'P01'));
});

test('el pasado no se reescribe; el futuro sí se puede editar',()=>{
  const saved=[{id:'a',...easy('2027-01-04',30)},{id:'b',...easy('2027-01-08',30)}];
  const today='2027-01-06';
  const same=A.auditWeek({weekStart:WEEK,workouts:saved,days:days(60),saved,today});
  assert.equal(same.ok,true);
  const future=A.auditWeek({weekStart:WEEK,workouts:[saved[0],{...saved[1],planned_duration_min:40,blocks:easy('x',40).blocks}],days:days(60),saved,today});
  assert.equal(future.ok,true,rules(future).join(' '));
  const past=A.auditWeek({weekStart:WEEK,workouts:[{...saved[0],title:'Otro'},saved[1]],days:days(60),saved,today});
  assert.ok(has(past,'G01'));
  const removed=A.auditWeek({weekStart:WEEK,workouts:[saved[1]],days:days(60),saved,today});
  assert.ok(has(removed,'G01'));
  const added=A.auditWeek({weekStart:WEEK,workouts:[...saved,easy('2027-01-05',20)],days:days(60),saved,today});
  assert.ok(has(added,'G01'));
});

test('restricción activa bloquea la carrera, no la fuerza',()=>{
  const gym={workout_date:'2027-01-05',sport:'Strength',is_strength:true,title:'Fuerza',planned_duration_min:30,blocks:[]};
  const audit=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-06'),gym],days:days(60),restrictions:{stopRunning:true,reason:'dolor que va a más'}});
  assert.equal(audit.findings.filter(f=>f.ruleId==='S01').length,1);
});

test('bloque por distancia: no se puede garantizar el máximo diario y pide revisión',()=>{
  const w={...easy('2027-01-05'),blocks:[{type:'central',name:'5 km',repetitions:1,work_value:5,work_unit:'km',target:'Z2'}]};
  const audit=A.auditWeek({weekStart:WEEK,workouts:[w],days:days(60)});
  assert.ok(has(audit,'D01','revision'));
  assert.equal(audit.ok,true);
});

test('sin bloque principal se bloquea; sin propósito solo avisa',()=>{
  const noMain={...easy('2027-01-05'),blocks:[{type:'warmup',duration_min:10},{type:'cooldown',duration_min:10}],planned_duration_min:20};
  assert.ok(has(A.auditWeek({weekStart:WEEK,workouts:[noMain],days:days(60)}),'D01'));
  const noPurpose={...easy('2027-01-05'),session_objective:''};
  const audit=A.auditWeek({weekStart:WEEK,workouts:[noPurpose],days:days(60)});
  assert.ok(has(audit,'Q01','aviso'));assert.equal(audit.verdict,'aviso');
});

test('la ficha real (daysFromProfile) se lee igual que en el servidor',()=>{
  const profile={availability:{configured:true,days:[1,2,3,4,5,6,7].map(day=>({day,activity_types:day===3?['gym']:['run','strength'],max_minutes:30,strength_minutes:day===3?60:undefined}))}};
  const d=P.daysFromProfile(profile);
  const audit=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-05',30),{workout_date:'2027-01-05',sport:'Strength',is_strength:true,title:'Fuerza',planned_duration_min:20,blocks:[]}],days:d});
  assert.ok(has(audit,'P01'),'30 + 20 en un día de 30');
});

test('cada hallazgo lleva código, severidad válida y versión de política',()=>{
  const audit=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-05',90)],days:days(30)});
  for(const f of audit.findings){assert.ok(A.RULES[f.ruleId]);assert.ok(['bloqueo','revision','aviso'].includes(f.severity));assert.equal(f.policyVersion,A.POLICY.version);}
  assert.match(A.summary(audit),/\[P01\]/);
});

test('una incidencia abierta en «sin correr» o «parado» bloquea la carrera; en vuelta no',()=>{
  const stop=A.restrictionsFromIncidents([{kind:'lesion',pain:4,can_run:false}],P);
  assert.equal(stop.stopRunning,true);assert.equal(stop.state,'sin_correr');
  assert.equal(A.restrictionsFromIncidents([{kind:'enfermedad'}],P).state,'parado');
  assert.equal(A.restrictionsFromIncidents([{kind:'lesion',pain:1,can_run:true}],P),null);
  assert.equal(A.restrictionsFromIncidents([{kind:'lesion',pain:6,closed:true}],P),null);
  const audit=A.auditWeek({weekStart:WEEK,workouts:[easy('2027-01-05')],days:days(60),restrictions:stop});
  assert.ok(has(audit,'S01'));
});
