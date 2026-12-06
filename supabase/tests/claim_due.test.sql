-- Comprobación manual (SQL Editor): la segunda reclamación no devuelve filas ya reclamadas.
begin;
select plan(1);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
insert into public.scheduled_notification (user_id, fire_at, kind, title, body)
values ('00000000-0000-0000-0000-00000000000a', now() - interval '1 minute', 'agua', 'Agua', 'x');
select count(*) from public.claim_due(now());
select is((select count(*) from public.claim_due(now()))::int, 0, 'segunda reclamación vacía');
select * from finish();
rollback;
