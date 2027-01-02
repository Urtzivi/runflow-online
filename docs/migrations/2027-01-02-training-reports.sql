-- RunFlow · Informes de entrenamiento y registro de referencias de umbral (2 de enero de 2027).
-- Script REVISABLE: NO se ha aplicado en ningún entorno. Aplicarlo solo tras la revisión y autorización de Urtzi,
-- DESPUÉS de la migración del PR 203 (2027-01-01-athlete-experience.sql), porque los informes leen sus reflexiones.
-- Crea cuatro tablas nuevas y no modifica ninguna existente. Todas las cifras admiten NULL: «sin dato» nunca es 0.
-- Acceso: solo el servidor (service_role). RLS activado y sin políticas: anon y authenticated no pueden leerlas.
-- Antes de aplicar: 2027-01-02-training-reports.precheck.sql (solo lectura). Reversión sin pérdida de registros:
-- 2027-01-02-training-reports.rollback.sql. Instrucciones: 2027-01-02-INSTRUCCIONES-INFORMES.md

begin;

-- Informe de sesión, semana, mes natural, mesociclo o temporada. Una fila por revisión.
create table if not exists public.training_reports (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  report_key text not null,                      -- atleta:tipo:disciplina:sesión o periodo
  type text not null check (type in ('session','week','month','block','season')),
  discipline text null,
  period_start date not null,
  period_end date not null,
  tz text not null default 'Europe/Madrid',
  revision integer not null check (revision >= 1),
  algorithm_version text not null,
  cutoff_at timestamptz null,                    -- fecha de corte: nada posterior entra en el informe
  source_fingerprint text not null,              -- huella de las fuentes: sin cambios no hay revisión nueva
  generation_status text not null check (generation_status in ('completo','parcial','fallido')),
  generation_error text null,
  review_status text not null default 'draft' check (review_status in ('draft','returned','approved','discarded')),
  publication_status text not null default 'unpublished' check (publication_status in ('unpublished','published','failed','revoked','superseded')),
  report jsonb not null,                         -- evidencias, vista del atleta y anexo del entrenador (nunca la nota privada)
  edits jsonb null,                              -- ediciones humanas del titular, resumen e idea
  edited_by text null,
  edited_at timestamptz null,
  discrepancies jsonb not null default '[]'::jsonb,
  supersedes_id uuid null references public.training_reports(id) on delete set null,
  review_note text null,
  approved_by text null,
  approved_at timestamptz null,
  published_at timestamptz null,
  revoked_at timestamptz null,
  publish_error text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (athlete_id, report_key, revision),     -- unicidad también con reintentos concurrentes
  check (period_end >= period_start)
);
create index if not exists training_reports_review_idx on public.training_reports (athlete_id, review_status, publication_status);
create index if not exists training_reports_published_idx on public.training_reports (athlete_id, period_end desc) where publication_status = 'published';

-- Registro de generación, edición, aprobación, publicación y retirada (solo se añade).
create table if not exists public.training_report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.training_reports(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  report_key text not null,
  revision integer not null,
  event text not null,
  actor text null,
  detail jsonb null,
  created_at timestamptz not null default now()
);
create index if not exists training_report_events_key_idx on public.training_report_events (athlete_id, report_key, created_at);

-- Aviso dentro de la app: uno por atleta, informe y revisión. Sin correos ni notificaciones externas.
create table if not exists public.athlete_report_notices (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  report_id uuid not null references public.training_reports(id) on delete cascade,
  report_key text not null,
  revision integer not null,
  type text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz null,
  withdrawn_at timestamptz null,
  unique (athlete_id, report_key, revision)
);

-- Referencias de umbral por atleta y disciplina: observación → aceptada por el entrenador. Las correcciones
-- crean otra fila (supersedes_id) y la anterior queda como 'superseded'; nada se borra.
create table if not exists public.threshold_observations (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  discipline text not null check (discipline in ('run','trail','ride','swim')),
  indicator text not null check (indicator in ('LT1','LT2','VT1','VT2','FTP','CP','CS','THRESHOLD_CONFIG','LTHR_CONFIG','THRESHOLD_ESTIMATE','EFFICIENCY_HR')),
  method text null,                              -- p. ej. lactato en sangre, ventilatorio, test de 20 min
  protocol text null,
  protocol_version text null,
  effective_date date not null,                  -- fecha de la medición (no la de importación)
  recorded_at timestamptz not null default now(),
  recorded_by text null,
  source text null,
  terrain text null,
  unit text not null check (unit in ('s_km','w','ppm','m_s')),
  value numeric not null,                        -- sin redondear
  pace_s_km numeric null,
  power_w numeric null,
  hr_ppm numeric null,
  ref_hr numeric null,
  conditions text null,
  quality text not null default 'valida',
  limitations text null,
  evidence text null,
  status text not null default 'observation' check (status in ('observation','accepted','superseded','rejected')),
  approved_by text null,
  approved_at timestamptz null,
  valid_from date null,
  supersedes_id uuid null references public.threshold_observations(id) on delete set null
);
create index if not exists threshold_observations_idx on public.threshold_observations (athlete_id, discipline, indicator, effective_date);

alter table public.training_reports enable row level security;
alter table public.training_report_events enable row level security;
alter table public.athlete_report_notices enable row level security;
alter table public.threshold_observations enable row level security;

commit;
