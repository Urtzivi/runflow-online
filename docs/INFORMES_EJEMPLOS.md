# Informes de entrenamiento · seis ejemplos completos (perfiles ficticios)

Generado con `node scripts/informes-ejemplos-doc.cjs <carpeta>` a partir de `scripts/e2e-informes.cjs` (servidor en modo demostración, fecha de referencia 2 ene 2027). Cada informe se preparó, se aprobó y se publicó como lo haría el entrenador. Nombres, cifras y pruebas son inventados. Capturas en `docs/capturas/informes/`.

Para cada informe: **revisión técnica del entrenador** y **texto presentado al deportista** (lo que la app muestra a 390 px; primero la vista de 20 segundos y, plegado, el detalle técnico).

## Aitor Demo · principiante (plan B)

### Sesión

**Revisión del entrenador** (approved → published)

- **Estímulo:** previsto Resistencia aeróbica de base · observado sin evidencia · intensidad posible_superior · confianza — · sin_determinar
- **Cumplimiento:** ejecucion parcial · intensidad desconocido · dosis desconocido · instrucciones ok · objetivo adaptado → azul (regla `adaptacion_correcta`, criterios estimulos-1.0.0, sin validar)
- **Evidencias:** Esfuerzo percibido 5/10 (previsto hasta 4)
- **Falta:** Actividad del reloj: solo hay lo declarado
- **Hechos**
  - dato · Plan: Caminar y correr (plan)
- **Datos que faltan**
  - actividad: No hay actividad del reloj; se usa lo declarado por el atleta.
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
  - Sin referencia individual: valorar si conviene revisar pruebas previas o proponer un protocolo.

**Texto presentado al deportista**

```
25 DIC
Caminar y correr
🔵
Adaptación o interrupción correcta
🎯
¿Qué queríamos trabajar hoy?

Base aeróbica. Correr cómodo, pudiendo hablar.

🏃
¿Qué hemos trabajado realmente?

Hiciste la alternativa autorizada en lugar de la sesión original. Lo notaste más duro de lo previsto. Sin otra medida no sabemos si la intensidad fue mayor.

✅
¿Hemos conseguido el objetivo?

Adaptación o interrupción correcta. Cambiar a la alternativa autorizada era una opción válida y la cumpliste.

💡
¿Qué puedo aprender de este entrenamiento?

Adaptar la sesión con la alternativa prevista protege la semana.

PÍLDORA · 1 MIN
¿Por qué entrenamos despacio?

La mayor parte del entrenamiento se hace suave. Así sumas tiempo de trabajo sin acumular fatiga.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
25 DIC
Caminar y correr
🔵
Adaptación o interrupción correcta
🎯
¿Qué queríamos trabajar hoy?

Base aeróbica. Correr cómodo, pudiendo hablar.

🏃
¿Qué hemos trabajado realmente?

Hiciste la alternativa autorizada en lugar de la sesión original. Lo notaste más duro de lo previsto. Sin otra medida no sabemos si la intensidad fue mayor.

✅
¿Hemos conseguido el objetivo?

Adaptación o interrupción correcta. Cambiar a la alternativa autorizada era una opción válida y la cumpliste.

💡
¿Qué puedo aprender de este entrenamiento?

Adaptar la sesión con la alternativa prevista protege la semana.

PÍLDORA · 1 MIN
¿Por qué entrenamos despacio?

La mayor parte del entrenamiento se hace suave. Así sumas tiempo de trabajo sin acumular fatiga.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Seguiste la alternativa autorizada e hiciste el 83 % del bloque original.

25 min
de actividad
5/10
esfuerzo
Lo previsto
Disciplina
Carrera
Para qué
Sumar minutos corriendo sin acabar cansado.
Trabajo principal
6 × (2 min corriendo suave + 1 min andando)
Duración prevista
28 min
Esfuerzo previsto
3-4/10
Alternativas autorizadas
Plan B, Plan C
Lo realizado

Sin detalle del reloj. Declarado por ti: 25 min.

Cumplimiento
¿Seguiste la instrucción vigente?
Con la alternativa autorizada.
Sí
¿Cuánto hiciste del bloque original?
83 % del bloque original
¿Qué repeticiones se ajustaron al objetivo?
Sin rango comparable
¿Qué umbral trabajaste?

Lo que indica tu entrenador en la sesión era lo previsto. Nos falta una referencia individual medida para situar esta sesión respecto a tus umbrales.

Cómo te sentiste
Esfuerzo previsto
3-4/10
Esfuerzo registrado
5/10
Exigencia de piernas
3/5
Sensaciones
Normal
Qué cambió

Esta sesión servirá como referencia para las próximas equivalentes.

¿Para qué sirve base aeróbica?

Construir la base que sostiene el resto del entrenamiento. Con semanas de trabajo parecido suele traer: más capilares y mitocondrias; mejor uso de las grasas; tolerancia al volumen. Una sola sesión no lo consigue por sí misma.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Semana

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 4 de 4 sesiones · Fuerza 0 de 1 sesión · Otras sesiones 0 de 1 sesión · Recuperación (medido) 33 min · Aeróbico (medido) 55 min · Tempo (medido) 17 min · Umbral (medido) 6 min
- **Hechos**
  - dato · Has completado 3 de 5 sesiones previstas. Una con plan alternativo autorizado: instrucción cumplida (83 % del bloque). Tenías también 1 opcional. Una sesión queda por confirmar. (semana publicada)
- **Datos que faltan**
  - 1 sesión(es) por confirmar
- **Método**
  - Descarga: Semana de descarga: menos carga para asimilar el trabajo anterior.
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Texto presentado al deportista**

```
SEMANA DE DESCARGA
3 de 5 sesiones principales

Has completado 3 de 5 sesiones previstas. Una con plan alternativo autorizado: instrucción cumplida (83 % del bloque). Tenías también 1 opcional. Una sesión queda por confirmar.

3 de 5
principales
0 de 1
opcionales
¿Qué hemos trabajado?
Base y recuperación
2 h 16 min de sesión (no es tiempo en zona)
4 de 4 sesiones
Fuerza
0 de 1 sesión
Otras sesiones
0 de 1 sesión
Recuperación (medido)
33 min
Aeróbico (medido)
55 min
Tempo (medido)
17 min
Umbral (medido)
6 min

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 6 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Caminar y correr
Completada
37 min
Miércoles · Fuerza en casa
Por confirmar
Por confirmar
Jueves · Caminar y correr
Completada
37 min
Viernes · Caminar y correr
Adaptada · Exigencia de piernas 3/5
25 min
Sábado · Paseo opcional
Opcional sin hacer · Opcional
Opcional sin hacer
Domingo · Caminar y correr
Completada
37 min
Tiempo total registrado
1 h 50 min
Ver detalle
¿Qué toca ahora?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
SEMANA DE DESCARGA
3 de 5 sesiones principales

Has completado 3 de 5 sesiones previstas. Una con plan alternativo autorizado: instrucción cumplida (83 % del bloque). Tenías también 1 opcional. Una sesión queda por confirmar.

3 de 5
principales
0 de 1
opcionales
¿Qué hemos trabajado?
Base y recuperación
2 h 16 min de sesión (no es tiempo en zona)
4 de 4 sesiones
Fuerza
0 de 1 sesión
Otras sesiones
0 de 1 sesión
Recuperación (medido)
33 min
Aeróbico (medido)
55 min
Tempo (medido)
17 min
Umbral (medido)
6 min

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 6 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Caminar y correr
Completada
37 min
Miércoles · Fuerza en casa
Por confirmar
Por confirmar
Jueves · Caminar y correr
Completada
37 min
Viernes · Caminar y correr
Adaptada · Exigencia de piernas 3/5
25 min
Sábado · Paseo opcional
Opcional sin hacer · Opcional
Opcional sin hacer
Domingo · Caminar y correr
Completada
37 min
Tiempo total registrado
1 h 50 min
Ver detalle
Por deporte
Carrera
13.4 km · 30 m+ · carga 87 (3/3 con dato)
110 min
Lo que aprendimos

El viernes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión.

¿Qué toca ahora?

La siguiente semana ya está publicada. La tienes en Semana.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Mes

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 7 de 10 sesiones · Fuerza 0 de 3 sesiones · Recuperación (medido) 149 min · Aeróbico (medido) 248 min · Tempo (medido) 74 min · Umbral (medido) 25 min
- **Hechos**
  - inferencia · Ritmo a 140 ppm: 8:02/km (antes 8:36/km) (form-metrics (ritmo a pulso fijo))
  - inferencia · Ritmo umbral estimado 6:44/km (ventana 20 nov–31 dic, 18 carreras) (form-metrics.threshold.estimate)
- **Datos que faltan**
  - LT1: Sin ninguna medición registrada.
  - LT2: Sin ninguna medición registrada.
- **Método**
  - Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.
  - La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.
  - Actividades del mes usadas: 14.
