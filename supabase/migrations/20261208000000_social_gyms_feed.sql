alter table public.profiles
  add column if not exists region_city text check (region_city is null or char_length(region_city) <= 120),
  add column if not exists training_focus text[] not null default '{}',
  add column if not exists social_visibility boolean not null default true;

create table if not exists public.partner_gyms (
  id uuid primary key default gen_random_uuid(),
  instagram_handle text not null unique check (instagram_handle ~ '^[a-z0-9._]{1,30}$'),
  display_name text not null check (char_length(display_name) between 1 and 120),
  logo_url text,
  metadata_source text not null default 'fallback' check (metadata_source in ('fallback','provider','manual')),
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.partner_gyms enable row level security;
revoke all on public.partner_gyms from public, anon, authenticated;
grant select on public.partner_gyms to authenticated;
drop policy if exists partner_gyms_authenticated_read on public.partner_gyms;
create policy partner_gyms_authenticated_read on public.partner_gyms for select to authenticated using (true);

create table if not exists public.user_gyms (
  user_id uuid not null references auth.users(id) on delete cascade,
  gym_id uuid not null references public.partner_gyms(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, gym_id)
);
create index if not exists user_gyms_gym_idx on public.user_gyms(gym_id, user_id);
alter table public.user_gyms enable row level security;
grant select, insert, delete on public.user_gyms to authenticated;
drop policy if exists user_gyms_select_own on public.user_gyms;
create policy user_gyms_select_own on public.user_gyms for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists user_gyms_insert_own on public.user_gyms;
create policy user_gyms_insert_own on public.user_gyms for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists user_gyms_delete_own on public.user_gyms;
create policy user_gyms_delete_own on public.user_gyms for delete to authenticated using (user_id = (select auth.uid()));

alter table public.workouts add column if not exists gym_id uuid references public.partner_gyms(id) on delete set null;

create table if not exists public.social_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists social_follows_following_idx on public.social_follows(following_id, created_at desc);
alter table public.social_follows enable row level security;
grant select, insert, delete on public.social_follows to authenticated;
drop policy if exists social_follows_read_related on public.social_follows;
create policy social_follows_read_related on public.social_follows for select to authenticated using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));
drop policy if exists social_follows_insert_self on public.social_follows;
create policy social_follows_insert_self on public.social_follows for insert to authenticated with check (
  follower_id = (select auth.uid()) and follower_id <> following_id
  and exists (select 1 from public.profiles target where target.id = following_id and target.social_visibility = true)
);
drop policy if exists social_follows_delete_self on public.social_follows;
create policy social_follows_delete_self on public.social_follows for delete to authenticated using (follower_id = (select auth.uid()));

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('treino','dieta')),
  caption text not null default '' check (char_length(caption) <= 1000),
  media_path text not null,
  gym_id uuid references public.partner_gyms(id) on delete set null,
  status text not null default 'pending_review' check (status in ('published','pending_review','rejected','hidden')),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected','provider_unavailable')),
  moderation_provider text,
  moderation_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists social_posts_feed_idx on public.social_posts(status, created_at desc);
create index if not exists social_posts_user_idx on public.social_posts(user_id, created_at desc);
alter table public.social_posts enable row level security;
revoke all on public.social_posts from public, anon, authenticated;
grant select, delete on public.social_posts to authenticated;
drop policy if exists social_posts_read_published on public.social_posts;
create policy social_posts_read_published on public.social_posts for select to authenticated using (status = 'published' or user_id = (select auth.uid()));
drop policy if exists social_posts_delete_own on public.social_posts;
create policy social_posts_delete_own on public.social_posts for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.social_post_likes (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.social_post_likes enable row level security;
grant select, insert, delete on public.social_post_likes to authenticated;
drop policy if exists social_likes_read on public.social_post_likes;
create policy social_likes_read on public.social_post_likes for select to authenticated using (true);
drop policy if exists social_likes_insert_self on public.social_post_likes;
create policy social_likes_insert_self on public.social_post_likes for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.social_posts p where p.id = post_id and p.status = 'published'));
drop policy if exists social_likes_delete_self on public.social_post_likes;
create policy social_likes_delete_self on public.social_post_likes for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.social_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  status text not null default 'pending_review' check (status in ('published','pending_review','rejected','hidden')),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected','provider_unavailable')),
  moderation_provider text,
  moderation_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists social_comments_post_idx on public.social_comments(post_id, created_at asc);
