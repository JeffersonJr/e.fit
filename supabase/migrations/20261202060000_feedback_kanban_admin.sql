-- Add the fourth Kanban state while preserving all existing feedback rows.
alter table public.feedback_submissions
  drop constraint if exists feedback_submissions_status_check;

alter table public.feedback_submissions
  add constraint feedback_submissions_status_check
  check (status in ('new', 'review', 'resolved', 'blocked'));

-- Keep writes behind administrator-only SECURITY DEFINER RPCs. Authenticated
-- users retain only the existing own-row insert/select grants and RLS policies.
create or replace function public.admin_update_feedback_status(p_feedback_id uuid, p_status text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, admin_private
as $$
declare result jsonb;
begin
  if not admin_private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_status not in ('new', 'review', 'resolved', 'blocked') then
    raise exception 'Invalid feedback status' using errcode = '22023';
  end if;

  update public.feedback_submissions
  set status = p_status, updated_at = now()
  where id = p_feedback_id
  returning jsonb_build_object('id', id, 'status', status, 'updated_at', updated_at)
  into result;

  if result is null then
    raise exception 'Feedback not found' using errcode = 'P0002';
  end if;
  return result;
end;
$$;
revoke all on function public.admin_update_feedback_status(uuid, text) from public, anon;
grant execute on function public.admin_update_feedback_status(uuid, text) to authenticated;

create or replace function public.admin_delete_feedback(p_feedback_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, admin_private
as $$
declare deleted_id uuid;
begin
  if not admin_private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  delete from public.feedback_submissions
  where id = p_feedback_id
  returning id into deleted_id;

  if deleted_id is null then
    raise exception 'Feedback not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object('id', deleted_id, 'deleted', true);
end;
$$;
revoke all on function public.admin_delete_feedback(uuid) from public, anon;
grant execute on function public.admin_delete_feedback(uuid) to authenticated;