- **Qué revisar**
  - Sin evaluación nueva: valorar revisar pruebas previas, aprovechar un rodaje comparable o proponer un protocolo. No se programan tests máximos automáticamente.
  - Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.

**Texto presentado al deportista**

```
CARRERA · SIN NUEVA EVALUACIÓN
Todavía no hay una prueba de umbrales

Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo.

¿Qué hemos trabajado?
Base y recuperación
4 h 04 min de sesión (no es tiempo en zona)
7 de 10 sesiones
Fuerza
0 de 3 sesiones
Recuperación (medido)
149 min
Aeróbico (medido)
248 min
Tempo (medido)
74 min
Umbral (medido)
25 min

El estímulo probable está analizado en 1 de 13 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

LT1 · primer umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

LT2 · segundo umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

Ritmo a 140 ppm
8:36 → 8:02/km
34 s/km más rápido

Comparación de rodajes similares de noviembre y diciembre (14 rodajes nuevos, 4 compartidos con el cierre anterior). Es una señal favorable de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral.

Ver detalle
¿Y el ritmo umbral estimado?
¿Cuánta confianza merece el cambio?
¿Qué significan LT1 y LT2?
Tu historial
DATO
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
Sin cierre publicado
dic 26
Sin medición

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
CARRERA · SIN NUEVA EVALUACIÓN
Todavía no hay una prueba de umbrales

Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo.

¿Qué hemos trabajado?
Base y recuperación
4 h 04 min de sesión (no es tiempo en zona)
7 de 10 sesiones
Fuerza
0 de 3 sesiones
Recuperación (medido)
149 min
Aeróbico (medido)
248 min
Tempo (medido)
74 min
Umbral (medido)
25 min

El estímulo probable está analizado en 1 de 13 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

LT1 · primer umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

LT2 · segundo umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

Ritmo a 140 ppm
8:36 → 8:02/km
34 s/km más rápido

Comparación de rodajes similares de noviembre y diciembre (14 rodajes nuevos, 4 compartidos con el cierre anterior). Es una señal favorable de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral.

Ver detalle
Qué sabemos y qué no

No hay dos mediciones comparables del mismo mes seguido. Todavía no hay medición de LT1. Todavía no hay medición de LT2.

¿Y el ritmo umbral estimado?

El modelo de carrera pasó de 7:16 a 6:44 min/km en los dos cierres mensuales. Esa diferencia de 32 s/km es una estimación de rendimiento. Se guarda aparte de las mediciones de lactato. Las dos ventanas se solapan y comparten 4 sesiones: no son dos pruebas independientes.

¿Cuánta confianza merece el cambio?

Sin dos pruebas comparables no hay cambio que valorar. Los informes nunca cambian tus zonas por sí solos.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Tu historial
DATO
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
Sin cierre publicado
dic 26
Sin medición

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Mesociclo

**Revisión del entrenador** (approved → published)

- **Método**
  - No se premia el aumento de carga por sí solo. Cada criterio se califica con su evidencia o queda sin evidencia suficiente.

**Texto presentado al deportista**

```
23 NOV AL 20 DIC · 4 SEMANAS
Más tiempo a ritmo cómodo

0 de 2 objetivos alcanzados. Cada uno se valora por separado con su evidencia.

32 min
carrera más larga al inicio
36 min
carrera más larga al final
Qué te llevas

Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos.

Objetivos del bloque
Rodaje cómodo de 30 min seguidos
El criterio no tiene un indicador medible asociado: lo valora el entrenador.
Sin evidencia suficiente
Fuerza en casa todas las semanas
El criterio no tiene un indicador medible asociado: lo valora el entrenador.
Sin evidencia suficiente
Ver detalle
¿Y los umbrales?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
23 NOV AL 20 DIC · 4 SEMANAS
Más tiempo a ritmo cómodo

0 de 2 objetivos alcanzados. Cada uno se valora por separado con su evidencia.

32 min
carrera más larga al inicio
36 min
carrera más larga al final
Qué te llevas

Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos.

Objetivos del bloque
Rodaje cómodo de 30 min seguidos
El criterio no tiene un indicador medible asociado: lo valora el entrenador.
Sin evidencia suficiente
Fuerza en casa todas las semanas
El criterio no tiene un indicador medible asociado: lo valora el entrenador.
Sin evidencia suficiente
Ver detalle
Cómo fue el bloque
Semanas
4
Sesiones principales completas
0 de 5
¿Y los umbrales?

El balance del bloque usa solo las mediciones hechas dentro de sus fechas. El informe del mes recoge por separado las pruebas posteriores.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Temporada

**Revisión del entrenador** (approved → published)

- **Método**
  - Vista para compartir solo con acción explícita del atleta; excluye ubicaciones, notas y datos sensibles.

**Texto presentado al deportista**

```
OCTUBRE A DICIEMBRE · 2026
De alternar a correr seguido

Del 19 oct 2026 al 27 dic 2026.

27 min
seguidos al inicio
37 min
seguidos al final
Tus hitos
Octubre 2026
Carrera más larga: 27 min
Noviembre 2026
Carrera más larga: 32 min
Diciembre 2026
Carrera más larga: 37 min
Objetivos
Principal · Carrera popular 5K
Sin evidencia suficiente
Ver detalle

Para compartir verás una vista previa. No incluye ubicaciones, notas ni datos de salud.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
OCTUBRE A DICIEMBRE · 2026
De alternar a correr seguido

Del 19 oct 2026 al 27 dic 2026.

27 min
seguidos al inicio
37 min
seguidos al final
Tus hitos
Octubre 2026
Carrera más larga: 27 min
Noviembre 2026
Carrera más larga: 32 min
Diciembre 2026
Carrera más larga: 37 min
Objetivos
Principal · Carrera popular 5K
Sin evidencia suficiente
Ver detalle
Por disciplina
Carrera
16 h
Qué te llevas

Los aprendizajes de la temporada los cierra tu entrenador contigo.

Para compartir verás una vista previa. No incluye ubicaciones, notas ni datos de salud.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

## Marta Ejemplo · asfalto (umbrales medidos comparables)

### Sesión

**Revisión del entrenador** (approved → published)

- **Estímulo:** previsto Trabajo próximo al segundo umbral (LT2/VT2) · observado Trabajo próximo al segundo umbral (LT2/VT2) · intensidad mixta · confianza baja · coincide
- **Cumplimiento:** ejecucion ok · intensidad parcial · dosis parcial · instrucciones ok · objetivo parcial → naranja (regla `parte_del_objetivo`, criterios estimulos-1.0.0, sin validar)
- **Evidencias:** Esfuerzo percibido 8/10 (previsto hasta 7); 2 de 3 series dentro de la banda prevista
- **Hechos**
  - dato · Plan: Tres series de 8 minutos (plan)
  - dato · 3 repeticiones reales; 24 min de trabajo (intervals_summary)
  - dato · Rango previsto 4:14–4:18/km (plan)
  - dato · Referencias vigentes el 15 dic (fecha realizada): LT1 5:06/km (Lactato en sangre, 27 nov); LT2 4:16/km (Lactato en sangre, 27 nov) (referencias)
  - dato · Banda prevista para LT2: dentro 2 de 3 series; no se afirma cercanía. (plan + series)
- **Método**
  - Bloques: intervals_summary; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
- **Referencias de umbral**
  - LT1 306 s_km · Lactato en sangre · 2026-11-27
  - LT2 256 s_km · Lactato en sangre · 2026-11-27

**Texto presentado al deportista**

```
15 DIC
Tres series de 8 minutos
🟠
Objetivo parcialmente conseguido
🎯
¿Qué queríamos trabajar hoy?

Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.

🏃
¿Qué hemos trabajado realmente?

Dos de tres series quedaron dentro de la intensidad prevista; la 3.ª fue más rápida.

✅
¿Hemos conseguido el objetivo?

Objetivo parcialmente conseguido. Parte del trabajo quedó en la intensidad buscada.

💡
¿Qué puedo aprender de este entrenamiento?

Regular el ritmo desde la primera serie ayuda a que todas queden dentro de lo previsto. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.

PÍLDORA · 1 MIN
¿Qué es el LT2?

El LT2 es el ritmo más alto que puedes sostener un buen rato sin que el esfuerzo se dispare.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
15 DIC
Tres series de 8 minutos
🟠
Objetivo parcialmente conseguido
🎯
¿Qué queríamos trabajar hoy?

Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.

🏃
¿Qué hemos trabajado realmente?

Dos de tres series quedaron dentro de la intensidad prevista; la 3.ª fue más rápida.

✅
¿Hemos conseguido el objetivo?

Objetivo parcialmente conseguido. Parte del trabajo quedó en la intensidad buscada.

💡
¿Qué puedo aprender de este entrenamiento?

Regular el ritmo desde la primera serie ayuda a que todas queden dentro de lo previsto. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.

PÍLDORA · 1 MIN
¿Qué es el LT2?

