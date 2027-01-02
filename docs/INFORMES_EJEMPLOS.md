# Informes de entrenamiento · seis ejemplos completos (perfiles ficticios)

Generados por scripts/e2e-informes.cjs con el servidor en modo demostración (fecha de referencia 2 ene 2027). Cada informe se preparó, se aprobó y se publicó como lo haría el entrenador. Nombres, cifras y pruebas son inventados. Capturas en docs/capturas/informes/.

Casos pedidos: plan B (Aitor), umbrales medidos comparables (Marta), datos insuficientes (Iker).

## Aitor Demo · principiante (plan B)

### Sesión

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Plan: Caminar y correr (plan)
- **Datos que faltan**
  - actividad: No hay actividad del reloj; se usa lo declarado por el atleta.
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
  - Sin referencia individual: valorar si conviene revisar pruebas previas o proponer un protocolo.

**Lo que ve el deportista**

> Caminar y correr · Seguiste la alternativa autorizada e hiciste el 83 % del bloque original. · ¿En qué momento empezó a costarte más? Esa pista ayudará a interpretar la sesión con tu entrenador. · 25 min · de actividad · 5/10 · esfuerzo · Lo previsto · Disciplina · Carrera · Para qué · Sumar minutos corriendo sin acabar cansado. · Trabajo principal · 6 × (2 min corriendo suave + 1 min andando) · Duración prevista · 28 min · Esfuerzo previsto · 3-4/10 · Alternativas autorizadas · Plan B, Plan C · Lo realizado · Sin detalle del reloj. Declarado por ti: 25 min. · Cumplimiento · ¿Seguiste la instrucción vigente? · Sí · Con la alternativa autorizada. · ¿Cuánto hiciste del bloque original? · 83 % del bloque original · ¿Qué repeticiones se ajustaron al objetivo? · Sin rango comparable · ¿Qué umbral trabajaste? · Lo que indica tu entrenador en la sesión era lo previsto. Nos falta una referencia individual medida para situar esta sesión respecto a tus umbrales. · Cómo te sentiste · Esfuerzo previsto · 3-4/10 · Esfuerzo registrado · 5/10 · Exigencia de piernas · 3/5 · Sensaciones

### Semana

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Has completado 3 de 5 sesiones previstas. Una con plan alternativo autorizado: instrucción cumplida (83 % del bloque). Tenías también 1 opcional. Una sesión queda por confirmar. (semana publicada)
- **Datos que faltan**
  - 1 sesión(es) por confirmar
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Lo que ve el deportista**

> 3 de 5 sesiones principales · Has completado 3 de 5 sesiones previstas. Una con plan alternativo autorizado: instrucción cumplida (83 % del bloque). Tenías también 1 opcional. Una sesión queda por confirmar. · El viernes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · 3 de 5 · principales · 0 de 1 · opcionales · Qué hiciste · Martes · Caminar y correr · 37 min · Completada · Miércoles · Fuerza en casa · Por confirmar · Por confirmar · Jueves · Caminar y correr · 37 min · Completada · Viernes · Caminar y correr · 25 min · Adaptada · Exigencia de piernas 3/5 · Sábado · Paseo opcional · Opcional sin hacer · Opcional sin hacer · Opcional · Domingo · Caminar y correr · 37 min · Completada · Tiempo total registrado · 1 h 50 min · Por deporte · Carrera · 110 min · 13.4 km · 30 m+ · carga 87 (3/3 con dato) · Lo que aprendimos · El viernes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · ¿Qué toca ahora? · La siguiente semana ya está publicada. La tienes en Semana.

### Mes

**Revisión del entrenador** (estados: approved → published)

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

**Lo que ve el deportista**

> Carrera · Sin nueva evaluación · Todavía no hay una prueba de umbrales · Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo. · Qué sabemos y qué no · No hay dos mediciones comparables de tus umbrales este mes. Sin nueva evaluación de LT1 ni LT2. · LT1 · primer umbral de lactato · Todavía no hay ninguna medición de este indicador. · — · Sin dato · LT2 · segundo umbral de lactato · Todavía no hay ninguna medición de este indicador. · — · Sin dato · Ritmo a 140 ppm · Comparación de rodajes similares de noviembre y diciembre. Es una señal favorable de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral. · 8:36 · 8:02/km · 34 s/km más rápido · ¿Y el ritmo umbral estimado? · El modelo de carrera pasó de 7:16 a 6:44 min/km en los dos cierres mensuales. Esa diferencia de 32 s/km es una estimación de rendimiento. Se guarda aparte de las mediciones de lactato. Las dos ventanas se solapan y comparten 4 sesiones: no son dos pruebas independientes. · ¿Cuánta confianza merece el cambio? · Sin dos pruebas comparables no hay cambio que valorar. Los informes nunca cambian tus zonas por sí solos. · ¿Qué significan LT1 y LT2? · Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

