-- Authenticated admin can delete the auth account through a narrowly scoped RPC.
-- Avatar objects must be removed through Supabase Storage API, not SQL.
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

-- Admin avatar cleanup still goes through Storage API, which invokes Storage's
-- safeguards and this row policy. Keep the regular own-folder policy as well.
drop policy if exists avatars_admin_delete on storage.objects;
create policy avatars_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select public.is_current_user_admin()));

notify pgrst, 'reload schema';
