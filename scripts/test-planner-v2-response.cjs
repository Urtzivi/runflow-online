// Planificador V2 · entrega 4: respuesta (M5). Datos sintéticos.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../public/js/planner-v2-response.js');

test('estado diario: los días sin dato no cuentan y la tendencia pide cobertura',()=>{
  const e=[];
  for(let i=1;i<=14;i++){const d=`2027-01-${String(i).padStart(2,'0')}`;if(i<=7)e.push({date:d,state:4});else if(i%2===0)e.push({date:d,state:2});}
  const s=R.dailyState(e,'2027-01-14');
  assert.equal(s.coverage7,4);assert.equal(s.mean7,2);assert.equal(s.meanPrev7,4);assert.equal(s.trend,'baja');
  const sparse=R.dailyState([{date:'2027-01-14',state:1}],'2027-01-14');
  assert.equal(sparse.trend,null);assert.equal(sparse.mean7,1);
  assert.equal(R.dailyState([{date:'2027-01-10',state:9}],'2027-01-14').coverage7,0,'fuera de escala no cuenta');
});

test('deriva aeróbica con velocidad en m/s; sin FC o con series no se calcula',()=>{
  const d=R.aerobicDrift({speedMs:3,hr:140},{speedMs:2.9,hr:145});
  assert.ok(d.value>0);assert.equal(d.value,Math.round(100*((3/140)-(2.9/145))/(3/140)*10)/10);
  assert.equal(R.aerobicDrift({speedMs:3,hr:null},{speedMs:3,hr:140}).value,null);
  assert.equal(R.aerobicDrift({speedMs:3,hr:140,intervals:true},{speedMs:3,hr:140}).value,null);
  assert.equal(R.aerobicDrift({speedMs:3,hr:140,coverage:0.5},{speedMs:3,hr:140}).value,null);
});

test('pulso más bajo con ritmo más lento y más esfuerzo no es progreso',()=>{
  const c=R.compareSessions({speedMs:3,hr:150,rpe:5},{speedMs:2.85,hr:144,rpe:6});
  assert.equal(c.verdict,'cae');
  assert.equal(R.compareSessions({speedMs:3,hr:150,rpe:5},{speedMs:3.1,hr:149,rpe:5}).verdict,'progresa');
  assert.equal(R.compareSessions({speedMs:3,hr:150,rpe:5},{speedMs:3.01,hr:151,rpe:5}).verdict,'mantiene');
  assert.equal(R.compareSessions({speedMs:3,hr:150,rpe:5},{speedMs:3,hr:150,rpe:5},'baja').verdict,'insuficiente');
  const heat=R.compareSessions({speedMs:3,hr:150,rpe:5},{speedMs:2.9,hr:152,rpe:6,conditions:{heat:true}});
  assert.equal(heat.verdict,'cae');assert.ok(heat.why.some(w=>/calor.*sin poder asegurarlo/.test(w)));
});

test('pregunta del día siguiente: solo sesiones V2 hechas, a las 24 h, y 48 h tras bajada',()=>{
  const v2=(id,date,extra={})=>({id,workout_date:date,sport:'Run',title:'Caminar y trotar',blocks:[{type:'central',name:'6 x'},{type:'runflow_meta',planner:'v2',method:'caco'}],...extra});
  const workouts=[v2('a','2027-01-05'),v2('b','2027-01-05',{title:'Técnica de bajada'}),v2('c','2027-01-06'),{id:'d',workout_date:'2027-01-05',sport:'Run',title:'Rodaje',blocks:[]}];
  const done=new Set(['a','b','d']);
  const day1=R.followUpsDue({workouts,doneIds:done,today:'2027-01-06'});
  assert.deepEqual(day1.map(x=>`${x.workout_id}:${x.window}`).sort(),['a:24','b:24']);
  const day2=R.followUpsDue({workouts,doneIds:done,today:'2027-01-07'});
  assert.deepEqual(day2.map(x=>`${x.workout_id}:${x.window}`),['b:48']);
  assert.equal(R.followUpsDue({workouts,doneIds:done,today:'2027-01-06',answers:[{workout_id:'a',window:24}]}).length,1);
  assert.equal(R.followUpsDue({workouts,doneIds:done,today:'2027-01-06',incidentOpen:true}).length,3,'con incidencia también las no V2');
});

test('revisión semanal: hechos, lo que falta, propuesta y riesgos, sin IA',()=>{
  const planned=[{id:'1',title:'Caminar y trotar',session_objective:'Tolerar el trote'},{id:'2',title:'Caminar y trotar'},{id:'3',title:'Opcional · Paseo'}];
  const r=R.weekReview({planned,doneIds:new Set(['1','2']),logs:[{pain:0}],followUps:[{pain:4,function_ok:true}],state:{mean7:3.5,coverage7:5},
    decision:{decision:'consolidate',label:'Consolidar',reasons:['x']}});
  assert.equal(r.planned,2);assert.equal(r.done,2);
  assert.match(r.text,/Hizo 2 de 2/);assert.match(r.text,/consolidar/);assert.match(r.text,/Molestias al día siguiente/);
  const empty=R.weekReview({planned,doneIds:new Set(['1'])});
  assert.ok(empty.missing.length>=1);
});

test('un texto de la IA con una cifra inventada se rechaza',()=>{
  const facts='Hizo 2 de 3 sesiones. Estado medio 3.5 sobre 5.';
  assert.equal(R.validateNarrative('Completó 2 de 3 sesiones con estado 3,5.',facts).ok,true);
  const bad=R.validateNarrative('Completó 2 de 3 y su FC bajó 6 ppm.',facts);
  assert.equal(bad.ok,false);assert.deepEqual(bad.extra,['6']);
});
