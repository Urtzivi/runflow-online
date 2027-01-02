/* RunFlow Coach · Informes de entrenamiento (ene 2027). Bandeja en «Para revisar»:
 * - Borradores de sesión, semana, mes, mesociclo y temporada. «Pendiente de sensaciones» si falta la valoración.
 * - Al abrir: hechos con su fuente, lectura, alertas, datos que faltan, método, vista del atleta y editor.
 * - Acciones: aprobar, devolver, descartar, publicar (si está permitido) y retirar. Historial de revisiones y eventos.
 * - Preparar un borrador a mano y registrar referencias de umbral (se guardan como observación y se aceptan aparte).
 * Si RUNFLOW_REPORTS=off no aparece nada. Nada de lo que se hace aquí envía mensajes fuera de la app. */
(function () {
  'use strict';
  const q = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE = { session: 'Sesión', week: 'Semana', month: 'Mes', block: 'Mesociclo', season: 'Temporada' };
  const REVIEW = { draft: 'Borrador', returned: 'Devuelto', approved: 'Aprobado', discarded: 'Descartado' };
  const PUB = { unpublished: 'Sin publicar', published: 'Publicado', failed: 'Falló el aviso', revoked: 'Retirado', superseded: 'Sustituido' };
  const EVENT = { generated: 'Preparado', regenerated: 'Actualizado con datos nuevos', new_revision: 'Revisión nueva', edited: 'Editado', approved: 'Aprobado', returned: 'Devuelto', discarded: 'Descartado', published: 'Publicado', publish_failed: 'Falló la publicación', revoked: 'Retirado', generation_failed: 'Falló la lectura de datos' };
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  const d = x => { const s = String(x || '').slice(0, 10); return s ? `${Number(s.slice(8, 10))} ${MONTHS[Number(s.slice(5, 7)) - 1]}` : ''; };
  const when = x => { try { return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(x)); } catch { return x; } };
  const st = { config: null, list: [], athletes: [], last: 0, open: null, busy: false };

  async function api(url, options = {}) {
    const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || `Error ${r.status}`), { status: r.status, details: body.details });
    return body;
  }
  function styles() {
    if (q('#crpStyles')) return;
    const s = document.createElement('style'); s.id = 'crpStyles';
    s.textContent = `
.crp-row{display:flex;gap:12px;align-items:center;justify-content:space-between;border-top:1px solid #eef1ee;padding:10px 0;flex-wrap:wrap}
.crp-row:first-of-type{border-top:0}.crp-row b{display:block}.crp-row small{color:#687470;display:block}
.crp-pill{display:inline-block;font-size:12px;font-weight:700;border-radius:8px;padding:3px 8px;background:#eef3f0;color:#2f4a42;margin:2px 4px 2px 0}
.crp-pill.warn{background:#fff1dc;color:#8f4700}.crp-pill.ok{background:#e1f3ea;color:#00533f}.crp-pill.bad{background:#fde7e4;color:#a12a1b}
.crp-btn{min-height:40px;border-radius:10px;border:1px solid #cfdad5;background:#fff;font:inherit;font-weight:650;padding:6px 12px;cursor:pointer}
.crp-btn.lime{background:#c0f66d;border-color:#c0f66d}.crp-btn.dark{background:#0b2f29;color:#fff;border-color:#0b2f29}.crp-btn.red{color:#a12a1b}
.crp-btn[disabled]{opacity:.5;cursor:not-allowed}
.crp-back{position:fixed;inset:0;background:rgba(11,47,41,.45);z-index:1000;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:24px 12px}
.crp-modal{background:#f6f8f7;border-radius:18px;max-width:1080px;width:100%;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.25)}
.crp-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px}@media(max-width:860px){.crp-grid{grid-template-columns:1fr}}
.crp-box{background:#fff;border:1px solid #e1e7e3;border-radius:14px;padding:14px;margin-bottom:12px}
.crp-dim{width:100%;border-collapse:collapse;margin:8px 0;font-size:13px}.crp-dim td{border-top:1px solid #eef1ef;padding:5px 6px;vertical-align:top}.crp-dim td:first-child{font-weight:700;white-space:nowrap}
.crp-box h3{margin:0 0 8px;font-size:15px;text-transform:uppercase;letter-spacing:.06em;color:#006b50}
.crp-box ul{margin:0;padding-left:18px}.crp-box li{margin:4px 0}
.crp-phone{background:#f4f7f5;border:1px solid #dce7e1;border-radius:22px;padding:12px;max-height:620px;overflow:auto}
.crp-phone .h{background:#103b33;color:#fff;border-radius:16px;padding:14px}.crp-phone .h b{color:#c0f66d}
.crp-phone .c{background:#fff;border:1px solid #dce7e1;border-radius:14px;padding:10px;margin-top:8px;font-size:14px}
.crp-field{display:flex;flex-direction:column;gap:4px;margin:8px 0}.crp-field input,.crp-field textarea,.crp-field select{font:inherit;border:1px solid #cfdad5;border-radius:10px;padding:8px}
.crp-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.crp-err{color:#a12a1b;font-weight:600}.crp-muted{color:#687470}
.crp-ev{font-size:13px;color:#4a5b56}.crp-ev b{color:#0b2f29}`;
    document.head.appendChild(s);
  }

  // ---------- Bandeja ----------
  async function refresh(force = false) {
    if (!force && Date.now() - st.last < 60000) return paint();
    st.last = Date.now();
    try {
      st.config = await api('/api/coach/reports/config');
      if (st.config.mode === 'off') { st.list = []; return paint(); }
      st.list = (await api('/api/coach/reports?status=pending')).reports || [];
      if (!st.athletes.length) st.athletes = ((await api('/api/coach/athletes')).athletes || []).map(a => ({ id: a.id, name: a.display_name || a.email || a.id }));
    } catch (error) { st.error = error.message; }
    paint();
  }
  const name = id => (st.athletes.find(a => a.id === id) || {}).name || 'Deportista';
  function paint() {
    const main = q('#rdReviewMain') || q('#summaryView');
    let box = q('#crpReview');
    if (!st.config || st.config.mode === 'off' || !main) { if (box) box.remove(); return; }
    styles();
    // «Para revisar» puede montarse después: si la bandeja quedó en otra vista, se mueve a la cola.
    if (box && box.parentElement !== main) { box.remove(); box = null; }
    if (!box) { box = document.createElement('section'); box.id = 'crpReview'; box.className = 'rd-card'; const after = q('#rqReview') || q('#rdProposals'); after && after.parentElement === main ? after.after(box) : main.prepend(box); }
    const rows = st.list.map(r => `<div class="crp-row"><span><b>${esc(name(r.athlete_id))} · ${esc(TYPE[r.type])} · ${esc(r.type === 'month' ? r.period_start.slice(0, 7) : r.period_start === r.period_end ? d(r.period_start) : `${d(r.period_start)}–${d(r.period_end)}`)}</b>
      <small>${esc(r.headline || '')}</small>
      <span class="crp-pill">${esc(REVIEW[r.review_status])}</span>${r.revision > 1 ? `<span class="crp-pill warn">Revisión ${r.revision}</span>` : ''}${r.pending_feelings ? '<span class="crp-pill warn">Pendiente de sensaciones</span>' : ''}${r.alerts.length ? `<span class="crp-pill bad">${r.alerts.length} alerta${r.alerts.length > 1 ? 's' : ''}</span>` : ''}${r.discrepancies.length ? '<span class="crp-pill warn">Datos nuevos tras tu edición</span>' : ''}${r.publication_status === 'failed' ? '<span class="crp-pill bad">Falló el aviso</span>' : ''}</span>
      <button type="button" class="crp-btn lime" data-crp-open="${esc(r.id)}">Revisar</button></div>`).join('');
    box.innerHTML = `<p class="rd-eyebrow" style="color:#006b50">Informes de entrenamiento · ${st.config.mode === 'draft' ? 'modo borrador' : 'revisión'}</p>
      ${rows || '<p class="rd-muted">No hay informes pendientes de revisar.</p>'}
      <div class="crp-actions"><button type="button" class="crp-btn" data-crp-new>Preparar un informe o registrar un umbral</button></div>`;
  }

  // ---------- Detalle ----------
  function phone(v) {
    const sec = s => {
      if (s.reps) return `<div class="c"><b>Tus series</b>${s.range ? `<br><small>Previsto ${esc(s.range)}</small>` : ''}${s.reps.map(x => `<br>${x.n} · ${esc(x.value)} · ${esc(x.status.replace('_', ' '))}`).join('')}</div>`;
      if (s.kind) return `<div class="c"><b>${esc(s.title)}</b><br>${s.from ? `${esc(s.from)} → ` : ''}${esc(s.to)} ${s.tag ? `<span class="crp-pill">${esc(s.tag)}</span>` : ''}<br><small>${esc(s.text || '')}</small></div>`;
      return `<div class="c"><b>${esc(s.title)}</b>${s.text ? `<br>${esc(s.text)}` : ''}${(s.rows || []).map(r => `<br>${esc(r.label)}: <b>${esc(r.value)}</b>${r.note ? ` <small>(${esc(r.note)})</small>` : ''}`).join('')}</div>`;
    };
    return `<div class="crp-phone" aria-label="Vista del atleta"><div class="h"><small>${esc(v.kicker || '')}</small><h3 style="margin:4px 0;color:#fff">${esc(v.headline)}</h3><div>${esc(v.summary)}</div>${(v.facts || []).map(([a, b]) => `<div style="margin-top:6px"><b>${esc(a)}</b> <small>${esc(b)}</small></div>`).join('')}</div>
      ${v.status ? `<div class="c"><b>${esc(v.status.emoji)} ${esc(v.status.label)}</b></div>` : ''}${(v.questions || []).map(x => `<div class="c"><b>${esc(x.q)}</b><br>${esc(x.a)}</div>`).join('')}
      ${v.pill ? `<div class="c" style="background:#fff8e6"><b>Píldora: ${esc(v.pill.title)}</b> <small>(nivel ${esc(v.pill.level)})</small><br>${esc(v.pill.text)}</div>` : ''}
      ${v.worked ? `<div class="c"><b>${esc(v.worked.title)}</b>${(v.worked.rows || []).map(r => `<br>${esc(r.label)}: <b>${esc(r.value)}</b>${r.note ? ` <small>(${esc(r.note)})</small>` : ''}`).join('')}${(v.worked.deviations || []).map(t => `<br><small>${esc(t)}</small>`).join('')}</div>` : ''}
      ${v.idea && !v.questions ? `<div class="c" style="background:#e1f3e8">${esc(v.idea)}</div>` : ''}${v.questions ? '<div class="c"><small>Detalles técnicos (desplegable en la app):</small></div>' : ''}${(v.sections || []).map(sec).join('')}${(v.details || []).map(x => `<div class="c"><b>${esc(x.q)}</b><br>${esc(x.a)}</div>`).join('')}</div>`;
  }
  // Análisis técnico completo para el entrenador: estímulo previsto y observado, cinco dimensiones y regla aplicada.
  const DIM = { ejecucion: 'Ejecución', intensidad: 'Intensidad', dosis: 'Dosis', instrucciones: 'Instrucciones', objetivo: 'Objetivo deportivo' };
  const DSTATE = { ok: '✔︎ sí', parcial: '◐ en parte', no: '✖︎ no', desconocido: '? sin dato', adaptado: '↻ adaptado' };
  const CONF = { alta: 'alta', media: 'media', baja: 'baja' };
  function stimulusBox(a) {
    if (!a || (!a.stimulus && !a.worked)) return '';
    if (!a.stimulus && a.worked) return `<div class="crp-box"><h3>¿Qué hemos trabajado? (detalle)</h3><ul>${(a.worked.rows || []).map(x => `<li>${esc(x.label)}: <b>${esc(x.value)}</b>${x.note ? ` <small>${esc(x.note)}</small>` : ''}</li>`).join('')}${(a.worked.deviations || []).map(x => `<li>${esc(x.text)}</li>`).join('')}</ul><p class="crp-muted">${esc(a.worked.text || '')}</p></div>`;
    const st = a.stimulus, c = a.compliance || {};
    const sp = st.planned || {}, so = st.observed || {};
    return `<div class="crp-box"><h3>Estímulo y cumplimiento</h3>
      <p><b>Previsto:</b> ${esc(sp.technical || sp.main || 'sin determinar')}${(sp.secondary || []).length ? ` + ${esc(sp.secondary.join(', '))}` : ''} <small>(${esc(sp.source || 'sin fuente')})</small><br>
      <b>Observado/probable:</b> ${esc(so.technical || so.main || 'sin evidencia')}${(so.secondary || []).length ? ` + ${esc(so.secondary.join(', '))}` : ''} · intensidad ${esc(so.intensity || '—')} · confianza ${esc(CONF[so.confidence] || 'sin determinar')} · ${esc(st.match)}</p>
      <table class="crp-dim"><tbody>${Object.entries(c.dimensions || {}).map(([k, v]) => `<tr><td>${esc(DIM[k] || k)}</td><td>${esc(DSTATE[v.state] || v.state)}</td><td><small>${esc(v.text || '')}</small></td></tr>`).join('')}</tbody></table>
      <p><b>Estado:</b> ${esc(c.status || '—')} · regla <code>${esc(c.rule || '—')}</code>${(c.why || []).length ? ` · ${esc(c.why.join(' '))}` : ''}</p>
      ${(so.evidence || []).length ? `<p><b>Evidencias:</b></p><ul>${so.evidence.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${(so.missing || []).length ? `<p><b>Falta:</b> ${esc(so.missing.join('; '))}</p>` : ''}
      <p class="crp-muted">Criterios ${esc(c.criteria_version || '—')}${c.validated ? '' : ' · pendientes de validación deportiva'}.</p></div>`;
  }
  function detailHtml(r) {
    const a = r.coach_annex || {};
    const list = (t, items, empty) => `<div class="crp-box"><h3>${t}</h3>${items && items.length ? `<ul>${items.map(x => `<li>${x && x.html ? x.html : esc(x)}</li>`).join('')}</ul>` : `<p class="crp-muted">${empty}</p>`}</div>`;
    const canEdit = r.review_status !== 'discarded';
    const pubOk = r.publish && r.publish.ok;
    return `<div class="crp-modal" role="dialog" aria-modal="true" aria-labelledby="crpTitle">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><p class="rd-eyebrow">${esc(name(r.athlete_id))} · ${esc(TYPE[r.type])} · revisión ${r.revision}</p><h2 id="crpTitle" style="margin:4px 0">${esc(r.athlete_preview.headline)}</h2>
        <span class="crp-pill">${esc(REVIEW[r.review_status])}</span><span class="crp-pill ${r.publication_status === 'published' ? 'ok' : r.publication_status === 'failed' ? 'bad' : ''}">${esc(PUB[r.publication_status])}</span><span class="crp-pill">${esc(r.generation_status)}</span><span class="crp-pill">Algoritmo ${esc(r.algorithm_version)}</span></div>
        <button type="button" class="crp-btn" data-crp-close aria-label="Cerrar">Cerrar</button></div>
      ${r.discrepancies.length ? `<div class="crp-box" style="border-color:#f1c27d"><h3>Avisos</h3><ul>${r.discrepancies.map(x => `<li>${esc(x.text)} <small>${esc(when(x.at))}</small></li>`).join('')}</ul></div>` : ''}
      ${r.publish_error ? `<p class="crp-err">Último intento de publicación: ${esc(r.publish_error)}</p>` : ''}${r.generation_error ? `<p class="crp-err">Última lectura de datos: ${esc(r.generation_error)}</p>` : ''}
      <div class="crp-grid"><div>
        ${list('Hechos y fuentes', (r.evidence || []).map(e => ({ html: `<span class="crp-ev"><b>${esc(e.kind)}</b> · ${esc(e.text)} <small>(${esc(e.source || '—')}${e.date ? `, ${esc(d(e.date))}` : ''})</small></span>` })), 'Sin hechos registrados.')}
        ${stimulusBox(a)}
        ${list('Alertas', a.alerts, 'Sin alertas.')}
        ${list('Datos que faltan', [...(r.missing || []).map(m => `${m.field}: ${m.reason}`), ...(a.pending_data || [])], 'No falta nada.')}
        ${list('Conflictos', a.conflicts, 'Sin conflictos.')}
        ${a.athlete_comment ? `<div class="crp-box"><h3>Comentario del atleta</h3><p>${esc(a.athlete_comment)}</p></div>` : ''}
        ${list('Método', a.method, '—')}
        ${list('Qué revisar', a.review_criteria, '—')}
        ${r.threshold && r.threshold.references_used && r.threshold.references_used.length ? list('Referencias de umbral aplicadas', r.threshold.references_used.map(x => `${x.indicator} ${x.value} ${x.unit} · ${x.method || 'método sin indicar'} · ${d(x.date)}`), '') : ''}
        ${r.type === 'month' ? `<div class="crp-box" id="crpHist" data-athlete="${esc(r.athlete_id)}" data-discipline="${esc(r.discipline || 'run')}"><h3>Historial publicado (12 meses)</h3><p class="crp-muted">Cargando…</p></div>` : ''}
        <div class="crp-box"><h3>Historial</h3><ul>${(r.events || []).map(e => `<li>${esc(EVENT[e.event] || e.event)} · ${esc(e.actor)} · ${esc(when(e.at))}</li>`).join('')}</ul>
          <p class="crp-muted">Revisiones: ${(r.revisions || []).map(x => `${x.revision} (${esc(REVIEW[x.review_status])}, ${esc(PUB[x.publication_status])})`).join(' · ')}</p></div>
      </div><div>
        <div class="crp-box"><h3>Lo que verá el atleta</h3>${phone(r.athlete_preview)}</div>
        <div class="crp-box"><h3>Editar el mensaje</h3>
          <label class="crp-field">Titular<input id="crpEdHead" maxlength="160" value="${esc(r.athlete_preview.headline)}" ${canEdit ? '' : 'disabled'}></label>
          <label class="crp-field">Resumen<textarea id="crpEdSum" rows="3" maxlength="1200" ${canEdit ? '' : 'disabled'}>${esc(r.athlete_preview.summary)}</textarea></label>
          <label class="crp-field">Qué se lleva<textarea id="crpEdIdea" rows="2" maxlength="1200" ${canEdit ? '' : 'disabled'}>${esc(r.athlete_preview.idea || '')}</textarea></label>
          <p class="crp-muted">Texto original: ${esc(r.generated.summary)}</p>
          <div class="crp-actions"><button type="button" class="crp-btn" data-crp-act="edit" ${canEdit ? '' : 'disabled'}>Guardar edición</button>${r.edits ? '<button type="button" class="crp-btn" data-crp-act="reset">Volver al texto original</button>' : ''}</div></div>
        <div class="crp-box"><h3>Decidir</h3>
          <label class="crp-field">Nota al devolver (opcional)<input id="crpNote" maxlength="600"></label>
          <div class="crp-actions">
            <button type="button" class="crp-btn lime" data-crp-act="approve" ${['draft', 'returned'].includes(r.review_status) ? '' : 'disabled'}>Aprobar</button>
            <button type="button" class="crp-btn" data-crp-act="return" ${['draft', 'approved'].includes(r.review_status) && r.publication_status !== 'published' ? '' : 'disabled'}>Devolver</button>
            <button type="button" class="crp-btn red" data-crp-act="discard" ${r.review_status !== 'discarded' && r.publication_status !== 'published' ? '' : 'disabled'}>Descartar</button>
            <button type="button" class="crp-btn dark" data-crp-act="publish" ${r.review_status === 'approved' && r.publication_status !== 'published' && pubOk ? '' : 'disabled'}>${r.publication_status === 'failed' ? 'Reintentar publicación' : 'Publicar al atleta'}</button>
            <button type="button" class="crp-btn red" data-crp-act="revoke" ${r.publication_status === 'published' ? '' : 'disabled'}>Retirar publicación</button>
          </div>
          <p class="crp-muted">${pubOk ? 'Publicar deja el informe en la app del atleta con un único aviso dentro de la app. No se envían correos ni mensajes.' : esc(r.publish && r.publish.reason || 'La publicación está desactivada.')}</p>
          <p class="crp-err" id="crpMsg" role="status"></p></div>
      </div></div></div>`;
  }
  async function openReport(id) {
    styles();
    let back = q('#crpBack');
    if (!back) { back = document.createElement('div'); back.id = 'crpBack'; back.className = 'crp-back'; document.body.appendChild(back); back.addEventListener('click', e => { if (e.target === back) close(); }); }
    back.hidden = false;
    back.innerHTML = '<div class="crp-modal"><p>Cargando…</p></div>';
    try { st.open = (await api(`/api/coach/reports/${encodeURIComponent(id)}`)).report; back.innerHTML = detailHtml(st.open); back.querySelector('[data-crp-close]').focus(); coachHistory(); }
    catch (error) { back.innerHTML = `<div class="crp-modal"><p class="crp-err">${esc(error.message)}</p><button type="button" class="crp-btn" data-crp-close>Cerrar</button></div>`; }
  }
  // Lo mismo que verá el deportista en «Tu historial»: cierres publicados, por serie y sin rellenar huecos.
  async function coachHistory() {
    const box = q('#crpHist'); if (!box) return;
    const series = ((st.open.athlete_preview && st.open.athlete_preview.history && st.open.athlete_preview.history.series) || ['LT1', 'LT2', 'EFFICIENCY_HR', 'THRESHOLD_ESTIMATE']);
    try {
      const all = await Promise.all(series.map(x => api(`/api/coach/athletes/${encodeURIComponent(box.dataset.athlete)}/report-history?discipline=${encodeURIComponent(box.dataset.discipline)}&series=${encodeURIComponent(x)}&months=12`)));
      box.innerHTML = `<h3>Historial publicado (12 meses)</h3>${all.map(h => `<p><b>${esc(h.label)}</b> · ${h.points.filter(p => p.state === 'dato').length} de 12 meses con dato</p><ul>${h.points.filter(p => p.state === 'dato' || p.state === 'sin_dato').map(p => `<li>${esc(p.month)}: ${esc(p.state === 'dato' ? `${p.label}${p.method ? ` · ${p.method}` : ''}${p.break ? ` · ${p.break_text}` : ''}` : p.text)}</li>`).join('') || '<li>Sin cierres publicados.</li>'}</ul>`).join('')}`;
    } catch (error) { box.innerHTML = `<h3>Historial publicado</h3><p class="crp-err">${esc(error.message)}</p>`; }
  }
  function close() { const b = q('#crpBack'); if (b) { b.hidden = true; b.innerHTML = ''; } st.open = null; refresh(true); }
  async function act(action) {
    if (!st.open || st.busy) return;
    const id = st.open.id;
    const msg = q('#crpMsg');
    const body = action === 'edit' ? { headline: q('#crpEdHead').value, summary: q('#crpEdSum').value, idea: q('#crpEdIdea').value }
      : action === 'reset' ? { headline: '', summary: '', idea: '' } : action === 'return' ? { note: q('#crpNote').value } : {};
    if (action === 'revoke' && !window.confirm('¿Retirar el informe de la app del atleta? Se conserva en el historial.')) return;
    st.busy = true;
    try {
      st.open = (await api(`/api/coach/reports/${encodeURIComponent(id)}/${action === 'reset' ? 'edit' : action}`, { method: 'POST', body: JSON.stringify(body) })).report;
      q('#crpBack').innerHTML = detailHtml(st.open);
      const m = q('#crpMsg'); if (m) { m.style.color = '#00533f'; m.textContent = { edit: 'Edición guardada.', reset: 'Texto original recuperado.', approve: 'Aprobado.', return: 'Devuelto.', discard: 'Descartado.', publish: 'Publicado.', revoke: 'Retirado.' }[action]; }
    } catch (error) { if (msg) { msg.style.color = ''; msg.textContent = error.message; } }
    finally { st.busy = false; }
  }

  // ---------- Preparar a mano y registrar umbrales ----------
  async function openNew() {
    styles();
    let back = q('#crpBack');
    if (!back) { back = document.createElement('div'); back.id = 'crpBack'; back.className = 'crp-back'; document.body.appendChild(back); back.addEventListener('click', e => { if (e.target === back) close(); }); }
    back.hidden = false;
    const opts = st.athletes.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    back.innerHTML = `<div class="crp-modal" role="dialog" aria-modal="true" aria-labelledby="crpNewT"><div style="display:flex;justify-content:space-between"><h2 id="crpNewT" style="margin:0">Preparar un informe</h2><button type="button" class="crp-btn" data-crp-close>Cerrar</button></div>
      <div class="crp-grid"><div class="crp-box"><h3>Borrador</h3>
        <label class="crp-field">Deportista<select id="crpAth">${opts}</select></label>
        <label class="crp-field">Tipo<select id="crpType"><option value="session">Sesión (id de la sesión)</option><option value="week">Semana (lunes AAAA-MM-DD)</option><option value="month">Mes (AAAA-MM)</option><option value="block">Mesociclo (id)</option><option value="season">Temporada (id)</option></select></label>
        <label class="crp-field">Referencia<input id="crpRef" placeholder="2026-12"></label>
        <div class="crp-actions"><button type="button" class="crp-btn lime" data-crp-gen>Preparar borrador</button><button type="button" class="crp-btn" data-crp-close-periods>Preparar los cierres pendientes</button></div>
        <p class="crp-err" id="crpGenMsg" role="status"></p></div>
      <div class="crp-box"><h3>Referencias de umbral</h3><p class="crp-muted">Solo mediciones con método y fecha. Se guardan como observación; al aceptarlas pasan a ser referencia desde su fecha. Los informes nunca cambian zonas.</p>
        <div id="crpObs" class="crp-ev">Elige un deportista…</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <label class="crp-field">Indicador<select id="crpOInd"><option>LT1</option><option>LT2</option><option>VT1</option><option>VT2</option><option>FTP</option><option>CP</option><option>CS</option></select></label>
          <label class="crp-field">Disciplina<select id="crpODisc"><option value="run">Carrera</option><option value="trail">Trail</option><option value="ride">Bici</option></select></label>
          <label class="crp-field">Valor<input id="crpOVal" placeholder="256 (s/km) o 238 (W)"></label>
          <label class="crp-field">Unidad<select id="crpOUnit"><option value="s_km">s/km</option><option value="w">W</option><option value="ppm">ppm</option></select></label>
          <label class="crp-field">Pulso asociado<input id="crpOHr" placeholder="158"></label>
          <label class="crp-field">Fecha efectiva<input id="crpODate" type="date"></label>
          <label class="crp-field">Método<input id="crpOMethod" placeholder="Lactato en sangre"></label>
          <label class="crp-field">Protocolo y versión<input id="crpOProt" placeholder="Escalonado 1 km · P1"></label>
        </div>
        <label class="crp-field">Fuente y limitaciones<input id="crpOSrc" placeholder="Informe de laboratorio del 27 nov"></label>
        <div class="crp-actions"><button type="button" class="crp-btn" data-crp-obs-add>Registrar observación</button></div><p class="crp-err" id="crpObsMsg" role="status"></p></div></div></div>`;
    q('#crpAth').addEventListener('change', loadObs); loadObs();
  }
  async function loadObs() {
    const id = q('#crpAth')?.value; const box = q('#crpObs'); if (!id || !box) return;
    try {
      const rows = (await api(`/api/coach/athletes/${encodeURIComponent(id)}/threshold-observations`)).observations || [];
      box.innerHTML = rows.length ? rows.map(o => `<div class="crp-row"><span><b>${esc(o.indicator)} · ${esc(o.value)} ${esc(o.unit === 's_km' ? 's/km' : o.unit)}</b><small>${esc(o.discipline)} · ${esc(o.method || '—')} · ${esc(o.protocol || '—')} · ${esc(d(o.effective_date))}</small></span><span><span class="crp-pill ${o.status === 'accepted' ? 'ok' : o.status === 'rejected' || o.status === 'superseded' ? 'bad' : 'warn'}">${esc(o.status)}</span>${o.status === 'observation' ? `<button type="button" class="crp-btn" data-crp-obs="${esc(o.id)}" data-v="accept">Aceptar</button><button type="button" class="crp-btn red" data-crp-obs="${esc(o.id)}" data-v="reject">Rechazar</button>` : ''}</span></div>`).join('') : '<p class="crp-muted">Sin referencias registradas.</p>';
    } catch (error) { box.innerHTML = `<p class="crp-err">${esc(error.message)}</p>`; }
  }
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-crp-open],[data-crp-close],[data-crp-act],[data-crp-new],[data-crp-gen],[data-crp-close-periods],[data-crp-obs],[data-crp-obs-add]'); if (!t) return;
    const ds = t.dataset;
    if (ds.crpOpen) return openReport(ds.crpOpen);
    if ('crpClose' in ds) return close();
    if (ds.crpAct) return act(ds.crpAct);
    if ('crpNew' in ds) return openNew();
    if ('crpGen' in ds || 'crpClosePeriods' in ds) {
      const m = q('#crpGenMsg'); m.textContent = 'Preparando…';
      const athlete = q('#crpAth').value, type = q('#crpType').value, ref = q('#crpRef').value.trim();
      const refObj = type === 'session' ? { workout_id: ref } : type === 'week' ? { week_start: ref } : type === 'month' ? { month: ref, discipline: 'run' } : type === 'block' ? { block_id: ref } : { season_id: ref };
      try {
        if ('crpGen' in ds) { const out = await api('/api/coach/reports/generate', { method: 'POST', body: JSON.stringify({ athlete_id: athlete, type, ref: refObj }) }); return openReport(out.report.id); }
        const out = await api('/api/coach/reports/close-periods', { method: 'POST', body: JSON.stringify({ athlete_id: athlete }) });
        m.style.color = '#00533f'; m.textContent = out.results.map(r => `${TYPE[r.type]}: ${r.error ? r.error : r.action}`).join(' · ');
      } catch (error) { m.style.color = ''; m.textContent = error.message; }
      return;
    }
    if (ds.crpObs) { try { await api(`/api/coach/athletes/${encodeURIComponent(q('#crpAth').value)}/threshold-observations/${encodeURIComponent(ds.crpObs)}/${ds.v}`, { method: 'POST', body: '{}' }); loadObs(); } catch (error) { q('#crpObsMsg').textContent = error.message; } return; }
    if ('crpObsAdd' in ds) {
      const [protocol, version] = q('#crpOProt').value.split(/\s*·\s*v?(?=\d+$)/);
      const body = { indicator: q('#crpOInd').value, discipline: q('#crpODisc').value, value: q('#crpOVal').value, unit: q('#crpOUnit').value, hr_ppm: q('#crpOHr').value || null, effective_date: q('#crpODate').value, method: q('#crpOMethod').value, protocol: protocol || q('#crpOProt').value, protocol_version: version || '1', source: q('#crpOSrc').value };
      try { await api(`/api/coach/athletes/${encodeURIComponent(q('#crpAth').value)}/threshold-observations`, { method: 'POST', body: JSON.stringify(body) }); q('#crpObsMsg').style.color = '#00533f'; q('#crpObsMsg').textContent = 'Registrada como observación. Acéptala para usarla como referencia.'; loadObs(); }
      catch (error) { q('#crpObsMsg').style.color = ''; q('#crpObsMsg').textContent = error.message; }
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && q('#crpBack') && !q('#crpBack').hidden) close(); });
  // «Para revisar» se repinta al entrar y al actualizar: se vuelve a colocar la bandeja.
  const boot = () => { refresh(); new MutationObserver(() => { const m = q('#rdReviewMain'); if (st.config && st.config.mode !== 'off' && (!q('#crpReview') || (m && q('#crpReview').parentElement !== m))) paint(); }).observe(document.body, { childList: true, subtree: true }); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
  setInterval(() => refresh(), 5 * 60 * 1000);
  window.RunflowCoachReports = { refresh, openReport, openNew };
})();
