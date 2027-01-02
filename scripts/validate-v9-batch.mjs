import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = process.cwd();
const syntaxFiles = [
  'auth-recovery-hook.js','athlete-link-recovery-hook.js','learning-api-hook.js','assistant-api-hook.js','football-api-hook.js','library-policy-hook.js','session-comparison-metrics.js','v9-engine-hook.js','v9-supplement-hook.js','v9-reschedule-hook.js','public/js/login.js','public/js/activate.js','public/js/football.js','public/js/football-live.js','public/js/coach-football-integration.js','public/js/coach-football-program.js','public/js/football-readiness.js','public/js/runflow-dictation.js','public/js/football-default-program.js','public/js/football-schedule.js','public/js/football-week.js','public/js/coach-football-week.js',
  'public/js/coach-v9-batch.js','public/js/coach-v9-supplement.js','public/js/coach-v9-season-planner.js','public/js/coach-v9-season-bridge.js',
  'public/js/coach-v9-profile-availability.js','public/js/coach-v9-hierarchy.js','public/js/coach-v9-stepwise-final.js','public/js/coach-v9-session-generator-fix.js',
  'public/js/coach-v9-manual-planning.js','public/js/coach-v9-contextual-recommender-v2.js','public/js/coach-v9-plan-v2-import.js','public/js/coach-learning.js',
  'public/js/coach-athlete-context-export.js','public/js/coach-assistant.js','public/js/coach-athlete-evolution.js','public/js/coach-redesign.js',
  'public/js/athlete.js','public/js/athlete-v2-beta.js','public/js/athlete-v2-complete.js','public/js/athlete-v2-fixes.js','public/js/athlete-learning.js','public/js/athlete-native-readiness-notifications.js','public/js/athlete-strength-notifications.js','public/js/athlete-insights.js','public/js/athlete-nueva-cara.js',
];
for (const file of syntaxFiles) execFileSync(process.execPath, ['--check', path.join(root, file)], { stdio:'inherit' });

const dataDir=path.join(root,'data');
const parts=fs.readdirSync(dataDir).filter(name=>/^runflow-v9-library\.part\d+\.b64$/.test(name)).sort((a,b)=>Number(a.match(/part(\d+)/)[1])-Number(b.match(/part(\d+)/)[1]));
if(!parts.length)throw new Error('No se encontraron partes de la biblioteca V9.');
const encoded=parts.map(name=>fs.readFileSync(path.join(dataDir,name),'utf8').trim()).join('');
const decoded=JSON.parse(zlib.gunzipSync(Buffer.from(encoded,'base64')).toString('utf8'));
const sessions=Array.isArray(decoded.s)?decoded.s:[];
if(sessions.length!==307)throw new Error(`Biblioteca V9 incompleta: ${sessions.length}/307 sesiones.`);
const ids=sessions.map(row=>row.i||row.ID).filter(Boolean);
if(ids.length!==307||new Set(ids).size!==307)throw new Error('La biblioteca V9 necesita 307 IDs únicos.');

const norm=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const longSource=row=>/tirada larga|long run|duracion larga|larga aerobica/.test(norm(`${row.n||row.Nombre||''} ${row.f||row.Familia||''} ${row.o||row.Objetivo_primario||''}`));
const over60=sessions.filter(row=>Number(row.tm??row.Tiempo_total_min)>60&&!longSource(row));
const band45=sessions.filter(row=>!longSource(row)&&Number(row.tm??row.Tiempo_total_min)>=40&&Number(row.tm??row.Tiempo_total_min)<=50).length;
const band60=sessions.filter(row=>!longSource(row)&&Number(row.tm??row.Tiempo_total_min)>50&&Number(row.tm??row.Tiempo_total_min)<=60).length;

