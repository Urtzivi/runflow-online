// Planificador V2 · entrega 3: método (M3), semana (M4) y respuesta mínima (M5). Datos sintéticos.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const V2=require('../public/js/planner-v2-week.js');
const A=require('../public/js/planner-v2-audit.js');

const days=(maxMin=90,types=['run','strength','trail','walk'])=>Array.from({length:7},(_,day)=>({day,maxMin,types}));
const snap=(athlete={},extra={})=>({asOf:'2027-01-03T19:00:00+01:00',start:'2027-01-04',
  athlete:{adult:true,walk30:true,knownPain:false,...athlete},
  goal:{family:'10K',km:10,plus:0,minus:0,technical:'asfalto',date:'2027-07-04',priority:'A',aim:'finish'},
  days:days(),requestedStrength:2,events:[],previous:[],signals:{},...extra});
const RESTART={runningBreakYears:5,confirmedHistory:{frequency:0,runMin:0,continuousMin:0,weeks:4}};
const REGULAR={confirmedHistory:{frequency:3,runMin:155,continuousMin:60,weeks:4}};
const ADVANCED={qualityHistory:true,habitualStrength:true,confirmedHistory:{frequency:5,runMin:310,continuousMin:95,weeks:12}};
const facts=o=>o.week.sessions.map(A.sessionFacts);
const runs=o=>facts(o).filter(f=>f.kind==='run'||f.kind==='trail');
const dayOf=f=>A.dayIndex(f.date);

test('el caso original: 7 huecos de 30 min → dos salidas de 25 min separadas, sin opcionales',()=>{
  const o=V2.planPreview(snap(RESTART,{days:days(30)}));
  const r=runs(o);
  assert.equal(r.length,2);
  r.forEach(f=>{assert.equal(f.totalSec,1500);assert.equal(f.runSec,180);assert.equal(f.walkSec,1320);assert.equal(f.hard,false);});
  assert.ok(dayOf(r[1])-dayOf(r[0])>=2);
  assert.ok(!facts(o).some(f=>f.optional));
  assert.ok(facts(o).filter(f=>f.kind==='strength').length<=1);
  assert.equal(o.audit.ok,true,JSON.stringify(o.audit.findings));
});

test('de tres a siete huecos sin cambiar el historial: la dosis no sube',()=>{
  const three=V2.planPreview(snap(REGULAR,{days:days(90).map(d=>[1,3,6].includes(d.day)?d:{...d,maxMin:0,types:[]})}));
  const seven=V2.planPreview(snap(REGULAR,{days:days(90)}));
  const sum=o=>runs(o).reduce((s,f)=>s+f.runSec,0);
  assert.ok(sum(seven)<=sum(three)+60,`${sum(seven)} vs ${sum(three)}`);
  assert.equal(runs(seven).length,runs(three).length);
});

test('domingo con salida registrada a mano → el lunes no se corre',()=>{
  const o=V2.planPreview(snap(RESTART,{previous:[{date:'2027-01-03',sport:'run',minutes:15,completed:true}]}));
  assert.ok(runs(o).every(f=>dayOf(f)!==0));
});

test('solo dos días seguidos disponibles en iniciación → una salida',()=>{
  const o=V2.planPreview(snap(RESTART,{days:days(30).slice(0,2)}));
  assert.equal(runs(o).length,1);
});

test('gimnasio fijo de 40 min se respeta y no se añade otra fuerza',()=>{
  const d=days(90);d[2]={day:2,maxMin:40,types:['strength'],fixedGym:true,strengthMin:40};
  const o=V2.planPreview(snap(RESTART,{days:d}));
  const strength=facts(o).filter(f=>f.kind==='strength');
  assert.equal(strength.length,1);assert.equal(dayOf(strength[0]),2);assert.equal(strength[0].totalSec,2400);
});

test('quien ya corre: frecuencia y volumen de lo que sostiene, nada duro sin historial de calidad',()=>{
  const o=V2.planPreview(snap(REGULAR));
  assert.ok(runs(o).length<=3&&runs(o).length>=1);
  assert.ok(!runs(o).some(f=>f.hard));
  assert.ok(runs(o).every(f=>f.totalSec<=60*60));
});

test('avanzado: un estímulo controlado de 44 min sin ritmos ni pulsos inventados, lejos de la larga',()=>{
  const o=V2.planPreview(snap(ADVANCED));
  const hard=runs(o).filter(f=>f.hard);
  assert.equal(hard.length,1);assert.equal(hard[0].totalSec,2640);
  const long=runs(o).sort((a,b)=>b.totalSec-a.totalSec)[0];
  assert.ok(Math.abs(dayOf(hard[0])-dayOf(long))>=2);
  assert.ok(o.week.sessions.every(w=>w.blocks.every(b=>!/\d+\s*(ppm|bpm)|\d:\d\d\s*\/\s*km/i.test(String(b.target||'')))));
  assert.equal(o.audit.ok,true,JSON.stringify(o.audit.findings));
});

