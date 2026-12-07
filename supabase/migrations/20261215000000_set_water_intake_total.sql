-- Set today's cumulative water total (used by the Home hydration slider).
create or replace function public.set_water_intake_total(p_local_date date, p_amount_ml integer)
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
  if p_amount_ml is null or p_amount_ml < 0 or p_amount_ml > 30000 then
    raise exception 'Water intake must be between 0 and 30000 ml' using errcode = '22023';
  end if;
  insert into public.water_intake_days(user_id, local_date, amount_ml)
  values (auth.uid(), p_local_date, p_amount_ml)
  on conflict (user_id, local_date) do update set
    amount_ml = excluded.amount_ml,
    updated_at = now()
  returning amount_ml into v_amount;
  return v_amount;
end;
$$;
revoke all on function public.set_water_intake_total(date, integer) from public, anon;
grant execute on function public.set_water_intake_total(date, integer) to authenticated;
