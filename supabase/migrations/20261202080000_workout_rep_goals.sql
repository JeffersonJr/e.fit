-- Store fixed or ranged rep targets on workout sets and snapshot them into
-- each workout session so history remains stable if the workout is edited.
alter table public.workout_sets
  add column if not exists target_reps_min integer,
  add column if not exists target_reps_max integer;

alter table public.workout_sets
  drop constraint if exists workout_sets_rep_range_check;
alter table public.workout_sets
  add constraint workout_sets_rep_range_check check (
    (target_reps_min is null and target_reps_max is null)
    or (
      target_reps_min is not null
      and target_reps_max is not null
      and target_reps_min > 0
      and target_reps_max >= target_reps_min
    )
  );

alter table public.session_sets
  add column if not exists target_reps_target integer,
  add column if not exists target_reps_min integer,
  add column if not exists target_reps_max integer;

-- Backfill fixed goals for existing history from the original workout set.
update public.session_sets ss
set target_reps_target = ws.target_reps
from public.workout_sets ws
where ss.workout_set_id = ws.id
  and ss.target_reps_target is null;

update public.session_sets ss
set target_reps_min = ws.target_reps_min,
    target_reps_max = ws.target_reps_max
from public.workout_sets ws
where ss.workout_set_id = ws.id
  and ss.target_reps_min is null
  and ws.target_reps_min is not null;

alter table public.session_sets
  drop constraint if exists session_sets_rep_range_check;
alter table public.session_sets
  add constraint session_sets_rep_range_check check (
    (target_reps_min is null and target_reps_max is null)
    or (
      target_reps_min is not null
      and target_reps_max is not null
      and target_reps_min > 0
      and target_reps_max >= target_reps_min
    )
  );
