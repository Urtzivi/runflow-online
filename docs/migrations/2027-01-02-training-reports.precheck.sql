-- Verificación previa (SOLO LECTURA) para 2027-01-02-training-reports.sql. No cambia nada.
-- Resultado esperado: athletes.id = uuid; gen_random_uuid disponible; las cuatro tablas nuevas NO existen todavía;
-- la tabla athlete_session_reflections del PR 203 SÍ existe (si no, aplicar antes su migración).
select 'athletes.id' as check, data_type as value from information_schema.columns where table_schema = 'public' and table_name = 'athletes' and column_name = 'id'
union all select 'gen_random_uuid', case when exists (select 1 from pg_proc where proname = 'gen_random_uuid') then 'si' else 'NO' end
union all select 'training_reports existe', case when to_regclass('public.training_reports') is null then 'no (correcto)' else 'YA EXISTE: revisar' end
union all select 'training_report_events existe', case when to_regclass('public.training_report_events') is null then 'no (correcto)' else 'YA EXISTE: revisar' end
union all select 'athlete_report_notices existe', case when to_regclass('public.athlete_report_notices') is null then 'no (correcto)' else 'YA EXISTE: revisar' end
union all select 'threshold_observations existe', case when to_regclass('public.threshold_observations') is null then 'no (correcto)' else 'YA EXISTE: revisar' end
union all select 'athlete_session_reflections (PR 203)', case when to_regclass('public.athlete_session_reflections') is null then 'NO: aplicar antes la migración del PR 203' else 'si' end;
