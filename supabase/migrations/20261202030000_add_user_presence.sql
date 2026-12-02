alter table public.user_activity_days
  add column if not exists last_seen_at timestamptz;

update public.user_activity_days
set last_seen_at = coalesce(last_seen_at, last_access_at, first_seen_at)
where last_seen_at is null;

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
  insert into public.user_activity_days as current_day(user_id, active_date, first_seen_at, last_access_at, last_seen_at)
  values (p_user_id, (now() at time zone 'utc')::date, now(), now(), now())
  on conflict (user_id, active_date) do update
    set last_access_at = excluded.last_access_at,
        last_seen_at = excluded.last_seen_at;
end;
$$;
revoke all on function admin_private.record_event(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.touch_user_presence()
returns void
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  insert into public.user_activity_days as current_day(user_id, active_date, first_seen_at, last_access_at, last_seen_at)
  values (v_user_id, (now() at time zone 'utc')::date, now(), now(), now())
  on conflict (user_id, active_date) do update
    set last_seen_at = excluded.last_seen_at,
        last_access_at = greatest(current_day.last_access_at, excluded.last_access_at);
end;
$$;
revoke all on function public.touch_user_presence() from public, anon;
grant execute on function public.touch_user_presence() to authenticated;

create or replace function public.admin_user_presence()
returns table (user_id uuid, last_seen_at timestamptz)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth, admin_private
as $$
begin
  if not admin_private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query
  select u.id,
         greatest(max(d.last_seen_at), u.last_sign_in_at)
  from auth.users u
  left join public.user_activity_days d on d.user_id = u.id
  group by u.id, u.last_sign_in_at;
end;
$$;
revoke all on function public.admin_user_presence() from public, anon;
grant execute on function public.admin_user_presence() to authenticated;

notify pgrst, 'reload schema';
