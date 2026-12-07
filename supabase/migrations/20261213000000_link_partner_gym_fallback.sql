-- Secure fallback for the Instagram lookup Edge Function when it is unavailable.
-- The function only links the caller to a gym identified by a validated public handle.
create or replace function public.link_partner_gym_by_handle(p_handle text)
returns public.partner_gyms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_handle text := lower(regexp_replace(trim(coalesce(p_handle, '')), '^@+', ''));
  v_gym public.partner_gyms;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_handle !~ '^[a-z0-9._]{1,30}$' then
    raise exception 'Invalid Instagram handle' using errcode = '22023';
  end if;

  insert into public.partner_gyms (instagram_handle, display_name, logo_url, metadata_source, synced_at)
  values (v_handle, '@' || v_handle, null, 'fallback', now())
  on conflict (instagram_handle) do update
    set synced_at = now()
  returning * into v_gym;

  insert into public.user_gyms (user_id, gym_id)
  values (v_user_id, v_gym.id)
  on conflict (user_id, gym_id) do nothing;

  return v_gym;
end;
$$;

revoke all on function public.link_partner_gym_by_handle(text) from public, anon;
grant execute on function public.link_partner_gym_by_handle(text) to authenticated;
