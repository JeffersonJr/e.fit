create table if not exists public.app_releases (
  platform text primary key check (platform in ('web', 'ios', 'android')),
  latest_version text not null check (latest_version ~ '^v?[0-9]+\.[0-9]+\.[0-9]+([+-][0-9A-Za-z.-]+)?$'),
  store_url text check (store_url is null or store_url ~ '^https://'),
  updated_at timestamptz not null default now()
);

alter table public.app_releases enable row level security;
revoke all on public.app_releases from anon, authenticated;
grant select on public.app_releases to anon, authenticated;

drop policy if exists "app_releases_public_read" on public.app_releases;
create policy "app_releases_public_read" on public.app_releases
  for select to anon, authenticated using (true);

insert into public.app_releases(platform, latest_version, store_url)
values
  ('web', '0.1.0', null),
  ('ios', '0.1.0', null),
  ('android', '0.1.0', null)
on conflict (platform) do nothing;

notify pgrst, 'reload schema';
