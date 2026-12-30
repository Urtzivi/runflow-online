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
- La web del entrenador (guardar, publicar, aprobar) funciona igual: en `shadow` no se calcula nada en esas rutas.

## 3. Pruebas de no escritura (tras desplegar)

Con la credencial de lectura y con la credencial normal del asistente:

1. `tools/call get_decision_preview` → responde (lectura).
2. `tools/call create_week_proposal`, `propose_week_changes`, `apply_week_changes`, `apply_football_plan`,
   `create_season_proposal`, `create_feedback_draft` → **403** «modo solo lectura (piloto)».
3. `POST /api/assistant/athletes/<id>/proposals` → **403**.
4. En Supabase no aparece ninguna fila nueva salvo el registro de auditoría de lecturas.

Las mismas comprobaciones están automatizadas con datos sintéticos en `scripts/test-v11-p0-review-e2e.cjs`.

## 4. Simulación de los seis perfiles

`scripts/shadow-compare.cjs` llama solo a `get_decision_preview` y produce un informe anonimizado (P1..P6, sin nombres
ni ids) que separa hechos, antecedentes, inferencias, datos ausentes y discrepancias. El informe se revisa con el
entrenador **fuera de GitHub** (o, si se sube, solo la versión anonimizada). No se guardan propuestas ni se modifican
calendarios, cargas, restricciones o aprobaciones.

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
