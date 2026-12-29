// RunFlow Athlete · Planificador V2: pregunta del día siguiente («¿Cómo estás hoy?»).
// Solo aparece si el servidor tiene el Planificador V2 encendido y hay una sesión de ayer
// (o de antes de ayer, tras una bajada o fuerza nueva) sin contestar. Sin IA: tres toques y enviar.
(function () {
  'use strict';
  const NC = window.RunflowNC;
  if (!NC) return;
  const esc = NC.esc || (s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  const PAIN = [{ v: 0, t: 'Nada' }, { v: 2, t: '1-2' }, { v: 4, t: '3-4' }, { v: 6, t: '5-6' }, { v: 8, t: '7 o más' }];
  let ticket = 0;

  function styles() {
    if (document.getElementById('rfv2Styles')) return;
    const st = document.createElement('style'); st.id = 'rfv2Styles';
    st.textContent = `
      .rfv2-q{margin:12px 0 6px;font-weight:700;font-size:14px}
      .rfv2-opts{display:flex;gap:6px;flex-wrap:wrap}
      .rfv2-opts button{border:2px solid #C9CEC4;border-radius:12px;padding:8px 12px;font:600 14px Inter,sans-serif;background:#fff;color:#17201C;min-width:52px}
      .rfv2-opts button[aria-pressed="true"]{background:#17201C;border-color:#17201C;color:#F3F4EF}
      .rfv2-msg{margin-top:10px;font-size:13.5px}
    `;
    document.head.appendChild(st);
  }

  async function api(url, options) {
    const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...(options || {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo enviar.');
    return data;
  }

  function cardHtml(item) {
    const when = item.window === 48 ? 'Hace dos días' : 'Ayer';
    const group = (name, label, opts) => `<div class="rfv2-q" id="rfv2-${name}-l">${label}</div>
      <div class="rfv2-opts" role="group" aria-labelledby="rfv2-${name}-l">${opts.map(o => `<button type="button" data-rfv2-${name}="${o.v}" aria-pressed="false">${esc(o.t)}</button>`).join('')}</div>`;
    return `<section class="nc-card" data-rfv2="${esc(item.workout_id)}:${item.window}">
      <h3 style="margin:0">¿Cómo estás hoy?</h3>
      <p class="nc-mut" style="margin:4px 0 0">${when} hiciste «${esc(item.title)}». Contesta en diez segundos: con esto se decide la semana que viene.</p>
      ${group('pain', 'Dolor o molestia ahora (0 = nada, 10 = mucho)', PAIN)}
      ${group('fn', '¿Andas y subes escaleras con normalidad?', [{ v: 'yes', t: 'Sí' }, { v: 'no', t: 'No' }])}
      ${group('stiff', '¿Notas las piernas rígidas?', [{ v: 'no', t: 'No' }, { v: 'yes', t: 'Sí' }])}
      <button type="button" class="nc-btn" data-rfv2-send disabled style="margin-top:14px">Enviar</button>
      <div class="rfv2-msg" role="status" aria-live="polite"></div>
    </section>`;
  }

  function wire(card, item) {
    const state = { pain: null, fn: 'yes', stiff: 'no' };
    const send = card.querySelector('[data-rfv2-send]');
    const msg = card.querySelector('.rfv2-msg');
    const pick = (name, value) => {
      state[name] = value;
      card.querySelectorAll(`[data-rfv2-${name}]`).forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute(`data-rfv2-${name}`) === String(value))));
      send.disabled = state.pain === null;
    };
    pick('fn', 'yes'); pick('stiff', 'no');
    card.addEventListener('click', event => {
      const b = event.target.closest('button'); if (!b) return;
      for (const name of ['pain', 'fn', 'stiff']) if (b.hasAttribute(`data-rfv2-${name}`)) pick(name, name === 'pain' ? Number(b.getAttribute(`data-rfv2-${name}`)) : b.getAttribute(`data-rfv2-${name}`));
    });
    send.addEventListener('click', async () => {
      send.disabled = true; msg.textContent = 'Enviando…';
      try {
        const out = await api('/api/athlete/v2/followups', { method: 'POST', body: JSON.stringify({ workout_id: item.workout_id, window: item.window, pain: state.pain, function_ok: state.fn === 'yes', stiffness: state.stiff === 'yes' }) });
        card.querySelectorAll('.rfv2-opts, [data-rfv2-send]').forEach(el => el.remove());
        msg.textContent = out.message || 'Gracias.';
      } catch (error) { msg.textContent = error.message; send.disabled = false; }
    });
  }

  async function enhance(detail) {
    const host = detail?.host || document.querySelector('#ncToday'); if (!host) return;
    const mine = ++ticket;
    let data;
    try { data = await api('/api/athlete/v2/followups'); } catch { return; }
    if (mine !== ticket || !host.isConnected || !data.enabled || !data.items?.length) return;
    styles();
    host.querySelectorAll('[data-rfv2]').forEach(el => el.remove());
    const item = data.items[0];
    const box = document.createElement('div'); box.innerHTML = cardHtml(item);
    const card = box.firstElementChild;
    host.prepend(card);
    wire(card, item);
  }

  document.addEventListener('runflow:nc-today', e => { enhance(e.detail).catch(error => console.warn('[v2] seguimiento', error)); });
  // Si «Hoy» ya se pintó antes de cargar este archivo, se añade la tarjeta ahora.
  if (document.querySelector('#ncToday')) enhance({ host: document.querySelector('#ncToday') }).catch(() => {});
})();
