// Adaptador de aceptación del Planificador V2: solo traduce nombres y unidades.
// Llama a la misma ruta común que el Coach y el servidor (planPreview), sin red y sin escrituras.
// Uso: node <paquete>/pruebas/aceptacion.cjs scripts/planner-v2-adapter.cjs
'use strict';
const V2 = require('../public/js/planner-v2-week.js');
const A = require('../public/js/planner-v2-audit.js');

const NUMERIC_TARGET = /\d+\s*(ppm|bpm|lpm)|\d+:\d{2}\s*(\/|min\/)?\s*km/i;

async function preview(input) {
  let writes = 0;
  const out = V2.planPreview(input);
  const start = out.week.start;
  const sessions = out.week.sessions.map(w => {
    const f = A.sessionFacts(w);
    return {
      day: A.dayIndex(w.workout_date) , kind: f.kind, optional: f.optional,
      totalSec: f.totalSec, runSec: f.runSec, walkSec: f.walkSec, otherSec: f.otherSec,
      blockSeconds: f.blockSeconds || [], hard: f.hard, hardDownhill: f.hardDownhill,
      hasNumericPaceOrHr: (w.blocks || []).some(b => NUMERIC_TARGET.test(`${b.target || ''} ${b.recovery_target || ''}`)),
    };
  }).sort((a, b) => a.day - b.day || a.kind.localeCompare(b.kind));
  void start;
  const questions = [...new Set([...out.profile.questions, ...out.race.questions])];
  return {
    profile: out.profile.profile, family: out.race.family, decision: out.review.decision, feasibility: out.race.feasibility,
    reasons: [...out.review.reasons, ...out.race.reasons], evidenceIds: out.profile.evidenceIds,
    questions, blockers: out.profile.blockers.map(b => b.text), gaps: out.race.gaps,
    eventsConsidered: out.race.eventsConsidered.map(e => ({ date: e.date, priority: e.priority })),
    descentM: out.race.descentM, rebuiltWholeSeason: out.review.rebuiltWholeSeason,
    writes, published: false,
    totalSec: sessions.reduce((s, a) => s + a.totalSec, 0), runSec: sessions.reduce((s, a) => s + a.runSec, 0),
    sessions, auditVerdict: out.audit.verdict,
  };
}

module.exports = { preview };
