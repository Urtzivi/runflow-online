// RunFlow · Genera docs/INFORMES_ESTIMULOS.md a partir del código real (catálogo, criterios, píldoras y los 25
// escenarios con su mensaje exacto). Así el documento no se separa de lo que se prueba.
// Uso: node scripts/informes-estimulos-doc.cjs [salida]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const R = require('../public/js/training-reports-model.js');
const S = require('../public/js/training-stimuli.js');
const { REPORT_LESSONS } = require('../public/js/athlete-lessons.js');
const { SCENARIOS, deloadWeek } = require('./fixtures/informes-escenarios.cjs');

const OUT = process.argv[2] || path.join(__dirname, '..', 'docs', 'INFORMES_ESTIMULOS.md');
const L = [];
const p = (...x) => L.push(...x);
const FAMILY = S.FAMILY_LABEL || {};
const C = S.CRITERIA;

p('# RunFlow · Filosofía de análisis y aprendizaje del deportista', '',
  '> Documento generado con `node scripts/informes-estimulos-doc.cjs` a partir de `public/js/training-stimuli.js`,',
  '> `public/js/training-reports-model.js` y `public/js/athlete-lessons.js`. No editar a mano.', '',
  `Versión de criterios: **${C.version}** · validados por el equipo deportivo: **${C.validated ? 'sí' : 'no (pendiente)'}** · algoritmo de informes **${R.ALGORITHM_VERSION}**.`, '',
  '## 1. Dos niveles: entrenador y deportista', '',
  '| | Entrenador (anexo técnico) | Deportista (app) |', '|---|---|---|',
  '| Qué ve | Estímulo previsto y observado (nombre técnico, fuente, confianza, evidencias, lo que falta), las cinco dimensiones, la regla aplicada y su porqué, referencias, método y conflictos | Título, estado del objetivo (🟢🟠🔴🔵⚪) y cuatro preguntas en frases cortas; píldora opcional; detalles técnicos plegados |',
  '| Lenguaje | Técnico (LT1/VT1, % FTP, desacople, banda) | Sencillo y personal («Tu primer umbral», «la 3.ª fue más rápida») |',
  '| Cuando faltan datos | Lista exacta de lo que falta | «No tenemos datos suficientes…» sin inventar |',
  '| Dónde | Modal de revisión (Para revisar) | Evolución › Mis informes (solo publicados) |', '',
  'La vista del deportista sale por una lista cerrada de campos (`athleteView`): nunca lleva el anexo técnico ni la nota privada.', '',
  '## 2. Las cuatro preguntas del informe de sesión', '',
  '1. **¿Qué queríamos trabajar hoy?** Nombre del estímulo para el deportista y explicación simple (ficha del catálogo).',
  '2. **¿Qué hemos trabajado realmente?** Lo observado con evidencia; si no hay evidencia de otro estímulo, solo se dice que la intensidad fue distinta.',
  '3. **¿Hemos conseguido el objetivo?** Estado global y motivo.',
  '4. **¿Qué puedo aprender de este entrenamiento?** Una idea práctica personalizada y, si aporta, una píldora de «Aprender».', '',
  'Jerarquía móvil: 1 título · 2 estado · 3 qué queríamos · 4 qué hemos trabajado · 5 explicación breve · 6 qué hemos aprendido (+ píldora) · 7 «Ver detalles técnicos» (series, rango, cifras, referencias, comparación).', '',
  '## 3. Estímulo previsto frente a estímulo realizado', '',
  '**Previsto** (en este orden, sin clasificador nuevo): `runflow_meta.stimulus` del plan → indicador vinculado (`threshold_link`: LT1/LT2/VT1/VT2) → `RunflowInsights.classifySession` traducido al catálogo. «Umbral» a secas no se convierte en LT2.', '',
  '**Observado/probable** (`observedStimulus`): series con banda del plan; si la intensidad no es la prevista, solo se nombra otro estímulo cuando todas las series caen en la zona aprobada que contiene esa referencia (p. ej. la zona de LT2). Sesiones continuas con techo: ritmo medio frente a LT1 medido. Bici: % de la FTP aceptada. Fuerza y fútbol: el estímulo lo define la tarea; el pulso no identifica umbrales y en menores no hay referencias de adultos. Trail con mucho desnivel: el ritmo no es representativo.', '',
  'Nunca: solo pulso medio, título o zona; inferir LT2 por superar LT1; inferir VO₂máx por un pulso alto; confundir FTP, LT2, VT2, velocidad crítica o umbral estimado.', '',
  'Cada lectura guarda: principal y secundarios previstos y observados, coincidencia, confianza (alta/media/baja), evidencias, datos que faltan y conflictos.', '',
  '## 4. Cinco dimensiones y estado global', '',
  '| Dimensión | Pregunta |', '|---|---|',
  '| Ejecución | ¿Cuánto se hizo de lo previsto? (series o sesión) |',
  '| Intensidad | ¿Quedó en la intensidad buscada? (banda, referencia, % FTP o RPE si es lo único) |',
  '| Dosis | ¿Cuánto trabajo quedó dentro de la banda? |',
  '| Instrucciones | ¿Se siguió la instrucción vigente o la alternativa autorizada? |',
  '| Objetivo deportivo | Resultado global |', '',
  '| Estado | Regla (código) |', '|---|---|',
  ...Object.entries(R.STATUS).map(([k, v]) => `| ${v.emoji} ${v.label} | ${{ verde: '`intensidad_y_ejecucion` (objetivo de intensidad) · `completa_sin_pasarse` (sesión con techo)', naranja: '`parte_del_objetivo`: parte de las series dentro y al menos el mínimo configurado', rojo: '`estimulo_diferente` · `intensidad_fuera` · `poco_trabajo_en_intensidad` · `techo_superado` · `incompleta`', azul: '`interrupcion_correcta` · `adaptacion_correcta` (con la instrucción o alternativa autorizada)', blanco: '`sin_datos` · `intensidad_sin_comprobar` · `datos_contradictorios` · `solo_esfuerzo_percibido` · `sin_comprobar`' }[k]} |`), '',
  'Principios: completar el 100 % no garantiza el objetivo (escenario 20); una sesión parcial puede cumplir lo indicado (21); más intenso nunca es automáticamente mejor (03, 08).', '',
  '## 5. Criterios configurables (pendientes de validación deportiva)', '',
  '| Criterio | Valor | Para qué |', '|---|---|---|',
  `| \`band_sources\` | ${C.band_sources.join(' → ')} | De dónde sale la banda que permite afirmar «dentro» |`,
  `| \`short_rep_s\` | ${C.short_rep_s} s | Por debajo, el pulso no sirve para juzgar la serie |`,
  `| \`fade_rule\` | ${C.fade_rule} | Pérdida progresiva: cada serie más lenta y la última fuera por lenta |`,
  `| \`drift_pct\` | ${C.drift_pct} % | Desacople ritmo:pulso a partir del que se menciona la deriva |`,
  `| \`trail_gain_m_per_km\` | ${C.trail_gain_m_per_km} m/km | Desde aquí el ritmo de trail no es representativo |`,
  `| \`ride_pct_ftp\` | ${Object.entries(C.ride_pct_ftp).map(([k, v]) => `${k} ${v[0]}–${v[1]} %`).join(' · ')} | Franjas orientativas de bici (Allen y Coggan) |`,
  `| \`partial_min_inside_share\` | ${C.partial_min_inside_share} | Mínimo de series dentro (sobre las previstas) para 🟠; por debajo 🔴 |`,
  `| \`deload_tolerance_pts\` | ±${C.deload_tolerance_pts} puntos | Descarga «bien hecha» si la reducción real está cerca de la prevista |`,
  `| \`rpe_is_signal_only\` | ${C.rpe_is_signal_only} | El RPE por sí solo nunca da 🔴 en una sesión con techo (da ⚪) |`, '',
  'Son reglas de trabajo razonadas, **no resultados científicos**: deben revisarlas el equipo deportivo antes de activar los informes.', '',
  '## 6. Catálogo de estímulos', '');