for(const file of ['public/coach.html','public/coach-base.html','public/coach-v8.html','public/coach-v9.html','public/athlete.html','public/athlete-base.html','public/athlete-v2.html'])if(!fs.existsSync(path.join(root,file)))throw new Error(`Falta ${file}.`);
const primaryCoach=fs.readFileSync(path.join(root,'public/coach.html'),'utf8');
const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
if(!server.includes("weeks.find(item => item.status === 'published') || weeks[0]"))throw new Error('Athlete no prioriza la semana publicada cuando existen duplicados históricos.');
// El compilador de Intervals vive en intervals-export.js desde la auditoría 3 (antes, dentro de server.js).
const compilerFile=fs.existsSync(path.join(root,'intervals-export.js'))&&!server.includes('function compileIntervalsWorkoutDescription')?fs.readFileSync(path.join(root,'intervals-export.js'),'utf8'):server;
if(compilerFile!==server&&!server.includes("require('./intervals-export.js')"))throw new Error('server.js no usa el compilador de intervals-export.js.');
const targetCompilerStart=compilerFile.indexOf('function normaliseIntervalsTarget');
const targetCompilerEnd=compilerFile.indexOf('function structuredWorkoutDurationMin',targetCompilerStart);
const workoutCompilerStart=compilerFile.indexOf('function compileIntervalsWorkoutDescription');
const workoutCompilerEnd=compilerFile.indexOf('function buildIntervalsEvent',workoutCompilerStart);
if([targetCompilerStart,targetCompilerEnd,workoutCompilerStart,workoutCompilerEnd].some(index=>index<0))throw new Error('No se encuentra el compilador de sesiones para Intervals.');
// El compilador usa la secuencia común de sesión (gesto andar/correr) desde la entrega 1 de la auditoría de arquitectura.
const compilerContext=compilerFile===server?{}:{Seq:createRequire(import.meta.url)(path.join(root,'public/js/session-sequence.js'))};
vm.runInNewContext(`
  const sanitiseText=(value,max=10000)=>String(value??'').slice(0,max);
  ${compilerFile.slice(targetCompilerStart,targetCompilerEnd)}
  ${compilerFile.slice(workoutCompilerStart,workoutCompilerEnd)}
  result=compileIntervalsWorkoutDescription({
    sport:'Run',session_objective:'Umbral',adaptation_target:'Umbral',
    blocks:[
      {type:'warmup',duration_min:15,target:'Z1-Z2 Pace'},
      {type:'central',name:'Trabajo de umbral',repetitions:3,work_value:8,work_unit:'m',target:'RPE 7/10',recovery_value:2,recovery_unit:'m',recovery_target:'Z1 Pace'},
      {type:'cooldown',duration_min:10,target:'Z1 Pace'}
    ]
  });
`,compilerContext);
if(!compilerContext.result.includes('Trabajo de umbral 3x\n- 8m Z4 Pace\n- 2m Z1 Pace'))throw new Error(`Intervals pierde la intensidad del bloque principal:\n${compilerContext.result}`);
for(const marker of ["location.replace('/login')",'/js/coach-v9-stepwise-final.js','/js/coach-v9-session-generator-fix.js','/js/coach-v9-manual-planning.js','/js/coach-v9-contextual-recommender-v2.js','/js/coach-v9-plan-v2-import.js','/js/coach-v9-supplement.js?v=9.3.0','/css/coach-v9-plan-v2-import.css','/coach-base.html','/js/coach-learning.js?v=1.0.0','/js/coach-athlete-context-export.js?v=1.0.0','/js/coach-athlete-evolution.js?v=1.7.0','/css/coach-athlete-evolution.css','/js/session-blocks.js?v=1.0.0','/css/session-blocks.css'])if(!primaryCoach.includes(marker))throw new Error(`Coach principal: falta ${marker}`);

const planningContextExport=fs.readFileSync(path.join(root,'public/js/coach-athlete-context-export.js'),'utf8');
for(const marker of ['runflow.athlete-planning-context.v1','mandatory_planning_rules','activity_type','max_minutes','training_zones','active_goals','seasons_and_plans','recent_activities','recent_recovery','excluded_for_privacy_and_security','Descargar contexto para planificar'])if(!planningContextExport.includes(marker))throw new Error(`Exportación de contexto incompleta: ${marker}`);