El LT2 es el ritmo más alto que puedes sostener un buen rato sin que el esfuerzo se dispare.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Completaste las tres repeticiones. Las dos primeras quedaron dentro del ritmo previsto. En la última corriste 2 s/km más rápido que el límite marcado.

24 min
de trabajo · 24 min previstos
2 de 3
en el rango
Lo previsto
Disciplina
Carrera
Para qué
Sostener un esfuerzo cerca del segundo umbral (LT2).
Trabajo principal
3 × 8 min a ritmo umbral con 2 min de trote
Duración prevista
50 min
Esfuerzo previsto
6-7/10
Tus series

Ritmo previsto de 4:14 a 4:18 min/km.

1 · 4:18/km
8 min · 156 ppm
En rango
2 · 4:15/km
8 min · 158 ppm
En rango
3 · 4:12/km
8 min · 161 ppm
Más rápida

Series leídas del resumen del reloj.

Cumplimiento
¿Seguiste la instrucción vigente?
Sí
¿Cuánto hiciste del bloque original?
100 % del bloque original
¿Qué repeticiones se ajustaron al objetivo?
Una serie fuera de ritmo también cuenta como realizada.
2 de 3 en el rango previsto
¿Qué umbral trabajaste?

Buscábamos trabajar cerca de tu segundo umbral de lactato (LT2). La 1.ª y la 2.ª serie quedaron dentro de la banda prevista para LT2 (4:14–4:18/km); la 3.ª fue más rápida (2 s/km). El ritmo medio de las series fue 51 s/km más rápido que tu LT1 (5:06/km, 27 nov) y fue 1 s/km más rápido que tu LT2 (4:16/km, 27 nov). Sin el registro continuo no sabemos cuánto tiempo pasaste dentro de la banda.

Cómo te sentiste
Esfuerzo previsto
6-7/10
Esfuerzo registrado
8/10
Exigencia de piernas
3/5
Sensaciones
Normal
Qué cambió

Esta sesión servirá como referencia para las próximas equivalentes.

¿Para qué sirve tu segundo umbral?

Elevar el ritmo sostenible máximo. Con semanas de trabajo parecido suele traer: umbral más alto; mejor aclaramiento de lactato. Una sola sesión no lo consigue por sí misma.

¿Cuánto tiempo estuve en zona?

Tenemos el ritmo medio de cada serie. Para saber cuántos minutos estuviste dentro de la franja necesitaríamos el ritmo a lo largo de cada tramo.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Semana

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 3 de 4 sesiones · Hacia tu segundo umbral (LT2) 1 de 1 sesión · Además: rectas rápidas 1 vez · Además: aguantar bien al final 1 vez · Recuperación (medido) 70 min · Aeróbico (medido) 117 min · Tempo (medido) 35 min · Umbral (medido) 12 min
- **Hechos**
  - dato · Has completado 4 de 5 sesiones previstas. Una sesión queda por confirmar. (semana publicada)
- **Datos que faltan**
  - 1 sesión(es) por confirmar
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 4/4.

**Texto presentado al deportista**

```
14 DIC AL 20 DIC
4 de 5 sesiones principales

Has completado 4 de 5 sesiones previstas. Una sesión queda por confirmar.

4 de 5
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Base y recuperación
3 h 03 min de sesión (no es tiempo en zona)
3 de 4 sesiones
Hacia tu segundo umbral (LT2)
50 min de sesión (no es tiempo en zona)
1 de 1 sesión
Además: rectas rápidas
Dentro de sesiones ya contadas arriba
1 vez
Además: aguantar bien al final
Dentro de sesiones ya contadas arriba
1 vez
Recuperación (medido)
70 min
Aeróbico (medido)
117 min
Tempo (medido)
35 min
Umbral (medido)
12 min

El estímulo probable está analizado en 1 de 5 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

Qué hiciste
Martes · Tres series de 8 minutos
Completada · Exigencia de piernas 3/5
50 min
Miércoles · Rodaje suave
Completada
50 min
Jueves · Rodaje + técnica
Completada
45 min
Sábado · Tirada larga
Completada
88 min
Domingo · Regenerativo
Por confirmar
Por confirmar
Tiempo total registrado
3 h 53 min
Ver detalle
¿Qué toca ahora?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
14 DIC AL 20 DIC
4 de 5 sesiones principales

Has completado 4 de 5 sesiones previstas. Una sesión queda por confirmar.

4 de 5
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Base y recuperación
3 h 03 min de sesión (no es tiempo en zona)
3 de 4 sesiones
Hacia tu segundo umbral (LT2)
50 min de sesión (no es tiempo en zona)
1 de 1 sesión
Además: rectas rápidas
Dentro de sesiones ya contadas arriba
1 vez
Además: aguantar bien al final
Dentro de sesiones ya contadas arriba
1 vez
Recuperación (medido)
70 min
Aeróbico (medido)
117 min
Tempo (medido)
35 min
Umbral (medido)
12 min

El estímulo probable está analizado en 1 de 5 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

Qué hiciste
Martes · Tres series de 8 minutos
Completada · Exigencia de piernas 3/5
50 min
Miércoles · Rodaje suave
Completada
50 min
Jueves · Rodaje + técnica
Completada
45 min
Sábado · Tirada larga
Completada
88 min
Domingo · Regenerativo
Por confirmar
Por confirmar
Tiempo total registrado
3 h 53 min
Ver detalle
Por deporte
Carrera
46.8 km · 160 m+ · carga 218 (4/4 con dato)
233 min
Lo que aprendimos

El martes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión.

¿Qué toca ahora?

La siguiente semana ya está publicada. La tienes en Semana.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Mes

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Recuperación (medido) 286 min · Aeróbico (medido) 477 min · Tempo (medido) 143 min · Umbral (medido) 48 min
- **Hechos**
  - inferencia · Ritmo a 140 ppm: 5:00/km (antes 5:00/km) (form-metrics (ritmo a pulso fijo))
  - inferencia · Ritmo umbral estimado 4:04/km (ventana 20 oct–30 nov, 24 carreras) (form-metrics.threshold.estimate)
- **Método**
  - Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.
  - La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.
  - Actividades del mes usadas: 16.
- **Qué revisar**
  - Sin evaluación nueva: valorar revisar pruebas previas, aprovechar un rodaje comparable o proponer un protocolo. No se programan tests máximos automáticamente.
  - Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.

**Texto presentado al deportista**

```
CARRERA · EVALUACIÓN DE LACTATO EN SANGRE
Más rápido en ambos umbrales

Comparamos las pruebas del 27 nov y del 28 dic, realizadas con el mismo protocolo.

7 s/km
más rápido en LT1
4 s/km
más rápido en LT2
¿Qué hemos trabajado?
Base y recuperación
6 h 07 min de sesión (no es tiempo en zona)
6 de 10 sesiones
Hacia tu segundo umbral (LT2)
50 min de sesión (no es tiempo en zona)
1 de 1 sesión
Otras sesiones
1 h de sesión (no es tiempo en zona)
1 de 2 sesiones
Además: rectas rápidas
Dentro de sesiones ya contadas arriba
2 veces
Además: aguantar bien al final
Dentro de sesiones ya contadas arriba
2 veces
Recuperación (medido)
335 min
Aeróbico (medido)
558 min
Tempo (medido)
167 min
Umbral (medido)
56 min

El estímulo probable está analizado en 1 de 13 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

LT1 · primer umbral de lactato
5:06 → 4:59/km
138 → 139 ppm

En la segunda prueba alcanzaste LT1 a un ritmo más rápido con un pulso parecido.

LT2 · segundo umbral de lactato
4:16 → 4:12/km
158 → 158 ppm

En la segunda prueba alcanzaste LT2 a un ritmo más rápido. El pulso en ese punto fue el mismo.

Ritmo a 140 ppm
5:00 → 5:00/km
Sin cambio

Comparación de rodajes similares de noviembre y diciembre (19 rodajes nuevos, 5 compartidos con el cierre anterior). No muestra una mejora de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral.

Ver detalle
¿Y el ritmo umbral estimado?
¿Cuánta confianza merece el cambio?
¿Qué significan LT1 y LT2?
Tu historial
DATO
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
4:16/km
Lactato en sangre · Escalonado 1 km · P1
dic 26
4:12/km
4 s/km más rápido que nov 26 · Lactato en sangre

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
CARRERA · EVALUACIÓN DE LACTATO EN SANGRE
Más rápido en ambos umbrales

Comparamos las pruebas del 27 nov y del 28 dic, realizadas con el mismo protocolo.

