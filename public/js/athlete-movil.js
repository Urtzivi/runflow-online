/* RunFlow Athlete · experiencia móvil (enero 2027).
 * Capa sobre athlete.js + athlete-nueva-cara.js + athlete-extras.js: no sustituye sus datos ni sus ventanas, las
 * reutiliza (detalle de sesión y actividad, mapa y comparación de recorridos, mensajes, perfil, compartir, Mi año).
 * Navegación: Hoy · Semana · Mi camino · Evolución · Aprender. Actividad, Mensajes y Perfil en la cabecera, a un toque.
 * Se vuelve al diseño anterior desde Perfil o con ?ui=anterior (vuelve con ?ui=movil). Reglas: RunflowMovil. */
(() => {
  'use strict';
  const KEY = 'runflow_ui_movil';
  const M = window.RunflowMovil, I = window.RunflowInsights, Seq = window.RunflowSessionSequence;
  const Lessons = (window.RunflowLessons && (window.RunflowLessons.ALL_LESSONS || window.RunflowLessons.LESSONS)) || [];
  const q = (s, r = document) => r.querySelector(s);
  const qa = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  const comma = (v, d = 1) => String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',');

  // ---------- Interruptor ----------
  // Piloto: el servidor marca <html data-runflow-ui-movil="1"> solo para las cuentas del piloto. Sin esa marca, nadie
  // ve el diseño nuevo (ni con ?ui=movil): el resto de atletas sigue exactamente igual.
  const PILOT = document.documentElement.dataset.runflowUiMovil === '1';
  function readChoice() {
    if (!PILOT) return 'off';
    try {
      const p = new URLSearchParams(location.search).get('ui');
      if (p === 'anterior' || p === 'clasica') localStorage.setItem(KEY, 'off');
      if (p === 'movil' || p === 'nueva') localStorage.removeItem(KEY);
      return localStorage.getItem(KEY) === 'off' ? 'off' : 'on';
    } catch { return 'on'; }
  }
  const choice = readChoice();
  function installSwitch() {
    const profile = q('#profileView .athlete-inner-page') || q('#profileView');
    if (!profile || q('#mvDesignSwitch')) return;
    const on = choice === 'on';
    const card = document.createElement('section');
    card.id = 'mvDesignSwitch'; card.className = 'athlete-section-card';
    card.innerHTML = `<div class="athlete-section-head"><div><span>Aspecto de la app</span><h3>${on ? 'Nueva versión para el móvil' : 'Nueva versión para el móvil (en pruebas)'}</h3></div></div><p class="athlete-subtle">${on ? 'Estamos probando esta versión. Si algo no te funciona, vuelve al diseño anterior: tus datos son los mismos.' : 'Ahora usas el diseño anterior. Puedes probar la nueva versión: Hoy, Semana, Mi camino, Evolución y Aprender. Tus datos son los mismos.'}</p><button type="button" class="athlete-secondary-cta" id="mvDesignToggle">${on ? 'Volver al diseño anterior' : 'Probar la nueva versión'}</button>`;
    profile.appendChild(card);
    q('#mvDesignToggle').addEventListener('click', () => {
      try { if (on) localStorage.setItem(KEY, 'off'); else { localStorage.removeItem(KEY); localStorage.removeItem('runflow_ui'); } } catch {}
      location.replace(location.pathname);
    });
  }
  if (PILOT) installSwitch();
  const classicChosen = (() => { try { return localStorage.getItem('runflow_ui') === 'clasica'; } catch { return false; } })();
  if (choice === 'off' || classicChosen || !M || !I || !Seq) return;

  document.body.classList.add('mv-on');
  document.documentElement.dataset.runflowAthleteUi = 'movil-1';
  const st = () => { try { return state; } catch { return null; } };
  const today = () => { try { return localIso(); } catch { return new Date().toISOString().slice(0, 10); } };
  const monday = () => { try { return isoMonday(); } catch { return M.addDays(today(), -((new Date().getDay() + 6) % 7)); } };
  const toast = (text, type = '') => { try { message(text, type); } catch { console.log(text); } };

  // ---------- Privacidad: datos de otra cuenta fuera ----------
  const cache = { owner: null, week: null, journey: undefined, form: undefined, perf: undefined, evo: undefined, checkin: undefined, wellness: undefined, lessons: null, share: {}, reflections: {}, nextWeek: undefined, errors: {} };
  function resetForOwner(id) {
    if (cache.owner === id) return;
    Object.assign(cache, { owner: id, week: null, journey: undefined, form: undefined, perf: undefined, evo: undefined, checkin: undefined, wellness: undefined, lessons: null, share: {}, reflections: {}, refLoading: false, refFailed: false, nextWeek: undefined, errors: {} });
    try {
      const prev = localStorage.getItem('rf_mv_owner');
      if (prev && prev !== id) Object.keys(localStorage).filter(k => k.startsWith('rf_mv_')).forEach(k => localStorage.removeItem(k));
      localStorage.setItem('rf_mv_owner', id);
    } catch {}
  }
  const lsKey = k => `rf_mv_${k}_${cache.owner || 'x'}`;
  const lsGet = k => { try { return JSON.parse(localStorage.getItem(lsKey(k)) || 'null'); } catch { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(lsKey(k)); else localStorage.setItem(lsKey(k), JSON.stringify(v)); } catch {} };

  async function getJson(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'No se pudo cargar.'), { status: response.status, pending: Boolean(data.details && data.details.pending_migration) });
    return data;
  }
  async function load(key, url, { force = false, ttl = 120000 } = {}) {
    const hit = cache[key];
    if (!force && hit !== undefined && hit && Date.now() - (hit._at || 0) < ttl) return hit;
    try { const data = await getJson(url); data._at = Date.now(); cache[key] = data; delete cache.errors[key]; return data; }
    catch (error) { cache.errors[key] = error; if (hit) return hit; cache[key] = null; return null; }
  }

  // ---------- Iconos ----------
  const P = {
    home: 'M3 10 12 3 21 10V21H15V14H9V21H3Z', calendar: 'M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5M3 10H21M8 3V7M16 3V7',
    route: 'M7 6A2.5 2.5 0 1 1 2 6 2.5 2.5 0 1 1 7 6H17A3 3 0 0 1 17 12H7A3 3 0 0 0 7 18H17A2.5 2.5 0 1 1 22 18 2.5 2.5 0 1 1 17 18',
    trend: 'M3 3V21H21M7 16V13M12 16V7M17 16V10', book: 'M12 6Q8 3 2 5V20Q8 18 12 21Q16 18 22 20V5Q16 3 12 6V21',
    close: 'M6 6 18 18M6 18 18 6', clock: 'M21.5 12A9.5 9.5 0 1 1 2.5 12 9.5 9.5 0 1 1 21.5 12M12 6V12L16 14',
    run: 'M13 5A1.7 1.7 0 1 1 16.4 5 1.7 1.7 0 1 1 13 5M5 12 7 8 12 8 16 13 21 13M12 8 9.5 14 15 16 17 22M10 14 7 19 2 18',
    target: 'M21 12A9 9 0 1 1 12 3M17 12A5 5 0 1 1 12 7M12 12 21 3', bars: 'M4 20V16M10 20V12M16 20V8M22 20V4',
    check: 'M5 12 10 17 20 6', activity: 'M3 12H7L10 4 14 20 17 12H21', chat: 'M4 5H20V16H9L4 20Z', chevron: 'M9 6 15 12 9 18',
    strength: 'M3 10 10 3M14 21 21 14M6 7 17 18M2 7 7 2M17 22 22 17', rest: 'M3 20Q11 20 17 13M5 19C0 7 15 9 21 3Q22 21 5 19Z',
    back: 'M15 6 9 12 15 18', share: 'M4 12V19H20V12M16 6 12 2 8 6M12 2V15',
  };
  const icon = (k, cls = 'mv-svg') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k === 'bars' ? 2.6 : 1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k]}"/></svg>`;
  const face = i => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="16" cy="16" r="13"/><path d="M11 12v1m10-1v1M10 ${21 - i}Q16 ${13 + 3 * i} 22 ${21 - i}"/></svg>`;

  // ---------- Fechas y formatos ----------
  const dayLong = d => new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${String(d).slice(0, 10)}T12:00:00`));
  const dayShort = d => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(`${String(d).slice(0, 10)}T12:00:00`)).replace('.', '');
  const dayFull = d => new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${String(d).slice(0, 10)}T12:00:00`));
  const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
  const minLabel = m => { const v = Math.round(num(m) || 0); return v >= 60 ? `${Math.floor(v / 60)} h${v % 60 ? ` ${v % 60} min` : ''}` : `${v} min`; };
  const paceLabel = s => (num(s) ? `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}` : '—');
  const timeLabel = s => { const t = Math.round(num(s) || 0), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), r = t % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`; };
  const clock = s => `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0')}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
  const greeting = () => { const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'; };

  const athlete = () => st()?.athlete || null;
  const currentWeek = () => cache.week || (athlete()?.week?.week_start === monday() ? athlete().week : null);
  const workoutsOn = (week, day) => (week?.workouts || []).filter(w => String(w.workout_date).slice(0, 10) === day);
  const findWorkout = id => [...(currentWeek()?.workouts || []), ...(athlete()?.week?.workouts || [])].find(w => String(w.id) === String(id)) || null;

  function statusPill(w, reflection) {
    const s = M.sessionStatus(w, { today: today(), reflection });
    const cls = { completed: 'done', partial: 'done', adapted: 'done', changed: 'done', interrupted: 'warn', unconfirmed: 'warn', skipped: 'todo', optional: 'opt', optional_skipped: 'opt', rest_planned: 'rest', pending: 'todo', today: 'todo' }[s] || 'todo';
    const sym = { completed: '✓', partial: '◐', adapted: '↺', changed: '⇄', interrupted: '■', unconfirmed: '?', skipped: '–', optional: '○', optional_skipped: '○', rest_planned: '·', pending: '○', today: '●' }[s] || '';
    return `<span class="mv-pill ${cls}"><span aria-hidden="true">${sym}</span>${esc(M.STATUS_LABEL[s] || s)}</span>`;
  }
  const sessionKey = w => (M.isRestWorkout(w) ? 'rest' : I.classifySession(w));

  // ---------- Estructura: cabecera, barra inferior, vistas nuevas ----------
  const TABS = [['today', 'Hoy', 'home'], ['week', 'Semana', 'calendar'], ['journey', 'Mi camino', 'route'], ['evolution', 'Evolución', 'trend'], ['learn', 'Aprender', 'book']];
  function installShell() {
    if (q('.mv-top')) return;
    const shell = q('main.athlete-v2-shell'); if (!shell) return;
    const top = document.createElement('header');
    top.className = 'mv-top';
    top.innerHTML = `<button type="button" class="mv-logo" data-mv-go="today" aria-label="RunFlow, ir a Hoy"><i></i>RunFlow</button>
      <button type="button" class="mv-iconbtn" data-mv-go="activities" aria-label="Actividad: lo que has hecho">${icon('activity')}</button>
      <button type="button" class="mv-iconbtn" data-mv-go="messages" aria-label="Mensajes con tu entrenador" id="mvMsgBtn">${icon('chat')}<span class="mv-count mv-hide" id="mvMsgCount"></span></button>
      <button type="button" class="mv-avatar" data-mv-go="profile" aria-label="Perfil y ajustes" id="mvAvatar">·</button>`;
    shell.before(top);
    const off = document.createElement('div'); off.className = 'mv-offline mv-hide'; off.id = 'mvOffline'; off.setAttribute('role', 'status');
    off.textContent = 'Sin conexión. Lo que ves puede no estar actualizado; lo que guardes se enviará cuando vuelva la conexión si lo repites.';
    top.after(off);
    const nav = document.createElement('nav'); nav.className = 'mv-nav'; nav.setAttribute('aria-label', 'Navegación principal');
    nav.innerHTML = TABS.map(([id, label, ic]) => `<button type="button" data-mv-go="${id}">${icon(ic)}<span>${label}</span></button>`).join('');
    document.body.appendChild(nav);
    [['journeyView', 'mvJourney'], ['learnView', 'mvLearn']].forEach(([id, host]) => {
      if (q(`#${id}`)) return;
      const section = document.createElement('section'); section.id = id; section.className = 'athlete-v2-view';
      section.innerHTML = `<div id="${host}" class="mv-host mv-page"></div>`;
      shell.insertBefore(section, q('#profileView') || null);
    });
    [['todayView', 'mvToday'], ['weekView', 'mvWeek'], ['evolutionView', 'mvEvolution']].forEach(([id, host]) => {
      const section = q(`#${id}`); if (!section || q(`#${host}`)) return;
      const div = document.createElement('div'); div.id = host; div.className = 'mv-host mv-page'; section.appendChild(div);
    });
    const sync = () => { const c = q('#bottomUnread'); const n = Number(c && !c.classList.contains('hidden') ? c.textContent : 0) || 0; const el = q('#mvMsgCount'); el.textContent = n; el.classList.toggle('mv-hide', !n); q('#mvMsgBtn').setAttribute('aria-label', n ? `Mensajes con tu entrenador: ${n} sin leer` : 'Mensajes con tu entrenador'); };
    const bu = q('#bottomUnread'); if (bu) new MutationObserver(sync).observe(bu, { attributes: true, childList: true, characterData: true, subtree: true });
    sync();
    const online = () => q('#mvOffline').classList.toggle('mv-hide', navigator.onLine !== false);
    window.addEventListener('online', () => { online(); refreshActive(true); });
    window.addEventListener('offline', online); online();
  }
  function markNav(name) {
    qa('[data-mv-go]').forEach(b => { if (b.dataset.mvGo === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }

  // El botón Atrás del sistema: cada vista y cada hoja abierta es un paso del historial.
  let popping = false;
  function go(name, { push = true } = {}) {
    if (typeof switchView !== 'function') return;
    switchView(name);
    if (push && !popping) try { history.pushState({ mv: name }, '', location.pathname + location.search); } catch {}
  }
  window.addEventListener('popstate', event => {
    if (popping) return; // retroceso provocado por la propia app al cerrar una hoja
    const open = [...document.querySelectorAll('.mv-sheet-back:not(.mv-hide)')].pop() || (q('#mvGuide:not(.mv-hide)') ? q('#mvGuide') : null);
    if (open) { if (open.id === 'mvGuide') { askFinishGuide(); try { history.pushState({ mv: 'guide' }, '', location.pathname + location.search); } catch {} } else closeSheet(open, false); return; }
    const legacy = ['#sessionDetail', '#logModal', '#athleteActivityModal', '#ncShareModal'].map(s => q(s)).find(el => el && !el.classList.contains('hidden'));
    if (legacy) { legacy.classList.add('hidden'); return; }
    popping = true; try { go(event.state?.mv || 'today', { push: false }); } finally { popping = false; }
  });

  // ---------- Hojas ----------
  function sheet(id, title, body, { label } = {}) {
    let back = q(`#${id}`);
    if (!back) { back = document.createElement('div'); back.id = id; back.className = 'mv-sheet-back mv-hide'; document.body.appendChild(back); back.addEventListener('click', e => { if (e.target === back) closeSheet(back); }); }
    back.innerHTML = `<div class="mv-sheet" role="dialog" aria-modal="true" aria-labelledby="${id}T"><div class="mv-sheet-head"><div>${label ? `<div class="mv-kicker">${esc(label)}</div>` : ''}<h2 id="${id}T">${esc(title)}</h2></div><button type="button" class="mv-close" data-mv-close aria-label="Cerrar">${icon('close')}</button></div>${body}</div>`;
    back.querySelector('[data-mv-close]').addEventListener('click', () => closeSheet(back));
    if (back.classList.contains('mv-hide')) { back.classList.remove('mv-hide'); try { history.pushState({ mv: st()?.activeView || 'today', sheet: id }, '', location.pathname + location.search); } catch {} }
    back._opener = back._opener || document.activeElement;
    setTimeout(() => back.querySelector('.mv-sheet h2')?.focus?.(), 0);
    back.querySelector('.mv-sheet h2').tabIndex = -1;
    return back;
  }
  function closeSheet(back, viaHistory = true) {
    if (!back || back.classList.contains('mv-hide')) return;
    back.classList.add('mv-hide');
    const opener = back._opener; back._opener = null; try { opener?.focus?.(); } catch {}
    if (viaHistory && history.state?.sheet) { popping = true; try { history.back(); } catch {} setTimeout(() => { popping = false; }, 50); }
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const open = [...document.querySelectorAll('.mv-sheet-back:not(.mv-hide)')].pop(); if (open) closeSheet(open); } });

  // =====================================================================
  // BLOQUE 1 · HOY
  // =====================================================================
  function heroCard(w, index, count) {
    const key = sessionKey(w), info = I.SESSION_INFO[key] || I.SESSION_INFO.other;
    const facts = M.sessionFacts(w);
    const seq = Seq.sessionSequence(w);
    const minutes = Seq.displayMinutes(w).minutes;
    const walkRun = Seq.isWalkRunSequence(seq);
    const s = M.sessionStatus(w, { today: today(), reflection: cache.reflections[w.id] || null });
    const done = ['completed', 'partial', 'adapted', 'changed', 'interrupted', 'skipped'].includes(s);
    const kicker = count > 1 ? `Sesión ${index + 1} de ${count}` : 'Sesión de hoy';
    const meta = [];
    if (facts.start_local) meta.push(`${icon('clock')}${esc(facts.start_local)}`);
    if (minutes) meta.push(`${facts.start_local ? '' : icon('clock')}${minLabel(minutes)}`);
    meta.push(`${icon('bars')}${esc(info.effort)}`);
    const purpose = w.summary || w.session_objective || w.purpose || info.purpose;
    const feel = walkRun ? 'Corriendo deberías poder decir una frase completa.' : (info.feel || '').split('.')[0] + (info.feel ? '.' : '');
    return `<section class="mv-hero" aria-label="${esc(kicker)}: ${esc(w.title)}">
      <div class="mv-row"><div class="mv-kicker">${icon('run')}${esc(kicker)}</div>${statusPill(w, cache.reflections[w.id])}</div>
      <h2>${esc(w.title)}</h2>
      <div class="mv-meta">${meta.map(m => `<span>${m}</span>`).join('')}${facts.optional ? '<span class="mv-pill">Opcional</span>' : ''}</div>
      <p>${esc(String(purpose).slice(0, 220))}</p>
      ${feel && !done ? `<p style="color:#cfe9df;font-size:15px">${esc(feel)}</p>` : ''}
      <div class="mv-btns"><button type="button" class="mv-btn lime" data-mv-session="${esc(w.id)}">Ver entrenamiento</button><button type="button" class="mv-btn ghost" data-mv-log="${esc(w.id)}">${done ? 'Tu valoración' : 'Valorar'}</button></div>
    </section>`;
  }
  function restHero(week) {
    if (!week) return `<section class="mv-hero rest"><div class="mv-kicker">${icon('calendar')}Hoy</div><h2>Semana sin publicar</h2><p>Tu entrenador todavía no ha publicado esta semana. Cuando lo haga, verás aquí tu sesión.</p></section>`;
    return `<section class="mv-hero rest"><div class="mv-kicker">${icon('rest')}Hoy</div><h2>Día de descanso</h2><p>${esc(I.SESSION_INFO.rest.purpose)}</p></section>`;
  }

  function faceCard(week) {
    const saved = cache.checkin?.today?.recovery_score ?? null;
    const chosen = M.contractToFace(saved);
    const yesterday = M.addDays(today(), -1);
    const strengthYesterday = workoutsOn(week, yesterday).some(w => M.isStrengthWorkout(w));
    const todayRun = workoutsOn(week, today()).some(w => !M.isRestWorkout(w) && !M.isStrengthWorkout(w));
    const legsAsk = strengthYesterday && todayRun;
    const legs = cache.wellness?.wellness?.legs ?? null;
    const answer = chosen ? (chosen.recovery_score <= 2 ? 'Si hoy te cuesta, mira las opciones de tu sesión o consúltalo con tu entrenador.' : chosen.recovery_score === 3 ? 'Observa cómo te sientes en los primeros minutos.' : 'Mantén el esfuerzo que tienes previsto.') : '';
    return `<section class="mv-card" aria-labelledby="mvFaceT">
      <h2 id="mvFaceT">¿Cómo te encuentras hoy?</h2>
      <p class="mv-mut">${legsAsk ? 'Piensa en cómo notas las piernas tras la fuerza de ayer.' : 'Es voluntario. Nos ayuda a entender cómo respondes al entrenamiento.'}</p>
      <div class="mv-faces" role="group" aria-label="Cómo te encuentras">${M.FACES.map((f, i) => `<button type="button" data-mv-face="${f.id}" aria-pressed="${chosen && chosen.id === f.id}" aria-label="${f.label}" title="${f.label}">${face(i)}</button>`).join('')}</div>
      <div class="mv-scale-ends"><span>Muy cansado</span><span>Con energía</span></div>
      ${chosen ? `<p role="status"><b>${esc(chosen.label)}.</b> ${esc(answer)}</p>` : ''}
      ${legsAsk ? `<div class="mv-field"><span class="mv-label">¿Cómo notas las piernas? <span class="mv-who">· opcional</span></span><div class="mv-scale s5" role="group" aria-label="Piernas, de frescas a muy cargadas">${M.WELLNESS_QUESTIONS.find(x => x.key === 'legs').labels.map((l, i) => `<button type="button" data-mv-well="legs" data-v="${i + 1}" aria-pressed="${legs === i + 1}" aria-label="${l}">${i + 1}</button>`).join('')}</div><div class="mv-scale-ends"><span>1 frescas</span><span>5 muy cargadas</span></div></div>` : ''}
      ${chosen && chosen.recovery_score <= 2 ? `<button type="button" class="mv-btn pale" data-mv-tired>Ver qué puedo hacer hoy</button>` : ''}
      <button type="button" class="mv-link" data-mv-wellness-more>Completar el chequeo (opcional) ${icon('chevron')}</button>
      ${cache.errors.checkin ? '<p class="mv-mut">No se pudo leer tu chequeo de hoy. Puedes responder igualmente.</p>' : ''}
    </section>`;
  }

  function signalCard() {
    return `<section class="mv-card" aria-labelledby="mvSigT"><div class="mv-row"><h2 id="mvSigT">Cómo llegas</h2><button type="button" class="mv-link" data-mv-why aria-expanded="false">Ver por qué</button></div><div id="mvSignal" class="mv-signal"><p class="mv-mut">Cargando…</p></div></section>`;
  }

  function formPreview() {
    const form = cache.form, perf = st()?.performance || {};
    const thr = form?.has_data ? form.threshold?.estimate?.pace_sec : num((perf.activity_summary || {}).threshold_pace_sec_per_km);
    const ten = form?.has_data ? (form.races || []).find(r => r.key === '10k') : null;
    const hist = (perf.history || []).map(r => num(r.raw_fitness)).filter(v => v !== null).slice(-56);
    if (!thr && !ten && hist.length < 2) {
      return `<button type="button" class="mv-card" data-mv-go="evolution"><div class="mv-row"><h2>Mi forma</h2><span class="mv-link">Ver evolución</span></div><p class="mv-mut">Todavía no hay carreras suficientes para estimar tu forma. Verás aquí tu umbral y tus marcas cuando las haya.</p></button>`;
    }
    return `<button type="button" class="mv-card" data-mv-go="evolution" aria-label="Mi forma: ver evolución"><div class="mv-row"><h2>Mi forma</h2><span class="mv-link">Ver evolución</span></div>
      <div class="mv-row">${thr ? `<div><small class="mv-mut">Umbral</small><div><b style="font-size:24px">${paceLabel(thr)}</b> <small>/km</small></div></div>` : ''}${ten ? `<div><small class="mv-mut">10K estimado</small><div><b style="font-size:24px">${timeLabel(ten.seconds)}</b></div></div>` : ''}${spark(hist, { w: 120, h: 40, mini: true })}</div></button>`;
  }
  function spark(values, { w = 320, h = 84, mini = false, color } = {}) {
    const v = values.filter(x => x !== null);
    if (v.length < 2) return '';
    const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
    const pts = values.map((y, i) => y === null ? null : [4 + (i * (w - 8)) / (values.length - 1), 5 + ((h - 10) * (hi - y)) / span]).filter(Boolean);
    const stroke = color || (mini ? '#077356' : '#c0f66d');
    return `<svg class="mv-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="${mini ? `width:${w}px;height:${h}px` : ''}" aria-hidden="true"><polygon points="4,${h} ${pts.map(p => p.join(',')).join(' ')} ${w - 4},${h}" fill="${stroke}" opacity=".12"/><polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3.5" fill="${stroke}"/></svg>`;
  }

  function goalCard() {
    const j = cache.journey;
    const goals = (athlete()?.goals || []).filter(g => g.goal_date >= today()).sort((a, b) => String(a.goal_date).localeCompare(String(b.goal_date)));
    const goal = j?.main_goal || goals.find(g => ['A', 'Principal'].includes(g.priority_code || g.priority)) || goals[0] || null;
    const s = j?.season, phase = j?.current_phase;
    if (!goal && !s) {
      const objective = athlete()?.profile?.objective;
      return `<button type="button" class="mv-card" data-mv-go="journey"><div class="mv-kicker">${icon('target')}Mi objetivo</div><h2>${esc(objective || 'Sin objetivo definido todavía')}</h2><p class="mv-mut">${objective ? 'No hay una carrera marcada: esta es tu meta de entrenamiento.' : 'Tu entrenador puede fijarlo contigo.'}</p></button>`;
    }
    const pct = s && s.week_index && s.total_weeks ? Math.min(100, Math.round((s.week_index / s.total_weeks) * 100)) : null;
    return `<button type="button" class="mv-card" data-mv-go="journey" aria-label="Mi objetivo: ver Mi camino"><div class="mv-kicker">${icon('target')}Mi objetivo</div>
      <h2>${esc(goal ? goal.name : s.name)}</h2><p class="mv-mut">${esc(phase ? `Fase: ${phase.name}` : s ? s.name : '')}</p>
      ${pct !== null ? `<div class="mv-row"><b>Semana ${s.week_index} de ${s.total_weeks}</b><span class="mv-mut">${esc(goal ? dayShort(goal.goal_date) : dayShort(s.end_date))}</span></div><div class="mv-progress" role="img" aria-label="Semana ${s.week_index} de ${s.total_weeks}"><i style="width:${pct}%"></i></div>` : goal ? `<p class="mv-mut">${esc(dayLong(goal.goal_date))} · faltan ${Math.max(0, Math.round((new Date(`${goal.goal_date}T12:00:00`) - new Date(`${today()}T12:00:00`)) / 86400000))} días</p>` : ''}
      ${j?.next_phase ? `<p class="mv-mut">Siguiente hito: ${esc(j.next_phase.name)} desde el ${esc(dayShort(j.next_phase.start_date))}</p>` : ''}</button>`;
  }

  function weekStrip(week) {
    if (!week) return '';
    const names = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const cells = names.map((n, i) => {
      const d = M.addDays(week.week_start, i);
      const list = workoutsOn(week, d).filter(w => !M.isRestWorkout(w));
      const sts = list.map(w => M.sessionStatus(w, { today: today(), reflection: cache.reflections[w.id] || null }));
      const cls = !list.length ? 'rest' : sts.every(s => ['completed', 'partial', 'adapted', 'changed', 'interrupted'].includes(s)) ? 'done' : sts.includes('unconfirmed') ? 'unk' : sts.every(s => s.startsWith('optional')) ? 'opt' : 'todo';
      const sym = { rest: '·', done: '✓', unk: '?', opt: '', todo: '' }[cls];
      const label = `${dayLong(d)}: ${list.length ? list.map((w, k) => `${w.title}, ${M.STATUS_LABEL[sts[k]]}`).join('; ') : 'sin sesión'}`;
      return `<button type="button" class="mv-day ${d === today() ? 'today' : ''}" ${list[0] ? `data-mv-session="${esc(list[0].id)}"` : 'data-mv-go="week"'} aria-label="${esc(label)}"><small>${n}</small><b>${new Date(`${d}T12:00:00`).getDate()}</b><span class="mv-dot ${cls}" aria-hidden="true">${sym}${list.length > 1 ? `<small>${list.length}</small>` : ''}</span></button>`;
    }).join('');
    return `<section class="mv-card"><div class="mv-row"><h2>Tu semana</h2><button type="button" class="mv-link" data-mv-go="week">Ver semana</button></div><div class="mv-days">${cells}</div>
      <div class="mv-legend"><span>✓ hecha</span><span>○ pendiente</span><span>? por confirmar</span><span>· descanso</span></div></section>`;
  }

  function lastActivityCard() {
    const acts = st()?.activities || [];
    const last = acts[0];
    const week = currentWeek();
    const valued = (week?.workouts || []).filter(w => w.manual_log).sort((a, b) => String(b.workout_date).localeCompare(String(a.workout_date)))[0];
    if (!last && !valued) return '';
    const source = a => (/manual/i.test(String(a.source || a.raw_summary?.source || '')) ? 'registro manual' : /GARMIN|COROS|SUUNTO|POLAR|STRAVA|WAHOO/i.test(String(a.raw_summary?.source || a.source || '')) ? `reloj (${String(a.raw_summary?.source || a.source).toLowerCase().replace(/_/g, ' ')})` : 'sincronizada desde Intervals');
    const linked = last && (week?.workouts || []).some(w => (w.activities || []).some(x => String(x.intervals_activity_id || x.id) === String(last.intervals_activity_id)));
    return `<section class="mv-card"><h3>Lo último</h3><div class="mv-list">
      ${last ? `<button type="button" class="mv-li" data-mv-activity="${esc(last.intervals_activity_id)}"><span><b>${esc(last.name || 'Actividad')}</b><br><span class="mv-mut">Última actividad registrada · ${esc(dayFull(last.activity_date))} · ${esc(source(last))}${linked ? ' · vinculada a tu plan' : ' · sin vincular a una sesión'}</span></span>${icon('chevron')}</button>` : ''}
      ${valued ? `<button type="button" class="mv-li" data-mv-log="${esc(valued.id)}"><span><b>${esc(valued.title)}</b><br><span class="mv-mut">Último entrenamiento valorado · ${esc(dayFull(valued.workout_date))}</span></span>${icon('chevron')}</button>` : ''}
    </div></section>`;
  }

  function lessonCard(todayList) {
    const main = todayList.find(w => !M.isRestWorkout(w)) || null;
    const list = M.lessonsForSession(Lessons, main);
    const progress = lessonProgress();
    const lesson = list.find(l => progress[l.id]?.status !== 'done') || list[0];
    if (!lesson) return '';
    return `<button type="button" class="mv-card" data-mv-lesson="${lesson.id}"><div class="mv-kicker">${icon('book')}Aprender</div><h3>${esc(lesson.title)}</h3><small class="mv-mut">${progress[lesson.id]?.status === 'done' ? 'Repasar la lección' : `Lectura de ${lesson.minutes} min`}</small></button>`;
  }

  function guideBanner() {
    const g = lsGet('guide');
    if (!g || g.state?.status === 'finished') return '';
    const w = findWorkout(g.workoutId);
    return `<section class="mv-note" role="status"><b>Tienes una guía en marcha</b><span>${esc(w ? w.title : 'Sesión')}: la guía sigue donde la dejaste.</span><button type="button" class="mv-btn" data-mv-guide-resume>Volver a la guía</button></section>`;
  }

  let todayTicket = 0;
  function paintAvatar(a) {
    const av = q('#mvAvatar'); if (av) av.textContent = (String(a?.display_name || 'A').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('') || 'A').toUpperCase();
  }
  async function renderToday() {
    const host = q('#mvToday'); const a = athlete(); if (!host || !a) return;
    resetForOwner(a.id);
    paintAvatar(a);
    const ticket = ++todayTicket;
    const paint = () => {
      if (ticket !== todayTicket) return;
      const week = currentWeek();
      const list = workoutsOn(week, today()).filter(w => !M.isRestWorkout(w));
      const name = String(a.display_name || '').split(/\s+/)[0];
      const unread = Number(q('#mvMsgCount')?.textContent || 0);
      host.innerHTML = `<div class="mv-intro"><h1>${esc(greeting())}${name ? `, ${esc(name)}` : ''}</h1><p>${esc(cap(new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())))}</p></div>
        ${guideBanner()}
        ${list.length ? list.map((w, i) => heroCard(w, i, list.length)).join('') : restHero(week)}
        ${unread ? `<button type="button" class="mv-note" data-mv-go="messages" style="border:0;text-align:left;font:inherit;cursor:pointer"><b>${unread === 1 ? 'Tienes un mensaje' : `Tienes ${unread} mensajes`} de tu entrenador</b><span>Tócalo para leerlo y responder.</span></button>` : ''}
        ${faceCard(week)}
        ${signalCard()}
        ${formPreview()}
        ${goalCard()}
        ${weekStrip(week)}
        ${lastActivityCard()}
        ${lessonCard(list)}`;
      paintSignal();
      markNav('today');
    };
    paint();
    await Promise.all([
      load('journey', '/api/athlete/journey', { ttl: 600000 }),
      load('form', '/api/athlete/form', { ttl: 300000 }),
      load('checkin', '/api/v2/athlete/daily-checkin', { ttl: 60000 }),
      load('wellness', `/api/athlete/wellness?date=${today()}`, { ttl: 60000 }),
      loadLessonProgress(),
    ]);
    paint();
  }

  // Señal del día: la pinta athlete-extras.js (misma lógica y datos) dentro de nuestra tarjeta; el porqué, al tocar.
  window.addEventListener('runflow:nc-today', e => { if (e.detail?.host?.id === 'ncToday') e.stopImmediatePropagation(); }, true);
  function paintSignal() {
    const host = q('#mvSignal'); if (!host) return;
    host.innerHTML = '';
    document.dispatchEvent(new CustomEvent('runflow:nc-today', { detail: { host, today: null } }));
    setTimeout(() => { if (host.isConnected && !host.children.length) host.innerHTML = '<p class="mv-mut">Sin datos de sueño ni pulso en reposo todavía. Tu chequeo de la mañana también cuenta.</p>'; }, 4000);
  }

  // =====================================================================
  // BLOQUE 2 · ANTES DE SALIR
  // =====================================================================
  function stepsSummary(w) {
    const seq = Seq.sessionSequence(w);
    const plan = I.sessionPlan(w, athlete()?.zones);
    const blocks = Seq.realBlocks(w);
    const rows = [];
    blocks.forEach((b, i) => {
      const steps = seq.steps.filter(s => s.block === i);
      if (b.type === 'central' && steps.length) {
        const work = steps.find(s => s.role === 'work'), rec = steps.find(s => s.role === 'recovery');
        const fmt = m => (m >= 1 ? `${comma(m, 2).replace(/,0+$/, '')} min` : `${Math.round(m * 60)} s`);
        rows.push([`${work.reps} ${work.reps === 1 ? 'vez' : 'veces'}`, `${fmt(work.minutes)} ${work.gesture === 'walk' ? 'andando' : 'de carrera'}${rec ? ` y ${fmt(rec.minutes)} ${rec.gesture === 'walk' ? 'andando' : 'de trote'}` : ''}`, [b.target, rec ? `pausa: ${b.recovery_target || ''}` : '', rec ? 'Incluye la pausa después de la última repetición.' : ''].filter(Boolean).join(' · ')]);
      } else if (steps.length) {
        const s = steps[0];
        const total = steps.reduce((x, y) => x + y.minutes, 0);
        const label = s.role === 'warmup' ? (s.gesture === 'walk' ? 'Camina para empezar' : 'Calentamiento') : s.role === 'cooldown' ? (s.gesture === 'walk' ? 'Termina caminando' : 'Vuelta a la calma') : s.role === 'activation' ? `${s.reps} progresivos` : (s.gesture === 'walk' ? 'Caminar' : 'Bloque principal');
        rows.push([`${comma(total, 1).replace(/,0$/, '')} min`, label, b.target || '']);
      } else if (String(b.work_unit || '').toLowerCase() === 'km') {
        rows.push([`${comma(num(b.work_value) || 0, 1)} km`, b.name || 'Bloque por distancia', `${b.target || ''} · la duración depende de tu ritmo`]);
      }
    });
    return { seq, plan, rows };
  }

  function segmentsBar(plan) {
    if (!plan.segments.length) return '';
    return `<div class="mv-segments" aria-hidden="true">${plan.segments.map(s => `<i class="${s.gesture === 'walk' ? 'walk' : 'run'} ${s.zone >= 3 && s.gesture !== 'walk' ? `z${Math.min(5, s.zone)}` : ''}" style="flex:${Math.max(0.4, s.minutes)}"></i>`).join('')}</div>`;
  }

  function alternativesHtml(w, facts) {
    const alt = facts.alternatives || [];
    const rows = alt.length
      ? alt.map(a => `<div><b>${esc(a.label || `Plan ${a.key}`)}</b><small>${esc(a.text || a.instruction || '')}</small></div>`).join('')
      : '<p class="mv-mut">Tu entrenador no ha dejado otra versión de esta sesión. RunFlow no inventa una por su cuenta.</p>';
    return `<details class="mv-details"><summary>¿Y si hoy me cuesta?</summary><div class="mv-steps">${alt.length ? `<div><b>Plan A</b><small>Si las sensaciones son las previstas, sigue la sesión tal cual.</small></div>${rows}` : rows}
      <div><b>Interrumpir</b><small>Si aparece dolor o una señal de alarma, para. No tienes que completar minutos. Cuéntaselo a tu entrenador.</small></div></div>
      <button type="button" class="mv-btn pale" data-mv-msg="${esc(w.id)}">Consultar a mi entrenador</button>
      <p class="mv-mut mv-small">Cambiar cómo te encuentras no cambia tu calendario: solo tu entrenador publica cambios.</p></details>`;
  }

  function openSession(id) {
    const w = findWorkout(id); if (!w) return;
    const key = sessionKey(w), info = I.SESSION_INFO[key] || I.SESSION_INFO.other;
    const facts = M.sessionFacts(w);
    const { seq, plan, rows } = stepsSummary(w);
    const walkRun = Seq.isWalkRunSequence(seq);
    const minutes = Seq.displayMinutes(w).minutes;
    const s = M.sessionStatus(w, { today: today(), reflection: cache.reflections[w.id] || null });
    const canGuide = !M.isStrengthWorkout(w) && !M.isRestWorkout(w) && M.guideSteps(w).length > 0 && String(w.workout_date).slice(0, 10) >= M.addDays(today(), -1);
    const head = [minutes ? minLabel(minutes) : null, seq.known && seq.walk > 0 ? `${comma(seq.run, 1).replace(/,0$/, '')} corriendo y ${comma(seq.walk, 1).replace(/,0$/, '')} andando` : null, num(w.planned_distance_km) ? `${comma(num(w.planned_distance_km))} km aprox.` : null].filter(Boolean).join(' · ');
    const rpe = facts.rpe_target ?? info.rpe;
    const coachText = [w.summary, w.session_objective, w.purpose].filter(Boolean)[0];
    const body = `
      <div class="mv-row"><span class="mv-mut">${esc(cap(dayLong(w.workout_date)))}${facts.start_local ? ` · ${esc(facts.start_local)}` : ''}</span>${statusPill(w, cache.reflections[w.id])}</div>
      ${head ? `<div style="display:flex;gap:8px;align-items:center">${icon('clock')}<span>${esc(head)}</span></div>` : ''}
      ${segmentsBar(plan)}${plan.segments.length && seq.walk > 0 ? '<small class="mv-mut">Los tramos altos son carrera y los bajos, andando.</small>' : ''}
      ${rows.length ? `<div class="mv-steps">${rows.map(([a, b, c]) => `<div><b>${esc(a)}</b><span><b>${esc(b)}</b>${c ? `<small>${esc(c)}</small>` : ''}</span></div>`).join('')}</div>` : M.isStrengthWorkout(w) ? '<p class="mv-mut">Los ejercicios están en el detalle completo.</p>' : `<p>${esc(w.structured_description || w.summary || 'Sigue las indicaciones de tu entrenador.')}</p>`}
      <div class="mv-note"><b>Tu referencia de hoy</b><span>${esc(coachText || info.purpose)}</span>${walkRun ? '<span>Corriendo deberías poder decir una frase completa. El último tramo debería sentirse tan cómodo como el primero.</span>' : info.feel ? `<span>${esc(info.feel)}</span>` : ''}${rpe ? `<span>Esfuerzo previsto: ${Array.isArray(rpe) ? `${rpe[0]}–${rpe[1]}` : esc(rpe)} sobre 10.</span>` : ''}</div>
      ${facts.guided_class === 'guided' ? `<p class="mv-mut">Clase reservada${facts.start_local ? ` a las ${esc(facts.start_local)}` : ''}${minutes ? `, ${minLabel(minutes)}` : ''}. Si no vas, cuéntalo al valorar: quedará por confirmar hasta entonces.</p>` : ''}
      ${!M.isRestWorkout(w) ? alternativesHtml(w, facts) : ''}
      <div class="mv-btns">${canGuide ? `<button type="button" class="mv-btn" data-mv-guide="${esc(w.id)}">Iniciar guía</button>` : ''}<button type="button" class="mv-btn ${canGuide ? 'pale' : ''}" data-mv-log="${esc(w.id)}">${['completed', 'partial', 'adapted', 'skipped', 'changed', 'interrupted'].includes(s) ? 'Ver o editar valoración' : 'Ya he entrenado'}</button></div>
      ${canGuide ? '<p class="mv-mut mv-small">La guía en el teléfono es opcional. Si entrenas con el reloj, no hace falta: valora al terminar.</p>' : ''}
      <button type="button" class="mv-link" data-mv-legacy-session="${esc(w.id)}">Detalle completo, cambiar día y más acciones ${icon('chevron')}</button>`;
    sheet('mvSessionSheet', w.title, body, { label: info.label });
  }

  // =====================================================================
  // BLOQUE 2 · DURANTE (guía en el teléfono)
  // =====================================================================
  let guideTimer = null, wakeLock = null, lastStepIndex = -1;
  function guideSave(g) { lsSet('guide', g); }
  function startGuide(id) {
    const w = findWorkout(id); if (!w) return;
    const existing = lsGet('guide');
    if (existing && existing.workoutId === String(id) && existing.state?.status !== 'finished') return showGuide();
    const steps = M.guideSteps(w);
    guideSave({ workoutId: String(id), title: w.title, state: M.guideStart(steps, Date.now()) });
    // La guía ocupa la entrada del historial de la hoja de sesión: «atrás» no cierra la guía por error.
    const sessionSheet = q('#mvSessionSheet');
    const reuse = Boolean(sessionSheet && !sessionSheet.classList.contains('mv-hide') && history.state?.sheet);
    closeSheet(sessionSheet, false);
    showGuide({ replace: reuse });
  }
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener?.('release', () => { wakeLock = null; }); }
      if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch { wakeLock = null; }
  }
  function showGuide({ replace = false } = {}) {
    let el = q('#mvGuide');
    if (!el) { el = document.createElement('div'); el.id = 'mvGuide'; el.className = 'mv-guide mv-hide'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Sesión guiada'); document.body.appendChild(el); }
    if (el.classList.contains('mv-hide')) { el.classList.remove('mv-hide'); try { history[replace ? 'replaceState' : 'pushState']({ mv: st()?.activeView || 'today', guide: true }, '', location.pathname + location.search); } catch {} }
    keepAwake(true);
    drawGuide();
    if (!guideTimer) guideTimer = setInterval(drawGuide, 250);
  }
  function hideGuide() {
    const el = q('#mvGuide'); if (el) el.classList.add('mv-hide');
    clearInterval(guideTimer); guideTimer = null; keepAwake(false);
    renderToday();
  }
  function drawGuide() {
    const g = lsGet('guide'); const el = q('#mvGuide');
    if (!g || !el) return hideGuide();
    const view = M.guideView(g.state, Date.now());
    if (JSON.stringify(view.state) !== JSON.stringify(g.state)) guideSave({ ...g, state: view.state });
    if (el.dataset.mode === 'confirm') return;
    if (view.finished) { el.dataset.mode = 'done'; el.innerHTML = `<div class="mv-row"><h2 style="margin:0">Sesión guiada</h2></div><div class="mv-guide-body"><div class="mv-guide-step">¡Sesión terminada!</div><p class="mv-mut">Has completado los ${minLabel(Math.round(view.elapsed_total / 60))} de la guía.</p></div><div class="mv-guide-actions"><button type="button" class="mv-btn lime" data-mv-guide-finish="log">Valorar la sesión</button><button type="button" class="mv-btn text" style="color:#fff" data-mv-guide-finish="close">Cerrar sin valorar ahora</button></div>`; clearInterval(guideTimer); guideTimer = null; keepAwake(false); return; }
    const step = view.step;
    if (step && lastStepIndex !== view.state.index) { if (lastStepIndex >= 0) try { navigator.vibrate?.([180, 80, 180]); } catch {} lastStepIndex = view.state.index; }
    const label = step.rep ? `Repetición ${step.rep} de ${step.reps}` : step.role === 'warmup' ? 'Calentamiento' : step.role === 'cooldown' ? 'Último tramo' : 'Tramo';
    const pct = view.planned_total ? Math.min(100, (view.elapsed_total / view.planned_total) * 100) : 0;
    const next = view.next ? `Después, ${view.next.label.toLowerCase()} · ${view.next.sec !== null ? clock(view.next.sec) : `${comma(view.next.distance_km || 0)} km`}` : 'Es el último tramo.';
    el.dataset.mode = 'run';
    el.innerHTML = `<div class="mv-row"><h2 style="margin:0;font-size:20px">${esc(g.title || 'Sesión guiada')}</h2><button type="button" class="mv-close" data-mv-guide-stop aria-label="Terminar o salir de la guía">${icon('close')}</button></div>
      <div class="mv-guide-body">
        <div class="mv-mut">${esc(label)}</div>
        <div class="mv-guide-step ${step.gesture === 'walk' ? 'walk' : ''}" aria-live="polite">${esc(step.label)}</div>
        ${step.target && !/^(caminar|andar|andando)$/i.test(step.target) ? `<div class="mv-mut">${esc(step.target)}</div>` : ''}
        ${view.manual ? `<div class="mv-clock" style="font-size:56px">${comma(step.distance_km || 0)} km</div><p class="mv-mut">Este tramo va por distancia y el teléfono no la mide aquí. Pulsa «Tramo hecho» al terminarlo.</p>` : `<div class="mv-clock" role="timer" aria-label="Quedan ${view.remaining} segundos">${clock(view.remaining)}</div>`}
        <div class="mv-track" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></div>
        <p class="mv-mut">${esc(next)}</p>
        ${view.paused ? '<p class="mv-pill">En pausa</p>' : ''}
      </div>
      <div class="mv-guide-actions">
        ${view.manual ? '<button type="button" class="mv-btn lime" data-mv-guide-next>Tramo hecho</button>' : ''}
        <div class="mv-btns"><button type="button" class="mv-btn ${view.manual ? 'ghost' : 'lime'}" data-mv-guide-pause>${view.paused ? '▶ Reanudar' : 'Ⅱ Pausar'}</button><button type="button" class="mv-btn ghost" data-mv-guide-stop>Terminar</button></div>
        <p class="mv-mut mv-small" style="text-align:center;margin:0">${wakeLock ? 'La pantalla se mantiene encendida.' : 'Mantén la pantalla encendida: con la pantalla bloqueada el teléfono puede no avisarte.'} Si sales, la guía sigue en su punto.</p>
      </div>`;
  }
  function askFinishGuide() {
    const g = lsGet('guide'); const el = q('#mvGuide'); if (!g || !el) return;
    const view = M.guideView(g.state, Date.now());
    el.dataset.mode = 'confirm';
    el.innerHTML = `<div class="mv-row"><h2 style="margin:0">¿Terminar la sesión?</h2></div><div class="mv-guide-body"><p class="mv-mut">Llevas ${clock(view.elapsed_total)}${view.planned_total ? ` de ${minLabel(Math.round(view.planned_total / 60))}` : ''}. Puedes seguir con la guía, terminar y valorar lo que has hecho, o salir sin registrar nada.</p></div>
      <div class="mv-guide-actions"><button type="button" class="mv-btn lime" data-mv-guide-back>Volver a la sesión</button><button type="button" class="mv-btn ghost" data-mv-guide-finish="log">Terminar y valorar</button><button type="button" class="mv-btn text" style="color:#fff" data-mv-guide-finish="discard">Salir sin registrar</button></div>`;
  }
  function guideAction(kind) {
    const g = lsGet('guide'); if (!g) return hideGuide();
    const now = Date.now();
    if (kind === 'pause') g.state = g.state.status === 'paused' ? M.guideResume(g.state, now) : M.guidePause(g.state, now);
    if (kind === 'next') g.state = M.guideNextManual(g.state, now);
    if (kind === 'stop') { if (g.state.status === 'running') g.state = M.guidePause(g.state, now); guideSave(g); return askFinishGuide(); }
    if (kind === 'back') { q('#mvGuide').dataset.mode = ''; if (g.state.status === 'paused') g.state = M.guideResume(g.state, now); }
    guideSave(g); drawGuide();
  }
  function finishGuide(mode) {
    const g = lsGet('guide'); const el = q('#mvGuide'); if (el) el.dataset.mode = '';
    const mins = g ? M.guideMinutes(g.state, Date.now()) : null;
    const total = g ? Math.round(M.guideView(g.state, Date.now()).planned_total / 60) : null;
    lsSet('guide', null);
    if (history.state?.guide) { popping = true; try { history.back(); } catch {} setTimeout(() => { popping = false; }, 50); }
    hideGuide();
    if (mode === 'log' && g) openLog(g.workoutId, { suggestedMinutes: mins, suggestedStatus: total && mins < total ? 'partial' : 'completed' });
    if (mode === 'discard') toast('Has salido de la guía sin registrar nada.');
  }

  // =====================================================================
  // BLOQUE 2 · DESPUÉS (valoración)
  // =====================================================================
  let logDraft = null;
  async function openLog(id, { suggestedMinutes = null, suggestedStatus = null, activityId = null } = {}) {
    const w = id ? findWorkout(id) : null;
    if (!w && !activityId) return;
    const log = w?.manual_log || null;
    let reflection = null, reflectionPending = false, reflectionReadFailed = false;
    if (w) {
      try { reflection = (await getJson(`/api/athlete/session-reflection?workout_id=${encodeURIComponent(w.id)}`)).reflection; cache.reflections[w.id] = reflection; }
      // Una lectura fallida NO es «no hay datos»: solo se enviará lo que el atleta cambie y el servidor conserva el resto.
      catch (error) { reflectionPending = Boolean(error.pending); reflectionReadFailed = !error.pending; }
    }
    const facts = w ? M.sessionFacts(w) : { alternatives: [] };
    const linked = (w?.activities || []);
    const sameDay = (st()?.activities || []).filter(a => w && String(a.activity_date).slice(0, 10) === String(w.workout_date).slice(0, 10) && !linked.some(l => String(l.intervals_activity_id || l.id) === String(a.intervals_activity_id)));
    logDraft = {
      workoutId: w?.id || null, activityId: activityId || null,
      status: log?.status || suggestedStatus || null,
      minutes: log?.actual_duration_min ?? suggestedMinutes ?? (linked[0]?.duration_sec ? Math.round(linked[0].duration_sec / 60) : null),
      rpe: log?.rpe ?? null, feeling: log?.feeling ?? null,
      painAsked: log ? (log.pain === null || log.pain === undefined ? null : log.pain > 0 ? 'yes' : 'no') : null,
      pain: log?.pain ?? null, painArea: log?.pain_area || '', comment: log?.comment || '',
      legs: reflection?.legs_load ?? null, focus: reflection?.strength_focus || [], variant: reflection?.plan_variant || null,
      plannedReps: reflection?.planned_reps ?? centralReps(w), doneReps: reflection?.done_reps ?? null,
      privateNote: reflection?.private_note || '', hadReflection: Boolean(reflection), reflectionPending, reflectionReadFailed,
      pickActivity: sameDay.length && !linked.length ? '' : null, sameDay, linked, facts, isEdit: Boolean(log),
      planned: w ? Seq.displayMinutes(w).minutes : null, strength: w ? M.isStrengthWorkout(w) : false,
    };
    logDraft.initial = M.draftSnapshot(logDraft);
    drawLog(w);
  }
  // Valores editables de la hoja: lo que no cambie respecto a lo que se abrió no se envía (el servidor lo conserva).
  // Parte ampliada pendiente de guardar (p. ej. sin conexión): se conserva por atleta y se reintenta sin duplicar.
  async function retryPendingExtended({ silent = false } = {}) {
    const p = lsGet('pending_ext'); if (!p || !p.workout_id) return null;
    try {
      const r = await getJson('/api/athlete/session-reflection', { method: 'POST', body: JSON.stringify(p) });
      cache.reflections[p.workout_id] = r.reflection; lsSet('pending_ext', null);
      if (!silent) toast('Parte ampliada guardada.', 'success');
      return r.reflection;
    } catch (error) { if (!silent) toast(error.pending ? 'Sigue pendiente: falta activar la base de datos nueva.' : `Todavía no se ha podido guardar: ${error.message}`, 'error'); return null; }
  }
  const centralReps = w => { const b = w ? Seq.realBlocks(w).find(x => x.type === 'central') : null; return b ? Math.round(num(b.repetitions) || 1) : null; };
  function scaleButtons(field, from, to, value, labels) {
    const n = to - from + 1;
    return `<div class="mv-scale ${n === 5 ? 's5' : n === 10 ? 's10' : 's11'}" role="group">${Array.from({ length: n }, (_, i) => from + i).map(v => `<button type="button" data-mv-f="${field}" data-v="${v}" aria-pressed="${value === v}" aria-label="${labels ? esc(labels[v - from]) : v}">${v}</button>`).join('')}</div>`;
  }
  function drawLog(w) {
    const d = logDraft; if (!d) return;
    const statusOpts = [['completed', 'Completa'], ['partial', 'Parcial'], ['skipped', 'No realizada']];
    const legsLabels = ['1 · mínima', '2', '3', '4', '5 · máxima'];
    const FOCUS = [['sentadilla', 'Sentadilla'], ['bisagra', 'Bisagra de cadera'], ['saltos', 'Saltos'], ['cargas_pesadas', 'Cargas pesadas'], ['circuito', 'Circuito'], ['cerca_del_fallo', 'Cerca del fallo'], ['tren_superior', 'Tren superior'], ['core', 'Core']];
    const FEEL = [['muy_bien', 'Muy buenas'], ['bien', 'Buenas'], ['normal', 'Normales'], ['mal', 'Malas']];
    const skipped = d.status === 'skipped';
    const authorized = (d.facts.alternatives || []).map(a => String(a.key || '').toUpperCase()).filter(k => ['B', 'C'].includes(k));
    const body = `
      ${d.isEdit ? '<p class="mv-mut">Estás editando tu valoración. Lo que no cambies se conserva.</p>' : ''}
      ${d.linked.length ? `<p class="mv-mut">Vinculada a: ${d.linked.map(a => `${esc(a.name || 'actividad')} (${esc(dayShort(a.activity_date || w.workout_date))})`).join(', ')}.</p>` : ''}
      ${d.pickActivity !== null ? `<div class="mv-field"><span class="mv-label">¿Con qué actividad del reloj la hiciste?</span><div class="mv-chips">${d.sameDay.map(a => `<button type="button" class="mv-chip" data-mv-f="pick" data-v="${esc(a.intervals_activity_id)}" aria-pressed="${d.pickActivity === a.intervals_activity_id}">${esc(a.name || 'Actividad')} · ${minLabel(Math.round((a.duration_sec || 0) / 60))}</button>`).join('')}<button type="button" class="mv-chip" data-mv-f="pick" data-v="" aria-pressed="${d.pickActivity === ''}">Ninguna de estas</button></div></div>` : ''}
      ${d.reflectionReadFailed ? '<div class="mv-note warn"><span>No hemos podido leer tu valoración ampliada anterior. Lo que no cambies ahora se conserva tal como estaba.</span></div>' : ''}
      <div class="mv-field"><span class="mv-label" id="mvLogStatusL">¿Cómo te ha ido?</span><div class="mv-chips" role="group" aria-labelledby="mvLogStatusL">${statusOpts.map(([v, l]) => `<button type="button" class="mv-chip" data-mv-f="status" data-v="${v}" aria-pressed="${d.status === v}">${l}</button>`).join('')}</div></div>
      ${!skipped ? `
      <div class="mv-field"><label for="mvLogMin">Tiempo realizado (min)</label><div class="mv-stepper"><button type="button" data-mv-step="-5" aria-label="Cinco minutos menos">−</button><input id="mvLogMin" class="mv-input" type="number" inputmode="numeric" min="0" max="600" value="${d.minutes ?? ''}" placeholder="${d.planned ? `Previsto: ${Math.round(d.planned)}` : 'Minutos'}"><button type="button" data-mv-step="5" aria-label="Cinco minutos más">+</button></div>${d.planned && d.minutes === null ? `<button type="button" class="mv-link" data-mv-f="useplanned" data-v="${Math.round(d.planned)}">Usar los ${Math.round(d.planned)} min previstos</button>` : ''}</div>
      <div class="mv-field"><span class="mv-label">Esfuerzo de la sesión, del 1 al 10</span>${scaleButtons('rpe', 1, 10, d.rpe)}<div class="mv-scale-ends"><span>1 muy fácil</span><span>10 máximo</span></div></div>
      <div class="mv-field"><span class="mv-label">Exigencia de piernas <span class="mv-who">· ${d.strength ? 'importante tras la fuerza' : 'opcional'}</span></span>${scaleButtons('legs', 1, 5, d.legs, legsLabels)}<div class="mv-scale-ends"><span>1 mínima</span><span>5 máxima</span></div>${d.reflectionPending ? '<p class="mv-mut mv-small">Todavía no se puede guardar: falta activar la base de datos nueva.</p>' : ''}</div>
      ${d.strength ? `<div class="mv-field"><span class="mv-label">¿Qué has trabajado? <span class="mv-who">· opcional</span></span><div class="mv-chips">${FOCUS.map(([v, l]) => `<button type="button" class="mv-chip" data-mv-f="focus" data-v="${v}" aria-pressed="${d.focus.includes(v)}">${l}</button>`).join('')}</div></div>` : ''}
      ${authorized.length ? `<div class="mv-field"><span class="mv-label">¿Qué plan seguiste?</span><div class="mv-chips">${['A', ...authorized, 'stop'].map(v => `<button type="button" class="mv-chip" data-mv-f="variant" data-v="${v}" aria-pressed="${d.variant === v}">${v === 'stop' ? 'Interrumpí' : `Plan ${v}`}</button>`).join('')}</div>${d.plannedReps ? `<label for="mvLogReps" class="mv-mut">Repeticiones hechas de ${d.plannedReps}</label><input id="mvLogReps" class="mv-input" type="number" inputmode="numeric" min="0" max="${d.plannedReps}" value="${d.doneReps ?? ''}">` : ''}</div>` : ''}
      <div class="mv-field"><span class="mv-label">Sensaciones <span class="mv-who">· opcional</span></span><div class="mv-chips">${FEEL.map(([v, l]) => `<button type="button" class="mv-chip" data-mv-f="feeling" data-v="${v}" aria-pressed="${d.feeling === v}">${l}</button>`).join('')}</div></div>
      <div class="mv-field"><span class="mv-label">¿Has notado algún dolor?</span><div class="mv-chips"><button type="button" class="mv-chip" data-mv-f="painAsked" data-v="no" aria-pressed="${d.painAsked === 'no'}">No</button><button type="button" class="mv-chip" data-mv-f="painAsked" data-v="yes" aria-pressed="${d.painAsked === 'yes'}">Sí</button></div>
        ${d.painAsked === 'yes' ? `${scaleButtons('pain', 1, 10, d.pain)}<div class="mv-scale-ends"><span>1 leve</span><span>10 insoportable</span></div><label for="mvLogArea" class="mv-mut">¿Dónde?</label><input id="mvLogArea" class="mv-input" type="text" maxlength="180" value="${esc(d.painArea)}" placeholder="Ej.: gemelo derecho">` : ''}</div>` : ''}
      <div class="mv-field"><label for="mvLogComment">Comentario para tu entrenador <span class="mv-who">· lo verá tu entrenador</span></label><textarea id="mvLogComment" maxlength="1600" placeholder="Qué ha ido bien, qué cambiarías…">${esc(d.comment)}</textarea></div>
      <div class="mv-field"><label for="mvLogPrivate">Nota personal <span class="mv-who">· solo para ti, tu entrenador no la ve</span></label><textarea id="mvLogPrivate" maxlength="2000" placeholder="¿Qué te gustaría recordar?">${esc(d.privateNote)}</textarea>${d.reflectionPending ? '<p class="mv-mut mv-small">La nota personal aún no se puede guardar: falta activar la base de datos nueva.</p>' : ''}</div>
      <div class="mv-dest"><b>Quién verá lo que guardas</b><span>Tu entrenador: resultado, tiempo, esfuerzo, sensaciones, dolor, zona y el comentario; también piernas, fuerza trabajada, plan seguido y repeticiones${d.reflectionPending ? ' (estas cuatro, cuando se active la base de datos nueva)' : ''}.</span><span>Solo tú: la nota personal.</span><span>Guardar no envía ningún mensaje. Para escribir a tu entrenador usa Mensajes.</span></div>
      <p class="mv-form-error" id="mvLogErr" role="alert"></p>
      <button type="button" class="mv-btn" data-mv-log-save>${d.isEdit ? 'Guardar cambios' : 'Guardar valoración'}</button>`;
    sheet('mvLogSheet', w ? (d.isEdit ? 'Editar la valoración' : '¿Cómo te ha ido?') : 'Valorar actividad', body, { label: w ? w.title : '' });
  }
  function readLogInputs() {
    const d = logDraft; if (!d) return;
    const v = id => q(`#${id}`)?.value;
    if (q('#mvLogMin')) d.minutes = v('mvLogMin') === '' ? null : Number(v('mvLogMin'));
    if (q('#mvLogArea')) d.painArea = v('mvLogArea');
    if (q('#mvLogComment')) d.comment = v('mvLogComment');
    if (q('#mvLogPrivate')) d.privateNote = v('mvLogPrivate');
    if (q('#mvLogReps')) d.doneReps = v('mvLogReps') === '' ? null : Number(v('mvLogReps'));
  }
  function logField(field, value) {
    readLogInputs();
    const d = logDraft; const w = d.workoutId ? findWorkout(d.workoutId) : null;
    const same = (a, b) => String(a) === String(b);
    if (field === 'status') d.status = value;
    else if (field === 'rpe') d.rpe = same(d.rpe, value) ? null : Number(value);
    else if (field === 'legs') d.legs = same(d.legs, value) ? null : Number(value);
    else if (field === 'pain') d.pain = Number(value);
    else if (field === 'painAsked') { d.painAsked = value; d.pain = value === 'no' ? 0 : (d.pain > 0 ? d.pain : null); }
    else if (field === 'feeling') d.feeling = d.feeling === value ? null : value;
    else if (field === 'focus') d.focus = d.focus.includes(value) ? d.focus.filter(x => x !== value) : [...d.focus, value];
    else if (field === 'variant') d.variant = d.variant === value ? null : value;
    else if (field === 'pick') d.pickActivity = value;
    else if (field === 'useplanned') d.minutes = Number(value);
    const scroll = q('#mvLogSheet .mv-sheet')?.scrollTop || 0;
    drawLog(w);
    const sh = q('#mvLogSheet .mv-sheet'); if (sh) sh.scrollTop = scroll;
  }
  let saving = false;
  async function saveLog() {
    if (saving) return;
    readLogInputs();
    const d = logDraft, err = q('#mvLogErr');
    const fail = t => { err.textContent = t; };
    if (!d.status) return fail('Indica si la completaste, fue parcial o no la hiciste.');
    if (d.status !== 'skipped') {
      if (d.minutes === null || !(d.minutes > 0)) return fail('Indica los minutos que has hecho.');
      if (d.minutes > 600) return fail('Revisa los minutos: parecen demasiados.');
      if (!d.rpe) return fail('Indica el esfuerzo de la sesión, del 1 al 10.');
      if (d.painAsked === 'yes' && !d.pain) return fail('Indica cuánto dolor, del 1 al 10, o marca «No».');
    }
    saving = true;
    const btn = q('[data-mv-log-save]'); if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    const activityId = d.activityId || d.pickActivity || null;
    const { core, extended } = M.buildLogPayload(d, { activityId });
    try {
      const saved = await getJson('/api/athlete/manual-log', { method: 'POST', body: JSON.stringify(core) });
      let extraMsg = '';
      if (d.workoutId && Object.keys(extended).length) {
        const payload = { workout_id: d.workoutId, ...extended };
        try { const r = await getJson('/api/athlete/session-reflection', { method: 'POST', body: JSON.stringify(payload) }); cache.reflections[d.workoutId] = r.reflection; lsSet('pending_ext', null); }
        catch (error) {
          lsSet('pending_ext', payload); // se conserva el borrador: «Reintentar» lo guarda sin duplicar (una fila por sesión)
          extraMsg = error.pending ? ' Las piernas, el plan seguido y la nota personal quedan guardados en este teléfono hasta que se active la base de datos nueva.' : ` La parte ampliada no se ha guardado (${error.message}). La conservamos en este teléfono: pulsa «Reintentar la parte ampliada».`;
        }
      }
      const w = d.workoutId ? findWorkout(d.workoutId) : null;
      if (w) { w.manual_log = saved.log; if (d.status !== 'skipped' && w.execution_status === 'planned') w.execution_status = d.status; if (d.status === 'skipped') w.execution_status = 'skipped'; }
      logDraft = null;
      showResult(w, saved.log, extraMsg);
      try { await loadDashboard(st().selectedWeekStart); } catch {}
    } catch (error) {
      fail(navigator.onLine === false ? 'Sin conexión: no se ha guardado. Vuelve a intentarlo cuando tengas cobertura.' : `No se ha guardado: ${error.message}. Puedes reintentar sin miedo a duplicarla.`);
      if (btn) { btn.disabled = false; btn.textContent = 'Reintentar'; }
    } finally { saving = false; }
  }
  function showResult(w, log, extraMsg = '') {
    const facts = w ? M.sessionFacts(w) : {};
    const reading = M.feedbackReading(log, { rpe_target: facts.rpe_target ?? (w ? (I.SESSION_INFO[sessionKey(w)] || {}).rpe : null) });
    const r = w ? cache.reflections[w.id] : null;
    const statusTxt = { completed: 'Completa', partial: 'Parcial', skipped: 'No realizada' }[log.status] || log.status;
    const body = `<b>${esc(statusTxt)}${log.actual_duration_min ? ` · ${minLabel(log.actual_duration_min)}` : ''}${log.rpe ? ` · Esfuerzo ${log.rpe}/10` : ''}</b>
      ${r && r.dose_pct !== null && r.dose_pct !== undefined ? `<p>${r.instruction_followed ? 'Seguiste la instrucción' : 'Plan registrado'}${r.plan_variant && r.plan_variant !== 'A' ? ` (${r.plan_variant === 'stop' ? 'interrumpiste' : `plan ${r.plan_variant}`})` : ''} y completaste el ${r.dose_pct} % del bloque. No se recupera lo pendiente de forma automática.</p>` : ''}
      ${reading ? `<div class="mv-note"><b>Lo que nos cuentas</b><span>${esc(reading)}</span></div>` : ''}
      ${log.comment ? `<p style="overflow-wrap:anywhere"><span class="mv-mut">Comentario para tu entrenador:</span> ${esc(log.comment)}</p>` : ''}
      ${r?.private_note ? `<p style="overflow-wrap:anywhere"><span class="mv-mut">Tu nota personal (solo tú):</span> ${esc(r.private_note)}</p>` : ''}
      ${extraMsg ? `<div class="mv-note warn"><span>${esc(extraMsg.trim())}</span></div>` : ''}
      ${lsGet('pending_ext') ? '<button type="button" class="mv-btn pale" data-mv-retry-ext>Reintentar la parte ampliada</button>' : ''}
      ${w ? `<button type="button" class="mv-btn pale" data-mv-log="${esc(w.id)}">Editar la valoración</button>` : ''}
      <button type="button" class="mv-btn" data-mv-close-sheet>Hecho</button>`;
    sheet('mvLogSheet', 'Tu valoración', body, { label: w?.title || '' });
  }

  // Si hay cansancio: qué se puede hacer hoy (solo opciones con base; no se publica nada).
  function openTired() {
    const list = workoutsOn(currentWeek(), today()).filter(w => !M.isRestWorkout(w));
    const w = list.find(x => !['completed', 'partial'].includes(x.execution_status)) || list[0];
    const facts = w ? M.sessionFacts(w) : { alternatives: [] };
    const body = `<p>Hoy te notas cansado. Tú decides cómo seguir; tu calendario no cambia por decírnoslo.</p>
      ${w && facts.alternatives.length ? `<div class="mv-steps">${facts.alternatives.map(a => `<div><b>${esc(a.label || `Plan ${a.key}`)}</b><small>${esc(a.text || a.instruction || '')}</small></div>`).join('')}</div>` : '<div class="mv-note"><b>Si empiezas y te cuesta</b><span>Pasa a caminar o termina antes. Si aparece dolor, para y cuéntaselo a tu entrenador.</span></div>'}
      ${w ? `<button type="button" class="mv-btn" data-mv-msg="${esc(w.id)}">Consultar a mi entrenador</button><button type="button" class="mv-btn pale" data-mv-session="${esc(w.id)}">Ver la sesión prevista</button><button type="button" class="mv-btn line" data-mv-rest="${esc(w.id)}">Hoy prefiero descansar</button>` : '<p class="mv-mut">Hoy no tienes sesión programada.</p>'}`;
    sheet('mvTiredSheet', 'Hoy puedes ajustar el plan', body);
  }
  function openWellnessMore() {
    const w = cache.wellness?.wellness || {};
    const body = `<p class="mv-mut">Todas las preguntas son voluntarias. 1 es lo mejor y 5 lo peor. Puedes contestar solo las que quieras.</p>
      ${M.WELLNESS_QUESTIONS.filter(x => x.key !== 'energy').map(x => `<div class="mv-field"><span class="mv-label">${esc(x.q)}</span><div class="mv-scale s5" role="group" aria-label="${esc(x.q)}">${x.labels.map((l, i) => `<button type="button" data-mv-well="${x.key}" data-v="${i + 1}" aria-pressed="${w[x.key] === i + 1}" aria-label="${esc(l)}">${i + 1}</button>`).join('')}</div><div class="mv-scale-ends"><span>1 ${esc(x.labels[0].toLowerCase())}</span><span>5 ${esc(x.labels[4].toLowerCase())}</span></div></div>`).join('')}
      <p class="mv-form-error" id="mvWellErr" role="alert"></p><button type="button" class="mv-btn" data-mv-close-sheet>Hecho</button>`;
    sheet('mvWellSheet', 'Chequeo de la mañana', body);
  }
  async function saveFace(id) {
    const c = M.faceToContract(id); if (!c) return;
    try {
      const saved = await getJson('/api/v2/athlete/daily-checkin', { method: 'POST', body: JSON.stringify({ recovery_score: c.recovery_score }) });
      cache.checkin = { ...saved, _at: Date.now() };
      getJson('/api/athlete/wellness', { method: 'POST', body: JSON.stringify({ date: today(), energy: c.energy_anexo_a }) }).then(r => { cache.wellness = { ...r, _at: Date.now() }; }).catch(() => {});
      document.dispatchEvent(new CustomEvent('runflow:daily-checkin-saved', { detail: { day: today() } }));
      renderToday();
    } catch (error) { toast(error.message, 'error'); }
  }
  async function saveWell(key, value, button) {
    const current = cache.wellness?.wellness?.[key];
    if (Number(current) === Number(value)) return;
    try {
      const r = await getJson('/api/athlete/wellness', { method: 'POST', body: JSON.stringify({ date: today(), [key]: Number(value) }) });
      cache.wellness = { ...r, _at: Date.now() };
      const group = button.closest('[role=group]'); qa('button', group).forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    } catch (error) {
      const msg = error.pending ? 'Esta respuesta todavía no se puede guardar: falta activar la base de datos nueva.' : error.message;
      const e = q('#mvWellErr'); if (e) e.textContent = msg; else toast(msg, 'error');
    }
  }

  // =====================================================================
  // BLOQUE 1 · EVOLUCIÓN (Mi forma · Mi semana)
  // =====================================================================
  let evoTab = 'form', period = 8;
  const fitnessSeries = () => ((st()?.performance?.history) || []).filter(r => r.snapshot_date && num(r.raw_fitness) !== null).map(r => ({ date: r.snapshot_date, value: num(r.raw_fitness) }));
  function changeText(c, fmt, better) {
    if (!c.now) return '';
    if (c.delta === null) return c.reason === 'un_solo_dato' ? 'Solo hay un dato: todavía no hay tendencia.' : `Sin dato comparable de hace ${period} semanas${c.coverage_from ? ` (tu registro empieza el ${dayShort(c.coverage_from)})` : ''}.`;
    if (Math.abs(c.delta) < 0.05) return `Igual que hace ${period} semanas.`;
    return better(c.delta) ? fmt(c.delta, true) : fmt(c.delta, false);
  }
  function evolutionForm() {
    const form = cache.form, evo = cache.evo, perf = st()?.performance || {};
    const fit = M.windowChange(fitnessSeries(), period);
    const periodBtns = `<div class="mv-period" role="group" aria-label="Periodo">${[4, 8, 12].map(n => `<button type="button" data-mv-period="${n}" aria-pressed="${period === n}" aria-label="${n} semanas">${n} sem</button>`).join('')}</div>`;
    const thr = M.weeklyChange(form?.weekly, 'threshold_pace_sec', period);
    const easy = M.weeklyChange(form?.weekly, 'easy_pace_sec', period);
    const refHr = form?.easy_pace?.ref_hr;
    const thrNow = form?.has_data ? form.threshold?.estimate?.pace_sec : null;
    const thrInUse = form?.threshold?.in_use?.pace_sec;
    const paceChange = (c, label) => c.delta === null ? (c.now ? `Sin dato de hace ${period} sem.` : '') : c.delta === 0 ? 'Igual' : `${Math.abs(Math.round(c.delta))} s/km más ${c.delta < 0 ? 'rápido' : 'lento'}${label}`;
    const fitPanel = `<section class="mv-dark" aria-labelledby="mvFitT">
      <div class="mv-row"><h2 id="mvFitT" style="font-size:19px;margin:0">Nivel de forma</h2>${periodBtns}</div>
      ${fit.now ? `<button type="button" data-mv-metric="fitness" style="background:none;border:0;color:inherit;text-align:left;font:inherit;padding:0;cursor:pointer" aria-label="Nivel de forma: qué significa">
        <div style="display:flex;align-items:baseline;gap:12px"><span class="mv-big">${comma(fit.now.value)}</span>${fit.delta !== null ? `<span class="mv-delta">${fit.delta >= 0 ? '+' : '−'}${comma(Math.abs(fit.delta))} puntos</span>` : ''}</div>
        ${spark(fit.points && fit.points.length >= 2 ? fit.points.map(p => p.value) : [])}
        <div class="mv-row mv-mut mv-small"><span>${fit.then ? `Hace ${period} semanas · ${comma(fit.then.value)} (${dayShort(fit.then.date)})` : changeText(fit, () => '', () => true)}</span><span>${dayShort(fit.now.date)}</span></div></button>`
        : '<p class="mv-mut">Todavía no hay días calculados. Aparecerá cuando RunFlow tenga tus primeras actividades.</p>'}
      <div class="mv-two">
        <button type="button" data-mv-metric="threshold"><span class="mv-mut">Ritmo umbral <span class="mv-tag">${thrNow ? 'estimado' : thrInUse ? 'en uso' : 'sin dato'}</span></span><b>${paceLabel(thrNow || thrInUse)} <small>/km</small></b><small class="mv-mut">${thrNow ? esc(paceChange(thr, '')) : thrInUse ? 'El que usan tus zonas' : 'Faltan carreras'}</small></button>
        <button type="button" data-mv-metric="easy"><span class="mv-mut">A ${refHr ? `${refHr} ppm` : 'pulso fijo'} <span class="mv-tag">estimado</span></span><b>${paceLabel(form?.easy_pace?.pace_sec)} <small>/km</small></b><small class="mv-mut">${form?.easy_pace?.pace_sec ? esc(paceChange(easy, '')) : 'Faltan carreras con pulso'}</small></button>
      </div></section>`;
    const races = M.raceRows(form);
    const raceCard = `<section class="mv-card" aria-labelledby="mvRaceT"><h2 id="mvRaceT">Marcas estimadas</h2><p class="mv-mut">En llano y preparando cada distancia.</p><div class="mv-list">${races.map(r => `<button type="button" class="mv-li" data-mv-race="${r.key}" aria-label="${esc(r.label)}: ${r.available ? `${timeLabel(r.seconds)}, a ${paceLabel(r.pace_sec)} por kilómetro` : 'no disponible'}"><span>${esc(r.label)}</span>${r.available ? `<span class="mv-val">${timeLabel(r.seconds)}</span><span class="mv-sub">${paceLabel(r.pace_sec)}/km</span>` : '<span class="mv-sub na">No disponible</span>'}</button>`).join('')}</div><small class="mv-mut">Toca una distancia para ver de dónde sale y cómo ha cambiado.</small></section>`;
    // Otros marcadores: cada uno con su ventana, unidad y fuente.
    const summary = perf.activity_summary || perf.latest?.details?.activity_performance || {};
    const weeks = evo?.weeks || [], daily = evo?.daily || [];
    const last4 = weeks.slice(-4);
    const km4 = last4.reduce((s, w) => s + (num(w.km) || 0), 0);
    const from4 = M.addDays(monday(), -21);
    const activeDays4 = (evo?.days || []).filter(d => d.date >= from4 && d.date <= today()).length;
    const avg = (rows, k) => { const v = rows.map(r => num(r[k])).filter(x => x !== null && x > 0); return v.length >= 5 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const d28 = daily.slice(-28);
    const z = last4.reduce((o, w) => ({ e: o.e + (num(w.zone_easy_sec) || 0), m: o.m + (num(w.zone_mid_sec) || 0), h: o.h + (num(w.zone_hard_sec) || 0) }), { e: 0, m: 0, h: 0 });
    const zt = z.e + z.m + z.h;
    const rows = [
      ['vam', 'Velocidad de subida (VAM)', num(summary.uphill_threshold_vam) ? `${Math.round(summary.uphill_threshold_vam)} m/h` : null, 'Subidas comparables de las últimas 12 semanas'],
      ['eff', 'Eficiencia aeróbica', num(summary.aerobic_efficiency) ? comma(summary.aerobic_efficiency, 2) : null, 'Sesiones comparables, últimas 8 semanas'],
      ['km', 'Kilómetros en 4 semanas', evo ? `${comma(km4, 0)} km` : null, 'Carrera y trail medidos'],
      ['days', 'Días con actividad en 4 semanas', evo ? `${activeDays4} de ${Math.min(28, M.addDays(today(), 0) >= from4 ? Math.round((new Date(`${today()}T12:00:00`) - new Date(`${from4}T12:00:00`)) / 86400000) + 1 : 28)}` : null, 'Cualquier actividad registrada'],
      ['zones', 'Reparto de intensidad (4 sem.)', zt ? `${Math.round((z.e / zt) * 100)} % suave` : null, 'Tiempo por zonas de pulso'],
      ['rhr', 'Pulso en reposo', avg(d28, 'resting_hr') ? `${Math.round(avg(d28, 'resting_hr'))} ppm` : null, 'Media de 28 días, reloj'],
      ['hrv', 'VFC media', avg(d28, 'hrv') ? `${Math.round(avg(d28, 'hrv'))} ms` : null, 'Media de 28 días, reloj'],
      ['sleep', 'Sueño medio', avg(d28, 'sleep_sec') ? minLabel(avg(d28, 'sleep_sec') / 60) : null, 'Media de 28 días, reloj'],
    ];
    const others = `<section class="mv-card"><h2>Otros marcadores</h2><div class="mv-list">${rows.map(([k, l, v, src]) => `<button type="button" class="mv-li" data-mv-marker="${k}"><span>${esc(l)}<br><small class="mv-mut">${esc(src)}</small></span>${v ? `<span class="mv-val">${esc(v)}</span>` : `<span class="mv-sub na">${k === 'hrv' ? 'Tu reloj no la envía' : 'Sin datos'}</span>`}</button>`).join('')}</div></section>`;
    // Kilómetros por semana (12), con la semana actual marcada.
    const maxKm = Math.max(5, ...weeks.map(w => num(w.km) || 0));
    const kmChart = weeks.length ? `<section class="mv-card"><div class="mv-row"><h2>Kilómetros por semana</h2><span class="mv-mut">12 semanas</span></div><div class="mv-bars" role="img" aria-label="Kilómetros por semana">${weeks.map((w, i) => `<div><span>${num(w.km) ? Math.round(w.km) : ''}</span><i class="${i === weeks.length - 1 ? 'cur' : ''}" style="height:${Math.max(3, Math.round(((num(w.km) || 0) / maxKm) * 90))}px"></i><span>${i % 3 === 0 || i === weeks.length - 1 ? dayShort(w.week_start).split(' ')[0] : ''}</span></div>`).join('')}</div><small class="mv-mut">Cada barra empieza en lunes. La última es la semana en curso.</small></section>` : '';
    const stale = cache.errors.form || cache.errors.evo ? '<div class="mv-error"><b>Algunos datos no se han podido actualizar.</b><span>Lo que ves puede ser de antes.</span><button type="button" class="mv-btn line" data-mv-retry>Reintentar</button></div>' : '';
    // Calendario de constancia (mismo dato y regla que la vista anterior: verde = día con actividad; oscuro = ≥15 km o ≥80 min).
    const dayMap = new Map((evo?.days || []).map(d => [d.date, d]));
    const heat = weeks.map(w => `<div class="mv-heatcol">${Array.from({ length: 7 }, (_, i) => { const date = M.addDays(w.week_start, i); const day = dayMap.get(date); const cls = date > today() ? 'future' : day ? ((num(day.km) || 0) >= 15 || (num(day.duration_sec) || 0) >= 4800 ? 'big' : 'on') : ''; return `<i class="${cls}" title="${date}"></i>`; }).join('')}</div>`).join('');
    const activeDays = (evo?.days || []).filter(d => weeks.length && d.date >= weeks[0].week_start).length;
    const constancy = weeks.length ? `<section class="mv-card" aria-labelledby="mvHeatT"><div class="mv-row"><h2 id="mvHeatT">Constancia</h2><b>${activeDays} días con actividad</b></div><div class="mv-heat" role="img" aria-label="${activeDays} días con actividad en ${weeks.length} semanas">${heat}</div><p class="mv-mut mv-small">Cada columna es una semana, de lunes (arriba) a domingo. Verde: día con actividad; más oscuro: día largo.</p></section>` : '';
    return `${stale}${fitPanel}${raceCard}${others}${kmChart}${constancy}<div id="mvYear"></div>`;
  }

  // Reflexiones de la semana (plan seguido, repeticiones): necesarias para no contar una sesión interrumpida o con
  // plan B como «completada». Se piden una vez por sesión; si falla, no se reintenta en bucle.
  function weekReflections(week, rerender) {
    const ids = (week?.workouts || []).filter(w => !M.isRestWorkout(w) && String(w.workout_date).slice(0, 10) <= today()).map(w => String(w.id));
    const missing = ids.filter(id => !has(cache.reflections, id));
    if (missing.length && !cache.refLoading && !cache.refFailed) {
      cache.refLoading = true;
      getJson(`/api/athlete/session-reflection?workout_ids=${missing.map(encodeURIComponent).join(',')}`)
        .then(r => { missing.forEach(id => { cache.reflections[id] = r.reflections?.[id] || null; }); if (rerender) rerender(); })
        .catch(() => { cache.refFailed = true; })
        .finally(() => { cache.refLoading = false; });
    }
    return cache.reflections;
  }
  async function evolutionWeek() {
    const week = currentWeek();
    const comp = M.weekCompliance(week?.workouts || [], { today: today(), reflections: weekReflections(week, () => { if (st()?.activeView === 'evolution') renderEvolution(); }) });
    // Previsto: solo sesiones principales (una opcional no suma a lo «previsto», como en el cumplimiento).
    const planned = (week?.workouts || []).filter(w => !M.isRestWorkout(w) && !M.sessionFacts(w).optional).reduce((o, w) => {
      const seq = Seq.sessionSequence(w);
      if (M.isStrengthWorkout(w)) o.strength += num(w.planned_duration_min) || 0;
      else if (/walk|hike/i.test(String(w.sport))) o.walk += num(w.planned_duration_min) || 0;
      else if (seq.known && seq.total) { o.run += seq.run; o.walk += seq.walk; }
      else if (/run|trail/i.test(String(w.sport))) o.run += num(w.planned_duration_min) || 0;
      else o.other += num(w.planned_duration_min) || 0;
      return o;
    }, { run: 0, walk: 0, strength: 0, other: 0 });
    const share = cache.share[monday()];
    const kinds = share?.kinds || [];
    const kindMin = key => kinds.filter(k => k.key === key).reduce((s, k) => s + (num(k.minutes) || 0), 0);
    const doneRun = kindMin('run'), doneStrength = kindMin('strength'), doneWalk = kindMin('walk');
    const doneOther = kinds.filter(k => !['run', 'strength', 'walk'].includes(k.key)).reduce((s, k) => s + (num(k.minutes) || 0), 0);
    const closed = M.addDays(week?.week_start || monday(), 6) < today();
    const logs = (week?.workouts || []).map(w => w.manual_log).filter(Boolean);
    const rpes = logs.map(l => num(l.rpe)).filter(Boolean);
    const pains = logs.filter(l => num(l.pain) >= 3);
    const unconfirmed = (week?.workouts || []).filter(w => M.sessionStatus(w, { today: today(), reflection: cache.reflections[w.id] || null }) === 'unconfirmed');
    const next = cache.nextWeek;
    const row = (label, plan, done, note) => `<div class="mv-li" style="cursor:default"><span>${esc(label)}${note ? `<br><small class="mv-mut">${esc(note)}</small>` : ''}</span><span style="text-align:right"><b>${done === null ? '—' : minLabel(done)}</b><br><small class="mv-mut">previsto ${plan ? minLabel(plan) : '—'}</small></span></div>`;
    return `<section class="mv-card"><div class="mv-row"><h2>${closed ? 'Semana cerrada' : 'Semana en curso'}</h2><span class="mv-mut">${week ? `${dayShort(week.week_start)} – ${dayShort(M.addDays(week.week_start, 6))}` : ''}</span></div>
        ${week ? `<p>${esc(comp.text)}</p>${comp.pct !== null ? `<div class="mv-progress" role="img" aria-label="${comp.pct} % de las sesiones principales"><i style="width:${comp.pct}%"></i></div>` : ''}` : '<p class="mv-mut">Tu entrenador todavía no ha publicado esta semana.</p>'}</section>
      <section class="mv-card"><h2>Previsto y hecho</h2><p class="mv-mut mv-small">Previsto: sesiones principales. Lo que hagas de las opcionales suma en «hecho».</p><div class="mv-list">
        ${row('Corriendo', planned.run, share ? doneRun : null, 'Lo hecho sale de tus actividades')}
        ${planned.walk || doneWalk ? row('Andando', planned.walk, share ? doneWalk : null, 'Incluye paseos estimados por pasos') : ''}
        ${row('Fuerza', planned.strength, share ? doneStrength : null, '')}
        ${planned.other || doneOther ? row('Otros deportes', planned.other, share ? doneOther : null, 'Bici, fútbol, natación…') : ''}
      </div>${share ? '' : '<p class="mv-mut">No se ha podido leer lo hecho esta semana.</p>'}<small class="mv-mut">El reloj no distingue siempre andar de correr: lo previsto separa ambos y lo hecho usa el deporte de cada actividad.</small></section>
      <section class="mv-card"><h2>La historia de tu semana</h2><div class="mv-steps">
        <div><b>Se buscaba</b><span>${esc(week?.primary_objective || week?.title || week?.week_type || 'Sin objetivo escrito para esta semana.')}</span></div>
        <div><b>Has hecho</b><span>${esc(comp.text)}</span></div>
        <div><b>Cómo respondiste</b><span>${rpes.length ? `Esfuerzo medio ${comma(rpes.reduce((a, b) => a + b, 0) / rpes.length)} sobre 10 en ${rpes.length} ${rpes.length === 1 ? 'sesión valorada' : 'sesiones valoradas'}.${pains.length ? ` Anotaste dolor en ${pains.length}.` : ''}` : 'Todavía no has valorado ninguna sesión.'}</span></div>
        <div><b>Por confirmar</b><span>${unconfirmed.length ? unconfirmed.map(w => esc(`${w.title} (${dayShort(w.workout_date)})`)).join(', ') : 'Nada pendiente de confirmar.'}</span></div>
        <div><b>Lo siguiente</b><span>${next === undefined ? 'Comprobando…' : next ? `Semana aprobada: ${esc(next.primary_objective || next.title || next.week_type || 'publicada')}.` : 'Tu entrenador aún no ha publicado la siguiente semana.'}</span></div>
      </div>${week?.coach_comment ? `<div class="mv-note"><b>Mensaje de tu entrenador</b><span>${esc(week.coach_comment)}</span></div>` : ''}</section>
      <button type="button" class="mv-btn lime" data-mv-share>${icon('share')} Compartir mi semana</button>
      <p class="mv-mut mv-small">Verás una vista previa antes de enviarla. No incluye notas, dolor ni ubicación.</p>`;
  }

  async function renderEvolution() {
    const host = q('#mvEvolution'); if (!host || !athlete()) return;
    const paint = async () => {
      host.innerHTML = `<div class="mv-intro"><h1>Mi evolución</h1></div><div class="mv-seg" role="group" aria-label="Sección"><button type="button" data-mv-evo="form" aria-pressed="${evoTab === 'form'}">Mi forma</button><button type="button" data-mv-evo="week" aria-pressed="${evoTab === 'week'}">Mi semana</button></div>${evoTab === 'form' ? evolutionForm() : await evolutionWeek()}`;
      if (evoTab === 'form') { const y = q('#mvYear'); if (y) document.dispatchEvent(new CustomEvent('runflow:nc-evolution', { detail: { host: y } })); }
      markNav('evolution');
    };
    await paint();
    await Promise.all([
      load('form', '/api/athlete/form', { ttl: 300000 }),
      load('evo', '/api/athlete/evolution?weeks=12', { ttl: 300000 }),
      evoTab === 'week' ? loadWeekExtras() : null,
    ]);
    await paint();
  }
  async function loadWeekExtras() {
    const m = monday();
    const [share, next] = await Promise.all([
      cache.share[m] ? cache.share[m] : getJson(`/api/athlete/share-week?week_start=${m}`).catch(() => null),
      cache.nextWeek !== undefined ? cache.nextWeek : getJson(`/api/athlete/dashboard?week_start=${M.addDays(m, 7)}`).then(d => d.athlete?.week || null).catch(() => null),
    ]);
    if (share) cache.share[m] = share;
    cache.nextWeek = next;
  }

  function openMetric(kind) {
    const form = cache.form;
    if (kind === 'fitness') {
      const c = M.windowChange(fitnessSeries(), period);
      const metrics = athlete()?.metrics || {};
      sheet('mvMetricSheet', 'Nivel de forma', `<small class="mv-mut">Últimas ${period} semanas</small>
        ${c.now ? `<div><span class="mv-big" style="color:var(--mv-ink)">${comma(c.now.value)}</span> <span class="mv-mut">puntos · ${dayShort(c.now.date)}</span></div>${spark((c.points || []).map(p => p.value), { color: '#077356' })}<p>${c.then ? `Hace ${period} semanas (${dayShort(c.then.date)}): ${comma(c.then.value)}. Diferencia: ${c.delta >= 0 ? '+' : '−'}${comma(Math.abs(c.delta))}.` : esc(changeText(c, () => '', () => true))}</p>` : '<p>Todavía no hay datos.</p>'}
        <div class="mv-note"><b>Qué representa</b><span>Es tu aptitud acumulada: la carga media de unas seis semanas. Sube poco a poco cuando entrenas con constancia.</span></div>
        <div class="mv-list"><div class="mv-li"><span>Fatiga (carga de los últimos 7 días)</span><b>${num(metrics.fatigue) ?? '—'}</b></div><div class="mv-li"><span>Balance (aptitud − fatiga)</span><b>${num(metrics.form) ?? '—'}</b></div></div>
        <p class="mv-mut">No es lo mismo que tu disponibilidad de hoy: esa la ves en «Cómo llegas», con tu sueño, tu pulso y tu chequeo.</p>`);
    } else if (kind === 'threshold' || kind === 'easy') {
      const isThr = kind === 'threshold';
      const c = M.weeklyChange(form?.weekly, isThr ? 'threshold_pace_sec' : 'easy_pace_sec', period);
      const now = isThr ? form?.threshold?.estimate?.pace_sec : form?.easy_pace?.pace_sec;
      const inUse = form?.threshold?.in_use?.pace_sec;
      const refHr = form?.easy_pace?.ref_hr;
      sheet('mvMetricSheet', isThr ? 'Ritmo umbral' : `Ritmo a ${refHr || '—'} ppm`, `<small class="mv-mut">${form?.has_data ? `Estimado con ${form.runs_used} carreras de los últimos ${form.window_days} días · confianza ${esc(String(form.confidence || '').toLowerCase())}` : 'Sin carreras suficientes'}</small>
        <div><span class="mv-big" style="color:var(--mv-ink)">${paceLabel(now)}</span> <span class="mv-mut">/km · estimado</span></div>
        ${c.points && c.points.length >= 2 ? spark(c.points.map(p => -p.value), { color: '#077356' }) : ''}
        <p>${c.then ? `Hace ${period} semanas (${dayShort(c.then.date)}): ${paceLabel(c.then.value)}/km.` : c.now ? `Sin estimación comparable de hace ${period} semanas.` : ''}</p>
        ${isThr ? `<div class="mv-note"><b>Estimado, no aplicado</b><span>${inUse ? `Tus zonas usan ${paceLabel(inUse)}/km (dato de Intervals). ` : ''}Una nueva estimación no cambia tus zonas: solo tu entrenador puede aceptarla.</span></div>` : `<div class="mv-note"><b>Cómo leerlo</b><span>Es el ritmo al que corres con ${refHr || 'tu'} pulsaciones, calculado con tu propio pulso de referencia (85 % de tu umbral). Si baja con el mismo pulso, es una señal de mejor eficiencia. Solo se compara con el mismo pulso de referencia.</span></div>`}
        <p class="mv-mut">En llano, con pulso y carreras de 20 minutos o más. Las subidas fuertes, el calor y el cansancio cambian el resultado.</p>`);
    }
  }
  function openRace(key) {
    const form = cache.form; const r = M.raceRows(form).find(x => x.key === key); if (!r) return;
    const FM = window.RunflowFormMetrics;
    const target = M.addDays(monday(), -7 * period);
    const thenWeek = (form?.weekly || []).find(w => w.week_start === target && num(w.vo2max));
    const thenSec = r.available && thenWeek && FM ? Math.round(FM.raceSeconds(thenWeek.vo2max, r.meters)) : null;
    const body = r.available ? `<small class="mv-mut">${comma(r.meters / 1000, r.meters % 1000 ? 1 : 0)} km · calculado hoy</small>
        <div><span class="mv-big" style="color:var(--mv-ink)">${timeLabel(r.seconds)}</span> <span class="mv-mut">a ${paceLabel(r.pace_sec)}/km</span></div>
        <div class="mv-note"><b>Hace ${period} semanas</b><span>${thenSec ? `La estimación era ${timeLabel(thenSec)}. Diferencia: ${thenSec >= r.seconds ? '' : '+'}${timeLabel(Math.abs(thenSec - r.seconds))} ${thenSec >= r.seconds ? 'menos' : 'más'}.` : 'No hay una estimación calculada igual en esa fecha, así que no comparamos.'}</span></div>
        <div class="mv-list"><div class="mv-li"><span>De dónde sale</span><span class="mv-mut" style="text-align:right">Tus ${form.runs_used} carreras con pulso de los últimos ${form.window_days} días</span></div><div class="mv-li"><span>Confianza</span><b>${esc(form.confidence)}</b></div></div>
        <p class="mv-mut">Es lo que podrías correr hoy en llano si preparas esa distancia. ${key === 'media' ? 'En distancias largas pesa mucho la preparación específica.' : ''}</p>`
      : `<div class="mv-note warn"><b>Sin estimación</b><span>${esc(r.reason)}</span></div><p class="mv-mut">No mostramos una cifra si el cálculo o tus datos no la respaldan.</p>`;
    sheet('mvMetricSheet', `${r.label} · Estimación`, body);
  }
  function openMarker(k) {
    const text = {
      vam: 'Metros de desnivel que subes por hora en subidas comparables. Necesita salidas con subidas largas.',
      eff: 'Relación entre tu velocidad y tu pulso en sesiones comparables. Si sube, gastas menos pulso para el mismo ritmo.',
      km: 'Suma de kilómetros de carrera y trail de las cuatro últimas semanas (lunes a domingo).',
      days: 'Días con alguna actividad registrada en las cuatro últimas semanas, sin contar los que aún no han llegado.',
      zones: 'Tiempo en zonas de pulso suaves, medias y altas en las cuatro últimas semanas. Solo cuenta actividades con pulso.',
      rhr: 'Media de las últimas 4 semanas, medida por tu reloj por la noche o al despertar.',
      hrv: 'Variabilidad del pulso. Solo algunos relojes la envían; si el tuyo no, aparece como sin datos.',
      sleep: 'Horas de sueño que registra tu reloj, media de las últimas 4 semanas.',
    }[k] || '';
    sheet('mvMetricSheet', 'Qué significa', `<p>${esc(text)}</p><p class="mv-mut">Cada dato mantiene su propia ventana y su fuente. Si falta, no lo rellenamos con otro.</p>`);
  }

  // =====================================================================
  // BLOQUE 3 · SEMANA
  // =====================================================================
  function renderWeek() {
    const host = q('#mvWeek'); const a = athlete(); if (!host || !a) return;
    const week = a.week; const ws = st()?.selectedWeekStart || monday();
    const names = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const comp = week ? M.weekCompliance(week.workouts || [], { today: today(), reflections: weekReflections(week, () => { if (st()?.activeView === 'week') renderWeek(); }) }) : null;
    const nav = `<div class="mv-btns" role="group" aria-label="Cambiar de semana"><button type="button" class="mv-btn line" data-mv-wk="-7" aria-label="Semana anterior">←</button><button type="button" class="mv-btn line" data-mv-wk="0">Esta semana</button><button type="button" class="mv-btn line" data-mv-wk="7" aria-label="Semana siguiente">→</button></div>`;
    const days = week ? names.map((n, i) => {
      const d = M.addDays(week.week_start, i);
      const list = workoutsOn(week, d);
      const sessions = list.filter(w => !M.isRestWorkout(w));
      return `<div class="mv-card" style="gap:6px;${d === today() ? 'border-color:var(--mv-green);border-width:2px' : ''}"><div class="mv-row"><b>${n} ${new Date(`${d}T12:00:00`).getDate()}</b>${d === today() ? '<span class="mv-pill">Hoy</span>' : ''}</div>
        ${sessions.length ? sessions.map(w => { const f = M.sessionFacts(w); const mins = Seq.displayMinutes(w).minutes; return `<button type="button" class="mv-li" data-mv-session="${esc(w.id)}"><span><b>${esc(w.title)}</b><br><span class="mv-mut">${[f.start_local, mins ? minLabel(mins) : null, f.optional ? 'opcional' : null, f.guided_class === 'guided' ? 'clase reservada' : null].filter(Boolean).map(esc).join(' · ')}</span></span>${statusPill(w, cache.reflections[w.id] || null)}</button>`; }).join('') : `<p class="mv-mut">${list.length ? 'Descanso planificado' : 'Sin sesión'}</p>`}</div>`;
    }).join('') : '<div class="mv-empty">No hay sesiones publicadas para esta semana. Los borradores de tu entrenador no se muestran hasta que los publica.</div>';
    host.innerHTML = `<div class="mv-intro"><h1>Mi semana</h1><p>${dayShort(week?.week_start || ws)} – ${dayShort(M.addDays(week?.week_start || ws, 6))}${cache.journey?.season?.week_index && (week?.week_start || ws) === monday() ? ` · Semana ${cache.journey.season.week_index} de ${cache.journey.season.total_weeks}` : ''}</p></div>
      ${nav}
      ${week ? `<section class="mv-card"><div class="mv-kicker">Objetivo de la semana</div><h2>${esc(week.primary_objective || week.title || week.week_type || 'Sigue las sesiones programadas')}</h2>${comp ? `<p>${esc(comp.text)}</p>` : ''}${week.coach_comment ? `<div class="mv-note"><b>Tu entrenador</b><span>${esc(week.coach_comment)}</span></div>` : ''}</section>` : ''}
      ${days}
      ${week ? '<button type="button" class="mv-btn pale" data-mv-evo-week>Ver la historia de la semana</button>' : ''}`;
    markNav('week');
  }

  // =====================================================================
  // BLOQUE 3 · MI CAMINO
  // =====================================================================
  async function renderJourney() {
    const host = q('#mvJourney'); if (!host || !athlete()) return;
    const paint = () => {
      const j = cache.journey;
      const goals = j?.main_goal ? [j.main_goal] : [];
      const g = j?.main_goal;
      const s = j?.season;
      const objective = athlete()?.profile?.objective;
      const daysLeft = g ? Math.max(0, Math.round((new Date(`${g.goal_date}T12:00:00`) - new Date(`${today()}T12:00:00`)) / 86400000)) : null;
      const phases = j?.phases || [];
      host.innerHTML = `<div class="mv-intro"><h1>Mi camino</h1><p>${g ? `${esc(g.name)} · ${esc(dayLong(g.goal_date))}` : esc(objective || 'Tu camino de entrenamiento')}</p></div>
        ${j === null ? `<div class="mv-error"><b>No se ha podido cargar tu camino.</b><button type="button" class="mv-btn line" data-mv-retry>Reintentar</button></div>` : ''}
        <section class="mv-card"><div class="mv-kicker">${icon('target')}Objetivo principal</div>${g ? `<h2>${esc(g.name)}</h2><p>${esc(cap(dayLong(g.goal_date)))} · faltan ${daysLeft} días${g.performance_target ? ` · ${esc(g.performance_target)}` : ''}</p>` : `<h2>${esc(objective || 'Sin objetivo competitivo')}</h2><p class="mv-mut">${objective ? 'No hay una carrera marcada: esta es tu meta de entrenamiento.' : 'Tu entrenador puede fijar contigo un objetivo.'}</p>`}
          ${s ? `<div class="mv-row"><b>${s.week_index ? `Semana ${s.week_index} de ${s.total_weeks}` : `Empieza el ${dayShort(s.start_date)}`}</b><span class="mv-mut">${esc(s.name)}</span></div>${s.week_index ? `<div class="mv-progress"><i style="width:${Math.min(100, Math.round((s.week_index / s.total_weeks) * 100))}%"></i></div>` : ''}` : ''}</section>
        ${phases.length ? `<section class="mv-card"><h2>Las etapas de tu preparación</h2><div class="mv-path">${phases.map(p => `<div class="${p.current ? 'cur' : p.end_date < today() ? 'past' : ''}"><span class="mv-node" aria-hidden="true"></span><span><b>${esc(p.name)}</b>${p.current ? ' <span class="mv-pill">Estás aquí</span>' : ''}<br><span class="mv-mut">${dayShort(p.start_date)} – ${dayShort(p.end_date)}${p.adaptation ? ` · ${esc(p.adaptation)}` : ''}</span>${p.current ? `<br><span>${p.next_criteria ? `Para pasar a la siguiente: ${esc(p.next_criteria)}` : 'Tu entrenador no ha escrito todavía qué marca el paso a la siguiente fase.'}</span>` : ''}</span></div>`).join('')}</div></section>`
          : `<section class="mv-card"><h2>Las etapas de tu preparación</h2><p class="mv-mut">${s ? 'Tu temporada todavía no tiene fases definidas.' : 'Todavía no hay una temporada planificada. Cuando tu entrenador la prepare, verás aquí sus fases.'}</p></section>`}
        ${j?.next_phase ? `<section class="mv-card"><div class="mv-kicker">Siguiente hito</div><h3>${esc(j.next_phase.name)}</h3><p>Desde el ${esc(dayLong(j.next_phase.start_date))}.</p></section>` : ''}
        ${(j?.secondary_goals || []).length ? `<section class="mv-card"><h2>Próximos objetivos</h2><div class="mv-list">${j.secondary_goals.map(x => `<div class="mv-li" style="cursor:default"><span><b>${esc(x.name)}</b><br><span class="mv-mut">${esc(dayLong(x.goal_date))}</span></span><span class="mv-pill todo">${esc(x.priority || 'Secundario')}</span></div>`).join('')}</div></section>` : ''}
        <button type="button" class="mv-btn pale" data-mv-go="learn">${icon('book')} Aprender para esta etapa</button>`;
      void goals;
      markNav('journey');
    };
    paint();
    await load('journey', '/api/athlete/journey', { ttl: 600000 });
    paint();
  }

  // =====================================================================
  // BLOQUE 3 · APRENDER
  // =====================================================================
  let progressLocalOnly = false;
  function lessonProgress() {
    const server = cache.lessons || {};
    const local = lsGet('lessons') || {};
    return { ...local, ...server };
  }
  async function loadLessonProgress() {
    try { const r = await getJson('/api/athlete/lessons'); cache.lessons = Object.fromEntries((r.progress || []).map(p => [p.lesson_id, p])); progressLocalOnly = false; }
    catch (error) { progressLocalOnly = Boolean(error.pending); if (!cache.lessons) cache.lessons = {}; }
  }
  async function renderLearn() {
    const host = q('#mvLearn'); if (!host) return;
    const paint = () => {
      const p = lessonProgress();
      const done = Lessons.filter(l => p[l.id]?.status === 'done').length;
      host.innerHTML = `<div class="mv-intro"><h1>Aprender</h1><p>Lecciones breves ligadas a tu entrenamiento.</p></div>
        <section class="mv-card"><div class="mv-row"><b>${done} de ${Lessons.length} aprendidas</b></div><div class="mv-progress" role="img" aria-label="${done} de ${Lessons.length} lecciones aprendidas"><i style="width:${Lessons.length ? Math.round((done / Lessons.length) * 100) : 0}%"></i></div><small class="mv-mut">Una lección cuenta como aprendida cuando aciertas su pregunta. No afecta a tu plan.</small>${progressLocalOnly ? '<small class="mv-mut">Tu progreso se guarda por ahora en este teléfono.</small>' : ''}</section>
        ${Lessons.map(l => `<button type="button" class="mv-card" data-mv-lesson="${l.id}"><div class="mv-row"><span class="mv-kicker">${icon(p[l.id]?.status === 'done' ? 'check' : 'book')}${p[l.id]?.status === 'done' ? 'Aprendida' : p[l.id]?.status === 'review' ? 'Para repasar' : 'Nueva'}</span><span class="mv-mut">${l.minutes} min</span></div><h3>${esc(l.title)}</h3><p>${esc(l.sub)}</p><span class="mv-link">${p[l.id]?.status === 'done' ? 'Repasar' : 'Leer'}</span></button>`).join('')}`;
      markNav('learn');
    };
    paint();
    await loadLessonProgress();
    paint();
  }
  let lessonState = { id: null, answer: null };
  function openLesson(id) {
    const l = Lessons.find(x => x.id === id); if (!l) return;
    if (lessonState.id !== id) lessonState = { id, answer: null };
    const w = workoutsOn(currentWeek(), today()).find(x => !M.isRestWorkout(x));
    const seq = w ? Seq.sessionSequence(w) : null;
    const ctx = seq && Seq.isWalkRunSequence(seq) ? { run: seq.run, walk: seq.walk } : null;
    const a = lessonState.answer, right = a !== null && a === l.correct;
    const body = `<p>${esc(l.body(ctx))}</p><h3>${esc(l.q)}</h3><div class="mv-chips" role="group" aria-label="Respuestas" style="flex-direction:column">${l.options.map((o, i) => `<button type="button" class="mv-chip" style="text-align:left;min-height:52px" data-mv-quiz="${i}" aria-pressed="${a === i}" ${a !== null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      ${a !== null ? `<div class="mv-note ${right ? '' : 'warn'}" role="status"><b>${right ? 'Eso es' : 'Repasemos la idea'}</b><span>${esc(l.why)}</span></div>${right ? '<button type="button" class="mv-btn" data-mv-close-sheet>Terminar</button>' : '<button type="button" class="mv-btn" data-mv-quiz-retry>Volver a intentarlo</button><button type="button" class="mv-btn text" data-mv-close-sheet>Lo repaso más tarde</button>'}` : ''}`;
    sheet('mvLessonSheet', l.title, body, { label: 'Aprender' });
  }
  async function answerLesson(i) {
    const l = Lessons.find(x => x.id === lessonState.id); if (!l) return;
    lessonState.answer = i;
    const correct = i === l.correct;
    const local = M.lessonAnswer(lessonProgress(), l, i, new Date().toISOString());
    try { const r = await getJson('/api/athlete/lessons', { method: 'POST', body: JSON.stringify({ lesson_id: l.id, choice: i, correct }) }); cache.lessons = { ...(cache.lessons || {}), [l.id]: r.progress }; }
    catch { lsSet('lessons', { ...(lsGet('lessons') || {}), [l.id]: local[l.id] }); progressLocalOnly = true; }
    openLesson(l.id);
    if (st()?.activeView === 'learn') renderLearn();
  }

  // =====================================================================
  // Enganches con athlete.js
  // =====================================================================
  function refreshActive(force = false) {
    const v = st()?.activeView || 'today';
    if (force) { cache.form = undefined; cache.evo = undefined; cache.journey = undefined; }
    if (v === 'today') renderToday(); else if (v === 'week') renderWeek(); else if (v === 'journey') renderJourney(); else if (v === 'evolution') renderEvolution(); else if (v === 'learn') renderLearn();
  }
  function wrap(name, after) {
    const original = window[name];
    if (typeof original !== 'function' || original.__mv) return;
    const wrapped = function (...args) {
      const result = original.apply(this, args);
      if (result && typeof result.then === 'function') return result.then(value => { try { after(...args); } catch (e) { console.warn(`[movil] ${name}`, e); } return value; });
      try { after(...args); } catch (e) { console.warn(`[movil] ${name}`, e); }
      return result;
    };
    wrapped.__mv = true; window[name] = wrapped;
  }
  wrap('switchView', name => {
    markNav(name);
    if (name === 'today') renderToday(); else if (name === 'week') renderWeek(); else if (name === 'journey') renderJourney(); else if (name === 'evolution') renderEvolution(); else if (name === 'learn') renderLearn();
  });
  document.addEventListener('runflow:pending-feedback', e => {
    const w = e.detail?.workout; if (!w?.id) return;
    const mins = Number(e.detail?.activity?.duration_min);
    openLog(w.id, { suggestedMinutes: Number.isFinite(mins) && mins > 0 ? Math.round(mins) : null, activityId: e.detail?.activity?.intervals_activity_id || e.detail?.activity?.id || null });
  });
  document.addEventListener('runflow:athlete-dashboard-ready', e => {
    const a = athlete(); if (!a) return;
    resetForOwner(a.id);
    if ((e.detail?.weekStart || a.week?.week_start) === monday()) cache.week = a.week;
    paintAvatar(a);
    if (lsGet('pending_ext')) retryPendingExtended({ silent: true });
    const v = st()?.activeView || 'today';
    if (v === 'week') renderWeek(); else if (v === 'today') renderToday();
  });
  // Rendimiento y actividades llegan después del panel: se repinta la vista abierta.
  wrap('renderPerformance', () => { const v = st()?.activeView; if (v === 'today' || v === 'evolution') refreshActive(); });
  wrap('renderActivities', () => { if ((st()?.activeView || 'today') === 'today') renderToday(); });
  // Cerrar sesión: no quedan datos de esta cuenta en el teléfono.
  q('#logout')?.addEventListener('click', () => { try { Object.keys(localStorage).filter(k => k.startsWith('rf_mv_')).forEach(k => localStorage.removeItem(k)); } catch {} }, true);

  document.addEventListener('click', event => {
    const t = event.target.closest('[data-mv-retry-ext],[data-mv-go],[data-mv-session],[data-mv-log],[data-mv-guide],[data-mv-guide-resume],[data-mv-guide-pause],[data-mv-guide-next],[data-mv-guide-stop],[data-mv-guide-back],[data-mv-guide-finish],[data-mv-f],[data-mv-step],[data-mv-log-save],[data-mv-close-sheet],[data-mv-face],[data-mv-well],[data-mv-wellness-more],[data-mv-tired],[data-mv-why],[data-mv-period],[data-mv-evo],[data-mv-evo-week],[data-mv-metric],[data-mv-race],[data-mv-marker],[data-mv-wk],[data-mv-lesson],[data-mv-quiz],[data-mv-quiz-retry],[data-mv-msg],[data-mv-rest],[data-mv-legacy-session],[data-mv-activity],[data-mv-share],[data-mv-retry]');
    if (!t) return;
    const d = t.dataset;
    if (d.mvGo) { const open = [...document.querySelectorAll('.mv-sheet-back:not(.mv-hide)')]; open.forEach(o => closeSheet(o, false)); go(d.mvGo); return; }
    if (d.mvSession) { const open = q('#mvTiredSheet:not(.mv-hide)'); if (open) closeSheet(open, false); openSession(d.mvSession); return; }
    if (d.mvLog) { const open = q('#mvSessionSheet:not(.mv-hide)'); if (open) closeSheet(open, false); openLog(d.mvLog); return; }
    if (d.mvGuide) return startGuide(d.mvGuide);
    if ('mvGuideResume' in d) return showGuide();
    if ('mvGuidePause' in d) return guideAction('pause');
    if ('mvGuideNext' in d) return guideAction('next');
    if ('mvGuideStop' in d) return guideAction('stop');
    if ('mvGuideBack' in d) return guideAction('back');
    if (d.mvGuideFinish) return finishGuide(d.mvGuideFinish === 'close' ? 'discard-silent' : d.mvGuideFinish);
    if (t.hasAttribute('data-mv-retry-ext')) { retryPendingExtended().then(r => { if (r) { const o = q('#mvLogSheet:not(.mv-hide)'); if (o) closeSheet(o); } }); return; }
    if (d.mvF) return logField(d.mvF, d.v);
    if (d.mvStep) { const input = q('#mvLogMin'); const v = Math.max(0, Math.min(600, (Number(input.value) || 0) + Number(d.mvStep))); input.value = v; return; }
    if ('mvLogSave' in d) return saveLog();
    if ('mvCloseSheet' in d) { closeSheet(t.closest('.mv-sheet-back')); if (st()?.activeView === 'today') renderToday(); return; }
    if (d.mvFace) return saveFace(d.mvFace);
    if (d.mvWell) return saveWell(d.mvWell, d.v, t);
    if ('mvWellnessMore' in d) return openWellnessMore();
    if ('mvTired' in d) return openTired();
    if ('mvWhy' in d) { const card = t.closest('.mv-card'); const open = !card.classList.contains('why-open'); card.classList.toggle('why-open', open); t.setAttribute('aria-expanded', String(open)); t.textContent = open ? 'Ocultar el porqué' : 'Ver por qué'; return; }
    if (d.mvPeriod) { period = Number(d.mvPeriod); return renderEvolution(); }
    if (d.mvEvo) { evoTab = d.mvEvo; return renderEvolution(); }
    if ('mvEvoWeek' in d) { evoTab = 'week'; return go('evolution'); }
    if (d.mvMetric) return openMetric(d.mvMetric);
    if (d.mvRace) return openRace(d.mvRace);
    if (d.mvMarker) return openMarker(d.mvMarker);
    if (d.mvWk) { const ws = Number(d.mvWk) === 0 ? monday() : M.addDays(st().selectedWeekStart, Number(d.mvWk)); return loadDashboard(ws).then(renderWeek).catch(e => toast(e.message, 'error')); }
    if (d.mvLesson) { lessonState = { id: null, answer: null }; return openLesson(d.mvLesson); }
    if (d.mvQuiz) return answerLesson(Number(d.mvQuiz));
    if ('mvQuizRetry' in d) { lessonState.answer = null; return openLesson(lessonState.id); }
    if (d.mvMsg) { qa('.mv-sheet-back:not(.mv-hide)').forEach(o => closeSheet(o, false)); try { state.messageWorkoutId = d.mvMsg; populateMessageWorkoutOptions(); } catch {} go('messages'); setTimeout(() => q('#athleteMessageText')?.focus(), 200); return; }
    if (d.mvRest) { closeSheet(q('#mvTiredSheet'), false); return openLog(d.mvRest, { suggestedStatus: 'skipped' }); }
    if (d.mvLegacySession) { closeSheet(q('#mvSessionSheet'), false); try { openWorkout(d.mvLegacySession); } catch {} return; }
    if (d.mvActivity) { try { openActivity(d.mvActivity); } catch {} return; }
    if ('mvShare' in d) return shareWeekPreview();
    if ('mvRetry' in d) return refreshActive(true);
  });
  // Compartir con vista previa y acción expresa: la tarjeta de la nueva cara (sin notas, dolor ni ubicación).
  // Con la semana indicada, la vista previa se abre y el menú del móvil solo aparece al pulsar «Compartir».
  function shareWeekPreview() {
    const NC = window.RunflowNC;
    if (NC && typeof NC.shareCard === 'function') NC.shareCard(monday());
    else toast('Compartir no está disponible en esta versión.', 'error');
  }

  // ---------- Arranque ----------
  installShell();
  try { history.replaceState({ mv: st()?.activeView || 'today' }, '', location.pathname + location.search); } catch {}
  if (athlete()) { resetForOwner(athlete().id); if (athlete().week?.week_start === monday()) cache.week = athlete().week; renderToday(); }
  if (lsGet('guide') && lsGet('guide').state?.status !== 'finished') { /* la guía se retoma desde el aviso de Hoy */ }
  window.RunflowMovilUI = { renderToday, renderWeek, renderEvolution, renderJourney, renderLearn, openSession, openLog, startGuide, openLesson, cache };
})();