const manual=fs.readFileSync(path.join(root,'public/js/coach-v9-manual-planning.js'),'utf8');
for(const marker of ['runflow.week.v1','Pegar semana RunFlow','Estimar con historial','Pistas para construir este microciclo','persistCalendarWeek'])if(!manual.includes(marker))throw new Error(`Falta capacidad manual: ${marker}`);
const recommender=fs.readFileSync(path.join(root,'public/js/coach-v9-contextual-recommender-v2.js'),'utf8');
for(const marker of ['SESIONES CONTEXTUALES','Recomendadas para este contexto','P1:','Carga asignada','Ver toda la biblioteca','Crear desde cero','dynamic-profile','/api/v9/library','activities?oldest=','max_minutes','mountain','strength'])if(!recommender.includes(marker))throw new Error(`Falta recomendador: ${marker}`);

const importer=fs.readFileSync(path.join(root,'public/js/coach-v9-plan-v2-import.js'),'utf8');
for(const marker of ['runflow.plan.v2','RUNFLOW_PLAN_V2','Case ID:','coach_approved','Cargar temporada completa','goal_key','macrocycles','mesocycles','microcycles','workouts','antes de su objetivo','alreadyImported','Aprobar este plan como caso de aprendizaje','strengthErrors','video_url https','runningErrors'])if(!importer.includes(marker))throw new Error(`Falta capacidad importador V2: ${marker}`);
for(const route of ['/seasons','/goals','/macrocycles','/mesocycles','/microcycles'])if(!importer.includes(route))throw new Error(`El importador V2 no usa la ruta jerárquica ${route}.`);
for(const rule of ['el primer mesociclo no empieza con el macro','hay hueco o solapamiento','el último mesociclo no llega al final del macro','el último micro no llega al final del meso','está fuera de'])if(!importer.includes(rule))throw new Error(`Falta validación jerárquica V2: ${rule}`);

