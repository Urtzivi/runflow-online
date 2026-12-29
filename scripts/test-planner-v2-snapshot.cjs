// Planificador V2 · entrega 6: snapshot desde datos de RunFlow. Datos sintéticos.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../planner-v2-snapshot.js');
const W=require('../public/js/planner-v2-week.js');
const start='2027-01-11';
const runs=(dates,min)=>dates.map(d=>({activity_date:d,sport:'Run',duration_sec:min*60}));
const days7=m=>[0,1,2,3,4,5,6].map(day=>({day,minutes:m,types:['run','strength']}));

test('historial: mediana de 4 semanas, la larga es la habitual y no el récord',()=>{
  const acts=[...runs(['2027-01-04','2027-01-06','2027-01-09'],40),...runs(['2026-12-28','2026-12-30','2027-01-02'],40),...runs(['2026-12-21','2026-12-23'],40),...runs(['2026-12-14','2026-12-16','2026-12-19'],40),{activity_date:'2026-12-20',sport:'Run',duration_sec:150*60},{activity_date:'2027-01-05',sport:'Ride',duration_sec:9000}];
  const h=S.historyFromActivities(acts,start);
  assert.equal(h.frequency,3);assert.equal(h.weeks,4);assert.equal(h.continuousMin,40);
});

test('actividades ilegibles: no es historial vacío y queda marcado',()=>{
  const s=S.buildSnapshot({asOf:'2027-01-08',start,activities:null,availabilityDays:days7(30)});
  assert.equal(s.dataStatus.activities,'error');assert.equal(s.athlete.confirmedHistory,null);
  const p=W.planPreview(s);
  assert.equal(p.week.sessions.filter(w=>w.sport==='Run').length,0,'sin datos no se prescribe carrera');
});

test('sin reloj: manda la entrevista del entrenador',()=>{
  const s=S.buildSnapshot({asOf:'2027-01-08',start,activities:[],interview:{walk30:true,manualHistory:{frequency:3,runMin:120,continuousMin:45,weeks:8}},availabilityDays:days7(60),race:{race:'10K',race_date:'2027-05-02',race_km:10}});
  assert.equal(s.athlete.confirmedHistory.source,'entrenador');assert.equal(s.athlete.confirmedHistory.frequency,3);
  assert.equal(s.goal.minus,0,'asfalto: sin bajada que preguntar');
});

test('caso del fallo original con datos de RunFlow: nuevo, 7×30, 10K → nunca 6 rodajes',()=>{
  const s=S.buildSnapshot({asOf:'2027-01-08',start,activities:[],interview:{adult:true,walk30:true,firstRunner:true,knownPain:false},availabilityDays:days7(30),race:{race:'10K',race_date:'2027-07-11',race_km:10,strength:1}});
  const p=W.planPreview(s);
  const run=p.week.sessions.filter(w=>w.sport==='Run');
  assert.ok(run.length<=2,`salidas: ${run.length}`);
  assert.ok(p.week.sessions.every(w=>w.planned_duration_min<=30),'ningún día pasa de 30 min');
  assert.equal(p.audit.ok,true);
});

test('dolor abierto: restricción y sin carrera',()=>{
  const s=S.buildSnapshot({asOf:'2027-01-08',start,activities:runs(['2027-01-04','2027-01-06'],40),availabilityDays:days7(60),restriction:{stopRunning:true}});
  assert.equal(s.athlete.knownPain,true);
  assert.equal(W.planPreview(s).week.sessions.filter(w=>w.sport==='Run').length,0);
});

test('semana anterior: salida hecha con RPE y respuesta del día siguiente',()=>{
  const s=S.buildSnapshot({asOf:'2027-01-08',start,activities:runs(['2027-01-06'],30),availabilityDays:days7(45),
    workouts:[{id:'w1',workout_date:'2027-01-06',sport:'Run',title:'CaCo',blocks:[{type:'steady',duration_sec:1500,zone:'Z2'}]}],
    logs:[{workout_id:'w1',status:'completed',rpe:4,pain:0}],followups:[{workout_id:'w1',window:24,pain:1,function_ok:true}]});
  assert.equal(s.previous.length,1);assert.equal(s.previous[0].completed,true);assert.equal(s.previous[0].rpe,4);assert.deepEqual(s.previous[0].followUp,{pain:1,alteredGait:false});
});
