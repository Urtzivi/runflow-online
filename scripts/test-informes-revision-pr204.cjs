// Revisión independiente del PR 204 (ChatGPT, 2 ene 2027) sobre 36c0fdb, incorporada sin cambios en las aserciones.
// Se ejecuta desde la raíz del repositorio: node --test scripts/test-informes-revision-pr204.cjs
// RunFlow · revisión independiente del PR 204 en 36c0fdb. Solo datos sintéticos.
// Desde la raíz de la rama del PR, ejecuta node --test /ruta/RunFlow_PR204_revision.cjs
// No requiere servidor, credenciales ni datos de atletas. Los fallos son pruebas de regresión.
// Claude Code: corrige las causas en el PR 204 y conserva estos casos. Añade cobertura de
// integración de las vistas para el atleta y el entrenador. No publiques, fusiones ni despliegues.
// Verifica también el cierre programado por deporte y el histórico mensual de 3, 6 y 12 meses.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require(require('node:path').resolve('public/js/training-reports-model.js'));
const athlete={id:'synthetic-runner'};
const obs=(date='2026-11-27',value=256,patch={})=>({id:'synth-'+date,discipline:'run',indicator:'LT2',unit:'s_km',value,effective_date:date,status:'accepted',method:'Lactato',protocol:'P1',protocol_version:'1',terrain:'llano',...patch});
const monthly=(observations)=>R.buildMonthReport({athlete,month:'2026-12',discipline:'run',observations,cutoff:'2027-01-02T09:00:00Z'});
function session({title='Umbral LT2',link='LT2',rhythm=256,comment='Bien',observations=[obs()],planned='2026-12-15',actual=planned}={}){
 const log={status:'completed',actual_duration_min:50,rpe:6,comment};
 return R.buildSessionReport({athlete,today:'2027-01-02',cutoff:'2027-01-02T12:00:00Z',log,observations,
 workout:{id:'synth-w',title,sport:'Run',workout_date:planned,manual_log:log,execution_status:'completed',planned_duration_min:50,
 blocks:[{type:'central',repetitions:3,work_value:8,work_unit:'m',target:link==='LT1'?'5:03-5:07/km':'4:14-4:18/km'},{type:'runflow_meta',threshold_link:link}]},
 activities:[{id:'synth-a',sport:'Run',activity_date:actual,duration_sec:3000}],
 blocks:{segmentation:'intervals',blocks:[1,2,3].map(n=>({n,main_work:true,kind:'work',duration_seconds:480,planned_duration_seconds:480,pace_sec_per_km:rhythm,source:'intervals',target:{pace:link==='LT1'?{min:303,max:307}:{min:254,max:258}}}))}});
}
const message=r=>r.athlete_view.sections.find(s=>s.id==='trabajado').text;
test('Control · 3 series dentro de rango y referencia explícita',()=>{
 const r=session();assert.equal(r.metrics.execution.inside,3);assert.equal(r.threshold.near,'LT2');
});
test('01 · Tres series a 6:00/km, objetivo 4:14–4:18, LT2 a 4:16. No afirmar cercanía al LT2',()=>{
 const r=session({rhythm:360});assert.equal(r.metrics.execution.inside,0);
 assert.notEqual(r.threshold.near,'LT2',r.athlete_view.summary+' '+message(r));
 assert.doesNotMatch(message(r),/es compatible con ese objetivo/i);
});
test('02 · Primer umbral LT1 no significa segundo umbral',()=>{
 const r=session({title:'Primer umbral LT1',link:'LT1',observations:[obs('2026-11-27',305,{indicator:'LT1'})],rhythm:305});
 assert.doesNotMatch(message(r),/segundo umbral/i);
});
test('03 · Al ritmo exacto de LT2 no se está por encima ni por debajo',()=>{
 const r=session({link:null});assert.equal(r.metrics.execution.inside,3);
 assert.doesNotMatch(message(r),/por (encima|debajo) de tu LT2/i);
});
test('04 · Una primera prueba válida en diciembre debe aparecer como nueva',()=>{
 const r=monthly([obs('2026-12-28',252)]);assert.equal(r.metrics.cards.find(c=>c.indicator==='LT2').state,'punto_de_partida');
 assert.doesNotMatch(r.athlete_view.kicker+' '+r.athlete_view.summary,/sin nueva evaluación|sin una prueba/i);
});
test('05 · Dos protocolos desconocidos no justifican una comparación de lactato',()=>{
 const r=monthly([obs('2026-11-27',256,{protocol:null,protocol_version:null}),obs('2026-12-28',252,{protocol:null,protocol_version:null})]);
 assert.notEqual(r.metrics.cards.find(c=>c.indicator==='LT2').state,'comparado',r.athlete_view.summary);
});
test('06 · Sin actividades nuevas la misma evidencia no da una variación mensual nueva',()=>{
 const series=['2026-11-30','2026-12-31'].map(date=>({date,ref_hr:135,pace_s_km:314,runs:['a','b','c'],method:'fijo'}));
 const x=R.seriesMonth(series,{month:'2026-12',indicator:'EFFICIENCY_HR'});
 assert.equal(x.comparable,false,JSON.stringify(x));
});
test('07 · Editar únicamente el comentario compartido debe actualizar la revisión del entrenador',()=>{
 const a=session(),b=session({comment:'Tuve que parar al acabar'});
 assert.notEqual(a.coach_annex.athlete_comment,b.coach_annex.athlete_comment);
 assert.notEqual(a.source_fingerprint,b.source_fingerprint,'saveDraft considera el cambio como unchanged. No incluir nunca la nota privada.');
});
test('08 · Si se adelanta una sesión, no usar una medición posterior a la actividad',()=>{
 const r=session({planned:'2026-12-16',actual:'2026-12-15',observations:[obs(),obs('2026-12-16',250)]});
 const ref=r.threshold.references_used.find(o=>o.indicator==='LT2');
 assert.ok(!ref || ref.date<='2026-12-15',JSON.stringify(ref));
});