const athleteOfficial=fs.readFileSync(path.join(root,'public/athlete.html'),'utf8');
const athleteBetaJs=fs.readFileSync(path.join(root,'public/js/athlete-v2-beta.js'),'utf8');
const athleteFixesJs=fs.readFileSync(path.join(root,'public/js/athlete-v2-fixes.js'),'utf8');
for(const marker of ['/athlete-base.html','/js/session-blocks.js?v=1.0.0','/js/athlete.js?v=2.4.3.4','/js/athlete-v2-beta.js?v=2.0.5','/js/athlete-v2-complete.js?v=2.2.1','/js/athlete-v2-fixes.js?v=2.1.1','/js/athlete-learning.js?v=2.4.5','/js/athlete-insights.js?v=1.0.0','/js/athlete-nueva-cara.js?v=1.4.1','/css/athlete-nueva-cara.css?v=1.2.0','/css/athlete-movil.css?v=1.0.3','/js/athlete-movil.js?v=1.1.1','/js/runflow-notification-owner.js?v=1.1.2','/js/athlete-native-readiness-notifications.js?v=1.2.0','/js/athlete-strength-notifications.js?v=1.1.0','/css/athlete-v4.css?v=4.0.1','/css/athlete-learning.css?v=2.3.2',"location.replace('/login?mode=athlete')","runflowAthleteVersion='2.5.1-movil'"])if(!athleteOfficial.includes(marker))throw new Error(`Athlete oficial: falta ${marker}`);
if(!athleteBetaJs.includes('if(!changedByBaseView)return'))throw new Error('Athlete V2: el observador de actividades puede reaccionar a sus propias tarjetas.');
for(const marker of ['data-v2-sport="walk"','Paseo / senderismo',"credentials:'include'"])if(!athleteBetaJs.includes(marker))throw new Error(`Actividad manual Athlete incompleta: ${marker}`);
const athleteCompleteJs=fs.readFileSync(path.join(root,'public/js/athlete-v2-complete.js'),'utf8');
for(const marker of ["credentials:'include'","r.status===401","/api/auth/me"])if(!athleteCompleteJs.includes(marker))throw new Error(`Acciones Athlete sin recuperación de sesión cliente: ${marker}`);
if(!athleteFixesJs.includes("help&&help.textContent!==helpText"))throw new Error('Athlete V2: la corrección de textos puede provocar un bucle de MutationObserver.');
if(athleteOfficial.includes('athlete-v2-beta-banner'))throw new Error('Athlete oficial no debe mostrar el banner beta.');
const athleteJs=fs.readFileSync(path.join(root,'public/js/athlete.js'),'utf8');
for(const marker of ['renderDashboardError','Error al cargar tus datos','Reintentar'])if(!athleteJs.includes(marker))throw new Error(`Athlete no conserva el error del dashboard: falta ${marker}`);
for(const marker of ['exercise.video_url','Ver vídeo explicativo','noopener noreferrer'])if(!athleteJs.includes(marker))throw new Error(`Athlete no muestra vídeos de fuerza: falta ${marker}`);
for(const marker of ['webkitSpeechRecognition','recordFeedbackAudio',"recognition.lang='es-ES'",'Dictado listo. Revísalo antes de guardar.'])if(!athleteJs.includes(marker))throw new Error(`Athlete no permite dictar el feedback por voz: falta ${marker}`);
if(athleteJs.includes('/api/athlete/transcribe-feedback'))throw new Error('El dictado del feedback debe hacerse en el móvil, sin llamar a la transcripción de pago.');
for(const marker of ['/api/athlete/transcribe-feedback','OPENAI_TRANSCRIBE_MODEL','audio/transcriptions','readBuffer(req)'])if(!server.includes(marker))throw new Error(`Servidor sin transcripción de feedback: falta ${marker}`);
for(const marker of ['openActivityLog','selectedActivity?.feedback','activity_id:state.selectedActivity?.intervals_activity_id'])if(!athleteJs.includes(marker))throw new Error(`Athlete no permite valorar actividades no planificadas: falta ${marker}`);
for(const marker of ['ACTIVITY_FEEDBACK_PREFIX','feedbackForActivity','activity_id: externalActivityId','feedback: detail.feedback'])if(!server.includes(marker))throw new Error(`Servidor sin feedback vinculado a actividad: falta ${marker}`);
const athleteBeta=fs.readFileSync(path.join(root,'public/athlete-v2.html'),'utf8');
if(!athleteBeta.includes('/athlete-base.html')||!athleteBeta.includes('athlete-v2-beta-banner'))throw new Error('La ruta beta debe conservar su banner y usar la base preservada.');

