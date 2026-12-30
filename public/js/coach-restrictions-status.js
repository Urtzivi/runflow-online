// RunFlow Coach · ficha › Salud y objetivos: restricciones del entrenador y «sin restricciones» confirmado.
// - Muestra el estado que usa el Decision Engine (activas / sin restricciones confirmado / sin confirmar).
// - El entrenador confirma «sin restricciones»: queda con fecha, autor y caducidad; una restricción nueva lo anula.
// - Solo el entrenador escribe (ruta /api/coach/…); los asistentes nunca.
(() => {
  'use strict';
  if (window.__rfCoachRestrictionsStatus) return;
  window.__rfCoachRestrictionsStatus = true;
  const q = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
  const day = iso => (iso ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' }).format(new Date(`${String(iso).slice(0, 10)}T12:00:00Z`)) : '');
  const VALID_DAYS = 84;
  const state = { athleteId: '', list: null, busy: false, error: '' };
  const selected = () => q('#athleteSelect')?.value || '';

  async function api(url, options = {}) {
    const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
    return d;
  }
  const addDays = (iso, n) => { const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

  // Mismo criterio que coach-restrictions.js (servidor): se muestra, la decisión la toma el servidor.
  function summary(list) {
    const t = today();
    const active = list.filter(r => r.kind === 'restriction' && r.status === 'active' && (!r.start_date || r.start_date <= t));
    const nones = list.filter(r => r.kind === 'none_confirmed' && r.status === 'active').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    const none = nones[nones.length - 1] || null;
    const lastRestriction = list.filter(r => r.kind === 'restriction').map(r => String(r.created_at || r.start_date || '').slice(0, 10)).sort().pop() || null;
    const at = none ? String(none.created_at).slice(0, 10) : null;
    const expires = at ? addDays(at, VALID_DAYS) : null;
    let noneState = null;
    if (none) noneState = active.length ? 'superseded' : lastRestriction && lastRestriction > at ? 'superseded' : expires < t ? 'expired' : 'valid';
    return { active, none, at, expires, noneState };
  }

  function paint() {
    const box = q('#rfRestrictionsStatus');
    if (!box) return;
    if (!state.athleteId) { box.innerHTML = ''; return; }
    if (state.list === null) { box.innerHTML = '<span class="muted small">Cargando restricciones…</span>'; return; }
    const s = summary(state.list);
    const rows = s.active.map(r => `<li><strong>${esc(r.text)}</strong> <span class="muted small">(${esc((r.scope || []).join(', '))}${r.no_increase ? ' · no aumentar' : ''} · desde ${esc(day(r.start_date))})</span></li>`).join('');
    let status;
    if (s.active.length) status = `<p class="small"><strong>${s.active.length} restricción(es) vigente(s)</strong>: el plan se ajusta a ellas.</p><ul class="small">${rows}</ul>`;
    else if (s.noneState === 'valid') status = `<p class="small">✓ <strong>Sin restricciones</strong> confirmado el ${esc(day(s.at))}${s.none.author ? ' por el entrenador' : ''}. Válido hasta el ${esc(day(s.expires))} o hasta que registres una restricción.</p>`;
    else if (s.noneState === 'expired') status = `<p class="small">⚠ La confirmación «sin restricciones» del ${esc(day(s.at))} <strong>caducó</strong> el ${esc(day(s.expires))}. Mientras no se confirme, no hay progresión automática.</p>`;
    else if (s.noneState === 'superseded') status = `<p class="small">⚠ La confirmación «sin restricciones» del ${esc(day(s.at))} quedó <strong>anulada</strong> por una restricción posterior.</p>`;
    else status = '<p class="small">⚠ <strong>Sin confirmar</strong>: no consta si tiene restricciones. Mientras no se confirme, no hay progresión automática.</p>';
    const history = state.list.filter(r => r.kind === 'none_confirmed').slice(-3).reverse().map(r => `<li>${esc(day(r.created_at))} · ${esc(r.text)}</li>`).join('');
    box.innerHTML = `${status}
      ${s.active.length ? '' : `<label class="small" style="display:block;margin-top:8px">Nota (opcional)<input id="rfNoneNote" type="text" maxlength="200" placeholder="p. ej. revisado en la entrevista"></label>
      <button id="rfConfirmNone" class="btn" type="button" ${state.busy ? 'disabled' : ''}>Confirmar «sin restricciones» hoy</button>`}
      ${state.error ? `<p class="small" style="color:#b42318">${esc(state.error)}</p>` : ''}
      ${history ? `<details class="small" style="margin-top:8px"><summary>Historial de confirmaciones</summary><ul>${history}</ul></details>` : ''}`;
    q('#rfConfirmNone')?.addEventListener('click', confirmNone);
  }

  async function load(id) {
    state.athleteId = id; state.list = null; state.error = ''; paint();
    if (!id) return;
    try { const d = await api(`/api/coach/assistant-restrictions/${encodeURIComponent(id)}`); if (state.athleteId === id) state.list = d.restrictions || []; }
    catch (e) { if (state.athleteId === id) { state.list = []; state.error = `No se pudieron leer las restricciones: ${e.message}`; } }
    paint();
  }

  async function confirmNone() {
    if (state.busy || !state.athleteId) return;
    state.busy = true; state.error = ''; paint();
    try {
      await api(`/api/coach/assistant-restrictions/${encodeURIComponent(state.athleteId)}/confirm-none`, { method: 'POST', body: JSON.stringify({ note: q('#rfNoneNote')?.value || '' }) });
      state.busy = false; await load(state.athleteId);
    } catch (e) { state.busy = false; state.error = e.message; paint(); }
  }

  function mount() {
    const anchor = q('#currentIssues')?.closest('label');
    if (!anchor || q('#rfRestrictionsStatus')) return Boolean(q('#rfRestrictionsStatus'));
    const wrap = document.createElement('div');
    wrap.className = 'rf-restrictions-status';
    wrap.style.cssText = 'margin-top:12px;padding:10px 12px;border:1px solid var(--line, #e3e6ea);border-radius:10px';
    wrap.innerHTML = '<strong class="small">Restricciones del entrenador</strong><div id="rfRestrictionsStatus"></div>';
    anchor.insertAdjacentElement('afterend', wrap);
    return true;
  }

  function tick() {
    const mounted = mount();
    const id = selected();
    if (mounted && id !== state.athleteId) load(id);
  }
  document.addEventListener('change', e => { if (e.target && e.target.id === 'athleteSelect') setTimeout(tick, 50); });
  setInterval(tick, 1500);
  tick();
  window.__rfRestrictionsSummary = summary;
})();
