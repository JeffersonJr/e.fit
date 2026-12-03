-- User preferences are private to the owner; device tokens are never exposed to client roles.
create table if not exists public.push_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reminders_enabled boolean not null default false,
  reminder_time time not null default '19:00',
  inactivity_enabled boolean not null default false,
  timezone text not null default 'UTC',
  updated_at timestamptz not null default now()
);
alter table public.push_preferences enable row level security;
create or replace function public.validate_push_timezone()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid timezone' using errcode = '22023';
  end if;
  return new;
end; $$;
drop trigger if exists push_preferences_validate_timezone on public.push_preferences;
create trigger push_preferences_validate_timezone before insert or update of timezone on public.push_preferences
for each row execute function public.validate_push_timezone();
revoke all on function public.validate_push_timezone() from public, anon, authenticated;
drop policy if exists push_preferences_select_own on public.push_preferences;
drop policy if exists push_preferences_insert_own on public.push_preferences;
drop policy if exists push_preferences_update_own on public.push_preferences;
drop policy if exists push_preferences_delete_own on public.push_preferences;
create policy push_preferences_select_own on public.push_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy push_preferences_insert_own on public.push_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy push_preferences_update_own on public.push_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy push_preferences_delete_own on public.push_preferences for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.push_preferences to authenticated;

create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  platform text not null check (platform in ('android', 'ios', 'web')),
  push_token text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, device_id)
);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated;
grant select, insert, update, delete on public.push_devices to service_role;

create table if not exists public.push_delivery_log (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  category text not null check (category in ('reminder', 'inactivity')),
  milestone_days integer,
  local_date date not null,
  activity_anchor date,
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.push_delivery_log enable row level security;
revoke all on public.push_delivery_log from public, anon, authenticated;
grant select, insert, update on public.push_delivery_log to service_role;

create or replace function public.register_push_device(p_device_id uuid, p_platform text, p_push_token text)
returns void language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_device_id is null or p_platform not in ('android','ios','web') or length(coalesce(p_push_token,'')) < 16 or length(p_push_token) > 8192 then
    raise exception 'Invalid push device registration' using errcode = '22023';
  end if;
  insert into public.push_devices(user_id, device_id, platform, push_token)
  values (v_user_id, p_device_id, p_platform, p_push_token)
  on conflict (user_id, device_id) do update set platform = excluded.platform, push_token = excluded.push_token, updated_at = now();
end; $$;
revoke all on function public.register_push_device(uuid,text,text) from public, anon;
grant execute on function public.register_push_device(uuid,text,text) to authenticated;

create or replace function public.unregister_push_device(p_device_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  delete from public.push_devices where user_id = auth.uid() and device_id = p_device_id;
end; $$;
revoke all on function public.unregister_push_device(uuid) from public, anon;
grant execute on function public.unregister_push_device(uuid) to authenticated;

-- Only the scheduled Edge Function's service-role JWT can claim deliveries.
-- The unique key deduplicates reminders per local date and inactivity milestones per activity period.
create or replace function public.claim_due_push_deliveries()
returns table (delivery_id uuid, user_id uuid, device_id uuid, platform text, push_token text, title text, body text, category text, milestone_days integer)
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare v_role text := auth.jwt()->>'role';
begin
  if v_role <> 'service_role' then raise exception 'Service role required' using errcode = '42501'; end if;
  return query
  with latest_activity as (
    select u.id as user_id,
      greatest(u.created_at, coalesce(max(d.last_seen_at), '-infinity'::timestamptz), coalesce(u.last_sign_in_at, '-infinity'::timestamptz), coalesce(max(s.updated_at), '-infinity'::timestamptz)) as last_at,
      max(s.last_action_date) as last_action_date
    from auth.users u
    left join public.user_activity_days d on d.user_id = u.id
    left join public.user_streaks s on s.user_id = u.id
    group by u.id, u.last_sign_in_at, s.updated_at
  ), due as (
    select pref.user_id, dev.device_id, dev.platform, dev.push_token, pref.timezone,
      (now() at time zone pref.timezone)::date as local_today,
      (la.last_at at time zone pref.timezone)::date as activity_date,
      x.category, x.milestone_days, x.title, x.body,
      case when x.category='inactivity' then (la.last_at at time zone pref.timezone)::date else (now() at time zone pref.timezone)::date end as anchor_date
    from public.push_preferences pref
    join public.push_devices dev on dev.user_id = pref.user_id
    join latest_activity la on la.user_id = pref.user_id
    cross join lateral (
      select 'reminder'::text category, null::integer milestone_days, 'Seu lembrete e.fit'::text title,
        'Um passo de cada vez: registre sua atividade de hoje.'::text body
      where pref.reminders_enabled
        and (now() at time zone pref.timezone)::time >= pref.reminder_time
        and (la.last_action_date is null or la.last_action_date < (now() at time zone pref.timezone)::date)
      union all
      select 'inactivity', m.days, 'Sentimos sua falta no e.fit', m.body
      from (values (4, 'Que tal voltar hoje? Um treino curto já conta.'), (8, 'Sua rotina espera por você. Retome no seu ritmo.'), (14, 'Vamos recomeçar juntos? Abra o e.fit e escolha seu próximo passo.')) as m(days, body)
      where pref.inactivity_enabled
        and ((now() at time zone pref.timezone)::date - (la.last_at at time zone pref.timezone)::date) >= m.days
        and ((m.days = 4 and ((now() at time zone pref.timezone)::date - (la.last_at at time zone pref.timezone)::date) < 8)
          or (m.days = 8 and ((now() at time zone pref.timezone)::date - (la.last_at at time zone pref.timezone)::date) < 14)
          or (m.days = 14 and ((now() at time zone pref.timezone)::date - (la.last_at at time zone pref.timezone)::date) >= 14))
    ) x
  ), keyed as (
    select d.*, case when d.category='reminder'
      then d.user_id::text||':'||d.device_id::text||':reminder:'||d.local_today::text
      else d.user_id::text||':'||d.device_id::text||':inactivity:'||d.milestone_days::text||':'||d.anchor_date::text end as idem
    from due d
  ), claimed as (
    insert into public.push_delivery_log(idempotency_key,user_id,device_id,category,milestone_days,local_date,activity_anchor,status)
    select k.idem,k.user_id,k.device_id,k.category,k.milestone_days,k.local_today,k.anchor_date,'claimed' from keyed k
    on conflict (idempotency_key) do update set status='claimed', error_message=null, created_at=now()
      where public.push_delivery_log.status='failed'
    returning id,idempotency_key
  )
  select c.id,k.user_id,k.device_id,k.platform,k.push_token,k.title,k.body,k.category,k.milestone_days
  from claimed c join keyed k on k.idem=c.idempotency_key;
end; $$;
revoke all on function public.claim_due_push_deliveries() from public, anon, authenticated;
grant execute on function public.claim_due_push_deliveries() to service_role;

notify pgrst, 'reload schema';
