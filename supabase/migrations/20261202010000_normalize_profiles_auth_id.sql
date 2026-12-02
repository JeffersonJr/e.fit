-- Canonicalize early profile tables that used user_id instead of id.
-- Existing dependencies (primary key, foreign key, and RLS expressions) follow the rename.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'user_id'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'id'
  ) then
    alter table public.profiles rename column user_id to id;
  end if;
end $$;

alter table public.profiles
  add column if not exists sex text check (sex in ('male', 'female')),
  add column if not exists age_years smallint check (age_years between 13 and 100),
  add column if not exists height_cm numeric(5, 1) check (height_cm between 100 and 250),
  add column if not exists weight_kg numeric(6, 2) check (weight_kg between 25 and 400),
  add column if not exists activity_level text check (activity_level in ('light', 'moderate', 'heavy'));
