// RunFlow · Informes de entrenamiento: simulación completa con los seis perfiles FICTICIOS en un entorno aislado.
// 1. Estado sintético (scripts/fixtures/informes-demo.cjs) en una carpeta temporal y servidor en modo demostración.
// 2. Como entrenador: prepara, aprueba y publica los informes de cada perfil (el correo no existe: solo aviso interno).
// 3. En el navegador (360, 390 y 412 px): aviso en Hoy, «Mis informes» con los cinco periodos, detalle desplegable,
//    teclado, volver atrás, texto aumentado, sin conexión y desbordamiento lateral. Capturas en la carpeta indicada.
// 4. Escribe ejemplos.json con la revisión del entrenador y la vista del atleta de cada perfil.
// No forma parte de CI (necesita Chrome y Playwright). Uso:
//   node scripts/e2e-informes.cjs <carpeta-salida>      Variables: PLAYWRIGHT (módulo), CHROME (ejecutable).
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const R = require('../public/js/training-reports-model.js');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(os.tmpdir(), 'rf-informes-e2e');
const TODAY = '2027-01-02';
const PORT = 8600 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const notes = new Set();
const WIDTHS = (process.env.E2E_WIDTHS || '360,390,412').split(',').map(Number);
const results = [];
const record = (profile, width, check, ok, note = '') => { results.push({ profile, width, check, ok: Boolean(ok), note }); if (!ok) console.log(`FALLO ${profile} ${width} ${check} ${note}`); };
let DATA;

async function call(user, method, url, body) {
  const r = await fetch(`${BASE}${url}`, { method, headers: { Cookie: `rf_demo_user=${user}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${data.error}`);
  return data;
}
// El servidor reescribe el archivo al guardar: se reintenta si se lee a medias.
const state = () => { for (let i = 0; i < 20; i += 1) { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'demo-state.json'), 'utf8')); } catch { execFileSync('sleep', ['0.05']); } } throw new Error('No se pudo leer el estado'); };
const A = key => state().athletes.find(a => a.id === `a-${key}`);
const prev = (key, back) => A(key).microcycles.find(m => m.week_start === R.addDays(A(key).week.week_start, -7 * back));

