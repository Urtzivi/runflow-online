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
  const state = { data: null, loading: null, error: null, type: 'session', selected: {} };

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

  function reportHtml(r) {
    // Orden: 20 segundos (titular, cifras, idea) y después el detalle.
    const main = (r.sections || []).filter(s => ['realizado', 'trabajado', 'objetivos', 'hitos', 'hecho'].includes(s.id) || s.kind);
    const rest = (r.sections || []).filter(s => !main.includes(s));
    const history = r.type === 'month' && r.history ? `<p class="rp-small">Historial de ${r.history.available.join(', ')} meses: se mostrará con cada cierre mensual publicado.</p>` : '';
    return `${hero(r)}
      ${r.idea && !(r.sections || []).some(s => s.learn && s.text === r.idea) ? `<section class="rp-card rp-learn"><h2>Qué te llevas</h2><p>${esc(r.idea)}</p></section>` : ''}
      ${main.map(section).join('')}
      <details class="rp-details rp-more"><summary>Ver detalle</summary><div class="rp-more-body">${rest.map(section).join('') || '<p>No hay más detalle para este informe.</p>'}</div></details>
      ${details(r)}${history}
      ${r.share && r.share.available ? `<p class="rp-small">Para compartir verás una vista previa. No incluye ubicaciones, notas ni datos de salud.</p>` : ''}
      <p class="rp-foot">Preparado con datos de RunFlow y revisado por tu entrenador${r.published_at ? ` · publicado el ${d(r.published_at)}` : ''}. Este informe no cambia tu plan ni tus zonas.</p>`;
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
    const t = e.target.closest('[data-rp-type],[data-rp-open],[data-rp-retry]'); if (!t) return;
    if (t.dataset.rpType) { state.type = t.dataset.rpType; render().then(() => q(`[data-rp-type="${state.type}"]`)?.focus({ preventScroll: true })); return; }
    if (t.dataset.rpOpen) { open(t.dataset.rpOpen, t.dataset.rpId || null); return; }
    if ('rpRetry' in t.dataset) { state.data = null; render(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'rpPick') { state.selected[state.type] = e.target.value; render().then(() => q('#rpPick')?.focus({ preventScroll: true })); } });
  window.addEventListener('popstate', e => { if (e.state?.mv === 'reports') setTimeout(render, 0); });
  window.addEventListener('online', () => { if (state.error) { state.data = null; load().then(() => { injectToday(); injectEvolution(); }); } });
  let tries = 0;
  const boot = () => { if (!install() && ++tries < 40) setTimeout(boot, 250); };
  boot();
  window.RunflowReportsUI = { render, open, load, state };
})();