7 s/km
más rápido en LT1
4 s/km
más rápido en LT2
¿Qué hemos trabajado?
Base y recuperación
6 h 07 min de sesión (no es tiempo en zona)
6 de 10 sesiones
Hacia tu segundo umbral (LT2)
50 min de sesión (no es tiempo en zona)
1 de 1 sesión
Otras sesiones
1 h de sesión (no es tiempo en zona)
1 de 2 sesiones
Además: rectas rápidas
Dentro de sesiones ya contadas arriba
2 veces
Además: aguantar bien al final
Dentro de sesiones ya contadas arriba
2 veces
Recuperación (medido)
335 min
Aeróbico (medido)
558 min
Tempo (medido)
167 min
Umbral (medido)
56 min

El estímulo probable está analizado en 1 de 13 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

LT1 · primer umbral de lactato
5:06 → 4:59/km
138 → 139 ppm

En la segunda prueba alcanzaste LT1 a un ritmo más rápido con un pulso parecido.

LT2 · segundo umbral de lactato
4:16 → 4:12/km
158 → 158 ppm

En la segunda prueba alcanzaste LT2 a un ritmo más rápido. El pulso en ese punto fue el mismo.

Ritmo a 140 ppm
5:00 → 5:00/km
Sin cambio

Comparación de rodajes similares de noviembre y diciembre (19 rodajes nuevos, 5 compartidos con el cierre anterior). No muestra una mejora de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral.

Ver detalle
Qué sabemos y qué no

Hay dos mediciones comparables de LT1 y LT2.

¿Y el ritmo umbral estimado?

El modelo de carrera se mantuvo en 4:04 min/km en los dos cierres mensuales. Es una estimación de rendimiento. Se guarda aparte de las mediciones de lactato. Las dos ventanas se solapan y comparten 5 sesiones: no son dos pruebas independientes.

¿Cuánta confianza merece el cambio?

Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Tu historial
DATO
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
4:16/km
Lactato en sangre · Escalonado 1 km · P1
dic 26
4:12/km
4 s/km más rápido que nov 26 · Lactato en sangre

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Mes (otro mes)

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 6 de 10 sesiones · Hacia tu segundo umbral (LT2) 1 de 1 sesión · Otras sesiones 1 de 2 sesiones · Además: rectas rápidas 2 veces · Además: aguantar bien al final 2 veces · Recuperación (medido) 335 min · Aeróbico (medido) 558 min · Tempo (medido) 167 min · Umbral (medido) 56 min
- **Hechos**
  - dato · LT1 5:06/km (27 nov) → 4:59/km (28 dic) (Informe de laboratorio (ficticio))
  - dato · LT2 4:16/km (27 nov) → 4:12/km (28 dic) (Informe de laboratorio (ficticio))
  - inferencia · Ritmo a 140 ppm: 5:00/km (antes 5:00/km) (form-metrics (ritmo a pulso fijo))
  - inferencia · Ritmo umbral estimado 4:04/km (ventana 20 nov–31 dic, 24 carreras) (form-metrics.threshold.estimate)
- **Método**
  - Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.
  - La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.
  - Actividades del mes usadas: 19.
- **Qué revisar**
  - Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.

**Texto presentado al deportista**

```
Carrera · Evaluación de lactato en sangre
Más rápido en ambos umbrales
Comparamos las pruebas del 27 nov y del 28 dic, realizadas con el mismo protocolo.
Base y recuperación
6 de 10 sesiones
6 h 07 min de sesión (no es tiempo en zona)
Hacia tu segundo umbral (LT2)
1 de 1 sesión
50 min de sesión (no es tiempo en zona)
Otras sesiones
1 de 2 sesiones
1 h de sesión (no es tiempo en zona)
Además: rectas rápidas
2 veces
Dentro de sesiones ya contadas arriba
Además: aguantar bien al final
2 veces
Dentro de sesiones ya contadas arriba
Recuperación (medido)
335 min
Aeróbico (medido)
558 min
Tempo (medido)
167 min
Umbral (medido)
56 min
El estímulo probable está analizado en 1 de 13 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.
7 s/km
más rápido en LT1
4 s/km
más rápido en LT2
Qué sabemos y qué no
Hay dos mediciones comparables de LT1 y LT2.
LT1 · primer umbral de lactato
En la segunda prueba alcanzaste LT1 a un ritmo más rápido con un pulso parecido.
5:06
4:59/km
138 → 139 ppm
LT2 · segundo umbral de lactato
En la segunda prueba alcanzaste LT2 a un ritmo más rápido. El pulso en ese punto fue el mismo.
4:16
4:12/km
158 → 158 ppm
Ritmo a 140 ppm
Comparación de rodajes similares de noviembre y diciembre (19 rodajes nuevos, 5 compartidos con el cierre anterior). No muestra una mejora de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral.
5:00
5:00/km
Sin cambio
¿Qué hemos trabajado?
El estímulo probable está analizado en 1 de 13 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.
Base y recuperación
6 de 10 sesiones
6 h 07 min de sesión (no es tiempo en zona)
Hacia tu segundo umbral (LT2)
1 de 1 sesión
50 min de sesión (no es tiempo en zona)
Otras sesiones
1 de 2 sesiones
1 h de sesión (no es tiempo en zona)
Además: rectas rápidas
2 veces
Dentro de sesiones ya contadas arriba
Además: aguantar bien al final
2 veces
Dentro de sesiones ya contadas arriba
Recuperación (medido)
335 min
Aeróbico (medido)
558 min
Tempo (medido)
167 min
Umbral (medido)
56 min
¿Y el ritmo umbral estimado?
El modelo de carrera se mantuvo en 4:04 min/km en los dos cierres mensuales. Es una estimación de rendimiento. Se guarda aparte de las mediciones de lactato. Las dos ventanas se solapan y comparten 5 sesiones: no son dos pruebas independientes.
¿Cuánta confianza merece el cambio?
Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador.
¿Qué significan LT1 y LT2?
Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.
```

### Mesociclo

**Revisión del entrenador** (approved → published)

- **Método**
  - No se premia el aumento de carga por sí solo. Cada criterio se califica con su evidencia o queda sin evidencia suficiente.

**Texto presentado al deportista**

```
23 NOV AL 20 DIC · 4 SEMANAS
Subir el segundo umbral sin perder volumen

0 de 2 objetivos alcanzados. Cada uno se valora por separado con su evidencia.

85 min
carrera más larga al inicio
88 min
carrera más larga al final
Qué te llevas

Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos.

Objetivos del bloque
Mejorar el ritmo en LT1
No hay dos mediciones comparables de LT1 en el bloque.
Sin evidencia suficiente
Tirada larga de 80 min cómoda
El criterio no tiene un indicador medible asociado: lo valora el entrenador.
Sin evidencia suficiente
Ver detalle
¿Y los umbrales?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
23 NOV AL 20 DIC · 4 SEMANAS
Subir el segundo umbral sin perder volumen

0 de 2 objetivos alcanzados. Cada uno se valora por separado con su evidencia.

85 min
carrera más larga al inicio
88 min
carrera más larga al final
Qué te llevas

Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos.

Objetivos del bloque
Mejorar el ritmo en LT1
No hay dos mediciones comparables de LT1 en el bloque.
Sin evidencia suficiente
Tirada larga de 80 min cómoda
El criterio no tiene un indicador medible asociado: lo valora el entrenador.
Sin evidencia suficiente
Ver detalle
Cómo fue el bloque
Semanas
4
Sesiones principales completas
1 de 5
¿Y los umbrales?

El balance del bloque usa solo las mediciones hechas dentro de sus fechas. El informe del mes recoge por separado las pruebas posteriores.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

## Iker Prueba · trail (datos insuficientes)

### Sesión

**Revisión del entrenador** (approved → published)

- **Estímulo:** previsto Resistencia en subida · observado Resistencia en subida · intensidad desconocida · confianza baja · coincide
- **Cumplimiento:** ejecucion desconocido · intensidad desconocido · dosis desconocido · instrucciones desconocido · objetivo desconocido → blanco (regla `sin_comprobar`, criterios estimulos-1.0.0, sin validar)
- **Evidencias:** Desnivel 53 m por km: el ritmo no sirve para juzgar la intensidad
- **Falta:** Valoración del esfuerzo (RPE); Ritmo ajustado por pendiente; LT1 medido para situar el rodaje
- **Hechos**
  - dato · Plan: Cuestas (plan)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
  - valoracion: El atleta todavía no ha valorado la sesión.
  - Pendiente de sensaciones
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
  - Sin referencia individual: valorar si conviene revisar pruebas previas o proponer un protocolo.

**Texto presentado al deportista**

```
22 DIC
Cuestas
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Aguantar subiendo. Subir de forma continua y controlada.

🏃
¿Qué hemos trabajado realmente?

Con tanto desnivel el ritmo no sirve para saber la intensidad. Nos fijamos en el esfuerzo que anotaste.

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Falta información para comprobarlo.

💡
¿Qué puedo aprender de este entrenamiento?

En subida, caminar a tiempo puede ser la forma más eficaz de avanzar.

PÍLDORA · 1 MIN
¿Por qué caminar en algunas subidas?