const learningApi=fs.readFileSync(path.join(root,'learning-api-hook.js'),'utf8');
for(const marker of ['/api/v2/athlete/daily-checkin','/api/v2/athlete/pending-feedback','learning-summary','RUNFLOW_DAILY_CHECKIN','RUNFLOW_LEARNING_EVENT','baseline_mean','pre_state','feedback','cookies.rf_athlete','readAthleteSessionToken','crypto.timingSafeEqual'])if(!learningApi.includes(marker))throw new Error(`Learning API incompleta: ${marker}`);
const rescheduleApi=fs.readFileSync(path.join(root,'v9-reschedule-hook.js'),'utf8');
for(const marker of ['readAthleteSessionToken','c.rf_athlete','crypto.timingSafeEqual','if(!access&&refresh)'])if(!rescheduleApi.includes(marker))throw new Error(`Reprogramación Athlete sin recuperación de sesión: ${marker}`);
const athleteV2Api=fs.readFileSync(path.join(root,'v9-engine-hook.js'),'utf8');
for(const marker of ['readAthleteSessionToken','cookies.rf_athlete','crypto.timingSafeEqual','if(!access&&refresh)'])if(!athleteV2Api.includes(marker))throw new Error(`API Athlete V2 sin recuperación de sesión: ${marker}`);
const assistantApi=fs.readFileSync(path.join(root,'assistant-api-hook.js'),'utf8');
for(const marker of ['/api/assistant/athletes','daily-report','assistant-proposals','assistant-access','ALLOWED_SCOPES','crypto.timingSafeEqual','status:\'proposed\'','status:\'draft\'','path===\'/mcp\'','tools/list','tools/call','create_week_proposal','readOnlyHint'])if(!assistantApi.includes(marker))throw new Error(`Assistant API incompleta: ${marker}`);
const coachAssistant=fs.readFileSync(path.join(root,'public/js/coach-assistant.js'),'utf8');
// v1.1: aprobar escribe en el servidor (/approve), que guarda como borrador y no sobrescribe semanas publicadas.
if(!assistantApi.includes("data.kind==='week'&&published")||!assistantApi.includes("status:'draft'"))throw new Error('Aprobación de propuestas sin protección de semanas publicadas en el servidor');
for(const marker of ['Crear credencial','Aprobar y pasar a borrador',"status==='published'",'/approve','Revocar'])if(!coachAssistant.includes(marker))throw new Error(`Control Assistant de Coach incompleto: ${marker}`);
const coachLearning=fs.readFileSync(path.join(root,'public/js/coach-learning.js'),'utf8');
for(const marker of ['manual','imported','runflow_generated','ai_accepted','ai_modified','learning-event'])if(!coachLearning.includes(marker))throw new Error(`Captura de decisiones incompleta: ${marker}`);
const athleteLearning=fs.readFileSync(path.join(root,'public/js/athlete-learning.js'),'utf8');
for(const marker of ['Muy fatigado','Muy recuperado','daily-checkin','pending-feedback','Media personal','resetFeedbackForm'])if(!athleteLearning.includes(marker))throw new Error(`Check-in/feedback Athlete incompleto: ${marker}`);

const generator=fs.readFileSync(path.join(root,'public/js/coach-v9-session-generator-fix.js'),'utf8');
for(const marker of ['dur>60','isLongSession','targetMinutes','duration_mix','library_id','X-RunFlow-Planning-Origin'])if(!generator.includes(marker))throw new Error(`Política de duración/generación incompleta: ${marker}`);
const policy=fs.readFileSync(path.join(root,'library-policy-hook.js'),'utf8');
for(const marker of ['non_long_max_minutes:60','excluded_over_60_non_long','selection_balance_targets_min:[45,60]','No se recortan automáticamente'])if(!policy.includes(marker))throw new Error(`Política de biblioteca incompleta: ${marker}`);
const linkRecovery=fs.readFileSync(path.join(root,'athlete-link-recovery-hook.js'),'utf8');
for(const marker of ['user_id=eq.','email=ilike.','matches.length !== 1','authAdminUser','error?.status === 404','same-email auth conflict','replacing stale or mismatched auth link'])if(!linkRecovery.includes(marker))throw new Error(`Recuperación de vínculo Athlete incompleta: ${marker}`);

