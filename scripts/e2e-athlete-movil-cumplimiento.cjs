// RunFlow Athlete · revisión PR 203: cumplimiento con casos reales en el navegador (plan B autorizado 3 de 5,
// interrupción por dolor, sesiones futuras). Datos sintéticos; no forma parte de CI (necesita Chrome y Playwright).
// Uso: node scripts/e2e-athlete-movil-cumplimiento.cjs [carpeta-capturas]   Variables: PLAYWRIGHT, CHROME.
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.join(__dirname, '..'); const OUT = process.argv[2] || path.join(os.tmpdir(), 'rf-e2e-cumplimiento'); fs.mkdirSync(OUT, { recursive: true }); const TODAY = '2027-01-01';
const PORT = 8820 + Math.floor(Math.random() * 9); const BASE = `http://127.0.0.1:${PORT}`; let failed = 0; const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-esc-'));
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/fixtures/atleta-movil-demo.cjs'), DATA, TODAY]);
  const start = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8').match(/startCommand: node (.*)/)[1].split(/\s+/);
  const server = spawn(process.execPath, start, { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA }, stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) break; } catch {} await wait(150); }
  const W = JSON.parse(fs.readFileSync(path.join(DATA, 'demo-state.json'), 'utf8')).athletes.find(a => a.id === 'a-demo').week.workouts;
  const wid = d => W.find(w => w.workout_date === d).id;
  const H = { 'content-type': 'application/json', cookie: 'rf_demo_user=u-demo' };
  const post = async (p, b) => { const r = await fetch(BASE + p, { method: 'POST', headers: H, body: JSON.stringify(b) }); if (!r.ok) throw new Error(`${p} ${r.status}`); };
  await post('/api/athlete/manual-log', { workout_id: wid('2026-12-29'), status: 'partial', actual_duration_min: 24, rpe: 6 });
  await post('/api/athlete/session-reflection', { workout_id: wid('2026-12-29'), plan_variant: 'B', planned_reps: 5, done_reps: 3, instruction_followed: true });
  await post('/api/athlete/manual-log', { workout_id: wid('2026-12-30'), status: 'partial', actual_duration_min: 10, rpe: 5, pain: 6, pain_area: 'Rodilla', comment: 'Paré por dolor en la rodilla' });
  await post('/api/athlete/session-reflection', { workout_id: wid('2026-12-30'), plan_variant: 'stop', instruction_followed: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-proxy-server'] });
  for (const width of [360, 390, 412]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await ctx.addCookies([{ name: 'rf_demo_user', value: 'u-demo', url: BASE }]);
    await ctx.addInitScript(() => { sessionStorage.setItem('runflow_session_chosen', '1'); });
    await ctx.route('**/api/v2/athlete/**', route => route.fulfill({ json: {} }));
    const page = await ctx.newPage(); await page.clock.install({ time: new Date(`${TODAY}T10:15:00+01:00`) });
    await page.goto(`${BASE}/athlete.html`); await page.waitForSelector('body.mv-on'); await wait(1500);
    await page.locator('[data-mv-go="week"]:visible').first().click().catch(e => console.log('nav', e.message.slice(0,80))); await wait(1200);
    await page.screenshot({ path: path.join(OUT, `cumplimiento-semana-${width}.png`) });
    const text = (await page.locator('.mv-host:visible').first().innerText()).replace(/\s+/g, ' ');
    const expect = [
      ['resumen: 1 de 5 completadas', /Has completado 1 de 5 sesiones previstas/],
      ['plan B autorizado: instrucción cumplida y 60 %', /plan alternativo autorizado: instrucción cumplida \(60 % del bloque\)/],
      ['interrupción sin penalizar', /1 interrumpida por una señal de alarma: parar era lo indicado/],
      ['martes marcado «Adaptada»', /Martes 29 Caminar y correr 28 min ↺ Adaptada/],
      ['miércoles marcado «Interrumpida»', /Miércoles 30 Fuerza en casa 30 min ■ Interrumpida/],
      ['domingo futuro «Pendiente», no completado', /Domingo 3 Caminar y correr 30 min ○ Pendiente/],
      ['nada al 100 %', t => !/100 %/.test(t)],
    ];
    for (const [name, re] of expect) { const ok = typeof re === 'function' ? re(text) : re.test(text); if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FALLO'} ${width} · ${name}`); }
    await page.mouse.wheel(0, 700); await wait(500);
    await page.screenshot({ path: path.join(OUT, `cumplimiento-dias-${width}.png`) });
    await ctx.close();
  }
  await browser.close(); server.kill();
  console.log(failed ? `${failed} comprobaciones fallidas.` : 'Todo correcto.'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
