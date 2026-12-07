-- Users can correct today's own total while preserving row-level ownership.
create or replace function public.adjust_water_intake(p_local_date date, p_delta_ml integer)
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
  if p_delta_ml is null or p_delta_ml = 0 or abs(p_delta_ml) > 5000 then
    raise exception 'Water adjustment must be between -5000 and 5000 ml' using errcode = '22023';
  end if;

  insert into public.water_intake_days(user_id, local_date, amount_ml)
  values (auth.uid(), p_local_date, greatest(0, p_delta_ml))
  on conflict (user_id, local_date) do update set
    amount_ml = greatest(0, least(30000, water_intake_days.amount_ml + p_delta_ml)),
    updated_at = now()
  returning amount_ml into v_amount;
  return v_amount;
end;
$$;
revoke all on function public.adjust_water_intake(date, integer) from public, anon;
grant execute on function public.adjust_water_intake(date, integer) to authenticated;