const loginHtml=fs.readFileSync(path.join(root,'public/login.html'),'utf8');
const loginJs=fs.readFileSync(path.join(root,'public/js/login.js'),'utf8');
const footballHtml=fs.readFileSync(path.join(root,'public/football.html'),'utf8');
const footballJs=fs.readFileSync(path.join(root,'public/js/football.js'),'utf8');
const footballLive=fs.readFileSync(path.join(root,'public/js/football-live.js'),'utf8');
const footballApi=fs.readFileSync(path.join(root,'football-api-hook.js'),'utf8');
const coachFootball=fs.readFileSync(path.join(root,'public/js/coach-football-integration.js'),'utf8');
const render=fs.readFileSync(path.join(root,'render.yaml'),'utf8');
if(!render.includes('-r ./assistant-api-hook.js')||!primaryCoach.includes('/js/coach-assistant.js?v=1.5.0'))throw new Error('Asistente RunFlow no está cargado en producción.');
if(!loginHtml.includes('forgotPassword')||!loginJs.includes('/api/auth/recover')||!render.includes('-r ./auth-recovery-hook.js'))throw new Error('Recuperación de contraseña incompleta.');
for(const marker of ['/api/athlete/football/summary',"location.replace('/football.html')"])if(!athleteOfficial.includes(marker))throw new Error(`Athlete no enruta Fútbol: falta ${marker}`);
for(const marker of ['Fuerza total + Potencia','Terraza','Tests & métricas','data:image/jpeg;base64','/js/football-live.js'])if(!footballHtml.includes(marker))throw new Error(`Beta original de Athlete Fútbol incompleta: falta ${marker}`);
for(const marker of ['/api/athlete/dashboard','/api/athlete/football/summary','Europe/Madrid','state.today=workouts.find'])if(!footballJs.includes(marker))throw new Error(`Cliente Fútbol incompleto: falta ${marker}`);
for(const marker of ['/api/auth/me','/api/athlete/dashboard','/api/v2/athlete/daily-checkin','/api/athlete/football/activity','Europe/Madrid','renderRealTraining'])if(!footballLive.includes(marker))throw new Error(`Conexión de la beta Fútbol incompleta: falta ${marker}`);
for(const marker of ['/api/athlete/football/summary','football-mode','manual_session_logs'])if(!footballApi.includes(marker))throw new Error(`API Fútbol incompleta: falta ${marker}`);
for(const marker of ['footballAthleteLink','Abrir Athlete Fútbol'])if(!coachFootball.includes(marker))throw new Error(`Coach Fútbol incompleto: falta ${marker}`);
const footballProgramEditor=fs.readFileSync(path.join(root,'public/js/coach-football-program.js'),'utf8');
for(const marker of ['/football-program','RF_FOOTBALL_DEFAULT_PROGRAM'])if(!footballProgramEditor.includes(marker))throw new Error(`Editor del programa Fútbol incompleto: falta ${marker}`);
for(const marker of ['/js/football-default-program.js','RunFlowFootball','applyProgram'])if(!footballHtml.includes(marker))throw new Error(`Athlete Fútbol no carga el programa del coach: falta ${marker}`);
for(const marker of ['/js/football-readiness.js','/js/athlete-native-readiness-notifications.js'])if(!footballHtml.includes(marker))throw new Error(`Athlete Fútbol sin readiness diario: falta ${marker}`);
if(!fs.readFileSync(path.join(root,'public/js/football-readiness.js'),'utf8').includes('/api/v2/athlete/daily-checkin'))throw new Error('Readiness de Fútbol sin check-in diario.');
if(!footballLive.includes('/api/athlete/football/program'))throw new Error('Athlete Fútbol no pide el programa del coach.');
if(!footballApi.includes('__runflow_football_program__'))throw new Error('API Fútbol sin programa editable.');
if(!server.includes("if (pathname === '/football') pathname = '/football.html'"))throw new Error('Falta la ruta limpia /football.');
if(!server.includes("microphone=(self)"))throw new Error('Permissions-Policy bloquea el micrófono: la nota de voz del feedback no puede grabar.');
if(!render.includes('-r ./football-api-hook.js'))throw new Error('La API de Fútbol no está cargada en Render.');
if(!render.includes('-r ./learning-api-hook.js')||!render.includes('-r ./library-policy-hook.js'))throw new Error('Los hooks de aprendizaje/biblioteca no están cargados en Render.');
for(const marker of ['optionalRows(\'perfil\'','optionalRows(\'semana\'','optionalRows(\'sesiones\'','[athlete-dashboard] semana decorada'])if(!server.includes(marker))throw new Error(`Dashboard Athlete no tolera fallos parciales: falta ${marker}`);
if(!render.includes('-r ./athlete-link-recovery-hook.js'))throw new Error('El hook de recuperación del vínculo Athlete no está cargado en Render.');
if(!linkRecovery.includes("url.pathname.startsWith('/api/v2/athlete/')"))throw new Error('El vínculo Athlete no cubre las rutas V2 de readiness.');

