const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../assistant-coaching');
const F=require('../assistant-followup');
const W=require('../assistant-week-edit');
const {MCP_TOOLS}=require('../assistant-api-hook');
const {answer}=require('../questionnaire-api');
const climb=Array.from({length:31},(_,i)=>[43+i*.001,-2,100+i*9]);
const down=climb.map(([lat,lon],i)=>[lat+.031,lon,370-i*8]);
const streams=points=>[{type:'latlng',data:points.map(p=>p.slice(0,2))},{type:'altitude',data:points.map(p=>p[2])}];

test('perfil de trail: cortes de segmento, descenso y ausencias de altitud',()=>{
  const p=C.profile([climb,down]);
  assert.deepEqual(p.tramos.map(t=>t.tipo),['subida','bajada']);
  assert.ok(p.distance_m>6600 && p.distance_m<6700);
  assert.equal(p.desnivel_observado_m,270);
  assert.equal(C.profile([climb.map(p=>[p[0],p[1],null])]).desnivel_observado_m,null);
  assert.equal(C.streamProfile(streams(climb)).tramos.length,1);
});

test('una subida y una bajada en días distintos no prueban una secuencia',()=>{
  const {tramos}=C.profile([climb,down]);
  assert.deepEqual(C.pairedExposures(tramos,[{id:'a',tramos:[tramos[0]]},{id:'b',tramos:[tramos[1]]}])[0].actividades,[]);
  assert.deepEqual(C.pairedExposures(tramos,[{id:'c',tramos}])[0].actividades,['c']);
});

test('perfil asociado al atleta y edición; guarda desnivel sin coordenadas',async()=>{
  let saved;const db=async(t,q,opt)=>{if(t==='goals'){assert.match(q,/athlete_id=eq.a&id=eq.g/);return [{id:'g',name:'Trail'}];}saved=opt.body;return [];};
  await C.saveCourse(db,'coach','a','g',{edition:'2027',segments:[climb]});
  assert.equal(saved.template_data.edicion,'2027');
  assert.equal(saved.template_data.tramos[0].desnivel_m,270);
  assert.equal(saved.template_data.segments,undefined);
  await assert.rejects(C.saveCourse(async()=>[],'coach','b','g',{edition:'x',segments:[climb]}));
});

test('trazas parciales: conserva referencias y marca sin perfil, sin dar por hecho falta de preparación',async()=>{
  const course=C.profile([climb]);
  const db=async table=>table==='workout_templates'?[{template_data:course}]:[{id:'yes',intervals_activity_id:'r'},{id:'unknown'}];
  const r=await C.courseComparison(db,'a','g','2026-12-28',async()=>streams(climb));
  assert.deepEqual(r.sin_perfil,['unknown']);assert.equal(r.comparacion[0].coincidencias[0].id,'yes');
  assert.equal(r.desde,'2026-11-17');
});

test('carga semanal: fútbol manual sin RPE, actividad vinculada y carga cero son distinguibles',()=>{
  const acts=[{id:'act',workout_id:'w',activity_date:'2026-12-28',load:0}];
  const logs=[{id:'m',workout_id:'w',created_at:'2026-12-28',actual_duration_min:42,rpe:6},{id:'f',comment:'RF_FOOTBALL|'+JSON.stringify({kind:'match',plan_date:'2026-12-28',minutes_played:50}),rpe:null},{id:'internal',comment:'RUNFLOW_DAILY_CHECKIN:{}'}];
  const r=C.evidence(acts,logs,[],'2026-12-28','2027-01-03');
  assert.equal(r.length,3);assert.equal(r[0].en_total,true);assert.equal(r[0].carga,0);
  assert.deepEqual(r[1].actividades_vinculadas,['act']);assert.equal(r[1].en_total,false);
  assert.equal(r[2].id,'f');assert.equal(r[2].minutos,50);assert.equal(r[2].carga_estimada,null);
});

