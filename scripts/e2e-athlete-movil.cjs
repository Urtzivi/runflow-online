// RunFlow Athlete · experiencia móvil: simulación en navegador con perfiles sintéticos (no forma parte de CI: necesita
// Chrome y Playwright). Arranca el servidor en modo demostración con el estado de scripts/fixtures/atleta-movil-demo.cjs.
// Uso: node scripts/e2e-athlete-movil.cjs [carpeta-capturas]
// Variables: PLAYWRIGHT (ruta del módulo), CHROME (ejecutable). Sin datos reales.
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(os.tmpdir(), 'rf-e2e-capturas');
const TODAY = '2027-01-01';
const PORT = 8790 + Math.floor(Math.random() * 9);
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILES = (process.env.E2E_PROFILES || 'demo,experimentado,trail,ciclista,fuerza,futbol').split(',');
const WIDTHS = (process.env.E2E_WIDTHS || '360,390,412').split(',').map(Number);
const results = [];
const record = (profile, width, check, ok, note = '') => { results.push({ profile, width, check, ok, note }); };

async function newPage(browser, user, width, errors) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addCookies([{ name: 'rf_demo_user', value: user, url: BASE }]);
  await ctx.addInitScript(() => { sessionStorage.setItem('runflow_session_chosen', '1'); });
  // Simulado: el chequeo diario vive en un gancho con Supabase que no existe en demostración.
  let checkin = null;
  await ctx.route('**/api/v2/athlete/daily-checkin', async route => {
    if (route.request().method() === 'POST') { const b = JSON.parse(route.request().postData() || '{}'); checkin = { date: TODAY, recovery_score: b.recovery_score }; return route.fulfill({ status: 201, json: { today: checkin, stats: { count: 1 }, history: [checkin] } }); }
    return route.fulfill({ json: { today: checkin, stats: { count: checkin ? 1 : 0 }, history: checkin ? [checkin] : [] } });
  });
  await ctx.route('**/api/v2/athlete/{banner,load-metrics,pending-feedback}', route => route.fulfill({ json: {} }));
  // Simulado: el servidor de demostración no guarda instantáneas de rendimiento; se sirven las del estado sintético.
  await ctx.route('**/api/athlete/performance*', async route => {
    const res = await route.fetch(); const body = await res.json();
    const state = JSON.parse(fs.readFileSync(path.join(DATA, 'demo-state.json'), 'utf8'));
    const aid = state.users.find(u => u.id === user).athlete_id;
    body.history = state.performance_snapshots.filter(s => s.athlete_id === aid).sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
    body.latest = body.history[body.history.length - 1] || null;
    return route.fulfill({ response: res, json: body });
  });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(`${TODAY}T10:15:00+01:00`) });
  page.on('pageerror', e => errors.push(`error de página: ${e.message}`));
  return { ctx, page };
}
const visibleText = page => page.evaluate(() => [...document.querySelectorAll('.mv-host, .mv-sheet-back:not(.mv-hide), #mvGuide:not(.mv-hide)')].map(e => e.innerText).join('\n'));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
const click = (page, sel) => page.locator(sel).first().click({ timeout: 8000 });
const wait = ms => new Promise(r => setTimeout(r, ms));

