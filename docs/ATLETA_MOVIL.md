# RunFlow Athlete · Experiencia móvil (enero 2027)

Implementación del guion «La experiencia del deportista», la metodología (anexos A, B y D) y el prototipo de 51 vistas,
más el anexo «Qué conservar al pasar al móvil» (auditoría A16–A24). Diseño pensado primero para el teléfono
(360, 390 y 412 px). **No fusionado ni desplegado.**

## Cómo está hecho

Es una capa nueva sobre la app actual, igual que hicimos con la «nueva cara» (PR #145):

| Archivo | Qué hace |
|---|---|
| `public/js/athlete-movil.js` | Interfaz: cabecera, barra inferior, Hoy, sesión, guía, valoración, Semana, Mi camino, Evolución, Aprender. Reutiliza `athlete.js`, `athlete-nueva-cara.js` y `athlete-extras.js` (detalle de actividad, mapa, comparar recorridos, mensajes, perfil, compartir, Mi año). |
| `public/js/athlete-movil-model.js` | Reglas puras y probadas: escala de caras, estados de sesión, cumplimiento, dosis (anexo B), pasos de la guía, comparaciones por ventana, marcas, lecciones, destinos de cada campo. |
| `public/js/athlete-lessons.js` | Las cuatro lecciones del prototipo (pregunta, acierto, explicación). |
| `public/css/athlete-movil.css` | Estilos, todos bajo `body.mv-on`. Con el diseño anterior no aplica ninguno. |
| `athlete-experience.js` | Rutas nuevas del servidor: `GET /api/athlete/journey`, `GET/POST /api/athlete/session-reflection`, `GET/POST /api/athlete/wellness`, `GET/POST /api/athlete/lessons`; añade `facts` a cada sesión del panel. |
| `docs/migrations/2027-01-01-athlete-experience.sql` | Tres tablas nuevas (reflexión, bienestar, lecciones). **Sin aplicar.** Reversión en `.rollback.sql`. |

Cambios en archivos existentes (pequeños y revisables):

- `server.js`: rutas nuevas al final del enrutador del atleta; `facts` en el panel; **corrección**: editar o repetir la valoración de una sesión sin actividad creaba un registro nuevo, ahora actualiza el mismo; **corrección**: `numberOrNull(null)` devolvía 0 (un dolor sin respuesta se guardaba como 0, A21); `DATA_DIR` opcional solo para pruebas con una copia del estado de demostración.
- `public/js/form-metrics.js`: fila de maratón en `race_coverage` (sin cifra mientras no haya criterio validado). `races` no cambia.
- `public/js/athlete-learning.js`: con el diseño móvil el chequeo de la mañana no se abre solo (se contesta con las caras de Hoy) y la valoración pendiente de Intervals abre la hoja nueva. Con el diseño anterior todo sigue igual.
- `public/js/athlete-nueva-cara.js`: expone `shareCard` para compartir con vista previa.
- `public/athlete.html`: carga los archivos nuevos.

## Cómo probar

```bash
node scripts/fixtures/atleta-movil-demo.cjs /tmp/rf-demo 2027-01-01   # estado sintético (Aitor Demo, nadie real)
DEMO_MODE=1 DATA_DIR=/tmp/rf-demo PORT=8799 node server.js
# navegador: http://127.0.0.1:8799/athlete con la cookie rf_demo_user=u-demo
node --test scripts/test-athlete-movil.cjs scripts/test-athlete-experience-api.cjs
```

En modo demostración el chequeo diario (`/api/v2/athlete/daily-checkin`) no existe porque vive en un gancho que usa
Supabase; en las capturas se simuló su respuesta. Lo mismo con «Nivel de forma» (el servidor de demostración no guarda
instantáneas) y con Mi forma (no conserva el pulso en reposo/máximo de cada actividad): se sirvió lo que calcula
`form-metrics.js` con las mismas actividades sintéticas.

## Piloto y revisión del PR 203

Desde la revisión del 1 ene 2027 el diseño nuevo solo arranca en las cuentas de `RUNFLOW_UI_MOVIL_PILOT` (el servidor marca la página). `RUNFLOW_UI_MOVIL=off` lo apaga para todos. Informe completo, pruebas antes/después, qué llega al entrenador y cómo activar y revertir: [`ATLETA_MOVIL_REVISION.md`](ATLETA_MOVIL_REVISION.md).

## Cómo volver al diseño anterior

- Perfil → «Aspecto de la app» → **Volver al diseño anterior** (y «Probar la nueva versión» para volver; solo en cuentas del piloto).
- Enlace directo: `?ui=anterior` (vuelve con `?ui=movil`). Se guarda en `localStorage.runflow_ui_movil`.
- Quien ya tenía el diseño clásico (`runflow_ui=clasica`) lo sigue teniendo.
- Ambos diseños leen y escriben los mismos registros (A24). Retirar la capa = quitar las cuatro líneas de `athlete.html`.

## Decisiones y discrepancias (para validar con Urtzi)

1. **Navegación.** El guion pide Hoy · Semana · Mi camino · Evolución · Aprender; la auditoría propone Hoy · Semana · Actividad · Evolución · Mi camino. He seguido el guion y he aplicado la condición de la auditoría para ese caso: Actividad y Mensajes (con contador y texto accesible) están en la cabecera, a un toque. Cambiarlo es una línea (`TABS`).
2. **Escala de las caras.** La maqueta ordena de «Muy cansado» a «Con energía»; el anexo A usa 1 favorable–5 desfavorable; el chequeo actual guarda `recovery_score` 1 muy fatigado–5 muy recuperado. Se convierte por etiqueta, nunca por posición del botón, y hay pruebas de los extremos.
3. **Planes B/C.** Solo se muestran si el entrenador los dejó en la sesión (`runflow_meta.alternatives`). Si no, la app lo dice y ofrece interrumpir o consultar. RunFlow no inventa una alternativa.
4. **Maratón.** `form-metrics.js` no tiene criterio validado: la fila aparece sin cifra y explica por qué (A20). Queda pendiente que Urtzi fije el criterio (tiradas largas mínimas).
5. **Media maratón para quien empieza.** El cálculo existente (PR #175) da 5K, 10K y media a cualquiera con 3 carreras con pulso, también a quien aún alterna caminar y correr (en la demo sale 2:27 de media). No lo he cambiado para respetar los cálculos actuales; convendría decidir un mínimo.
6. **Pulso de referencia.** «A 140 ppm» sale del pulso individual calculado por `form-metrics.js`, no de una constante.
7. **Sustitución de clase reservada** (guion, «Después de entrenar»): no hay datos de reservas ni asistencia; no implementado.
8. **Campos nuevos** (exigencia de piernas, foco de fuerza, plan seguido, repeticiones, nota privada, bienestar, lecciones): necesitan la migración. Sin ella, producción responde 503 `pending_migration` y la app lo explica; lo demás funciona. La nota privada nunca va a un campo que vea el entrenador.
9. **Readiness por defecto.** `prodAthleteBundle` rellena 50 / «Sin datos suficientes» cuando no hay dato; la app nueva no lo muestra como medido. No lo he tocado.
10. **Tipos de la migración.** `001_runflow_pilot.sql` del repositorio no es SQL (es una imagen). He supuesto `athletes.id uuid`; hay que comprobarlo antes de aplicar.

## Las 51 vistas

Estado: ✅ implementada con datos reales · 🟡 implementada con límite · ⛔ fuera (solo demo). «Ruta»: dónde está en la app.

| N.º | Vista | Ruta | Datos reales | Estado y límites |
|---|---|---|---|---|
| 01 | Hoy | pestaña Hoy | panel, actividades, chequeo, señal, forma, objetivo, mensajes | ✅ |
| 02 | Mi semana | pestaña Semana | semanas publicadas, valoraciones, actividades | ✅ navegación entre semanas; borradores ocultos |
| 03 | Mi camino | pestaña Mi camino | temporada, macro/mesociclos, objetivos | 🟡 solo lectura; sin temporada lo dice |
| 04 | Mi evolución | pestaña Evolución | forma, evolución, compartir semana | ✅ |
| 05 | Aprender | pestaña Aprender | progreso por atleta (tabla nueva o local) | 🟡 progreso en servidor tras migración |
| 06 | Nivel de forma | Evolución › Mi forma | instantáneas de rendimiento | ✅ ventanas 4/8/12 sem; compara solo con dato cercano |
| 07 | Ritmo umbral | Evolución › Mi forma › Ritmo umbral | forma + umbral en uso | ✅ estimado/en uso/sin dato |
| 08 | Ritmo a pulso fijo | Evolución › Mi forma | pulso individual | ✅ sin constante 140 |
| 09–11 | 5K, 10K, media | Evolución › Marcas › fila | `form-metrics.js` | ✅ tiempo, ritmo, fuente, confianza, hace N semanas |
| 12 | Maratón | Evolución › Marcas › Maratón | — | 🟡 sin cifra y con motivo (decisión 4) |
| 13 | Evolución semanal | Evolución › Mi semana | share-week, panel | ✅ previsto y hecho por tipo; opcionales aparte |
| 14 | Muy cansado | Hoy › caras › «Ver qué puedo hacer hoy» | chequeo | ✅ no cambia el plan; consultar al entrenador |
| 15–16 | Normal / Con energía | Hoy › caras | chequeo | ✅ |
| 17 | Entrenamiento de hoy | Hoy › Ver entrenamiento | sesión, secuencia, `facts` | ✅ 28 = 12 + 16 |
| 18 | Plan alternativo | sesión › ¿Y si hoy me cuesta? | `runflow_meta.alternatives` | 🟡 solo si el entrenador lo dejó |
| 19–23 | Guía: calentamiento, carrera, pausa andando, en pausa, vuelta a la calma | sesión › Iniciar guía | pasos de la sesión | ✅ por marca de tiempo; sobrevive a pantalla bloqueada; km = avance manual |
| 24 | Confirmar el final | guía › Terminar / Atrás | — | ✅ volver, terminar y valorar, salir sin registrar |
| 25–30 | Valoración: completa, parcial, descanso, objetivo, más esfuerzo, parada | Hoy › Valorar | manual-log + reflexión | ✅ sin valores por defecto; >60 min; dolor 0–10 y zona; plan B/C solo si autorizado |
| 31 | Descanso registrado | Hoy (día de descanso) | semana | ✅ |
| 32 | Editar la valoración | resultado › Editar | manual-log | ✅ conserva campos; mismo registro |
| 33 | Hoy tras entrenar | Hoy | valoración | ✅ «Completada» |
| 34–39 | Días de la semana (fuerza, salida, descanso, opcional) | Semana › día | semana | ✅ estados reales; opcional no penaliza |
| 40 | Evolución antes de salir | Hoy › Mi forma / Cómo llegas | forma, señal diaria | ✅ |
| 41 | Historia semanal | Evolución › Mi semana | panel, valoraciones | ✅ |
| 42 | Detalle del objetivo | Hoy › Mi objetivo → Mi camino | objetivos | ✅ |
| 43–46 | Lecciones | Aprender / Hoy | lecciones | ✅ texto ligado a la sesión (minutos reales) |
| 47–49 | Repasar, acierto, completadas | Aprender › lección | progreso | ✅ fallar no borra un aprendido |
| 50–51 | Perfil de Aitor, reiniciar demo | — | — | ⛔ excluidas; Perfil es el real de la app |

## Lo que la app ya ofrecía y se conserva (auditoría)

Cómo llegas (señal diaria y su porqué), última actividad frente a último entrenamiento valorado (fecha, fuente, vínculo),
ficha completa de la sesión (enlace «Detalle completo, cambiar día y más acciones»), historial y detalle de actividades
(cabecera › Actividad), mapa y comparación de recorridos, alta manual, mensajes (no se marcan leídos al abrir Hoy),
zonas y perfil, compartir semana (con vista previa) y Mi año, hábitos, notificaciones.

## Resultados

**Verificado (automático):** 43 pruebas existentes en verde; 12 de reglas (`test-athlete-movil.cjs`) y 7 de servidor aislado
(`test-athlete-experience-api.cjs`: valoración sin duplicados A16/A21, dolor sin respuesta = null, reflexión 3/5 = 60 %,
escalas, bienestar sin borrar respuestas, lecciones por atleta, Mi camino sin temporada inventada, rutas con sesión).
Paquete `RunFlow_Entrega1_v2.cjs`: 10 de 11; **la H (límite estricto de bici) sigue fallando igual que en `main`**:
estaba diferida, no se ha tocado.

**Verificado en navegador (datos sintéticos, 360/390/412):** Hoy, caras, sesión, alternativas, guía (pausa, atrás,
terminar), valoración y resultado, Mi forma, marcas, Mi semana, Semana, Mi camino, Aprender, lección, volver al diseño
anterior y regresar. Sin errores de página.

**Simulado:** chequeo diario, instantáneas de forma y entrada de Mi forma (ver «Cómo probar»).

**Pendiente:** migración en Supabase (y comprobar tipos); prueba con cuentas reales tras revisión; lector de pantalla y
letra grande del sistema con TalkBack; APK (es web: llega sin nueva APK); criterio de maratón; sustitución de clases.

## Capturas

En `docs/capturas/atleta-movil/` (datos inventados, reducidas a 1×): `390-*` recorrido completo; `360-*` y `412-*` Hoy,
entrenamiento, valoración, Mi forma y marca 5K. Se regeneran con el estado sintético de `scripts/fixtures/`.