alter table public.social_comments enable row level security;
revoke all on public.social_comments from public, anon, authenticated;
grant select, delete on public.social_comments to authenticated;
drop policy if exists social_comments_read_published on public.social_comments;
create policy social_comments_read_published on public.social_comments for select to authenticated using ((status = 'published' and exists (select 1 from public.social_posts p where p.id = post_id and p.status = 'published')) or user_id = (select auth.uid()));
drop policy if exists social_comments_delete_own on public.social_comments;
create policy social_comments_delete_own on public.social_comments for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.social_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid references public.social_posts(id) on delete cascade,
  comment_id uuid references public.social_comments(id) on delete cascade,
  reason text not null check (reason in ('conteudo_inadequado','assédio','spam','desinformação','outro')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open','review','resolved')),
  provider_status text not null default 'not_configured',
  provider_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check ((post_id is not null)::integer + (comment_id is not null)::integer = 1)
);
create index if not exists social_reports_created_idx on public.social_reports(status, created_at desc);
alter table public.social_reports enable row level security;
revoke all on public.social_reports from public, anon, authenticated;
grant select on public.social_reports to authenticated;
drop policy if exists social_reports_insert_self on public.social_reports;
create policy social_reports_insert_self on public.social_reports for insert to authenticated with check (
  reporter_id = (select auth.uid()) and
  ((post_id is not null and exists (select 1 from public.social_posts p where p.id = post_id and p.status = 'published')) or
   (comment_id is not null and exists (select 1 from public.social_comments c where c.id = comment_id and c.status = 'published')))
);
drop policy if exists social_reports_read_self on public.social_reports;
create policy social_reports_read_self on public.social_reports for select to authenticated using (reporter_id = (select auth.uid()));

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('social-media','social-media',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists social_media_insert_own on storage.objects;
create policy social_media_insert_own on storage.objects for insert to authenticated with check (bucket_id = 'social-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists social_media_read_shared on storage.objects;
create policy social_media_read_shared on storage.objects for select to authenticated using (
  bucket_id = 'social-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or exists (select 1 from public.social_posts p where p.media_path = name and p.status = 'published'))
);
drop policy if exists social_media_delete_own on storage.objects;
create policy social_media_delete_own on storage.objects for delete to authenticated using (bucket_id = 'social-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create or replace function public.social_profile_counts(p_user_id uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select case when auth.uid() = p_user_id then jsonb_build_object(
    'followers',(select count(*) from public.social_follows f join public.profiles p on p.id=f.follower_id where f.following_id = p_user_id and p.social_visibility=true),
    'following',(select count(*) from public.social_follows f join public.profiles p on p.id=f.following_id where f.follower_id = p_user_id and p.social_visibility=true)
  ) else null end;
$$;
revoke all on function public.social_profile_counts(uuid) from public, anon;
grant execute on function public.social_profile_counts(uuid) to authenticated;

create or replace function public.social_my_connections(p_kind text)
returns table(user_id uuid, name text, avatar_url text, region_city text, goal text, level text)
language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select p.id, p.name, p.avatar_url, p.region_city, p.goal, p.level
  from public.social_follows f
  join public.profiles p on p.id = case when p_kind = 'followers' then f.follower_id else f.following_id end
  where auth.uid() is not null and p_kind in ('followers','following')
    and case when p_kind = 'followers' then f.following_id else f.follower_id end = auth.uid()
    and p.social_visibility = true
  order by p.name nulls last;
$$;
revoke all on function public.social_my_connections(text) from public, anon;
grant execute on function public.social_my_connections(text) to authenticated;

create or replace function public.social_discover_people(p_limit integer default 30)
returns table(user_id uuid,name text,avatar_url text,region_city text,goal text,level text,shared_gyms integer,similar_focus integer,following boolean)
language sql stable security definer set search_path = pg_catalog, public, auth as $$
  with candidates as (
    select p.id,p.name,p.avatar_url,p.region_city,p.goal,p.level,
      (select count(*)::integer from public.user_gyms mine join public.user_gyms theirs on theirs.gym_id=mine.gym_id where mine.user_id=auth.uid() and theirs.user_id=p.id) as gym_count,
      (select count(*)::integer from unnest(coalesce(p.training_focus,'{}')) as focus(value) where focus.value=any(coalesce((select me.training_focus from public.profiles me where me.id=auth.uid()),'{}'))) as focus_count,
      exists(select 1 from public.social_follows f where f.follower_id=auth.uid() and f.following_id=p.id) as is_following
    from public.profiles p
    where auth.uid() is not null and p.id <> auth.uid() and p.social_visibility=true
      and (p.goal is not null or cardinality(coalesce(p.training_focus,'{}'))>0 or exists(select 1 from public.user_gyms g where g.user_id=p.id))
  )
  select c.id,c.name,c.avatar_url,c.region_city,c.goal,c.level,c.gym_count,c.focus_count,c.is_following
  from candidates c
  where c.gym_count > 0 or c.focus_count > 0 or (c.goal is not null and c.goal=(select me.goal from public.profiles me where me.id=auth.uid()))
  order by (c.gym_count * 3 + c.focus_count * 2 + case when c.goal=(select me.goal from public.profiles me where me.id=auth.uid()) then 1 else 0 end) desc,c.name nulls last
  limit greatest(1,least(coalesce(p_limit,30),100));
$$;
revoke all on function public.social_discover_people(integer) from public, anon;
grant execute on function public.social_discover_people(integer) to authenticated;

create or replace function public.social_feed(p_limit integer default 30)
returns table(id uuid,user_id uuid,author_name text,author_avatar text,kind text,caption text,media_path text,gym_id uuid,gym_name text,created_at timestamptz,likes_count bigint,comments_count bigint,liked_by_me boolean,following boolean)
language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select p.id,p.user_id,pr.name,pr.avatar_url,p.kind,p.caption,p.media_path,p.gym_id,g.display_name,p.created_at,
    (select count(*) from public.social_post_likes l where l.post_id=p.id),
    (select count(*) from public.social_comments c join public.profiles cp on cp.id=c.user_id where c.post_id=p.id and c.status='published' and (cp.social_visibility=true or c.user_id=auth.uid())),
    exists(select 1 from public.social_post_likes l where l.post_id=p.id and l.user_id=auth.uid()),
    exists(select 1 from public.social_follows f where f.follower_id=auth.uid() and f.following_id=p.user_id)
  from public.social_posts p join public.profiles pr on pr.id=p.user_id
  left join public.partner_gyms g on g.id=p.gym_id
  where auth.uid() is not null and p.status='published' and (pr.social_visibility=true or p.user_id=auth.uid())
  order by p.created_at desc limit greatest(1,least(coalesce(p_limit,30),100));
$$;
revoke all on function public.social_feed(integer) from public, anon;
grant execute on function public.social_feed(integer) to authenticated;

create or replace function public.social_post_comments(p_post_id uuid)
returns table(id uuid,user_id uuid,author_name text,author_avatar text,body text,created_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select c.id,c.user_id,pr.name,pr.avatar_url,c.body,c.created_at
  from public.social_comments c join public.profiles pr on pr.id=c.user_id
  where auth.uid() is not null and c.post_id=p_post_id and c.status='published' and (pr.social_visibility=true or c.user_id=auth.uid())
    and exists(select 1 from public.social_posts p where p.id=p_post_id and p.status='published')
  order by c.created_at asc limit 100;
$$;
revoke all on function public.social_post_comments(uuid) from public, anon;
grant execute on function public.social_post_comments(uuid) to authenticated;