En subidas muy empinadas caminar rápido puede costar lo mismo o menos que correr.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
22 DIC
Cuestas
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Aguantar subiendo. Subir de forma continua y controlada.

🏃
¿Qué hemos trabajado realmente?

Con tanto desnivel el ritmo no sirve para saber la intensidad. Nos fijamos en el esfuerzo que anotaste.

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Falta información para comprobarlo.

💡
¿Qué puedo aprender de este entrenamiento?

En subida, caminar a tiempo puede ser la forma más eficaz de avanzar.

PÍLDORA · 1 MIN
¿Por qué caminar en algunas subidas?

En subidas muy empinadas caminar rápido puede costar lo mismo o menos que correr.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Por confirmar · 55 min.

55 min
de actividad
Sin valorar
esfuerzo
Lo previsto
Disciplina
Trail
Trabajo principal
8 × 90 s en cuesta, bajada trotando
Duración prevista
55 min
Esfuerzo previsto
7/10
Lo realizado

Sin detalle de series: el reloj no permite identificar las repeticiones.

Duración
55 min
Distancia
8.5 km
Desnivel
450 m
Pulso medio
150 ppm
Cumplimiento
¿Seguiste la instrucción vigente?
Por confirmar
¿Cuánto hiciste del bloque original?
Sin dato de dosis
¿Qué repeticiones se ajustaron al objetivo?
Sin rango comparable
¿Qué umbral trabajaste?

Trabajar la fuerza en subida era lo previsto. Nos falta una referencia individual medida para situar esta sesión respecto a tus umbrales.

Cómo te sentiste
Esfuerzo previsto
7/10
Esfuerzo registrado
Sin valorar
Qué cambió

Esta sesión servirá como referencia para las próximas equivalentes.

¿Para qué sirve aguantar subiendo?

Sostener subidas largas. Con semanas de trabajo parecido suele traer: resistencia específica en pendiente. Una sola sesión no lo consigue por sí misma.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Semana

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 1 de 2 sesiones · Fuerza 0 de 1 sesión · Específico de tu deporte 2 de 2 sesiones · Recuperación (medido) 65 min · Aeróbico (medido) 108 min · Tempo (medido) 32 min · Umbral (medido) 11 min
- **Hechos**
  - dato · Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar. (semana publicada)
- **Datos que faltan**
  - 2 sesión(es) por confirmar
- **Método**
  - Descarga: Semana de descarga: menos carga para asimilar el trabajo anterior.
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Texto presentado al deportista**

```
SEMANA DE DESCARGA
3 de 5 sesiones principales

Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar.

3 de 5
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Base y recuperación
50 min de sesión (no es tiempo en zona)
1 de 2 sesiones
Fuerza
0 de 1 sesión
Específico de tu deporte
2 h 46 min de sesión (no es tiempo en zona)
2 de 2 sesiones
Recuperación (medido)
65 min
Aeróbico (medido)
108 min
Tempo (medido)
32 min
Umbral (medido)
11 min

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 5 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Cuestas
Completada
55 min
Miércoles · Rodaje suave
Completada
50 min
Jueves · Fuerza en casa
Por confirmar
Por confirmar
Sábado · Trail largo
Completada
111 min
Domingo · Rodaje por pista
Por confirmar
Por confirmar
Tiempo total registrado
3 h 36 min
Ver detalle
¿Qué toca ahora?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
SEMANA DE DESCARGA
3 de 5 sesiones principales

Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar.

3 de 5
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Base y recuperación
50 min de sesión (no es tiempo en zona)
1 de 2 sesiones
Fuerza
0 de 1 sesión
Específico de tu deporte
2 h 46 min de sesión (no es tiempo en zona)
2 de 2 sesiones
Recuperación (medido)
65 min
Aeróbico (medido)
108 min
Tempo (medido)
32 min
Umbral (medido)
11 min

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 5 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Cuestas
Completada
55 min
Miércoles · Rodaje suave
Completada
50 min
Jueves · Fuerza en casa
Por confirmar
Por confirmar
Sábado · Trail largo
Completada
111 min
Domingo · Rodaje por pista
Por confirmar
Por confirmar
Tiempo total registrado
3 h 36 min
Ver detalle
Por deporte
Trail
31.2 km · 1670 m+ · carga 173 (3/3 con dato)
216 min
Lo que aprendimos

Sin señales que destacar esta semana.

¿Qué toca ahora?

La siguiente semana ya está publicada. La tienes en Semana.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Mes

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 2 de 5 sesiones · Fuerza 0 de 3 sesiones
- **Datos que faltan**
  - LT1: Sin ninguna medición registrada.
  - LT2: Sin ninguna medición registrada.
  - eficiencia: Sin rodajes válidos con pulso este mes.
- **Método**
  - Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.
  - La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.
  - Actividades del mes usadas: 0.
- **Qué revisar**
  - Sin evaluación nueva: valorar revisar pruebas previas, aprovechar un rodaje comparable o proponer un protocolo. No se programan tests máximos automáticamente.
  - Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.

**Texto presentado al deportista**

```
CARRERA · SIN NUEVA EVALUACIÓN
Todavía no hay una prueba de umbrales

Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo.

¿Qué hemos trabajado?
Base y recuperación
1 h 40 min de sesión (no es tiempo en zona)
2 de 5 sesiones
Fuerza
0 de 3 sesiones

Cada sesión se cuenta por lo que estaba previsto: todavía no hay análisis de estímulo de estas sesiones. Sin registro continuo no mostramos minutos en cada zona: la duración de una sesión no es tiempo en zona.

LT1 · primer umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

LT2 · segundo umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

Ver detalle
¿Cuánta confianza merece el cambio?
¿Qué significan LT1 y LT2?
Tu historial
DATO
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
Sin cierre publicado
dic 26
Sin medición

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
CARRERA · SIN NUEVA EVALUACIÓN
Todavía no hay una prueba de umbrales

Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo.

¿Qué hemos trabajado?
Base y recuperación
1 h 40 min de sesión (no es tiempo en zona)
2 de 5 sesiones
Fuerza
0 de 3 sesiones

Cada sesión se cuenta por lo que estaba previsto: todavía no hay análisis de estímulo de estas sesiones. Sin registro continuo no mostramos minutos en cada zona: la duración de una sesión no es tiempo en zona.

LT1 · primer umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

LT2 · segundo umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

Ver detalle
Qué sabemos y qué no

No hay dos mediciones comparables del mismo mes seguido. Todavía no hay medición de LT1. Todavía no hay medición de LT2.

¿Cuánta confianza merece el cambio?

Sin dos pruebas comparables no hay cambio que valorar. Los informes nunca cambian tus zonas por sí solos.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Tu historial
DATO
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
Sin cierre publicado
dic 26
Sin medición

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

## Nerea Ficticia · bici (FTP)

### Sesión

**Revisión del entrenador** (approved → published)

- **Estímulo:** previsto Resistencia aeróbica · observado Tempo · intensidad superior · confianza media · distinto
- **Cumplimiento:** ejecucion desconocido · intensidad no · dosis desconocido · instrucciones desconocido · objetivo no → rojo (regla `techo_superado`, criterios estimulos-1.0.0, sin validar)
- **Evidencias:** Potencia media de trabajo 196 W = 82 % de tu FTP (238 W, 18 dic). Rangos orientativos.
- **Falta:** Valoración del esfuerzo (RPE); LT1 medido para situar el rodaje
- **Hechos**
  - dato · Plan: Bici con cambios de ritmo (plan)
  - dato · Referencias vigentes el 24 dic (fecha realizada): FTP 238 W (Test de 20 minutos, 18 dic) (referencias)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
  - valoracion: El atleta todavía no ha valorado la sesión.
  - Pendiente de sensaciones
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
- **Referencias de umbral**
  - FTP 238 w · Test de 20 minutos · 2026-12-18

**Texto presentado al deportista**

