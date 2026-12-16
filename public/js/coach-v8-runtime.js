(() => {
  const q = (s, r=document) => r.querySelector(s);
  const qa = (s, r=document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = async (url, options={}) => {
    const response = await fetch(url, { credentials:'same-origin', ...options, headers:{'Content-Type':'application/json',...(options.headers||{})} });
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
    return data;
  };
  const isoMonday = (date=new Date()) => { const d=new Date(date); const day=d.getDay()||7; d.setHours(12,0,0,0); d.setDate(d.getDate()-day+1); return d.toISOString().slice(0,10); };
  const addDays = (iso, days) => { const d=new Date(`${iso}T12:00:00`); d.setDate(d.getDate()+days); return d.toISOString().slice(0,10); };
  const dateLabel = iso => iso ? new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short'}).format(new Date(`${String(iso).slice(0,10)}T12:00:00`)) : '—';
  const shortWeek = iso => `${dateLabel(iso)}–${dateLabel(addDays(iso,6))}`;
  const pace = sec => { const n=Number(sec); if(!Number.isFinite(n)||n<=0)return '—'; const r=Math.round(n); return `${Math.floor(r/60)}:${String(r%60).padStart(2,'0')}/km`; };
  const num = (v, digits=0) => Number.isFinite(Number(v)) ? Number(v).toFixed(digits).replace('.',',') : '—';
  const initials = name => String(name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  const training = window.RunFlowTraining;
  let dashboardPending = [];
  const validatedHere = new Set();
  const reviewKey = item => item.type==='manual' ? manualValidationKey(item.athlete.id,item.workout) : `${item.athlete.id}:${item.activity.intervals_activity_id}`;
  const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const currentAthleteId = () => q('#athleteSelect')?.value || null;
  const currentAthleteName = () => q('#athleteSelect')?.selectedOptions?.[0]?.textContent?.trim() || 'Atleta';
  const manualValidationKey = (athleteId, workout) => `rf_v8_manual_validation:${athleteId}:${workout.id}:${workout.manual_log?.created_at||''}`;

  function correctedManualLoad(workout){
    const log=workout?.manual_log;
    if(!log || !['completed','partial'].includes(log.status) || (workout.activities||[]).length) return 0;
    const planned=Number(workout.planned_load||0);
    const plannedMin=Number(workout.planned_duration_min||0);
    const actualMin=Number(log.actual_duration_min||0);
    if(actualMin>0 && plannedMin>0) return Math.max(0, planned*(actualMin/plannedMin));
    if(log.status==='completed') return Math.max(0,planned);
    return 0;
  }
  function correctedWeekLoad(week){
    const activityLoad=Number(week?.execution?.load||0);
    const manual=(week?.workouts||[]).reduce((sum,w)=>sum+correctedManualLoad(w),0);
    return { total:activityLoad+manual, manual, activities:activityLoad };
  }

  function replaceSidebar(){
    const sidebar=q('.v8-sidebar'); if(!sidebar)return;
    sidebar.innerHTML=`
      <div class="v8-brand"><div class="v8-brand-mark">RF</div><div><strong>runflow</strong><small>COACH · V8.4</small></div></div>
      <div class="v8-team"><div class="v8-avatar">RF</div><div><b>Equipo RunFlow</b><span id="v8AthleteCount">Cargando atletas…</span></div></div>
      <div class="v8-nav-title">General</div>
      <nav class="v8-nav" id="v8GeneralNav">
        <button data-v8="summary" class="active"><span class="ico">▦</span><span>Resumen</span></button>
        <button data-v8="athletes"><span class="ico">♙</span><span>Atletas</span></button>
        <button data-v8="library"><span class="ico">▥</span><span>Biblioteca</span></button>
        <button data-v8="globalMessages"><span class="ico">☵</span><span>Mensajes</span><span id="v8GlobalMessageCount" class="count"></span></button>
      </nav>
      <div class="v8-selected-athlete"><small>Atleta seleccionado</small><select id="v8AthleteSelect"></select></div>
      <div class="v8-nav-title" id="v8AthleteTitle">Atleta</div>
      <nav class="v8-nav" id="v8AthleteNav">
        <button data-v8="plan"><span class="ico">▤</span><span>Planificación</span></button>
        <button data-v8="performance"><span class="ico">⌁</span><span>Análisis</span></button>
        <button data-v8="week"><span class="ico">□</span><span>Calendario</span></button>
        <button data-v8="activities"><span class="ico">↗</span><span>Actividades</span></button>
        <button data-v8="messages"><span class="ico">☵</span><span>Mensajes</span><span id="v8AthleteMessageCount" class="count"></span></button>
        <button data-v8="recovery"><span class="ico">♡</span><span>Recuperación</span></button>
      </nav>
      <div class="v8-nav-title" style="margin-top:18px">Previsualización</div>
      <nav class="v8-nav"><button id="v8AthleteApp" type="button"><span class="ico">▯</span><span>App del atleta</span></button></nav>
      <div class="v8-sidebar-foot"><div class="v8-sync"><i></i><div><b style="color:#fff">Intervals.icu</b><br>Datos compartidos con Coach</div></div></div>`;
    syncAthleteSelector();
    qa('[data-v8]',sidebar).forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.v8,button)));
    q('#v8AthleteApp',sidebar)?.addEventListener('click',()=>window.open('/athlete','_blank'));
    q('#v8AthleteSelect',sidebar)?.addEventListener('change', event=>{
      const original=q('#athleteSelect'); if(!original)return;
      original.value=event.target.value; original.dispatchEvent(new Event('change',{bubbles:true}));
      setTimeout(()=>{syncAthleteSelector(); renderAnalysis().catch(()=>{}); patchCalendarLoad().catch(()=>{});},500);
    });
  }

  function syncAthleteSelector(){
    const original=q('#athleteSelect'), target=q('#v8AthleteSelect'); if(!original||!target)return;
    const selected=original.value;
    target.innerHTML=[...original.options].map(o=>`<option value="${esc(o.value)}" ${o.value===selected?'selected':''}>${esc(o.textContent)}</option>`).join('');
    q('#v8AthleteTitle').textContent=currentAthleteName();
    q('#v8AthleteCount').textContent=`${original.options.length} atleta${original.options.length===1?'':'s'}`;
    const unread=q('#coachMessagesTabUnread');
    q('#v8AthleteMessageCount').textContent=unread && !unread.classList.contains('hidden') && unread.textContent!=='0' ? unread.textContent : '';
  }

  function setSidebarActive(button){ qa('.v8-nav button').forEach(b=>b.classList.toggle('active',b===button)); }
  function showSynthetic(id){
    qa('main.shell .view').forEach(v=>v.classList.remove('active'));
    q(`#${id}`)?.classList.add('active');
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function navigate(target, button){
    setSidebarActive(button);
    if(target==='globalMessages'){ showSynthetic('v8GlobalMessagesView'); renderGlobalMessages().catch(showRuntimeError); return; }
    const original=q(`main.shell>.tabs [data-view="${target}"]`);
    if(original) original.click();
    setTimeout(()=>{
      if(target==='summary') renderTeamDashboard().catch(showRuntimeError);
      if(target==='performance') renderAnalysis().catch(showRuntimeError);
      if(target==='week') patchCalendarLoad().catch(()=>{});
      if(target==='plan') installGuidedPlannerButton();
      syncAthleteSelector();
    },180);
  }

  function createSyntheticViews(){
    const main=q('main.shell'); if(!main)return;
    if(!q('#v8GlobalMessagesView')){
      const section=document.createElement('section'); section.id='v8GlobalMessagesView'; section.className='view'; section.style.marginTop='18px';
      section.innerHTML='<div class="v8-team-card"><div class="v8-team-card-head"><div><div class="v8-team-kicker">Equipo</div><h3>Mensajes</h3><p class="muted">Conversaciones de todos los atletas.</p></div></div><div class="v8-team-card-body" id="v8GlobalMessagesBody"><div class="v8-empty">Cargando mensajes…</div></div></div>';
      main.appendChild(section);
    }
  }

  async function athleteCalendars(weeksBack=6){
    const athletesData=await api('/api/coach/athletes?include_inactive=0&details=1');
    const athletes=athletesData.athletes||[];
    const current=isoMonday(); const oldest=addDays(current,-7*(weeksBack-1)), newest=addDays(current,6);
    const results=await Promise.all(athletes.map(async athlete=>{
      try{ const data=await api(`/api/coach/athletes/${encodeURIComponent(athlete.id)}/calendar?oldest=${oldest}&newest=${newest}`); return {athlete,weeks:data.weeks||[]}; }
      catch(error){ return {athlete,weeks:[],error:error.message}; }
    }));
    return {athletes,results,current,oldest,newest};
  }


  async function pendingForResult(result, lookbackDays=21){
    const minDate=addDays(today(),-lookbackDays);
    const candidates=training.records(result).filter(item=>item.date>=minDate && item.date<=today());
    // Una sola petición por atleta con todas sus actividades (antes: una por actividad).
    const ids=[...new Set(candidates.filter(item=>item.type!=='manual'&&item.activity?.intervals_activity_id).map(item=>String(item.activity.intervals_activity_id)))];
    let reviews=null;
    if(ids.length){
      try { reviews=(await api('/api/coach/athletes/'+encodeURIComponent(result.athlete.id)+'/activity-reviews?ids='+encodeURIComponent(ids.join(',')))).reviews||{}; }
      catch { reviews=null; }
    }
    return (await Promise.all(candidates.map(async item=>{
      if(item.type==='manual') return localStorage.getItem(manualValidationKey(item.athlete.id,item.workout))==='1'?null:item;
      const externalId=String(item.activity?.intervals_activity_id||'');
      if(reviews&&Object.prototype.hasOwnProperty.call(reviews,externalId)){
        const review=reviews[externalId];
        return review?.decision?null:{...item,review};
      }
      try {
        const detail=await api('/api/coach/athletes/'+encodeURIComponent(item.athlete.id)+'/activities/'+encodeURIComponent(externalId)+'/review');
        return detail.review?.decision?null:{...item,review:detail.review};
      } catch { return {...item,reviewUnavailable:true}; }
    }))).filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date));
  }

  // Origen de los datos de una sesión: actividad de Intervals.icu, registro manual en RunFlow o valoración en RunFlow Fútbol.
  function sourceHtml(item){
    const w=item.workout||{}, a=item.activity, f=item.football;
    let text='Sesión planificada en RunFlow', action='';
    if(item.type==='intervals'&&a?.intervals_activity_id){
      text='Actividad importada de Intervals.icu';
      action='<a class="btn secondary small" target="_blank" rel="noopener" href="https://intervals.icu/activities/'+encodeURIComponent(a.intervals_activity_id)+'">Abrir en Intervals.icu ↗</a>';
    } else if(item.type==='football'){
      const m=f?.match||{}, result={win:'Victoria',draw:'Empate',loss:'Derrota'}[m.result];
      const score=Number.isFinite(Number(m.goals_for))&&Number.isFinite(Number(m.goals_against))?` ${m.goals_for}–${m.goals_against}`:'';
      text='Valoración del deportista en RunFlow Fútbol · carga = minutos × RPE'+(f?.kind==='match'?` × 1,3 (partido) · ${f.minutes_played??'—'} min jugados${result?` · ${result}${score}`:''}${m.rating?` · nota ${m.rating}/10`:''}`:'');
      action='<button type="button" class="btn secondary small" data-source-football>Ver en Fútbol →</button>';
    } else if(item.type==='manual') text='Registro manual del atleta en RunFlow';
    if(item.type!=='intervals'&&item.type!=='football'&&w.id&&w.workout_date) action='<button type="button" class="btn secondary small" data-source-calendar>Ver en el calendario →</button>';
    return '<p class="v8-source-line" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:-4px 0 12px"><span class="v8-source-pill '+(item.type==='intervals'?'intervals':'')+'">Origen</span><span>'+esc(text)+'</span>'+action+'</p>';
  }
  function openSource(item, dialog){
    const w=item.workout||{};
    const pick=()=>{ if(String(currentAthleteId())!==String(item.athlete.id)) selectAthlete(item.athlete.id); };
    q('[data-source-calendar]',dialog)?.addEventListener('click',()=>{
      dialog.close(); pick();
      setTimeout(()=>{try{navigate('week',q('[data-v8="week"]'));if(typeof selectCalendarWeek==='function')selectCalendarWeek(isoMonday(new Date(`${w.workout_date}T12:00:00`)),true);setTimeout(()=>{if(typeof openSessionModal==='function')openSessionModal(w.id,w.workout_date);},400);}catch(error){showRuntimeError(error);}},300);
    });
    q('[data-source-football]',dialog)?.addEventListener('click',()=>{
      dialog.close(); pick();
      setTimeout(()=>q('#v8FootballNav')?.click(),300);
    });
  }

  // Validar una sesión: lo mismo desde el detalle (una a una) que desde «Validar seleccionadas».
  async function validateItem(item, comment=''){
    const w=item.workout||{}, a=item.activity;
    const mismatch=a&&training.mismatch(w.sport,a.sport);
    if(item.type==='intervals') await api('/api/coach/athletes/'+encodeURIComponent(item.athlete.id)+'/activities/'+encodeURIComponent(a.intervals_activity_id)+'/review',{method:'PUT',body:JSON.stringify({decision:'validated',coach_comment:comment || (mismatch?'Actividad revisada con cambio de deporte; no equivale al entrenamiento previsto.':'Actividad revisada desde el resumen.')})});
    else localStorage.setItem(manualValidationKey(item.athlete.id,w),'1');
    validatedHere.add(reviewKey(item));
  }

  // Selección múltiple en la cola: se recuerda por sesión (no por posición) para que sobreviva a los repintados.
  const selectedForBulk=new Set();
  let bulkRunning=false;
  function bulkBarHtml(pending){
    const keys=pending.map(reviewKey);
    const count=keys.filter(k=>selectedForBulk.has(k)).length;
    const all=pending.length>0&&count===pending.length;
    return `<label class="v8-bulk-all"><input type="checkbox" data-v8-bulk-all ${all?'checked':''} ${pending.length?'':'disabled'}> Seleccionar todas</label><span class="v8-bulk-count">${count?`${count} seleccionada${count===1?'':'s'}`:'Marca las sesiones que quieras validar a la vez'}</span><button type="button" class="btn primary small" data-v8-bulk-validate ${count&&!bulkRunning?'':'disabled'}>✓ Validar seleccionadas${count?` (${count})`:''}</button><span class="v8-bulk-status" role="status"></span>`;
  }
  async function validateSelected(dashboard){
    const items=dashboardPending.filter(item=>selectedForBulk.has(reviewKey(item)));
    if(!items.length||bulkRunning) return;
    bulkRunning=true;
    const bar=q('#v8BulkBar',dashboard), status=()=>q('.v8-bulk-status',bar);
    qa('input,button',bar).forEach(x=>x.disabled=true);
    const failed=[];
    // Una detrás de otra: las validaciones manuales guardan en la ficha del atleta y no deben pisarse.
    for(let i=0;i<items.length;i++){
      if(status()) status().textContent=`Validando ${i+1} de ${items.length}…`;
      try { await validateItem(items[i]); selectedForBulk.delete(reviewKey(items[i])); }
      catch(error){ failed.push({item:items[i],error}); }
    }
    bulkRunning=false;
    dashboardPending=dashboardPending.filter(row=>!validatedHere.has(reviewKey(row)));
    renderValidationState();
    const done=items.length-failed.length;
    const msg=failed.length?`${done} validada${done===1?'':'s'}. No se pudo${failed.length===1?'':'n'} validar ${failed.length}: ${failed.map(f=>esc(f.item.athlete.display_name)+' ('+esc(f.error.message)+')').join(', ')}. ${failed.length===1?"Sigue marcada":"Siguen marcadas"} para reintentar.`:`✓ ${done} sesi${done===1?'ón validada':'ones validadas'}.`;
    const s=q('#v8BulkBar .v8-bulk-status',dashboard); if(s){ s.innerHTML=msg; s.classList.toggle('bad',Boolean(failed.length)); }
  }

  function openRecord(item, review=false){
    let dialog=q('#v8SessionDetail');
    if(!dialog){dialog=document.createElement('dialog');dialog.id='v8SessionDetail';dialog.style.cssText='width:min(760px,95vw);max-height:90vh;overflow:auto;border:1px solid #ccd3c7;border-radius:18px;padding:24px';document.body.appendChild(dialog);}
    const w=item.workout||{}, a=item.activity, log=w.manual_log||{};
    const mismatch=a&&training.mismatch(w.sport,a.sport);
    const football=item.type==='football';
    const metric=v=>v===null||v===undefined||v===''?'Sin dato':esc(num(v,1));
    dialog.innerHTML='<button class="btn secondary" data-close style="float:right">Cerrar</button><h2>'+esc(item.athlete.display_name)+' · '+esc(a?.name||w.title||'Actividad')+'</h2><p>'+dateLabel(item.date||w.workout_date)+'</p>'+sourceHtml(item)+
      (item.type==='intervals'&&a?.intervals_activity_id&&window.RunflowCoachActivity?'<div data-activity-analysis></div><h3 style="margin:6px 0 8px">Plan vs real</h3>':'')+
      (mismatch?'<p role="alert" class="notice"><strong>Cambio de deporte:</strong> se había previsto '+esc(w.sport)+' y ha realizado '+esc(a.sport)+'. No se considera cumplida la sesión prevista. Revisar su objetivo.</p>':'')+
      (a&&!item.linked?'<p>Actividad sin sesión vinculada. La previsión del mismo día es solo una referencia; no se ha emparejado automáticamente.</p>':'')+
      '<table style="width:100%;text-align:left"><thead><tr><th>Dato</th><th>Previsto'+(w.id?'':' (sin sesión)')+'</th><th>Realizado</th></tr></thead><tbody>'+[
        ['Sesión',esc(football?'—':w.title||'—'),esc(a?.name||(football?w.title:log.status?'Registro manual':'Pendiente'))],
        ['Deporte',esc(football?'—':w.sport||'—'),esc(a?.sport||(log.status?w.sport:'—'))],
        ['Duración (min)',metric(w.planned_duration_min),metric(a?training.number(a.duration_sec)===null?null:a.duration_sec/60:log.actual_duration_min)],
        ['Distancia (km)',metric(w.planned_distance_km),metric(a?.distance_m==null?null:a.distance_m/1000)],
        ['Desnivel (m+)',metric(w.planned_elevation_m),metric(a?.elevation_gain_m)],
        ['Carga (puntos)',metric(w.planned_load),metric(item.load)],
        ['FC media / máxima', '—',metric(a?.avg_hr)+' / '+metric(a?.max_hr)],
        ['RPE / dolor','—',metric(log.rpe)+' / '+metric(log.pain)]
      ].map(row=>'<tr>'+row.map(cell=>'<td style="padding:8px;border-bottom:1px solid #ddd">'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
      (football?'<h3>Comentario del deportista</h3><p>'+esc(log.comment||'Sin comentario.')+'</p>':'<h3>Objetivo e intensidad prescritos</h3><p>'+esc(w.session_objective||w.adaptation_target||'Sin objetivo registrado')+'</p><pre style="white-space:pre-wrap;font-family:inherit">'+esc(w.structured_description||w.summary||'Sin instrucciones registradas')+'</pre><p>'+esc(log.comment||'')+'</p>')+
      (item.estimated?'<p>Carga manual estimada a partir de la carga prevista y la duración registrada.</p>':'')+
      (review?'<label>Comentario del entrenador<textarea id="v8ReviewComment" style="width:100%"></textarea></label><button class="btn primary" data-confirm>Validar actividad realizada</button>':'')+'<p role="status" data-status></p>';
    q('[data-close]',dialog).onclick=()=>dialog.close();
    openSource(item,dialog);
    const analysisHost=q('[data-activity-analysis]',dialog);
    if(analysisHost) window.RunflowCoachActivity.load(analysisHost,{athleteId:item.athlete.id,activityId:a.intervals_activity_id,log});
    if(item.type==='intervals'&&a?.intervals_activity_id&&window.RunflowSessionBlocks){
      const blocksButton=document.createElement('button');blocksButton.type='button';blocksButton.className='btn secondary';blocksButton.style.cssText='float:right;margin-right:8px';blocksButton.textContent='Ver sesión por bloques';
      blocksButton.onclick=()=>window.RunflowSessionBlocks.open({athleteId:item.athlete.id,activityId:a.intervals_activity_id,title:a.name||w.title||'Sesión'});
      q('[data-close]',dialog).after(blocksButton);
    }
    if(review) q('[data-confirm]',dialog).onclick=async event=>{
      const button=event.currentTarget;button.disabled=true;button.textContent='Guardando…';
      try {
        await validateItem(item,q('#v8ReviewComment',dialog).value);
        dashboardPending=dashboardPending.filter(row=>!validatedHere.has(reviewKey(row)));
        renderValidationState();
        dialog.close();
      } catch(error){q('[data-status]',dialog).textContent=error.message;button.disabled=false;button.textContent='Reintentar validación';}
    };
    if(!dialog.open)dialog.showModal();
  }

  function renderValidationState(){
    const dashboard=q('#v8TeamDashboard');if(!dashboard)return;
    const pending=dashboardPending;
    const list=q('.v8-validation-list',dashboard);
    // Olvida selecciones de sesiones que ya no están pendientes.
    const pendingKeys=new Set(pending.map(reviewKey));
    [...selectedForBulk].forEach(k=>{ if(!pendingKeys.has(k)) selectedForBulk.delete(k); });
    if(list)list.innerHTML=pending.map(validationRow).join('')||'<div class="v8-empty">✓ Todas las sesiones recientes están revisadas.</div>';
    let bar=q('#v8BulkBar',dashboard);
    if(!bar&&list){ bar=document.createElement('div'); bar.id='v8BulkBar'; bar.className='v8-bulk-bar'; list.before(bar); }
    const paintBar=()=>{ if(!bar) return; bar.hidden=!pending.length; bar.innerHTML=bulkBarHtml(pending);
      q('[data-v8-bulk-all]',bar)?.addEventListener('change',e=>{ pending.forEach(item=>e.target.checked?selectedForBulk.add(reviewKey(item)):selectedForBulk.delete(reviewKey(item))); qa('[data-v8-select]',dashboard).forEach(c=>{c.checked=e.target.checked;c.closest('.v8-validation-row')?.classList.toggle('selected',c.checked);}); paintBar(); });
      q('[data-v8-bulk-validate]',bar)?.addEventListener('click',()=>validateSelected(dashboard).catch(showRuntimeError)); };
    paintBar();
    qa('[data-v8-select]',dashboard).forEach(c=>c.onchange=()=>{ const key=reviewKey(pending[Number(c.dataset.v8Select)]); c.checked?selectedForBulk.add(key):selectedForBulk.delete(key); c.closest('.v8-validation-row')?.classList.toggle('selected',c.checked); paintBar(); });
    const badge=q('#v8ValidationQueue .v8-team-card-head>.badge',dashboard);
    if(badge)badge.textContent=`${pending.length} pendientes`;
    const hero=q('.v8-team-hero-copy p strong',dashboard);
    if(hero)hero.textContent=`${pending.length} sesión${pending.length===1?'':'es'} pendiente${pending.length===1?'':'s'} de validar`;
    qa('[data-v8-validate],[data-review-record]',dashboard).forEach(b=>b.onclick=()=>openRecord(pending[Number(b.dataset.v8Validate??b.dataset.reviewRecord)],true));
  }

  // La visión del equipo se pide desde varios sitios al arrancar (inicio, validaciones guardadas,
  // cambio de atleta). Se comparte una sola carga en curso y los datos se reutilizan 30 s;
  // el botón "↻ Actualizar" fuerza una carga nueva.
  let teamRender=null, teamRenderQueued=false, teamDataCache=null;
  function renderTeamDashboard(force=false){
    if(teamRender){ if(force) teamRenderQueued=true; return teamRender; }
    teamRender=renderTeamDashboardNow(force).finally(()=>{
      teamRender=null;
      if(teamRenderQueued){ teamRenderQueued=false; renderTeamDashboard(true).catch(showRuntimeError); }
    });
    return teamRender;
  }
  async function teamDashboardData(force){
    if(!force&&teamDataCache&&Date.now()-teamDataCache.at<30000) return teamDataCache;
    const {results,current}=await athleteCalendars(4);
    const pendingLists=await Promise.all(results.map(r=>pendingForResult(r,21)));
    teamDataCache={at:Date.now(),results,current,pendingLists};
    return teamDataCache;
  }
  window.RunFlowV8Dashboard={refresh:(options={})=>renderTeamDashboard(Boolean(options.force))};

  async function renderTeamDashboardNow(force=false){
    const summary=q('#summaryView'); if(!summary)return;
    let dashboard=q('#v8TeamDashboard');
    if(!dashboard){ dashboard=document.createElement('div'); dashboard.id='v8TeamDashboard'; summary.prepend(dashboard); const legacy=[...summary.children].find(x=>x!==dashboard); if(legacy) legacy.style.display='none'; }
    if(force||!teamDataCache||Date.now()-teamDataCache.at>=30000) dashboard.innerHTML='<div class="v8-empty">Cargando visión del equipo…</div>';
    const {results,current,pendingLists:cachedPending}=await teamDashboardData(force);
    const publishedWorkouts=results.flatMap(r=>(r.weeks||[]).filter(training.published).flatMap(w=>w.workouts||[])).filter(w=>w.workout_date>=current&&w.workout_date<=addDays(current,6));
    const planned=publishedWorkouts.length;
    const completed=publishedWorkouts.filter(w=>['completed','partial'].includes(w.execution_status)&&!(w.activities||[]).some(a=>training.mismatch(w.sport,a.sport))).length;
    const compliance=planned?Math.round((completed/planned)*100):0;
    // Las validaciones manuales se guardan en este navegador: se vuelven a mirar sin pedir nada al servidor.
    const pendingLists=cachedPending.map(list=>list.filter(item=>item.type!=='manual'||localStorage.getItem(manualValidationKey(item.athlete.id,item.workout))!=='1'));
    const pending=pendingLists.flat().filter(item=>!validatedHere.has(reviewKey(item))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    dashboardPending=pending;
    const recent=results.flatMap(training.records).sort((a,b)=>b.date.localeCompare(a.date));
    const todays=results.flatMap(r=>(r.weeks||[]).filter(training.published).flatMap(w=>(w.workouts||[]).filter(x=>x.workout_date===today()).map(workout=>({athlete:r.athlete,workout,date:workout.workout_date}))));
    dashboard.innerHTML=`
      <section class="v8-team-hero"><div class="v8-team-hero-copy"><span class="v8-team-chip"><i></i> SEMANA EN CURSO</span><h2>Tu equipo está<br>entrenando.</h2><p>Hay <strong class="accent">${pending.length} sesión${pending.length===1?'':'es'} pendiente${pending.length===1?'':'s'} de validar</strong>. El cumplimiento de las sesiones planificadas esta semana es del <strong class="accent">${compliance}%</strong>.</p><div class="v8-team-hero-actions"><button class="btn soft" id="v8ScrollValidation">Revisar sesiones →</button><button class="btn secondary" id="v8RefreshDashboard">↻ Actualizar</button></div></div><div class="v8-team-ring-wrap"><div><div class="v8-team-ring" style="--v8-team-compliance:${Math.min(100,compliance)}%"><div><strong>${compliance}%</strong><small>cumplimiento</small></div></div><div style="font-size:10px;text-align:center;margin-top:7px">${completed} / ${planned} sesiones</div></div></div><div class="v8-team-runner"><span>🏃</span></div></section>
      <section class="v8-team-card" id="v8ValidationQueue"><div class="v8-team-card-head"><div><div class="v8-team-kicker">Control del entrenador</div><h3>Sesiones pendientes de validar</h3><p class="muted" style="font-size:11px;margin:3px 0 0">Una sesión realizada cuenta para la carga, pero permanece aquí hasta que el entrenador la revisa.</p></div><span class="badge pending">${pending.length} pendientes</span></div><div class="v8-team-card-body"><div class="v8-validation-list">${pending.map(validationRow).join('')||'<div class="v8-empty">✓ Todas las sesiones recientes están revisadas.</div>'}</div></div></section>
      <section class="v8-team-card" id="v8TodaySessions"><div class="v8-team-card-head"><div><div class="v8-team-kicker">Programación</div><h3>Sesiones planificadas hoy</h3></div><span class="badge">${todays.length} sesi${todays.length===1?'ón':'ones'}</span></div><div class="v8-team-card-body v8-live-list">${todays.map((x,index)=>`<button data-today-record="${index}" class="v8-live-item" style="width:100%;text-align:left"><div class="v8-attention-avatar">${esc(initials(x.athlete.display_name))}</div><div><b>${esc(x.athlete.display_name)} · ${esc(x.activity?.name||x.workout.title||'Sesión')}</b><small>${esc(x.workout.sport||'')} · carga ${Math.round(Number(x.workout.planned_load||0))}</small></div><span class="badge pending">${x.workout.execution_status==='completed'?'Hecha':'Plan'}</span></button>`).join('')||'<div class="v8-empty">Sin sesiones hoy.</div>'}</div></section>`;
    q('#v8ScrollValidation')?.addEventListener('click',()=>q('#v8ValidationQueue')?.scrollIntoView({behavior:'smooth'}));
    q('#v8RefreshDashboard')?.addEventListener('click',()=>renderTeamDashboard(true).catch(showRuntimeError));
    renderValidationState();
    qa('[data-today-record]',dashboard).forEach(b=>b.onclick=()=>{const scheduled=todays[Number(b.dataset.todayRecord)];openRecord(recent.find(r=>r.athlete.id===scheduled.athlete.id&&r.linked&&r.workout.id===scheduled.workout.id)||scheduled);});
  }

  // Evolución y otras vistas abren el mismo detalle de sesión.
  window.RunFlowCoachRecord={open:item=>openRecord(item)};

  function validationRow(item,index){
    const w=item.workout, log=w.manual_log||{}; const actual=item.load;
    const picked=selectedForBulk.has(reviewKey(item));
    return `<article class="v8-validation-row ${item.type}${picked?' selected':''}" data-vrow="${index}"><label class="v8-validation-check" title="Seleccionar para validar a la vez"><input type="checkbox" data-v8-select="${index}" ${picked?'checked':''} aria-label="Seleccionar ${esc(item.athlete.display_name)} · ${esc(item.activity?.name||w.title||'Sesión')}"></label><div class="v8-validation-avatar">${esc(initials(item.athlete.display_name))}</div><div class="v8-validation-main"><b>${esc(item.athlete.display_name)} · ${esc(item.activity?.name||w.title||'Sesión')}</b><span>${item.activity&&training.mismatch(w.sport,item.activity.sport)?`⚠ Previsto ${esc(w.sport)} → realizado ${esc(item.activity.sport)} · `:""}${dateLabel(item.date)} · ${item.type==='manual'?`${Number(log.actual_duration_min||0)} min realizados`:esc(item.activity?.name||'Actividad')}</span><span class="v8-source-pill ${item.type==='intervals'?'intervals':''}">${item.type==='manual'?'RunFlow manual':'Intervals.icu'}</span></div><div class="v8-validation-stat"><span>Carga real</span><b>${actual===null?'Sin dato':Math.round(actual)}</b></div><div class="v8-validation-stat"><span>Feedback</span><b>${log.rpe?`RPE ${log.rpe}`:'—'}${log.feeling?` · ${esc(log.feeling.replace('_',' '))}`:''}</b></div><div class="v8-validation-actions"><button class="btn soft small" data-v8-validate="${index}">✓ Validar</button><button class="btn secondary small" data-review-record="${index}">Revisar</button></div></article>`;
  }

  async function renderGlobalMessages(){
    const body=q('#v8GlobalMessagesBody'); if(!body)return; body.innerHTML='<div class="v8-empty">Cargando conversaciones…</div>';
    const data=await api('/api/coach/athletes?include_inactive=0&details=1'); const athletes=data.athletes||[];
    const rows=await Promise.all(athletes.map(async athlete=>{try{const r=await api(`/api/coach/athletes/${encodeURIComponent(athlete.id)}/messages?limit=1&mark_read=0`);return {athlete,message:(r.messages||[]).at(-1)||null,unread:Number(r.unread||0)}}catch{return {athlete,message:null,unread:0}}}));
    const total=rows.reduce((s,r)=>s+r.unread,0); q('#v8GlobalMessageCount').textContent=total||'';
    body.innerHTML=rows.sort((a,b)=>String(b.message?.created_at||'').localeCompare(String(a.message?.created_at||''))).map(r=>`<button class="v8-live-item" style="width:100%;border:1px solid #e4e7e1;text-align:left" data-message-athlete="${esc(r.athlete.id)}"><div class="v8-attention-avatar">${esc(initials(r.athlete.display_name))}</div><div><b>${esc(r.athlete.display_name)}</b><small>${esc(r.message?.message||'Sin mensajes todavía')}</small></div><span class="${r.unread?'badge':'muted'}">${r.unread?`${r.unread} nuevo${r.unread===1?'':'s'}`:dateLabel(r.message?.created_at)}</span></button>`).join('')||'<div class="v8-empty">No hay conversaciones.</div>';
    qa('[data-message-athlete]',body).forEach(btn=>btn.addEventListener('click',()=>{selectAthlete(btn.dataset.messageAthlete); setTimeout(()=>navigate('messages',q('[data-v8="messages"]')),350);}));
  }

  function selectAthlete(id){ const original=q('#athleteSelect'); if(!original)return; original.value=id; original.dispatchEvent(new Event('change',{bubbles:true})); setTimeout(syncAthleteSelector,250); }

  async function fourWeekCalendar(athleteId){
    const current=isoMonday(); const oldest=addDays(current,-21), newest=addDays(current,6);
    const data=await api(`/api/coach/athletes/${encodeURIComponent(athleteId)}/calendar?oldest=${oldest}&newest=${newest}`);
    return Array.from({length:4},(_,i)=>{const ws=addDays(current,-7*(3-i));const week=(data.weeks||[]).find(w=>w.week_start===ws)||{week_start:ws,workouts:[],execution:{}}; const plan=(week.workouts||[]).reduce((s,w)=>s+Number(w.planned_load||0),0); const real=correctedWeekLoad(week); return {week,ws,plan,real:real.total,manual:real.manual};});
  }

  async function activityElevationTrend(athleteId){
    const newest=new Date().toISOString().slice(0,10), oldest=addDays(newest,-55);
    try{
      const data=await api(`/api/coach/athletes/${encodeURIComponent(athleteId)}/activities?oldest=${oldest}&newest=${newest}&sync=0`); const acts=data.activities||[];
      const midpoint=addDays(newest,-27); const prev=acts.filter(a=>String(a.activity_date).slice(0,10)<midpoint), recent=acts.filter(a=>String(a.activity_date).slice(0,10)>=midpoint);
      const recentMax=Math.max(0,...recent.map(a=>Number(a.elevation_gain_m||0))); const prevMax=Math.max(0,...prev.map(a=>Number(a.elevation_gain_m||0)));
      return {value:recentMax||null,change:recentMax&&prevMax?((recentMax-prevMax)/prevMax)*100:null};
    }catch{return {value:null,change:null};}
  }

  function trendClass(value, inverse=false){const n=Number(value);if(!Number.isFinite(n)||Math.abs(n)<.2)return 'flat';const good=inverse?n<0:n>0;return good?'up':'down'}
  function trendText(value,{suffix='%',inverse=false,absolute=false}={}){const n=Number(value);if(!Number.isFinite(n))return 'Sin tendencia consolidada';const good=inverse?n<0:n>0;const arrow=good?'↗':n===0?'→':'↘';return `${arrow} ${n>0?'+':''}${absolute?Math.abs(n).toFixed(1):n.toFixed(1)}${suffix}`}
  function spark(values){const clean=(values||[]).map(Number).filter(Number.isFinite);if(clean.length<2)return '<div class="v8-spark"></div>';const min=Math.min(...clean),max=Math.max(...clean),range=max-min||1;const pts=clean.map((v,i)=>`${(i/(clean.length-1))*220},${38-((v-min)/range)*28}`).join(' ');return `<div class="v8-spark"><svg viewBox="0 0 220 44" preserveAspectRatio="none"><line x1="0" y1="38" x2="220" y2="38"/><polyline points="${pts}"/></svg></div>`}
  function perfCard(label,value,sub,trend,trendValue,values,inverse=false){return `<article class="v8-perf-card"><span class="v8-perf-label">${esc(label)}</span><strong class="v8-perf-value">${esc(value)}</strong><span class="v8-perf-sub">${esc(sub)}</span><span class="v8-perf-trend ${trendClass(trendValue,inverse)}">${esc(trend)}</span>${spark(values)}</article>`}

  async function renderAnalysis(){
    const view=q('#performanceView'), athleteId=currentAthleteId(); if(!view||!athleteId)return;
    let panel=q('#v8AnalysisPanel'); if(!panel){panel=document.createElement('div');panel.id='v8AnalysisPanel';view.prepend(panel);} panel.innerHTML='<div class="v8-empty">Cargando análisis completo…</div>';
    const [bundle,weeks,elevation]=await Promise.all([
      api(`/api/coach/athletes/${encodeURIComponent(athleteId)}/performance?days=84`), fourWeekCalendar(athleteId), activityElevationTrend(athleteId)
    ]);
    const latest=bundle.latest||{}, summary=bundle.activity_summary||{}, hist=bundle.history||[], metrics=bundle.activity_metrics||[], profile=bundle.intervals_run_profile||summary.intervals_run_profile||{};
    const maxLoad=Math.max(1,...weeks.flatMap(w=>[w.plan,w.real]));
    const bars=weeks.map(w=>{const pct=w.plan?Math.round((w.real/w.plan)*100):null;const cls=pct===null?'ok':pct<90?'low':pct>110?'high':'ok';return `<div class="v8-load-week"><div class="v8-load-bars"><div class="v8-load-bar plan" style="height:${Math.max(5,(w.plan/maxLoad)*150)}px"><span>${Math.round(w.plan)}</span></div><div class="v8-load-bar real" style="height:${Math.max(5,(w.real/maxLoad)*150)}px"><span>${Math.round(w.real)}</span></div></div><div class="v8-load-week-label">${shortWeek(w.ws)}</div><span class="v8-compliance ${cls}">${pct===null?'Sin plan':`${pct}% · ${cls==='low'?'De menos':cls==='high'?'De más':'Cumple'}`}${w.manual?` · +${Math.round(w.manual)} manual`:''}</span></div>`}).join('');
    const threshold=summary.threshold_pace_sec_per_km; const thresholdChange=Number(summary.threshold_pace_change_8w_sec);
    const z2=summary.z2_pace_sec_per_km, z2Change=Number(summary.z2_pace_change_pct);
    const vam=summary.uphill_threshold_vam, vamChange=Number(summary.uphill_vam_change_pct);
    const aero=summary.aerobic_efficiency, aeroChange=Number(summary.aerobic_efficiency_change_pct);
    const trailEff=summary.trail_gap_efficiency, trailEffChange=Number(summary.trail_gap_efficiency_change_pct);
    const vo2=[profile.vo2max,profile.vo2_max,profile.vo2max_estimate,profile.vo2_max_estimate].map(Number).find(Number.isFinite);
    const vo2Trend=Number(profile.vo2max_change_pct ?? profile.vo2_max_change_pct);
    const durability=Number(summary.trail_durability_pct ?? summary.durability_trail_pct ?? profile.trail_durability_pct);
    const durabilityChange=Number(summary.trail_durability_change_pct ?? summary.durability_trail_change_pct);
    const thresholdSeries=metrics.map(m=>m.threshold_pace_sec_per_km).filter(Boolean).slice(-8).map(v=>-Number(v));
    const z2Series=metrics.map(m=>m.z2_pace_sec_per_km).filter(Boolean).slice(-8).map(v=>-Number(v));
    const vamSeries=metrics.map(m=>m.uphill_threshold_vam).filter(Boolean).slice(-8);
    const aeroSeries=metrics.map(m=>m.aerobic_efficiency).filter(Boolean).slice(-8);
    const trailSeries=metrics.map(m=>m.trail_gap_efficiency).filter(Boolean).slice(-8);
    const feelingLatest=Number(latest.subjective_feeling_7d ?? latest.feeling_7d ?? NaN);
    const baselineFeeling=Number(latest.subjective_feeling_baseline ?? latest.feeling_baseline ?? NaN);
    panel.innerHTML=`
      <div class="v8-analysis-head"><div><div class="v8-team-kicker">Análisis del atleta</div><h2>${esc(currentAthleteName())}</h2><p>Carga, recuperación, cumplimiento y rendimiento específico en una única lectura.</p></div><button class="btn soft" id="v8RefreshAnalysis">↻ Actualizar métricas</button></div>
      <div class="v8-analysis-kpis"><div class="v8-analysis-kpi"><span>Aptitud</span><strong>${latest.raw_fitness??latest.fitness_index??'—'}</strong><small>${esc(latest.fitness_trend||'')}</small></div><div class="v8-analysis-kpi"><span>Fatiga</span><strong>${latest.raw_fatigue??'—'}</strong><small>Carga aguda</small></div><div class="v8-analysis-kpi"><span>Forma</span><strong>${latest.raw_form??'—'}</strong><small>Balance de carga</small></div><div class="v8-analysis-kpi"><span>Readiness</span><strong>${latest.readiness_score??'—'}</strong><small>${esc(latest.readiness_label||'')}</small></div></div>
      <section class="v8-analysis-section"><div class="v8-analysis-section-head"><div><div class="v8-team-kicker">Cumplimiento de carga</div><h3>Planificada vs. real · últimas 4 semanas</h3><p>Incluye la carga de Intervals y la carga estimada de sesiones marcadas como realizadas en RunFlow cuando no existe actividad equivalente.</p></div><div class="v8-intensity-legend"><span><i style="background:#d7ddd6"></i>Planificada</span><span><i style="background:#202720"></i>Real</span></div></div><div class="v8-load4-grid">${bars}</div></section>
      <section class="v8-analysis-section"><div class="v8-analysis-section-head"><div><div class="v8-team-kicker">Rendimiento específico</div><h3>Marcadores validados y evolución</h3><p>El objetivo principal decide cuáles se destacan primero; los marcadores validados no se eliminan.</p></div><span class="badge">Histórico comparable</span></div><div class="v8-performance-grid">
        ${perfCard('Zona umbral · ritmo',pace(threshold),'Referencia LT2',Number.isFinite(thresholdChange)?`${thresholdChange>=0?'↗':'↘'} ${Math.abs(thresholdChange).toFixed(0)} s/km en 8 semanas`:'Sin tendencia consolidada',thresholdChange,thresholdSeries)}
        ${perfCard('Z2 · ritmo eficiente',pace(z2),'Ritmo comparable en zona aeróbica',Number.isFinite(z2Change)?trendText(z2Change):'Sin tendencia consolidada',z2Change,z2Series)}
        ${perfCard('VO₂max · referencia',Number.isFinite(vo2)?num(vo2,1):'—',Number.isFinite(vo2)?'Referencia disponible del perfil':'Sin dato consolidado; se mantiene el marcador',Number.isFinite(vo2Trend)?trendText(vo2Trend):'Pendiente de histórico comparable',vo2Trend,[])}
        ${perfCard('Durabilidad trail',Number.isFinite(durability)?`${num(durability,0)}%`:'—','Capacidad de mantener rendimiento al final de esfuerzos largos',Number.isFinite(durabilityChange)?trendText(durabilityChange,{suffix:' pp'}):'Pendiente de cálculo consolidado',durabilityChange,[])}
        ${perfCard('Desnivel + · evolución',elevation.value?`${Math.round(elevation.value)} m+`:'—','Máximo desnivel realizado en sesión durante las últimas 4 semanas',Number.isFinite(elevation.change)?trendText(elevation.change):'Sin comparación suficiente',elevation.change,[])}
        ${perfCard('VAM subida',vam?`${Math.round(vam)} m+/h`:'—','Referencia sostenida en ascenso',Number.isFinite(vamChange)?trendText(vamChange):'Sin tendencia consolidada',vamChange,vamSeries)}
        ${perfCard('Eficiencia aeróbica',aero?num(aero,2):'—','Velocidad relativa al coste cardiovascular',Number.isFinite(aeroChange)?trendText(aeroChange):'Sin tendencia consolidada',aeroChange,aeroSeries)}
        ${perfCard('Eficiencia trail',trailEff?num(trailEff,2):'—','GAP / FC en sesiones con desnivel',Number.isFinite(trailEffChange)?trendText(trailEffChange):'Sin tendencia consolidada',trailEffChange,trailSeries)}
        ${perfCard('Sensación subjetiva',Number.isFinite(feelingLatest)?`${num(feelingLatest,2)} / 5`:'—',Number.isFinite(baselineFeeling)?`Media histórica ${num(baselineFeeling,2)}`:'Media móvil 7d / baseline individual','La escala 1–5 se mostrará al consolidar el histórico diario',Number.isFinite(feelingLatest)&&Number.isFinite(baselineFeeling)?feelingLatest-baselineFeeling:NaN,[])}
      </div><div class="v8-analysis-note" style="margin-top:11px"><strong>Criterio RunFlow:</strong> cuando todavía no existe un cálculo consolidado para un marcador validado, la tarjeta permanece visible con “—”. No se sustituye por una estimación inventada.</div></section>`;
    q('#v8RefreshAnalysis')?.addEventListener('click',async()=>{await api(`/api/coach/athletes/${encodeURIComponent(athleteId)}/performance?days=84&refresh=1`);renderAnalysis().catch(showRuntimeError);});
  }

  async function patchCalendarLoad(){
    const athleteId=currentAthleteId(), weekStart=q('#weekStart')?.value; if(!athleteId||!weekStart||!q('#actualWeekLoad'))return;
    try{const data=await api(`/api/coach/athletes/${encodeURIComponent(athleteId)}/calendar?oldest=${weekStart}&newest=${addDays(weekStart,6)}`);const week=(data.weeks||[]).find(w=>w.week_start===weekStart);if(!week)return;const corrected=correctedWeekLoad(week);q('#actualWeekLoad').textContent=Math.round(corrected.total);const extra=q('#extraWeekLoad');if(extra&&corrected.manual>0)extra.textContent=`+${Math.round(corrected.manual)} RunFlow manual${Number(week.execution?.extra_load||0)>0?` · +${Math.round(Number(week.execution.extra_load))} extra`:''}`;}catch{}
  }

  function installGuidedPlannerButton(){
    const actions=q('#planView .plan-season-actions')||q('#planView .plan-command .actions'); if(!actions||q('#v8GuidedPlannerButton'))return;
    const button=document.createElement('button');button.id='v8GuidedPlannerButton';button.type='button';button.className='btn soft';button.textContent='🧭 Planificador guiado';actions.appendChild(button);button.addEventListener('click',()=>window.RunFlowV8Planner?.open());
  }

  function addAthleteManagementShortcuts(){
    const view=q('#athletesView'); if(!view||q('#v8AthleteConfigNote'))return;
    const note=document.createElement('section');note.id='v8AthleteConfigNote';note.className='notice';note.innerHTML='<strong>Configuración por atleta.</strong> Objetivos, ficha, zonas y conexiones se mantienen en RunFlow, pero salen de la navegación diaria. Selecciona un atleta y usa estos accesos cuando necesites configurarlo.<div class="v8-config-shortcuts"><button class="btn secondary small" data-config-view="profile">Ficha y zonas</button><button class="btn secondary small" data-config-view="goals">Objetivos</button><button class="btn secondary small" data-config-view="connections">Conexiones / acceso app</button></div>';view.querySelector('.stack')?.prepend(note);qa('[data-config-view]',note).forEach(b=>b.addEventListener('click',()=>q(`main.shell>.tabs [data-view="${b.dataset.configView}"]`)?.click()));
  }

  function showRuntimeError(error){console.error('[V8]',error);}

  function installObservers(){
    q('#athleteSelect')?.addEventListener('change',()=>setTimeout(()=>{syncAthleteSelector(); if(q('#performanceView.active'))renderAnalysis().catch(()=>{}); if(q('#summaryView.active'))renderTeamDashboard().catch(()=>{});},400));
    q('#weekStart')?.addEventListener('change',()=>setTimeout(()=>patchCalendarLoad(),100));
    const main=q('main.shell'); if(main)new MutationObserver(()=>{syncAthleteSelector();installGuidedPlannerButton();addAthleteManagementShortcuts();if(q('#weekView.active'))patchCalendarLoad().catch(()=>{});}).observe(main,{subtree:true,childList:true});
  }

  async function boot(){
    let attempts=0;
    const timer=setInterval(async()=>{
      attempts++;
      if(q('.v8-sidebar') && q('#athleteSelect') && q('main.shell>.tabs')){
        clearInterval(timer);replaceSidebar();createSyntheticViews();installGuidedPlannerButton();addAthleteManagementShortcuts();installObservers();
        renderTeamDashboard().catch(showRuntimeError);
      }else if(attempts>80) clearInterval(timer);
    },100);
  }
  boot();
})();