### Mesociclo

**Revisión del entrenador** (estados: approved → published)

- **Método**
  - No se premia el aumento de carga por sí solo. Cada criterio se califica con su evidencia o queda sin evidencia suficiente.

**Lo que ve el deportista**

> 23 nov al 20 dic · 4 semanas · Más tiempo a ritmo cómodo · 0 de 2 objetivos alcanzados. Cada uno se valora por separado con su evidencia. · Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos. · 32 min · carrera más larga al inicio · 36 min · carrera más larga al final · Objetivos del bloque · Rodaje cómodo de 30 min seguidos · Sin evidencia suficiente · El criterio no tiene un indicador medible asociado: lo valora el entrenador. · Fuerza en casa todas las semanas · Sin evidencia suficiente · El criterio no tiene un indicador medible asociado: lo valora el entrenador. · Cómo fue el bloque · Semanas · 4 · Sesiones principales completas · 0 de 5 · ¿Y los umbrales? · El balance del bloque usa solo las mediciones hechas dentro de sus fechas. El informe del mes recoge por separado las pruebas posteriores.

### Temporada

**Revisión del entrenador** (estados: approved → published)

- **Método**
  - Vista para compartir solo con acción explícita del atleta; excluye ubicaciones, notas y datos sensibles.

**Lo que ve el deportista**

> Octubre a diciembre · 2026 · De alternar a correr seguido · Del 19 oct 2026 al 27 dic 2026. · Los aprendizajes de la temporada los cierra tu entrenador contigo. · 27 min · seguidos al inicio · 37 min · seguidos al final · Tus hitos · Octubre 2026 · Carrera más larga: 27 min · Noviembre 2026 · Carrera más larga: 32 min · Diciembre 2026 · Carrera más larga: 37 min · Por disciplina · Carrera · 16 h · Objetivos · Principal · Carrera popular 5K · Sin evidencia suficiente · Qué te llevas · Los aprendizajes de la temporada los cierra tu entrenador contigo.

## Marta Ejemplo · asfalto (umbrales medidos comparables)

### Sesión

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Plan: Tres series de 8 minutos (plan)
  - dato · 3 repeticiones reales; 24 min de trabajo (intervals_summary)
  - dato · Rango previsto 4:14–4:18/km (plan)
  - inferencia · Referencias vigentes el 15 dic: LT1 5:06/km (Lactato en sangre, 27 nov); LT2 4:16/km (Lactato en sangre, 27 nov) (referencias)
- **Método**
  - Bloques: intervals_summary; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
- **Referencias de umbral**
  - LT1 5:06/km · Lactato en sangre · Escalonado 1 km · P1 · 2026-11-27
  - LT2 4:16/km · Lactato en sangre · Escalonado 1 km · P1 · 2026-11-27

**Lo que ve el deportista**

> Tres series de 8 minutos · Completaste las tres repeticiones. Las dos primeras quedaron dentro del ritmo previsto. En la última corriste 2 s/km más rápido que el límite marcado. · ¿En qué momento empezó a costarte más? Esa pista ayudará a interpretar la sesión con tu entrenador. · 24 min · de trabajo · 24 min previstos · 2 de 3 · en el rango · Lo previsto · Disciplina · Carrera · Para qué · Sostener un esfuerzo cerca del segundo umbral (LT2). · Trabajo principal · 3 × 8 min a ritmo umbral con 2 min de trote · Duración prevista · 50 min · Esfuerzo previsto · 6-7/10 · Lo realizado · Series leídas del resumen del reloj. · 4:14 a 4:18 min/km · 4:18/km · 8 min · 156 ppm · 4:15/km · 8 min · 158 ppm · 4:12/km · 8 min · 161 ppm · Cumplimiento · ¿Seguiste la instrucción vigente? · Sí · ¿Cuánto hiciste del bloque original? · 100 % del bloque original · ¿Qué repeticiones se ajustaron al objetivo? · 2 de 3 en el rango previsto · Una serie fuera de ritmo también cuenta como realizada. · ¿Qué umbral trabajaste? · Buscábamos trabajar cerca de tu segundo umbral. El ritmo de las series es compatible con ese objetivo. Tu referencia LT2 del 27 nov era 4:16/km.

