-- ============================================================================
-- e.fit (powered by evolves) — Schema Inicial & Políticas RLS
-- Execute no SQL Editor do projeto Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Função utilitária para atualizar updated_at automaticamente
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  avatar_url text,
  goal text check (goal in ('hypertrophy', 'strength', 'endurance', 'fat_loss', 'general_fitness')),
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  sex text check (sex in ('male', 'female')),
  age_years smallint check (age_years between 13 and 100),
  height_cm numeric(5, 1) check (height_cm between 100 and 250),
  weight_kg numeric(6, 2) check (weight_kg between 25 and 400),
  activity_level text check (activity_level in ('light', 'moderate', 'heavy')),
  account_type text not null default 'user' check (account_type in ('user', 'personal', 'student')),
  water_goal_ml integer check (water_goal_ml between 250 and 10000),
  equipment text[] not null default '{}',
  notification_preferences jsonb not null default '{"workout_reminders": false, "rest_timer_sound": true}'::jsonb,
  onboarding_done boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Keep compatibility with early installations that named the auth link user_id.
-- The canonical profile key is id, matching auth.users.id and the RLS policies below.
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

alter table public.profiles add column if not exists sex text check (sex in ('male', 'female'));
alter table public.profiles add column if not exists age_years smallint check (age_years between 13 and 100);
alter table public.profiles add column if not exists height_cm numeric(5, 1) check (height_cm between 100 and 250);
alter table public.profiles add column if not exists weight_kg numeric(6, 2) check (weight_kg between 25 and 400);
alter table public.profiles add column if not exists activity_level text check (activity_level in ('light', 'moderate', 'heavy'));
alter table public.profiles add column if not exists water_goal_ml integer check (water_goal_ml between 250 and 10000);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Trigger para criar perfil automaticamente ao registrar usuário
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. exercises
-- ----------------------------------------------------------------------------
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  muscle_group text not null,
  description text,
  instructions text,
  image_url text,
  equipment text,
  is_custom boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_exercises_user_id on public.exercises(user_id);
create index if not exists idx_exercises_muscle_group on public.exercises(muscle_group);

-- ----------------------------------------------------------------------------
-- 3. workouts
-- ----------------------------------------------------------------------------
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  estimated_duration_min integer not null default 45 check (estimated_duration_min >= 0),
  source text not null default 'custom' check (source in ('custom', 'template', 'ai')),
  tags text[] not null default '{}',
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workouts_user_id on public.workouts(user_id);

drop trigger if exists trg_workouts_updated_at on public.workouts;
create trigger trg_workouts_updated_at
  before update on public.workouts
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. workout_exercises
-- ----------------------------------------------------------------------------
create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  exercise_name text not null,
  muscle_group text not null,
  order_index integer not null default 0,
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workout_exercises_workout_id on public.workout_exercises(workout_id);

-- ----------------------------------------------------------------------------
-- 5. workout_sets
-- ----------------------------------------------------------------------------
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  order_index integer not null default 0,
  set_type text not null default 'work' check (set_type in ('warmup', 'feeder', 'work', 'top')),
  target_reps integer not null default 10 check (target_reps >= 0),
  target_reps_min integer,
  target_reps_max integer,
  target_weight_kg numeric(7, 2) not null default 0 check (target_weight_kg >= 0),
  rest_seconds integer not null default 90 check (rest_seconds >= 0),
  rpe_target numeric(3, 1),
  rir_target numeric(3, 1),
  tempo_under_tension text,
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.workout_sets add column if not exists rir_target numeric(3, 1);
alter table public.workout_sets add column if not exists tempo_under_tension text;
alter table public.workout_sets add column if not exists target_reps_min integer;
alter table public.workout_sets add column if not exists target_reps_max integer;
alter table public.workout_sets drop constraint if exists workout_sets_rep_range_check;
alter table public.workout_sets add constraint workout_sets_rep_range_check check (
  (target_reps_min is null and target_reps_max is null)
  or (target_reps_min is not null and target_reps_max is not null and target_reps_min > 0 and target_reps_max >= target_reps_min)
);

create index if not exists idx_workout_sets_exercise_id on public.workout_sets(workout_exercise_id);

-- ----------------------------------------------------------------------------
-- 6. workout_sessions
-- ----------------------------------------------------------------------------
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_id uuid references public.workouts(id) on delete set null,
  workout_name text not null,
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'cancelled')),
  total_volume_kg numeric(10, 2) not null default 0 check (total_volume_kg >= 0),
  rpe_overall numeric(3, 1),
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workout_sessions_user_id on public.workout_sessions(user_id);
create index if not exists idx_workout_sessions_started_at on public.workout_sessions(started_at desc);

