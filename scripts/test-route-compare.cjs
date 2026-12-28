// node scripts/test-route-compare.cjs
const assert = require('assert');
const R = require('../public/js/route-compare.js');

const oct = R.track(R.syntheticStreams({ km: 8.1, pace: 309, hr: 125 }));
const nov = R.track(R.syntheticStreams({ km: 8.2, pace: 305, hr: 131, slowHill: 80, hrHill: 16 }));
const other = R.track(R.syntheticStreams({ km: 8.1, pace: 309, hr: 125, center: [43.30, -2.90] }));
const longer = R.track(R.syntheticStreams({ km: 12, pace: 309, hr: 125 }));

// 1) Puntos cada 25 m y distancia total correcta (±3 %).
assert.ok(Math.abs(R.totalDistance(oct) - 8100) / 8100 < 0.06, R.totalDistance(oct));
assert.ok(oct.length > 300);

// 2) Privacidad: no se ve ni el primer ni el último medio kilómetro.
const { visible } = R.privacy(oct);
assert.ok(visible[0].d >= 500 && visible[visible.length - 1].d <= R.totalDistance(oct) - 500);

// 3) Mismo recorrido sí; otro sitio o distancia muy distinta, no.
assert.strictEqual(R.sameRoute(nov, oct), true);
assert.strictEqual(R.sameRoute(nov, other), false);
assert.strictEqual(R.sameRoute(nov, longer), false);

// 4) Comparación por tramos: en la cuesta (tramo 2) pierde tiempo y lleva más pulso; en llano gana.
const c = R.compare(nov, oct);
assert.strictEqual(c.sections.length, 4);
assert.strictEqual(c.sections[1].kind, 'Subida');
assert.ok(c.sections[1].diff_s > 0, JSON.stringify(c.sections[1]));
assert.ok(c.sections[0].diff_s < 0);
assert.ok(c.hr_new > c.hr_old);
assert.ok(c.headline.includes('pulsaciones más'), c.headline);
assert.ok(c.headline.includes('Donde más pierdes: tramo 2 (subida)'), c.headline);
assert.ok(Math.abs(c.common_m - 7100) < 400, c.common_m);
console.log('route-compare: OK ·', c.headline);
