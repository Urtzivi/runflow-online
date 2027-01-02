/* RunFlow Athlete · Aprender. Píldoras breves ligadas al entrenamiento (las cuatro de la maqueta, sin datos del
 * ejemplo: las cifras de la sesión salen de la sesión real del atleta). Una pregunta, explicación del acierto o del
 * error y opción de repetir. El progreso se guarda por usuario y no afecta al cumplimiento ni al plan. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RunflowLessons = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const mins = v => `${Math.round(v)} ${Math.round(v) === 1 ? 'minuto' : 'minutos'}`;
  const LESSONS = [
    {
      id: 'caminar-y-correr', when: 'walk_run', minutes: 1,
      title: '¿Por qué alternamos caminar y correr?',
      sub: 'Caminar te permite recuperar entre los tramos de carrera.',
      body: ctx => (ctx && ctx.run && ctx.walk
        ? `En tu sesión de hoy hay ${mins(ctx.run)} de carrera y ${mins(ctx.walk)} andando, contando el inicio y el final. La pausa andando de cada repetición también forma parte de la sesión.`
        : 'En las sesiones de caminar y correr, cada tramo de carrera va seguido de una pausa andando. Esa pausa forma parte del entrenamiento: no es tiempo perdido.'),
      q: 'Al terminar un tramo de carrera, ¿qué tienes previsto?',
      options: ['Seguir corriendo si voy bien', 'Caminar lo que marca la sesión'], correct: 1,
      why: 'El plan incluye una pausa andando tras cada tramo, también el último. Así llegas con energía al siguiente.',
    },
    {
      id: 'esfuerzo-suave', when: 'any', minutes: 1,
      title: '¿Qué significa correr suave?',
      sub: 'Una referencia sencilla para entrenar sin mirar el reloj.',
      body: () => 'Prueba a decir una frase completa mientras corres. Si te cuesta, coméntalo al valorar la sesión. El esfuerzo que notas da contexto al ritmo del reloj.',
      q: '¿Qué señal encaja con un esfuerzo suave?',
      options: ['Puedo hablar en frases completas', 'Apenas digo dos palabras'], correct: 0,
      why: 'Un esfuerzo suave te deja conversar. Si solo te salen dos palabras, vas más fuerte de lo previsto.',
    },
    {
      id: 'valorar-esfuerzo', when: 'any', minutes: 1,
      title: 'Cómo contar tu esfuerzo',
      sub: 'Una forma de comparar salidas con ritmos distintos.',
      body: () => 'El esfuerzo percibido es lo que te ha costado la sesión en conjunto, del 1 al 10. Dos días al mismo ritmo pueden sentirse muy distintos. Anotar cómo llegabas ayuda a entender esa diferencia.',
      q: '¿Qué estás valorando con el esfuerzo del 1 al 10?',
      options: ['El tramo más rápido', 'La sesión en conjunto'], correct: 1,
      why: 'La valoración recoge la sesión completa. Si un tramo fue difícil, puedes contarlo en el comentario.',
    },
    {
      id: 'reconocer-progreso', when: 'any', minutes: 1,
      title: '¿Qué cuenta como progreso?',
      sub: 'Pequeños cambios que el cronómetro no ve.',
      body: () => 'Si dos salidas tienen una estructura y un terreno parecidos, compara también cómo terminas. Poder hablar al final cuando antes te costaba es una pista. Busca que se repita antes de sacar conclusiones.',
      q: '¿Qué conviene comparar?',
      options: ['Salidas parecidas y cómo me sentí', 'Solo mi mejor ritmo'], correct: 0,
      why: 'El terreno, el calor y las pausas cambian el resultado. Compara con referencias parecidas.',
    },
  ];
  // ---------- Píldoras ligadas a los informes de sesión (ene 2027) ----------
  // Se guardan aparte para no alterar las cuatro lecciones de la sesión (lessonsForSession) ni su contrato.
  const REPORT_LESSONS = [
    // when: 'report' → no aparecen solas en «Hoy»; las propone el informe cuando encajan con la sesión y aparecen en
    // «Aprender». levels: tres profundidades; el informe sube de nivel cuando el concepto ya se ha visto.
    pill('que-es-lt1', '¿Qué es el LT1?', 'Tu primer umbral, explicado sin jerga.', [
      'El LT1 es el punto en el que tu esfuerzo deja de ser del todo cómodo. Por debajo puedes correr mucho tiempo y hablar con facilidad.',
      'Se mide en una prueba de lactato: es la intensidad a la que el lactato en sangre empieza a subir por encima de los valores de reposo. Entrenar cerca de él mejora tu capacidad de sostener esfuerzos largos.',
      'LT1 (lactato) y VT1 (gases) se parecen pero no son lo mismo, y cada uno solo se compara con pruebas del mismo método. Un rodaje por encima de LT1 no es «mejor»: cambia el estímulo y la fatiga.'],
      '¿Qué pasa si corres un rodaje de LT1 bastante más rápido?', ['Entreno lo mismo, pero mejor', 'Trabajo otro estímulo y me canso más'], 1, 'Cada intensidad tiene su finalidad. Ir más rápido cambia el estímulo y añade fatiga.'),
    pill('que-es-lt2', '¿Qué es el LT2?', 'Tu segundo umbral y por qué se entrena.', [
      'El LT2 es el ritmo más alto que puedes sostener un buen rato sin que el esfuerzo se dispare.',
      'Por encima del LT2 el lactato se acumula rápido y el esfuerzo dura poco. Las series cerca del LT2 buscan que ese ritmo sostenible suba.',
      'LT2, VT2, FTP, velocidad crítica y el umbral que estima el reloj son indicadores distintos. RunFlow solo compara mediciones hechas con el mismo método y protocolo.'],
      '¿Superar tu LT1 significa que trabajaste tu LT2?', ['Sí, siempre', 'No necesariamente'], 1, 'Entre LT1 y LT2 hay una franja amplia. Para hablar de LT2 hacen falta referencias y series dentro de su banda.'),
    pill('por-que-despacio', '¿Por qué entrenamos despacio?', 'La base que sostiene lo demás.', [
      'La mayor parte del entrenamiento se hace suave. Así sumas tiempo de trabajo sin acumular fatiga.',
      'El trabajo suave desarrolla capilares, mitocondrias y el uso de grasas. Es la base que permite aprovechar las sesiones intensas.',
      'Muchos deportistas de resistencia reparten su entrenamiento con mucho volumen suave y poco trabajo intenso. Convertir cada rodaje en un tempo suele dejar menos energía para las sesiones clave.'],
      '¿Qué suele pasar si todos los rodajes se hacen rápido?', ['Llego más cansado a las sesiones importantes', 'Mejoro el doble'], 0, 'El trabajo suave también tiene su objetivo. Hacerlo rápido resta calidad a las sesiones intensas.'),
    pill('no-todas-al-maximo', '¿Por qué no hacer todas las series al máximo?', 'El ritmo correcto es parte del objetivo.', [
      'Cada serie tiene un ritmo previsto. Ir más rápido no es entrenar mejor: cambia lo que trabajas.',
      'Si las primeras series van demasiado rápido, las últimas suelen caer. Repartir el esfuerzo te permite acumular el trabajo que buscábamos.',
      'El estímulo depende de la intensidad y del tiempo acumulado en ella. Pasarse de ritmo reduce el tiempo útil y aumenta la fatiga sin garantizar más mejora.'],
      '¿Qué es mejor en unas series de umbral?', ['Terminar todas dentro del ritmo previsto', 'Hacer la primera lo más rápido posible'], 0, 'El objetivo es acumular trabajo en la intensidad prevista.'),
    pill('deriva-cardiaca', '¿Qué es la deriva cardiaca?', 'Por qué el pulso sube aunque vayas igual.', [
      'En las salidas largas el pulso puede subir poco a poco aunque mantengas el ritmo.',
      'Se debe al calor, la deshidratación y la fatiga. Intervals lo calcula comparando ritmo y pulso en la primera y la segunda mitad.',
      'Una deriva alta puede indicar que el ritmo era exigente para ese día o que las condiciones pesaron. Se interpreta junto a la temperatura, el terreno y cómo te sentías.'],
      'Si el pulso sube al final de una tirada a ritmo constante…', ['Siempre es mala forma', 'Puede deberse al calor, la hidratación o la fatiga'], 1, 'La deriva tiene varias causas; se mira en contexto.'),
    pill('recuperar-entre-series', '¿Por qué recuperamos entre series?', 'La pausa también entrena.', [
      'La recuperación entre series te permite hacer la siguiente a la intensidad prevista.',
      'Si la pausa es muy corta o muy intensa, las últimas series caen. Si es muy larga, cambia el estímulo.',
      'La duración y el tipo de pausa forman parte de la prescripción: ajustan cuánto tiempo pasas en la intensidad buscada.'],
      '¿Para qué sirve la pausa entre series?', ['Para llegar bien a la siguiente', 'Para descansar sin más'], 0, 'La pausa está calculada para que la siguiente serie salga al ritmo previsto.'),
    pill('lt2-o-vo2', '¿Umbral o VO₂ máx.?', 'Dos motores distintos.', [
      'El umbral es lo que puedes sostener mucho rato. El VO₂ máx. es tu techo aeróbico.',
      'Las series de umbral son más largas y controladas. Las de VO₂ máx. son más cortas y más duras, con pausas.',
      'Mejorar uno no implica mejorar el otro. Por eso se entrenan por separado y se evalúan con pruebas distintas.'],
      '¿Cuál se trabaja con series cortas y muy intensas?', ['El VO₂ máx.', 'El umbral'], 0, 'Las series cortas y muy intensas buscan el VO₂ máx.'),
    pill('fuerza-para-correr', '¿Por qué fuerza si quiero correr más rápido?', 'La fuerza también es rendimiento.', [
      'La fuerza ayuda a aguantar la carga del entrenamiento y a correr mejor.',
      'Un músculo y un tendón más fuertes aprovechan mejor cada zancada y toleran más kilómetros.',
      'Varios estudios muestran mejoras de la economía de carrera con fuerza bien programada. El pulso en una sesión de fuerza no indica lo que se ha trabajado.'],
      '¿El pulso alto en una sesión de fuerza indica que trabajaste tu umbral?', ['Sí', 'No'], 1, 'En fuerza el pulso no indica la intensidad del estímulo.'),
    pill('por-que-descarga', '¿Por qué semanas de descarga?', 'Asimilar lo entrenado.', [
      'Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.',
      'Después de varias semanas exigentes, bajar la carga reduce la fatiga y permite llegar fresco a lo siguiente.',
      'Reducir volumen manteniendo algo de intensidad suele conservar las adaptaciones. Añadir trabajo en una descarga rompe su objetivo.'],
      'En una semana de descarga, si te encuentras bien…', ['Mantengo lo previsto', 'Añado más sesiones'], 0, 'La descarga también es entrenamiento: cumplirla es el objetivo.'),
    pill('caminar-en-subida', '¿Por qué caminar en algunas subidas?', 'Gastar menos donde correr no compensa.', [
      'En subidas muy empinadas caminar rápido puede costar lo mismo o menos que correr.',
      'Con mucha pendiente el ritmo no sirve para comparar. Se mira el desnivel, el pulso y cómo te sientes.',
      'Las mediciones de coste energético en pendiente muestran que, a partir de cierta inclinación, caminar es tan eficiente como correr.'],
      'En una subida muy empinada…', ['Caminar puede ser tan eficiente como correr', 'Siempre hay que correr'], 0, 'Elegir bien cuándo caminar ahorra energía.'),
    pill('saber-parar', '¿Por qué es importante saber parar?', 'Parar a tiempo también es entrenar.', [
      'Si aparece una señal de alarma, parar es lo correcto y no hay que recuperar lo que falta.',
      'Seguir con dolor o mareo puede convertir una molestia en una lesión. Las instrucciones de tu entrenador indican cuándo parar.',
      'Saber interrumpir protege la continuidad del entrenamiento, que es lo que más influye en el progreso.'],
      'Si aparece la señal que tu entrenador marcó para parar…', ['Paro y lo cuento', 'Termino la sesión'], 0, 'Seguir las instrucciones es la decisión correcta.'),
  ];
  function pill(id, title, sub, levels, q, options, correct, why) {
    return { id, when: 'report', concept: id, minutes: 1, title, sub, levels, body: () => levels[0], q, options, correct, why };
  }
  const ALL_LESSONS = [...LESSONS, ...REPORT_LESSONS];
  return { LESSONS, REPORT_LESSONS, ALL_LESSONS };
});
