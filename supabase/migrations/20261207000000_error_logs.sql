create table if not exists public.error_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  severity text not null check (severity in ('warning', 'error', 'critical')),
  error_name text not null default 'Error' check (char_length(error_name) <= 80),
  message text not null check (char_length(message) <= 800),
  context text not null default 'frontend' check (char_length(context) <= 120),
  route text check (route is null or char_length(route) <= 300),
  platform text check (platform is null or platform in ('web', 'ios', 'android', 'unknown')),
  created_at timestamptz not null default now()
);

create index if not exists error_logs_created_at_idx on public.error_logs(created_at desc);
create index if not exists error_logs_user_created_idx on public.error_logs(user_id, created_at desc);
alter table public.error_logs enable row level security;
revoke all on public.error_logs from public, anon, authenticated;

create or replace function public.admin_error_logs(p_limit integer default 100)
returns table (
  id uuid, user_id uuid, email text, severity text, error_name text,
  message text, context text, route text, platform text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, admin_private
as $$
begin
  if auth.uid() is null or not admin_private.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query
    select e.id, e.user_id, u.email::text, e.severity, e.error_name, e.message,
      e.context, e.route, e.platform, e.created_at
    from public.error_logs e
    left join auth.users u on u.id = e.user_id
    order by e.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 200));
end;
$$;
revoke all on function public.admin_error_logs(integer) from public, anon;
grant execute on function public.admin_error_logs(integer) to authenticated;
