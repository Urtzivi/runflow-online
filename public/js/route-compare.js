// Recorridos GPS: mapa de una actividad y comparación de dos veces el mismo recorrido (como los segmentos de Strava,
// pero con todo el recorrido). Trabaja con los «streams» de Intervals.icu (latlng, time, distance, heartrate, altitude).
// · track(): puntos cada 25 m con distancia, tiempo, pulso y altitud.
// · privacy(): quita los primeros y últimos 500 m para no enseñar dónde vive el atleta.
// · sameRoute(): mismo inicio y final (a menos de 250 m), distancia parecida y el 85 % del camino en común.
// · compare(): divide el recorrido en tramos y dice dónde se ganó o perdió tiempo y con qué pulso.
// Sin dependencias: navegador y Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowRoute = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RULE = { step: 25, privacy: 500, endsM: 250, distRatio: 0.12, nearM: 60, overlap: 0.85, sections: 4, sameS: 5 };
  const R = 6371000;
  const rad = d => (d * Math.PI) / 180;

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  function haversine(a, b) {
    const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function stream(streams, type) {
    const row = (Array.isArray(streams) ? streams : []).find(s => String(s?.type || '').toLowerCase() === type);
    return row || null;
  }
  // Intervals manda latlng como data (latitudes) + data2 (longitudes); otros, como pares [lat, lng].
  function latlngOf(streams) {
    const row = stream(streams, 'latlng');
    if (!row || !Array.isArray(row.data)) return [];
    if (Array.isArray(row.data2)) return row.data.map((lat, i) => [num(lat), num(row.data2[i])]);
    return row.data.map(p => (Array.isArray(p) ? [num(p[0]), num(p[1])] : [null, null]));
  }
  const dataOf = (streams, type) => (stream(streams, type)?.data || []);

  // Puntos cada `step` metros a lo largo del recorrido.
  function track(streams, step = RULE.step) {
    const ll = latlngOf(streams);
    if (ll.length < 10) return [];
    const time = dataOf(streams, 'time'), hr = dataOf(streams, 'heartrate');
    const alt = dataOf(streams, 'fixed_altitude').length ? dataOf(streams, 'fixed_altitude') : dataOf(streams, 'altitude');
    const raw = [];
    let d = 0, prev = null;
    for (let i = 0; i < ll.length; i += 1) {
      const p = ll[i];
      if (p[0] === null || p[1] === null || (p[0] === 0 && p[1] === 0)) continue;
      if (prev) {
        const seg = haversine(prev, p);
        if (seg > 500) { prev = p; continue; } // salto de GPS
        d += seg;
      }
      prev = p;
      raw.push({ lat: p[0], lng: p[1], d, t: num(time[i]) ?? i, hr: num(hr[i]), alt: num(alt[i]) });
    }
    if (raw.length < 10) return [];
    const out = [raw[0]];
    let next = step;
    for (let i = 1; i < raw.length; i += 1) {
      while (raw[i].d >= next) {
        const a = raw[i - 1], b = raw[i];
        const f = b.d === a.d ? 0 : (next - a.d) / (b.d - a.d);
        const lerp = (x, y) => (x === null || y === null ? (x ?? y) : x + (y - x) * f);
        out.push({ lat: lerp(a.lat, b.lat), lng: lerp(a.lng, b.lng), d: next, t: lerp(a.t, b.t), hr: lerp(a.hr, b.hr), alt: lerp(a.alt, b.alt) });
        next += step;
      }
    }
    const last = raw[raw.length - 1];
    if (last.d > out[out.length - 1].d) out.push(last);
    return out;
  }

  function totalDistance(points) { return points.length ? points[points.length - 1].d : 0; }

  // Quita los primeros y últimos 500 m (si el recorrido es corto, un cuarto por cada lado como mucho).
  function privacy(points, metres = RULE.privacy) {
    const total = totalDistance(points);
    const cut = Math.min(metres, total / 4);
    return { visible: points.filter(p => p.d >= cut && p.d <= total - cut), cut };
  }

  function nearestIndex(points, p, from = 0, to = points.length) {
    let best = -1, bestD = Infinity;
    for (let i = Math.max(0, from); i < Math.min(points.length, to); i += 1) {
      const dd = haversine([p.lat, p.lng], [points[i].lat, points[i].lng]);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    return { index: best, distance: bestD };
  }

  function overlap(a, b, every = 4) {
    let hit = 0, n = 0;
    for (let i = 0; i < a.length; i += every) { n += 1; if (nearestIndex(b, a[i]).distance <= RULE.nearM) hit += 1; }
    return n ? hit / n : 0;
  }

  function sameRoute(a, b) {
    if (a.length < 20 || b.length < 20) return false;
    const da = totalDistance(a), db = totalDistance(b);
    if (Math.abs(da - db) / Math.max(da, db) > RULE.distRatio) return false;
    const end = x => x[x.length - 1];
    if (haversine([a[0].lat, a[0].lng], [b[0].lat, b[0].lng]) > RULE.endsM) return false;
    if (haversine([end(a).lat, end(a).lng], [end(b).lat, end(b).lng]) > RULE.endsM) return false;
    return overlap(a, b) >= RULE.overlap && overlap(b, a) >= RULE.overlap;
  }

  function avgHr(points, i0, i1) {
    const v = points.slice(i0, i1 + 1).map(p => p.hr).filter(h => h !== null && h > 40);
    return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null;
  }
  function climb(points, i0, i1) {
    let up = 0, down = 0;
    for (let i = i0 + 1; i <= i1; i += 1) {
      const a = points[i - 1].alt, b = points[i].alt;
      if (a === null || b === null) continue;
      if (b > a) up += b - a; else down += a - b;
    }
    return { up: Math.round(up), down: Math.round(down) };
  }
  const km = m => (Math.round(m / 100) / 10).toFixed(1).replace('.', ',');

  // a = la vez nueva, b = la vez anterior. Tramos iguales en distancia sobre el recorrido de `a`.
  function compare(a, b, sections = RULE.sections) {
    const total = totalDistance(a);
    const start = Math.min(RULE.privacy, total / 4), stop = total - start;
    const bounds = [];
    for (let s = 0; s <= sections; s += 1) bounds.push(start + ((stop - start) * s) / sections);
    const idxA = bounds.map(d => { let i = a.findIndex(p => p.d >= d); return i < 0 ? a.length - 1 : i; });
    const idxB = [];
    let from = 0;
    for (const i of idxA) {
      const windowEnd = from + Math.max(40, Math.round(a.length / sections) * 2);
      const hit = nearestIndex(b, a[i], from, windowEnd);
      const j = hit.index < 0 ? from : hit.index;
      idxB.push(j); from = j;
    }
    const out = [];
    for (let s = 0; s < sections; s += 1) {
      const a0 = idxA[s], a1 = idxA[s + 1], b0 = idxB[s], b1 = idxB[s + 1];
      const tA = a[a1].t - a[a0].t, tB = b[b1].t - b[b0].t;
      const length = a[a1].d - a[a0].d;
      const c = climb(a, a0, a1);
      const grade = length > 0 ? (c.up - c.down) / length : 0;
      const kind = grade >= 0.02 || c.up / Math.max(1, length) >= 0.03 ? 'Subida' : grade <= -0.02 ? 'Bajada' : 'Llano';
      out.push({
        n: s + 1, kind, from_km: km(a[a0].d), to_km: km(a[a1].d), length_m: Math.round(length), climb_m: c.up,
        seconds_new: Math.round(tA), seconds_old: Math.round(tB), diff_s: Math.round(tA - tB),
        hr_new: avgHr(a, a0, a1), hr_old: avgHr(b, b0, b1), from_index: a0, to_index: a1,
      });
    }
    const secNew = out.reduce((s, x) => s + x.seconds_new, 0), secOld = out.reduce((s, x) => s + x.seconds_old, 0);
    const hrNew = avgHr(a, idxA[0], idxA[sections]), hrOld = avgHr(b, idxB[0], idxB[sections]);
    const common = Math.round(a[idxA[sections]].d - a[idxA[0]].d);
    return { sections: out, common_m: common, seconds_new: secNew, seconds_old: secOld, diff_s: secNew - secOld, hr_new: hrNew, hr_old: hrOld, headline: compareHeadline(secNew - secOld, hrNew, hrOld, out) };
  }

  function mmss(s) { const v = Math.abs(Math.round(s)); return v >= 60 ? `${Math.floor(v / 60)} min ${String(v % 60).padStart(2, '0')} s` : `${v} s`; }
  function compareHeadline(diff, hrNew, hrOld, sections) {
    const dh = hrNew !== null && hrOld !== null ? hrNew - hrOld : null;
    let time;
    if (Math.abs(diff) <= RULE.sameS * 2) time = 'Mismo tiempo';
    else if (diff < 0) time = `${mmss(diff)} más rápido`;
    else time = `${mmss(diff)} más lento`;
    let pulse = '';
    if (dh !== null && Math.abs(dh) >= 3) pulse = dh > 0 ? `${dh} pulsaciones más` : `${-dh} pulsaciones menos`;
    let text;
    if (pulse && ((diff <= RULE.sameS * 2 && dh < 0))) text = `${time} y con ${pulse}: vas más en forma.`;
    else if (pulse && diff >= -RULE.sameS * 2 && dh > 0) text = `${time}, pero con ${pulse}: hoy te ha costado más.`;
    else if (pulse) text = `${time}, con ${pulse}.`;
    else text = `${time} y con el mismo pulso.`;
    const worst = [...sections].sort((x, y) => y.diff_s - x.diff_s)[0];
    const best = [...sections].sort((x, y) => x.diff_s - y.diff_s)[0];
    if (best && best.diff_s <= -10) text += ` Donde más ganas: tramo ${best.n} (${best.kind.toLowerCase()}).`;
    if (worst && worst.diff_s >= 10) text += ` Donde más pierdes: tramo ${worst.n} (${worst.kind.toLowerCase()}).`;
    return text;
  }

  // Recorrido inventado para el modo demo y las pruebas: una vuelta con una cuesta en el segundo cuarto.
  // opts: { km, pace (s/km), hr, slowHill (s extra/km en la cuesta), hrHill, shift (m de desplazamiento), center }
  function syntheticStreams(opts = {}) {
    const km = opts.km || 8, pace = opts.pace || 310, hr = opts.hr || 130, center = opts.center || [43.3712, -2.9601];
    const n = Math.round(km * 1000 / 5);
    const lat = [], lng = [], time = [], hrs = [], alt = [], dist = [];
    let t = 0;
    const shape = f => { const a = f * 2 * Math.PI; return [1150 * Math.cos(a) + 240 * Math.cos(3 * a), 720 * Math.sin(a) + 160 * Math.sin(2 * a)]; };
    let perimeter = 0;
    for (let i = 1; i <= 2000; i += 1) { const p0 = shape((i - 1) / 2000), p1 = shape(i / 2000); perimeter += Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); }
    const k = (km * 1000) / perimeter;
    for (let i = 0; i <= n; i += 1) {
      const f = i / n;
      const [sx, sy] = shape(f);
      const x = sx * k + (opts.shift || 0), y = sy * k;
      lat.push(center[0] + y / 111320); lng.push(center[1] + x / (111320 * Math.cos(center[0] * Math.PI / 180)));
      const hill = f > 0.3 && f < 0.52;
      const down = f > 0.72 && f < 0.92;
      alt.push(40 + (hill ? (f - 0.3) * 280 : f >= 0.52 ? 62 - Math.max(0, f - 0.72) * 300 : 0));
      const p = pace + (hill ? (opts.slowHill ?? 60) : down ? -15 : 0);
      t += p * 5 / 1000; time.push(Math.round(t));
      hrs.push(Math.round(hr + (hill ? (opts.hrHill ?? 12) : down ? -6 : 0)));
      dist.push(i * 5);
    }
    return [{ type: 'latlng', data: lat, data2: lng }, { type: 'time', data: time }, { type: 'heartrate', data: hrs }, { type: 'altitude', data: alt }, { type: 'distance', data: dist }];
  }

  return { RULE, syntheticStreams, haversine, latlngOf, track, totalDistance, privacy, sameRoute, compare, overlap, compareHeadline, mmss };
}));
