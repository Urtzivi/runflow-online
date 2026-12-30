# Piloto en sombra v1.1 · solo lectura

Nada de esto se hace sin la confirmación explícita del entrenador. Fusionar a `main` despliega en Render.

## 1. Configuración efectiva (antes de fusionar)

En Render › servicio `runflow-online-pilot` › Environment, comprobar **antes** de fusionar:

| Variable | Valor | Efecto |
|---|---|---|
| `RUNFLOW_DECISION_ENGINE` | `shadow` (o sin definir: por defecto es `shadow`) | Calcula y muestra; nunca bloquea. La web del entrenador no ejecuta nada nuevo. |
| `RUNFLOW_ASSISTANT_WRITES` | `off` | El conector rechaza (403) toda herramienta que no sea de lectura y toda escritura REST del asistente. |

Tras el despliegue, comprobar que está activo (ver § 3).

## 2. Preparación

- Crear una **credencial nueva** «Crear credencial solo lectura (ChatGPT semanal)» (perfil `weekly_read`). Las credenciales
  `weekly_read` creadas antes guardan su lista de herramientas y no ven `get_decision_preview`.
- Pausar o adaptar las automatizaciones que generan propuestas (p. ej. «RunFlow · Planificador semanal (domingo)»).
  Con `RUNFLOW_ASSISTANT_WRITES=off` sus escrituras fallarían con 403 de todos modos; pausarlas evita ruido.
- La web del entrenador funciona igual: en `shadow` guardar y publicar no calculan nada. Al aprobar una propuesta del
  asistente, la semana la guarda ahora el servidor (misma función `saveWeek` que antes usaba el navegador) y antes se
  consulta `/check`; si esa consulta falla, la aprobación sigue como antes.

## 3. Pruebas de no escritura (tras desplegar)

Con la credencial de lectura y con la credencial normal del asistente:

1. `tools/call get_decision_preview` → responde (lectura).
2. `tools/call create_week_proposal`, `propose_week_changes`, `apply_week_changes`, `apply_football_plan`,
   `create_season_proposal`, `create_feedback_draft` → **403** «modo solo lectura (piloto)».
3. `POST /api/assistant/athletes/<id>/proposals` → **403**.
4. En Supabase no aparece ninguna fila nueva salvo el registro de auditoría de lecturas.

Las mismas comprobaciones están automatizadas con datos sintéticos en `scripts/test-v11-p0-review-e2e.cjs`.

## 4. Simulación de los seis perfiles (sistema anterior frente a v1.1)

`scripts/shadow-compare.cjs` solo llama a herramientas de lectura (lo comprueba el propio script) y guarda los datos
crudos en una carpeta privada **fuera del repositorio**.

1. **Antes de fusionar** (servidor con el código anterior): `antes` → `get_planning_context` + `get_week_plan_base`
   (vista previa: no guarda nada). Es la decisión del sistema anterior.
2. Fusionar y esperar el despliegue; repetir las pruebas de § 3.
3. **Justo después**: `despues` con la credencial nueva de solo lectura → `get_decision_preview`.
4. `comparar` (sin red) → informe anonimizado P1..P6: decisión anterior frente a v1.1, semáforo, verificador, motivos,
   hechos, antecedentes, inferencias, datos ausentes, discrepancias y si la decisión cambia.

Entre 1 y 3 pasan unos minutos: si en ese tiempo entra una actividad nueva se verá en la fecha de captura.
El informe se revisa con el entrenador fuera de GitHub. Ninguna fase guarda propuestas ni modifica calendarios,
cargas, restricciones o aprobaciones. Lo único que se escribe es el registro de auditoría de lecturas.

## 5. Rollback

- Quitar el código: revertir el merge en `main` (Render redespliega la versión anterior).
- Sin revertir: `RUNFLOW_DECISION_ENGINE=off` (no calcula nada). Quitar `RUNFLOW_ASSISTANT_WRITES` vuelve a permitir las
  escrituras del asistente **como antes del PR**; no reabre nada que el modo `on` bloquee, porque `on` nunca está activo
  en el piloto.

## 6. Límites conocidos

- La aprobación de una propuesta de semana se revalida y se escribe en una sola llamada al servidor, pero sin
  transacción de base de datos (Supabase REST): hay una ventana de milisegundos entre comprobar y escribir.
- La temporada se crea en el navegador en varios pasos: se revisa justo antes y al marcarla aprobada, no de forma atómica.
- En modo `on`, la web del entrenador devuelve 409 con los motivos al guardar/publicar; falta la pantalla que pida la nota.
- `hard_sessions_per_week` (intensidad confirmada) aún no se calcula desde el contexto: con «no aumentar intensidad»
  cualquier sesión intensa queda como no verificable (bloqueo en `on`).
