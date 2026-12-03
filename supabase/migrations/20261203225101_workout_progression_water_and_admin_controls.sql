-- Metas e consumos de água são sempre limitados ao usuário autenticado.
alter table public.profiles
  add column if not exists water_goal_ml integer
  check (water_goal_ml is null or water_goal_ml between 250 and 10000);

create table if not exists public.water_intake_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  amount_ml integer not null default 0 check (amount_ml >= 0 and amount_ml <= 30000),
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);
alter table public.water_intake_days enable row level security;
revoke all on public.water_intake_days from anon, authenticated;
grant select, insert, update on public.water_intake_days to authenticated;
drop policy if exists water_intake_days_select_own on public.water_intake_days;
create policy water_intake_days_select_own on public.water_intake_days
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists water_intake_days_insert_own on public.water_intake_days;
create policy water_intake_days_insert_own on public.water_intake_days
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists water_intake_days_update_own on public.water_intake_days;
create policy water_intake_days_update_own on public.water_intake_days
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.record_water_intake(p_local_date date, p_amount_ml integer)
returns integer
language plpgsql
set search_path = pg_catalog, public, auth
as $$
declare v_amount integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_local_date is null or p_local_date < current_date - 1 or p_local_date > current_date + 1 then
    raise exception 'Invalid local date' using errcode = '22023';
  end if;
  if p_amount_ml is null or p_amount_ml < 1 or p_amount_ml > 5000 then
    raise exception 'Water intake must be between 1 and 5000 ml' using errcode = '22023';
  end if;
  insert into public.water_intake_days(user_id, local_date, amount_ml)
    values (auth.uid(), p_local_date, p_amount_ml)
  on conflict (user_id, local_date) do update set
    amount_ml = least(30000, water_intake_days.amount_ml + excluded.amount_ml),
    updated_at = now()
  returning amount_ml into v_amount;
  return v_amount;
end;
$$;
revoke all on function public.record_water_intake(date, integer) from public, anon;
grant execute on function public.record_water_intake(date, integer) to authenticated;

-- A exclusão usa privilégio elevado somente para remover a conta em auth.users,
-- bloqueia não-admins e também protege a conta administradora registrada.
create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, admin_private
as $$
begin
  if auth.uid() is null or not admin_private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'Cannot delete this account' using errcode = '22023';
  end if;
  if exists (select 1 from public.admin_users where user_id = p_user_id) then
    raise exception 'Administrator accounts cannot be deleted here' using errcode = '42501';
  end if;
  delete from auth.users where id = p_user_id;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Limpeza dos objetos de avatar deve ser feita pela Storage API, nunca por SQL.
drop policy if exists avatars_admin_delete on storage.objects;
create policy avatars_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select public.is_current_user_admin()));

notify pgrst, 'reload schema';
