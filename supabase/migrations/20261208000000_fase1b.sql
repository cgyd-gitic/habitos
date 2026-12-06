-- Fase 1b: guardado atómico, bebidas y suplementos.

-- Guardar la semana en una sola transacción (RLS aplica: security invoker).
create or replace function public.save_week(p_week_start date, p_activities jsonb, p_contexts jsonb)
returns public.week_plan
language plpgsql security invoker set search_path = public as $$
declare v_plan public.week_plan;
begin
  insert into public.week_plan (week_start, version) values (p_week_start, 1)
  on conflict (user_id, week_start) do update set version = public.week_plan.version + 1
  returning * into v_plan;

  delete from public.activity where week_plan_id = v_plan.id;
  insert into public.activity (week_plan_id, day, kind, start_time, end_time, optional, block_id, details, sort)
  select v_plan.id, (a->>'day')::date, a->>'kind',
         nullif(a->>'start_time', '')::time, nullif(a->>'end_time', '')::time,
         coalesce((a->>'optional')::boolean, false), nullif(a->>'block_id', ''),
         coalesce(a->'details', '{}'::jsonb), (t.ord - 1)::int
  from jsonb_array_elements(coalesce(p_activities, '[]'::jsonb)) with ordinality as t(a, ord);

  delete from public.day_context where day between p_week_start and p_week_start + 6;
  insert into public.day_context (day, kind)
  select (c->>'day')::date, c->>'kind'
  from jsonb_array_elements(coalesce(p_contexts, '[]'::jsonb)) c
  where (c->>'day')::date between p_week_start and p_week_start + 6;

  return v_plan;
end $$;

create or replace function public.save_me_time(p_week_start date, p_items jsonb)
returns void
language plpgsql security invoker set search_path = public as $$
begin
  delete from public.me_time where day between p_week_start and p_week_start + 6;
  insert into public.me_time (day, start_at, label)
  select (m->>'day')::date, (m->>'start_at')::time, coalesce(nullif(m->>'label', ''), 'Tiempo para ti')
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) m;
end $$;

revoke all on function public.save_week(date, jsonb, jsonb) from public, anon;
revoke all on function public.save_me_time(date, jsonb) from public, anon;
grant execute on function public.save_week(date, jsonb, jsonb) to authenticated;
grant execute on function public.save_me_time(date, jsonb) to authenticated;

-- Bebidas: el registro de agua guarda qué se bebió y su cafeína.
alter table public.water_log add column drink text not null default 'agua';
alter table public.water_log add column caffeine_mg int not null default 0 check (caffeine_mg between 0 and 1000);

-- Suplementos.
create table public.supplement (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 60),
  dose text not null default '' check (length(dose) <= 40),
  moment text not null check (moment in ('desayuno','pre_entreno','post_entreno','comida','cena','dormir')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.supplement enable row level security;
create policy owner_all on public.supplement for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Suplementos tomados (cola sin conexión: idempotente por client_id).
create table public.supplement_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  supplement_id uuid not null references public.supplement on delete cascade,
  day date not null,
  taken_at timestamptz not null default now(),
  client_id text not null unique,
  created_at timestamptz not null default now()
);
create index supplement_log_user_day on public.supplement_log (user_id, day);
alter table public.supplement_log enable row level security;
create policy owner_all on public.supplement_log for all using (user_id = auth.uid()) with check (user_id = auth.uid());
