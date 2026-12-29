/*
 * Planificador V2 (piloto) · panel del Coach en Planificación.
 * Solo aparece si el servidor tiene RUNFLOW_PLANNER_V2 en shadow u on.
 * Enseña la propuesta de la semana que viene a partir de datos reales; no guarda nada salvo que
 * el entrenador pulse «Guardar como borrador» (pasa por el mismo guardado y el mismo auditor).
 */
(function () {
  'use strict';
  const q = (s, root = document) => root.querySelector(s);
  const stateSafe = () => { try { return window.state || state; } catch { return null; } }; // eslint-disable-line no-undef
  const athleteId = () => stateSafe()?.athlete?.id || '';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const notify = (m, t = 'success') => { try { showMessage(m, t); } catch { window.alert(m); } }; // eslint-disable-line no-undef
  const api = async (url, options = {}) => {
    const r = await fetch(url, { credentials: 'same-origin', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'No se pudo completar la operación.');
    return data;
  };
  const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const dayOf = iso => DAYS[(new Date(`${iso}T12:00:00`).getDay() + 6) % 7];
  const nice = iso => { const d = new Date(`${iso}T12:00:00`); return `${d.getDate()}/${d.getMonth() + 1}`; };
  const mins = w => Math.round(Number(w.planned_duration_min) || 0);
  const FEAS = { viable: 'Objetivo viable', conditional: 'Objetivo condicionado', review: 'Objetivo a revisar con el atleta' };
  const ui = { enabled: null, athlete: '', open: false, data: null, busy: false };

  function style() {
    if (q('#pv2Style')) return;
    const s = document.createElement('style'); s.id = 'pv2Style';
    s.textContent = `
      #planView.sp-mode > .stack > #plannerV2Panel.pv2{display:block !important}
      .pv2{border:1px solid #d9e2ec;border-radius:14px;background:#fff;padding:14px 16px;margin:0 0 16px}
      .pv2 h3{margin:0;font-size:16px}.pv2 .pv2-top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
      .pv2 .pv2-tag{font-size:11px;font-weight:700;color:#7c4a03;background:#fff4dc;border-radius:99px;padding:2px 8px;margin-left:8px}
      .pv2 .pv2-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px}
      .pv2 .pv2-box{background:#f6f8fa;border-radius:10px;padding:10px 12px}.pv2 .pv2-box b{display:block;font-size:12px;color:#52606d;margin-bottom:4px;text-transform:uppercase;letter-spacing:.03em}
      .pv2 ul{margin:4px 0 0;padding-left:18px}.pv2 li{margin:2px 0}
      .pv2 .pv2-s{border:1px solid #e4e7eb;border-radius:10px;padding:9px 12px;margin-top:8px}.pv2 .pv2-s small{color:#52606d;display:block;margin-top:3px}
      .pv2 .pv2-ok{color:#18794e}.pv2 .pv2-bad{color:#b42318}.pv2 .pv2-warn{color:#8a5a00}
      .pv2 form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px 12px;margin-top:8px}.pv2 label{font-size:13px;display:flex;flex-direction:column;gap:3px}
      .pv2 .pv2-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}`;
    document.head.appendChild(s);
  }

  function shell() {
    const view = q('#planView');
    if (!view) return null;
    let root = q('#plannerV2Panel');
    if (!root) {
      root = document.createElement('section'); root.id = 'plannerV2Panel'; root.className = 'pv2';
      (view.querySelector(':scope > .stack') || view).prepend(root);
      root.addEventListener('click', onClick);
      root.addEventListener('submit', onSubmit);
    }
    return root;
  }

  const tri = (name, value, label) => `<label>${esc(label)}<select name="${name}"><option value=""${value == null ? ' selected' : ''}>Sin saber</option><option value="true"${value === true ? ' selected' : ''}>Sí</option><option value="false"${value === false ? ' selected' : ''}>No</option></select></label>`;
  const check = (name, value, label) => `<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="${name}"${value ? ' checked' : ''}> ${esc(label)}</label>`;

  function interviewForm(d) {
    const i = d.interview || {}; const h = i.manualHistory || {};
    return `<details${(d.profile.questions || []).length ? ' open' : ''}><summary><b>Entrevista del entrenador</b> (lo que no sale del reloj)</summary>
      <form id="pv2Interview">
        ${tri('adult', i.adult, '¿Es mayor de edad?')}${tri('walk30', i.walk30, '¿Camina 30 min sin molestias?')}${tri('knownPain', i.knownPain, '¿Tiene dolor ahora?')}
        <label>Años sin correr<input name="runningBreakYears" type="number" min="0" max="60" value="${esc(i.runningBreakYears ?? '')}"></label>
        <label>Otro deporte habitual<input name="otherSport" maxlength="40" value="${esc(i.otherSport || '')}" placeholder="fútbol, bici…"></label>
        <label>Experiencia en montaña<select name="trailExperience">${[['none', 'Ninguna'], ['some', 'Algo'], ['established', 'Habitual']].map(([v, t]) => `<option value="${v}"${(i.trailExperience || 'none') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Desnivel negativo de la prueba (m)<input name="raceDescent" type="number" min="0" value="${esc(i.raceDescent ?? '')}"></label>
        <label>Salidas por semana (si no hay reloj)<input name="hFrequency" type="number" min="0" max="14" value="${esc(h.frequency ?? '')}"></label>
        <label>Minutos por semana<input name="hRunMin" type="number" min="0" value="${esc(h.runMin ?? '')}"></label>
        <label>Salida más larga habitual (min)<input name="hContinuousMin" type="number" min="0" value="${esc(h.continuousMin ?? '')}"></label>
        <label>Semanas seguidas así<input name="hWeeks" type="number" min="0" value="${esc(h.weeks ?? '')}"></label>
        ${check('firstRunner', i.firstRunner, 'Nunca ha corrido')}${check('qualityHistory', i.qualityHistory, 'Ya hace series sin problemas')}
        ${check('habitualStrength', i.habitualStrength, 'Hace fuerza habitualmente')}${check('coachedPerformance', i.coachedPerformance, 'Entrena para rendir con entrenador')}
        <div class="pv2-actions" style="grid-column:1/-1"><button class="primary" type="submit">Guardar entrevista y recalcular</button></div>
      </form></details>`;
  }

  function sessionCard(w) {
    const v = w.v2 || {};
    return `<div class="pv2-s"><strong>${esc(dayOf(w.workout_date))} ${esc(nice(w.workout_date))} · ${esc(w.title)}</strong>${/min/.test(w.title || "") ? "" : ` · ${mins(w)} min`}
      <small>Para qué: ${esc(w.session_objective || '')}</small>
      ${v.success ? `<small>Sale bien si: ${esc(v.success)}</small>` : ''}${v.shorten ? `<small>Si hay que acortar: ${esc(v.shorten)}</small>` : ''}
      ${v.reason ? `<small>Por qué: ${esc(v.reason)}</small>` : ''}</div>`;
  }

  function render() {
    const root = shell(); if (!root) return;
    if (!ui.open || !ui.data) {
      root.innerHTML = `<div class="pv2-top"><h3>Propuesta V2 de la semana<span class="pv2-tag">PILOTO</span></h3>
        <button type="button" data-pv2="open"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Calculando…' : 'Ver propuesta V2'}</button></div>
        <p style="margin:6px 0 0;color:#52606d;font-size:13px">Lee los datos del atleta y propone la semana que viene con sus motivos. No cambia nada hasta que lo guardes como borrador.</p>`;
      return;
    }
    const d = ui.data; const a = d.audit || {};
    const findings = a.findings || [];
    const blocking = findings.filter(f => f.severity === 'bloqueo');
    const ds = d.dataStatus || {};
    const missing = [ds.activities === 'error' ? 'No se pudieron leer las actividades (no se toma como historial vacío).' : '', ds.availability !== 'ok' ? 'Falta la disponibilidad en la ficha.' : '', ds.race !== 'ok' ? 'No hay temporada guiada con prueba objetivo.' : ''].filter(Boolean);
    const h = d.history;
    root.innerHTML = `<div class="pv2-top"><h3>Propuesta V2 · semana del ${esc(nice(d.week_start))}<span class="pv2-tag">PILOTO</span></h3>
        <div><button type="button" data-pv2="reload">Recalcular</button> <button type="button" data-pv2="close">Cerrar</button></div></div>
      ${missing.length ? `<p class="pv2-warn">${missing.map(esc).join('<br>')}</p>` : ''}
      <div class="pv2-grid">
        <div class="pv2-box"><b>Perfil</b>${esc(d.profile.label)}<ul>${(d.profile.reasons || []).slice(1, 4).map(r => `<li>${esc(r)}</li>`).join('')}</ul>
          ${h ? `<small>Historial (${esc(h.source)}): ${esc(h.frequency)} salidas/sem · ${esc(h.runMin)} min/sem · larga ${esc(h.continuousMin)} min · ${esc(h.weeks)} sem seguidas</small>` : '<small>Sin historial confirmado.</small>'}</div>
        <div class="pv2-box"><b>Prueba</b>${esc(d.race?.race?.label || 'Sin prueba')}${d.race?.race?.date ? ` · ${esc(d.race.race.date)}` : ''}
          <ul>${[FEAS[d.race?.feasibility] || '', ...(d.race?.reasons || []).slice(0, 2), ...(d.race?.questions || []).slice(0, 2)].filter(Boolean).map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>
        <div class="pv2-box"><b>Decisión de la semana</b>${esc(d.review?.label || d.review?.decision || '')}<ul>${(d.review?.reasons || []).slice(0, 3).map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>
        <div class="pv2-box"><b>Auditor</b>${a.ok ? '<span class="pv2-ok">Sin bloqueos</span>' : `<span class="pv2-bad">${blocking.length} bloqueo(s)</span>`}
          <ul>${findings.slice(0, 5).map(f => `<li class="${f.severity === 'bloqueo' ? 'pv2-bad' : 'pv2-warn'}">${esc(f.text)}</li>`).join('') || '<li>Nada que señalar.</li>'}</ul></div>
      </div>
      ${(d.profile.questions || []).length ? `<div class="pv2-box" style="margin-top:12px"><b>Preguntas antes de subir carga</b><ul>${d.profile.questions.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div style="margin-top:12px"><b>Sesiones propuestas</b>${d.week.workouts.length ? d.week.workouts.map(sessionCard).join('') : '<p>Esta semana no se propone carrera.</p>'}
        ${(d.week.notes || []).length ? `<p style="color:#52606d;font-size:13px">${d.week.notes.map(esc).join('<br>')}</p>` : ''}</div>
      ${(d.followups || []).length ? `<div class="pv2-box" style="margin-top:12px"><b>Respuestas «¿Cómo estás hoy?»</b><ul>${d.followups.slice(0, 5).map(f => `<li>${esc(f.workout_date || '')} ${esc(f.title || '')}: dolor ${esc(f.pain ?? '–')}/10${f.function_ok === false ? ' · camina distinto' : ''}${f.note ? ` · ${esc(f.note)}` : ''}</li>`).join('')}</ul></div>` : ''}
      ${interviewForm(d)}
      <div class="pv2-actions"><button class="primary" type="button" data-pv2="draft"${a.ok && d.week.workouts.length ? '' : ' disabled'}>Guardar como borrador</button>
        <span style="color:#52606d;font-size:13px;align-self:center">El borrador no se publica: lo revisas y lo publicas tú como siempre.</span></div>`;
  }

  async function load() {
    ui.busy = true; render();
    try { ui.data = await api(`/api/coach/athletes/${encodeURIComponent(ui.athlete)}/v2/preview`); ui.open = Boolean(ui.data.enabled); }
    catch (e) { notify(e.message, 'error'); }
    finally { ui.busy = false; render(); }
  }

  async function onClick(ev) {
    const btn = ev.target.closest('[data-pv2]'); if (!btn) return;
    const act = btn.dataset.pv2;
    if (act === 'open' || act === 'reload') return load();
    if (act === 'close') { ui.open = false; return render(); }
    if (act === 'draft') {
      btn.disabled = true;
      try {
        await api(`/api/coach/athletes/${encodeURIComponent(ui.athlete)}/v2/draft`, { method: 'POST', body: JSON.stringify({ week_start: ui.data.week_start }) });
        notify('Propuesta V2 guardada como borrador. Revísala en el calendario antes de publicar.');
        try { await window.loadPlan?.(); } catch { /* el calendario se refresca al volver */ }
      } catch (e) { notify(e.message, 'error'); btn.disabled = false; }
    }
  }

  async function onSubmit(ev) {
    if (ev.target.id !== 'pv2Interview') return;
    ev.preventDefault();
    const f = new FormData(ev.target);
    const t = k => (f.get(k) === 'true' ? true : f.get(k) === 'false' ? false : null);
    const num = k => (f.get(k) === '' || f.get(k) === null ? null : Number(f.get(k)));
    const body = {
      adult: t('adult'), walk30: t('walk30'), knownPain: t('knownPain'), runningBreakYears: num('runningBreakYears'), otherSport: f.get('otherSport') || null,
      trailExperience: f.get('trailExperience'), raceDescent: num('raceDescent'), firstRunner: f.has('firstRunner'), qualityHistory: f.has('qualityHistory'),
      habitualStrength: f.has('habitualStrength'), coachedPerformance: f.has('coachedPerformance'),
      manualHistory: num('hFrequency') === null ? null : { frequency: num('hFrequency'), runMin: num('hRunMin'), continuousMin: num('hContinuousMin'), weeks: num('hWeeks') },
    };
    try { ui.data = await api(`/api/coach/athletes/${encodeURIComponent(ui.athlete)}/v2/interview?week_start=${encodeURIComponent(ui.data.week_start)}`, { method: 'PUT', body: JSON.stringify(body) }); notify('Entrevista guardada.'); render(); }
    catch (e) { notify(e.message, 'error'); }
  }

  async function tick() {
    if (ui.enabled === null) {
      ui.enabled = false;
      try { ui.enabled = Boolean((await api('/api/coach/planner-v2/status')).enabled); } catch { ui.enabled = false; }
    }
    if (!ui.enabled) return;
    const id = athleteId();
    if (!id || !q('#planView')) return;
    if (id !== ui.athlete) { ui.athlete = id; ui.open = false; ui.data = null; style(); render(); return; }
    if (!q('#plannerV2Panel')) render(); // la vista de Planificación se repinta: volver a poner el panel
  }
  setInterval(tick, 1200);
  tick();
})();