### Semana

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Has completado 4 de 5 sesiones previstas. Una sesión queda por confirmar. (semana publicada)
- **Datos que faltan**
  - 1 sesión(es) por confirmar
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 4/4.

**Lo que ve el deportista**

> 4 de 5 sesiones principales · Has completado 4 de 5 sesiones previstas. Una sesión queda por confirmar. · El martes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · 4 de 5 · principales · 0 de 0 · opcionales · Qué hiciste · Martes · Tres series de 8 minutos · 50 min · Completada · Exigencia de piernas 3/5 · Miércoles · Rodaje suave · 50 min · Completada · Jueves · Rodaje + técnica · 45 min · Completada · Sábado · Tirada larga · 88 min · Completada · Domingo · Regenerativo · Por confirmar · Por confirmar · Tiempo total registrado · 3 h 53 min · Por deporte · Carrera · 233 min · 46.8 km · 160 m+ · carga 218 (4/4 con dato) · Lo que aprendimos · El martes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · ¿Qué toca ahora? · La siguiente semana ya está publicada. La tienes en Semana.

### Mes

**Revisión del entrenador** (estados: approved → published)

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

**Lo que ve el deportista**

> Carrera · Evaluación de lactato en sangre · Más rápido en ambos umbrales · Comparamos las pruebas del 27 nov y del 28 dic, realizadas con el mismo protocolo. · 7 s/km · más rápido en LT1 · 4 s/km · más rápido en LT2 · Qué sabemos y qué no · Hay dos mediciones comparables de LT1 y LT2. · LT1 · primer umbral de lactato · En la segunda prueba alcanzaste LT1 a un ritmo más rápido con un pulso parecido. · 5:06 · 4:59/km · 138 → 139 ppm · LT2 · segundo umbral de lactato · En la segunda prueba alcanzaste LT2 a un ritmo más rápido. El pulso en ese punto fue el mismo. · 4:16 · 4:12/km · 158 → 158 ppm · Ritmo a 140 ppm · Comparación de rodajes similares de noviembre y diciembre. No muestra una mejora de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral. · 5:00 · 5:00/km · Sin cambio · ¿Y el ritmo umbral estimado? · El modelo de carrera se mantuvo en 4:04 min/km en los dos cierres mensuales. Es una estimación de rendimiento. Se guarda aparte de las mediciones de lactato. Las dos ventanas se solapan y comparten 5 sesiones: no son dos pruebas independientes. · ¿Cuánta confianza merece el cambio? · Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador. · ¿Qué significan LT1 y LT2? · Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

### Mesociclo

**Revisión del entrenador** (estados: approved → published)

- **Método**
  - No se premia el aumento de carga por sí solo. Cada criterio se califica con su evidencia o queda sin evidencia suficiente.

**Lo que ve el deportista**

> 23 nov al 20 dic · 4 semanas · Subir el segundo umbral sin perder volumen · 0 de 2 objetivos alcanzados. Cada uno se valora por separado con su evidencia. · Algunos objetivos necesitan una medición para valorarse. Tu entrenador decidirá cómo comprobarlos. · 85 min · carrera más larga al inicio · 88 min · carrera más larga al final · Objetivos del bloque · Mejorar el ritmo en LT1 · Sin evidencia suficiente · No hay dos mediciones comparables de LT1 en el bloque. · Tirada larga de 80 min cómoda · Sin evidencia suficiente · El criterio no tiene un indicador medible asociado: lo valora el entrenador. · Cómo fue el bloque · Semanas · 4 · Sesiones principales completas · 1 de 5 · ¿Y los umbrales? · El balance del bloque usa solo las mediciones hechas dentro de sus fechas. El informe del mes recoge por separado las pruebas posteriores.

## Iker Prueba · trail (datos insuficientes)

### Sesión

**Revisión del entrenador** (estados: approved → published)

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
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
  - Sin referencia individual: valorar si conviene revisar pruebas previas o proponer un protocolo.

**Lo que ve el deportista**

