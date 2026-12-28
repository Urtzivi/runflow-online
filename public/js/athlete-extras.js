// RunFlow Athlete · señal del día, hábitos, mapa del recorrido, comparar recorridos y «Mi año».
// Capa encima de athlete-nueva-cara.js (usa sus eventos runflow:nc-today / nc-activity / nc-evolution y window.RunflowNC).
// · Hoy: la tarjeta «Cómo llegas hoy» (Aprieta · Normal · Suave · Descansa, con el porqué y los últimos 14 días),
//   el consejo para la sesión de hoy y los hábitos que ha puesto el coach.
// · Actividad: mapa del recorrido (sin los primeros y últimos 500 m) y «Comparar con otra vez» si se repite el recorrido.
// · Evolución: botón «Mi año» con la tarjeta para compartir.
(function () {
  'use strict';
  const NC = window.RunflowNC, S = window.RunflowDailySignal, R = window.RunflowRoute, I = window.RunflowInsights;
  if (!NC || !S || !R) return;
  const q = (sel, root = document) => root.querySelector(sel);
  const esc = NC.esc;
  const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const cache = { signal: null, signalAt: 0, habits: null, habitsAt: 0, routes: {} };
  const LCOLOR = { aprieta: '#C6F24E', normal: '#3E9B4F', suave: '#E9A23B', descansa: '#D9534A' };
  const LTEXT = { aprieta: '#C6F24E', normal: '#7BC98A', suave: '#E9A23B', descansa: '#F08A84' };
  const DOT = { ok: '#3E9B4F', warn: '#E9A23B', bad: '#D9534A', none: '#C9CEC4' };
  const ZONE = { 1: '#9DC1DD', 2: '#4F8FC0', 3: '#E3B341', 4: '#E07B39', 5: '#C8402F' };

  function styles() {
    if (q('#rfxStyles')) return;
    const st = document.createElement('style'); st.id = 'rfxStyles';
    st.textContent = `
      .rfx-levels{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
      .rfx-levels span{border-radius:12px;padding:8px 2px;text-align:center;font-size:12.5px;font-weight:700;background:#2A332E;color:#8E9A92}
      .rfx-levels span.on{color:#17201C}
      .rfx-head{font-family:Manrope,Inter,sans-serif;font-weight:800;font-size:23px;line-height:1.18;margin:0}
      .rfx-why{display:flex;flex-direction:column}
      .rfx-it{display:grid;grid-template-columns:16px 1fr auto;gap:10px;align-items:center;padding:9px 0;border-top:1px solid #E3E6DE}
      .rfx-it:first-child{border-top:0}
      .rfx-it i{width:11px;height:11px;border-radius:50%;display:block}
      .rfx-it b{font-size:14px;display:block}.rfx-it small{color:#5C665F;font-size:12px}
      .rfx-val{font-family:Manrope,Inter,sans-serif;font-weight:800;font-size:16px;text-align:right;white-space:nowrap}
      .rfx-bars{display:flex;gap:4px;align-items:flex-end;height:56px;margin-top:4px}
      .rfx-bars i{flex:1;border-radius:5px;display:block}
      .rfx-days{display:flex;justify-content:space-between;font-size:11px;color:#5C665F}
      .rfx-hab{display:grid;grid-template-columns:30px 1fr auto;gap:12px;align-items:center;padding:10px 0;border-top:1px solid #E3E6DE;background:none;border-left:0;border-right:0;border-bottom:0;width:100%;text-align:left;font:inherit;color:inherit}
      .rfx-hab:first-of-type{border-top:0}
      .rfx-box{width:28px;height:28px;border-radius:9px;border:2px solid #C9CEC4;display:flex;align-items:center;justify-content:center;font-weight:800}
      .rfx-box.on{background:#C6F24E;border-color:#C6F24E;color:#17201C}
      .rfx-wk{display:flex;gap:3px}.rfx-wk i{width:11px;height:11px;border-radius:4px;background:#E3E6DE;display:block}.rfx-wk i.y{background:#2F6B1F}.rfx-wk i.t{outline:2px solid #17201C;outline-offset:1px}
      .rfx-map{display:block;width:100%;border-radius:16px;background:#E8EBE3;overflow:hidden}
      .rfx-attr{font-size:10px;color:#5C665F;text-align:right;margin-top:-2px}
      .rfx-seg{display:grid;grid-template-columns:26px 1fr auto;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #E3E6DE}
      .rfx-seg:first-of-type{border-top:0}
      .rfx-n{width:22px;height:22px;border-radius:50%;background:#17201C;color:#fff;font:800 11px Manrope,Inter,sans-serif;display:flex;align-items:center;justify-content:center}
      .rfx-cmp{display:grid;grid-template-columns:1fr auto auto;gap:6px 14px;font-size:14px;align-items:center}
      .rfx-cmp span{color:#B9C4BC}
      .rfx-chips{display:flex;gap:6px;flex-wrap:wrap}
      .rfx-chips button{border:0;border-radius:999px;padding:6px 11px;font:600 12.5px Inter,sans-serif;background:#F3F4EF;color:#17201C}
      .rfx-chips button.on{background:#17201C;color:#F3F4EF}
      .rfx-modal .modal-body{display:flex;flex-direction:column;gap:12px}
    `;
    document.head.appendChild(st);
  }

  async function getJson(url, options) {
    const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...(options || {}) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo cargar.');
    return data;
  }
  async function loadSignal(force = false) {
    if (!force && cache.signal && Date.now() - cache.signalAt < 5 * 60000) return cache.signal;
    cache.signal = await getJson('/api/athlete/daily-signal'); cache.signalAt = Date.now();
    return cache.signal;
  }
  async function loadHabits(force = false) {
    if (!force && cache.habits && Date.now() - cache.habitsAt < 5 * 60000) return cache.habits;
    cache.habits = await getJson('/api/athlete/habits'); cache.habitsAt = Date.now();
    return cache.habits;
  }

  // ---------- HOY: señal del día ----------
  function signalHtml(data) {
    const s = data.signal || {};
    const level = s.level;
    const head = esc(s.headline || '');
    const end = level ? head.replace(/(Hoy, [a-záéíóú]+\.)$/i, `<span style="color:${LTEXT[level]}">$1</span>`) : head;
    const chips = S.LEVELS.map(l => `<span class="${l === level ? 'on' : ''}" ${l === level ? `style="background:${LCOLOR[l]}"` : ''}>${S.LABEL[l]}</span>`).join('');
    const checkinBtn = q('#runflowOpenDailyCheckin') && !(s.reasons || []).some(r => r.key === 'checkin' && r.value) ? '<button type="button" class="nc-ghost-btn" data-nc-checkin>Contar cómo me encuentro</button>' : '';
    const dark = `<section class="nc-dark rfx-signal" data-rfx="signal">
      <span class="nc-k nc-k-light">Cómo llegas hoy</span>
      <p class="rfx-head">${end}</p>
      <div class="rfx-levels">${chips}</div>
      <small class="nc-k-light" style="text-transform:none;letter-spacing:0;font-size:12.5px;line-height:1.45">Comparado con <b style="color:#F3F4EF">lo normal en ti</b> (tus últimos 30 días), no con una tabla general.${s.partial ? ' Falta algún dato de esta noche: se actualiza cuando llegue.' : ''}</small>
      ${checkinBtn}
    </section>`;
    const reasons = (s.reasons || []).map(r => `<div class="rfx-it"><i style="background:${DOT[r.status] || DOT.none}"></i><div><b>${esc(r.label)}</b><small>${esc(r.text || '')}</small></div><div class="rfx-val ${r.value ? '' : 'nc-mut'}">${r.value ? `${esc(r.value)}${r.unit ? ` <small style="font-family:Inter;font-weight:500">${esc(r.unit)}</small>` : ''}` : '—'}</div></div>`).join('');
    const hist = data.history || [];
    const counts = S.LEVELS.map(l => [l, hist.filter(h => h.level === l).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 2);
    const H = { aprieta: 100, normal: 75, suave: 48, descansa: 25 };
    const bars = hist.map((h, i) => `<i title="${esc(h.date)}" style="height:${h.level ? H[h.level] : 8}%;background:${h.level ? LCOLOR[h.level] : '#E3E6DE'};${i === hist.length - 1 ? 'outline:2px solid #17201C;outline-offset:2px' : ''}"></i>`).join('');
    const label = (l, n) => `${n} ${{ aprieta: n === 1 ? 'aprieta' : 'aprieta', normal: n === 1 ? 'normal' : 'normales', suave: n === 1 ? 'suave' : 'suaves', descansa: n === 1 ? 'descansa' : 'descansa' }[l]}`;
    const why = `<section class="nc-card" data-rfx="why">
      <div class="nc-row"><h3 class="nc-h3" style="margin:0">Por qué</h3><span class="nc-k">Tú hoy · tu normal</span></div>
      <div class="rfx-why">${reasons || '<small class="nc-mut">Sin datos todavía.</small>'}</div>
      ${hist.some(h => h.level) ? `<div class="nc-row" style="margin-top:6px"><h3 class="nc-h3" style="margin:0">Tus últimos 14 días</h3><span class="nc-k">${counts.map(([l, n]) => label(l, n)).join(' · ')}</span></div>
      <div class="rfx-bars">${bars}</div>
      <div class="rfx-days"><span>${esc(NC.dayLabel(hist[0].date, { day: 'numeric', month: 'short' }))}</span><span>${esc(NC.dayLabel(hist[7].date, { day: 'numeric', month: 'short' }))}</span><span>Hoy</span></div>
      <div class="nc-legend">${S.LEVELS.map(l => `<span><i style="background:${LCOLOR[l]}"></i>${S.LABEL[l]}</span>`).join('')}</div>` : ''}
    </section>`;
    return dark + why;
  }

  function adviceHtml(data) {
    const a = data.advice; if (!a || !a.text) return '';
    const pill = a.cut ? `<span class="nc-pill" style="background:#FDF1DC;color:#8A5A0B">${a.minutes ? `Mejor ${a.minutes} min` : 'Mejor suave'}</span>` : '<span class="nc-pill nc-pill-lime">Buen día</span>';
    return `<div class="nc-note" data-rfx="advice" style="display:flex;flex-direction:column;gap:6px">${pill}<span>${esc(a.text)}</span></div>`;
  }

  // ---------- HOY: hábitos ----------
  function habitsHtml(h) {
    if (!h || !(h.habits || []).length) return '';
    const n = h.habits.length, done = h.done_today;
    const dash = Math.round((done / n) * 194.8);
    const best = [...h.habits].sort((a, b) => b.streak - a.streak)[0];
    const msg = done === n ? '¡Todos hechos hoy!' : done === 0 ? 'Aún no has marcado ninguno' : done * 2 >= n ? 'Vas por buen camino' : 'Vamos a por ellos';
    return `<section class="nc-card" data-rfx="habits">
      <div class="nc-row"><div><span class="nc-k nc-k-green">Tus hábitos de hoy</span><h3 class="nc-h3" style="margin:2px 0 0">${msg}</h3><small class="nc-mut">${h.week_pct !== null ? `Esta semana: ${h.week_pct} % hecho.` : ''}${best && best.streak >= 2 ? ` ${esc(best.label)}: ${best.streak} días seguidos.` : ''}</small></div>
        <svg width="64" height="64" viewBox="0 0 74 74" aria-label="${done} de ${n}"><circle cx="37" cy="37" r="31" fill="none" stroke="#E3E6DE" stroke-width="9"/><circle cx="37" cy="37" r="31" fill="none" stroke="#2F6B1F" stroke-width="9" stroke-linecap="round" stroke-dasharray="${dash} 194.8" transform="rotate(-90 37 37)"/><text x="37" y="43" text-anchor="middle" font-family="Manrope" font-weight="800" font-size="18" fill="#17201C">${done}/${n}</text></svg></div>
      <div>${h.habits.map(x => `<button type="button" class="rfx-hab" data-rfx-habit="${esc(x.id)}" data-done="${x.done ? 1 : 0}"><span class="rfx-box ${x.done ? 'on' : ''}">${x.done ? '✓' : ''}</span><span><b style="font-size:14.5px">${esc(x.label)}</b>${x.detail ? `<small class="nc-mut" style="display:block;font-size:12px">${esc(x.detail)}</small>` : ''}</span><span class="rfx-wk" aria-hidden="true">${x.week.map((y, i) => `<i class="${y ? 'y' : ''} ${i === 6 ? 't' : ''}"></i>`).join('')}</span></button>`).join('')}</div>
      <small class="nc-mut" style="font-size:11.5px">Los elige tu coach. Cuadritos: los últimos 7 días (hoy con borde).</small>
    </section>`;
  }

  let todayTicket = 0;
  async function enhanceToday(detail) {
    styles();
    const host = detail?.host || q('#ncToday'); if (!host) return;
    const ticket = ++todayTicket;
    const paint = (signal, habits) => {
      if (ticket !== todayTicket || !host.isConnected) return;
      host.querySelectorAll('[data-rfx]').forEach(el => el.remove());
      const ready = host.querySelector('.nc-ready');
      if (signal && signal.signal) {
        if (ready) ready.classList.add('nc-hide');
        const wrap = document.createElement('div'); wrap.innerHTML = signalHtml(signal);
        const nodes = [...wrap.children];
        if (ready) ready.after(...nodes); else host.prepend(...nodes);
        const sessionCard = [...host.children].find(el => el.querySelector?.('[data-nc-open-workout]') && el.classList.contains('nc-card') && !el.classList.contains('nc-last'));
        const advice = adviceHtml(signal);
        if (advice && sessionCard) { const btn = sessionCard.querySelector('.nc-btn'); const box = document.createElement('div'); box.innerHTML = advice; (btn || sessionCard.lastElementChild).before(box.firstElementChild); }
      } else if (ready) ready.classList.remove('nc-hide');
      const hab = habitsHtml(habits);
      if (hab) {
        const box = document.createElement('div'); box.innerHTML = hab;
        const sessionCard = [...host.children].find(el => el.classList.contains('nc-card') && !el.dataset.rfx);
        (sessionCard || host.lastElementChild)?.after(box.firstElementChild);
      }
    };
    paint(cache.signal, cache.habits);
    const [signal, habits] = await Promise.all([loadSignal().catch(() => null), loadHabits().catch(() => null)]);
    paint(signal, habits);
  }

  async function toggleHabit(button) {
    const id = button.dataset.rfxHabit, done = button.dataset.done !== '1';
    button.dataset.done = done ? '1' : '0';
    const box = button.querySelector('.rfx-box'); box.classList.toggle('on', done); box.textContent = done ? '✓' : '';
    try { cache.habits = await getJson('/api/athlete/habits/mark', { method: 'POST', body: JSON.stringify({ habit_id: id, done }) }); cache.habitsAt = Date.now(); }
    catch (error) { try { message(error.message, 'error'); } catch {} }
    enhanceToday({ host: q('#ncToday') });
  }

  // ---------- MAPA ----------
  const TILE = 256;
  const px = (lng, z) => ((lng + 180) / 360) * TILE * 2 ** z;
  const py = (lat, z) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z; };
  // segments: [{ points:[[lat,lng]...], color }] · markers: [{ lat, lng, html }]
  function mapSvg(segments, { W = 340, H = 220, markers = [], ends = true } = {}) {
    const all = segments.flatMap(s => s.points);
    if (all.length < 2) return '';
    const lats = all.map(p => p[0]), lngs = all.map(p => p[1]);
    let z = 17;
    for (; z > 3; z -= 1) {
      const w = px(Math.max(...lngs), z) - px(Math.min(...lngs), z), h = py(Math.min(...lats), z) - py(Math.max(...lats), z);
      if (w <= W - 40 && h <= H - 40) break;
    }
    const cx = (px(Math.max(...lngs), z) + px(Math.min(...lngs), z)) / 2, cy = (py(Math.min(...lats), z) + py(Math.max(...lats), z)) / 2;
    const ox = cx - W / 2, oy = cy - H / 2;
    const X = p => (px(p[1], z) - ox).toFixed(1), Y = p => (py(p[0], z) - oy).toFixed(1);
    let tiles = '';
    for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + W) / TILE); tx += 1) {
      for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + H) / TILE); ty += 1) {
        tiles += `<image href="https://tile.openstreetmap.org/${z}/${tx}/${ty}.png" x="${(tx * TILE - ox).toFixed(1)}" y="${(ty * TILE - oy).toFixed(1)}" width="${TILE}" height="${TILE}" opacity=".85"/>`;
      }
    }
    const lines = segments.map(s => `<polyline points="${s.points.map(p => `${X(p)},${Y(p)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    const first = segments[0].points[0], lastSeg = segments[segments.length - 1], last = lastSeg.points[lastSeg.points.length - 1];
    const endsSvg = ends ? `<circle cx="${X(first)}" cy="${Y(first)}" r="6" fill="#17201C" stroke="#fff" stroke-width="3"/><circle cx="${X(last)}" cy="${Y(last)}" r="6" fill="#C6F24E" stroke="#17201C" stroke-width="3"/>` : '';
    const marks = markers.map(m => `<circle cx="${X([m.lat, m.lng])}" cy="${Y([m.lat, m.lng])}" r="10" fill="#17201C"/><text x="${X([m.lat, m.lng])}" y="${Number(Y([m.lat, m.lng])) + 4}" text-anchor="middle" font-family="Manrope,Inter" font-weight="800" font-size="11" fill="#fff">${esc(m.text)}</text>`).join('');
    return `<svg class="rfx-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa del recorrido"><rect width="${W}" height="${H}" fill="#E8EBE3"/>${tiles}<rect width="${W}" height="${H}" fill="#F3F4EF" opacity=".18"/>${lines}${endsSvg}${marks}</svg><div class="rfx-attr">© OpenStreetMap · no se dibujan los primeros ni los últimos 500 m</div>`;
  }

  function zoneSegments(points, zones) {
    const segs = [];
    let cur = null;
    for (const p of points) {
      const z = p.hr && I ? I.hrZoneOf(p.hr, zones) : null;
      const color = z ? ZONE[Math.min(5, z)] : '#17201C';
      if (!cur || cur.color !== color) { if (cur) cur.points.push([p.lat, p.lng]); cur = { color, zone: z, points: [] }; segs.push(cur); }
      cur.points.push([p.lat, p.lng]);
    }
    return segs;
  }

  function enhanceActivityMap(detail) {
    styles();
    const activity = detail?.activity; if (!activity) return;
    q('#rfxRoute')?.remove();
    const points = R.track(activity.streams);
    if (points.length < 20) return;
    const { visible } = R.privacy(points);
    if (visible.length < 4) return;
    const zones = NC.athlete()?.zones;
    const segs = zoneSegments(visible, zones);
    const used = [...new Set(segs.map(s => s.zone).filter(Boolean))].sort();
    const card = document.createElement('section');
    card.id = 'rfxRoute'; card.className = 'nc-card nc-flat';
    card.innerHTML = `<span class="nc-k">Tu recorrido</span>${mapSvg(segs)}
      ${used.length ? `<div class="nc-legend">${used.map(z => `<span><i style="background:${ZONE[Math.min(5, z)]}"></i>Z${z}</span>`).join('')}</div>` : ''}
      <div data-rfx-same><small class="nc-mut">Buscando otras veces que hayas hecho este recorrido…</small></div>`;
    (detail.top || q('#ncActivity'))?.after(card);
    loadSameRoute(activity.intervals_activity_id).then(data => paintSame(card, activity, data)).catch(() => { const box = card.querySelector('[data-rfx-same]'); if (box) box.innerHTML = ''; });
  }

  async function loadSameRoute(id, withId) {
    const key = `${id}:${withId || ''}`;
    if (cache.routes[key]) return cache.routes[key];
    const data = await getJson(`/api/athlete/activities/${encodeURIComponent(id)}/same-route${withId ? `?with=${encodeURIComponent(withId)}` : ''}`);
    cache.routes[key] = data;
    return data;
  }

  function paintSame(card, activity, data) {
    const box = card.querySelector('[data-rfx-same]'); if (!box) return;
    const n = (data.matches || []).length;
    if (!n || !data.comparison) { box.innerHTML = '<small class="nc-mut">Es la primera vez que haces este recorrido (en el último año).</small>'; return; }
    const prev = data.comparison.previous;
    box.innerHTML = `<div class="nc-row" style="align-items:center"><div><b>Ya has hecho este recorrido ${n === 1 ? 'otra vez' : `${n} veces más`}</b><br><small class="nc-mut">${prev ? `Para comparar: ${esc(NC.dayLabel(prev.date, { day: 'numeric', month: 'long' }))}` : ''}</small></div></div>
      <button type="button" class="nc-btn" data-rfx-compare>Comparar con otra vez</button>`;
    box.querySelector('[data-rfx-compare]').onclick = () => openCompare(activity.intervals_activity_id, data);
  }

  const mmss = s => { const v = Math.round(Math.abs(s || 0)); const h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), x = v % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
  const paceOf = (sec, metres) => (sec && metres ? I.fmtPace(sec / (metres / 1000)) : '—');

  function compareHtml(data) {
    const c = data.comparison; if (!c) return '<p class="nc-mut">No se ha podido comparar.</p>';
    const cur = c.current, prev = c.previous;
    const day = d => esc(NC.dayLabel(d, { day: 'numeric', month: 'short' }));
    const dh = c.hr_new !== null && c.hr_old !== null ? c.hr_new - c.hr_old : null;
    const segColor = s => (s.diff_s <= -5 ? '#3E9B4F' : s.diff_s >= 5 ? '#D9534A' : '#B5BBB2');
    const map = mapSvg(c.sections.map(s => ({ points: s.path, color: segColor(s) })), { markers: c.sections.filter(s => s.path.length).map(s => ({ lat: s.path[Math.floor(s.path.length / 2)][0], lng: s.path[Math.floor(s.path.length / 2)][1], text: String(s.n) })) });
    const chips = (data.matches || []).map(m => `<button type="button" data-rfx-with="${esc(m.id)}" class="${m.id === prev.id || m.id === cur.id ? 'on' : ''}">${day(m.date)}</button>`).join('');
    return `<section class="nc-dark">
        <p class="rfx-head" style="font-size:20px">${esc(c.headline)}</p>
        <div class="rfx-cmp"><span></span><span class="nc-k nc-k-light">${day(prev.date)}</span><span class="nc-k" style="color:#C6F24E">${day(cur.date)}</span>
          <span>Tiempo (${(c.common_m / 1000).toFixed(1).replace('.', ',')} km en común)</span><b>${mmss(c.seconds_old)}</b><b>${mmss(c.seconds_new)}</b>
          <span>Ritmo</span><b>${paceOf(c.seconds_old, c.common_m)}</b><b>${paceOf(c.seconds_new, c.common_m)}</b>
          <span>Pulso medio</span><b>${c.hr_old ?? '—'}</b><b style="${dh !== null && dh >= 3 ? 'color:#E9A23B' : dh !== null && dh <= -3 ? 'color:#C6F24E' : ''}">${c.hr_new ?? '—'}</b></div>
      </section>
      <section class="nc-card nc-flat">${map}
        <div class="nc-legend"><span><i style="background:#3E9B4F"></i>Más rápido el ${day(cur.date)}</span><span><i style="background:#D9534A"></i>Más lento</span><span><i style="background:#B5BBB2"></i>Igual</span></div></section>
      <section class="nc-card nc-flat"><div class="nc-row"><h3 class="nc-h3" style="margin:0">Por tramos</h3><span class="nc-k">Tiempo · pulso antes / ahora</span></div>
        ${c.sections.map(s => `<div class="rfx-seg"><span class="rfx-n">${s.n}</span><div><b style="font-size:14px">${esc(s.kind)}</b><br><small class="nc-mut">${esc(s.from_km)} → ${esc(s.to_km)} km${s.climb_m >= 10 ? ` · +${s.climb_m} m` : ''}</small></div><div style="text-align:right"><b style="color:${s.diff_s <= -5 ? '#24672F' : s.diff_s >= 5 ? '#B3302A' : '#17201C'}">${s.diff_s > 0 ? '+' : s.diff_s < 0 ? '−' : ''}${Math.abs(s.diff_s)} s</b><br><small class="nc-mut">${s.hr_old ?? '—'} / ${s.hr_new ?? '—'}</small></div></div>`).join('')}
      </section>
      ${(data.matches || []).length > 1 ? `<section class="nc-card nc-flat"><span class="nc-k">Comparar con otro día</span><div class="rfx-chips">${chips}</div></section>` : ''}
      <small class="nc-mut">RunFlow busca solo las veces que repites un recorrido: mismo inicio y final y el mismo camino en un 85 %.</small>`;
  }

  async function openCompare(id, data) {
    styles();
    let modal = q('#rfxCompareModal');
    if (!modal) {
      modal = document.createElement('div'); modal.id = 'rfxCompareModal'; modal.className = 'modal-backdrop hidden rfx-modal';
      modal.innerHTML = '<div class="modal"><div class="athlete-session-modal-head"><button type="button" class="athlete-modal-close" data-rfx-close aria-label="Cerrar">←</button><div><p class="athlete-kicker">MISMO RECORRIDO</p><h2>Comparar</h2></div></div><div class="modal-body"></div></div>';
      document.body.appendChild(modal);
      modal.querySelector('[data-rfx-close]').addEventListener('click', () => modal.classList.add('hidden'));
    }
    const body = modal.querySelector('.modal-body');
    const paint = d => {
      body.innerHTML = compareHtml(d);
      body.querySelectorAll('[data-rfx-with]').forEach(b => b.onclick = async () => {
        body.style.opacity = '.5';
        try { paint(await loadSameRoute(id, b.dataset.rfxWith)); } catch (error) { try { message(error.message, 'error'); } catch {} }
        body.style.opacity = '';
      });
    };
    paint(data);
    modal.classList.remove('hidden');
  }

  // ---------- MI AÑO ----------
  function drawYear(y, name) {
    const W = 1080, H = 1920, L = 90, RR = 990;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d');
    const F = (w, s) => `${w} ${s}px Manrope, Inter, system-ui, sans-serif`;
    const MUTED = '#B9C4BC', INK = '#F3F4EF', LIME = '#C6F24E', CARD = '#2A332E';
    const rr = NC.roundRect;
    const fmt = n => Math.round(n).toLocaleString('es-ES');
    c.fillStyle = '#1E2622'; c.fillRect(0, 0, W, H);
    c.fillStyle = LIME; rr(c, L, 100, 84, 84, 22); c.fill();
    c.fillStyle = '#17201C'; c.font = F(800, 34); c.textAlign = 'center'; c.fillText('RF', L + 42, 155);
    c.textAlign = 'left'; c.fillStyle = INK; c.font = F(800, 36); c.fillText('RUNFLOW', 200, 155);
    c.textAlign = 'right'; c.fillStyle = MUTED; c.font = F(500, 34); c.fillText(`${name ? `${name} · ` : ''}${y.year}`, RR, 155); c.textAlign = 'left';
    c.fillStyle = MUTED; c.font = F(700, 34); c.fillText('MI AÑO EN MOVIMIENTO', L, 290);
    c.fillStyle = INK; c.font = F(800, 220); c.fillText(String(y.hours), L - 8, 500);
    const wNum = c.measureText(String(y.hours)).width; c.font = F(800, 84); c.fillText(' horas', L - 8 + wNum, 500);
    c.fillStyle = MUTED; c.font = F(500, 36);
    c.fillText(`${y.active_days} días activos${y.from && y.from > `${y.year}-01-15` ? ` desde el ${NC.dayLabel(y.from, { day: 'numeric', month: 'long' })}` : ''}`, L, 570);
    const run = y.groups.find(g => g.key === 'run'), ride = y.groups.find(g => g.key === 'ride'), walk = y.groups.find(g => g.key === 'walk');
    const tiles = [];
    if (run && run.km) tiles.push([`${fmt(run.km)} km`, run.trail_km ? `corriendo (${fmt(run.trail_km)} de monte)` : 'corriendo']);
    if (ride && ride.km) tiles.push([`${fmt(ride.km)} km`, 'en bici']);
    if (walk && walk.km && tiles.length < 2) tiles.push([`${fmt(walk.km)} km`, 'andando y en el monte']);
    if (y.elevation_m) tiles.push([`${fmt(y.elevation_m)} m`, `de desnivel${y.everest >= 0.5 ? ` · ${String(y.everest).replace('.', ',')} Everest` : ''}`]);
    tiles.push([fmt(y.sessions), 'entrenamientos']);
    const shown = tiles.slice(0, 4), base = 630 + Math.ceil(shown.length / 2) * 200;
    shown.forEach(([v, k], i) => {
      const x = L + (i % 2) * 460, yy = 630 + Math.floor(i / 2) * 200;
      c.fillStyle = CARD; rr(c, x, yy, 440, 180, 34); c.fill();
      c.fillStyle = INK; c.font = F(800, 64); c.fillText(v, x + 36, yy + 92);
      c.fillStyle = MUTED; c.font = F(500, 30); c.fillText(k, x + 36, yy + 145);
    });
    // Horas por mes
    c.fillStyle = MUTED; c.font = F(700, 32); c.fillText('HORAS POR MES', L, base + 80);
    if (y.best_month !== null) { c.textAlign = 'right'; c.fillStyle = LIME; c.font = F(700, 32); c.fillText(`${['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][y.best_month]}, tu mejor mes: ${Math.round(y.months[y.best_month])} h`, RR, base + 80); c.textAlign = 'left'; }
    const maxM = Math.max(1, ...y.months), colW = 62, gap = (900 - 12 * colW) / 11;
    y.months.forEach((h, i) => {
      const x = L + i * (colW + gap), bh = Math.max(10, (h / maxM) * 230);
      c.fillStyle = i === y.best_month ? LIME : '#4A5650'; rr(c, x, base + 360 - bh, colW, bh, 12); c.fill();
      c.fillStyle = '#8E9A92'; c.font = F(600, 26); c.textAlign = 'center'; c.fillText('EFMAMJJASOND'[i], x + colW / 2, base + 400); c.textAlign = 'left';
    });
    // En qué se fue el tiempo
    c.fillStyle = MUTED; c.font = F(700, 32); c.fillText('EN QUÉ SE ME FUE EL TIEMPO', L, base + 480);
    const tot = y.groups.reduce((s, g) => s + g.hours, 0) || 1;
    let x = L;
    c.save(); rr(c, L, base + 505, 900, 30, 15); c.clip();
    y.groups.forEach(g => { const w = (g.hours / tot) * 900; c.fillStyle = g.color; c.fillRect(x, base + 505, w, 30); x += w; });
    c.restore();
    let lx = L, ly = base + 585;
    c.font = F(500, 30);
    y.groups.slice(0, 5).forEach(g => {
      const t = `${g.label} ${Math.round(g.hours)} h`; const w = c.measureText(t).width + 70;
      if (lx + w > RR) { lx = L; ly += 50; }
      c.fillStyle = g.color; rr(c, lx, ly - 24, 28, 28, 7); c.fill(); c.fillStyle = INK; c.fillText(t, lx + 40, ly); lx += w;
    });
    // Lo más largo y lo que viene
    const lines = [];
    if (y.longest) lines.push(['Lo más largo:', `${String(y.longest.km).replace('.', ',')} km${y.longest.sport ? ` (${y.longest.sport.toLowerCase()})` : ''}, ${NC.dayLabel(y.longest.date, { day: 'numeric', month: 'long' })}`]);
    if (y.goal) lines.push(['Lo que viene:', `${y.goal.name}, ${NC.dayLabel(y.goal.date, { day: 'numeric', month: 'long' })}`]);
    if (lines.length) {
      const top = ly + 50;
      c.fillStyle = CARD; rr(c, L, top, 900, 60 + lines.length * 56, 30); c.fill();
      lines.forEach(([k, v], i) => { c.font = F(800, 32); c.fillStyle = LIME; c.fillText(k, L + 36, top + 70 + i * 56); const kw = c.measureText(k).width; c.font = F(500, 32); c.fillStyle = INK; c.fillText(` ${v}`.slice(0, 46), L + 36 + kw, top + 70 + i * 56); });
    }
    c.fillStyle = '#8E9A92'; c.font = F(500, 30); c.textAlign = 'center'; c.fillText('Entrenado con RunFlow', W / 2, 1870); c.textAlign = 'left';
    return canvas;
  }

  async function openYear(year) {
    styles();
    let y;
    try { y = await getJson(`/api/athlete/year-summary${year ? `?year=${year}` : ''}`); }
    catch (error) { try { message(error.message, 'error'); } catch {} return; }
    if (!y.sessions) { try { message('Todavía no hay actividades este año.', 'error'); } catch {} return; }
    try { await document.fonts?.ready; } catch {}
    const name = String(NC.athlete()?.display_name || '').split(' ')[0];
    const canvas = drawYear(y, name);
    let modal = q('#rfxYearModal');
    if (!modal) {
      modal = document.createElement('div'); modal.id = 'rfxYearModal'; modal.className = 'modal-backdrop hidden';
      modal.innerHTML = '<div class="modal nc-share-modal"><div class="athlete-session-modal-head"><button type="button" class="athlete-modal-close" data-rfx-close aria-label="Cerrar">←</button><div><p class="athlete-kicker">PARA COMPARTIR</p><h2>Mi año</h2></div></div><div class="modal-body"><img alt="Resumen de tu año" class="nc-share-img"><div class="nc-share-actions"><button type="button" class="nc-btn nc-btn-lime" data-rfx-do-share>Compartir</button><a class="nc-btn" data-rfx-download download="runflow-mi-ano.png">Guardar imagen</a></div><small class="nc-mut" data-nc-share-hint>Se abre el menú de tu móvil para enviarla por WhatsApp, Instagram, Telegram…</small></div></div>';
      document.body.appendChild(modal);
      modal.querySelector('[data-rfx-close]').addEventListener('click', () => modal.classList.add('hidden'));
    }
    const url = canvas.toDataURL('image/png');
    modal.querySelector('img').src = url;
    modal.querySelector('[data-rfx-download]').href = url;
    modal.querySelector('[data-rfx-do-share]').onclick = () => NC.shareImage(canvas, false, `Mi ${y.year} con RunFlow`, 'rfxYearModal');
    modal.classList.remove('hidden');
  }

  function enhanceEvolution(detail) {
    const host = detail?.host || q('#ncEvolution'); if (!host || host.querySelector('[data-rfx-year]')) return;
    const year = new Date().getMonth() === 0 && new Date().getDate() <= 15 ? new Date().getFullYear() - 1 : new Date().getFullYear();
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'nc-card nc-dark'; card.dataset.rfxYear = String(year);
    card.style.cssText = 'text-align:left;border:0;width:100%;cursor:pointer';
    card.innerHTML = `<span class="nc-k nc-k-light">Para compartir</span><b style="font-family:Manrope,Inter;font-weight:800;font-size:22px;color:#F3F4EF">Mi ${year} en RunFlow</b><small class="nc-k-light" style="text-transform:none;letter-spacing:0">Horas, kilómetros, desnivel y tu mejor mes, en una imagen para tus historias.</small>`;
    host.prepend(card);
  }

  document.addEventListener('runflow:nc-today', e => enhanceToday(e.detail));
  document.addEventListener('runflow:nc-activity', e => { try { enhanceActivityMap(e.detail); } catch (error) { console.warn('[extras] mapa', error); } });
  document.addEventListener('runflow:nc-evolution', e => enhanceEvolution(e.detail));
  document.addEventListener('click', event => {
    const habit = event.target.closest('[data-rfx-habit]'); if (habit) { toggleHabit(habit); return; }
    const year = event.target.closest('[data-rfx-year]'); if (year) openYear(year.dataset.rfxYear);
  });
  if (q('#ncToday')) enhanceToday({ host: q('#ncToday') });
  if (q('#ncEvolution')?.children.length) enhanceEvolution({ host: q('#ncEvolution') });
}());
