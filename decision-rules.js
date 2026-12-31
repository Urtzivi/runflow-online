'use strict';
// RunFlow v1.1 · umbrales del Decision Engine en un solo sitio y versionados.
// Los marcados (C) son criterios deportivos PROVISIONALES (borrador P0): los fija el entrenador tras la revisión deportiva.
// Cambiar un valor = subir RULESET_VERSION (queda en cada decisión: ruleset_version y rules).

const RULESET_VERSION = '2026-12-31.p0-sim7'; // sim7: prohibición expresa de aumentar = límite estricto (antes +5 min); sim6: sesión mínima de caminar y correr

const DEFAULT_RULES = Object.freeze({
  // Interrupción y estímulo
  interruption_days: 14,            // días naturales sin carrera confirmada que cuentan como interrupción
  excess_rpe_delta: 2,              // RPE real − RPE máximo previsto que cuenta como «más duro de lo previsto»
  excess_rpe_sessions: 2,           // sesiones así para considerarlo repetido
  excess_rpe_single_delta: 3,       // o una sola sesión con esta diferencia
  light_label_hard_rpe: 7,          // una sesión «ligera» con RPE ≥ 7 se trata como dura (coste real)
  stimulus_load_ratio: 1.3,         // carga real / prevista que indica cambio de estímulo
  // Zonas
  zones_review_days: 28,            // (C) a partir de aquí se REVISA la vigencia (no caduca sola)
  threshold_gap_pct: 5,             // diferencia umbral en uso vs estimado reciente que pide confirmación
  // Progresión
  season_overreach_factor: 1.25,    // minutos de carrera del plan frente a lo confirmado reciente (aviso de temporada)
  consistent_weeks_for_increase: 4,
  hold_volume_margin: 1.1,          // (C) «mantener» normal: margen sobre lo tolerado; en límites estrictos no hay margen (1.0)
  // Cumplimiento (C)
  min_adherence_pct: 80,            // obligatorias cumplidas
  min_volume_pct: 80,               // minutos realizados de las obligatorias vencidas
  key_sessions_missed_max: 0,       // sesiones clave (prioridad A/B) que pueden faltar y aun así progresar
  // Dolor (C)
  pain_no_intensity: 3,             // dolor reciente ≥ esto: sin intensidad, sin progresión, fuerza exigente adaptada
  strength_demanding_rpe: 7,        // fuerza con RPE previsto ≥ esto es «exigente»
  // Recuperación (C)
  recovery_min_last7: 4,            // mediciones mínimas en los últimos 7 días
  recovery_min_prev28: 14,          // y en las 4 semanas previas (base)
  recovery_sleep_drop_h: 0.75,
  recovery_hrv_drop_pct: 10,
  recovery_rhr_rise_bpm: 5,
  poor_recovery_markers: 2,         // marcadores peor que su base para «mala recuperación»
  // Vuelta tras restricción o interrupción (C): referencias revisables, nunca progresión automática
  return_window_days: 14,
  return_window_long_days: 21,      // interrupción o restricción larga (≥ return_long_after_days) o nivel inicial
  return_long_after_days: 28,
  return_reference_fallback: 0.5,   // sin carrera la semana pasada: referencia = media de semanas activas × esto
  return_reference_with_alternative: 0.7, // si mantuvo actividad alternativa (bici, andar, elíptica…)
  release_lookback_days: 35,        // restricciones resueltas que se leen para decidir la ventana
  // Calidad de los datos (técnico, no deportivo): duración ejecutada que se considera «como la prevista»
  exposure_match_tolerance: 0.1,
  // Restricción expresa de no aumentar (por disciplina, p. ej. bici): margen sobre lo confirmado. 0 = estricto (Urtzi, 2026-12-31).
  no_increase_margin_min: 0,
  // «Sin restricciones» (C)
  none_confirmed_valid_days: 84,
});

module.exports = { RULESET_VERSION, DEFAULT_RULES };