// Qué se prepara para cada perfil (el entrenador lo revisa y lo publica).
const PLAN = {
  demo: () => [['session', { workout_id: prev('demo', 1).workouts[4].id }], ['week', { week_start: prev('demo', 1).week_start }], ['month', { month: '2026-12', discipline: 'run' }], ['block', { block_id: 'meso-demo-1' }], ['season', { season_id: 'season-demo-2026' }]],
  experimentado: () => [['session', { workout_id: prev('experimentado', 2).workouts[1].id }], ['week', { week_start: prev('experimentado', 2).week_start }], ['month', { month: '2026-11', discipline: 'run' }], ['month', { month: '2026-12', discipline: 'run' }], ['block', { block_id: 'meso-marta-1' }]],
  trail: () => [['session', { workout_id: prev('trail', 1).workouts[1].id }], ['week', { week_start: prev('trail', 1).week_start }], ['month', { month: '2026-12', discipline: 'run' }]],
  ciclista: () => [['session', { workout_id: prev('ciclista', 1).workouts[3].id }], ['week', { week_start: prev('ciclista', 1).week_start }], ['month', { month: '2026-12', discipline: 'ride' }]],
  fuerza: () => [['session', { workout_id: prev('fuerza', 1).workouts[0].id }], ['week', { week_start: prev('fuerza', 1).week_start }]],
  futbol: () => [['session', { workout_id: prev('futbol', 1).workouts[5].id }], ['week', { week_start: prev('futbol', 1).week_start }]],
};
const LABEL = { demo: 'Aitor Demo · principiante (plan B)', experimentado: 'Marta Ejemplo · asfalto (umbrales medidos comparables)', trail: 'Iker Prueba · trail (datos insuficientes)', ciclista: 'Nerea Ficticia · bici (FTP)', fuerza: 'Laura Simulada · fuerza dirigida', futbol: 'Jon Inventado · fútbol juvenil (menor)' };

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-informes-e2e-'));
  execFileSync(process.execPath, [path.join(__dirname, 'fixtures/informes-demo.cjs'), DATA, TODAY], { stdio: 'ignore' });
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, NO_PROXY: '127.0.0.1' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
    // ---------- Entrenador: preparar, revisar, aprobar y publicar ----------
    const examples = {};
    for (const [key, plan] of Object.entries(PLAN)) {
      examples[key] = { perfil: LABEL[key], informes: [] };
      for (const [type, ref] of plan()) {
        const gen = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: `a-${key}`, type, ref });
        const id = gen.report.id;
        const before = (state().athlete_report_notices || []).filter(n => n.report_id === id).length;
        await call('u-coach', 'POST', `/api/coach/reports/${id}/approve`);
        const pub = await call('u-coach', 'POST', `/api/coach/reports/${id}/publish`);
        const after = (state().athlete_report_notices || []).filter(n => n.report_id === id).length;
        record(key, 0, `${type}: sin aviso antes de aprobar, uno después`, before === 0 && after === 1);
        const mine = await call(`u-${key}`, 'GET', `/api/athlete/reports/${id}`);
        record(key, 0, `${type}: el atleta ve solo su versión publicada`, mine.report && !JSON.stringify(mine).includes('coach_annex'));
        examples[key].informes.push({ tipo: type, revision_entrenador: { estado: [pub.report.review_status, pub.report.publication_status], hechos: pub.report.evidence.map(e => `${e.kind} · ${e.text} (${e.source})`), alertas: pub.report.coach_annex.alerts, datos_que_faltan: pub.report.missing.map(m => `${m.field}: ${m.reason}`).concat(pub.report.coach_annex.pending_data), metodo: pub.report.coach_annex.method, que_revisar: pub.report.coach_annex.review_criteria, referencias: pub.report.threshold ? pub.report.threshold.references_used : [], estimulo: pub.report.coach_annex.stimulus || null, cumplimiento: pub.report.coach_annex.compliance || null, trabajado: pub.report.coach_annex.worked ? { rows: pub.report.coach_annex.worked.rows, deviations: pub.report.coach_annex.worked.deviations } : null }, vista_atleta: R.athleteTexts(mine.report).split('\n') });
        const secret = JSON.stringify(mine) + JSON.stringify(pub);
        record(key, 0, `${type}: sin nota privada`, !secret.includes('NOTA PRIVADA'));
      }
    }
    fs.writeFileSync(path.join(OUT, 'ejemplos.json'), JSON.stringify(examples, null, 2));
    const shown = {}; globalThis.__shown = shown;

    // ---------- Navegador ----------
    const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
    for (const key of process.env.ONLY_COACH ? [] : Object.keys(PLAN)) {
      for (const width of WIDTHS) {
        const errors = [];
        const ctx = await browser.newContext({ viewport: { width, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
        await ctx.addCookies([{ name: 'rf_demo_user', value: `u-${key}`, url: BASE }]);
        await ctx.addInitScript(() => { sessionStorage.setItem('runflow_session_chosen', '1'); });
        await ctx.route('**/api/v2/athlete/**', route => route.fulfill({ json: {} })); // chequeo diario: vive en Supabase (simulado)
        // El aviso se marca leído al abrirlo (probado en test-informes-servicio). Aquí se simula la marca
        // para que el mismo aviso se pueda fotografiar en los tres tamaños.
        if (width !== WIDTHS[WIDTHS.length - 1]) await ctx.route('**/api/athlete/report-notices/read', route => route.fulfill({ json: { ok: true } }));
        const page = await ctx.newPage();
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`${BASE}/athlete`);
        await page.waitForSelector('#mvToday .mv-intro', { timeout: 15000 });
        const notice = await page.waitForSelector('#rpNotice', { timeout: 8000 }).catch(() => null);
        record(key, width, 'aviso en Hoy', notice);
        const links = notice ? await page.$$eval('#rpNotice [data-rp-open]', b => b.length) : 0;
        record(key, width, 'un enlace por informe en una sola tarjeta', links === PLAN[key]().length, `${links}`);
        if (width === 390) await page.screenshot({ path: path.join(OUT, `${key}-${width}-hoy-aviso.png`) });
        await page.click('#rpNotice [data-rp-open]');
        await page.waitForSelector('#rpBody .rp-hero');
        for (const [type, label] of [['session', 'Sesión'], ['week', 'Semana'], ['month', 'Mes'], ['block', 'Mesociclo'], ['season', 'Temporada']]) {
          await page.click(`[data-rp-type="${type}"]`);
          await page.waitForFunction(t => document.querySelector(`[data-rp-type="${t}"]`)?.getAttribute('aria-pressed') === 'true', type);
          const has = PLAN[key]().some(([t]) => t === type);
          const text = await page.$eval('#rpBody', el => el.innerText);
          if (width === 390 && has) {
            shown[`${key} · ${label}`] = text; // primera vista (20 segundos)
            await page.evaluate(() => document.querySelectorAll('#rpBody details').forEach(d => { d.open = true; }));
            shown[`${key} · ${label} · con detalles técnicos`] = await page.$eval('#rpBody', el => el.innerText);
            await page.evaluate(() => document.querySelectorAll('#rpBody details').forEach(d => { d.open = false; }));
          }
          if (has && type === 'session') {
            const order = await page.$$eval('#rpBody [data-rp-q]', els => els.map(e => e.dataset.rpQ));
            record(key, width, 'sesión: título, estado y las cuatro preguntas en orden', (await page.$('#rpBody .rp-hero .rp-status')) && order.join(',') === 'queriamos,trabajado,conseguido,aprender', order.join(','));
            record(key, width, 'sesión: detalles técnicos plegados al abrir', await page.$eval('#rpBody .rp-tech', d => !d.open));
          }
          record(key, width, `${label}: ${has ? 'informe' : 'estado vacío explicado'}`, has ? /\S/.test(text) && !/Todavía no tienes/.test(text) : /Todavía no tienes informes/.test(text));
          for (const s of await page.$$('#rpBody summary')) { if (await s.isVisible()) { await s.click(); await s.click(); } }
          const sw = await page.evaluate(() => document.documentElement.scrollWidth);
          record(key, width, `${label}: sin desplazamiento lateral`, sw <= width, `${sw}`);
          const small = await page.$$eval('#mvReports button, #mvReports summary, #mvReports select', els => els.filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 20)));
          record(key, width, `${label}: controles de 44 px o más`, !small.length, small.join(','));
          if (has) {
            await page.evaluate(() => document.querySelectorAll('#rpBody details').forEach(d => { d.open = true; }));
            await page.screenshot({ path: path.join(OUT, `${key}-${width}-${type}.png`), fullPage: true });
            await page.evaluate(() => document.querySelectorAll('#rpBody details').forEach(d => { d.open = false; }));
          }
        }
        // Cifras del guion (comprobación equivalente a 05_PRUEBA_MAQUETA sobre la implementación real).
        if (key === 'experimentado') {
          await page.click('[data-rp-type="session"]');
          await page.evaluate(() => document.querySelectorAll('#rpBody details').forEach(d => { d.open = true; }));
          const s = await page.$eval('#rpBody', el => el.innerText);
          record(key, width, 'sesión: 2 de 3 series dentro → 🟠 parcialmente conseguido', /Objetivo parcialmente conseguido/.test(s), s.match(/Objetivo[^\n]*/)?.[0] || '');
          record(key, width, 'sesión: 24 min de trabajo y 2 de 3 en el rango', /24 min/.test(s) && /2 de 3/.test(s));
          // Revisión PR 204 (caso 1): series mixtas descritas una a una; no se afirma cercanía a LT2.
          record(key, width, 'sesión: texto presentado describe las series y no afirma cercanía', /La 1\.ª y la 2\.ª serie quedaron dentro de la banda prevista para LT2/.test(s) && !/es compatible con ese objetivo/.test(s), s.match(/Buscábamos[^\n]*/)?.[0] || '');
          await page.click('[data-rp-type="month"]');
          const m = await page.$eval('#rpBody', el => el.innerText);
          record(key, width, 'mes: 7 s/km en LT1 y 4 s/km en LT2', /7 s\/km/.test(m) && /4 s\/km/.test(m));
          // Historial navegable: 3/6/12 meses y cambio de dato, con los cierres publicados de noviembre y diciembre.
          await page.waitForSelector('#rpHistory .rp-hist');
          const h6 = await page.$eval('#rpHistory', el => el.innerText);
          record(key, width, 'historial: LT2 de noviembre y diciembre, 4 s/km', /4:16\/km/.test(h6) && /4:12\/km/.test(h6) && /4 s\/km más rápido/.test(h6), h6.slice(0, 160));
          await page.click('[data-rp-months="12"]');
          await page.waitForFunction(() => document.querySelectorAll('#rpHistory .rp-hist-row').length === 12);
          record(key, width, 'historial: 12 meses con huecos sin rellenar', (await page.$$eval('#rpHistory .rp-hist-row.gap', els => els.length)) === 10);
          await page.selectOption('#rpHistSeries', 'LT1');
          await page.waitForFunction(() => /4:59\/km/.test(document.querySelector('#rpHistory')?.innerText || ''));
          record(key, width, 'historial: cambiar a LT1', true);
          await page.selectOption('#rpHistSeries', 'EFFICIENCY_HR');
          await page.waitForFunction(() => /pulso fijo/.test(document.querySelector('#rpHistory')?.innerText || ''));
          record(key, width, 'historial: eficiencia separada de las pruebas', /No mide tus umbrales/.test(await page.$eval('#rpHistory', el => el.innerText)));
          const hsmall = await page.$$eval('#rpHistory button, #rpHistory select', els => els.filter(e => e.getBoundingClientRect().height < 44).length);
          record(key, width, 'historial: controles de 44 px o más', !hsmall);
          const hsw = await page.evaluate(() => document.documentElement.scrollWidth);
          record(key, width, 'historial: sin desplazamiento lateral', hsw <= width, `${hsw}`);
          await page.selectOption('#rpHistSeries', 'LT2');
          await page.waitForFunction(() => /4:12\/km/.test(document.querySelector('#rpHistory')?.innerText || ''));
          await page.$eval('#rpHistory', el => el.scrollIntoView());
          await page.locator('#rpHistory').screenshot({ path: path.join(OUT, `${key}-${width}-historial.png`) });
          await page.click('[data-rp-months="6"]');
        }
        if (key === 'trail') {
          await page.click('[data-rp-type="month"]');
          const m = await page.$eval('#rpBody', el => el.innerText);
          record(key, width, 'mes sin prueba: no hay resta y lo explica', !/más rápido en LT/.test(m) && /Sin una prueba|Sin nueva evaluación/i.test(m));
        }
        // Teclado y lector de pantalla: los periodos son botones con aria-pressed y región aria-live.
        await page.focus('[data-rp-type="week"]'); await page.keyboard.press('Enter');
        record(key, width, 'teclado: Intro cambia de periodo', await page.$eval('[data-rp-type="week"]', b => b.getAttribute('aria-pressed') === 'true'));
        record(key, width, 'región viva para el lector de pantalla', await page.$eval('#rpBody', el => el.getAttribute('aria-live') === 'polite'));
        // Volver: el botón Atrás del sistema regresa a Hoy.
        await page.goBack();
        await page.waitForTimeout(300);
        record(key, width, 'volver atrás', await page.evaluate(() => document.querySelector('#todayView')?.classList.contains('active')));
        // Entrada desde Evolución.
        await page.click('.mv-nav [data-mv-go="evolution"]');
        const entry = await page.waitForSelector('#rpEvoEntry', { timeout: 6000 }).catch(() => null);
        record(key, width, 'entrada desde Evolución', entry);
        if (entry) { await page.locator('#rpEvoEntry button, #rpEvoEntry a, #rpEvoEntry').first().click(); await page.waitForSelector('#rpBody'); }
        // Texto aumentado (equivalente a 130 % de zoom): sin desbordamiento.
        await page.evaluate(() => { document.documentElement.style.zoom = '1.3'; });
        // Se mide el contenido de los informes; la cabecera común de la app (PR 203) se anota aparte.
        const over = await page.evaluate(w => [...document.querySelectorAll('#mvReports *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1).slice(0, 4).map(e => `${e.tagName}.${e.className} «${(e.textContent || '').trim().slice(0, 30)}» ${Math.round(e.getBoundingClientRect().right)}`), width);
        record(key, width, 'texto aumentado 130 %: los informes no desbordan', !over.length, over.join(' | '));
        const head = await page.evaluate(w => Math.round(document.querySelector('#mvAvatar')?.getBoundingClientRect().right || 0) <= w, width);
        if (!head) notes.add(`Cabecera de la app (PR 203): con texto al 130 % el botón de perfil sobresale unos píxeles a ${width} px.`);
        if (width === 360 && key === 'experimentado') await page.screenshot({ path: path.join(OUT, `${key}-${width}-texto-aumentado.png`), fullPage: true });
        await page.evaluate(() => { document.documentElement.style.zoom = ''; });
        // Sin conexión.
        await ctx.setOffline(true);
        await page.evaluate(() => { window.RunflowReportsUI.state.data = null; window.RunflowReportsUI.state.error = null; return window.RunflowReportsUI.render(); });
        const off = await page.$eval('#mvReports', el => el.innerText);
        record(key, width, 'sin conexión: lo dice y ofrece reintentar', /Sin conexión|Reintentar/.test(off));
        if (width === 390 && key === 'demo') await page.screenshot({ path: path.join(OUT, `${key}-${width}-sin-conexion.png`) });
        await ctx.setOffline(false);
        record(key, width, 'sin errores de página', !errors.length, errors.join(' | ').slice(0, 300));
        await ctx.close();
      }
    }
    // ---------- Estados del objetivo (🟢 🟠 🔴 🔵 ⚪) ----------
    // Informes de sesión de los escenarios ficticios construidos con el mismo modelo y la misma lista cerrada de campos
    // (athleteView) que usa el servidor; se sirven a la app real para fotografiar cada estado en 360, 390 y 412 px.
    {
      const { SCENARIOS, session: sc } = require('./fixtures/informes-escenarios.cjs');
      const pick = id => SCENARIOS.find(x => x[0] === id)[2]();
      const naranja = sc({ title: 'Series LT2', meta: { threshold_link: 'LT2' }, reps: [{ p: 256, d: 480 }, { p: 255, d: 480 }, { p: 249, d: 480 }], range: { min: 252, max: 260 }, log: { status: 'completed', actual_duration_min: 50, rpe: 7 }, rpe_target: '7-8' });
      const STATES = [['verde', pick('01')], ['naranja', naranja], ['rojo', pick('06')], ['azul', pick('10')], ['blanco', pick('13')]];
      const views = STATES.map(([code, input], i) => ({ ...R.athleteView(R.buildSessionReport(input), null, { id: `estado-${code}`, revision: 1, published_at: '2027-01-02T09:00:00Z' }), period: { start: `2026-12-${String(10 + i).padStart(2, '0')}`, end: `2026-12-${String(10 + i).padStart(2, '0')}` } }));
      for (const width of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
        await ctx.addCookies([{ name: 'rf_demo_user', value: 'u-experimentado', url: BASE }]);
        await ctx.addInitScript(() => { sessionStorage.setItem('runflow_session_chosen', '1'); });
        await ctx.route('**/api/v2/athlete/**', route => route.fulfill({ json: {} }));
        await ctx.route('**/api/athlete/reports', route => route.fulfill({ json: { enabled: true, reports: views, notices: [] } }));
        const page = await ctx.newPage();
        const errors = []; page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`${BASE}/athlete`);
        await page.waitForSelector('#mvToday .mv-intro', { timeout: 15000 });
        await page.evaluate(() => window.RunflowReportsUI.open('session'));
        await page.waitForSelector('#rpBody .rp-hero');
        for (const v of views) {
          const code = v.status.code;
          await page.selectOption('#rpPick', v.id);
          await page.waitForFunction(c => document.querySelector(`#rpBody .rp-st-${c}`), code);
          const text = await page.$eval('#rpBody', el => el.innerText);
          record(`estado-${code}`, width, `estado ${v.status.emoji} visible con su texto`, text.includes(v.status.label) && v.questions.every(q => text.includes(q.a)));
          const sw = await page.evaluate(() => document.documentElement.scrollWidth);
          record(`estado-${code}`, width, 'sin desplazamiento lateral', sw <= width, `${sw}`);
          const small = await page.$$eval('#mvReports button, #mvReports summary, #mvReports select', els => els.filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 20)));
          record(`estado-${code}`, width, 'controles de 44 px o más', !small.length, small.join(','));
          if (width === 390) shown[`estado ${v.status.emoji} ${v.status.label}`] = text;
          await page.screenshot({ path: path.join(OUT, `estado-${code}-${width}.png`), fullPage: true });
          if (width === 390 && code === 'naranja') {
            await page.evaluate(() => { document.querySelector('#rpBody .rp-tech').open = true; });
            await page.screenshot({ path: path.join(OUT, `estado-${code}-${width}-detalles.png`), fullPage: true });
          }
        }
        // La píldora abre la lección en «Aprender» (opcional; no cambia el cumplimiento).
        await page.selectOption('#rpPick', 'estado-verde');
        const pill = await page.$('#rpBody [data-mv-lesson]');
        if (pill) { await pill.click(); const sheet = await page.waitForSelector('#mvLessonSheet', { timeout: 4000 }).catch(() => null); record('estado-verde', width, 'la píldora abre la lección en Aprender', sheet); if (width === 390 && sheet) await page.screenshot({ path: path.join(OUT, `estado-verde-${width}-leccion.png`) }); }
        else record('estado-verde', width, 'la píldora abre la lección en Aprender', false, 'sin píldora');
        record('estados', width, 'sin errores de página', !errors.length, errors.join(' | ').slice(0, 300));
        await ctx.close();
      }
    }
    // ---------- Bandeja del entrenador ----------
    {
      // Un borrador pendiente de sensaciones para la captura (sesión sin valorar).
      const w = prev('trail', 1).workouts[2];
      const g = await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-trail', type: 'session', ref: { workout_id: w.id } });
      await call('u-coach', 'POST', '/api/coach/reports/generate', { athlete_id: 'a-experimentado', type: 'session', ref: { workout_id: prev('experimentado', 1).workouts[2].id } });
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await ctx.addCookies([{ name: 'rf_demo_user', value: 'u-coach', url: BASE }]);
      await ctx.addInitScript(() => { sessionStorage.setItem('runflow_session_chosen', '1'); });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/coach`);
      const missing = new Set(); page.on('response', r => { if (r.status() === 404) missing.add(new URL(r.url()).pathname); });
      page.on('pageerror', e => console.log('error coach:', String(e)));
      await page.waitForSelector('#crpReview', { state: 'attached', timeout: 20000 }).catch(() => null);
      await page.getByText('Para revisar', { exact: true }).first().click().catch(() => {});
      const tray = await page.waitForSelector('#crpReview', { timeout: 20000 }).catch(() => null);
      if (!tray) console.log('DEPURA', JSON.stringify(await page.evaluate(async () => ({ api: !!window.RunflowCoachReports, box: !!document.querySelector('#crpReview'), main: !!document.querySelector('#rdReviewMain'), sum: !!document.querySelector('#summaryView'), boxVisible: document.querySelector('#crpReview')?.offsetParent != null, cfg: await fetch('/api/coach/reports/config').then(r => r.status + ' ' + r.statusText), scripts: [...document.scripts].map(x => x.src).filter(x => /report|question/.test(x)) }))));
      record('coach', 1280, 'bandeja en Para revisar', tray);
      await page.waitForTimeout(500);
      record('coach', 1280, 'ninguna ruta de informes responde 404', ![...missing].some(p => /report|threshold/.test(p)), [...missing].join(', '));
      console.log('404 del coach (demo):', [...missing].join(', '));
      if (tray) { await tray.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'coach-bandeja.png') }); }
      await page.setViewportSize({ width: 1280, height: 2600 }); // el diálogo entero en la captura
      await page.evaluate(id => window.RunflowCoachReports.openReport(id), g.report.id);
      await page.waitForSelector('.crp-modal h2');
      await page.locator('.crp-modal').screenshot({ path: path.join(OUT, 'coach-revision-pendiente-sensaciones.png') });
      const marta = (await call('u-coach', 'GET', '/api/coach/reports?status=all&athlete_id=a-experimentado')).reports.find(r => r.type === 'month');
      await page.evaluate(id => window.RunflowCoachReports.openReport(id), marta.id);
      await page.waitForSelector('.crp-modal h2');
      await page.locator('.crp-modal').screenshot({ path: path.join(OUT, 'coach-revision-mes-publicado.png') });
      const martaS = (await call('u-coach', 'GET', '/api/coach/reports?status=all&athlete_id=a-experimentado')).reports.find(r => r.type === 'session' && r.publication_status === 'published');
      await page.evaluate(id => window.RunflowCoachReports.openReport(id), martaS.id);
      await page.waitForSelector('.crp-modal h2');
      const ctext = await page.$eval('.crp-modal', el => el.innerText);
      record('coach', 1280, 'sesión: análisis técnico (estímulo, cinco dimensiones, regla)', /Estímulo y cumplimiento/i.test(ctext) && /Objetivo deportivo/i.test(ctext) && /pendientes de validación deportiva/i.test(ctext));
      await page.locator('.crp-modal').screenshot({ path: path.join(OUT, 'coach-revision-sesion-estimulo.png') });
      const martaW = (await call('u-coach', 'GET', '/api/coach/reports?status=all&athlete_id=a-experimentado')).reports.find(r => r.type === 'week');
      await page.evaluate(id => window.RunflowCoachReports.openReport(id), martaW.id);
      await page.waitForSelector('.crp-modal h2');
      await page.locator('.crp-modal').screenshot({ path: path.join(OUT, 'coach-revision-semana-trabajado.png') });
      await page.evaluate(() => window.RunflowCoachReports.openNew());
      await page.waitForSelector('#crpObs .crp-row, #crpObs p');
      await page.selectOption('#crpAth', 'a-experimentado');
      await page.waitForTimeout(500);
      await page.locator('.crp-modal').screenshot({ path: path.join(OUT, 'coach-referencias-umbral.png') });
      await ctx.close();
    }
    await browser.close();
  } finally { server.kill(); }
  const fails = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(OUT, 'textos-presentados.json'), JSON.stringify(globalThis.__shown || {}, null, 2));
  fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify({ comprobaciones: results, notas: [...notes] }, null, 2));
  for (const n of notes) console.log('NOTA', n);
  console.log(`${results.length - fails.length} de ${results.length} comprobaciones correctas. Capturas y ejemplos en ${OUT}`);
  process.exitCode = fails.length ? 1 : 0;
}
main().catch(e => { console.error(e); process.exit(1); });
