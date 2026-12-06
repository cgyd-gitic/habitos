-- Comprobación manual del guardado atómico (SQL Editor; todo se deshace al final).
begin;
select plan(5);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select public.save_week('2026-12-07', '[{"day":"2026-12-08","kind":"crossfit","start_time":"07:00","end_time":"08:00","optional":false,"block_id":null,"details":{}}]', '[{"day":"2026-12-08","kind":"festivo"}]');
select is((select count(*) from public.activity)::int, 1, 'guarda la actividad');
select public.save_week('2026-12-07', '[{"day":"2026-12-09","kind":"trabajo"},{"day":"2026-12-10","kind":"cirugia","start_time":"08:00","end_time":"24:00"}]', '[]');
select is((select version from public.week_plan where week_start = '2026-12-07'), 2, 'sube la versión');
select is((select count(*) from public.activity)::int, 2, 'reemplaza las actividades');
select is((select count(*) from public.day_context)::int, 0, 'quita el festivo');
-- Un dato inválido aborta todo: la semana queda como estaba.
select throws_ok($$ select public.save_week('2026-12-07', '[{"day":"2026-12-09","kind":"inventado"}]', '[]') $$, '23514');
select * from finish();
rollback;
