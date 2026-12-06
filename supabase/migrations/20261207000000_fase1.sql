-- Fase 1: semana, Salud, agua, Presente y avisos. Un único usuario; RLS en todas las tablas.

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  sex text check (sex in ('m','f')),
  height_cm int check (height_cm between 120 and 230),
  fallback_weight_kg numeric(5,1) check (fallback_weight_kg between 30 and 250),
  wake_time time not null default '06:15',
  disconnect_time time not null default '22:00',
  work_start time not null default '08:30',
  work_end time not null default '18:00',
  rules jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.week_template (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  activities jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, weekday)
);

create table public.week_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  version int not null default 1,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_plan_id uuid not null references public.week_plan on delete cascade,
  day date not null,
  kind text not null check (kind in ('crossfit','cf_equipo','fuerza','gimnasticos','piscina','entreno_libre','trabajo','clase','cirugia','congreso')),
  start_time time,
  end_time time,
  optional boolean not null default false,
  block_id text,
  details jsonb not null default '{}'::jsonb,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index activity_user_day on public.activity (user_id, day);
create index activity_plan on public.activity (week_plan_id);

create table public.day_context (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  kind text not null check (kind in ('festivo','vacaciones')),
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

create table public.health_daily (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  steps int, sleep_min int, rhr int, hrv_ms numeric, weight_kg numeric(5,1), fat_pct numeric(4,1),
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

create table public.health_workout (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null,
  type text not null,
  avg_hr int,
  source text,
  created_at timestamptz not null default now(),
  unique (user_id, start_at, type)
);
create index health_workout_user_start on public.health_workout (user_id, start_at);

create table public.water_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  ml int not null check (ml > 0 and ml <= 2000),
  logged_at timestamptz not null default now(),
  client_id text not null unique,
  created_at timestamptz not null default now()
);
create index water_log_user_day on public.water_log (user_id, day);

create table public.person (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  every_days int not null check (every_days between 1 and 90),
  created_at timestamptz not null default now()
);

create table public.contact_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  person_id uuid not null references public.person on delete cascade,
  at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.me_time (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  start_at time not null,
  label text not null default 'Tiempo para ti',
  created_at timestamptz not null default now()
);

create table public.push_subscription (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.scheduled_notification (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  fire_at timestamptz not null,
  kind text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','sending','sent','cancelled','failed')),
  created_at timestamptz not null default now(),
  unique (user_id, fire_at, kind)
);
create index scheduled_notification_due on public.scheduled_notification (status, fire_at);

create table public.snooze (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  until timestamptz not null,
  created_at timestamptz not null default now()
);

-- RLS: cada fila solo es visible y editable por su dueño.
do $$
declare t text;
begin
  foreach t in array array['settings','week_template','week_plan','activity','day_context','health_daily','health_workout',
                           'water_log','person','contact_log','me_time','push_subscription','scheduled_notification','snooze']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_all on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