test('seguimiento tras la siguiente sesión comparable; reintento conserva la respuesta',async()=>{
 const src={id:'a',sport:'Run',activity_date:'2026-12-01',duration_sec:3600,name:'Tirada'};
 const items=new Map();let acts=[src];
 const db=async(t,q,opt)=>{
   if(t==='activities')return q.includes('&id=eq.')?[src]:acts;
   if(opt?.method==='POST'){if(!items.has(opt.body.id))items.set(opt.body.id,opt.body);return [];}
   if(opt?.method==='PATCH'){const id=new URLSearchParams(q).get('id').slice(3);Object.assign(items.get(id),opt.body);return [items.get(id)];}
   return [...items.values()];
 };
 const args={activity_id:'a',question:'¿Cómo ha evolucionado la sensación de piernas vacías?'};
 const {id}=await F.schedule(db,'c','a',args);
 assert.equal((await F.eligible(db,'a',[{...items.get(id).template_data}])).length,0);
 acts.push({...src,id:'b',activity_date:'2026-12-05',duration_sec:1200});
 await assert.rejects(answer(db,'a',id,{answers:{q1:'Se ha resuelto'}}));
 acts.push({...src,id:'c',activity_date:'2026-12-09',duration_sec:3650});
 const result=await answer(db,'a',id,{answers:{q1:'Se ha resuelto'}});
 assert.equal(result.status,'answered');
 await F.schedule(db,'c','a',args);assert.equal(items.size,1);assert.equal(items.get(id).template_data.answers.q1,'Se ha resuelto');
});

test('no confundir un rodaje suave con umbral por tener la misma duración',()=>{
 const s={id:'a',activity_date:'2026-12-01',sport:'Run',duration_sec:2400,tipo:'threshold'};
 const a={...s,id:'b',activity_date:'2026-12-03',workout_id:'w'};
 assert.equal(F.comparable(s,a,new Map([['w','easy']])),false);
 assert.equal(F.comparable(s,a,new Map([['w','threshold']])),true);
});

test('semana interrumpida: comparar sin escribir, identificar inviabilidad y preservar el original',async()=>{
 const original={id:'w',sport:'Run',workout_date:'2027-01-10',planned_duration_min:65,title:'Tirada'};
 const db=async(t,q,opt)=>{assert.equal(opt,undefined);return t==='training_weeks'?[{id:'week'}]:t==='workouts'?[original]:[];};
 const verify=async sessions=>({ok:sessions.every(w=>w.planned_duration_min<=70),failures:[]});
 const option={title:'Conservar',benefit:'Duración',tradeoff:'Sin cuestas',changes:[]};
 const result=await W.compareOptions(db,'a',{week_start:'2027-01-04',options:[option,{...option,changes:[{action:'modify',workout_id:'w',workout:{planned_duration_min:90}}]}]},'2027-01-07',verify);
 assert.deepEqual(result.opciones.map(o=>o.viable),[true,false]);assert.equal(original.planned_duration_min,65);
});

test('el conector ofrece las cuatro funciones a los agentes',()=>{
 const names=MCP_TOOLS.map(t=>t.name);
 for(const name of ['get_course_readiness','compare_week_options','schedule_session_followup','get_week_review'])assert.ok(names.includes(name),name);
});

test('asfalto: cumplir todas las repeticiones con coste excesivo impide interpretar una progresión automática',()=>{
 const r=C.sessionDecision({actividad:{id:'s'},planificado:{rpe_esperado:'6–7'},cumplimiento_pct:100,valoracion_atleta:{esfuerzo_rpe_1a10:9,molestias_0a10:0}});
 assert.deepEqual(r.fuentes,['s']);assert.match(r.observaciones.join(' '),/RPE supera/);
 assert.equal(r.prioridad,'revisar antes de progresar');
});
test('dolor actual y falta de objetivo son explícitos incluso con pulso y ejecución normales',()=>{
 const r=C.sessionDecision({actividad:{id:'r',pulso_medio:130},valoracion_atleta:{molestias_0a10:2}});
 assert.match(r.observaciones.join(' '),/zancada/);assert.match(r.observaciones.join(' '),/Sin objetivo/);
});