> Cuestas · Por confirmar · 55 min. · Cuando valores la sesión, el informe incluirá cómo respondiste. · 55 min · de actividad · Sin valorar · esfuerzo · Lo previsto · Disciplina · Trail · Trabajo principal · 8 × 90 s en cuesta, bajada trotando · Duración prevista · 55 min · Esfuerzo previsto · 7/10 · Lo realizado · Sin detalle de series: el reloj no permite identificar las repeticiones. · Duración · 55 min · Distancia · 8.5 km · Desnivel · 450 m · Pulso medio · 150 ppm · Cumplimiento · ¿Seguiste la instrucción vigente? · Por confirmar · ¿Cuánto hiciste del bloque original? · Sin dato de dosis · ¿Qué repeticiones se ajustaron al objetivo? · Sin rango comparable · ¿Qué umbral trabajaste? · Trabajar la fuerza en subida era lo previsto. Nos falta una referencia individual medida para situar esta sesión respecto a tus umbrales. · Cómo te sentiste · Esfuerzo previsto · 7/10 · Esfuerzo registrado · Sin valorar

### Semana

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar. (semana publicada)
- **Datos que faltan**
  - 2 sesión(es) por confirmar
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Lo que ve el deportista**

> 3 de 5 sesiones principales · Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar. · Sin señales que destacar esta semana. · 3 de 5 · principales · 0 de 0 · opcionales · Qué hiciste · Martes · Cuestas · 55 min · Completada · Miércoles · Rodaje suave · 50 min · Completada · Jueves · Fuerza en casa · Por confirmar · Por confirmar · Sábado · Trail largo · 111 min · Completada · Domingo · Rodaje por pista · Por confirmar · Por confirmar · Tiempo total registrado · 3 h 36 min · Por deporte · Trail · 216 min · 31.2 km · 1670 m+ · carga 173 (3/3 con dato) · Lo que aprendimos · Sin señales que destacar esta semana. · ¿Qué toca ahora? · La siguiente semana ya está publicada. La tienes en Semana.

### Mes

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - inferencia · Ritmo a 140 ppm: 5:34/km (antes 5:34/km) (form-metrics (ritmo a pulso fijo))
  - inferencia · Ritmo umbral estimado 4:33/km (ventana 20 nov–31 dic, 6 carreras) (form-metrics.threshold.estimate)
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

**Lo que ve el deportista**

> Carrera · Sin nueva evaluación · Todavía no hay una prueba de umbrales · Sin una prueba no podemos situar tus umbrales. Tu entrenador puede revisar pruebas previas o proponer un protocolo. · Qué sabemos y qué no · No hay dos mediciones comparables de tus umbrales este mes. Sin nueva evaluación de LT1 ni LT2. · LT1 · primer umbral de lactato · Todavía no hay ninguna medición de este indicador. · — · Sin dato · LT2 · segundo umbral de lactato · Todavía no hay ninguna medición de este indicador. · — · Sin dato · Ritmo a 140 ppm · Comparación de rodajes similares de noviembre y diciembre. No muestra una mejora de eficiencia a ese pulso. Por sí sola no indica dónde está tu primer umbral. · 5:34 · 5:34/km · Sin cambio · ¿Y el ritmo umbral estimado? · El modelo de carrera se mantuvo en 4:33 min/km en los dos cierres mensuales. Es una estimación de rendimiento. Se guarda aparte de las mediciones de lactato. Las dos ventanas se solapan y comparten 1 sesiones: no son dos pruebas independientes. · ¿Cuánta confianza merece el cambio? · Sin dos pruebas comparables no hay cambio que valorar. Los informes nunca cambian tus zonas por sí solos. · ¿Qué significan LT1 y LT2? · Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

## Nerea Ficticia · bici (FTP)

### Sesión

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Plan: Bici con cambios de ritmo (plan)
  - dato · Referencias vigentes el 24 dic: FTP 238 W (Test de 20 minutos, 18 dic) (referencias)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
  - valoracion: El atleta todavía no ha valorado la sesión.
  - Pendiente de sensaciones
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.
- **Referencias de umbral**
  - FTP 238 W · Test de 20 minutos · FTP 20 min × 0,95 · 2026-12-18

**Lo que ve el deportista**

