-- Kalorien-Tracker Update 2: Makros (Eiweiß, Kohlenhydrate, Fett) und Barcode
-- In Supabase: SQL Editor -> New query -> alles einfügen -> Run
alter table public.foods add column if not exists protein numeric;
alter table public.foods add column if not exists carbs numeric;
alter table public.foods add column if not exists fat numeric;
alter table public.foods add column if not exists barcode text;
alter table public.food_entries add column if not exists protein numeric;
alter table public.food_entries add column if not exists carbs numeric;
alter table public.food_entries add column if not exists fat numeric;