-- ----------------------------------------------------------------------------
-- 7. session_sets
-- ----------------------------------------------------------------------------
create table if not exists public.session_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  workout_set_id uuid references public.workout_sets(id) on delete set null,
  workout_exercise_id uuid references public.workout_exercises(id) on delete set null,
  exercise_name text not null,
  muscle_group text not null,
  set_type text not null default 'work' check (set_type in ('warmup', 'feeder', 'work', 'top')),
  order_index integer not null default 0,
  actual_reps integer not null default 0 check (actual_reps >= 0),
  target_reps_target integer,
  target_reps_min integer,
  target_reps_max integer,
  actual_weight_kg numeric(7, 2) not null default 0 check (actual_weight_kg >= 0),
  completed boolean not null default false,
  rest_seconds integer not null default 90 check (rest_seconds >= 0),
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_session_sets_session_id on public.session_sets(session_id);

alter table public.session_sets add column if not exists target_reps_target integer;
alter table public.session_sets add column if not exists target_reps_min integer;
alter table public.session_sets add column if not exists target_reps_max integer;
alter table public.session_sets drop constraint if exists session_sets_rep_range_check;
alter table public.session_sets add constraint session_sets_rep_range_check check (
  (target_reps_min is null and target_reps_max is null)
  or (target_reps_min is not null and target_reps_max is not null and target_reps_min > 0 and target_reps_max >= target_reps_min)
);

-- ----------------------------------------------------------------------------
-- 8. weekly_routines
-- ----------------------------------------------------------------------------
create table if not exists public.weekly_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0=Segunda .. 6=Domingo
  routine_type text not null default 'rest' check (routine_type in ('rest', 'workout', 'cardio', 'mobility', 'assessment')),
  workout_id uuid references public.workouts(id) on delete set null,
  label text,
  order_index integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_weekly_routines_user_id on public.weekly_routines(user_id);

drop trigger if exists trg_weekly_routines_updated_at on public.weekly_routines;
create trigger trg_weekly_routines_updated_at
  before update on public.weekly_routines
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. diets
-- ----------------------------------------------------------------------------
create table if not exists public.diets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_diets_user_id on public.diets(user_id);

