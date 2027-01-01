-- Reversión de 2027-01-01-athlete-experience.sql. NO borra datos: renombra las tablas nuevas con el sufijo
-- _backup_20270101 para que lo que los atletas escribieron se pueda recuperar. La app vuelve a mostrar
-- «pendiente de activar» en esos campos (responde 503 pending_migration) y nada más cambia: ninguna tabla
-- existente depende de ellas. Antes, apaga la experiencia nueva (RUNFLOW_UI_MOVIL=off) y reinicia el servicio.
-- Instrucciones completas: docs/migrations/2027-01-01-INSTRUCCIONES.md
begin;
alter table if exists public.athlete_lesson_progress rename to athlete_lesson_progress_backup_20270101;
alter table if exists public.athlete_wellness rename to athlete_wellness_backup_20270101;
alter table if exists public.athlete_session_reflections rename to athlete_session_reflections_backup_20270101;
commit;

-- Borrado definitivo: SOLO cuando se haya comprobado que la copia no hace falta (paso 5 de las instrucciones).
-- drop table if exists public.athlete_lesson_progress_backup_20270101;
-- drop table if exists public.athlete_wellness_backup_20270101;
-- drop table if exists public.athlete_session_reflections_backup_20270101;
