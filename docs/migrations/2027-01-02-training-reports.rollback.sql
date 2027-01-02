-- Reversión de 2027-01-02-training-reports.sql. NO borra registros: renombra las cuatro tablas con el sufijo
-- _backup_20270102. Antes: RUNFLOW_REPORTS=off y reiniciar el servicio (la app sigue igual; los atletas dejan de ver
-- «Mis informes» y el entrenador la bandeja). Ninguna tabla existente depende de estas.
begin;
alter table if exists public.athlete_report_notices rename to athlete_report_notices_backup_20270102;
alter table if exists public.training_report_events rename to training_report_events_backup_20270102;
alter table if exists public.training_reports rename to training_reports_backup_20270102;
alter table if exists public.threshold_observations rename to threshold_observations_backup_20270102;
commit;

-- Comprobación tras revertir (solo lectura): deben aparecer las cuatro copias con el mismo número de filas que antes.
-- select 'training_reports' t, count(*) from public.training_reports_backup_20270102
-- union all select 'training_report_events', count(*) from public.training_report_events_backup_20270102
-- union all select 'athlete_report_notices', count(*) from public.athlete_report_notices_backup_20270102
-- union all select 'threshold_observations', count(*) from public.threshold_observations_backup_20270102;

-- Borrado definitivo: SOLO cuando Urtzi confirme que las copias no hacen falta.
-- drop table if exists public.athlete_report_notices_backup_20270102, public.training_report_events_backup_20270102,
--   public.training_reports_backup_20270102, public.threshold_observations_backup_20270102;