for (const fam of [...new Set(S.STIMULI.map(x => x.family))]) {
  p(`### ${FAMILY[fam] || fam}`, '');
  for (const c of S.STIMULI.filter(x => x.family === fam)) {
    p(`#### \`${c.id}\` · ${c.technical}`, '',
      `- **Para el deportista:** ${c.athlete}. ${c.simple}`,
      `- **Para qué:** ${c.purpose}`,
      `- **Adaptaciones esperables a medio plazo:** ${c.adaptations.join('; ')}`,
      `- **Indicadores:** ${c.indicators.join('; ')}`,
      `- **Evidencia necesaria:** ${c.evidence.join('; ')}`,
      `- **Límites de interpretación:** ${c.limits.join(' ')}`,
      `- **Errores frecuentes:** ${c.errors.join(' ')}`,
      `- **Píldoras:** ${c.lessons.join(', ')}`,
      `- **Aplicable a:** ${c.applies.disciplines.join(', ')}${c.applies.min_age ? ` · desde ${c.applies.min_age} años` : ''}${c.applies.levels ? ` · ${c.applies.levels.join(', ')}` : ''}`,
      `- **Enlaces con RunFlow:** ${[c.classifier && `clasificador ${[].concat(c.classifier).join('/')}`, c.effect && `efecto ${c.effect}`, c.threshold && `referencia ${c.threshold}`].filter(Boolean).join(' · ') || '—'}`,
      `- **Referencias:** ${c.refs.join(', ')}`, '');
  }
}
p('### Referencias', '', ...Object.entries(S.REFS).map(([k, v]) => `- \`${k}\`: ${v}`), '');
p('## 7. Píldoras de aprendizaje e integración con «Aprender»', '',
  'Las 11 píldoras viven en `athlete-lessons.js` (`REPORT_LESSONS`) y aparecen en «Aprender» junto a las 4 lecciones del PR 203, con su pregunta. El informe elige la primera pertinente que no se haya mostrado en los 3 últimos informes publicados; el nivel (1–3) sube con las veces vistas y con la lección aprendida en «Aprender» (`athlete_lesson_progress`). No es obligatoria ni penaliza. El botón «Ver en Aprender» abre la lección.', '',
  '| Píldora | Nivel 1 |', '|---|---|', ...REPORT_LESSONS.map(l => `| \`${l.id}\` · ${l.title} | ${l.levels[0]} |`), '');
