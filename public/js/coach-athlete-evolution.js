// RunFlow Coach · Evolución del atleta.
// Vista completa de un deportista: últimas semanas, sesiones, readiness y datos fisiológicos.
// Solo lectura, salvo «Aceptar umbral» de la forma automática (lo guarda en el perfil Run de Intervals).
(() => {
  const VIEW = 'evolution';
  const PERIODS = [4, 8, 12];
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const pad = n => String(n).padStart(2, '0');
  const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoLocal(new Date());
  const addDays = (iso, days) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + days); return isoLocal(d); };
  const mondayOf = iso => { const d = new Date(`${iso}T12:00:00`); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return isoLocal(d); };
  const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000);
  const shortDate = iso => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`)).replace('.', '');
  const dayDate = iso => { const s = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`)).replace(/\./g, '').replace(',', ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  const fmtNum = (value, digits = 0) => value === null ? '—' : Number(value).toLocaleString('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const fmtPace = sec => { const s = num(sec); if (s === null || s <= 0) return '—'; const r = Math.round(s); return `${Math.floor(r / 60)}:${pad(r % 60)}`; };
  const fmtDuration = sec => { const s = num(sec); if (s === null || s <= 0) return '—'; const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)}` : `${m} min`; };
  const fmtHours = hours => { const h = num(hours); if (h === null) return '—'; const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${pad(m % 60)}`; };
  const avg = values => { const list = values.map(num).filter(v => v !== null); return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null; };
  const signed = (value, digits = 0, suffix = '') => value === null ? '' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmtNum(Math.abs(value), digits)}${suffix}`;
  const training = () => window.RunFlowTraining;
  // Carga planificada siempre en escala Intervals (load-scale.js), aunque la sesión se guardara en sRPE.
  const planLoad = w => { const v = num(w?.planned_load); return v === null || !window.RunFlowLoadScale ? v : Math.round(window.RunFlowLoadScale.toIntervals(v, w.planned_duration_min, w.is_strength ? 'Strength' : w.sport)); };

  const intensityColor = text => {
    const t = String(text || '').toLowerCase();
    if (/fuerza|strength|core|gimnas|estabilidad|cadena posterior/.test(t)) return 'var(--v8-strength)';
    if (/vo2|vo₂|z5|velocidad aeróbica|repeticiones rápidas|ritmo 5k/.test(t)) return 'var(--v8-vo2)';
    if (/umbral|lt2|threshold|z4/.test(t)) return 'var(--v8-threshold)';
    if (/sweet|z3 alta|maratón|ritmo específico/.test(t)) return 'var(--v8-sweet)';
    if (/tempo|z3|economía/.test(t)) return 'var(--v8-tempo)';
    if (/z2|endurance|aeróbic|rodaje|tirada|trail|suave|regenerativo|recuperación/.test(t)) return 'var(--v8-z2)';
    return 'var(--v8-rest)';
  };
  const feelingLabel = value => ({ muy_bien: 'muy buenas', bien: 'buenas', normal: 'normales', mal: 'malas' }[value] || '');
  const isRest = workout => /rest|descanso/i.test(`${workout.sport || ''}`) || /^descanso/i.test(workout.title || '');
  const manualValidationKey = (athleteId, workout) => `rf_v8_manual_validation:${athleteId}:${workout.id}:${workout.manual_log?.created_at || ''}`;

  // Valoraciones de RunFlow Fútbol (partido, entreno, fuerza): carga = minutos × RPE (× 1,3 en partido).
  const FOOTBALL_KINDS = { match: 'Partido', football_training: 'Entreno fútbol', strength: 'Fuerza' };
  const FOOTBALL_COLORS = { match: '#c2413b', football_training: '#2f6fb0', strength: '#b8661a' };

  const ui = { weeks: Number(localStorageGet('rf_evolution_weeks')) || 8, data: null, loadingFor: '', reviewCache: new Map(), week: '' };
  if (!PERIODS.includes(ui.weeks)) ui.weeks = 8;
  function localStorageGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function localStorageSet(key, value) { try { localStorage.setItem(key, value); } catch {} }

  async function api(url) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo cargar la información.');
    return data;
  }

  const selectedAthleteId = () => byId('athleteSelect')?.value || '';
  const isActive = () => byId('evolutionView')?.classList.contains('active');

  // ---------- Montaje en Coach ----------
  function mount() {
    const shell = document.querySelector('main.shell');
    const tabs = shell?.querySelector('.tabs');
    // El menú definitivo lo construye coach-v8-runtime.js (#v8AthleteNav): esperamos a que exista.
    const athleteNav = document.getElementById('v8AthleteNav');
    if (!shell || !tabs || !athleteNav || typeof window.switchView !== 'function') return false;
    if (byId('evolutionView')) return true;

    const tab = document.createElement('button');
    tab.className = 'tab'; tab.dataset.view = VIEW; tab.type = 'button'; tab.textContent = 'Evolución';
    tab.addEventListener('click', () => window.switchView(VIEW));
    const athletesTab = tabs.querySelector('[data-view="athletes"]');
    if (athletesTab) athletesTab.after(tab); else tabs.appendChild(tab);

    const view = document.createElement('section');
    view.id = 'evolutionView'; view.className = 'view'; view.style.marginTop = '18px';
    view.innerHTML = '<div id="evoRoot" class="evo"></div>';
    (byId('athletesView') || shell.querySelector('.view:last-of-type')).after(view);

    const navButton = document.createElement('button');
    navButton.type = 'button'; navButton.dataset.v8 = VIEW; navButton.id = 'v8EvolutionNav';
    navButton.innerHTML = '<span class="ico">↗</span><span>Evolución</span>';
    navButton.addEventListener('click', () => {
      document.querySelectorAll('.v8-nav button').forEach(button => button.classList.toggle('active', button === navButton));
      tab.click();
    });
    athleteNav.prepend(navButton);

    new MutationObserver(() => { if (isActive()) ensureLoaded(); }).observe(view, { attributes: true, attributeFilter: ['class'] });
    byId('athleteSelect')?.addEventListener('change', () => { ui.data = null; if (isActive()) ensureLoaded(); });
    let resizeTimer = null;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (isActive() && ui.data) render(); }, 150); });
    return true;
  }

  function ensureLoaded(force = false) {
    const athleteId = selectedAthleteId();
    if (!athleteId) { renderMessage('Selecciona un deportista para ver su evolución.'); return; }
    const key = `${athleteId}:${ui.weeks}`;
    if (!force && ui.data && ui.data.key === key) return;
    if (!force && ui.loadingFor === key) return;
    load(athleteId, force).catch(error => renderMessage(error.message));
  }

  // ---------- Datos ----------
  async function load(athleteId, sync) {
    const key = `${athleteId}:${ui.weeks}`;
    ui.loadingFor = key;
    if (!ui.data || ui.data.key !== key) renderMessage(sync ? 'Sincronizando con Intervals.icu…' : 'Cargando la evolución del atleta…');
    else setSyncing(true);
    const now = today();
    const monday = mondayOf(now);
    const firstWeek = addDays(monday, -7 * (ui.weeks - 1));
    const recoveryDays = Math.max(ui.weeks * 7, 28) + 21;
    const id = encodeURIComponent(athleteId);
    const syncParam = sync ? '&sync=1' : '';
    const [athleteRes, calendarRes, recoveryRes, performanceRes, footballRes] = await Promise.allSettled([
      api(`/api/coach/athletes/${id}?week_start=${monday}`),
      api(`/api/coach/athletes/${id}/calendar?oldest=${firstWeek}&newest=${addDays(monday, 6)}${syncParam}`),
      api(`/api/coach/athletes/${id}/recovery?oldest=${addDays(now, -recoveryDays)}&newest=${now}${syncParam}`),
      api(`/api/coach/athletes/${id}/performance?days=${Math.max(84, ui.weeks * 7)}`),
      api(`/api/coach/athletes/${id}/football-week?from=${firstWeek}&to=${now}&logs_from=${firstWeek}`),
    ]);
    if (ui.loadingFor !== key) return;
    ui.loadingFor = '';
    if (!ui.data || ui.data.athleteId !== athleteId) ui.week = '';
    if (athleteRes.status !== 'fulfilled') throw athleteRes.reason;
    const errors = [calendarRes, recoveryRes, performanceRes].filter(r => r.status === 'rejected').map(r => r.reason?.message).filter(Boolean);
    ui.data = {
      key, athleteId, now, monday, firstWeek,
      athlete: athleteRes.value.athlete || {},
      weeks: calendarRes.status === 'fulfilled' ? calendarRes.value.weeks || [] : [],
      recovery: recoveryRes.status === 'fulfilled' ? (recoveryRes.value.rows || []).slice().sort((a, b) => String(a.metric_date).localeCompare(String(b.metric_date))) : [],
      performance: performanceRes.status === 'fulfilled' ? performanceRes.value || {} : {},
      footballLogs: footballRes.status === 'fulfilled' ? footballRes.value.logs || [] : [],
      errors: [...new Set(errors)],
    };
    ui.data.model = buildModel(ui.data);
    if (isActive()) render();
    loadReviewStates(ui.data);
    loadWalks(ui.data, sync);
    loadForm(ui.data, sync);
    loadOwnForm(ui.data, sync);
  }

  // Paseos no registrados estimados con los pasos del reloj (Intervals). Llegan después para no frenar la vista.
  async function loadWalks(data, sync) {
    try {
      const walks = await api(`/api/coach/athletes/${encodeURIComponent(data.athleteId)}/walks?oldest=${data.firstWeek}&newest=${data.now}${sync ? '&sync=1' : ''}`);
      if (ui.data !== data) return;
      data.walks = walks;
      applyWalks(data);
      if (isActive()) render();
    } catch { /* sin pasos: la vista sigue igual */ }
  }

  // Aptitud, fatiga y forma «según RunFlow» (public/js/own-form.js en el servidor): la de Intervals + lo que Intervals no ve.
  async function loadOwnForm(data, sync) {
    try {
      const days = Math.max(28, ui.weeks * 7);
      const own = await api(`/api/coach/athletes/${encodeURIComponent(data.athleteId)}/own-form?days=${days}${sync ? '&sync=1' : ''}`);
      if (ui.data !== data) return;
      data.ownForm = own;
      if (isActive()) render();
    } catch (error) { if (ui.data === data) { data.ownForm = { error: error.message }; if (isActive()) render(); } }
  }

  // Forma automática (public/js/form-metrics.js en el servidor): llega después para no frenar la vista.
  async function loadForm(data, sync) {
    try {
      const form = await api(`/api/coach/athletes/${encodeURIComponent(data.athleteId)}/form${sync ? '?sync=1' : ''}`);
      if (ui.data !== data) return;
      data.form = form;
      if (isActive()) render();
    } catch (error) { if (ui.data === data) { data.form = { error: error.message }; if (isActive()) render(); } }
  }

  async function acceptThreshold(button) {
    const data = ui.data; const t = data?.form?.threshold;
    if (!t) return;
    const parts = [];
    if (t.changes.pace) parts.push(`ritmo umbral ${t.in_use.pace_sec ? `${fmtPace(t.in_use.pace_sec)} → ` : ''}${fmtPace(t.estimate.pace_sec)} /km`);
    if (t.changes.max_hr) parts.push(`FC máx ${fmtNum(t.in_use.max_hr)} → ${fmtNum(t.estimate.max_hr)}`);
    if (t.changes.lthr) parts.push(`FC umbral ${fmtNum(t.in_use.lthr)} → ${fmtNum(t.estimate.lthr)}`);
    if (!window.confirm(`Se cambiará en el perfil Run de Intervals: ${parts.join(', ')}.\n\nLas zonas se recalculan y las sesiones nuevas se analizarán con estos valores. Las ya hechas no cambian.`)) return;
    button.disabled = true; button.textContent = 'Guardando…';
    try {
      const response = await fetch(`/api/coach/athletes/${encodeURIComponent(data.athleteId)}/form/accept`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el umbral.');
      if (ui.data === data) { data.form = result.form; data.formSaved = true; render(); }
    } catch (error) { button.disabled = false; button.textContent = 'Aceptar umbral'; window.alert(error.message); }
  }

  function formCard(data) {
    const f = data.form;
    const head = sub => `<div class="evo-card-head"><div><h3>Forma automática</h3><p class="evo-sub">${sub}</p></div></div>`;
    if (!f) return `${head('Calculando con sus últimas carreras…')}`;
    if (f.error) return `${head('No se ha podido calcular')}<div class="evo-empty">${esc(f.error)}</div>`;
    if (!f.has_data) return `${head('RunFlow aprende de cada carrera')}<div class="evo-empty">Todavía no hay suficientes carreras con pulso: hacen falta al menos 3 de 20 min o más, por llano, en los últimos 3 meses.</div>`;
    const e = f.easy_pace, t = f.threshold;
    const trendTxt = { mejora: '<span class="up">Mejora</span>', empeora: '<span class="down">Empeora</span>', estable: 'Estable', sin_datos: '' }[e.trend] || '';
    const change = num(e.change_sec);
    const changeTxt = change === null ? 'Sin datos de hace 6 semanas' : `${trendTxt} · ${change === 0 ? 'igual' : `${Math.abs(change)} s/km ${change > 0 ? 'más rápido' : 'más lento'}`} que hace 6 semanas (${fmtPace(e.before_pace_sec)})`;
    const last = (f.accepted || []).at(-1);
    const lastTxt = last ? `<p class="evo-note">Último cambio aceptado el ${esc(shortDate(last.date))}${last.pace ? `: ${last.pace[0] ? fmtPace(last.pace[0]) : '—'} → ${fmtPace(last.pace[1])} /km` : ''}${last.max_hr ? ` · FC máx ${last.max_hr[0]} → ${last.max_hr[1]}` : ''}.</p>` : '';
    const diff = num(t.diff_pct);
    const thrState = t.suggest
      ? `<div class="evo-form-alert"><b>RunFlow propone cambiarlo.</b> ${t.in_use.pace_sec ? `Sus carreras dicen ${fmtPace(t.estimate.pace_sec)} /km y en Intervals tiene ${fmtPace(t.in_use.pace_sec)} /km (${fmtNum(Math.abs(diff), 1)} % ${diff < 0 ? 'más lento' : 'más rápido'}).` : 'En Intervals no tiene ritmo umbral.'}${t.changes.max_hr ? ` El reloj ha visto un pulso máximo de ${fmtNum(t.estimate.max_hr)} (tenía ${fmtNum(t.in_use.max_hr)}).` : ''}
          ${f.can_update_intervals ? '<button type="button" class="evo-btn small evo-form-accept" data-evo-accept>Aceptar umbral</button>' : '<small>Sin acceso al perfil Run de Intervals: cámbialo allí a mano.</small>'}</div>`
      : `<p class="evo-note">${data.formSaved ? '<b>Guardado en Intervals.</b> ' : ''}Coincide con el de Intervals (diferencia menor del 3 %): no hace falta cambiar nada.</p>`;
    return `${head(`Calculada sola con sus últimas ${f.runs_used} carreras · confianza ${esc(String(f.confidence).toLowerCase())}`)}
      <div class="evo-form">
        <div class="evo-form-col">
          <span class="evo-label">Ritmo a ${fmtNum(e.ref_hr)} ppm</span>
          <b class="evo-form-big">${fmtPace(e.pace_sec)} <small>/km</small></b>
          <small>${changeTxt}</small>
          <svg id="evoFormSpark" class="evo-form-spark" height="54" role="img" aria-label="Evolución del ritmo a pulso fijo"></svg>
          <p class="evo-note">A qué ritmo corre con el mismo pulso en sus rodajes. Más rápido = mejor forma.</p>
        </div>
        <div class="evo-form-col">
          <span class="evo-label">Umbral</span>
          <div class="evo-form-thr"><div><small>Estimado por RunFlow</small><b>${fmtPace(t.estimate.pace_sec)} /km</b><small>${fmtNum(t.estimate.lthr)} ppm</small></div><div><small>En Intervals ahora</small><b>${t.in_use.pace_sec ? `${fmtPace(t.in_use.pace_sec)} /km` : '—'}</b><small>${fmtNum(t.in_use.lthr)} ppm</small></div></div>
          ${thrState}${lastTxt}
        </div>
        <div class="evo-form-col">
          <span class="evo-label">Podría correr hoy</span>
          ${(f.races || []).map(r => `<div class="evo-form-race"><span>${esc(r.label)}</span><b>${esc(fmtRace(r.seconds))}</b><small>${fmtPace(r.pace_sec)} /km</small></div>`).join('')}
          <p class="evo-note">Si prepara la distancia y en recorrido llano. VO₂máx estimado ${fmtNum(num(f.vo2max), 1)}${num(f.vo2max_before) !== null ? ` (hace 6 semanas ${fmtNum(num(f.vo2max_before), 1)})` : ''}.</p>
        </div>
      </div>`;
  }
  const fmtRace = sec => { const s = Math.round(num(sec) || 0), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`; };

  function drawThresholdChart(data) {
    const svg = byId('evoThrChart'); const f = data.form;
    const weeks = (f?.weekly || []);
    const pts = weeks.map((w, i) => ({ i, w, v: num(w.threshold_pace_sec) })).filter(p => p.v !== null);
    if (!svg || pts.length < 2) { if (svg) svg.style.display = 'none'; return; }
    const W = svg.clientWidth || 320, H = 110, L = 36, R = 8, T = 8, B = 18;
    const inUse = num(f.threshold.in_use.pace_sec);
    const vals = pts.map(p => p.v).concat(inUse !== null ? [inUse] : []);
    let lo = Math.min(...vals) - 4, hi = Math.max(...vals) + 4; if (hi - lo < 16) { const m = (hi + lo) / 2; lo = m - 8; hi = m + 8; }
    const x = i => L + i * (W - L - R) / Math.max(1, weeks.length - 1);
    const y = v => T + (v - lo) / (hi - lo) * (H - T - B); // más rápido arriba
    for (const v of [lo + 4, (lo + hi) / 2, hi - 4]) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#eceee9' }, svg);
      el('text', { x: L - 5, y: y(v) + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#7b827c' }, svg, fmtPace(v));
    }
    if (inUse !== null) el('line', { x1: L, x2: W - R, y1: y(inUse), y2: y(inUse), stroke: '#c2413b', 'stroke-dasharray': '4 4', 'stroke-width': 1.3 }, svg);
    let lastMonth = '';
    weeks.forEach((w, i) => { const m = monthShort(w.week_start); if (m !== lastMonth) { lastMonth = m; el('text', { x: x(i), y: H - 4, 'font-size': 9, fill: '#7b827c', 'text-anchor': 'middle' }, svg, m); } });
    el('path', { d: pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--v8-threshold,#d9822b)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, svg);
    pts.forEach((p, k) => {
      const c = el('circle', { cx: x(p.i), cy: y(p.v), r: k === pts.length - 1 ? 4 : 2.8, fill: k === pts.length - 1 ? 'var(--v8-threshold,#d9822b)' : '#fff', stroke: 'var(--v8-threshold,#d9822b)', 'stroke-width': 1.6 }, svg);
      el('title', {}, c, `Semana del ${shortDate(p.w.week_start)}: ${fmtPace(p.v)} /km · ${p.w.runs} carrera${p.w.runs === 1 ? '' : 's'} esa semana`);
    });
  }
  const monthShort = iso => new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(`${iso}T12:00:00`)).replace('.', '');

  function drawFormSpark(data) {
    const svg = byId('evoFormSpark'); const points = (data.form?.easy_pace?.series || []).filter(p => num(p.pace_sec) !== null).slice(-24);
    if (!svg || points.length < 2) return;
    const w = svg.clientWidth || 260, h = 54, padY = 6;
    const vals = points.map(p => p.pace_sec); const lo = Math.min(...vals), hi = Math.max(...vals); const span = Math.max(hi - lo, 10);
    const x = i => 4 + i * (w - 8) / (points.length - 1);
    const y = v => padY + (v - lo) / span * (h - padY * 2); // ritmo más rápido (menos segundos) arriba
    el('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pace_sec).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--v8-lime-dark,#638e16)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, svg);
    const lastI = points.length - 1;
    el('circle', { cx: x(lastI), cy: y(points[lastI].pace_sec), r: 3.5, fill: 'var(--v8-lime-dark,#638e16)' }, svg);
    el('title', {}, svg, `${shortDate(points[0].date)}: ${fmtPace(points[0].pace_sec)} → ${shortDate(points[lastI].date)}: ${fmtPace(points[lastI].pace_sec)} /km`);
  }

  function applyWalks(data) {
    const days = (data.walks?.days || []).filter(d => d.walk);
    for (const w of data.model.weekRows) {
      const list = days.filter(d => d.date >= w.start && d.date <= w.end);
      w.walkDays = list;
      w.walkLoad = list.reduce((s, d) => s + d.load, 0);
      w.walkMin = list.reduce((s, d) => s + d.walk_min, 0);
    }
  }
  const walkLabel = min => { const m = Math.round(min / 10) * 10; return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`; };
  const fmtSteps = n => num(n) === null ? '—' : Math.round(n).toLocaleString('es-ES', { useGrouping: true }).replace(/(\d)(?=(\d{3})+$)/, '$1.');

  function buildModel(data) {
    const { athlete, weeks, recovery, performance, now, monday, firstWeek } = data;
    const model = training();
    const result = { athlete, weeks };
    const records = model ? model.records(result).filter(r => r.date && r.date <= now) : [];
    records.push(...footballRecords(data));
    const published = weeks.filter(w => (w.publication_status || w.status) === 'published');
    const plannedWorkouts = published.flatMap(w => w.workouts || []).filter(w => !isRest(w));
    const done = w => ['completed', 'partial'].includes(w.execution_status) && !(w.activities || []).some(a => model?.mismatch(w.sport, a.sport));

    const weekRows = [];
    for (let start = firstWeek; start <= monday; start = addDays(start, 7)) {
      const end = addDays(start, 6);
      const planned = plannedWorkouts.filter(w => w.workout_date >= start && w.workout_date <= end);
      const recs = records.filter(r => r.date >= start && r.date <= end);
      const typeWeek = weeks.find(w => w.week_start === start && (w.publication_status || w.status) === 'published') || weeks.find(w => w.week_start === start);
      const ctlRow = [...recovery].reverse().find(r => r.metric_date <= end && num(r.fitness) !== null);
      weekRows.push({
        start, end, current: start === monday,
        type: typeWeek?.week_type || '',
        plannedLoad: planned.reduce((s, w) => s + (planLoad(w) || 0), 0),
        doneLoad: recs.reduce((s, r) => s + (r.load ?? 0), 0),
        plannedCount: planned.length,
        doneCount: planned.filter(done).length,
        km: recs.reduce((s, r) => s + (num(r.activity?.distance_m) || 0), 0) / 1000,
        ctl: ctlRow ? num(ctlRow.fitness) : null,
        walkLoad: 0, walkMin: 0, walkDays: [],
      });
    }

    // Sesiones: actividades y registros realizados + sesiones publicadas que ya pasaron sin hacerse.
    const sessions = records.map(r => ({ ...r, status: 'done' }));
    for (const w of plannedWorkouts) {
      if (w.workout_date >= now) continue;
      if (['planned', 'skipped'].includes(w.execution_status) && !(w.activities || []).length) sessions.push({ type: 'missed', workout: w, date: w.workout_date, status: w.execution_status === 'skipped' ? 'skipped' : 'missed' });
    }
    sessions.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.activity?.activity_date || '').localeCompare(String(a.activity?.activity_date || '')));

    const latestWell = [...recovery].reverse().find(r => num(r.fitness) !== null) || null;
    const well28 = latestWell ? [...recovery].reverse().find(r => r.metric_date <= addDays(latestWell.metric_date, -28) && num(r.fitness) !== null) : null;
    const snapshot = performance.latest || null;
    const snapshotFresh = snapshot && daysBetween(String(snapshot.snapshot_date).slice(0, 10), now) <= 2;

    const last28 = addDays(now, -27), last7 = addDays(now, -6);
    const planned28 = plannedWorkouts.filter(w => w.workout_date >= last28 && w.workout_date <= now);
    const logs = weeks.flatMap(w => w.workouts || []).filter(w => w.manual_log).map(w => ({ ...w.manual_log, workout_date: w.workout_date })).sort((a, b) => String(b.created_at || b.workout_date).localeCompare(String(a.created_at || a.workout_date)));
    const logs7 = logs.filter(l => String(l.created_at || l.workout_date).slice(0, 10) >= last7);
    const painLogs = logs7.filter(l => num(l.pain) !== null);
    const maxPainLog = painLogs.sort((a, b) => num(b.pain) - num(a.pain))[0] || null;

    return {
      weekRows, sessions, latestWell, snapshot, snapshotFresh,
      fitnessChange28: latestWell && well28 ? num(latestWell.fitness) - num(well28.fitness) : num(snapshot?.fitness_change_28d),
      thisWeek: weekRows.at(-1) || null,
      load28: records.filter(r => r.date >= last28).reduce((s, r) => s + (r.load ?? 0), 0),
      compliance: snapshotFresh && num(snapshot.consistency_28d) !== null
        ? { pct: num(snapshot.consistency_28d), done: num(snapshot.completed_sessions_28d), planned: num(snapshot.planned_sessions_28d) }
        : planned28.length ? { pct: planned28.filter(done).length / planned28.length * 100, done: planned28.filter(done).length, planned: planned28.length } : null,
      perception: {
        rpe: snapshotFresh && num(snapshot.avg_rpe_7d) !== null ? num(snapshot.avg_rpe_7d) : avg(logs7.map(l => l.rpe)),
        pain: snapshotFresh && num(snapshot.max_pain_7d) !== null ? num(snapshot.max_pain_7d) : (maxPainLog ? num(maxPainLog.pain) : null),
        painArea: (snapshotFresh && snapshot.latest_pain_area) || maxPainLog?.pain_area || '',
        count: snapshotFresh && num(snapshot.details?.feedback_count_7d) !== null ? num(snapshot.details.feedback_count_7d) : logs7.length,
      },
      lastLog: logs[0] || null,
    };
  }

  // Las valoraciones de fútbol sin sesión de RunFlow vinculada (los partidos siempre) no llegan por el calendario:
  // se añaden como sesiones realizadas con su carga para que cuenten en el gráfico y en las sesiones.
  function footballRecords(data) {
    const linked = new Set(data.weeks.flatMap(w => w.workouts || []).filter(w => w.manual_log).map(w => String(w.id)));
    return (data.footballLogs || [])
      .filter(log => FOOTBALL_KINDS[log.kind] && log.date && log.date >= data.firstWeek && log.date <= data.now && !(log.workout_id && linked.has(String(log.workout_id))))
      .map(log => {
        const minutes = log.kind === 'match' ? num(log.minutes_played) : num(log.duration_min);
        const workout = {
          title: log.title || FOOTBALL_KINDS[log.kind], sport: FOOTBALL_KINDS[log.kind], workout_date: log.date,
          manual_log: { status: 'completed', actual_duration_min: minutes, rpe: log.rpe, feeling: log.feeling, pain: log.pain, pain_area: log.pain_area, comment: log.note, created_at: log.created_at },
        };
        return { athlete: data.athlete, workout, football: log, type: 'football', date: log.date, load: num(log.load), estimated: false };
      });
  }

  async function loadReviewStates(data) {
    const pending = data.model.sessions.slice(0, 8).filter(s => s.type === 'intervals' && s.activity?.intervals_activity_id);
    await Promise.all(pending.map(async s => {
      const key = `${data.athleteId}:${s.activity.intervals_activity_id}`;
      if (ui.reviewCache.has(key)) return;
      try {
        const detail = await api(`/api/coach/athletes/${encodeURIComponent(data.athleteId)}/activities/${encodeURIComponent(s.activity.intervals_activity_id)}/review`);
        ui.reviewCache.set(key, detail.review?.decision ? 'validated' : 'pending');
      } catch { ui.reviewCache.set(key, 'unknown'); }
    }));
    if (ui.data === data && isActive()) renderSessions();
  }

  // ---------- Render ----------
  function renderMessage(text) {
    const root = byId('evoRoot'); if (!root) return;
    root.innerHTML = `<div class="evo-card evo-empty-state">${esc(text)}</div>`;
  }

  function setSyncing(on) {
    const button = byId('evoSync');
    if (button) { button.disabled = on; button.textContent = on ? 'Sincronizando…' : '↻ Sincronizar'; }
  }

  function render() {
    const root = byId('evoRoot'); const data = ui.data;
    if (!root || !data) return;
    root.innerHTML = `
      <div class="evo-head">
        <div><p class="evo-eyebrow">Evolución del atleta</p><h2>${esc(data.athlete.display_name || 'Deportista')}</h2><p class="evo-muted">Cómo llega, cómo ha entrenado y cómo responde su cuerpo.</p></div>
        <div class="evo-controls">
          <div><span class="evo-label">Periodo</span><div class="evo-seg" role="group" aria-label="Periodo">${PERIODS.map(p => `<button type="button" data-evo-weeks="${p}" class="${p === ui.weeks ? 'on' : ''}">${p} sem</button>`).join('')}</div></div>
          <button type="button" id="evoSync" class="evo-btn">↻ Sincronizar</button>
        </div>
      </div>
      ${data.errors.length ? `<div class="evo-warning">Algunos datos no se han podido cargar: ${esc(data.errors.join(' · '))}</div>` : ''}
      ${athleteStrip(data)}
      <div class="evo-grid evo-kpis">${kpis(data)}</div>
      <section class="evo-card evo-form-card">${formCard(data)}</section>
      <section class="evo-card evo-own-card">${ownFormCard(data)}</section>
      <div class="evo-grid evo-row2">
        <section class="evo-card"><div class="evo-card-head"><div><h3>Últimas semanas</h3><p class="evo-sub">Carga planificada frente a realizada y evolución de la aptitud</p></div>
          <div class="evo-legend"><span><i style="background:#dfe3db"></i>Planificada</span><span><i style="background:var(--v8-lime)"></i>Realizada</span>${data.walks?.walk_days ? '<span><i class="evo-walk-swatch"></i>Paseos (estimado)</span>' : ''}<span><i class="line"></i>Aptitud</span></div></div>
          <svg id="evoWeeksChart" class="evo-chart" height="200" role="img" aria-label="Carga semanal planificada y realizada. Pulsa una semana para ver sus sesiones."></svg>
          <div class="evo-table-wrap">${weeksTable(data)}</div>
          <p class="evo-note evo-week-hint">Pulsa una semana del gráfico para ver sus sesiones.</p>
          <div id="evoWeekDetail"></div>
        </section>
        <section class="evo-card"><div class="evo-card-head"><div><h3>Readiness y recuperación</h3><p class="evo-sub">Últimos 28 días · línea discontinua = su media de 21 días</p></div></div>
          ${recoveryBlock(data)}
        </section>
      </div>
      <div class="evo-grid evo-row3">
        <section class="evo-card">${physiology(data)}</section>
        <section class="evo-card"><div class="evo-card-head"><div><h3>Últimas sesiones</h3><p class="evo-sub">Plan frente a lo realizado, con el feedback del atleta</p></div><button type="button" class="evo-btn small" data-evo-go="activities">Ver todas en Actividades →</button></div>
          <div class="evo-table-wrap" id="evoSessions"></div>
        </section>
      </div>`;
    root.querySelectorAll('[data-evo-weeks]').forEach(button => button.addEventListener('click', () => {
      ui.weeks = Number(button.dataset.evoWeeks); localStorageSet('rf_evolution_weeks', String(ui.weeks)); ensureLoaded();
    }));
    byId('evoSync')?.addEventListener('click', () => ensureLoaded(true));
    root.querySelector('[data-evo-go="activities"]')?.addEventListener('click', () => {
      const nav = document.querySelector('#v8AthleteNav [data-v8="activities"]');
      if (nav) nav.click(); else window.switchView('activities');
    });
    root.querySelector('[data-evo-accept]')?.addEventListener('click', event => acceptThreshold(event.currentTarget));
    drawGauge(data); drawWeeksChart(data); drawReadiness(data); drawSparks(data); drawFormSpark(data); drawThresholdChart(data); drawOwnFormChart(data);
    renderSessions(); renderWeekDetail();
  }

  // ---------- Sesiones de una semana del gráfico ----------
  function selectWeek(start) {
    ui.week = ui.week === start ? '' : start;
    drawWeeksChart(ui.data); renderWeekDetail();
    if (ui.week) byId('evoWeekDetail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function openSession(s) {
    const item = { athlete: ui.data.athlete, ...s };
    if (window.RunFlowCoachRecord) window.RunFlowCoachRecord.open(item);
  }

  function sourcePill(s) {
    if (s.type === 'intervals' && s.activity?.intervals_activity_id) return `<a class="evo-src intervals" target="_blank" rel="noopener" href="https://intervals.icu/activities/${encodeURIComponent(s.activity.intervals_activity_id)}" title="Abrir la actividad en Intervals.icu">Intervals.icu ↗</a>`;
    const label = s.type === 'football' ? 'RunFlow Fútbol' : s.type === 'manual' ? 'RunFlow manual' : 'Plan RunFlow';
    return `<button type="button" class="evo-src" data-evo-source title="Ver el origen de los datos">${label}</button>`;
  }

  function renderWeekDetail() {
    const target = byId('evoWeekDetail'); const data = ui.data;
    if (!target || !data) return;
    const week = data.model.weekRows.find(w => w.start === ui.week);
    target.closest('.evo-card')?.querySelector('.evo-week-hint')?.classList.toggle('hidden', !!week);
    if (!week) { target.innerHTML = ''; return; }
    // Realizadas y no realizadas de la semana, más lo que queda programado si es la semana en curso.
    const list = data.model.sessions.filter(s => s.date >= week.start && s.date <= week.end);
    const upcoming = data.weeks.filter(w => (w.publication_status || w.status) === 'published').flatMap(w => w.workouts || [])
      .filter(w => !isRest(w) && w.workout_date > data.now && w.workout_date >= week.start && w.workout_date <= week.end)
      .map(w => ({ type: 'planned', workout: w, date: w.workout_date, status: 'planned' }));
    const walkRows = (week.walkDays || []).map(d => ({ type: 'walk', walkDay: d, date: d.date, status: 'walk' }));
    const rows = [...list, ...upcoming, ...walkRows].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const walkInfo = walkRows.length && data.walks ? `<div class="evo-walk-why"><b>Paseos estimados por pasos.</b> Sus pasos normales son unos ${fmtSteps(data.walks.baseline)} al día (lo típico de sus días tranquilos de las 4 semanas anteriores, sin contar sus actividades ni sus paseos). Cuenta como paseo el día que sobran 3.000 pasos o más (unos 30 min andando), después de quitar los pasos normales y los de las actividades registradas: unos 2,5 de carga por cada 1.000 pasos extra, con un máximo de 40. No cambia la aptitud, la fatiga ni la forma, que siguen viniendo de Intervals.</div>` : '';
    target.innerHTML = `<div class="evo-week-detail">
      <div class="evo-week-detail-head"><div><b>Semana del ${shortDate(week.start)} al ${shortDate(week.end)}</b><small>${fmtNum(Math.round(week.doneLoad))} realizada${week.walkLoad ? ` + ${fmtNum(week.walkLoad)} de paseos` : ''} / ${fmtNum(Math.round(week.plannedLoad))} planificada · ${rows.filter(r => r.status === 'done').length} sesiones hechas</small></div><button type="button" class="evo-btn small" data-evo-week-close>Cerrar</button></div>
      ${rows.length ? `<table class="evo-sessions evo-week-sessions"><thead><tr><th>Fecha</th><th>Sesión</th><th>Origen</th><th class="n">Carga</th><th>Estado</th></tr></thead><tbody>${rows.map((s, i) => {
        if (s.type === 'walk') {
          const d = s.walkDay;
          return `<tr class="evo-walk-row"><td class="d">${esc(dayDate(s.date))}</td>
          <td><div class="evo-sname"><i class="evo-walk-swatch"></i><div><b>Paseo (estimado)</b><small>${fmtSteps(d.steps)} pasos en el día · paseo ≈ ${walkLabel(d.walk_min)}</small></div></div></td>
          <td><span class="evo-src">Pasos del reloj</span></td><td class="n"><b class="evo-walk-txt">+${fmtNum(d.load)}</b></td><td><span class="evo-pill n">No registrado</span></td></tr>`;
        }
        const w = s.workout || {}, a = s.activity || null;
        const title = a?.name || w.title || 'Sesión';
        const status = s.status === 'planned' ? '<span class="evo-pill n">Programada</span>' : sessionStatus(data, s);
        const load = s.status === 'done' ? (s.load !== null && s.load !== undefined ? fmtNum(Math.round(s.load)) : '—') : planLoad(w) !== null ? `<span class="evo-muted">plan ${fmtNum(planLoad(w))}</span>` : '—';
        return `<tr data-evo-week-row="${i}" tabindex="0"><td class="d">${esc(dayDate(s.date))}</td>
          <td><div class="evo-sname"><i style="background:${sessionColor(s)}"></i><div><b>${esc(title)}</b><small>${esc(sessionSubtitle(s))}</small></div></div></td>
          <td>${sourcePill(s)}</td><td class="n"><b>${load}</b>${s.estimated ? '<small title="Carga estimada a partir de la duración registrada">*</small>' : ''}</td><td>${status}</td></tr>`;
      }).join('')}</tbody></table>` : '<div class="evo-empty">No hay sesiones en esta semana.</div>'}
      ${walkInfo}
    </div>`;
    target.querySelector('[data-evo-week-close]')?.addEventListener('click', () => selectWeek(week.start));
    target.querySelectorAll('[data-evo-week-row]').forEach(row => {
      const s = rows[Number(row.dataset.evoWeekRow)];
      if (s.type === 'walk') return;
      row.addEventListener('click', event => { if (event.target.closest('a')) return; openSession(s); });
      row.addEventListener('keydown', event => { if (event.key === 'Enter') openSession(s); });
    });
  }

  function sessionColor(s) {
    if (s.type === 'football') return FOOTBALL_COLORS[s.football?.kind] || 'var(--v8-rest)';
    const w = s.workout || {}, a = s.activity || null;
    return intensityColor(`${w.title || ''} ${w.summary || ''} ${w.session_objective || ''} ${w.sport || ''} ${a?.name || ''} ${a?.sport || ''}`);
  }

  function sessionSubtitle(s) {
    const w = s.workout || {}, a = s.activity || null;
    if (s.type === 'football') {
      const f = s.football || {};
      const minutes = f.kind === 'match' ? num(f.minutes_played) : num(f.duration_min);
      return [FOOTBALL_KINDS[f.kind], minutes !== null ? `${fmtNum(minutes)} min${f.kind === 'match' ? ' jugados' : ''}` : '', num(f.rpe) !== null ? `RPE ${fmtNum(num(f.rpe))}` : ''].filter(Boolean).join(' · ');
    }
    return w.id ? [w.title && a?.name && a.name !== w.title ? w.title : '', num(w.planned_duration_min) ? `${fmtNum(num(w.planned_duration_min))} min` : '', planLoad(w) !== null ? `plan ${fmtNum(planLoad(w))}` : ''].filter(Boolean).join(' · ') : 'Sin sesión planificada';
  }

  function athleteStrip(data) {
    const a = data.athlete, p = a.profile || {};
    const age = p.birth_date ? Math.floor(daysBetween(p.birth_date, data.now) / 365.25) : null;
    const chips = [
      [age !== null ? `${age} años` : '', p.sex === 'M' ? 'H' : p.sex === 'F' ? 'M' : ''].filter(Boolean).join(' · '),
      [num(p.weight_kg) ? `${fmtNum(num(p.weight_kg), num(p.weight_kg) % 1 ? 1 : 0)} kg` : '', num(p.height_cm) ? `${fmtNum(num(p.height_cm))} cm` : ''].filter(Boolean).join(' · '),
      [p.watch_brand, p.watch_model].filter(Boolean).join(' '),
    ].filter(Boolean).map(t => `<span class="evo-chip">${esc(t)}</span>`);
    chips.push(a.intervals_status === 'connected' ? '<span class="evo-chip ok">Intervals.icu conectado</span>' : '<span class="evo-chip warn">Intervals.icu sin conectar</span>');
    if (a.week?.week_type) chips.push(`<span class="evo-chip">Bloque: ${esc(a.week.week_type)}</span>`);
    if (p.objective) chips.push(`<span class="evo-chip">Objetivo: ${esc(p.objective)}</span>`);
    const goals = (a.goals || []).filter(g => g.goal_date && g.goal_date >= data.now && (g.status || 'active') === 'active')
      .sort((x, y) => String(x.goal_date).localeCompare(String(y.goal_date))).slice(0, 2);
    const initials = String(a.display_name || '?').split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase();
    return `<section class="evo-card evo-athlete">
      <div class="evo-avatar">${esc(initials)}</div>
      <div><h3>${esc(a.display_name || 'Deportista')}${p.level ? ` · ${esc(p.level)}` : ''}</h3><div class="evo-chips">${chips.join('')}</div></div>
      <div class="evo-goals">${goals.length ? goals.map(g => `<div class="evo-goal ${/principal/i.test(g.priority || '') ? 'main' : ''}"><strong>${daysBetween(data.now, g.goal_date)}</strong><div><b>${esc(g.name)}</b><small>${esc(g.priority || 'Objetivo')} · ${shortDate(g.goal_date)}</small></div></div>`).join('') : '<div class="evo-goal"><div><b>Sin objetivos activos</b><small>Añádelos en Objetivos</small></div></div>'}</div>
    </section>`;
  }

  function readinessInfo(data) {
    const s = data.model.snapshot, m = data.athlete.metrics || {};
    const score = num(s?.readiness_score) ?? num(m.readiness_score);
    const label = s?.readiness_label || m.readiness_label || 'Sin datos suficientes';
    const explanation = s?.readiness_explanation || (score !== null && typeof window.readinessCopy === 'function' ? window.readinessCopy({ ...m, readiness_score: score }) : '');
    return { score, label, explanation, date: s?.snapshot_date || m.metric_date || null };
  }

  // ---------- Aptitud · Fatiga · Forma según RunFlow ----------
  const STATE_CLASS = { fresco: 'up', normal: 'mid', cargado: 'down' };
  const OWN_KIND = { manual: 'Apuntada a mano en RunFlow', estimated: 'Sin carga en Intervals (estimada por RunFlow)', walk: 'Paseo estimado por pasos' };
  function ownMini(data) {
    const L = data.ownForm?.latest; if (!L || !L.runflow) return '';
    return `<p class="evo-note evo-own-mini">Según RunFlow: <b>${fmtNum(L.runflow.fitness)}</b> · <b>${fmtNum(L.runflow.fatigue)}</b> · <b class="${STATE_CLASS[L.runflow.state] || ''}">${signed(Math.round(L.runflow.form)) || '0'}</b></p>`;
  }
  function ownTriplet(title, tag, v, note, strong) {
    return `<div class="evo-own-src${strong ? ' rf' : ''}"><div class="evo-own-src-head"><b>${title}</b><span class="evo-pill n">${tag}</span></div>
      <div class="evo-triplet"><div><b>${fmtNum(v.fitness)}</b><span>Aptitud</span></div><div><b>${fmtNum(v.fatigue)}</b><span>Fatiga</span></div><div><b class="${STATE_CLASS[v.state] || ''}">${signed(Math.round(v.form)) || '0'}</b><span>Forma · ${esc(v.state || '—')}</span></div></div>
      <p class="evo-note">${note}</p></div>`;
  }
  function ownFormCard(data) {
    const own = data.ownForm;
    const head = `<div class="evo-card-head"><div><h3>Aptitud, fatiga y forma: Intervals y RunFlow</h3><p class="evo-sub">Misma fórmula (aptitud = 6 semanas, fatiga = 7 días, forma = aptitud − fatiga). RunFlow suma lo que Intervals no ve.</p></div>
      <div class="evo-legend"><span><i class="line"></i>RunFlow</span><span><i class="line dash"></i>Intervals</span><span><i class="dot" style="background:#7A5BB5"></i>a mano / sin reloj</span><span><i class="dot" style="background:#5FA58C"></i>paseo</span></div></div>`;
    if (!own) return `${head}<p class="evo-note">Calculando…</p>`;
    if (own.error) return `${head}<p class="evo-note">No se ha podido calcular: ${esc(own.error)}</p>`;
    const L = own.latest;
    if (!L) return `${head}<p class="evo-note">Sin datos de Intervals.icu todavía.</p>`;
    const since14 = addDays(data.now, -13);
    const recent = (own.extras || []).filter(e => e.date >= since14).sort((a, b) => b.date.localeCompare(a.date));
    const extraTable = recent.length ? `<div class="evo-own-why"><b>Qué suma RunFlow que Intervals no ve (últimos 14 días)</b><table>${recent.map(e => `<tr><td>${esc(dayDate(e.date))}</td><td>${esc(e.kind === 'walk' ? `Paseo sin registrar${num(e.steps) ? ` (${fmtSteps(e.steps)} pasos)` : ''}` : e.name || e.sport || 'Sesión')}</td><td><small>${esc(OWN_KIND[e.kind] || '')}</small></td><td class="n"><b>+${fmtNum(Math.round(e.load))}</b></td></tr>`).join('')}</table></div>`
      : '<p class="evo-note">En los últimos 14 días RunFlow no ha visto carga que Intervals no tenga: las dos coinciden.</p>';
    const weeks = (own.weeks || []).slice().reverse();
    const mark = m => m === null ? '' : m ? ' <span class="evo-own-ok" title="Encaja con cómo se sintió">✓</span>' : '';
    const st = (v, s) => `<b class="${STATE_CLASS[s] || ''}">${signed(Math.round(v)) || '0'}</b> <small>${esc(s || '')}</small>`;
    const sc = own.score || {};
    const scoreText = sc.weeks ? `En ${sc.weeks} ${sc.weeks === 1 ? 'semana' : 'semanas'} con chequeo diario, la forma de RunFlow encaja con cómo se sintió en <b>${sc.runflow}</b> y la de Intervals en <b>${sc.intervals}</b>.` : 'Cuando el atleta haga su chequeo diario, aquí se verá cuál de las dos encaja mejor con cómo se siente.';
    const weekTable = `<div class="evo-table-wrap"><table class="evo-own-weeks"><thead><tr><th>Semana</th><th class="n">Extra RunFlow</th><th>Forma Intervals</th><th>Forma RunFlow</th><th>Cómo se sintió <small>(chequeo 1-5)</small></th></tr></thead><tbody>
      ${weeks.map(w => `<tr><td>${esc(shortDate(w.start))}</td><td class="n">${w.extra_load ? `+${fmtNum(Math.round(w.extra_load))}` : '—'}</td><td>${st(w.intervals_form, w.intervals_state)}${mark(w.intervals_match)}</td><td>${st(w.runflow_form, w.runflow_state)}${mark(w.runflow_match)}</td><td>${w.feel !== null ? `${fmtNum(w.feel, 1)} <small>${esc(w.feel_state)} · ${w.feel_days} d</small>` : '<small>sin chequeo</small>'}</td></tr>`).join('')}
    </tbody></table></div><p class="evo-note">${scoreText} Cortes: forma por encima de +5 = fresco, entre −10 y +5 = normal, por debajo de −10 = cargado; chequeo 1-2 = cargado, 3 = normal, 4-5 = fresco.</p>`;
    return `${head}
      <div class="evo-own-grid">
        ${ownTriplet('Según Intervals.icu', 'como hasta ahora', L.intervals, 'Solo cuenta lo que llega con reloj a Intervals.', false)}
        ${ownTriplet('Según RunFlow', 'nuevo', L.runflow, 'Lo de Intervals + actividades apuntadas a mano, sesiones hechas sin reloj, sesiones sin carga en Intervals y paseos estimados por pasos.', true)}
      </div>
      <svg id="evoOwnChart" class="evo-chart" height="190" role="img" aria-label="Forma diaria según Intervals y según RunFlow"></svg>
      ${extraTable}
      ${weekTable}`;
  }
  function drawOwnFormChart(data) {
    const svg = byId('evoOwnChart'); const own = data.ownForm; if (!svg || !own || !own.days) return;
    const days = own.days.filter(d => d.intervals);
    svg.replaceChildren(); if (days.length < 2) return;
    const W = widthOf(svg), H = 190, pl = 30, pr = 92, pt = 10, pb = 22, iw = W - pl - pr, ih = H - pt - pb;
    const vals = days.flatMap(d => [d.intervals.form, d.runflow.form]);
    const lo = Math.min(-15, Math.floor(Math.min(...vals) / 5) * 5), hi = Math.max(15, Math.ceil(Math.max(...vals) / 5) * 5);
    const x = i => pl + i * iw / (days.length - 1), y = v => pt + (hi - v) * ih / (hi - lo);
    el('rect', { x: pl, y: y(hi), width: iw, height: y(5) - y(hi), fill: '#eef7de' }, svg);
    el('rect', { x: pl, y: y(-10), width: iw, height: y(lo) - y(-10), fill: '#fbefd5' }, svg);
    for (let v = lo; v <= hi; v += 5) { el('line', { x1: pl, x2: pl + iw, y1: y(v), y2: y(v), stroke: v === 0 ? '#cfd4cb' : '#e6e9e3' }, svg); el('text', { x: pl - 5, y: y(v) + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#9aa19a' }, svg, v > 0 ? `+${v}` : String(v)); }
    el('text', { x: pl + iw - 4, y: y(hi) + 11, 'text-anchor': 'end', 'font-size': 9, fill: '#4d7a1a', 'font-weight': 800 }, svg, 'Fresco');
    el('text', { x: pl + iw - 4, y: y(lo) - 4, 'text-anchor': 'end', 'font-size': 9, fill: '#a9741a', 'font-weight': 800 }, svg, 'Cargado');
    days.forEach((d, i) => { if (new Date(`${d.date}T12:00:00`).getDay() === 1) el('text', { x: x(i), y: H - 6, 'text-anchor': 'middle', 'font-size': 9, fill: '#858c86' }, svg, shortDate(d.date)); });
    const line = key => days.map((d, i) => `${x(i).toFixed(1)},${y(d[key].form).toFixed(1)}`).join(' ');
    el('polyline', { points: line('intervals'), fill: 'none', stroke: '#9aa39c', 'stroke-width': 2, 'stroke-dasharray': '5 4' }, svg);
    el('polyline', { points: line('runflow'), fill: 'none', stroke: '#181d19', 'stroke-width': 2.4 }, svg);
    const kindsByDate = new Map(); (own.extras || []).forEach(e => kindsByDate.set(e.date, [...(kindsByDate.get(e.date) || []), e]));
    days.forEach((d, i) => {
      const list = kindsByDate.get(d.date); if (!list) return;
      const c = el('circle', { cx: x(i), cy: y(d.runflow.form), r: 4, fill: list.every(e => e.kind === 'walk') ? '#5FA58C' : '#7A5BB5', stroke: '#fff', 'stroke-width': 1.5 }, svg);
      el('title', {}, c, `${dayDate(d.date)}: +${Math.round(list.reduce((s, e) => s + e.load, 0))} que Intervals no ve (${list.map(e => e.kind === 'walk' ? 'paseo' : e.name || e.sport).join(', ')})`);
    });
    days.forEach((d, i) => { const hit = el('rect', { x: x(i) - iw / days.length / 2, y: pt, width: iw / days.length, height: ih, fill: 'transparent' }, svg); el('title', {}, hit, `${dayDate(d.date)} · forma Intervals ${signed(Math.round(d.intervals.form)) || '0'} · RunFlow ${signed(Math.round(d.runflow.form)) || '0'}`); });
    const last = days[days.length - 1];
    let yi = y(last.intervals.form) + 3, yr = y(last.runflow.form) + 3;
    if (Math.abs(yi - yr) < 12) { if (yr >= yi) yr = yi + 12; else yi = yr + 12; }
    el('text', { x: pl + iw + 6, y: yi, 'font-size': 10, fill: '#7a847d', 'font-weight': 700 }, svg, `Intervals ${signed(Math.round(last.intervals.form)) || '0'}`);
    el('text', { x: pl + iw + 6, y: yr, 'font-size': 10, fill: '#181d19', 'font-weight': 800 }, svg, `RunFlow ${signed(Math.round(last.runflow.form)) || '0'}`);
  }

  function kpis(data) {
    const r = readinessInfo(data), md = data.model;
    const log = md.lastLog;
    const logText = log ? `Último feedback: ${[num(log.rpe) !== null ? `RPE ${fmtNum(num(log.rpe))}` : '', feelingLabel(log.feeling) ? `sensaciones ${feelingLabel(log.feeling)}` : '', num(log.pain) ? `dolor ${fmtNum(num(log.pain))}/10${log.pain_area ? ` (${log.pain_area})` : ''}` : (num(log.pain) === 0 ? 'sin dolor' : '')].filter(Boolean).join(', ')}.` : '';
    const w = md.latestWell;
    const form = w ? num(w.form) ?? (num(w.fitness) - num(w.fatigue)) : null;
    const tw = md.thisWeek;
    const loadPct = tw && tw.plannedLoad ? Math.min(100, tw.doneLoad / tw.plannedLoad * 100) : 0;
    const comp = md.compliance, perc = md.perception;
    return `
      <section class="evo-card evo-ready">
        <svg id="evoGauge" width="104" height="104" aria-hidden="true"></svg>
        <div><p class="evo-eyebrow">Readiness ${r.date && r.date.slice(0, 10) !== data.now ? `· ${shortDate(r.date.slice(0, 10))}` : 'hoy'}</p><h4>${esc(r.label)}</h4>
          <p>${esc([r.explanation, logText].filter(Boolean).join(' ') || 'Sin datos de recuperación recientes.')}</p></div>
      </section>
      <section class="evo-card evo-kpi"><p class="evo-eyebrow">Aptitud · Fatiga · Forma</p>
        ${w ? `<div class="evo-triplet"><div><b>${fmtNum(num(w.fitness))}</b><span>Aptitud</span></div><div><b>${fmtNum(num(w.fatigue))}</b><span>Fatiga</span></div><div><b class="${form < -20 ? 'down' : form < -5 ? 'mid' : 'up'}">${signed(Math.round(form)) || '0'}</b><span>Forma</span></div></div>
        ${ownMini(data)}<p class="evo-note">${md.fitnessChange28 !== null ? `<span class="${md.fitnessChange28 >= 0 ? 'up' : 'down'}">${signed(md.fitnessChange28, 0)}</span> de aptitud en 28 días` : 'Tendencia en construcción'}</p>` : '<p class="evo-note">Sin datos de Intervals.icu todavía.</p>'}
      </section>
      <section class="evo-card evo-kpi"><p class="evo-eyebrow">Carga esta semana</p>
        <div class="evo-val">${fmtNum(tw ? Math.round(tw.doneLoad) : null)} <small>/ ${fmtNum(tw ? Math.round(tw.plannedLoad) : null)} plan.</small></div>
        <div class="evo-bar"><i style="width:${loadPct}%"></i></div>${tw && tw.walkLoad ? `<p class="evo-note evo-walk-note"><i class="evo-walk-swatch"></i>+ ${fmtNum(tw.walkLoad)} de paseos (estimado por pasos)</p>` : ''}<p class="evo-note">28 días: ${fmtNum(Math.round(md.load28))} puntos</p>
      </section>
      <section class="evo-card evo-kpi"><p class="evo-eyebrow">Cumplimiento 28 d</p>
        ${comp ? `<div class="evo-val">${fmtNum(Math.round(comp.pct))}<small>%</small></div><div class="evo-bar"><i style="width:${Math.min(100, comp.pct)}%"></i></div><p class="evo-note">${fmtNum(comp.done, comp.done % 1 ? 1 : 0)} de ${fmtNum(comp.planned)} sesiones hechas</p>` : '<div class="evo-val">—</div><p class="evo-note">Sin sesiones publicadas en 28 días.</p>'}
      </section>
      <section class="evo-card evo-kpi"><p class="evo-eyebrow">Percepción 7 d</p>
        <div class="evo-val">${perc.rpe !== null ? fmtNum(perc.rpe, 1) : '—'} <small>RPE medio</small></div>
        <p class="evo-note">${perc.pain !== null ? `Dolor máx. <b>${fmtNum(perc.pain)}/10</b>${perc.painArea ? ` · ${esc(perc.painArea)}` : ''}` : 'Sin dolor registrado'}</p>
        <p class="evo-note">${fmtNum(perc.count)} feedback${perc.count === 1 ? '' : 's'} registrado${perc.count === 1 ? '' : 's'}</p>
      </section>`;
  }

  // Carga absoluta de la semana: realizada (+ paseos estimados) / planificada.
  function weekLoadCell(w) {
    const done = Math.round(w.doneLoad || 0), walk = Math.round(w.walkLoad || 0), plan = Math.round(w.plannedLoad || 0);
    if (!done && !walk && !plan) return '—';
    return `<span class="evo-load"><b>${done ? fmtNum(done) : '0'}</b>${walk ? `<span class="evo-walk-txt"> + ${fmtNum(walk)}</span>` : ''}${plan ? `<small> / ${fmtNum(plan)}</small>` : ''}</span>`;
  }

  function weeksTable(data) {
    const rows = data.model.weekRows;
    const pill = w => { if (!w.plannedCount) return '<span class="evo-pill n">—</span>'; const ratio = w.doneCount / w.plannedCount; return `<span class="evo-pill ${ratio >= 1 ? 'ok' : ratio >= .75 ? 'mid' : 'bad'}">${w.doneCount}/${w.plannedCount}</span>`; };
    const line = (label, fn) => `<tr><td>${label}</td>${rows.map(w => `<td>${fn(w)}</td>`).join('')}</tr>`;
    return `<table class="evo-weeks"><tbody>
      ${line('Tipo', w => esc(w.type || '—'))}
      ${line('Sesiones', pill)}
      ${line('Km', w => w.km ? fmtNum(w.km) : '—')}
      ${line('Carga', weekLoadCell)}
      ${line('Cumpl. carga', w => w.plannedLoad ? `${fmtNum(Math.round(w.doneLoad / w.plannedLoad * 100))}%` : '—')}
      ${data.walks?.walk_days ? line('Paseos', w => w.walkLoad ? `<span class="evo-walk-txt">+${fmtNum(w.walkLoad)}</span>` : '—') : ''}
    </tbody></table>`;
  }

  function recoveryBlock(data) {
    const rows = data.recovery;
    if (!rows.length) return '<div class="evo-empty">Sin datos de recuperación. Conecta Intervals.icu o pulsa Sincronizar.</div>';
    const s = recoveryStats(data);
    const line = (label, key, current, sub) => `<div class="evo-rec-line"><div class="evo-label">${label}</div><svg class="evo-spark" data-evo-spark="${key}" height="34" aria-hidden="true"></svg><div class="evo-rec-num">${current}<small>${sub}</small></div></div>`;
    const pct = (cur, base) => cur !== null && base ? (cur - base) / base * 100 : null;
    const hrvDelta = pct(s.hrv.current, s.hrv.base), rhrDelta = s.rhr.current !== null && s.rhr.base !== null ? s.rhr.current - s.rhr.base : null;
    return `<svg id="evoReadyChart" class="evo-chart" height="104" role="img" aria-label="Readiness de los últimos 28 días"></svg>
      <div class="evo-rec">
        ${line('HRV', 'hrv', s.hrv.current !== null ? `${fmtNum(s.hrv.current)} ms` : '—', s.hrv.base !== null ? `media ${fmtNum(s.hrv.base)}${hrvDelta !== null ? ` · <span class="${hrvDelta <= -10 ? 'down' : hrvDelta < 0 ? 'mid' : 'up'}">${signed(hrvDelta, 0, '%')}</span>` : ''}` : 'sin media')}
        ${line('Pulso reposo', 'rhr', s.rhr.current !== null ? `${fmtNum(s.rhr.current)} ppm` : '—', s.rhr.base !== null ? `media ${fmtNum(s.rhr.base)}${rhrDelta !== null ? ` · <span class="${rhrDelta >= 3 ? 'down' : rhrDelta > 0 ? 'mid' : 'up'}">${signed(Math.round(rhrDelta))}</span>` : ''}` : 'sin media')}
        ${line('Sueño', 'sleep', fmtHours(s.sleep.current), s.sleep.base !== null ? `media ${fmtHours(s.sleep.base)}` : 'sin media')}
      </div>`;
  }

  function recoveryStats(data) {
    const rows = data.recovery;
    const from = addDays(data.now, -27);
    const series = key => rows.filter(r => r.metric_date >= from).map(r => ({ date: r.metric_date, v: key === 'sleep' ? (num(r.sleep_sec) === null ? null : num(r.sleep_sec) / 3600) : num(r[key === 'rhr' ? 'resting_hr' : key]) }));
    const stat = key => {
      const all = rows.map(r => ({ date: r.metric_date, v: key === 'sleep' ? (num(r.sleep_sec) === null ? null : num(r.sleep_sec) / 3600) : num(r[key === 'rhr' ? 'resting_hr' : key]) })).filter(p => p.v !== null);
      const last = all.at(-1) || null;
      const base = last ? avg(all.filter(p => p.date < last.date).slice(-21).map(p => p.v)) : null;
      return { current: last ? last.v : null, base, series: series(key) };
    };
    return { hrv: stat('hrv'), rhr: stat('rhr'), sleep: stat('sleep') };
  }

  function physiology(data) {
    const perf = data.performance || {};
    const sum = perf.activity_summary || {};
    const profile = perf.intervals_run_profile || sum.intervals_run_profile || {};
    const zonesHr = (data.athlete.zones?.hr || []).slice().sort((a, b) => (num(a.zone_order) || 0) - (num(b.zone_order) || 0) || (num(a.min_value) || 0) - (num(b.min_value) || 0));
    const maxHr = num(profile.max_hr) ?? (zonesHr.length ? Math.max(...zonesHr.map(z => num(z.max_value) || 0)) || null : null);
    const lthr = num(profile.lthr) ?? num(sum.threshold_hr);
    const tiles = [];
    const tile = (label, value, note) => tiles.push(`<div class="evo-ph"><span>${label}</span><b>${value}</b><small>${note}</small></div>`);
    const change = (value, unit, betterWhenPositive = true, digits = 0) => value === null ? '' : `<span class="${(value >= 0) === betterWhenPositive ? 'up' : 'down'}">${signed(value, digits, unit)}</span>`;
    const f = data.form && data.form.has_data ? data.form : null;
    if (f) {
      // Forma automática: umbral estimado por RunFlow con su evolución semanal, ritmo a pulso fijo, VO2máx y carreras.
      const weekly = (f.weekly || []).filter(w => num(w.threshold_pace_sec) !== null);
      const nowThr = num(f.threshold.estimate.pace_sec), inUse = num(f.threshold.in_use.pace_sec);
      const ref8 = weekly.length > 8 ? weekly[weekly.length - 9] : weekly[0];
      const ch8 = ref8 && nowThr !== null ? num(ref8.threshold_pace_sec) - nowThr : null; // + = más rápido
      const chTxt = ch8 === null || weekly.length < 2 ? '' : ch8 === 0 ? 'Igual que hace 8 semanas' : `<span class="${ch8 > 0 ? 'up' : 'down'}">${ch8 > 0 ? '−' : '+'}${fmtNum(Math.abs(ch8))} s/km</span> frente a hace ${weekly.length > 8 ? 8 : weekly.length - 1} semanas (${fmtPace(ref8.threshold_pace_sec)})`;
      tiles.push(`<div class="evo-ph evo-ph-wide"><span>Ritmo umbral · estimado por RunFlow</span><div class="evo-thr-head"><b>${fmtPace(nowThr)} /km</b><small>${inUse !== null ? `En Intervals: ${fmtPace(inUse)} /km${f.threshold.suggest ? ' · <span class="mid">propuesta de cambio</span>' : ''}` : 'Sin ritmo umbral en Intervals'}</small></div>
        <small>${chTxt}</small>
        <svg id="evoThrChart" class="evo-thr-chart" height="110" role="img" aria-label="Evolución semanal del ritmo umbral estimado"></svg>
        <small>Cada punto es una semana: lo que RunFlow calculaba ese domingo con las carreras de las 6 semanas anteriores.${inUse !== null ? ' La línea discontinua es el valor de Intervals.' : ''} Más arriba = más rápido.</small></div>`);
      const e = f.easy_pace, ech = num(e.change_sec);
      tile(`Ritmo a ${fmtNum(e.ref_hr)} ppm`, `${fmtPace(e.pace_sec)} /km`, ech === null ? 'mismo pulso, en rodajes' : `${ech === 0 ? 'igual' : `<span class="${ech > 0 ? 'up' : 'down'}">${ech > 0 ? '−' : '+'}${fmtNum(Math.abs(ech))} s</span>`} en 6 semanas`);
      const vch = num(f.vo2max) !== null && num(f.vo2max_before) !== null ? num(f.vo2max) - num(f.vo2max_before) : null;
      tile('VO₂máx estimado', fmtNum(num(f.vo2max), 1), vch === null ? `confianza ${esc(String(f.confidence).toLowerCase())}` : `${change(Math.round(vch * 10) / 10, '', true, 1)} en 6 semanas · ${f.runs_used} carreras`);
      tiles.push(`<div class="evo-ph evo-ph-wide"><span>Podría correr hoy</span><div class="evo-ph-races">${(f.races || []).map(r => `<div><small>${esc(r.label)}</small><b>${esc(fmtRace(r.seconds))}</b><small>${fmtPace(r.pace_sec)} /km</small></div>`).join('')}</div><small>Si prepara la distancia, en llano.</small></div>`);
    } else if (num(sum.threshold_pace_sec_per_km) !== null) {
      const ch = num(sum.threshold_pace_change_8w_sec);
      tile('Ritmo umbral', `${fmtPace(sum.threshold_pace_sec_per_km)} /km`, ch !== null ? `${ch > 0 ? `<span class="up">−${fmtNum(Math.abs(ch))} s</span>` : ch < 0 ? `<span class="down">+${fmtNum(Math.abs(ch))} s</span>` : 'sin cambios'} en 8 semanas` : esc(sum.threshold_confidence ? `Confianza: ${sum.threshold_confidence}` : ''));
    }
    if (lthr !== null || maxHr !== null) tile('FC umbral · FC máx', `${lthr !== null ? fmtNum(lthr) : '—'} · ${maxHr !== null ? fmtNum(maxHr) : '—'}`, f && (f.threshold.changes.lthr || f.threshold.changes.max_hr) ? `<span class="mid">RunFlow propone ${fmtNum(f.threshold.estimate.lthr)} · ${fmtNum(f.threshold.estimate.max_hr)}</span>` : profile.lthr ? 'ppm · perfil de Intervals' : 'ppm');
    if (num(sum.z2_pace_sec_per_km) !== null) tile('Ritmo en Z2', `${fmtPace(sum.z2_pace_sec_per_km)} /km`, num(sum.z2_pace_change_pct) !== null ? `${change(num(sum.z2_pace_change_pct), '%', true, 1)} vs sesiones anteriores` : 'mediana reciente');
    if (num(sum.aerobic_efficiency) !== null) tile('Eficiencia aeróbica', fmtNum(num(sum.aerobic_efficiency), 2), num(sum.aerobic_efficiency_change_pct) !== null ? `${change(num(sum.aerobic_efficiency_change_pct), '%', true, 1)} últimas 6 sesiones` : 'últimas sesiones');
    if (num(sum.cardiac_drift_pct) !== null) tile('Deriva cardiaca', `${fmtNum(num(sum.cardiac_drift_pct), 1)} %`, 'mediana de las últimas sesiones');
    if (num(sum.avg_cadence) !== null) tile('Cadencia', `${fmtNum(num(sum.avg_cadence))} ppm`, 'mediana reciente');

    // Tiempo por zona de FC en los últimos 28 días, a partir de las métricas por actividad.
    const from = addDays(data.now, -27);
    const totals = {};
    for (const row of perf.activity_metrics || []) {
      if (String(row.activity_date || '').slice(0, 10) < from) continue;
      for (const [zone, value] of Object.entries(row.zone_distribution || {})) totals[zone] = (totals[zone] || 0) + (num(value?.seconds) || 0);
    }
    const zoneKeys = Object.keys(totals).sort((a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, '')));
    const totalSec = zoneKeys.reduce((s, k) => s + totals[k], 0);
    const zoneColors = ['var(--v8-rest)', 'var(--v8-z2)', 'var(--v8-tempo)', 'var(--v8-threshold)', 'var(--v8-vo2)', '#6a5bd6', '#4b3fb0'];
    const zonesHtml = totalSec > 0 ? `<div class="evo-zones"><p class="evo-eyebrow">Zonas de FC · tiempo en los últimos 28 días</p>${zoneKeys.map((k, i) => {
      const n = Number(k.replace(/\D/g, '')) || i + 1;
      const z = zonesHr[n - 1];
      const range = z && num(z.min_value) !== null && num(z.max_value) !== null ? ` ${fmtNum(num(z.min_value))}–${fmtNum(num(z.max_value))}` : '';
      return `<div class="evo-zone"><span class="z">${esc(k)}${range}</span><span class="zb"><i style="width:${(totals[k] / totalSec * 100).toFixed(1)}%;background:${zoneColors[n - 1] || 'var(--v8-rest)'}"></i></span><span class="r">${fmtDuration(totals[k])}</span></div>`;
    }).join('')}</div>` : '';

    return `<div class="evo-card-head"><div><h3>Datos fisiológicos</h3><p class="evo-sub">Forma calculada por RunFlow con cada carrera, perfil Run de Intervals.icu y métricas por sesión</p></div></div>
      ${tiles.length ? `<div class="evo-phys">${tiles.join('')}</div>` : '<div class="evo-empty">Todavía no hay métricas fisiológicas. Se calculan a partir de actividades con FC sincronizadas desde Intervals.icu.</div>'}
      ${zonesHtml}`;
  }

  function sessionStatus(data, s) {
    if (s.status === 'missed') return '<span class="evo-pill bad">No realizada</span>';
    if (s.status === 'skipped') return '<span class="evo-pill bad">Saltada</span>';
    if (s.type === 'football') return '<span class="evo-pill ok">Valorada</span>';
    if (s.type === 'manual') return localStorageGet(manualValidationKey(data.athleteId, s.workout)) === '1' ? '<span class="evo-pill ok">Validada</span>' : '<span class="evo-pill mid">Por validar</span>';
    const state = ui.reviewCache.get(`${data.athleteId}:${s.activity?.intervals_activity_id}`);
    if (state === 'validated') return '<span class="evo-pill ok">Validada</span>';
    if (state === 'pending') return '<span class="evo-pill mid">Por validar</span>';
    return '<span class="evo-pill n">…</span>';
  }

  // Solo las sesiones con series tienen análisis por bloques.
  function looksStructured(w, a) {
    if ((w.blocks || []).some(b => ['central', 'activation'].includes(String(b?.type || '').toLowerCase()) && Number(b.repetitions || 1) > 1)) return true;
    return /\d+\s*[x×]\s*\d+|umbral|threshold|vo2|vo₂|series|intervalos|fartlek|cuestas/i.test(`${w.title || ''} ${a?.name || ''}`);
  }

  function renderSessions() {
    const target = byId('evoSessions'); const data = ui.data;
    if (!target || !data) return;
    const list = data.model.sessions.slice(0, 8);
    if (!list.length) { target.innerHTML = '<div class="evo-empty">No hay sesiones registradas en este periodo.</div>'; return; }
    target.innerHTML = `<table class="evo-sessions"><thead><tr><th>Fecha</th><th>Sesión</th><th class="n">Duración</th><th class="n">Distancia</th><th class="n">Ritmo</th><th class="n">FC media</th><th class="n">Carga</th><th>Sensaciones</th><th>Estado</th></tr></thead><tbody>${list.map((s, index) => {
      const w = s.workout || {}, a = s.activity || null, log = w.manual_log || null;
      const title = a?.name || w.title || 'Sesión';
      const planned = sessionSubtitle(s);
      const isRun = /run|trail/i.test(a?.sport || w.sport || '');
      const duration = a ? fmtDuration(a.duration_sec) : ['manual', 'football'].includes(s.type) && num(log?.actual_duration_min) ? fmtDuration(num(log.actual_duration_min) * 60) : '—';
      const feel = log ? [num(log.rpe) !== null ? `RPE ${fmtNum(num(log.rpe))}` : '', feelingLabel(log.feeling), num(log.pain) ? `${log.pain_area ? esc(log.pain_area) + ' ' : 'dolor '}${fmtNum(num(log.pain))}/10` : ''].filter(Boolean).join(' · ') : '—';
      const doneRow = s.status === 'done';
      return `<tr data-evo-session="${index}" tabindex="0"><td class="d">${esc(dayDate(s.date))}</td>
        <td><div class="evo-sname"><i style="background:${sessionColor(s)}"></i><div><b>${esc(title)}</b><small>${esc(planned)}</small></div>${s.type === 'intervals' && a?.intervals_activity_id && window.RunflowSessionBlocks && looksStructured(w, a) ? `<button type="button" class="sb-blocks-btn" data-blocks="${esc(a.intervals_activity_id)}" data-title="${esc(title)}">Ver bloques</button>` : ''}</div></td>
        <td class="n">${doneRow ? duration : '—'}</td>
        <td class="n">${a && num(a.distance_m) ? `${fmtNum(num(a.distance_m) / 1000, 1)} km` : '—'}</td>
        <td class="n">${a && isRun ? fmtPace(a.avg_pace_sec_per_km) : '—'}</td>
        <td class="n">${a && num(a.avg_hr) ? fmtNum(num(a.avg_hr)) : '—'}</td>
        <td class="n"><b>${doneRow && s.load !== null && s.load !== undefined ? fmtNum(Math.round(s.load)) : '—'}</b>${s.estimated ? '<small title="Carga estimada a partir de la duración registrada">*</small>' : ''}</td>
        <td class="feel">${feel}</td><td>${sessionStatus(data, s)}</td></tr>`;
    }).join('')}</tbody></table>`;
    target.querySelectorAll('[data-blocks]').forEach(button => {
      button.onclick = event => { event.stopPropagation(); window.RunflowSessionBlocks.open({ athleteId: data.athleteId, activityId: button.dataset.blocks, title: button.dataset.title }); };
    });
    target.querySelectorAll('[data-evo-session]').forEach(row => {
      const s = list[Number(row.dataset.evoSession)];
      row.addEventListener('click', () => openSession(s));
      row.addEventListener('keydown', event => { if (event.key === 'Enter') openSession(s); });
    });
  }

  // ---------- Gráficos SVG ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, parent, text) { const node = document.createElementNS(SVGNS, tag); for (const k in attrs) node.setAttribute(k, attrs[k]); if (text !== undefined) node.textContent = text; parent?.appendChild(node); return node; }
  const widthOf = svg => Math.max(200, svg.getBoundingClientRect().width || svg.parentElement?.clientWidth || 600);

  function drawGauge(data) {
    const svg = byId('evoGauge'); if (!svg) return;
    const { score } = readinessInfo(data);
    const r = 42, c = 2 * Math.PI * r;
    el('circle', { cx: 52, cy: 52, r, fill: 'none', stroke: 'rgba(255,255,255,.14)', 'stroke-width': 10 }, svg);
    if (score !== null) el('circle', { cx: 52, cy: 52, r, fill: 'none', stroke: score >= 65 ? '#b9f34d' : score >= 45 ? '#efb36a' : '#e07c74', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-dasharray': `${c * score / 100} ${c}`, transform: 'rotate(-90 52 52)' }, svg);
    el('text', { x: 52, y: 58, 'text-anchor': 'middle', 'font-size': 28, 'font-weight': 900, fill: '#fff' }, svg, score === null ? '—' : String(Math.round(score)));
    el('text', { x: 52, y: 74, 'text-anchor': 'middle', 'font-size': 9, fill: '#cfd8c8', 'font-weight': 700 }, svg, '/ 100');
  }

  function drawWeeksChart(data) {
    const svg = byId('evoWeeksChart'); if (!svg) return;
    const weeks = data.model.weekRows;
    const W = widthOf(svg), H = 200, pl = 34, pr = 34, pt = 10, pb = 24, iw = W - pl - pr, ih = H - pt - pb;
    const maxLoad = Math.max(100, ...weeks.map(w => Math.max(w.plannedLoad, w.doneLoad + (w.walkLoad || 0))));
    const step = maxLoad > 600 ? 200 : maxLoad > 300 ? 100 : 50;
    const max = Math.ceil(maxLoad / step) * step;
    for (let v = 0; v <= max; v += step) { const y = pt + ih - ih * v / max; el('line', { x1: pl, x2: W - pr, y1: y, y2: y, stroke: '#e6e9e3' }, svg); el('text', { x: pl - 6, y: y + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#9aa19a' }, svg, String(v)); }
    svg.replaceChildren();
    const defs = el('defs', {}, svg);
    const pattern = el('pattern', { id: 'evoWalkHatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 6, height: 6, fill: '#8cc4b0' }, pattern);
    el('rect', { width: 3, height: 6, fill: '#5FA58C' }, pattern);
    const bw = iw / weeks.length, b = Math.min(28, bw * .3);
    weeks.forEach((w, i) => {
      const cx = pl + i * bw + bw / 2;
      if (w.start === ui.week) el('rect', { x: pl + i * bw + 2, y: pt, width: bw - 4, height: ih + pb - 4, rx: 8, fill: '#f1f8e3', stroke: '#b9f34d' }, svg);
      const hp = ih * w.plannedLoad / max, hd = ih * w.doneLoad / max;
      el('rect', { x: cx - b - 1.5, y: pt + ih - hp, width: b, height: hp, rx: 4, fill: '#dfe3db' }, svg);
      el('rect', { x: cx + 1.5, y: pt + ih - hd, width: b, height: hd, rx: 4, fill: w.current ? '#d6f59a' : '#b9f34d', stroke: w.current ? '#9ccf3c' : 'none', 'stroke-dasharray': w.current ? '3 2' : '' }, svg);
      if (w.walkLoad) {
        const hw = ih * w.walkLoad / max;
        const seg = el('rect', { x: cx + 1.5, y: pt + ih - hd - hw, width: b, height: hw, rx: 3, fill: 'url(#evoWalkHatch)' }, svg);
        el('title', {}, seg, `Paseos estimados por pasos: +${Math.round(w.walkLoad)}`);
      }
      // Cifra de carga encima de cada barra: planificada en gris, realizada (con paseos) en negro.
      if (w.plannedLoad) el('text', { x: cx - b / 2 - 1.5, y: pt + ih - hp - 3, 'text-anchor': 'middle', 'font-size': 9, fill: '#9aa19a', 'font-weight': 700 }, svg, fmtNum(Math.round(w.plannedLoad)));
      const doneTotal = Math.round(w.doneLoad + (w.walkLoad || 0));
      if (doneTotal) el('text', { x: cx + b / 2 + 1.5, y: pt + ih - ih * doneTotal / max - 3, 'text-anchor': 'middle', 'font-size': 9, fill: '#181d19', 'font-weight': 800 }, svg, fmtNum(doneTotal));
      const t = el('text', { x: cx, y: H - 8, 'text-anchor': 'middle', 'font-size': 10, fill: w.current ? '#181d19' : '#858c86', 'font-weight': w.current ? 800 : 600 }, svg, w.current ? 'Esta sem.' : shortDate(w.start));
      el('title', {}, t, `Semana del ${shortDate(w.start)}: ${Math.round(w.doneLoad)} realizada / ${Math.round(w.plannedLoad)} planificada`);
    });
    const ctl = weeks.map((w, i) => ({ x: pl + i * bw + bw / 2, v: w.ctl })).filter(p => p.v !== null);
    if (ctl.length) {
      const lo = Math.floor(Math.min(...ctl.map(p => p.v)) / 5) * 5 - 5, hi = Math.ceil(Math.max(...ctl.map(p => p.v)) / 5) * 5 + 5;
      const y = v => pt + ih - ih * (v - lo) / (hi - lo);
      el('polyline', { points: ctl.map(p => `${p.x},${y(p.v)}`).join(' '), fill: 'none', stroke: '#181d19', 'stroke-width': 2.2 }, svg);
      ctl.forEach(p => { const c = el('circle', { cx: p.x, cy: y(p.v), r: 3.2, fill: '#fff', stroke: '#181d19', 'stroke-width': 2 }, svg); el('title', {}, c, `Aptitud ${fmtNum(p.v)}`); });
      [lo, (lo + hi) / 2, hi].forEach(v => el('text', { x: W - pr + 6, y: y(v) + 3, 'font-size': 9, fill: '#9aa19a' }, svg, fmtNum(v)));
    }
    // Zonas clicables por semana (encima de todo) para abrir sus sesiones.
    weeks.forEach((w, i) => {
      const hit = el('rect', { x: pl + i * bw, y: 0, width: bw, height: H, fill: 'transparent', class: 'evo-week-hit', tabindex: 0, role: 'button', 'aria-label': `Ver sesiones de la semana del ${shortDate(w.start)}` }, svg);
      el('title', {}, hit, `Semana del ${shortDate(w.start)}: ${Math.round(w.doneLoad)} realizada${w.walkLoad ? ` + ${Math.round(w.walkLoad)} de paseos` : ''} / ${Math.round(w.plannedLoad)} planificada · pulsa para ver sus sesiones`);
      hit.addEventListener('click', () => selectWeek(w.start));
      hit.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectWeek(w.start); } });
    });
  }

  function drawReadiness(data) {
    const svg = byId('evoReadyChart'); if (!svg) return;
    const from = addDays(data.now, -27);
    const byDate = new Map(data.recovery.filter(r => r.metric_date >= from).map(r => [r.metric_date, num(r.readiness_score)]));
    const days = Array.from({ length: 28 }, (_, i) => addDays(from, i));
    const W = widthOf(svg), H = 104, pt = 6, pb = 16, pl = 22, iw = W - pl, ih = H - pt - pb, bw = iw / days.length;
    [[0, 45, '#fbe7e5'], [45, 65, '#fdf0e1'], [65, 80, '#f1f8e3'], [80, 100, '#e4f5c4']].forEach(([a, b, c]) => el('rect', { x: pl, y: pt + ih - ih * b / 100, width: iw, height: ih * (b - a) / 100, fill: c, opacity: .6 }, svg));
    [45, 65, 80].forEach(v => el('text', { x: pl - 4, y: pt + ih - ih * v / 100 + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#9aa19a' }, svg, String(v)));
    days.forEach((d, i) => {
      const v = byDate.get(d);
      if (v === null || v === undefined) return;
      const h = ih * v / 100;
      const rect = el('rect', { x: pl + i * bw + 1.5, y: pt + ih - h, width: Math.max(1, bw - 3), height: h, rx: 2, fill: v >= 80 ? '#7fb52a' : v >= 65 ? '#b9f34d' : v >= 45 ? '#efb36a' : '#e07c74' }, svg);
      el('title', {}, rect, `${shortDate(d)}: ${Math.round(v)}`);
    });
    const last = [...days].reverse().find(d => byDate.get(d) !== null && byDate.get(d) !== undefined);
    el('text', { x: pl, y: H - 3, 'font-size': 9, fill: '#9aa19a' }, svg, shortDate(from));
    el('text', { x: W, y: H - 3, 'text-anchor': 'end', 'font-size': 9, fill: '#181d19', 'font-weight': 800 }, svg, last ? `${last === data.now ? 'Hoy' : shortDate(last)} ${Math.round(byDate.get(last))}` : 'Sin readiness');
  }

  function drawSparks(data) {
    if (!data.recovery.length) return;
    const stats = recoveryStats(data);
    document.querySelectorAll('[data-evo-spark]').forEach(svg => {
      const s = stats[svg.dataset.evoSpark];
      const points = s.series.map((p, i) => ({ i, v: p.v })).filter(p => p.v !== null);
      if (!points.length) return;
      const W = widthOf(svg), H = 34, n = Math.max(1, s.series.length - 1);
      const values = points.map(p => p.v).concat(s.base !== null ? [s.base] : []);
      const range = Math.max(...values) - Math.min(...values) || 1;
      const mn = Math.min(...values) - range * .15, mx = Math.max(...values) + range * .15;
      const y = v => H - 3 - (H - 6) * (v - mn) / (mx - mn), x = i => 2 + i * (W - 6) / n;
      if (s.base !== null) el('line', { x1: 0, x2: W, y1: y(s.base), y2: y(s.base), stroke: '#a8afa8', 'stroke-dasharray': '3 3' }, svg);
      el('polyline', { points: points.map(p => `${x(p.i)},${y(p.v)}`).join(' '), fill: 'none', stroke: '#4d554e', 'stroke-width': 1.8 }, svg);
      const last = points.at(-1);
      el('circle', { cx: x(last.i), cy: y(last.v), r: 3, fill: '#b9f34d', stroke: '#181d19', 'stroke-width': 1.5 }, svg);
    });
  }

  const start = () => { if (!mount()) setTimeout(start, 300); };
  start();
})();
