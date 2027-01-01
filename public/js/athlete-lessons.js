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
  return { LESSONS };
});