```
24 DIC
Bici con cambios de ritmo
🔴
Objetivo no conseguido
🎯
¿Qué queríamos trabajar hoy?

Base en bici. Pedalear cómodo mucho tiempo.

🏃
¿Qué hemos trabajado realmente?

La potencia de trabajo fue el 82 % de tu FTP: por encima de la franja prevista.

✅
¿Hemos conseguido el objetivo?

Objetivo no conseguido. La sesión pedía ir suave y la intensidad fue mayor.

💡
¿Qué puedo aprender de este entrenamiento?

En los días suaves, ir más rápido no suma más: cambia el estímulo y añade fatiga.

PÍLDORA · 1 MIN
¿Por qué entrenamos despacio?

La mayor parte del entrenamiento se hace suave. Así sumas tiempo de trabajo sin acumular fatiga.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
24 DIC
Bici con cambios de ritmo
🔴
Objetivo no conseguido
🎯
¿Qué queríamos trabajar hoy?

Base en bici. Pedalear cómodo mucho tiempo.

🏃
¿Qué hemos trabajado realmente?

La potencia de trabajo fue el 82 % de tu FTP: por encima de la franja prevista.

✅
¿Hemos conseguido el objetivo?

Objetivo no conseguido. La sesión pedía ir suave y la intensidad fue mayor.

💡
¿Qué puedo aprender de este entrenamiento?

En los días suaves, ir más rápido no suma más: cambia el estímulo y añade fatiga.

PÍLDORA · 1 MIN
¿Por qué entrenamos despacio?

La mayor parte del entrenamiento se hace suave. Así sumas tiempo de trabajo sin acumular fatiga.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Por confirmar · 1 h.

1 h
de actividad
Sin valorar
esfuerzo
Lo previsto
Disciplina
Bici
Trabajo principal
60 min de rodillo o carretera en Z2
Duración prevista
60 min
Esfuerzo previsto
3-4/10
Lo realizado

Sin detalle de series: el reloj no permite identificar las repeticiones.

Duración
1 h
Distancia
27 km
Desnivel
600 m
Pulso medio
145 ppm
Cumplimiento
¿Seguiste la instrucción vigente?
Por confirmar
¿Cuánto hiciste del bloque original?
Sin dato de dosis
¿Qué repeticiones se ajustaron al objetivo?
Sin rango comparable
¿Qué umbral trabajaste?

Buscábamos lo que indica tu entrenador en la sesión. La potencia media de las series fue 42 W menos que tu FTP (238 W, 18 dic).

Cómo te sentiste
Esfuerzo previsto
3-4/10
Esfuerzo registrado
Sin valorar
Qué cambió

Esta sesión servirá como referencia para las próximas equivalentes.

¿Para qué sirve base en bici?

Base aeróbica en bici. Con semanas de trabajo parecido suele traer: base aeróbica. Una sola sesión no lo consigue por sí misma.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Semana

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 3 de 4 sesiones · Fuerza 0 de 1 sesión · Recuperación (medido) 83 min · Aeróbico (medido) 139 min · Tempo (medido) 42 min · Umbral (medido) 14 min · desviaciones: Jueves: Bici con cambios de ritmo buscaba base en bici y se pareció más a tempo en bici.
- **Hechos**
  - dato · Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar. (semana publicada)
- **Datos que faltan**
  - 2 sesión(es) por confirmar
- **Método**
  - Descarga: Semana de descarga: menos carga para asimilar el trabajo anterior.
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Texto presentado al deportista**

```
SEMANA DE DESCARGA
3 de 5 sesiones principales

Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar.

3 de 5
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Base y recuperación
4 h 37 min de sesión (no es tiempo en zona)
3 de 4 sesiones
Fuerza
0 de 1 sesión
Recuperación (medido)
83 min
Aeróbico (medido)
139 min
Tempo (medido)
42 min
Umbral (medido)
14 min
Diferencias con el plan

Jueves: Bici con cambios de ritmo buscaba base en bici y se pareció más a tempo en bici.

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 5 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Bici suave
Completada
75 min
Miércoles · Fuerza en casa
Por confirmar
Por confirmar
Jueves · Bici con cambios de ritmo
Completada
60 min
Sábado · Salida larga
Completada
142 min
Domingo · Rodillo suave
Por confirmar
Por confirmar
Tiempo total registrado
4 h 37 min
Ver detalle
¿Qué toca ahora?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
SEMANA DE DESCARGA
3 de 5 sesiones principales

Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar.

3 de 5
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Base y recuperación
4 h 37 min de sesión (no es tiempo en zona)
3 de 4 sesiones
Fuerza
0 de 1 sesión
Recuperación (medido)
83 min
Aeróbico (medido)
139 min
Tempo (medido)
42 min
Umbral (medido)
14 min
Diferencias con el plan

Jueves: Bici con cambios de ritmo buscaba base en bici y se pareció más a tempo en bici.

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 5 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Bici suave
Completada
75 min
Miércoles · Fuerza en casa
Por confirmar
Por confirmar
Jueves · Bici con cambios de ritmo
Completada
60 min
Sábado · Salida larga
Completada
142 min
Domingo · Rodillo suave
Por confirmar
Por confirmar
Tiempo total registrado
4 h 37 min
Ver detalle
Por deporte
Bici
124.7 km · 1800 m+ · carga 222 (3/3 con dato)
277 min
Lo que aprendimos

Sin señales que destacar esta semana.

¿Qué toca ahora?

La siguiente semana ya está publicada. La tienes en Semana.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Mes

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 6 de 10 sesiones · Recuperación (medido) 377 min · Aeróbico (medido) 628 min · Tempo (medido) 188 min · Umbral (medido) 63 min · desviaciones: Jueves: Bici con cambios de ritmo buscaba base en bici y se pareció más a tempo en bici.
- **Hechos**
  - dato · FTP 230 W (20 nov) → 238 W (18 dic) (Potenciómetro (ficticio))
- **Datos que faltan**
  - LT1: Sin ninguna medición registrada.
  - LT2: Sin ninguna medición registrada.
  - eficiencia: Sin rodajes válidos con pulso este mes.
- **Método**
  - Cada indicador se compara solo con el mismo método, protocolo y versión. La revisión de 28 días de M03 es independiente del mes natural.
  - La eficiencia y la estimación del modelo son series propias: no sustituyen a LT1/LT2.
  - Actividades del mes usadas: 14.
- **Qué revisar**
  - Los informes no actualizan zonas ni referencias: cualquier cambio lo decide el entrenador aparte.

**Texto presentado al deportista**

```
BICI · EVALUACIÓN DE TEST DE 20 MINUTOS
Más potencia en FTP

Comparamos las pruebas del 20 nov y del 18 dic, realizadas con el mismo protocolo. Todavía no hay medición de LT1. Todavía no hay medición de LT2.

+8 W
más en FTP
¿Qué hemos trabajado?
Base y recuperación
9 h 16 min de sesión (no es tiempo en zona)
6 de 10 sesiones
Recuperación (medido)
377 min
Aeróbico (medido)
628 min
Tempo (medido)
188 min
Umbral (medido)
63 min
Diferencias con el plan

Jueves: Bici con cambios de ritmo buscaba base en bici y se pareció más a tempo en bici.

El estímulo probable está analizado en 1 de 10 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

FTP · potencia umbral funcional
230 → 238 W
162 → 163 ppm

En la segunda prueba alcanzaste FTP con más potencia con un pulso parecido.

LT1 · primer umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

LT2 · segundo umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

Ver detalle
¿Cuánta confianza merece el cambio?
¿Qué significan LT1 y LT2?
Tu historial
DATO
FTP
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
Sin cierre publicado
dic 26
Sin medición

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
BICI · EVALUACIÓN DE TEST DE 20 MINUTOS
Más potencia en FTP

Comparamos las pruebas del 20 nov y del 18 dic, realizadas con el mismo protocolo. Todavía no hay medición de LT1. Todavía no hay medición de LT2.

+8 W
más en FTP
¿Qué hemos trabajado?
Base y recuperación
9 h 16 min de sesión (no es tiempo en zona)
6 de 10 sesiones
Recuperación (medido)
377 min
Aeróbico (medido)
628 min
Tempo (medido)
188 min
Umbral (medido)
63 min
Diferencias con el plan

Jueves: Bici con cambios de ritmo buscaba base en bici y se pareció más a tempo en bici.

El estímulo probable está analizado en 1 de 10 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

FTP · potencia umbral funcional
230 → 238 W
162 → 163 ppm

En la segunda prueba alcanzaste FTP con más potencia con un pulso parecido.

LT1 · primer umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

LT2 · segundo umbral de lactato
—
Sin dato

Todavía no hay ninguna medición de este indicador.

Ver detalle
Qué sabemos y qué no

Hay dos mediciones comparables de FTP. Todavía no hay medición de LT1. Todavía no hay medición de LT2.

¿Cuánta confianza merece el cambio?

Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador.

¿Qué significan LT1 y LT2?

Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

Tu historial
DATO
FTP
LT1
LT2
Ritmo a pulso fijo
Umbral estimado (modelo)
3 meses
6 meses
12 meses

Pruebas de umbral: solo se unen las hechas con el mismo método y protocolo.

jul 26
Sin cierre publicado
ago 26
Sin cierre publicado
sept 26
Sin cierre publicado
oct 26
Sin cierre publicado
nov 26
Sin cierre publicado
dic 26
Sin medición

Solo aparecen los meses que tu entrenador ha publicado. Un mes sin dato queda en blanco: no se rellena.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

## Laura Simulada · fuerza dirigida

### Sesión

**Revisión del entrenador** (approved → published)

- **Estímulo:** previsto Fuerza general · observado Fuerza general · intensidad superior · confianza baja · coincide
- **Cumplimiento:** ejecucion ok · intensidad no · dosis desconocido · instrucciones ok · objetivo desconocido → blanco (regla `solo_esfuerzo_percibido`, criterios estimulos-1.0.0, sin validar)
- **Evidencias:** Esfuerzo percibido 7/10 (previsto hasta 6); Sesión de fuerza: el pulso no se usa para identificar el estímulo
- **Hechos**
  - dato · Plan: Clase de fuerza (plan)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.

**Texto presentado al deportista**

```
21 DIC
Clase de fuerza
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Fuerza general. Ejercicios básicos para ser más fuerte y resistente.

