# Experiencia móvil del atleta · revisión del PR 203 (1 ene 2027)

Respuesta a la orden «RUNFLOW PR 203». Está en la misma rama y en el mismo PR. **No se ha fusionado, desplegado ni migrado nada. No se han tocado datos reales, interruptores del asistente ni entrenamientos publicados.** Todo se ha probado con datos sintéticos.

## 1. Errores corregidos

| # | Error | Corrección |
|---|---|---|
| 1 | Una sesión **futura** adaptada salía completada (100 %). | `sessionOutcome` separa tres cosas: si se siguió la instrucción, qué se hizo y el % de la dosis. Una sesión futura es siempre «Pendiente». |
| 2 | Una sesión **parcial** contaba como completada (100 %). | «Parcial», con la dosis cuando se conoce (repeticiones o minutos). Sin datos, no se da porcentaje. |
| 3 | Una **interrupción** justificada contaba como completada. | «Interrumpida». La instrucción se da por cumplida (parar era lo indicado) y la sesión no se penaliza ni se suma como hecha. |
| 4 | Plan B autorizado con 3 de 5 series = 100 %. | «Instrucción cumplida (60 % del bloque)». Solo cuenta como cumplida si la alternativa estaba autorizada. |
| 5 | El % semanal mezclaba todo. | El % = completadas / principales. Parciales, adaptadas, interrumpidas, opcionales y por confirmar se nombran aparte. Opcional no hecha: sin penalizar. Opcional hecha: suma a lo hecho. Descanso: «Descanso». Sin información: «Por confirmar». |
| 6 | La lista de días de **Semana** no usaba la reflexión (salía «Parcial» donde tocaba «Adaptada» o «Interrumpida»). Se vio en las capturas de esta revisión. | La etiqueta de cada día usa la misma regla que el resumen. |
| 7 | Editar solo el comentario podía **borrar** el dolor, la zona o las sensaciones. | El teléfono solo envía lo que cambió. En el servidor, un campo que no llega conserva su valor; `null` explícito lo borra; «sin dolor» es 0 y «sin respuesta» es vacío. |
| 8 | Si fallaba la lectura de la valoración, se trataba como «sin datos» y al guardar se podía pisar lo anterior. | Se avisa y solo viajan los campos que el atleta toca. |
| 9 | Si fallaba el guardado de la parte ampliada, se perdía. | Se guarda como borrador en el teléfono, con el botón «Reintentar la parte ampliada» y un reintento automático al abrir la app. Sin duplicados: una fila por sesión. |
| 10 | La reflexión ampliada reemplazaba la fila entera. | Se fusiona: guardar un campo no borra los demás. |
| 11 | La actividad del reloj elegida no quedaba vinculada a la sesión. | El guardado la vincula de verdad y se mantiene al recargar. |
| 12 | El entrenador no veía piernas, fuerza trabajada, plan seguido ni repeticiones. | Nueva ruta del Coach (sin la nota privada), y esos datos aparecen en la ficha de la sesión del Coach. |

La nota privada no sale nunca hacia el entrenador: la ruta del Coach la quita y hay una prueba que lo comprueba.

## 2. Pruebas antes y después

Las pruebas nuevas se ejecutaron contra el código anterior (commit 21da008) y contra el nuevo:

| | Antes | Después |
|---|---|---|
| Revisión: cumplimiento (R1–R6), envío de la valoración (R7–R10), servidor (R11–R14) | 7 bien / **14 fallan** | 21 / 21 |
| Piloto solo para una cuenta (3 pruebas) | no existía | 3 / 3 |
| Todas las pruebas del repositorio (`scripts/test-*.cjs`, 45 ficheros) | — | **385 / 385** |
| Validadores v9 y v10 | — | correctos |
| Simulación en navegador: 6 perfiles × 360/390/412 px (`scripts/e2e-athlete-movil.cjs`) | — | **181 / 181** |
| Cumplimiento en navegador: plan B 3 de 5, interrupción y futura (`scripts/e2e-athlete-movil-cumplimiento.cjs`) | — | **21 / 21** |
| Prueba del paquete `RunFlow_Entrega1_v2.cjs` | 10 / 11 | 10 / 11: **H sigue fallando igual que en main** (bici estricta, diferida, no tocada) |

