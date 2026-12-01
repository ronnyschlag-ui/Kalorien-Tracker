-- Kalorien-Tracker Update 3: Ballaststoffe
-- In Supabase: SQL Editor -> New query -> alles einfügen -> Run
alter table public.foods add column if not exists fiber numeric;
alter table public.food_entries add column if not exists fiber numeric;
