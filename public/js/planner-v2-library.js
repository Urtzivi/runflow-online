/*
 * RunFlow Planificador V2 · importador de biblioteca (validación pura).
 *
 * Revisa filas nuevas de sesiones (formato del Excel de la biblioteca) frente al catálogo
 * empaquetado y devuelve un informe por ID: existente, nuevo válido en espera, conflicto o
 * inválido. No escribe nada y nunca activa una fila: toda fila nueva queda en espera de que el
 * entrenador la revise. Las celdas vacías quedan como null (no como 0).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowPlannerV2Library = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAPPING_VERSION = 'biblioteca-v2-mapeo-2026-12-29';
  const REQUIRED = ['ID', 'Nombre', 'Familia', 'Nivel_1_5', 'Tiempo_total_min', 'Bloque_principal'];
  const FATIGUE_FAMILIES = ['Durability', 'Fatigue Resistance Strength'];
  const STATUS = Object.freeze({ EXISTING: 'existente', NEW: 'nuevo_valido_en_espera', CONFLICT: 'conflicto', INVALID: 'invalido' });

  const blank = v => v === null || v === undefined || String(v).trim() === '';
  const num = v => (blank(v) || !Number.isFinite(Number(String(v).replace(',', '.'))) ? null : Number(String(v).replace(',', '.')));
  const list = v => (blank(v) ? [] : String(v).split(';').map(x => x.trim()).filter(Boolean));

  // Minutos que suma el texto del bloque principal. Entiende «30' easy», «6x1' rápido / 1' fácil»,
  // «4 x 5'», «Tras 60min easy:» y segmentos separados por «+». Devuelve null si no lo entiende.
  // Para repeticiones con pausa da dos totales: con pausa tras la última y sin ella.
  function mainMinutes(text) {
    const value = String(text || '').replace(/[’`´]/g, "'").replace(/["”]/g, "''").replace(/(\d)\s*min\b/gi, "$1'").split(';')[0];
    if (!value.trim()) return null;
    // Minutos de un valor con unidad: 90'' = 90 s, 3' = 3 min.
    const asMin = (v, unit) => Number(String(v).replace(',', '.')) / (unit === "''" ? 60 : 1);
    const Q = "(\\d+(?:[.,]\\d+)?)\\s*('')?'?";
    let withLast = 0, withoutLast = 0, understood = 0;
    // Grupos «N x (a + b / c), rec R»: se suman aparte y se quitan del texto.
    let rest = value;
    const groups = [...value.matchAll(/(\d+)\s*[x×]\s*\(([^)]*)\)([^+;]*)/gi)];
    for (const g of groups) {
      const times = [...g[2].matchAll(/(\d+(?:[.,]\d+)?)\s*(''|')/g)];
      const bare = g[2].replace(/(\d+(?:[.,]\d+)?)\s*(''|')/g, '').replace(/\b\d+\s*-\s*\d+\s*%|\b\d+\s*%/g, '');
      if (!times.length || /\d/.test(bare)) return null;
      const inner = times.reduce((sum, t) => sum + asMin(t[1], t[2]), 0);
      const n = Number(g[1]);
      let pause = 0;
      const rec = g[3].match(/\brec(?:uperaci[oó]n)?\b\s*([^,;]*)/i);
      if (rec) {
        const r = rec[1].match(new RegExp(`^${Q}`));
        if (!r || /\d\s*-\s*\d/.test(rec[1]) || !/'/.test(rec[1])) return null;
        pause = asMin(r[1], r[2] ? "''" : "'");
      }
      withLast += n * (inner + pause); withoutLast += n * inner + Math.max(0, n - 1) * pause; understood += 1;
      rest = rest.replace(g[0], '');
    }
    for (const raw of rest.split('+').filter(part => part.trim())) {
      const part = raw.trim();
      if (/\b\d+\s*(bloques|rondas|series|vueltas)\b/i.test(part)) return null;
      const reps = part.match(new RegExp(`(\\d+)\\s*[x×]\\s*${Q}`, 'i'));
      if (reps) {
        if (!/'/.test(part.slice(reps.index, reps.index + reps[0].length + 1))) return null; // 6x1K: por distancia
        const n = Number(reps[1]), work = asMin(reps[2], reps[3] ? "''" : "'");
        const after = part.slice(reps.index + reps[0].length);
        const slash = after.split('/')[1];
        let rest = 0;
        const rec = after.match(/\brec(?:uperaci[oó]n)?\b\s*([^,;]*)/i);
        if (rec) {
          const r = rec[1].match(new RegExp(`^${Q}`));
          if (!r || /\d\s*-\s*\d/.test(rec[1]) || !/'/.test(rec[1])) return null; // «rec completa», «rec 60-90"»: no se puede sumar
          rest = asMin(r[1], r[2] ? "''" : "'");
        } else if (slash !== undefined) {
          const r = slash.match(new RegExp(`^\\s*${Q}`));
          if (!r || !/'/.test(slash)) return null; // pausa sin tiempo («bajar easy»): no se puede sumar
          rest = asMin(r[1], r[2] ? "''" : "'");
        }
        withLast += n * (work + rest); withoutLast += n * work + Math.max(0, n - 1) * rest; understood += 1;
        continue;
      }
      const single = part.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(''|')`));
      if (single) { const m = asMin(single[1], single[2]); withLast += m; withoutLast += m; understood += 1; }
      else if (/\d/.test(part.replace(/\b(5K|10K|HM|K)\b/gi, ''))) return null;
    }
    const round = v => Math.round(v * 10) / 10;
    return understood ? { withLast: round(withLast), withoutLast: round(withoutLast) } : null;
  }

  function normaliseRow(row) {
    return {
      id: String(row.ID || '').trim(), name: String(row.Nombre || '').trim(), discipline: row.Disciplina || null, family: row.Familia || null,
      level: num(row.Nivel_1_5), minutes: num(row.Tiempo_total_min), warmup: num(row.Calentamiento), cooldown: num(row.Vuelta_calma),
      main: row.Bloque_principal || '', intensity: row.Intensidad_prescrita || null, rpe: num(row.RPE_sesion_estimado),
      loadSrpe: num(row.Carga_sRPE_est), relativeLoad: num(row.Carga_relativa_1_5), terrain: blank(row.Terreno) ? null : row.Terreno,
      elevation: blank(row.Desnivel_requerido) ? null : row.Desnivel_requerido, material: list(row.Material),
      recoveryHours: num(row.Recuperacion_recomendada_h), compatible: list(row.Compatible_con), avoidWith: list(row.Evitar_junto_a),
      previousId: blank(row.Progresion_anterior_ID) ? null : String(row.Progresion_anterior_ID).trim(),
      nextId: blank(row.Progresion_siguiente_ID) ? null : String(row.Progresion_siguiente_ID).trim(),
      comparisonGroup: row.Grupo_comparacion || null, comparability: row.Comparabilidad || null, comparisonMetrics: list(row.Metricas_clave_comparacion),
      selection: list(row.Condiciones_seleccion), contraindications: list(row.No_usar_si), success: row.Criterio_exito || null, adjust: row.Regla_ajuste || null,
      phases: list(row.Fases), goals: list(row.Objetivos_prueba), source: row.Fuente_base || null, notes: row.Notas_motor || null,
      blockedInInitiation: FATIGUE_FAMILIES.includes(row.Familia),
      eligible: false, reviewStatus: 'pendiente_revision', mappingVersion: MAPPING_VERSION,
    };
  }

  /**
   * @param {object[]} rows   filas nuevas (objetos con las columnas del Excel)
   * @param {object[]} current catálogo empaquetado: [{id, family, level, minutes}]
   */
  function validateRows(rows, current = []) {
    const known = new Map((current || []).map(r => [String(r.id), r]));
    const seen = new Map();
    (rows || []).forEach(r => { const id = String((r && r.ID) || '').trim(); seen.set(id, (seen.get(id) || 0) + 1); });
    const ids = new Set([...known.keys(), ...seen.keys()]);
    const next = new Map((rows || []).map(r => [String((r && r.ID) || '').trim(), blank(r && r.Progresion_siguiente_ID) ? null : String(r.Progresion_siguiente_ID).trim()]));
    const report = [];
    for (const row of rows || []) {
      const issues = [], warnings = [];
      const n = normaliseRow(row || {});
      REQUIRED.forEach(field => { if (blank(row && row[field])) issues.push(`Falta ${field}.`); });
      if (n.id && !/^[A-Z]+(-[A-Z0-9]+)+$/.test(n.id)) issues.push('ID con formato no válido.');
      if (seen.get(n.id) > 1) issues.push('ID repetido en el archivo.');
      if (n.level !== null && !(Number.isInteger(n.level) && n.level >= 1 && n.level <= 5)) issues.push('Nivel fuera de 1-5.');
      if (n.minutes !== null && !(n.minutes > 0 && n.minutes <= 600)) issues.push('Tiempo total no válido.');
      if (!n.contraindications.length) warnings.push('Sin «No usar si».');
      if (n.previousId && !ids.has(n.previousId)) issues.push(`La progresión anterior ${n.previousId} no existe.`);
      if (n.nextId && !ids.has(n.nextId)) issues.push(`La progresión siguiente ${n.nextId} no existe.`);
      // Ciclos en la cadena de progresión.
      const chain = new Set([n.id]);
      for (let id = n.nextId; id; id = next.get(id)) { if (chain.has(id)) { issues.push('Ciclo en la cadena de progresión.'); break; } chain.add(id); }
      // Duración declarada frente a lo que suman sus partes (sin tocar la sesión para que cuadre).
      let duration = null;
      const main = mainMinutes(n.main);
      if (main && n.minutes !== null) {
        const extra = (n.warmup || 0) + (n.cooldown || 0);
        duration = { declared: n.minutes, withLastRest: main.withLast + extra, withoutLastRest: main.withoutLast + extra };
        if (Math.abs(duration.withLastRest - n.minutes) > 0.5 && Math.abs(duration.withoutLastRest - n.minutes) > 0.5) {
          issues.push(`Declara ${n.minutes} min y sus partes suman ${duration.withLastRest}${duration.withoutLastRest !== duration.withLastRest ? ` (o ${duration.withoutLastRest} sin la última pausa)` : ''}. Hay que corregir la ficha.`);
        }
      } else if (n.minutes !== null) warnings.push('No se ha podido sumar el bloque principal: revisar a mano.');
      let status;
      const existing = known.get(n.id);
      if (existing) {
        const differs = ['family', 'level', 'minutes'].filter(k => existing[k] !== undefined && n[k] !== null && String(existing[k]) !== String(n[k]));
        status = differs.length ? STATUS.CONFLICT : STATUS.EXISTING;
        if (differs.length) issues.push(`Ya existe con otro valor en: ${differs.join(', ')}.`);
      } else status = issues.length ? (issues.some(t => /Declara|Ya existe/.test(t)) && !issues.some(t => /Falta|formato|repetido|Nivel|Tiempo total|Ciclo|no existe/.test(t)) ? STATUS.CONFLICT : STATUS.INVALID) : STATUS.NEW;
      report.push({ id: n.id || null, status, issues, warnings, duration, blockedInInitiation: n.blockedInInitiation, eligible: false });
    }
    const counts = report.reduce((c, r) => { c[r.status] = (c[r.status] || 0) + 1; return c; }, {});
    return { mappingVersion: MAPPING_VERSION, counts, report, rows: (rows || []).map(normaliseRow) };
  }

  // Une el resultado con un catálogo privado ya existente sin duplicar ni activar nada.
  function mergeCatalog(previous = [], validated = []) {
    const byId = new Map((previous || []).map(r => [r.id, r]));
    for (const r of validated) {
      if (!r.id) continue;
      const old = byId.get(r.id);
      byId.set(r.id, old ? { ...r, eligible: old.eligible === true && old.reviewedBy ? old.eligible : false, reviewedBy: old.reviewedBy || null, reviewStatus: old.reviewStatus || r.reviewStatus } : r);
    }
    return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  return { MAPPING_VERSION, STATUS, FATIGUE_FAMILIES, mainMinutes, normaliseRow, validateRows, mergeCatalog };
});
