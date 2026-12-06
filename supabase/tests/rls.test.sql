-- Comprobación manual de RLS (pegar en el SQL Editor de Supabase; todo se deshace al final).
begin;
select plan(3);
-- usuarios ficticios
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local'), ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
insert into public.week_plan (week_start) values ('2026-12-07');
insert into public.activity (week_plan_id, day, kind) select id, '2026-12-08', 'crossfit' from public.week_plan;
insert into public.health_daily (day, steps) values ('2026-12-07', 100);
select throws_ok($$ insert into public.health_daily (day, steps) values ('2026-12-07', 200) $$, '23505', null, 'health_daily único por día');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*) from public.activity)::int, 0, 'B no ve actividades de A');
select is((select count(*) from public.health_daily)::int, 0, 'B no ve la salud de A');
select * from finish();
rollback;
