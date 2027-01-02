// RunFlow · Informes: el procedimiento de revisión piloto (solo lectura) funciona con una exportación sintética.
// La exportación se hace como se haría con la autorización de Ur: calendario con GET a la ruta del entrenador
// y el resto como lecturas. Aquí todo sale del estado de demostración con los seis perfiles inventados.
// Uso: node --test scripts/test-informes-piloto.cjs
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TODAY = '2027-01-02';
let dir, server, BASE;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rf-piloto-'));
  execFileSync(process.execPath, [path.join(__dirname, 'fixtures/informes-demo.cjs'), dir, TODAY], { stdio: 'ignore' });
  const PORT = 8800 + Math.floor(Math.random() * 90); BASE = `http://127.0.0.1:${PORT}`;
  server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DEMO_MODE: '1', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, NO_PROXY: '127.0.0.1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/health`)).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('El servidor no arrancó');
});
after(async () => { if (server) await new Promise(r => { server.once('exit', r); server.kill(); }); if (process.env.KEEP_PILOT) console.log('carpeta', dir); else fs.rmSync(dir, { recursive: true, force: true }); });

test('revisión piloto: borradores para los seis perfiles, sin red, sin avisos, sin publicar y sin nota privada', async () => {
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'demo-state.json'), 'utf8'));
  const athletes = [];
  for (const a of state.athletes) {
    // Solo GET: es la misma ruta de lectura que usa la app del entrenador.
    const res = await fetch(`${BASE}/api/coach/athletes/${a.id}/calendar?oldest=2026-10-01&newest=${TODAY}`, { headers: { Cookie: 'rf_demo_user=u-coach' } });
    assert.equal(res.status, 200);
    const { weeks } = await res.json();
    athletes.push({
      id: a.id, name: a.display_name, minor: a.profile?.birth_date ? a.profile.birth_date > '2009-01-02' : false,
      calendar_weeks: weeks,
      activities: (state.activities || []).filter(x => x.athlete_id === a.id),
      reflections: (state.session_reflections || []).filter(x => x.athlete_id === a.id), // con private_note: el script debe quitarla
      zones: a.zones || {}, periods: { seasons: a.seasons || [], mesocycles: a.mesocycles || [] },
      threshold_observations: (state.threshold_observations || []).filter(x => x.athlete_id === a.id),
    });
  }
  const exportFile = path.join(dir, 'exportacion.json');
  fs.writeFileSync(exportFile, JSON.stringify({ today: TODAY, athletes }));
  const out = path.join(dir, 'salida');
  const log = execFileSync(process.execPath, [path.join(__dirname, 'informes-revision-piloto.cjs'), exportFile, out], { encoding: 'utf8' });
  assert.match(log, /Sin red/);
  const summary = JSON.parse(fs.readFileSync(path.join(out, 'resumen.json'), 'utf8'));
  assert.equal(summary.length, 6);
  for (const s of summary) assert.ok(s.drafts >= 1, `${s.name} tiene borradores`);
  const all = fs.readdirSync(out, { recursive: true }).filter(f => f.endsWith('.json')).map(f => fs.readFileSync(path.join(out, f), 'utf8')).join('\n');
  assert.ok(!all.includes('NOTA PRIVADA'), 'la nota privada no sale');
  assert.ok(!/"publication_status": "published"/.test(all), 'nada publicado');
  // El estado de la demostración no cambia: el script no escribe en la app.
  const after = JSON.parse(fs.readFileSync(path.join(dir, 'demo-state.json'), 'utf8'));
  assert.equal((after.training_reports || []).length, (state.training_reports || []).length);
  assert.equal((after.athlete_report_notices || []).length, (state.athlete_report_notices || []).length);
});

test('revisión piloto: cualquier intento de red se bloquea', () => {
  const probe = path.join(dir, 'probe.cjs');
  fs.writeFileSync(probe, `process.argv = [process.argv[0], 'x'];\nrequire(${JSON.stringify(path.join(__dirname, 'informes-revision-piloto.cjs'))});\ntry { fetch('https://example.com'); console.log('ABIERTO'); } catch (e) { console.log('BLOQUEADO'); }`);
  assert.match(execFileSync(process.execPath, [probe], { encoding: 'utf8' }), /BLOQUEADO/);
});
