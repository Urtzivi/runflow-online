// Planificador V2 · entrega 2: M1 (perfil) y M2 (carrera). Datos sintéticos.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../public/js/planner-v2-profile.js');
const A=require('../public/js/planner-v2-audit.js');

const days=(maxMin=90,types=['run','strength','trail','walk'])=>Array.from({length:7},(_,day)=>({day,maxMin,types}));
const base=(athlete={},goal={})=>({asOf:'2027-01-03T19:00:00+01:00',start:'2027-01-04',
  athlete:{adult:true,walk30:true,knownPain:false,...athlete},
  goal:{family:'10K',km:10,plus:0,minus:0,technical:'asfalto',date:'2027-07-04',priority:'A',aim:'finish',...goal},
  days:days(),events:[],previous:[],signals:{}});
const run=(snap)=>{const p=M.assessAthlete(snap);return {p,r:M.analyseDemands(snap,p),e:M.entryPrescription(p)};};

test('misma agenda y carrera, distinta evidencia → distinto perfil y dosis',()=>{
  const restart=run(base({runningBreakYears:5,confirmedHistory:{frequency:0,runMin:0,continuousMin:0,weeks:4}}));
  const regular=run(base({confirmedHistory:{frequency:3,runMin:155,continuousMin:60,weeks:4}}));
  assert.equal(restart.p.profile,'reinicio');assert.equal(regular.p.profile,'regular');
  assert.equal(restart.e.kind,'caco');assert.equal(regular.e.kind,'running');
});

test('sin historial ni entrevista nunca hereda «regular» y no corre',()=>{
  const {p,e}=run(base({walk30:null,knownPain:null}));
  assert.notEqual(p.profile,'regular');
  assert.ok(p.noRunsUntilAnswered);assert.equal(e.kind,'none');
  assert.ok(p.questions.length>=2);
});

test('más días libres no cambian el perfil ni la dosis de entrada',()=>{
  const few={...base({runningBreakYears:5}),days:days(30).slice(0,3)};
  const many={...base({runningBreakYears:5}),days:days(120)};
  assert.deepEqual(run(few).e,run(many).e);
  assert.equal(run(few).p.profile,run(many).p.profile);
});

test('reinicio: dos salidas de 25 min con 6 × (30 s + 2 min) = 3 min de trote cada una',()=>{
  const {e}=run(base({runningBreakYears:5}));
  assert.equal(e.sessions,2);assert.equal(e.optional,false);
  const f=A.sessionFacts({sport:'Run',workout_date:'2027-01-05',blocks:e.blocks});
  assert.deepEqual(f.blockSeconds,[300,900,300]);
  assert.equal(f.runSec,180);assert.equal(f.walkSec,1320);assert.equal(f.hard,false);
});

test('activo en bici: caminar y trotar, la bici no cuenta como carrera',()=>{
  const {p,e}=run(base({otherSport:'bike',bikeHours:12,confirmedHistory:{frequency:0,runMin:0,continuousMin:0,weeks:4}}));
  assert.equal(p.profile,'activo');assert.equal(p.capacities.impacto.state,'adquisicion');
  assert.ok(e.runSecPerSession<=360);assert.ok(e.maxSessions<=3);
});

test('dolor que va a más bloquea aunque el reloj diga que está muy bien',()=>{
  const {p,e,r}=run({...base({knownPain:true,qualityHistory:true,confirmedHistory:{frequency:5,runMin:310,continuousMin:95,weeks:12}}),signals:{pain:'increasing',alteredGait:true,watch:'excellent'}});
  assert.ok(p.blockers.length);assert.equal(e.kind,'none');assert.notEqual(r.feasibility,'viable');
});

test('dolor al día siguiente de una salida bloquea; sin respuesta no se sube',()=>{
  const painful=run({...base({runningBreakYears:5}),previous:[{date:'2027-01-02',sport:'run',completed:true,pain:0,rpe:2,followUp:{pain:5,alteredGait:true}}]});
  assert.ok(painful.p.stopRunning);
  const silent=run({...base({runningBreakYears:5}),previous:[{date:'2026-12-31',sport:'run',completed:true,pain:0,rpe:2,followUp:null}]});
  assert.equal(silent.p.stopRunning,false);
  assert.equal(silent.p.pendingFollowUp.length,1);
  assert.ok(silent.p.questions.some(q=>/día siguiente/.test(q)));
});