let DATA;
(async () => {
  DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-e2e-'));
  fs.mkdirSync(OUT, { recursive: true });
  execFileSync(process.execPath, [path.join(__dirname, 'fixtures', 'atleta-movil-demo.cjs'), DATA, TODAY]);
  const start = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8').match(/startCommand: node (.*)/)[1].split(/\s+/);
  const server = spawn(process.execPath, start, { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA }, stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) break; } catch {} await wait(150); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-proxy-server'] });
  try {
    for (const profile of PROFILES) for (const width of WIDTHS) {
      const errors = [];
      const { ctx, page } = await newPage(browser, `u-${profile}`, width, errors);
      const tag = `${profile}-${width}`;
      try {
        await page.goto(`${BASE}/athlete`, { waitUntil: 'load' }); await page.waitForTimeout(3500);
        const legacyModal = await page.locator('#runflowMorningCheckin:not(.hidden)').count();
        record(profile, width, 'Hoy sin ventana antigua encima', legacyModal === 0);
        let t = await visibleText(page);
        record(profile, width, 'Hoy pinta sesión o descanso', /Sesión de hoy|Descanso|Hoy toca|Caminar|Rodaje|Bici|Clase|Entrenamiento|Trail|Cuestas|Partido|Series|descanso/i.test(t));
        await shot(page, `${tag}-hoy`);
        // Sesión de hoy (si la hay) y su hoja.
        if (await page.locator('#mvToday [data-mv-session]').count()) {
          await click(page, '#mvToday [data-mv-session]'); await page.waitForTimeout(700);
          t = await visibleText(page);
          record(profile, width, 'Ficha de la sesión abre', /Iniciar guía|Ya he entrenado|Valorar|Detalle completo/.test(t));
          await shot(page, `${tag}-sesion`);
          await page.goBack(); await page.waitForTimeout(400);
        }
        await click(page, '.mv-nav [data-mv-go="week"]'); await page.waitForTimeout(900);
        t = await visibleText(page);
        record(profile, width, 'Semana con estados', /Pendiente|Completada|Hoy|Descanso|Opcional|Por confirmar|Parcial/.test(t));
        await shot(page, `${tag}-semana`);
        await click(page, '.mv-nav [data-mv-go="evolution"]'); await page.waitForTimeout(1800);
        t = await visibleText(page);
        record(profile, width, 'Mi forma con marcas 5K/10K/media/maratón', /5K/.test(t) && /10K/.test(t) && /Media maratón/.test(t) && /Maratón/.test(t));
        record(profile, width, 'Maratón sin cifra inventada', !/Maratón\s+\d/.test(t));
        await shot(page, `${tag}-evolucion`);
        await click(page, '[data-mv-evo="week"]'); await page.waitForTimeout(1500);
        t = await visibleText(page);
        record(profile, width, 'Mi semana con cumplimiento', /Has completado|solo tienes|No hay sesiones/.test(t), (t.match(/Has completado[^\n]*/) || [''])[0]);
        await shot(page, `${tag}-misemana`);
        const all = await page.evaluate(() => document.body.innerText);
        record(profile, width, 'Sin «undefined» ni «NaN» a la vista', !/\bundefined\b|\bNaN\b/.test(all));
        record(profile, width, 'Sin errores de página', errors.length === 0, errors.join(' | '));
        if (profile === 'demo' && width === 390) await featureChecks(page, tag);
      } catch (error) { record(profile, width, 'recorrido', false, error.message.split('\n')[0]); }
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); fs.rmSync(DATA, { recursive: true, force: true }); }
  const fails = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify(results, null, 2));
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FALLA'} ${r.profile} ${r.width} · ${r.check}${r.note ? ` · ${r.note}` : ''}`);
  console.log(`\n${results.length - fails.length} de ${results.length} comprobaciones correctas.`);
  process.exit(fails.length ? 1 : 0);
})();