> Bici con cambios de ritmo · Por confirmar · 1 h. · Cuando valores la sesión, el informe incluirá cómo respondiste. · 1 h · de actividad · Sin valorar · esfuerzo · Lo previsto · Disciplina · Bici · Trabajo principal · 60 min de rodillo o carretera en Z2 · Duración prevista · 60 min · Esfuerzo previsto · 3-4/10 · Lo realizado · Sin detalle de series: el reloj no permite identificar las repeticiones. · Duración · 1 h · Distancia · 27 km · Desnivel · 600 m · Pulso medio · 145 ppm · Cumplimiento · ¿Seguiste la instrucción vigente? · Por confirmar · ¿Cuánto hiciste del bloque original? · Sin dato de dosis · ¿Qué repeticiones se ajustaron al objetivo? · Sin rango comparable · ¿Qué umbral trabajaste? · Buscábamos lo que indica tu entrenador en la sesión. El trabajo quedó por debajo de tu FTP (238 W, 18 dic). · Cómo te sentiste · Esfuerzo previsto · 3-4/10 · Esfuerzo registrado · Sin valorar

### Semana

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar. (semana publicada)
- **Datos que faltan**
  - 2 sesión(es) por confirmar
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Lo que ve el deportista**

> 3 de 5 sesiones principales · Has completado 3 de 5 sesiones previstas. 2 sesiones quedan por confirmar. · Sin señales que destacar esta semana. · 3 de 5 · principales · 0 de 0 · opcionales · Qué hiciste · Martes · Bici suave · 75 min · Completada · Miércoles · Fuerza en casa · Por confirmar · Por confirmar · Jueves · Bici con cambios de ritmo · 60 min · Completada · Sábado · Salida larga · 142 min · Completada · Domingo · Rodillo suave · Por confirmar · Por confirmar · Tiempo total registrado · 4 h 37 min · Por deporte · Bici · 277 min · 124.7 km · 1800 m+ · carga 222 (3/3 con dato) · Lo que aprendimos · Sin señales que destacar esta semana. · ¿Qué toca ahora? · La siguiente semana ya está publicada. La tienes en Semana.

### Mes

**Revisión del entrenador** (estados: approved → published)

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

**Lo que ve el deportista**

> Bici · Evaluación de test de 20 minutos · Más rápido en FTP · Comparamos las pruebas del 20 nov y del 18 dic, realizadas con el mismo protocolo. · +8 W · más en FTP · Qué sabemos y qué no · Hay dos mediciones comparables de FTP. Sin nueva evaluación de LT1 ni LT2. · FTP · potencia umbral funcional · En la segunda prueba alcanzaste FTP a un ritmo más rápido con un pulso parecido. · 230 · 238 W · 162 → 163 ppm · LT1 · primer umbral de lactato · Todavía no hay ninguna medición de este indicador. · — · Sin dato · LT2 · segundo umbral de lactato · Todavía no hay ninguna medición de este indicador. · — · Sin dato · ¿Cuánta confianza merece el cambio? · Estas son las diferencias observadas en las dos pruebas. Para valorar cuánto supera el cambio la variación habitual, hace falta conocer la precisión del protocolo. Tus zonas siguen a la espera de la revisión del entrenador. · ¿Qué significan LT1 y LT2? · Son dos referencias de intensidad obtenidas en una prueba de lactato. La primera ayuda a situar los esfuerzos suaves. La segunda orienta el trabajo sostenido más exigente. Una sesión cerca de una referencia no la vuelve a medir.

## Laura Simulada · fuerza dirigida

### Sesión

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Plan: Clase de fuerza (plan)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
- **Método**
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.

**Lo que ve el deportista**

> Clase de fuerza · Sesión de fuerza completada con exigencia de piernas 4/5. · ¿En qué momento empezó a costarte más? Esa pista ayudará a interpretar la sesión con tu entrenador. · 55 min · de actividad · 7/10 · esfuerzo · Lo previsto · Disciplina · Fuerza · Trabajo principal · Clase dirigida en el gimnasio · Duración prevista · 55 min · Esfuerzo previsto · 5-6/10 · Lo realizado · Sin detalle de series: el reloj no permite identificar las repeticiones. · Duración · 55 min · Pulso medio · 118 ppm · Cumplimiento · ¿Seguiste la instrucción vigente? · Sí · ¿Cuánto hiciste del bloque original? · Sin dato de dosis · ¿Qué repeticiones se ajustaron al objetivo? · Sin rango comparable · Qué se trabajó · En fuerza no se asigna un umbral por el pulso del circuito. · Cómo te sentiste · Esfuerzo previsto · 5-6/10 · Esfuerzo registrado · 7/10 · Exigencia de piernas · 4/5 · Sensaciones · Normal