test('menor de edad: no se reutiliza la prescripción de adulto',()=>{
  const {p,e}=run(base({adult:false,confirmedHistory:{frequency:2,runMin:45,continuousMin:20,weeks:4}}));
  assert.equal(e.kind,'none');assert.ok(p.questions.length);
});

test('el historial a mano vale aunque no haya reloj y deja rastro de evidencia',()=>{
  const {p}=run(base({qualityHistory:true,confirmedHistory:{frequency:5,runMin:310,continuousMin:95,weeks:12}}));
  assert.equal(p.profile,'avanzado');assert.ok(p.evidenceIds.includes('declaracion-historial'));
  assert.equal(p.baseline.runSecWeek,310*60);
});

test('trail: se conserva el desnivel negativo y no se deduce del positivo',()=>{
  const known=run(base({},{family:'trail_largo',km:57,plus:3100,minus:2900,technical:'media'}));
  assert.equal(known.r.descentM,2900);
  const unknown=run(base({},{family:'trail_corto',km:23,plus:1150,minus:null,technical:'media'}));
  assert.equal(unknown.r.descentM,null);
  assert.ok(unknown.r.questions.some(q=>/negativo/.test(q)));
});

test('dos trails de igual distancia y D+: el técnico con más bajada pide más atención a bajar',()=>{
  const runnable=run(base({confirmedHistory:{frequency:3,runMin:155,continuousMin:60,weeks:4}},{family:'trail_corto',km:23,plus:1150,minus:300,technical:'baja'}));
  const technical=run(base({confirmedHistory:{frequency:3,runMin:155,continuousMin:60,weeks:4}},{family:'trail_corto',km:23,plus:1150,minus:1500,technical:'alta'}));
  assert.ok(technical.r.reasons.some(t=>/bajar/.test(t)));
  assert.ok(!runnable.r.reasons.some(t=>/mucha bajada/.test(t)));
});

test('sin acceso a montaña queda la brecha de terreno',()=>{
  const snap={...base({confirmedHistory:{frequency:3,runMin:155,continuousMin:60,weeks:4}},{family:'trail_largo',km:57,plus:3100,minus:2900}),days:days(90,['run','strength']).map(d=>({...d,terrain:'flat'}))};
  const {r}=run(snap);
  assert.ok(r.gaps.includes('terrain'));assert.equal(r.feasibility,'conditional');
});

test('un 4K no se convierte en 5 km',()=>{
  const {r}=run(base({},{family:undefined,km:4,plus:0,minus:0}));
  assert.equal(r.race.km,4);assert.equal(r.family,'5K');
});

test('maratón en 5 semanas desde reinicio: hay que revisar el objetivo',()=>{
  const {r}=run(base({runningBreakYears:5},{family:'maraton',km:42.195,date:'2027-02-07'}));
  assert.equal(r.feasibility,'review');
  assert.ok(r.reasons.some(t=>/revisar el objetivo/.test(t)));
});

test('una B a dos días de la A compromete la A; una C se cuenta como carga',()=>{
  const b=run({...base({qualityHistory:true,confirmedHistory:{frequency:5,runMin:310,continuousMin:95,weeks:12}},{family:'maraton',km:42.195}),
    events:[{priority:'B',date:'2027-07-02',km:32,plus:1900,minus:2100,technical:'alta'}]});
  assert.equal(b.r.feasibility,'conditional');assert.equal(b.r.eventsConsidered[0].date,'2027-07-02');
  const c=run({...base({confirmedHistory:{frequency:3,runMin:155,continuousMin:60,weeks:4}}),events:[{priority:'C',date:'2027-01-09',km:5,effort:'hard'}]});
  assert.match(c.r.eventsConsidered[0].impact,/no se añade otra carga/);
});

test('resultado reproducible: misma entrada, misma salida',()=>{
  const snap=base({runningBreakYears:5});
  assert.deepEqual(run(structuredClone(snap)),run(structuredClone(snap)));
});
