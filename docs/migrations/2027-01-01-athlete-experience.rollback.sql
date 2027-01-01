-- Reversión de 2027-01-01-athlete-experience.sql. Borra SOLO las tablas nuevas (y sus datos).
-- Ninguna tabla existente depende de ellas: la app vuelve a mostrar «migración pendiente» en esos campos.
begin;
drop table if exists public.athlete_lesson_progress;
drop table if exists public.athlete_wellness;
drop table if exists public.athlete_session_reflections;
commit;
