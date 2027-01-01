// RunFlow Athlete · piloto del diseño móvil: solo las cuentas de RUNFLOW_UI_MOVIL_PILOT reciben la marca que lo activa;
// RUNFLOW_UI_MOVIL=off lo apaga para todos. Servidor en modo demostración con una copia del estado (sin datos reales).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const MARK = 'data-runflow-ui-movil="1"';
async function withServer(env, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-pilot-'));
  fs.copyFileSync(path.join(ROOT, 'data', 'demo-state.json'), path.join(dir, 'demo-state.json'));
  const port = 8700 + Math.floor(Math.random() * 90);
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, RUNFLOW_UI_MOVIL_PILOT: '', RUNFLOW_UI_MOVIL: '', ...env }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i += 1) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
    const page = async user => (await fetch(`http://127.0.0.1:${port}/athlete`, { headers: user ? { Cookie: `rf_demo_user=${user}` } : {} })).text();
    await fn(page);
  } finally { server.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
}

test('solo la cuenta del piloto recibe el diseño nuevo; el resto, el actual', async () => {
  await withServer({ RUNFLOW_UI_MOVIL_PILOT: 'u-ibon' }, async page => {
    assert.ok((await page('u-ibon')).includes(MARK));
    assert.equal((await page('u-urtzi')).includes(MARK), false);
    assert.equal((await page(null)).includes(MARK), false);
  });
});

test('también por id de atleta; RUNFLOW_UI_MOVIL=off lo apaga para todos', async () => {
  await withServer({ RUNFLOW_UI_MOVIL_PILOT: 'a-urtzi' }, async page => {
    assert.ok((await page('u-urtzi')).includes(MARK));
    assert.equal((await page('u-ibon')).includes(MARK), false);
  });
  await withServer({ RUNFLOW_UI_MOVIL_PILOT: 'a-urtzi', RUNFLOW_UI_MOVIL: 'off' }, async page => {
    assert.equal((await page('u-urtzi')).includes(MARK), false);
  });
});

test('la página es la misma salvo la marca (mismos scripts y datos para ambos diseños)', async () => {
  await withServer({ RUNFLOW_UI_MOVIL_PILOT: 'u-ibon' }, async page => {
    const a = await page('u-ibon'), b = await page('u-urtzi');
    assert.equal(a.replace(` ${MARK}`, ''), b);
  });
});