Perfiles sintéticos: principiante, experimentado, trail, ciclista, fuerza con clases guiadas y futbolista. Los correos son `@ejemplo.test` y no hay datos reales.

## 3. Funciones que se mantienen y cómo llegar a ellas

Cada una está comprobada en el navegador (perfil principiante, 390 px):

| Función | Cómo llegar en el diseño nuevo |
|---|---|
| Historial de actividades | icono de actividad de la cabecera › Actividad |
| Registro manual | Actividad › «Añadir actividad» |
| Mapa y comparar recorridos | Actividad › abrir una › mapa y «Comparar» |
| Series y parciales | Actividad › abrir una |
| Gráficas de ritmo y pulso | Actividad › abrir una |
| Zonas de la actividad | Actividad › abrir una |
| Aptitud, fatiga y forma | avatar › Perfil |
| Zonas de entrenamiento | avatar › Perfil |
| Ritmo umbral y ritmo a pulso fijo | Evolución › Mi forma |
| Reparto de intensidad | Evolución › Otros marcadores |
| Calendario de constancia | Evolución › Mi forma › «Constancia» (nuevo; antes no existía en la vista móvil) |
| Sueño, pulso en reposo y VFC | Evolución › Otros marcadores |
| Mensajes y contador | icono de mensajes de la cabecera |
| Notificaciones del teléfono | siguen cargándose igual (dueño, preparación y fuerza) |
| Compartir la semana | Evolución › Mi semana › «Compartir mi semana» |
| Resumen del año | Evolución › «Mi año» |
| Volver al diseño anterior | avatar › Perfil › «Volver al diseño anterior» |

## 4. Capturas actualizadas

`docs/capturas/atleta-movil/revision/`: cumplimiento con plan B e interrupción (360/390/412), «Hoy» y «Mi semana» de los seis perfiles, Evolución, Perfil y el detalle de una actividad. Las mismas capturas están en los archivos del proyecto, en `atleta-movil/capturas/revision/`.

## 5. Qué llega y qué no al entrenador, al motor y al asistente

| Dato que da el atleta | Coach (ficha de la sesión) | Motor de decisión | Asistente semanal (contexto) | Analista / Planificador |
|---|---|---|---|---|
| Resultado (completa, parcial, no realizada) | sí | sí | sí | sí |
| Minutos | sí | sí (sesiones recientes) | sí | sí |
| Esfuerzo (RPE) | sí | sí | sí | sí |
| Sensaciones | sí | no | sí | sí |
| Dolor y zona | sí | sí (molestias recientes) | sí | sí |
| Comentario | sí | no | **no** (solo se leen las marcas internas) | Analista sí |
| Chequeo de la mañana de siempre (1–5) | sí | no | sí | Analista sí |
| Piernas 1–5 | **sí, desde este PR** (con la migración aplicada) | **no** | **no** | **no** |
| Fuerza trabajada | sí, desde este PR | no | no | no |
| Plan seguido (A/B/C/parar) e instrucción cumplida | sí, desde este PR | no | no | no |
| Repeticiones hechas / previstas y % de dosis | sí, desde este PR | no | no | no |
| Motivo de interrupción | no hay campo propio: va en el comentario, el dolor y la zona | — | — | — |
| Bienestar nuevo de la mañana (sueño, energía, piernas, estrés, motivación) | **no** | no | no | no |
| Aprender (lecciones) | no | no | no | no |
| Nota privada | **nunca** (por diseño) | nunca | nunca | nunca |

Lo que se recoge y todavía no se usa: piernas, fuerza trabajada, plan seguido, repeticiones y dosis, el bienestar nuevo y el progreso de Aprender. Tampoco llega el comentario al asistente semanal. **No se han cambiado las reglas del motor.** Que lo usen requiere una revisión deportiva aparte.

