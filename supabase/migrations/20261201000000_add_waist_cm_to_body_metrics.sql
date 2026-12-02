-- Stores waist independently from the existing abdomen measurement.
-- Existing body_metrics RLS policies continue to isolate each user's records.
alter table public.body_metrics
  add column if not exists waist_cm numeric(5, 1) check (waist_cm >= 0);