### Semana

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Has completado 5 de 5 sesiones previstas. Tenías también 1 opcional. (semana publicada)
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 5/5.

**Lo que ve el deportista**

> Cumpliste el objetivo semanal · Has completado 5 de 5 sesiones previstas. Tenías también 1 opcional. · El lunes y el martes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · 5 de 5 · principales · 0 de 1 · opcionales · Qué hiciste · Lunes · Clase de fuerza · 55 min · Completada · Exigencia de piernas 4/5 · Martes · Rodaje suave · 40 min · Completada · Miércoles · Clase de fuerza · 55 min · Completada · Jueves · Rodaje suave · 45 min · Completada · Viernes · Clase de fuerza · 55 min · Completada · Sábado · Rodaje suave · Opcional sin hacer · Opcional sin hacer · Opcional · Tiempo total registrado · 4 h 10 min · Por deporte · Fuerza · 165 min · carga 132 (3/3 con dato) · Carrera · 85 min · 14.3 km · 60 m+ · carga 68 (2/2 con dato) · Lo que aprendimos · El lunes y el martes valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · ¿Qué toca ahora? · La siguiente semana ya está publicada. La tienes en Semana.

## Jon Inventado · fútbol juvenil (menor)

### Sesión

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Plan: Partido (plan)
- **Datos que faltan**
  - series: Sin detalle: el registro no permite separar las repeticiones.
- **Método**
  - Deportista menor: no se aplican referencias de adultos.
  - Bloques: sin segmentación; rango inclusivo; sin serie temporal no se calculan minutos en zona.
  - Referencias aplicadas: las vigentes en la fecha de la sesión, nunca posteriores.
- **Qué revisar**
  - Comprobar que el texto para el atleta no promete cambios de calendario ni habla en nombre del entrenador.

**Lo que ve el deportista**

> Partido · Completada · 1 h 20 min. · ¿En qué momento empezó a costarte más? Esa pista ayudará a interpretar la sesión con tu entrenador. · 1 h 20 min · de actividad · 8/10 · esfuerzo · Lo previsto · Disciplina · Fútbol · Trabajo principal · Entrenamiento con el equipo · Duración prevista · 90 min · Esfuerzo previsto · 6-7/10 · Lo realizado · Sin detalle de series: el reloj no permite identificar las repeticiones. · Duración · 1 h 20 min · Pulso medio · 160 ppm · Cumplimiento · ¿Seguiste la instrucción vigente? · Sí · ¿Cuánto hiciste del bloque original? · Sin dato de dosis · ¿Qué repeticiones se ajustaron al objetivo? · Sin rango comparable · Qué se trabajó · En fútbol se usan la carga del club y los esfuerzos intermitentes, no umbrales de carrera. · Cómo te sentiste · Esfuerzo previsto · 6-7/10 · Esfuerzo registrado · 8/10 · Sensaciones · Bien · Qué cambió · Esta sesión servirá como referencia para las próximas equivalentes.

### Semana

**Revisión del entrenador** (estados: approved → published)

- **Hechos**
  - dato · Has completado 3 de 4 sesiones previstas. Una sesión queda por confirmar. (semana publicada)
- **Datos que faltan**
  - 1 sesión(es) por confirmar
- **Método**
  - Opcionales: cuentan en la carga si se hicieron; su omisión no penaliza. Una reserva no acredita asistencia.
  - Cobertura de carga: 3/3.

**Lo que ve el deportista**

> 3 de 4 sesiones principales · Has completado 3 de 4 sesiones previstas. Una sesión queda por confirmar. · El sábado valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · 3 de 4 · principales · 0 de 0 · opcionales · Qué hiciste · Martes · Entrenamiento de equipo · 90 min · Completada · Miércoles · Fuerza en casa · Por confirmar · Por confirmar · Jueves · Entrenamiento de equipo · 90 min · Completada · Sábado · Partido · 80 min · Completada · Tiempo total registrado · 4 h 20 min · Por deporte · Fútbol · 260 min · carga 240 (3/3 con dato) · Lo que aprendimos · El sábado valoraste el esfuerzo por encima de lo previsto. Es una observación para seguir, no una conclusión. · ¿Qué toca ahora? · La siguiente semana ya está publicada. La tienes en Semana.