const comparisonModule=await import(`file://${path.join(root,'session-comparison-metrics.js')}`);
const comparison=comparisonModule.default||comparisonModule;
const workout={title:'VO2max 5 x 3 minutos',sport:'Run',blocks:[{type:'runflow_meta',library_id:'RF-VO2-01'}]};
const intervalActivity={avg_pace_sec_per_km:360,avg_hr:120,raw_summary:{icu_intervals:[
  {type:'WARMUP',moving_time:600,distance:1800,average_heartrate:120},
  {type:'WORK',moving_time:180,distance:750,average_heartrate:155},
  {type:'RECOVERY',moving_time:120,distance:300,average_heartrate:135},
  {type:'WORK',moving_time:180,distance:720,average_heartrate:158},
  {type:'COOLDOWN',moving_time:600,distance:1700,average_heartrate:125},
]}};
const blockMetric=comparison.metricForSession(intervalActivity,workout);
if(!blockMetric.available||blockMetric.scope!=='work_blocks'||blockMetric.work_blocks!==2)throw new Error('La comparación no está aislando los bloques de trabajo.');
if(Math.abs(blockMetric.pace_sec_per_km-244.9)>.1||Math.abs(blockMetric.avg_hr-156.5)>.1)throw new Error('Las medias ponderadas de bloques no son correctas.');
if(Math.abs(blockMetric.ratio-(blockMetric.pace_sec_per_km/blockMetric.avg_hr))>.001)throw new Error('El índice ritmo/FC no es correcto.');
const continuous=comparison.metricForSession({avg_pace_sec_per_km:300,avg_hr:150,raw_summary:{}},{title:'Rodaje Z2',sport:'Run',blocks:[]});
if(!continuous.available||continuous.scope!=='whole_activity'||continuous.ratio!==2)throw new Error('La comparación continua Z2 no usa la actividad completa.');
const identities=[
  {identity:comparison.identity({title:'VO2max 6 x 3',sport:'Run',blocks:[{type:'runflow_meta',library_id:'RF-1'}]})},
  {identity:comparison.identity({title:'VO2max 5 x 4',sport:'Run',blocks:[{type:'runflow_meta',library_id:'RF-2'}]})},
  {identity:comparison.identity({title:'VO2max 6 x 3',sport:'Run',blocks:[{type:'runflow_meta',library_id:'RF-3'}]})},
];
const sameName=comparison.findPreviousComparable(identities,2);
if(!sameName||sameName.match!=='same_name'||sameName.row!==identities[0])throw new Error('La comparación no prioriza sesiones del mismo nombre.');
const sameType=comparison.findPreviousComparable(identities,1);
if(!sameType||sameType.match!=='session_type'||sameType.row!==identities[0])throw new Error('La comparación no recurre al mismo tipo de sesión.');
const detailed=comparison.detailedBlocks(intervalActivity,{title:'Umbral 2 x 3',sport:'Run',blocks:[
  {type:'warmup',duration_min:10,target:'Z1-Z2'},
  {type:'central',name:'Umbral',repetitions:2,work_value:3,work_unit:'m',target:'Z4',recovery_value:2,recovery_unit:'m',recovery_target:'Z1'},
  {type:'cooldown',duration_min:10,target:'Z1'},
]});
if(detailed.length!==5||detailed.filter(x=>x.kind==='work').length!==2)throw new Error('El análisis detallado no separa trabajo y recuperaciones.');
if(detailed[1].planned_target!=='Z4'||detailed[1].pace!=='4:00/km'||detailed[1].average_hr!==155)throw new Error('El análisis detallado no conserva objetivo, ritmo y pulso por bloque.');
const reconstructed=comparison.detailedBlocks({raw_summary:{},streams:[
  {type:'time',data:Array.from({length:361},(_,i)=>i)},
  {type:'distance',data:Array.from({length:361},(_,i)=>i*3)},
  {type:'heartrate',data:Array.from({length:361},(_,i)=>130+Math.floor(i/180)*5)},
  {type:'velocity_smooth',data:Array.from({length:361},()=>3)},
]},{title:'2 x 3',sport:'Run',blocks:[{type:'central',name:'Trabajo',repetitions:2,work_value:3,work_unit:'m',target:'Z4'}]});
if(reconstructed.length!==2||!reconstructed.every(x=>x.source==='streams'&&x.pace_sec_per_km))throw new Error('No se reconstruyen los bloques desde streams cuando faltan intervalos.');
const thresholdSeconds=2655;
const thresholdTime=Array.from({length:thresholdSeconds+1},(_,i)=>i);
const thresholdSpeed=thresholdTime.map(second=>second<900?1000/309:second<1380?1000/251:second<1500?1000/334:second<1980?1000/265:second<2100?1000/327:1000/336);
const thresholdDistance=[];let accumulatedDistance=0;thresholdSpeed.forEach((value,index)=>{if(index)accumulatedDistance+=value;thresholdDistance.push(accumulatedDistance)});
const thresholdHr=thresholdTime.map(second=>second<900?105+(second/900)*11:second<1380?127+((second-900)/480)*15:second<1500?142-((second-1380)/120)*16:second<1980?132+((second-1500)/480)*18:second<2100?149-((second-1980)/120)*24:131-((second-2100)/555)*11);
const partialThreshold=comparison.detailedBlocks({duration_sec:thresholdSeconds,raw_summary:{},streams:[
  {type:'time',data:thresholdTime},{type:'distance',data:thresholdDistance},{type:'heartrate',data:thresholdHr},
  {type:'velocity_smooth',data:thresholdSpeed},{type:'cadence',data:thresholdTime.map(()=>82)},{type:'altitude',data:thresholdTime.map(()=>50)},
]},{title:"Umbral · 3 × 8'",sport:'Run',blocks:[
  {type:'warmup',duration_min:15,target:'Z1-Z2 / RPE 2-3'},
  {type:'central',name:'Trabajo de umbral',repetitions:3,work_value:8,work_unit:'m',target:'umbral controlado',recovery_value:2,recovery_unit:'m',recovery_target:'Trote muy suave'},
  {type:'cooldown',duration_min:10,target:'Z1 muy suave'},
]});
const thresholdWork=partialThreshold.filter(x=>x.kind==='work');
if(partialThreshold.length!==8||thresholdWork.filter(x=>x.completion_status==='complete').length!==2||thresholdWork[2].completion_status!=='not_started')throw new Error('La reconstrucción no identifica 2 de 3 bloques de umbral y conserva el tercero como no iniciado.');
if(Math.abs(thresholdWork[0].pace_sec_per_km-251)>1||Math.abs(thresholdWork[1].pace_sec_per_km-265)>1)throw new Error('La reconstrucción no agrega correctamente el ritmo de los bloques planificados.');
if(!Number.isFinite(thresholdWork[0].start_hr)||!Number.isFinite(thresholdWork[0].end_hr)||!Number.isFinite(thresholdWork[0].pace_variability_percent))throw new Error('El análisis fino no expone evolución de pulso y ritmo dentro del bloque.');
if(partialThreshold.at(-1).phase!=='cooldown'||partialThreshold.at(-1).duration_seconds!==555)throw new Error('La reconstrucción confunde la vuelta a la calma con el bloque de umbral omitido.');
const blockComparison=comparison.compareDetailedBlocks(detailed,detailed);
if(blockComparison.length!==2||blockComparison.some(x=>x.pace_change_sec_per_km!==0||x.hr_change!==0))throw new Error('La comparación repetición a repetición no es estable.');

console.log(`OK: 307/307 fuente; Learning V1 validado; vínculo Athlete protegido; ${over60.length} sesiones no-largas >60 se excluirán operativamente; catálogo fuente bandas 45=${band45}, 60=${band60}.`);