// Funciones que ya ofrecía la app: se comprueba que se llega a cada una desde el diseño nuevo (punto 4).
async function featureChecks(page, tag) {
  const p = 'demo', w = 390;
  const ok = (check, cond, note) => record(p, w, `Conservado · ${check}`, Boolean(cond), note || '');
  // Historial de actividades: cabecera › Actividad.
  await click(page, '.mv-top [data-mv-go="activities"]'); await page.waitForTimeout(1500);
  const actCount = await page.locator('#activitiesView :text("Caminar y correr")').count();
  ok('historial de actividades (cabecera › Actividad)', actCount > 0, `${actCount} visibles`);
  ok('registro manual (Actividad › Añadir actividad)', await page.locator('#activitiesView :text("Añadir actividad"), :text("Añadir actividad")').count());
  await shot(page, `${tag}-actividad`);
  // Detalle: gráficas, series/parciales, mapa y comparar.
  await page.locator('#activitiesView :text("Caminar y correr")').first().click(); await page.waitForTimeout(2500);
  const modal = page.locator('#athleteActivityModal');
  const mt = await modal.innerText().catch(() => '');
  ok('detalle de actividad', await modal.isVisible().catch(() => false));
  ok('gráficas de ritmo y frecuencia cardiaca', (await modal.locator('svg, canvas').count()) > 0 && /ritmo/i.test(mt) && /(pulso|frecuencia|ppm)/i.test(mt));
  ok('series y parciales', /(serie|parcial|bloque|tramo|km \d)/i.test(mt));
  ok('mapa del recorrido', (await page.locator('#athleteActivityModal .rfx-map, #athleteActivityModal [class*="map"]').count()) > 0);
  ok('comparación de recorridos', /Comparar/.test(mt));
  ok('zonas de la actividad', /Z1|Z2|zona/i.test(mt));
  await shot(page, `${tag}-actividad-detalle`);
  await page.keyboard.press('Escape'); await page.goBack(); await page.waitForTimeout(600);
  await page.evaluate(() => { const m = document.getElementById('athleteActivityModal'); if (m) m.classList.add('hidden'); });
  // Mensajes: cabecera.
  await click(page, '.mv-top [data-mv-go="messages"]'); await page.waitForTimeout(1000);
  ok('mensajes (cabecera, con contador)', await page.locator('#messagesView').isVisible() && /entrenador|mensaje/i.test(await page.locator('#messagesView').innerText()));
  // Perfil: aptitud, fatiga, forma, zonas, notificaciones.
  await click(page, '#mvAvatar'); await page.waitForTimeout(1000);
  const pt = await page.locator('#profileView').innerText();
  ok('aptitud, fatiga y forma (avatar › Perfil)', /Aptitud/i.test(pt) && /Fatiga/i.test(pt) && /Forma/i.test(pt));
  ok('zonas de entrenamiento (avatar › Perfil)', /Z1/.test(pt) && /Z5/.test(pt));
  ok('volver al diseño anterior (avatar › Perfil)', /Volver al diseño anterior/.test(pt));
  await shot(page, `${tag}-perfil`);
  // Evolución: umbral, ritmo a pulso fijo, intensidad, constancia, sueño/pulso/VFC, compartir y Mi año.
  await click(page, '.mv-nav [data-mv-go="evolution"]'); await page.waitForTimeout(1200);
  await click(page, '[data-mv-evo="form"]'); await page.waitForTimeout(2000);
  await shot(page, `${tag}-evolucion-desde-perfil`);
  const et = await visibleText(page);
  if (process.env.E2E_DEBUG) console.log(et.slice(0, 3000));
  ok('ritmo umbral y ritmo a pulso fijo (Evolución › Mi forma)', /Ritmo umbral/.test(et) && /A \d+ ppm|pulso fijo/.test(et));
  ok('distribución de intensidades (Evolución › Otros marcadores)', /Reparto de intensidad/.test(et));
  ok('calendario de constancia (Evolución › Constancia)', /Constancia/.test(et) && (await page.locator('.mv-heat i').count()) > 0);
  ok('sueño, pulso en reposo y VFC (Evolución › Otros marcadores)', /Sueño/.test(et) && /Pulso en reposo/.test(et) && /VFC/.test(et));
  ok('resumen anual (Evolución › Mi año)', /Mi 20\d\d/.test(et));
  await click(page, '[data-mv-evo="week"]'); await page.waitForTimeout(1500);
  ok('compartir semana (Evolución › Mi semana)', /Compartir mi semana/.test(await visibleText(page)));
  ok('notificaciones del teléfono (scripts cargados)', await page.evaluate(() => ['runflow-notification-owner', 'athlete-native-readiness-notifications', 'athlete-strength-notifications'].every(n => document.querySelector(`script[src*="${n}"]`))));
}
