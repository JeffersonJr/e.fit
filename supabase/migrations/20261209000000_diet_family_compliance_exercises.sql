-- Bloco 3: listas familiares, registro de refeições e ilustrações de exercícios.
create table if not exists public.family_links (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid references auth.users(id) on delete cascade,
  inviter_email text not null,
  invite_email text not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (inviter_id <> invitee_id)
);
create unique index if not exists family_links_pending_email_idx on public.family_links (inviter_id, lower(invite_email)) where status = 'pending';
create index if not exists family_links_members_idx on public.family_links (inviter_id, invitee_id, status);
alter table public.family_links enable row level security;
revoke all on public.family_links from public, anon, authenticated;
grant select on public.family_links to authenticated;
drop policy if exists family_links_read_participants on public.family_links;
create policy family_links_read_participants on public.family_links for select to authenticated using (inviter_id = (select auth.uid()) or invitee_id = (select auth.uid()) or lower(invite_email) = lower(coalesce((select auth.jwt()->>'email'),'')));

create or replace function public.family_invite(p_email text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare v_id uuid; v_email text := lower(trim(p_email));
begin
  if auth.uid() is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'E-mail inválido'; end if;
  if v_email = lower(coalesce(auth.jwt()->>'email','')) then raise exception 'Não é possível convidar a própria conta'; end if;
  if (select count(*) from public.family_links where inviter_id=auth.uid() and status in ('pending','accepted')) >= 10 then raise exception 'Limite de vínculos familiares atingido'; end if;
  select id into v_id from public.family_links where inviter_id=auth.uid() and lower(invite_email)=v_email and status='pending' limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.family_links(inviter_id,invite_email,inviter_email) values(auth.uid(),v_email,coalesce(lower(auth.jwt()->>'email'),'Conta e.fit')) returning id into v_id;
  return v_id;
end $$;
create or replace function public.family_accept_invite(p_link_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
begin
  update public.family_links set invitee_id=auth.uid(),status='accepted',updated_at=now()
  where id=p_link_id and status='pending' and lower(invite_email)=lower(coalesce(auth.jwt()->>'email','')) and inviter_id<>auth.uid();
  if not found then raise exception 'Convite não encontrado ou não pertence a esta conta'; end if;
end $$;
create or replace function public.family_update_link(p_link_id uuid,p_action text) returns void
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
begin
  if p_action not in ('decline','revoke','leave') then raise exception 'Ação inválida'; end if;
  update public.family_links set status=case when p_action='decline' then 'declined' else 'revoked' end,updated_at=now()
  where id=p_link_id and ((p_action='decline' and status='pending' and lower(invite_email)=lower(coalesce(auth.jwt()->>'email',''))) or (p_action='revoke' and inviter_id=auth.uid()) or (p_action='leave' and invitee_id=auth.uid() and status='accepted'));
  if not found then raise exception 'Vínculo não encontrado'; end if;
end $$;
create or replace function public.family_list_links() returns setof public.family_links
language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select * from public.family_links f where auth.uid() is not null and (f.inviter_id=auth.uid() or f.invitee_id=auth.uid() or lower(f.invite_email)=lower(coalesce(auth.jwt()->>'email',''))) order by f.created_at desc;
$$;
revoke all on function public.family_invite(text), public.family_accept_invite(uuid), public.family_update_link(uuid,text), public.family_list_links() from public, anon;
grant execute on function public.family_invite(text), public.family_accept_invite(uuid), public.family_update_link(uuid,text), public.family_list_links() to authenticated;

create table if not exists public.diet_active_choices (
  user_id uuid not null references auth.users(id) on delete cascade,
  diet_id uuid not null references public.diets(id) on delete cascade,
  group_key text not null,
  selected_meal_id uuid not null references public.diet_meals(id) on delete cascade,
  selected_variants jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key(user_id,diet_id,group_key)
);
alter table public.diet_active_choices enable row level security;
grant select,insert,update,delete on public.diet_active_choices to authenticated;
drop policy if exists diet_active_choices_own on public.diet_active_choices;
create policy diet_active_choices_own on public.diet_active_choices for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create or replace function public.family_shopping_diet_items()
returns table(member_id uuid, meal_name text, category text, ingredient_name text, unit text, quantity numeric, training_days_only boolean, training_days_per_week integer)
language sql stable security definer set search_path = pg_catalog, public, auth as $$
  with members as (
    select case when f.inviter_id=auth.uid() then f.invitee_id else f.inviter_id end as uid
    from public.family_links f where f.status='accepted' and auth.uid() in (f.inviter_id,f.invitee_id)
  ), active_diets as (
    select d.id,d.user_id from public.diets d join members m on m.uid=d.user_id where d.is_active=true
  ), meal_groups as (
    select dm.*,d.user_id,
      case when dm.name ~* '^(.+)\s*-\s*Opção\s+([a-z]|[0-9]+)$'
        then 'group-' || lower(regexp_replace(dm.name,'\s*-\s*Opção\s+([a-z]|[0-9]+)$',''))
        else 'single-' || dm.id::text end as group_key
    from active_diets d join public.diet_meals dm on dm.diet_id=d.id
  ), chosen_meals as (
    select mg.* from meal_groups mg
    left join public.diet_active_choices c on c.user_id=mg.user_id and c.diet_id=mg.diet_id and c.group_key=mg.group_key
    where mg.id=coalesce((
      select selected.id from meal_groups selected
      where selected.id=c.selected_meal_id and selected.diet_id=mg.diet_id and selected.group_key=mg.group_key
    ), (
      select first_option.id from meal_groups first_option
      where first_option.diet_id=mg.diet_id and first_option.group_key=mg.group_key
      order by first_option.order_index asc limit 1
    ))
  ), member_days as (
    select m.uid, count(distinct wr.weekday)::integer as days from members m left join public.weekly_routines wr on wr.user_id=m.uid and wr.routine_type='workout' group by m.uid
  )
  select cm.user_id,cm.name,mi.category,iv.name,iv.unit,iv.quantity,cm.training_days_only,coalesce(md.days,0)
  from chosen_meals cm join public.meal_ingredients mi on mi.meal_id=cm.id
  join lateral (
    select v.* from public.ingredient_variants v
    left join public.diet_active_choices c on c.user_id=cm.user_id and c.diet_id=cm.diet_id and c.group_key=cm.group_key
    where v.ingredient_id=mi.id
    order by (v.id::text = coalesce(c.selected_variants->>mi.id::text,'')) desc,v.is_default desc,v.order_index asc limit 1
  ) iv on true
  left join member_days md on md.uid=cm.user_id
  where auth.uid() is not null;
$$;
revoke all on function public.family_shopping_diet_items() from public,anon;
grant execute on function public.family_shopping_diet_items() to authenticated;

create table if not exists public.meal_compliance_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  diet_id uuid not null references public.diets(id) on delete cascade,
  meal_id uuid references public.diet_meals(id) on delete set null,
  meal_name text not null,
  photo_path text not null,
  consumed_at timestamptz not null default now(),
  consumed_date date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now()
);
create index if not exists meal_compliance_user_date_idx on public.meal_compliance_logs(user_id,consumed_date desc);
alter table public.meal_compliance_logs enable row level security;
grant select,insert,delete on public.meal_compliance_logs to authenticated;
drop policy if exists meal_compliance_own on public.meal_compliance_logs;
create policy meal_compliance_own on public.meal_compliance_logs for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('meal-photos','meal-photos',false,10485760,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists meal_photos_insert_own on storage.objects;
create policy meal_photos_insert_own on storage.objects for insert to authenticated with check(bucket_id='meal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists meal_photos_read_own on storage.objects;
create policy meal_photos_read_own on storage.objects for select to authenticated using(bucket_id='meal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists meal_photos_delete_own on storage.objects;
create policy meal_photos_delete_own on storage.objects for delete to authenticated using(bucket_id='meal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);

alter table public.workout_exercises add column if not exists image_url text;
alter table public.workout_exercises add column if not exists illustration_alt_text text;
alter table public.exercises add column if not exists illustration_alt_text text;