🏃
¿Qué hemos trabajado realmente?

Hiciste la sesión de fuerza. En fuerza el pulso alto es normal y no indica el estímulo: lo definen el ejercicio, la carga y la técnica.

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Solo tenemos tu sensación de esfuerzo: no basta para decidirlo.

💡
¿Qué puedo aprender de este entrenamiento?

Más intenso no es mejor: cada sesión busca un estímulo concreto.

PÍLDORA · 1 MIN
¿Por qué fuerza si quiero correr más rápido?

La fuerza ayuda a aguantar la carga del entrenamiento y a correr mejor.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
21 DIC
Clase de fuerza
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Fuerza general. Ejercicios básicos para ser más fuerte y resistente.

🏃
¿Qué hemos trabajado realmente?

Hiciste la sesión de fuerza. En fuerza el pulso alto es normal y no indica el estímulo: lo definen el ejercicio, la carga y la técnica.

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Solo tenemos tu sensación de esfuerzo: no basta para decidirlo.

💡
¿Qué puedo aprender de este entrenamiento?

Más intenso no es mejor: cada sesión busca un estímulo concreto.

PÍLDORA · 1 MIN
¿Por qué fuerza si quiero correr más rápido?

La fuerza ayuda a aguantar la carga del entrenamiento y a correr mejor.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Sesión de fuerza completada con exigencia de piernas 4/5.

55 min
de actividad
7/10
esfuerzo
Lo previsto
Disciplina
Fuerza
Trabajo principal
Clase dirigida en el gimnasio
Duración prevista
55 min
Esfuerzo previsto
5-6/10
Lo realizado

Sin detalle de series: el reloj no permite identificar las repeticiones.

Duración
55 min
Pulso medio
118 ppm
Cumplimiento
¿Seguiste la instrucción vigente?
Sí
¿Cuánto hiciste del bloque original?
Sin dato de dosis
¿Qué repeticiones se ajustaron al objetivo?
Sin rango comparable
Qué se trabajó

En fuerza no se asigna un umbral por el pulso del circuito.

Cómo te sentiste
Esfuerzo previsto
5-6/10
Esfuerzo registrado
7/10
Exigencia de piernas
4/5
Sensaciones
Normal
Qué cambió

Esta sesión servirá como referencia para las próximas equivalentes.

¿Para qué sirve fuerza general?

Base de fuerza para entrenar y prevenir lesiones. Con semanas de trabajo parecido suele traer: más fuerza; mejor tolerancia a la carga. Una sola sesión no lo consigue por sí misma.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Semana

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Base y recuperación 2 de 3 sesiones · Fuerza 3 de 3 sesiones · Recuperación (medido) 75 min · Aeróbico (medido) 125 min · Tempo (medido) 38 min · Umbral (medido) 13 min · desviaciones: Lunes: Clase de fuerza fue más intensa de lo previsto.
- **Hechos**
  - dato · Has completado 5 de 5 sesiones previstas. Tenías también 1 opcional. (semana publicada)
- **Método**
  - Descarga: Semana de descarga: 250 min frente a 55 la semana anterior (-355 % menos). Bajar la carga a propósito ayuda a asimilar el trabajo, no es perder forma.
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 5/5.

**Texto presentado al deportista**

```
SEMANA DE DESCARGA
Cumpliste el objetivo semanal

Has completado 5 de 5 sesiones previstas. Tenías también 1 opcional.

5 de 5
principales
0 de 1
opcionales
¿Qué hemos trabajado?
Base y recuperación
1 h 25 min de sesión (no es tiempo en zona)
2 de 3 sesiones
Fuerza
2 h 45 min de sesión (no es tiempo en zona)
3 de 3 sesiones
Recuperación (medido)
75 min
Aeróbico (medido)
125 min
Tempo (medido)
38 min
Umbral (medido)
13 min
Diferencias con el plan

Lunes: Clase de fuerza fue más intensa de lo previsto.

Semana de descarga: 250 min frente a 55 la semana anterior (-355 % menos). Bajar la carga a propósito ayuda a asimilar el trabajo, no es perder forma. El estímulo probable está analizado en 1 de 6 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Lunes · Clase de fuerza
Completada · Exigencia de piernas 4/5
55 min
Martes · Rodaje suave
Completada
40 min
Miércoles · Clase de fuerza
Completada
55 min
Jueves · Rodaje suave
Completada
45 min
Viernes · Clase de fuerza
Completada
55 min
Sábado · Rodaje suave
Opcional sin hacer · Opcional
Opcional sin hacer
Tiempo total registrado
4 h 10 min
Ver detalle
¿Qué toca ahora?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
SEMANA DE DESCARGA
Cumpliste el objetivo semanal

Has completado 5 de 5 sesiones previstas. Tenías también 1 opcional.

5 de 5
principales
0 de 1
opcionales
¿Qué hemos trabajado?
Base y recuperación
1 h 25 min de sesión (no es tiempo en zona)
2 de 3 sesiones
Fuerza
2 h 45 min de sesión (no es tiempo en zona)
3 de 3 sesiones
Recuperación (medido)
75 min
Aeróbico (medido)
125 min
Tempo (medido)
38 min
Umbral (medido)
13 min
Diferencias con el plan

Lunes: Clase de fuerza fue más intensa de lo previsto.

Semana de descarga: 250 min frente a 55 la semana anterior (-355 % menos). Bajar la carga a propósito ayuda a asimilar el trabajo, no es perder forma. El estímulo probable está analizado en 1 de 6 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Lunes · Clase de fuerza
Completada · Exigencia de piernas 4/5
55 min
Martes · Rodaje suave
Completada
40 min
Miércoles · Clase de fuerza
Completada
55 min
Jueves · Rodaje suave
Completada
45 min
Viernes · Clase de fuerza
Completada
55 min
Sábado · Rodaje suave
Opcional sin hacer · Opcional
Opcional sin hacer
Tiempo total registrado
4 h 10 min
Ver detalle
Por deporte
Fuerza
carga 132 (3/3 con dato)
165 min
Carrera
14.3 km · 60 m+ · carga 68 (2/2 con dato)
85 min
Lo que aprendimos

El lunes y el martes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión.

¿Qué toca ahora?

La siguiente semana ya está publicada. La tienes en Semana.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

## Jon Inventado · fútbol juvenil (menor)

### Sesión

**Revisión del entrenador** (approved → published)

- **Estímulo:** previsto Resistencia intermitente · observado Resistencia intermitente · intensidad superior · confianza baja · coincide
- **Cumplimiento:** ejecucion ok · intensidad no · dosis desconocido · instrucciones ok · objetivo desconocido → blanco (regla `solo_esfuerzo_percibido`, criterios estimulos-1.0.0, sin validar)
- **Evidencias:** Esfuerzo percibido 8/10 (previsto hasta 7); Esfuerzos intermitentes: carga por minutos × RPE, sin umbrales de carrera
- **Hechos**
  - dato · Plan: Partido (plan)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
- **Método**
  - Deportista menor: no se aplican referencias de adultos.
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Criterios de estímulo y de estado pendientes de validación deportiva (docs/INFORMES_ESTIMULOS.md).
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.

**Texto presentado al deportista**

```
26 DIC
Partido
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Aguantar el partido. Esfuerzos cortos repetidos con pausas.

🏃
¿Qué hemos trabajado realmente?

Hiciste la sesión con esfuerzos intermitentes. Aquí no usamos umbrales de carrera: contamos los minutos y cómo lo notaste.

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Solo tenemos tu sensación de esfuerzo: no basta para decidirlo.

💡
¿Qué puedo aprender de este entrenamiento?

Más intenso no es mejor: cada sesión busca un estímulo concreto.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
26 DIC
Partido
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Aguantar el partido. Esfuerzos cortos repetidos con pausas.

🏃
¿Qué hemos trabajado realmente?

Hiciste la sesión con esfuerzos intermitentes. Aquí no usamos umbrales de carrera: contamos los minutos y cómo lo notaste.

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Solo tenemos tu sensación de esfuerzo: no basta para decidirlo.

💡
¿Qué puedo aprender de este entrenamiento?

Más intenso no es mejor: cada sesión busca un estímulo concreto.

Ver detalles técnicos

Completada · 1 h 20 min.

1 h 20 min
de actividad
8/10
esfuerzo
Lo previsto
Disciplina
Fútbol
Trabajo principal
Entrenamiento con el equipo
Duración prevista
90 min
Esfuerzo previsto
6-7/10
Lo realizado

