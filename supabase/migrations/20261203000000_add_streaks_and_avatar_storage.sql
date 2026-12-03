-- Ofensiva por ação real, uma contagem máxima por usuário/data local.
create table if not exists public.user_streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_action_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_streak_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  workout_completed boolean not null default false,
  diet_interacted boolean not null default false,
  rest_confirmed boolean not null default false,
  counted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

alter table public.user_streaks enable row level security;
alter table public.user_streak_days enable row level security;
drop policy if exists "user_streaks_select_own" on public.user_streaks;
create policy "user_streaks_select_own" on public.user_streaks for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "user_streak_days_select_own" on public.user_streak_days;
create policy "user_streak_days_select_own" on public.user_streak_days for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.user_streaks, public.user_streak_days from anon, authenticated;
grant select on public.user_streaks, public.user_streak_days to authenticated;

drop function if exists public.record_streak_action(text, date);
create or replace function public.record_streak_action(p_action text, p_local_date date, p_timezone text default 'UTC')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_last_date date;
  v_current integer;
  v_best integer;
  v_counted boolean := false;
  v_advanced boolean := false;
  v_stale boolean := false;
  v_weekday integer;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_action is null or p_action not in ('workout', 'diet', 'rest') then raise exception 'Invalid streak action'; end if;
  if p_local_date is null or p_local_date < current_date - 1 or p_local_date > current_date + 1 then
    raise exception 'Invalid local date';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'Invalid timezone';
  end if;
  if p_action = 'workout' and not exists (
    select 1 from public.workout_sessions s
    where s.user_id = v_user_id and s.status = 'completed'
      and (s.completed_at at time zone p_timezone)::date = p_local_date
  ) then
    raise exception 'Complete a workout before recording this action';
  end if;
  if p_action = 'rest' then
    v_weekday := extract(isodow from p_local_date)::integer - 1;
    if exists (
      select 1 from public.weekly_routines r
      where r.user_id = v_user_id and r.weekday = v_weekday and r.routine_type <> 'rest'
    ) then
      raise exception 'This day is not configured as a rest day';
    end if;
  end if;

  insert into public.user_streaks(user_id) values (v_user_id) on conflict (user_id) do nothing;
  select last_action_date, current_streak, best_streak
    into v_last_date, v_current, v_best
    from public.user_streaks where user_id = v_user_id for update;

  if v_last_date is not null and p_local_date < v_last_date then
    v_stale := true;
  else
    select counted into v_counted from public.user_streak_days
      where user_id = v_user_id and local_date = p_local_date for update;

    insert into public.user_streak_days(user_id, local_date, workout_completed, diet_interacted, rest_confirmed)
    values (
      v_user_id, p_local_date,
      p_action = 'workout', p_action = 'diet', p_action = 'rest'
    )
    on conflict (user_id, local_date) do update set
      workout_completed = public.user_streak_days.workout_completed or excluded.workout_completed,
      diet_interacted = public.user_streak_days.diet_interacted or excluded.diet_interacted,
      rest_confirmed = public.user_streak_days.rest_confirmed or excluded.rest_confirmed;

    if not coalesce(v_counted, false) then
      if v_last_date = p_local_date - 1 then
        v_current := v_current + 1;
      elsif v_last_date = p_local_date then
        v_current := greatest(v_current, 1);
      else
        v_current := 1;
      end if;
      v_best := greatest(v_best, v_current);
      v_last_date := p_local_date;
      v_advanced := true;
      update public.user_streak_days set counted = true where user_id = v_user_id and local_date = p_local_date;
      update public.user_streaks set current_streak = v_current, best_streak = v_best,
        last_action_date = v_last_date, updated_at = now() where user_id = v_user_id;
    end if;
  end if;

  return jsonb_build_object(
    'current_streak', case when v_last_date < current_date - 1 then 0 else coalesce(v_current, 0) end,
    'best_streak', coalesce(v_best, 0),
    'last_action_date', v_last_date,
    'advanced', v_advanced,
    'already_counted', not v_advanced and not v_stale
  );
end;
$$;

revoke all on function public.record_streak_action(text, date, text) from public, anon;
grant execute on function public.record_streak_action(text, date, text) to authenticated;

-- Bucket público para leitura de fotos de perfil; escrita limitada à pasta do próprio UID.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "avatars_insert_own_folder" on storage.objects;
create policy "avatars_insert_own_folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars_update_own_folder" on storage.objects;
create policy "avatars_update_own_folder" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars_delete_own_folder" on storage.objects;
create policy "avatars_delete_own_folder" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