test('trail sin experiencia bajando: sin bajada exigente; sin montaña: sin trail',()=>{
  const technical=V2.planPreview({...snap({...ADVANCED,trailExperience:'none'}),goal:{family:'trail_corto',km:23,plus:1150,minus:1100,technical:'alta',date:'2027-07-04',priority:'A'}});
  assert.ok(!facts(technical).some(f=>f.hardDownhill));
  const flat=V2.planPreview({...snap(REGULAR,{days:days(90,['run','strength']).map(d=>({...d,terrain:'flat'}))}),goal:{family:'trail_largo',km:57,plus:3100,minus:2900,technical:'media',date:'2027-07-04',priority:'A'}});
  assert.ok(!facts(flat).some(f=>f.kind==='trail'));assert.ok(flat.race.gaps.includes('terrain'));
});

test('carrera C el sábado: nada duro el viernes ni el domingo y una salida menos',()=>{
  const o=V2.planPreview(snap(ADVANCED,{events:[{priority:'C',date:'2027-01-09',km:5,effort:'hard'}]}));
  assert.ok(!runs(o).some(f=>f.hard&&[4,5,6].includes(dayOf(f))));
  assert.ok(runs(o).length<=4);
  assert.equal(o.race.eventsConsidered[0].priority,'C');
});

test('dolor o datos que faltan: ninguna carrera, preguntas y revisión',()=>{
  const pain=V2.planPreview(snap({...ADVANCED,knownPain:true},{signals:{pain:'increasing',watch:'excellent'}}));
  assert.equal(runs(pain).length,0);assert.equal(pain.review.decision,'review');
  const unknown=V2.planPreview(snap({walk30:null,knownPain:null}));
  assert.equal(runs(unknown).length,0);assert.ok(unknown.profile.questions.length);
});

test('sin respuesta del día siguiente se consolida; con dos salidas bien toleradas se propone subir',()=>{
  const prev=(followUp)=>['2026-12-29','2026-12-31'].map(date=>({date,sport:'run',completed:true,runSec:180,walkSec:1320,rpe:2,pain:0,followUp}));
  const silent=V2.planPreview(snap(RESTART,{previous:prev(null)}));
  assert.equal(silent.review.decision,'consolidate');
  assert.ok(runs(silent).every(f=>f.runSec===180));
  const good=V2.planPreview(snap(RESTART,{previous:prev({pain:0,alteredGait:false})}));
  assert.equal(good.review.decision,'progress');
  assert.ok(runs(good).every(f=>f.runSec===360),'siguiente escalón: 6 × 1 min');
  assert.ok(runs(good).every(f=>f.totalSec===1500));
});

test('cansancio repetido reduce; una sesión peor con calor no rehace nada',()=>{
  const tired=V2.planPreview(snap(REGULAR,{signals:{state7:2.1,historicalState:4,poorSleep:true,rpeIncrements:[2,2,2],comparisons:['worse','worse']}}));
  assert.equal(tired.review.decision,'reduce');
  const normal=V2.planPreview(snap(REGULAR));
  assert.ok(runs(tired).reduce((s,f)=>s+f.runSec,0)<runs(normal).reduce((s,f)=>s+f.runSec,0));
  const heat=V2.planPreview(snap(REGULAR,{signals:{heat:true,comparisons:['worse'],state7:4,historicalState:4}}));
  assert.equal(heat.review.decision,'maintain');assert.equal(heat.review.rebuiltWholeSeason,false);assert.ok(heat.review.uncertainty);
});

test('todas las combinaciones de días (128) en iniciación: semana válida para el auditor y sin días seguidos',()=>{
  for(let mask=0;mask<128;mask++){
    const d=days(30).map(x=>mask&(1<<x.day)?x:{...x,maxMin:0,types:[]});
    const o=V2.planPreview(snap(RESTART,{days:d}));
    assert.equal(o.audit.ok,true,`máscara ${mask}: ${JSON.stringify(o.audit.findings)}`);
    const r=runs(o).map(dayOf).sort((a,b)=>a-b);
    for(let i=1;i<r.length;i++)assert.ok(r[i]-r[i-1]>=2,`máscara ${mask}`);
    assert.ok(r.length<=2);
  }
});

test('temporada provisional hasta A y salida reproducible',()=>{
  const o=V2.planPreview(snap(RESTART));
  assert.ok(o.season.phases.length>=3);
  assert.equal(o.season.phases.reduce((s,p)=>s+p.weeks,0),o.race.race.weeksToA);
  assert.deepEqual(V2.planPreview(snap(RESTART)),o);
});
