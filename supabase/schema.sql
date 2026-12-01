-- Kalorien-Tracker: Datenbank-Tabellen
-- In Supabase: SQL Editor -> New query -> alles einfügen -> Run

create table if not exists public.foods (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text default '',
  name text not null,
  unit text not null check (unit in ('g', 'stk')),
  grams numeric,
  kcal numeric not null,
  protein numeric,
  carbs numeric,
  fat numeric,
  fiber numeric,
  barcode text,
  created_at timestamptz default now()
);

create table if not exists public.food_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  food_id uuid,
  name text not null,
  unit text not null,
  amount numeric not null default 1,
  kcal numeric not null,
  meal text,
  protein numeric,
  carbs numeric,
  fat numeric,
  fiber numeric,
  created_at timestamptz default now()
);

create table if not exists public.activities (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  type text not null,
  duration_min numeric,
  steps integer,
  kcal numeric not null default 0,
  note text,
  created_at timestamptz default now()
);

create table if not exists public.days (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  steps integer,
  unique (user_id, date)
);

create table if not exists public.body_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  weight numeric,
  body_fat numeric,
  waist numeric,
  note text,
  created_at timestamptz default now()
);

create table if not exists public.settings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade unique,
  data jsonb not null default '{}'::jsonb
);

-- Jeder sieht und ändert nur seine eigenen Daten
do $$
declare t text;
begin
  foreach t in array array['foods','food_entries','activities','days','body_logs','settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "eigene Daten" on public.%I', t);
    execute format('create policy "eigene Daten" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_idx', t);
  end loop;
end $$;
