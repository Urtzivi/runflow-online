/* RunFlow Athlete · «Mis informes» (ene 2027). Solo con el diseño móvil (body.mv-on) y solo informes PUBLICADOS por el
 * entrenador: el servidor filtra por lista cerrada de campos y nunca envía borradores ni el anexo del entrenador.
 * Entradas: aviso en Hoy (una tarjeta con enlaces separados si coinciden varios), Evolución › Mis informes.
 * Periodos: Sesión · Semana · Mes · Mesociclo · Temporada. Sin informes publicados, lo dice. Sin conexión, lo dice. */
(function () {
  'use strict';
  const q = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPES = [['session', 'Sesión'], ['week', 'Semana'], ['month', 'Mes'], ['block', 'Mesociclo'], ['season', 'Temporada']];
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const d = x => { const s = String(x || '').slice(0, 10); return s ? `${Number(s.slice(8, 10))} ${MONTHS[Number(s.slice(5, 7)) - 1]}` : ''; };
  const state = { data: null, loading: null, error: null, type: 'session', selected: {}, hist: { series: null, months: 6, data: null, error: null } };
  const SERIES_LABEL = { LT1: 'LT1', LT2: 'LT2', VT1: 'VT1', VT2: 'VT2', FTP: 'FTP', EFFICIENCY_HR: 'Ritmo a pulso fijo', THRESHOLD_ESTIMATE: 'Umbral estimado (modelo)' };
  const FAMILY_NOTE = { prueba: 'Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.', eficiencia: 'Eficiencia: ritmo en rodajes similares a un pulso fijo. No mide tus umbrales.', estimacion: 'Estimación del modelo de campo con tus carreras. No es una prueba de lactato.' };

  async function load(force = false) {
    if (state.data && !force) return state.data;
    if (state.loading) return state.loading;
    state.loading = fetch('/api/athlete/reports', { credentials: 'same-origin', cache: 'no-store' })
      .then(r => (r.ok ? r.json() : r.json().catch(() => ({})).then(b => { throw new Error(b.error || `Error ${r.status}`); })))
      .then(b => { state.data = b; state.error = null; return b; })
      .catch(e => { state.error = navigator.onLine === false ? 'Sin conexión. Cuando vuelva, toca «Reintentar».' : e.message; return null; })
      .finally(() => { state.loading = null; });
    return state.loading;
  }
  const enabled = () => Boolean(state.data && state.data.enabled);
  const periodLabel = r => {
    const p = r.period || {};
    if (r.type === 'session') return `${d(p.start)} · ${esc(r.headline || 'Sesión')}`;
    if (r.type === 'week') return `${d(p.start)} al ${d(p.end)}`;
    if (r.type === 'month') return `${MONTHS_LONG[Number(String(p.start).slice(5, 7)) - 1]} ${String(p.start).slice(0, 4)}`;
    return `${d(p.start)} al ${d(p.end)}`;
  };
  const typeLabel = t => (TYPES.find(x => x[0] === t) || [t, t])[1];

  // ---------- Piezas ----------
  const hero = r => `<section class="rp-hero"><div class="rp-k">${esc(r.kicker || `${periodLabel(r)}${r.discipline ? '' : ''}`)}</div><h2>${esc(r.headline)}</h2><p>${esc(r.summary)}</p>
    ${(r.facts || []).length ? `<div class="rp-pair">${r.facts.map(([v, k]) => `<div><b>${esc(v)}</b><small>${esc(k)}</small></div>`).join('')}</div>` : ''}</section>`;
  const row = x => `<div class="rp-row"><span>${esc(x.label)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span><b>${esc(x.value)}</b></div>`;
  const STATUS = { dentro: ['En rango', ''], mas_rapida: ['Más rápida', 'amber'], mas_lenta: ['Más lenta', 'amber'], por_encima: ['Por encima', 'amber'], por_debajo: ['Por debajo', 'amber'], sin_medida: ['Sin medida', 'grey'], sin_rango: ['Sin rango', 'grey'] };
  function section(s) {
    if (s.kind === 'change' || s.kind === 'reference') return `<section class="rp-card"><h2>${esc(s.title)}</h2><b class="rp-mark">${s.from ? `<span>${esc(s.from)}</span> → ` : ''}${esc(s.to)}</b>${s.tag ? `<em class="${s.state === 'sin_nueva_evaluacion' || s.state === 'sin_datos' ? 'grey' : ''}">${esc(s.tag)}</em>` : ''}<p>${esc(s.text || '')}</p></section>`;
    if (s.learn) return `<section class="rp-card rp-learn"><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p></section>`;
    if (s.reps) {
      const bars = s.reps.map(x => `<i class="${x.status === 'dentro' ? 'work' : x.status === 'sin_medida' || x.status === 'sin_rango' ? 'grey' : 'hot'}" style="flex:1"></i>`).join('<i class="rest" style="flex:.35"></i>');
      return `<section class="rp-card"><h2>Tus series</h2>${s.range ? `<p>Ritmo previsto de ${esc(s.range)}.</p>` : ''}<div class="rp-series" aria-hidden="true">${bars}</div>
        ${s.reps.map(x => `<div class="rp-row"><span><b>${x.n} · ${esc(x.value)}</b><small>${[x.duration, x.hr].filter(Boolean).map(esc).join(' · ')}</small></span><em class="${(STATUS[x.status] || ['', 'grey'])[1]}">${esc((STATUS[x.status] || [x.status])[0])}</em></div>`).join('')}
        ${s.text ? `<p class="rp-small">${esc(s.text)}</p>` : ''}</section>`;
    }
    return `<section class="rp-card"><h2>${esc(s.title)}</h2>${s.text ? `<p>${esc(s.text)}</p>` : ''}${(s.rows || []).map(row).join('')}</section>`;
  }
  const details = r => (r.details || []).map(x => `<details class="rp-details"><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('');

  // Informe de sesión con la jerarquía móvil: 1 título, 2 resultado, 3 qué queríamos, 4 qué hemos trabajado,
  // 5 explicación breve, 6 qué hemos aprendido (y píldora opcional), 7 detalles técnicos desplegables.
  const Q_ICON = { queriamos: '🎯', trabajado: '🏃', conseguido: '✅', aprender: '💡' };
  const statusBadge = st => (st ? `<div class="rp-status rp-st-${esc(st.code)}" role="status"><span class="rp-st-dot" aria-hidden="true">${esc(st.emoji)}</span><b>${esc(st.label)}</b></div>` : '');
  const pillCard = p => (p ? `<section class="rp-card rp-pill"><div class="rp-k">Píldora · 1 min${p.level > 1 ? ` · nivel ${p.level}` : ''}</div><h2>${esc(p.title)}</h2><p>${esc(p.text)}</p>
    <button type="button" class="mv-btn pale rp-pill-go" data-mv-lesson="${esc(p.lesson || p.id)}">Ver en Aprender</button><p class="rp-small">Opcional: no cuenta para tu cumplimiento.</p></section>` : '');
  const workedCard = w => (w ? `<section class="rp-card rp-worked"><h2>${esc(w.title)}</h2>${(w.rows || []).map(row).join('')}${(w.deviations || []).length ? `<div class="rp-dev"><b>Diferencias con el plan</b>${w.deviations.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}<p class="rp-small">${esc(w.text || '')}</p></section>` : '');
  function sessionHtml(r) {
    const byId = Object.fromEntries((r.questions || []).map(x => [x.id, x]));
    const qCard = (id, cls = '') => byId[id] ? `<section class="rp-card rp-q ${cls}" data-rp-q="${id}"><h2><span aria-hidden="true">${Q_ICON[id]}</span> ${esc(byId[id].q)}</h2><p>${esc(byId[id].a)}</p></section>` : '';
    const tech = (r.sections || []);
    return `<section class="rp-hero rp-hero-s"><div class="rp-k">${esc(periodLabel(r).replace(/ · .*/, ''))}</div><h2>${esc(r.headline)}</h2>${statusBadge(r.status)}</section>
      ${qCard('queriamos')}${qCard('trabajado')}${qCard('conseguido', `rp-q-${esc(r.status ? r.status.code : '')}`)}${qCard('aprender', 'rp-learn')}
      ${pillCard(r.pill)}
      <details class="rp-details rp-more rp-tech"><summary>Ver detalles técnicos</summary><div class="rp-more-body">
        <section class="rp-card"><p>${esc(r.summary || '')}</p>${(r.facts || []).length ? `<div class="rp-pair">${r.facts.map(([v, k]) => `<div><b>${esc(v)}</b><small>${esc(k)}</small></div>`).join('')}</div>` : ''}</section>
        ${tech.map(section).join('')}${details(r)}</div></details>
      <p class="rp-foot">Preparado con datos de RunFlow y revisado por tu entrenador${r.published_at ? ` · publicado el ${d(r.published_at)}` : ''}. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.</p>`;
  }

  function reportHtml(r) {
    if (r.type === 'session' && r.questions) return sessionHtml(r);
    // Orden: 20 segundos (titular, cifras, idea) y después el detalle.
    const main = (r.sections || []).filter(s => ['realizado', 'trabajado', 'objetivos', 'hitos', 'hecho'].includes(s.id) || s.kind).filter(s => !(r.worked && s.id === 'trabajado_periodo'));
    const rest = (r.sections || []).filter(s => !main.includes(s) && !(r.worked && s.id === 'trabajado_periodo'));
    const history = r.type === 'month' && r.history ? `<section class="rp-card rp-history" id="rpHistory" data-discipline="${esc(r.discipline || 'run')}" data-series="${esc((r.history.series || r.history.indicators || []).join(','))}"><h2>Tu historial</h2><p class="rp-small">Cargando…</p></section>` : '';
    return `${hero(r)}${r.status ? statusBadge(r.status) : ''}
      ${r.idea && !(r.sections || []).some(s => s.learn && s.text === r.idea) ? `<section class="rp-card rp-learn"><h2>Qué te llevas</h2><p>${esc(r.idea)}</p></section>` : ''}
      ${workedCard(r.worked)}${pillCard(r.pill)}
      ${main.map(section).join('')}
      <details class="rp-details rp-more"><summary>Ver detalle</summary><div class="rp-more-body">${rest.map(section).join('') || '<p>No hay más detalle para este informe.</p>'}</div></details>
      ${details(r)}${history}
      ${r.share && r.share.available ? `<p class="rp-small">Para compartir verás una vista previa. No incluye ubicaciones, notas ni datos de salud.</p>` : ''}
      <p class="rp-foot">Preparado con datos de RunFlow y revisado por tu entrenador${r.published_at ? ` · publicado el ${d(r.published_at)}` : ''}. Este informe no cambia tu plan ni tus zonas.</p>`;
  }

  // ---------- Historial de 3, 6 y 12 meses (solo cierres publicados) ----------
  async function loadHistory(box) {
    const series = (box.dataset.series || 'LT2').split(',').filter(Boolean);
    if (!state.hist.series || !series.includes(state.hist.series)) state.hist.series = series.includes('LT2') ? 'LT2' : series[0];
    const qs = new URLSearchParams({ discipline: box.dataset.discipline || 'run', series: state.hist.series, months: String(state.hist.months) });
    paintHistory(box, series, null);
    try {
      const r = await fetch(`/api/athlete/reports/history?${qs}`, { credentials: 'same-origin', cache: 'no-store' });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || `Error ${r.status}`);
      state.hist.data = b; state.hist.error = null;
    } catch (e) { state.hist.data = null; state.hist.error = navigator.onLine === false ? 'Sin conexión.' : e.message; }
    if (box.isConnected) paintHistory(box, series, state.hist.data);
  }
  function paintHistory(box, series, h) {
    const mLabel = m => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
    const controls = `<div class="rp-hist-ctl"><label class="rp-k" for="rpHistSeries">Dato</label><select id="rpHistSeries" class="rp-select">${series.map(x => `<option value="${esc(x)}" ${x === state.hist.series ? 'selected' : ''}>${esc(SERIES_LABEL[x] || x)}</option>`).join('')}</select>
      <div class="rp-nav rp-hist-months" role="group" aria-label="Meses">${[3, 6, 12].map(n => `<button type="button" data-rp-months="${n}" aria-pressed="${n === state.hist.months}">${n} meses</button>`).join('')}</div></div>`;
    if (!h) { box.innerHTML = `<h2>Tu historial</h2>${controls}<p class="rp-small">${state.hist.error ? `${esc(state.hist.error)} <button type="button" class="mv-btn pale" data-rp-hist-retry>Reintentar</button>` : 'Cargando…'}</p>`; return; }
    const vals = h.points.filter(p => p.state === 'dato').map(p => p.value);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    // Barra: en ritmo, más corta = más lento; en potencia, más larga = más vatios. Sin dato: hueco visible.
    const width = p => (vals.length < 2 || hi === lo ? 70 : p.unit === 'w' ? 40 + 60 * (p.value - lo) / (hi - lo) : 40 + 60 * (hi - p.value) / (hi - lo));
    const rows = h.points.map(p => `<div class="rp-hist-row${p.state !== 'dato' ? ' gap' : ''}${p.break ? ' brk' : ''}"><span class="rp-hist-m">${esc(mLabel(p.month))}</span>
      ${p.state === 'dato' ? `<span class="rp-hist-bar"><i style="width:${Math.round(width(p))}%"></i></span><b>${esc(p.label)}</b>` : `<span class="rp-hist-gap">${esc(p.text)}</span>`}
      ${p.break ? `<small class="rp-hist-note">${esc(p.break_text)}</small>` : p.delta !== undefined && p.delta !== null ? `<small class="rp-hist-note">${p.delta === 0 ? 'Igual que' : p.unit === 'w' ? `${Math.abs(p.delta)} W ${p.delta > 0 ? 'más' : 'menos'} que` : `${Math.abs(p.delta)} s/km ${p.delta > 0 ? 'más rápido' : 'más lento'} que`} ${esc(mLabel(p.since))}${p.method ? ` · ${esc(p.method)}` : ''}</small>` : p.method ? `<small class="rp-hist-note">${esc(p.method)}${p.protocol ? ` · ${esc(p.protocol)}` : ''}</small>` : ''}</div>`).join('');
    box.innerHTML = `<h2>Tu historial</h2>${controls}<p class="rp-small">${esc(FAMILY_NOTE[h.family] || '')}</p><div class="rp-hist" aria-live="polite">${rows}</div>
      <p class="rp-small">Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.</p>`;
  }

  // ---------- Vista ----------
  async function render() {
    const host = q('#mvReports'); if (!host) return;
    const paint = () => {
      if (state.error && !state.data) { host.innerHTML = `<div class="mv-intro"><h1>Mis informes</h1></div><section class="rp-card"><p>${esc(state.error)}</p><button type="button" class="mv-btn pale" data-rp-retry>Reintentar</button></section>`; return; }
      if (!state.data) { host.innerHTML = '<div class="mv-intro"><h1>Mis informes</h1></div><section class="rp-card" aria-busy="true"><p>Cargando…</p></section>'; return; }
      if (!enabled()) { host.innerHTML = '<div class="mv-intro"><h1>Mis informes</h1></div><section class="rp-card"><p>Los informes todavía no están activados en tu cuenta.</p></section>'; return; }
      const list = state.data.reports.filter(r => r.type === state.type);
      const sel = list.find(r => r.id === state.selected[state.type]) || list[0] || null;
      host.innerHTML = `<div class="mv-intro"><h1>Mis informes</h1><p>Lo que buscábamos, lo que hiciste y lo que está cambiando.</p></div>
        <nav class="rp-nav" aria-label="Periodo">${TYPES.map(([t, l]) => `<button type="button" data-rp-type="${t}" aria-pressed="${t === state.type}">${l}</button>`).join('')}</nav>
        ${list.length > 1 ? `<label class="rp-k" for="rpPick">Elige ${typeLabel(state.type).toLowerCase()}</label><select id="rpPick" class="rp-select">${list.map(r => `<option value="${esc(r.id)}" ${sel && r.id === sel.id ? 'selected' : ''}>${esc(periodLabel(r))}</option>`).join('')}</select>` : ''}
        <div id="rpBody" aria-live="polite">${sel ? reportHtml(sel) : `<section class="rp-card"><p>Todavía no tienes informes de ${typeLabel(state.type).toLowerCase()} publicados. Aparecerán aquí cuando tu entrenador los revise.</p></section>`}</div>`;
      if (sel) markRead(sel.id);
      const hb = q('#rpHistory', host); if (hb) loadHistory(hb);
    };
    paint();
    await load();
    paint();
    markNav();
  }
  function markNav() { document.querySelectorAll('[data-mv-go]').forEach(b => { if (b.dataset.mvGo === 'evolution') b.setAttribute('aria-current', 'page'); else if (b.closest('.mv-nav')) b.removeAttribute('aria-current'); }); }
  function markRead(reportId) {
    const ids = (state.data.notices || []).filter(n => n.report_id === reportId).map(n => n.id);
    if (!ids.length) return;
    state.data.notices = state.data.notices.filter(n => !ids.includes(n.id));
    fetch('/api/athlete/report-notices/read', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {});
  }
  function open(type, id) {
    if (type) state.type = type;
    if (id) state.selected[state.type] = id;
    if (typeof window.switchView === 'function') { window.switchView('reports'); try { history.pushState({ mv: 'reports' }, '', location.pathname + location.search); } catch {} }
  }

  // ---------- Entradas: Hoy (aviso) y Evolución ----------
  function noticeCard() {
    if (!enabled()) return '';
    const notices = state.data.notices || [];
    if (!notices.length) return '';
    const byId = Object.fromEntries(state.data.reports.map(r => [r.id, r]));
    const items = notices.map(n => byId[n.report_id]).filter(Boolean);
    if (!items.length) return '';
    return `<section class="mv-card rp-notice" id="rpNotice"><div class="mv-kicker">Informe${items.length > 1 ? 's' : ''} de tu entrenador</div><h2>${items.length === 1 ? 'Tienes un informe nuevo' : `Tienes ${items.length} informes nuevos`}</h2>
      <div class="rp-links">${items.map(r => `<button type="button" class="mv-btn pale" data-rp-open="${esc(r.type)}" data-rp-id="${esc(r.id)}">${esc(typeLabel(r.type))} · ${esc(r.type === 'session' ? d(r.period.start) : periodLabel(r))}</button>`).join('')}</div></section>`;
  }
  function injectToday() {
    const host = q('#mvToday'); if (!host || !host.children.length) return;
    const html = noticeCard();
    const cur = q('#rpNotice', host);
    if (!html) { cur?.remove(); return; }
    if (cur) return;
    const anchor = host.querySelector('.mv-intro');
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    (anchor ? anchor.nextSibling : host.firstChild) ? host.insertBefore(tmp.firstElementChild, anchor ? anchor.nextSibling : host.firstChild) : host.appendChild(tmp.firstElementChild);
  }
  function injectEvolution() {
    const host = q('#mvEvolution'); if (!host || !host.children.length || q('#rpEvoEntry', host) || !enabled()) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'rpEvoEntry'; btn.className = 'mv-card rp-entry'; btn.dataset.rpOpen = 'month';
    btn.setAttribute('aria-label', 'Mis informes: umbrales del mes, sesiones, semanas, bloques y temporada');
    const n = (state.data.reports || []).length;
    btn.innerHTML = `<div class="mv-row"><h2>Mis informes</h2><span class="mv-link">Ver</span></div><p class="mv-mut">Umbrales del mes, sesiones, semanas, bloques y temporada${n ? ` · ${n} publicado${n === 1 ? '' : 's'}` : ''}.</p>`;
    const seg = host.querySelector('.mv-seg');
    seg ? seg.after(btn) : host.appendChild(btn);
  }
  function observe(id, fn) {
    const el = q(id); if (!el || el.__rp) return;
    el.__rp = true;
    new MutationObserver(() => { if (state.data) fn(); }).observe(el, { childList: true });
  }

  function install() {
    if (!document.body.classList.contains('mv-on') || !window.RunflowMovilUI) return false;
    const shell = q('main.athlete-v2-shell'); if (!shell) return false;
    if (!q('#reportsView')) {
      const section = document.createElement('section'); section.id = 'reportsView'; section.className = 'athlete-v2-view';
      section.innerHTML = '<div id="mvReports" class="mv-host mv-page"></div>';
      shell.insertBefore(section, q('#profileView') || null);
    }
    const original = window.switchView;
    if (typeof original === 'function' && !original.__rp) {
      const wrapped = function (name, ...rest) { const out = original.call(this, name, ...rest); if (name === 'reports') render(); return out; };
      wrapped.__rp = true; wrapped.__mv = original.__mv; window.switchView = wrapped;
    }
    observe('#mvToday', injectToday); observe('#mvEvolution', injectEvolution);
    load().then(() => { injectToday(); injectEvolution(); });
    return true;
  }
  document.addEventListener('click', e => {
    const hm = e.target.closest('[data-rp-months],[data-rp-hist-retry]');
    if (hm) { if (hm.dataset.rpMonths) state.hist.months = Number(hm.dataset.rpMonths); const hb = q('#rpHistory'); if (hb) loadHistory(hb).then(() => q(`[data-rp-months="${state.hist.months}"]`)?.focus({ preventScroll: true })); return; }
    const t = e.target.closest('[data-rp-type],[data-rp-open],[data-rp-retry]'); if (!t) return;
    if (t.dataset.rpType) { state.type = t.dataset.rpType; render().then(() => q(`[data-rp-type="${state.type}"]`)?.focus({ preventScroll: true })); return; }
    if (t.dataset.rpOpen) { open(t.dataset.rpOpen, t.dataset.rpId || null); return; }
    if ('rpRetry' in t.dataset) { state.data = null; render(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'rpHistSeries') { state.hist.series = e.target.value; const hb = q('#rpHistory'); if (hb) loadHistory(hb).then(() => q('#rpHistSeries')?.focus({ preventScroll: true })); return; } if (e.target.id === 'rpPick') { state.selected[state.type] = e.target.value; render().then(() => q('#rpPick')?.focus({ preventScroll: true })); } });
  window.addEventListener('popstate', e => { if (e.state?.mv === 'reports') setTimeout(render, 0); });
  window.addEventListener('online', () => { if (state.error) { state.data = null; load().then(() => { injectToday(); injectEvolution(); }); } });
  let tries = 0;
  const boot = () => { if (!install() && ++tries < 40) setTimeout(boot, 250); };
  boot();
  window.RunflowReportsUI = { render, open, load, state, loadHistory };
})();
