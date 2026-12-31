-- PisteLab Pro — Supabase Cloud Sync Schema
-- Voer dit script éénmalig uit in Supabase → SQL Editor om cloud-sync tussen al je toestellen te activeren.

create table if not exists public.athletes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.lab_tests (
  id text primary key,
  athlete_id text not null references public.athletes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  test_date text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.coach_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_athletes_user on public.athletes(user_id);
create index if not exists idx_tests_user_athlete on public.lab_tests(user_id, athlete_id);

alter table public.athletes enable row level security;
alter table public.lab_tests enable row level security;
alter table public.coach_settings enable row level security;

create policy "Coach owns athletes" on public.athletes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Coach owns lab_tests" on public.lab_tests
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Coach owns settings" on public.coach_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