Sin detalle de series: el reloj no permite identificar las repeticiones.

Duración
1 h 20 min
Pulso medio
160 ppm
Cumplimiento
¿Seguiste la instrucción vigente?
Sí
¿Cuánto hiciste del bloque original?
Sin dato de dosis
¿Qué repeticiones se ajustaron al objetivo?
Sin rango comparable
Qué se trabajó

En fútbol se usan la carga del club y los esfuerzos intermitentes, no umbrales de carrera.

Cómo te sentiste
Esfuerzo previsto
6-7/10
Esfuerzo registrado
8/10
Sensaciones
Bien
Qué cambió

Esta sesión servirá como referencia para las próximas equivalentes.

¿Para qué sirve aguantar el partido?

Aguantar el ritmo del juego. Con semanas de trabajo parecido suele traer: capacidad aeróbica intermitente. Una sola sesión no lo consigue por sí misma.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

</details>

### Semana

**Revisión del entrenador** (approved → published)

- **¿Qué hemos trabajado?:** Fuerza 0 de 1 sesión · Específico de tu deporte 3 de 3 sesiones · Recuperación (medido) 78 min · Aeróbico (medido) 130 min · Tempo (medido) 39 min · Umbral (medido) 13 min · desviaciones: Sábado: Partido fue más intensa de lo previsto.
- **Hechos**
  - dato · Has completado 3 de 4 sesiones previstas. Una sesión queda por confirmar. (semana publicada)
- **Datos que faltan**
  - 1 sesión(es) por confirmar
- **Método**
  - Descarga: Semana de descarga: menos carga para asimilar el trabajo anterior.
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Texto presentado al deportista**

```
SEMANA DE DESCARGA
3 de 4 sesiones principales

Has completado 3 de 4 sesiones previstas. Una sesión queda por confirmar.

3 de 4
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Fuerza
0 de 1 sesión
Específico de tu deporte
4 h 20 min de sesión (no es tiempo en zona)
3 de 3 sesiones
Recuperación (medido)
78 min
Aeróbico (medido)
130 min
Tempo (medido)
39 min
Umbral (medido)
13 min
Diferencias con el plan

Sábado: Partido fue más intensa de lo previsto.

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 4 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Entrenamiento de equipo
Completada
90 min
Miércoles · Fuerza en casa
Por confirmar
Por confirmar
Jueves · Entrenamiento de equipo
Completada
90 min
Sábado · Partido
Completada
80 min
Tiempo total registrado
4 h 20 min
Ver detalle
¿Qué toca ahora?

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

<details><summary>Con los detalles técnicos desplegados</summary>

```
SEMANA DE DESCARGA
3 de 4 sesiones principales

Has completado 3 de 4 sesiones previstas. Una sesión queda por confirmar.

3 de 4
principales
0 de 0
opcionales
¿Qué hemos trabajado?
Fuerza
0 de 1 sesión
Específico de tu deporte
4 h 20 min de sesión (no es tiempo en zona)
3 de 3 sesiones
Recuperación (medido)
78 min
Aeróbico (medido)
130 min
Tempo (medido)
39 min
Umbral (medido)
13 min
Diferencias con el plan

Sábado: Partido fue más intensa de lo previsto.

Semana de descarga: menos carga para asimilar el trabajo anterior. El estímulo probable está analizado en 1 de 4 sesiones; el resto se cuenta por lo que estaba previsto. El tiempo medido por zonas viene del registro continuo del reloj.

PÍLDORA · 1 MIN
¿Por qué semanas de descarga?

Una semana con menos carga ayuda a que el cuerpo asimile lo entrenado.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Qué hiciste
Martes · Entrenamiento de equipo
Completada
90 min
Miércoles · Fuerza en casa
Por confirmar
Por confirmar
Jueves · Entrenamiento de equipo
Completada
90 min
Sábado · Partido
Completada
80 min
Tiempo total registrado
4 h 20 min
Ver detalle
Por deporte
Fútbol
carga 240 (3/3 con dato)
260 min
Lo que aprendimos

El sábado valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión.

¿Qué toca ahora?

La siguiente semana ya está publicada. La tienes en Semana.

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Este informe no cambia tu plan ni tus zonas.
```

</details>

## Estados del objetivo (escenarios ficticios)

Texto presentado en la app para cada estado (capturas `estado-*-360/390/412.png`).

### 🟢 Objetivo conseguido

```
10 DIC
Bloques en LT1
🟢
Objetivo conseguido
🎯
¿Qué queríamos trabajar hoy?

Tu primer umbral. Un ritmo controlado, en el límite de lo cómodo.

🏃
¿Qué hemos trabajado realmente?

Las tres series quedaron dentro de la intensidad prevista.

✅
¿Hemos conseguido el objetivo?

Objetivo conseguido. Hiciste todo el trabajo en la intensidad buscada.

💡
¿Qué puedo aprender de este entrenamiento?

Repetir sesiones así, semana tras semana, es lo que produce la mejora. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.

PÍLDORA · 1 MIN
¿Qué es el LT1?

El LT1 es el punto en el que tu esfuerzo deja de ser del todo cómodo. Por debajo puedes correr mucho tiempo y hablar con facilidad.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

### 🟠 Objetivo parcialmente conseguido

```
11 DIC
Series LT2
🟠
Objetivo parcialmente conseguido
🎯
¿Qué queríamos trabajar hoy?

Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.

🏃
¿Qué hemos trabajado realmente?

Dos de tres series quedaron dentro de la intensidad prevista; la 3.ª fue más rápida.

✅
¿Hemos conseguido el objetivo?

Objetivo parcialmente conseguido. Parte del trabajo quedó en la intensidad buscada.

💡
¿Qué puedo aprender de este entrenamiento?

Regular el ritmo desde la primera serie ayuda a que todas queden dentro de lo previsto. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.

PÍLDORA · 1 MIN
¿Qué es el LT2?

El LT2 es el ritmo más alto que puedes sostener un buen rato sin que el esfuerzo se dispare.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

### 🔴 Objetivo no conseguido

```
12 DIC
Series VO2máx 6 x 3 min
🔴
Objetivo no conseguido
🎯
¿Qué queríamos trabajar hoy?

Tu motor aeróbico. Series duras de pocos minutos muy cerca de tu máximo aeróbico.

🏃
¿Qué hemos trabajado realmente?

Dos de tres series quedaron dentro de la intensidad prevista; la 3.ª fue más lenta. Hiciste tres de seis series y el ritmo fue cayendo serie a serie.

✅
¿Hemos conseguido el objetivo?

Objetivo no conseguido. Solo una parte pequeña del trabajo previsto quedó en la intensidad buscada.

💡
¿Qué puedo aprender de este entrenamiento?

Empezar un poco más controlado ayuda a mantener el ritmo hasta la última serie. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.

PÍLDORA · 1 MIN
¿Por qué no hacer todas las series al máximo?

Cada serie tiene un ritmo previsto. Ir más rápido no es entrenar mejor: cambia lo que trabajas.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

### 🔵 Adaptación o interrupción correcta

```
13 DIC
Series LT2
🔵
Adaptación o interrupción correcta
🎯
¿Qué queríamos trabajar hoy?

Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.

🏃
¿Qué hemos trabajado realmente?

Hiciste una de tres series y paraste. La serie que hiciste quedó dentro de la intensidad prevista.

✅
¿Hemos conseguido el objetivo?

Adaptación o interrupción correcta. Parar era lo indicado. No hay que recuperar lo que faltó.

💡
¿Qué puedo aprender de este entrenamiento?

Saber parar a tiempo también es entrenar bien.

PÍLDORA · 1 MIN
¿Por qué es importante saber parar?

Si aparece una señal de alarma, parar es lo correcto y no hay que recuperar lo que falta.

Ver en Aprender

Opcional: no cuenta para tu cumplimiento.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```

### ⚪ Información insuficiente

```
14 DIC
Series LT2
⚪
Información insuficiente
🎯
¿Qué queríamos trabajar hoy?

Tu segundo umbral. El ritmo más alto que puedes sostener un tiempo sin que el esfuerzo se dispare.

🏃
¿Qué hemos trabajado realmente?

No tenemos datos suficientes para saber qué intensidad trabajaste (falta: ritmo comparable por serie y una referencia individual válida (LT2)).

✅
¿Hemos conseguido el objetivo?

Información insuficiente. Sin datos de intensidad no podemos comprobarlo.

💡
¿Qué puedo aprender de este entrenamiento?

Cuantos más datos registres (reloj, esfuerzo y sensaciones), mejor podremos leer tus sesiones. Una sesión da un estímulo; la mejora se comprueba con el tiempo, en tus informes mensuales.

Ver detalles técnicos

Preparado con datos de RunFlow y revisado por tu entrenador · publicado el 2 ene. Una sola sesión da un estímulo, no cambia tus umbrales. Este informe no cambia tu plan ni tus zonas.
```