drop trigger if exists trg_diets_updated_at on public.diets;
create trigger trg_diets_updated_at
  before update on public.diets
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. diet_meals
-- ----------------------------------------------------------------------------
create table if not exists public.diet_meals (
  id uuid primary key default gen_random_uuid(),
  diet_id uuid not null references public.diets(id) on delete cascade,
  name text not null,
  time text not null default '08:00',
  icon text not null default 'coffee',
  notes text,
  training_days_only boolean not null default false,
  order_index integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_diet_meals_diet_id on public.diet_meals(diet_id);

-- ----------------------------------------------------------------------------
-- 11. meal_ingredients
-- ----------------------------------------------------------------------------
create table if not exists public.meal_ingredients (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.diet_meals(id) on delete cascade,
  category text not null,
  order_index integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_meal_ingredients_meal_id on public.meal_ingredients(meal_id);

-- ----------------------------------------------------------------------------
-- 12. ingredient_variants
-- ----------------------------------------------------------------------------
create table if not exists public.ingredient_variants (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.meal_ingredients(id) on delete cascade,
  name text not null,
  quantity numeric(8, 2) not null default 0 check (quantity >= 0),
  unit text not null default 'g' check (unit in ('g', 'ml', 'un', 'col')),
  calories numeric(7, 2) default 0,
  protein_g numeric(6, 2) default 0,
  carbs_g numeric(6, 2) default 0,
  fat_g numeric(6, 2) default 0,
  is_default boolean not null default false,
  order_index integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ingredient_variants_ingredient_id on public.ingredient_variants(ingredient_id);

-- ----------------------------------------------------------------------------
-- 13. body_metrics
-- ----------------------------------------------------------------------------
create table if not exists public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null default current_date,
  weight_kg numeric(5, 2) check (weight_kg >= 0),
  body_fat_pct numeric(4, 1) check (body_fat_pct >= 0 and body_fat_pct <= 100),
  abdomen_cm numeric(5, 1) check (abdomen_cm >= 0),
  waist_cm numeric(5, 1) check (waist_cm >= 0),
  chest_cm numeric(5, 1) check (chest_cm >= 0),
  shoulders_cm numeric(5, 1) check (shoulders_cm >= 0),
  hip_cm numeric(5, 1) check (hip_cm >= 0),
  neck_cm numeric(5, 1) check (neck_cm >= 0),
  biceps_right_cm numeric(5, 1) check (biceps_right_cm >= 0),
  biceps_left_cm numeric(5, 1) check (biceps_left_cm >= 0),
  forearm_right_cm numeric(5, 1) check (forearm_right_cm >= 0),
  forearm_left_cm numeric(5, 1) check (forearm_left_cm >= 0),
  thigh_right_cm numeric(5, 1) check (thigh_right_cm >= 0),
  thigh_left_cm numeric(5, 1) check (thigh_left_cm >= 0),
  calf_right_cm numeric(5, 1) check (calf_right_cm >= 0),
  calf_left_cm numeric(5, 1) check (calf_left_cm >= 0),
  notes text,
  photo_url text,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.body_metrics
  add column if not exists waist_cm numeric(5, 1) check (waist_cm >= 0);

create index if not exists idx_body_metrics_user_id_date on public.body_metrics(user_id, date desc);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Isolamento estrito por auth.uid()
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.session_sets enable row level security;
alter table public.weekly_routines enable row level security;
alter table public.diets enable row level security;
alter table public.diet_meals enable row level security;
alter table public.meal_ingredients enable row level security;
alter table public.ingredient_variants enable row level security;
alter table public.body_metrics enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- exercises (catálogo público não-customizado + exercícios customizados isolados por usuário)
drop policy if exists "exercises_select_public_or_own" on public.exercises;
create policy "exercises_select_public_or_own" on public.exercises
  for select using (
    (user_id is null and is_custom = false) or auth.uid() = user_id
  );
drop policy if exists "exercises_insert_own" on public.exercises;
create policy "exercises_insert_own" on public.exercises
  for insert with check (auth.uid() = user_id and is_custom = true);
drop policy if exists "exercises_update_own" on public.exercises;
create policy "exercises_update_own" on public.exercises
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "exercises_delete_own" on public.exercises;
create policy "exercises_delete_own" on public.exercises
  for delete using (auth.uid() = user_id);

-- workouts
drop policy if exists "workouts_select_own" on public.workouts;
create policy "workouts_select_own" on public.workouts
  for select using (auth.uid() = user_id);
drop policy if exists "workouts_insert_own" on public.workouts;
create policy "workouts_insert_own" on public.workouts
  for insert with check (auth.uid() = user_id);
drop policy if exists "workouts_update_own" on public.workouts;
create policy "workouts_update_own" on public.workouts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "workouts_delete_own" on public.workouts;
create policy "workouts_delete_own" on public.workouts
  for delete using (auth.uid() = user_id);

-- workout_exercises
drop policy if exists "workout_exercises_all_own" on public.workout_exercises;
create policy "workout_exercises_all_own" on public.workout_exercises
  for all
  using (
    exists (
      select 1 from public.workouts w
      where w.id = workout_exercises.workout_id and w.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.workouts w
      where w.id = workout_exercises.workout_id and w.user_id = auth.uid()
    )
  );

-- workout_sets
drop policy if exists "workout_sets_all_own" on public.workout_sets;
create policy "workout_sets_all_own" on public.workout_sets
  for all
  using (
    exists (
      select 1
      from public.workout_exercises we
      join public.workouts w on w.id = we.workout_id
      where we.id = workout_sets.workout_exercise_id and w.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.workout_exercises we
      join public.workouts w on w.id = we.workout_id
      where we.id = workout_sets.workout_exercise_id and w.user_id = auth.uid()
    )
  );

-- workout_sessions
drop policy if exists "workout_sessions_all_own" on public.workout_sessions;
create policy "workout_sessions_all_own" on public.workout_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- session_sets
drop policy if exists "session_sets_all_own" on public.session_sets;
create policy "session_sets_all_own" on public.session_sets
  for all
  using (
    exists (
      select 1 from public.workout_sessions ws
      where ws.id = session_sets.session_id and ws.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.workout_sessions ws
      where ws.id = session_sets.session_id and ws.user_id = auth.uid()
    )
  );

-- weekly_routines
drop policy if exists "weekly_routines_all_own" on public.weekly_routines;
create policy "weekly_routines_all_own" on public.weekly_routines
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- diets
drop policy if exists "diets_all_own" on public.diets;
create policy "diets_all_own" on public.diets
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- diet_meals
drop policy if exists "diet_meals_all_own" on public.diet_meals;
create policy "diet_meals_all_own" on public.diet_meals
  for all
  using (
    exists (
      select 1 from public.diets d
      where d.id = diet_meals.diet_id and d.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.diets d
      where d.id = diet_meals.diet_id and d.user_id = auth.uid()
    )
  );

-- meal_ingredients
drop policy if exists "meal_ingredients_all_own" on public.meal_ingredients;
create policy "meal_ingredients_all_own" on public.meal_ingredients
  for all
  using (
    exists (
      select 1
      from public.diet_meals dm
      join public.diets d on d.id = dm.diet_id
      where dm.id = meal_ingredients.meal_id and d.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.diet_meals dm
      join public.diets d on d.id = dm.diet_id
      where dm.id = meal_ingredients.meal_id and d.user_id = auth.uid()
    )
  );

-- ingredient_variants
drop policy if exists "ingredient_variants_all_own" on public.ingredient_variants;
create policy "ingredient_variants_all_own" on public.ingredient_variants
  for all
  using (
    exists (
      select 1
      from public.meal_ingredients mi
      join public.diet_meals dm on dm.id = mi.meal_id
      join public.diets d on d.id = dm.diet_id
      where mi.id = ingredient_variants.ingredient_id and d.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.meal_ingredients mi
      join public.diet_meals dm on dm.id = mi.meal_id
      join public.diets d on d.id = dm.diet_id
      where mi.id = ingredient_variants.ingredient_id and d.user_id = auth.uid()
    )
  );

-- body_metrics
drop policy if exists "body_metrics_all_own" on public.body_metrics;
create policy "body_metrics_all_own" on public.body_metrics
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
