-- Marks a diet meal as occurring only on planned workout days.
-- Existing meals remain everyday meals through the false default.
alter table public.diet_meals
  add column if not exists training_days_only boolean not null default false;

comment on column public.diet_meals.training_days_only is
  'When true, shopping quantities scale by distinct workout days in weekly_routines.';
