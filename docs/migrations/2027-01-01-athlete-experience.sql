-- RunFlow Athlete · experiencia móvil (1 de enero de 2027).
-- Script REVISABLE: no se ha aplicado en producción. Aplicarlo solo tras la revisión de Urtzi.
-- Crea tres tablas nuevas, sin tocar ninguna existente. Todas las columnas de respuesta admiten NULL:
-- «sin respuesta» nunca se guarda como 0.
-- Acceso: el servidor usa service_role. RLS activado y sin políticas: ni anon ni authenticated pueden leerlas
-- directamente (las tablas existentes sí tienen políticas; estas tres solo las lee y escribe el servidor).
-- Revisado contra el esquema real (solo lectura, 1 ene 2027): athletes.id es uuid, gen_random_uuid() existe y
-- ninguna de las tres tablas existe todavía. Instrucciones: docs/migrations/2027-01-01-INSTRUCCIONES.md
-- Reversión: docs/migrations/2027-01-01-athlete-experience.rollback.sql

begin;

-- Reflexión ampliada de una sesión (después de entrenar). Complementa manual_session_logs sin cambiarla.
create table if not exists public.athlete_session_reflections (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  ref_key text not null,                       -- 'w:<workout_id>' o 'a:<intervals_activity_id>'
  workout_id text null,                        -- texto: no se impone el tipo de workouts.id
  activity_id text null,
  legs_load smallint null check (legs_load between 1 and 5),          -- exigencia de piernas: 1 mínima · 5 máxima
  strength_focus text[] null,                                          -- sentadilla, bisagra, saltos…
  plan_variant text null check (plan_variant in ('A','B','C','stop')), -- plan seguido (anexo B)
  instruction_followed boolean null,
  planned_reps smallint null check (planned_reps between 1 and 200),
  done_reps smallint null check (done_reps between 0 and 200),
  dose_pct smallint null check (dose_pct between 0 and 100),
  private_note text null,                                              -- SOLO para el atleta: ninguna ruta del Coach la lee
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (athlete_id, ref_key)
);

-- Bienestar de la mañana (anexo A): 1 favorable · 5 desfavorable. Preguntas voluntarias.
-- El chequeo existente (recovery_score 1 muy fatigado · 5 muy recuperado) sigue igual.
create table if not exists public.athlete_wellness (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  date date not null,
  sleep smallint null check (sleep between 1 and 5),
  energy smallint null check (energy between 1 and 5),
  legs smallint null check (legs between 1 and 5),
  stress smallint null check (stress between 1 and 5),
  motivation smallint null check (motivation between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (athlete_id, date)
);

-- Aprender: progreso por usuario, independiente del cumplimiento deportivo.
create table if not exists public.athlete_lesson_progress (
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  lesson_id text not null,
  status text not null check (status in ('done','review')),
  attempts integer not null default 0,
  last_choice smallint null,
  last_correct boolean null,
  updated_at timestamptz not null default now(),
  primary key (athlete_id, lesson_id)
);

alter table public.athlete_session_reflections enable row level security;
alter table public.athlete_wellness enable row level security;
alter table public.athlete_lesson_progress enable row level security;

commit;