## 6. Limitaciones pendientes

1. **Migración sin aplicar.** Hasta entonces lo ampliado queda «pendiente de activar» (guardado en el teléfono para reintentar). Lo básico se guarda siempre. Instrucciones: `docs/migrations/2027-01-01-INSTRUCCIONES.md`.
2. **Prueba H** (bici estricta) diferida: falla igual que en main y no se ha tocado.
3. **Media maratón y maratón:** maratón sigue «no disponible» y la media se sigue mostrando como hoy. Propuesta para decidir: `docs/PROPUESTA_MARCAS_MEDIA_MARATON.md`.
4. El chequeo diario v2 no funciona en modo demostración (depende de Supabase). En las pruebas se simula.
5. No se ha probado en un teléfono real ni en la APK. La APK carga la web, así que recibirá el cambio al desplegar sin reinstalar.
6. Los futbolistas usan `football.html`, que no se ha tocado.
7. Ya pasaba antes: al guardar una valoración, el servidor no comprueba que la sesión pertenezca al atleta (los identificadores son aleatorios y no se pueden adivinar). Propongo añadir esa comprobación en un cambio aparte.
8. Las teselas del mapa no cargan en el entorno de pruebas (red bloqueada), así que en las capturas el mapa sale sin calles.

## 7. Instalar y activar el piloto solo en tu cuenta (cuando lo autorices)

Cómo funciona: el servidor marca la página del atleta con `data-runflow-ui-movil="1"` **solo** si la sesión coincide con la lista `RUNFLOW_UI_MOVIL_PILOT`. Acepta el correo del atleta, el id de usuario o el id de atleta, separados por comas. Sin esa marca, el diseño nuevo no arranca aunque haya una preferencia guardada en el teléfono. Con la lista vacía, en producción nadie ve el diseño nuevo.

1. **Fusionar el PR 203 y desplegar.** Con la lista vacía, nadie cambia de diseño. Para todos los demás lo único que cambia es que editar una valoración ya no borra campos y que el Coach puede ver la reflexión ampliada cuando exista.
2. En Render › el servicio › Environment, añade `RUNFLOW_UI_MOVIL_PILOT` con **el correo de tu cuenta de atleta**. No se guarda en el repositorio. Render reinicia el servicio solo.
3. (Opcional, recomendado) Aplica la migración siguiendo `docs/migrations/2027-01-01-INSTRUCCIONES.md`. Sin ella el piloto funciona, pero no se guardan piernas, plan seguido ni repeticiones.
4. Abre la app con tu cuenta de atleta: verás el diseño nuevo. Con otra cuenta, el anterior.
5. Para cambiar de diseño: avatar › Perfil › «Volver al diseño anterior», y desde el anterior, Perfil › «Probar la nueva versión» (esa tarjeta solo aparece en las cuentas del piloto). Los datos son los mismos en los dos diseños.

## 8. Volver atrás sin perder datos

De más rápido a más completo. Ninguno borra datos:

1. **Solo tú, al instante:** Perfil › «Volver al diseño anterior», o abre la app con `?ui=anterior`.
2. **Todos, en un minuto:** en Render pon `RUNFLOW_UI_MOVIL=off` (o borra `RUNFLOW_UI_MOVIL_PILOT`). Tras el reinicio nadie ve el diseño nuevo. Las valoraciones se siguen guardando en las mismas tablas de siempre.
3. **Quitar el código:** en Render, redespliega el commit anterior a la fusión (Manual Deploy › el commit anterior), o revierte el commit de la fusión en GitHub. Las tablas nuevas, si existen, no estorban al código anterior.
4. **Quitar las tablas** (solo si hace falta): `docs/migrations/2027-01-01-athlete-experience.rollback.sql` las **renombra** a `…_backup_20270101` en vez de borrarlas. Para recuperar lo guardado, mira el paso 5 de las instrucciones de la migración.

Lo que el atleta guardó en `manual_session_logs` (resultado, minutos, esfuerzo, dolor y comentario) es lo mismo en los dos diseños y no se toca en ningún caso.
