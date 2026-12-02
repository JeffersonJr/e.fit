create schema if not exists admin_private;
revoke all on schema admin_private from public, anon, authenticated;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

create table if not exists public.user_activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  active_date date not null default (now() at time zone 'utc')::date,
  first_seen_at timestamptz not null default now(),
  last_access_at timestamptz not null default now(),
  primary key (user_id, active_date)
);
alter table public.user_activity_days enable row level security;
revoke all on public.user_activity_days from anon, authenticated;

create table if not exists public.app_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('access', 'workout', 'diet', 'measure', 'shopping', 'feedback')),
  route text,
  platform text check (platform is null or platform in ('web', 'ios', 'android')),
  occurred_at timestamptz not null default now()
);
create index if not exists app_activity_user_time_idx on public.app_activity(user_id, occurred_at desc);
alter table public.app_activity enable row level security;
revoke all on public.app_activity from anon, authenticated;

create table if not exists public.feedback_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  impression text not null check (char_length(btrim(impression)) between 2 and 5000),
  improvements text not null check (char_length(btrim(improvements)) between 2 and 5000),
  category text check (category is null or category in ('Geral', 'Treinos', 'Dieta', 'Compras', 'Métricas', 'Bug')),
  source_route text not null default '/',
  platform text not null check (platform in ('web', 'ios', 'android')),
  status text not null default 'new' check (status in ('new', 'review', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists feedback_submissions_created_idx on public.feedback_submissions(created_at desc);
alter table public.feedback_submissions enable row level security;
revoke all on public.feedback_submissions from anon, authenticated;
grant insert, select on public.feedback_submissions to authenticated;

drop policy if exists "feedback_insert_own" on public.feedback_submissions;
create policy "feedback_insert_own" on public.feedback_submissions
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "feedback_select_own" on public.feedback_submissions;
create policy "feedback_select_own" on public.feedback_submissions
  for select to authenticated using (auth.uid() = user_id);

create or replace function admin_private.is_admin()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select auth.uid() is not null and exists (
    select 1 from public.admin_users a where a.user_id = auth.uid()
  );
$$;
revoke all on function admin_private.is_admin() from public, anon, authenticated;

create or replace function admin_private.record_event(
  p_user_id uuid,
  p_action text,
  p_route text default null,
  p_platform text default null
)
returns void
language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null or p_action not in ('access', 'workout', 'diet', 'measure', 'shopping', 'feedback') then
    return;
  end if;
  insert into public.app_activity(user_id, action, route, platform)
  values (p_user_id, p_action, left(p_route, 300), p_platform);
  insert into public.user_activity_days(user_id, active_date, first_seen_at, last_access_at)
  values (p_user_id, (now() at time zone 'utc')::date, now(), now())
  on conflict (user_id, active_date) do update set last_access_at = excluded.last_access_at;
end;
$$;
revoke all on function admin_private.record_event(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.record_app_activity(
  p_action text,
  p_route text default null,
  p_platform text default null
)
returns void
language plpgsql security definer
set search_path = pg_catalog, public, auth, admin_private
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_action not in ('access', 'shopping') then raise exception 'Unsupported activity action' using errcode = '22023'; end if;
  if p_platform is not null and p_platform not in ('web', 'ios', 'android') then raise exception 'Unsupported platform' using errcode = '22023'; end if;
  perform admin_private.record_event(v_user_id, p_action, p_route, p_platform);
end;
$$;
revoke all on function public.record_app_activity(text, text, text) from public, anon;
grant execute on function public.record_app_activity(text, text, text) to authenticated;

create or replace function admin_private.capture_activity()
returns trigger
language plpgsql security definer
set search_path = pg_catalog, public, admin_private
as $$
begin
  if tg_table_name = 'feedback_submissions' then
    perform admin_private.record_event(new.user_id, tg_argv[0], new.source_route, new.platform);
  else
    perform admin_private.record_event(new.user_id, tg_argv[0], tg_argv[1], null);
  end if;
  return new;
end;
$$;
revoke all on function admin_private.capture_activity() from public, anon, authenticated;

drop trigger if exists capture_workout_activity on public.workouts;
create trigger capture_workout_activity after insert on public.workouts
for each row execute function admin_private.capture_activity('workout', '/workouts');
drop trigger if exists capture_workout_session_activity on public.workout_sessions;
create trigger capture_workout_session_activity after insert on public.workout_sessions
for each row execute function admin_private.capture_activity('workout', '/active-workout');
drop trigger if exists capture_diet_activity on public.diets;
create trigger capture_diet_activity after insert or update on public.diets
for each row execute function admin_private.capture_activity('diet', '/diet');
drop trigger if exists capture_measure_activity on public.body_metrics;
create trigger capture_measure_activity after insert on public.body_metrics
for each row execute function admin_private.capture_activity('measure', '/body-metrics');
drop trigger if exists capture_feedback_activity on public.feedback_submissions;
create trigger capture_feedback_activity after insert on public.feedback_submissions
for each row execute function admin_private.capture_activity('feedback');

create or replace function public.admin_dashboard_data(
  p_user_id uuid default null,
  p_from date default null,
  p_to date default null,
  p_action text default null
)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public, auth, admin_private
as $$
declare result jsonb;
begin
  if not admin_private.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id, 'name', p.name, 'email', u.email, 'created_at', u.created_at,
        'onboarding_done', coalesce(p.onboarding_done, false),
        'last_access_at', coalesce((select max(d.last_access_at) from public.user_activity_days d where d.user_id = u.id), u.last_sign_in_at),
        'active_days', (select count(*) from public.user_activity_days d where d.user_id = u.id)
      ) order by u.created_at desc)
      from auth.users u left join public.profiles p on p.id = u.id
    ), '[]'::jsonb),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'user_id', a.user_id, 'email', u.email, 'name', p.name,
        'action', a.action, 'route', a.route, 'platform', a.platform, 'occurred_at', a.occurred_at
      ) order by a.occurred_at desc)
      from public.app_activity a
      join auth.users u on u.id = a.user_id
      left join public.profiles p on p.id = a.user_id
      where (p_user_id is null or a.user_id = p_user_id)
        and (p_from is null or a.occurred_at::date >= p_from)
        and (p_to is null or a.occurred_at::date <= p_to)
        and (p_action is null or a.action = p_action)
    ), '[]'::jsonb),
    'feedback', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'user_id', f.user_id, 'email', u.email, 'name', p.name,
        'impression', f.impression, 'improvements', f.improvements, 'category', f.category,
        'source_route', f.source_route, 'platform', f.platform, 'status', f.status, 'created_at', f.created_at
      ) order by f.created_at desc)
      from public.feedback_submissions f
      join auth.users u on u.id = f.user_id
      left join public.profiles p on p.id = f.user_id
      where (p_user_id is null or f.user_id = p_user_id)
        and (p_from is null or f.created_at::date >= p_from)
        and (p_to is null or f.created_at::date <= p_to)
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_dashboard_data(uuid, date, date, text) from public, anon;
grant execute on function public.admin_dashboard_data(uuid, date, date, text) to authenticated;

create or replace function public.admin_update_feedback_status(p_feedback_id uuid, p_status text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, admin_private
as $$
declare result jsonb;
begin
  if not admin_private.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_status not in ('new', 'review', 'resolved') then raise exception 'Invalid feedback status' using errcode = '22023'; end if;
  update public.feedback_submissions set status = p_status, updated_at = now()
  where id = p_feedback_id
  returning jsonb_build_object('id', id, 'status', status, 'updated_at', updated_at) into result;
  if result is null then raise exception 'Feedback not found' using errcode = 'P0002'; end if;
  return result;
end;
$$;
revoke all on function public.admin_update_feedback_status(uuid, text) from public, anon;
grant execute on function public.admin_update_feedback_status(uuid, text) to authenticated;

-- Bootstrap only the intended administrator. This binds the role to the account UID,
-- and no e-mail check or secret is shipped to the frontend.
insert into public.admin_users(user_id)
select id from auth.users where lower(email) = lower('contato@jeffersonjunior.com.br')
on conflict (user_id) do nothing;
