-- Últimos envíos en bruto del Atajo de Salud, para poder comprobar qué manda el iPhone.
-- Solo los escribe la función ingest-health (service_role); se guardan 7 días.
create table public.health_ingest_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  raw text not null,
  summary jsonb,
  created_at timestamptz not null default now()
);
alter table public.health_ingest_log enable row level security;
create policy owner_read on public.health_ingest_log for select using (user_id = auth.uid());
revoke insert, update, delete on public.health_ingest_log from authenticated;
