create or replace function public.is_current_user_admin()
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, auth, admin_private
as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  return admin_private.is_admin();
end;
$$;
revoke all on function public.is_current_user_admin() from public, anon;
grant execute on function public.is_current_user_admin() to authenticated;

notify pgrst, 'reload schema';
