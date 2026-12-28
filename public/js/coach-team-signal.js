// RunFlow Coach · «Cómo llega hoy el equipo» arriba de «Para revisar»: la señal del día de cada atleta
// (Aprieta · Normal · Suave · Descansa) con el porqué, sueño y pulso en reposo frente a lo normal de cada uno,
// los hábitos de la semana y el consejo para la sesión de hoy. Desde aquí se eligen los hábitos de cada atleta.
(function () {
  'use strict';
  const q = (sel, root = document) => root.querySelector(sel);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const LCOLOR = { aprieta: ['#EEF9C9', '#3F5A0A'], normal: ['#E2F1E4', '#24672F'], suave: ['#FDF1DC', '#8A5A0B'], descansa: ['#FBE3E1', '#9E2A22'] };
  const LABEL = { aprieta: 'Aprieta', normal: 'Normal', suave: 'Suave', descansa: 'Descansa' };
  const state = { data: null, at: 0, loading: false, error: '' };

  async function api(url, options) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...(options || {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Error ${response.status}`);
    return data;
  }

  function styles() {
    if (q('#rtsStyles')) return;
    const st = document.createElement('style'); st.id = 'rtsStyles';
    st.textContent = `
      #rtsTeam{margin-bottom:16px}#rtsTeam .rts-scroll{overflow-x:auto}#rtsTeam table{width:100%;border-collapse:collapse;font-size:13.5px}
      #rtsTeam th{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#5C665F;text-align:left;padding:8px;border-bottom:1px solid #E3E6DE;font-weight:700}
      #rtsTeam td{white-space:normal;padding:10px 8px;border-bottom:1px solid #E3E6DE;vertical-align:middle}
      #rtsTeam tr:last-child td{border-bottom:0}
      #rtsTeam .mut{color:#5C665F}#rtsTeam .warn{color:#B5740C;font-weight:700}
      .rts-tag{border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;white-space:nowrap;display:inline-block}
      .rts-legend{display:flex;gap:12px;font-size:12px;color:#5C665F}.rts-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
      .rts-btn{border:1px solid #E3E6DE;background:#fff;border-radius:10px;padding:6px 10px;font:600 12.5px Inter,sans-serif;cursor:pointer}
      .rts-btn.lime{background:#C6F24E;border-color:#C6F24E}
      .rts-how{font-size:13px;line-height:1.55;color:#2C3530;margin-top:10px}
      .rts-modal{position:fixed;inset:0;background:rgba(23,32,28,.45);display:flex;align-items:center;justify-content:center;z-index:9999}
      .rts-modal>div{background:#fff;border-radius:20px;padding:22px;width:min(560px,94vw);max-height:90vh;overflow:auto;display:flex;flex-direction:column;gap:10px}
      .rts-row{display:grid;grid-template-columns:1fr 1fr 30px;gap:8px}
      .rts-row input{border:1px solid #E3E6DE;border-radius:10px;padding:8px 10px;font:14px Inter,sans-serif}
      .rts-sug{display:flex;gap:6px;flex-wrap:wrap}
    `;
    document.head.appendChild(st);
  }

  async function load(force = false) {
    if (state.loading || (!force && state.data && Date.now() - state.at < 5 * 60000)) return;
    state.loading = true;
    try { state.data = await api(`/api/coach/team-signal${force ? '?refresh=1' : ''}`); state.at = Date.now(); state.error = ''; }
    catch (error) { state.error = error.message; }
    state.loading = false;
    paint();
  }

  const reason = (a, key) => (a.signal?.reasons || []).find(r => r.key === key) || {};
  function whyText(a) {
    const s = a.signal || {};
    if (a.error) return a.error;
    if (!s.level) return a.intervals_status === 'connected' ? 'Aún no han llegado los datos de hoy' : 'Sin reloj conectado y sin chequeo hoy';
    const bad = (s.reasons || []).filter(r => r.status === 'warn' || r.status === 'bad');
    if (!bad.length) return s.has_device ? 'Todo en su normal' : `Solo su chequeo: ${reason(a, 'checkin').value || '—'}`;
    return bad.map(r => (r.key === 'rhr' ? `Pulso ${r.diff} por encima de lo normal` : r.key === 'sleep' ? `Sueño ${Math.round(Math.abs(r.diff || 0) / 6) / 10} h por debajo` : r.key === 'hrv' ? 'Variabilidad baja' : r.key === 'form' ? 'Mucha carga acumulada' : 'Se siente mal')).join(' · ');
  }
  function valueCell(r) {
    if (!r.value) return '<span class="mut">—</span>';
    return `<span class="${r.status === 'warn' || r.status === 'bad' ? 'warn' : ''}">${esc(r.value)}</span>${r.normal !== null && r.normal !== undefined ? ` <span class="mut">(${esc(r.normal)})</span>` : ''}`;
  }

  function paint() {
    const review = q('#summaryView');
    if (!review || !review.classList.contains('active')) return;
    const main = review;
    styles();
    let box = q('#rtsTeam');
    if (!box) {
      box = document.createElement('section'); box.id = 'rtsTeam'; box.className = 'rd-card';
      const grid = q('#rdReviewGrid');
      if (grid) grid.before(box); else main.prepend(box);
    }
    const list = state.data?.athletes || [];
    const anyHrv = list.some(a => reason(a, 'hrv').value);
    if (!list.length && !state.error) { box.innerHTML = '<p class="rd-eyebrow">Cómo llega hoy el equipo</p><p class="rd-muted">Cargando…</p>'; return; }
    box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><p class="rd-eyebrow" style="margin:0">Cómo llega hoy el equipo</p>
      <span class="rts-legend">${Object.keys(LABEL).map(l => `<span><i style="background:${l === 'aprieta' ? '#C6F24E' : LCOLOR[l][1]}"></i>${LABEL[l]}</span>`).join('')}<button type="button" class="rts-btn" data-rts-refresh>↻</button></span></div>
      ${state.error ? `<p class="rd-muted">${esc(state.error)}</p>` : ''}
      <div class="rts-scroll"><table><thead><tr><th>Atleta</th><th>Señal</th><th>Por qué</th><th>Sueño</th><th>Pulso reposo</th>${anyHrv ? '<th>Variab.</th>' : ''}<th>Hábitos semana</th><th>Sesión de hoy</th><th></th></tr></thead><tbody>
      ${list.map(a => {
        const s = a.signal || {};
        const [bg, fg] = s.level ? LCOLOR[s.level] : ['#ECEEE8', '#5C665F'];
        const sess = a.session;
        const adv = a.advice && a.advice.cut ? ` → <b>${a.advice.minutes ? `${a.advice.minutes}'` : 'suave'}</b>` : '';
        const hab = a.habits && a.habits.count ? `${a.habits.week_pct ?? 0} %` : '<span class="mut">sin hábitos</span>';
        return `<tr><td><b>${esc(a.display_name)}</b></td>
          <td><span class="rts-tag" style="background:${bg};color:${fg}">${s.level ? LABEL[s.level] : 'Sin datos'}</span></td>
          <td style="min-width:180px">${esc(whyText(a))}</td>
          <td style="white-space:nowrap">${valueCell(reason(a, 'sleep'))}</td>
          <td style="white-space:nowrap">${valueCell(reason(a, 'rhr'))}</td>
          ${anyHrv ? `<td>${reason(a, 'hrv').value ? valueCell(reason(a, 'hrv')) : '<span class="mut">no llega</span>'}</td>` : ''}
          <td>${hab}</td>
          <td>${sess ? `${esc(sess.title || 'Sesión')}${sess.planned_duration_min && !/min/i.test(sess.title || '') ? ` ${sess.planned_duration_min}'` : ''}${sess.done ? ' <span class="mut">(hecha)</span>' : adv}${a.advice && a.advice.cut && !sess.done ? `<br><small class="mut">${esc(a.advice.text)}</small>` : ''}` : '<span class="mut">—</span>'}</td>
          <td><button type="button" class="rts-btn" data-rts-habits="${esc(a.id)}" data-name="${esc(a.display_name)}">Hábitos</button></td></tr>`;
      }).join('')}</tbody></table></div>
      <details class="rts-how"><summary style="cursor:pointer;font-weight:700">Cómo se calcula la señal</summary>
        Cada dato se compara con <b>lo normal de ese atleta</b> en sus últimos 30 días (entre paréntesis):<br>
        · Pulso en reposo 3 o más por encima → baja un nivel; 6 o más → dos.<br>
        · Sueño 1 h 30 por debajo de lo normal → baja un nivel.<br>
        · Variabilidad del pulso un 15 % por debajo → baja un nivel (solo si el reloj la manda).<br>
        · Forma por debajo de −20 o chequeo de la mañana 1-2/5 → baja un nivel.<br>
        · Sin avisos, forma fresca (más de +5) y sueño normal → <b>Aprieta</b>.<br>
        El atleta ve lo mismo en su app (Hoy) con el consejo para la sesión. <b>El plan no cambia solo</b>: si quieres recortar la sesión, cámbiala tú en su calendario.</details>`;
  }

  // ---------- Editor de hábitos ----------
  async function openHabits(id, name) {
    styles();
    let data;
    try { data = await api(`/api/coach/athletes/${encodeURIComponent(id)}/habits`); } catch (error) { console.warn('[equipo] hábitos', error.message); return; }
    const wrap = document.createElement('div'); wrap.className = 'rts-modal';
    let items = (data.habits || []).map(h => ({ id: h.id, label: h.label, detail: h.detail || '' }));
    const render = () => {
      wrap.innerHTML = `<div><h2 style="margin:0;font-family:Manrope,Inter;font-weight:800">Hábitos de ${esc(name)}</h2>
        <p class="rd-muted" style="margin:0">Hasta 6. Le salen en Hoy de su app para marcarlos cada día. Lo que ya ha marcado se conserva.</p>
        ${items.map((h, i) => `<div class="rts-row"><input data-i="${i}" data-k="label" maxlength="60" placeholder="Hábito" value="${esc(h.label)}"><input data-i="${i}" data-k="detail" maxlength="80" placeholder="Detalle (opcional)" value="${esc(h.detail)}"><button type="button" class="rts-btn" data-del="${i}" aria-label="Quitar">✕</button></div>`).join('') || '<p class="rd-muted">Todavía no tiene hábitos.</p>'}
        ${items.length < 6 ? `<div><p class="rd-eyebrow" style="margin:6px 0">Añadir</p><div class="rts-sug">${(data.suggestions || []).filter(s => !items.some(h => h.label === s.label)).map((s, i) => `<button type="button" class="rts-btn" data-sug="${i}">+ ${esc(s.label)}</button>`).join('')}<button type="button" class="rts-btn" data-new>+ Otro</button></div></div>` : ''}
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button type="button" class="rts-btn" data-close>Cancelar</button><button type="button" class="rts-btn lime" data-save>Guardar</button></div></div>`;
      const sugs = (data.suggestions || []).filter(s => !items.some(h => h.label === s.label));
      wrap.querySelectorAll('input').forEach(inp => inp.oninput = () => { items[Number(inp.dataset.i)][inp.dataset.k] = inp.value; });
      wrap.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { items.splice(Number(b.dataset.del), 1); render(); });
      wrap.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => { const s = sugs[Number(b.dataset.sug)]; items.push({ id: '', label: s.label, detail: s.detail || '' }); render(); });
      wrap.querySelector('[data-new]')?.addEventListener('click', () => { items.push({ id: '', label: '', detail: '' }); render(); });
      wrap.querySelector('[data-close]').onclick = () => wrap.remove();
      wrap.querySelector('[data-save]').onclick = async e => {
        e.target.disabled = true; e.target.textContent = 'Guardando…';
        try { await api(`/api/coach/athletes/${encodeURIComponent(id)}/habits`, { method: 'PUT', body: JSON.stringify({ habits: items.filter(h => h.label.trim()) }) }); wrap.remove(); load(true); }
        catch (error) { e.target.disabled = false; e.target.textContent = error.message; }
      };
    };
    wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
    render();
    document.body.appendChild(wrap);
  }

  document.addEventListener('click', e => {
    const h = e.target.closest('[data-rts-habits]'); if (h) { openHabits(h.dataset.rtsHabits, h.dataset.name); return; }
    if (e.target.closest('[data-rts-refresh]')) load(true);
  });
  function tick() {
    const review = q('#summaryView');
    if (!review || !review.classList.contains('active')) return;
    load();
    const grid = q('#rdReviewGrid');
    if (!q('#rtsTeam') || (grid && q('#rtsTeam').nextElementSibling !== grid)) { q('#rtsTeam')?.remove(); paint(); }
  }
  setInterval(tick, 1500);
  setTimeout(tick, 800);
}());
