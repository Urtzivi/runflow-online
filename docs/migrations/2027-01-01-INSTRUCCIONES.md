# Migración 2027-01-01 · experiencia móvil del atleta: instrucciones

**Estado: sin aplicar.** Nadie debe ejecutarla hasta que Urtzi lo autorice. Claude no la ha ejecutado en producción.

## Qué hace

Crea tres tablas nuevas y no toca ninguna existente:

| Tabla | Para qué | Quién la lee |
|---|---|---|
| `athlete_session_reflections` | piernas 1–5, fuerza trabajada, plan seguido (A/B/C/parar), repeticiones hechas y previstas, % de dosis, nota privada | atleta; entrenador **sin** la nota privada |
| `athlete_wellness` | bienestar de la mañana (sueño, energía, piernas, estrés, motivación), 1–5, todo opcional | atleta (el entrenador todavía no) |
| `athlete_lesson_progress` | progreso de Aprender | atleta |

Sin la migración, la app funciona igual: lo básico de la valoración (estado, minutos, esfuerzo, sensaciones, dolor, zona, comentario) se guarda en `manual_session_logs` como siempre. Lo ampliado responde «pendiente de activar» y la app lo guarda en el teléfono para reintentarlo.

## Revisión contra el esquema real (solo lectura, 1 ene 2027)

Consultado con `information_schema` y `pg_catalog`, sin escribir nada:

- `athletes.id` es `uuid`: las claves foráneas son correctas.
- `gen_random_uuid()` existe.
- Ninguna de las tres tablas existe todavía.
- Las tablas existentes (`athletes`, `workouts`, `manual_session_logs`, `activities`, `athlete_profiles`) tienen RLS **con** políticas. Las nuevas llevan RLS **sin** políticas: solo el servidor (service_role) las lee y escribe. Así, un cliente con la clave pública no puede leer la nota privada.
- `workouts.id` es `uuid`; en la tabla nueva `workout_id` es `text` a propósito (también guarda referencias de actividades sueltas). No hay clave foránea a `workouts`: si se borra una sesión, su reflexión queda huérfana pero no se pierde nada más.

Prueba en seco en un Postgres 16 local (vacío, con `athletes.id uuid`): aplicar ✓, aplicar otra vez sin error ✓, un duplicado rechazado ✓, un 0 en una escala 1–5 rechazado ✓, reversión ✓ con los datos conservados, aplicar de nuevo tras la reversión ✓ y recuperar los datos desde la copia ✓.

## 1. Antes de aplicar

1. Haz una copia de seguridad: Supabase › Database › Backups (o confirma que la copia diaria es de hoy).
2. Comprueba que nada ha cambiado desde la revisión. En el editor SQL:

```sql
select data_type from information_schema.columns
 where table_schema='public' and table_name='athletes' and column_name='id';           -- esperado: uuid
select to_regclass('public.athlete_session_reflections'),
       to_regclass('public.athlete_wellness'),
       to_regclass('public.athlete_lesson_progress');                                   -- esperado: null, null, null
```

## 2. Aplicar

En Supabase › SQL editor, pega **todo** `docs/migrations/2027-01-01-athlete-experience.sql` y ejecútalo una vez. Va en una transacción (`begin … commit`): si algo falla, no se crea nada.

## 3. Verificar

```sql
select table_name, (select relrowsecurity from pg_class where relname = table_name) as rls
  from information_schema.tables
 where table_schema='public' and table_name in ('athlete_session_reflections','athlete_wellness','athlete_lesson_progress');
-- esperado: 3 filas, rls = true

select count(*) from public.athlete_session_reflections;   -- esperado: 0
```

Después, en la app (con el piloto activo en tu cuenta): valora una sesión y marca «piernas» o «plan B». No debe aparecer «pendiente de activar», y en el Coach, al abrir esa sesión, verás «Piernas x/5» y «Plan seguido».

## 4. Volver atrás sin perder datos

1. **Primero la app, no la base de datos.** En Render, pon `RUNFLOW_UI_MOVIL=off` y reinicia. Todo el mundo vuelve al diseño anterior. Las tablas pueden quedarse: el diseño anterior no las usa, así que no hace falta tocar la base de datos para volver atrás.
2. Solo si hay que quitar las tablas, ejecuta `docs/migrations/2027-01-01-athlete-experience.rollback.sql`. **No borra nada**: renombra las tres tablas a `…_backup_20270101`, con todo lo que escribieron los atletas dentro.
3. Comprueba la copia:

```sql
select count(*) from public.athlete_session_reflections_backup_20270101;
select count(*) from public.athlete_wellness_backup_20270101;
select count(*) from public.athlete_lesson_progress_backup_20270101;
```

## 5. Recuperar los datos nuevos si se vuelve a aplicar

Vuelve a ejecutar la migración (paso 2) y copia lo guardado sin pisar lo que haya entrado después:

```sql
insert into public.athlete_session_reflections select * from public.athlete_session_reflections_backup_20270101 on conflict (athlete_id, ref_key) do nothing;
insert into public.athlete_wellness           select * from public.athlete_wellness_backup_20270101           on conflict (athlete_id, date) do nothing;
insert into public.athlete_lesson_progress    select * from public.athlete_lesson_progress_backup_20270101    on conflict (athlete_id, lesson_id) do nothing;
```

Borra las copias (las líneas comentadas al final del script de reversión) solo cuando hayas comprobado que ya no hacen falta.