p('## 8. Estímulo no es mejora', '',
  'Un informe de sesión nunca atribuye una mejora fisiológica a una sola sesión. Las pruebas rechazan frases como «Hoy has mejorado tu VO₂ máx. un 2 %», «Hoy has aumentado tu LT1», «Has ganado un 5 % de resistencia» o «Has mejorado tu economía de carrera». Las mejoras se muestran solo en el mes (evolución de umbrales con mediciones comparables, sin cambios), el mesociclo y la temporada.', '',
  '## 9. «¿Qué hemos trabajado?» en semana y mes', '',
  'Cada sesión cuenta **una vez**, por su estímulo principal, en un grupo (base y recuperación, LT1, entre umbrales, LT2, VO₂máx, anaeróbico, fuerza, neuromuscular, específico). Los secundarios se listan aparte («Además: …») y no se suman. Se distinguen: número de sesiones, duración de las sesiones («no es tiempo en zona»), tiempo medido por zona (solo con tiempo en zonas de Intervals o registro continuo) y estímulo probable (solo si hay informe de sesión con evidencia). Las desviaciones se explican en una frase. El mes muestra solo su disciplina (en carrera, también la fuerza) y conserva la evolución mensual de umbrales y el historial de 3/6/12 meses.', '');
const wk = R.buildWeekReport(deloadWeek());
p('Ejemplo (escenario 24, semana de descarga):', '', '```', `${wk.athlete_view.status.emoji} ${wk.athlete_view.status.label}`, ...wk.athlete_view.worked.rows.map(x => `${x.label}: ${x.value}${x.note ? ` (${x.note})` : ''}`), wk.athlete_view.worked.text, `Idea: ${wk.athlete_view.idea}`, '```', '');
p('## 10. Los 25 escenarios: cálculo y mensaje exacto', '', 'Probados en `scripts/test-informes-escenarios.cjs` (cálculo y texto literal). Datos ficticios en `scripts/fixtures/informes-escenarios.cjs`.', '');
for (const [id, name, f] of SCENARIOS) {
  const r = R.buildSessionReport(f());
  const a = r.coach_annex, v = r.athlete_view;
  p(`### ${id} · ${name}`, '',
    `**Entrenador:** previsto \`${a.stimulus.planned.main}\` · observado \`${a.stimulus.observed.main || '—'}\` · intensidad ${a.stimulus.observed.intensity} · confianza ${a.stimulus.observed.confidence || '—'} · ${Object.entries(a.compliance.dimensions).map(([k, x]) => `${k} ${x.state}`).join(' · ')} · regla \`${a.compliance.rule}\`${a.stimulus.observed.missing.length ? ` · falta: ${a.stimulus.observed.missing.join('; ')}` : ''}`, '',
    `**Deportista:** ${v.status.emoji} ${v.status.label}`, '',
    ...v.questions.map(q => `- *${q.q}* ${q.a}`),
    v.pill ? `- Píldora: «${v.pill.title}» (nivel ${v.pill.level})` : '- Sin píldora (no aporta en este caso).', '');
}
p('Escenario 24 (semana de descarga) en el apartado 9.', '');
fs.writeFileSync(OUT, L.join('\n'));
console.log(`Escrito ${OUT} (${L.length} líneas)`);
