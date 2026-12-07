-- Energía activa (kcal) y minutos de ejercicio de Salud; año de nacimiento para el metabolismo basal.
alter table public.health_daily add column active_kcal numeric(6,1), add column exercise_min int;
alter table public.settings add column birth_year int check (birth_year between 1920 and 2015);
