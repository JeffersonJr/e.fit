alter table public.professional_profiles add column if not exists ad_image_url text;

create or replace function public.professional_save_profile(
  p_profession text,
  p_display_name text,
  p_headline text,
  p_bio text,
  p_city text,
  p_specialties text[],
  p_modes text[],
  p_contact_url text,
  p_ad_image_url text,
  p_price_from numeric,
  p_published boolean
)
returns void language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
begin
  if auth.uid() is null or (admin_private.account_type(auth.uid())<>'personal' and not admin_private.is_admin()) then
    raise exception 'Este recurso é exclusivo para Personal';
  end if;
  if p_profession not in ('personal_trainer','nutritionist','both') then raise exception 'Perfil profissional inválido'; end if;
  if nullif(trim(p_ad_image_url),'') is not null and trim(p_ad_image_url) !~ '^https?://' then raise exception 'A imagem precisa usar um endereço HTTP ou HTTPS'; end if;
  insert into public.professional_profiles(user_id,profession,display_name,headline,bio,city,specialties,service_modes,public_contact_url,ad_image_url,price_from,is_published)
  values(auth.uid(),p_profession,trim(p_display_name),coalesce(trim(p_headline),''),coalesce(trim(p_bio),''),coalesce(trim(p_city),''),coalesce(p_specialties,'{}'),coalesce(p_modes,'{}'),nullif(trim(p_contact_url),''),nullif(trim(p_ad_image_url),''),p_price_from,p_published)
  on conflict(user_id) do update set profession=excluded.profession,display_name=excluded.display_name,headline=excluded.headline,bio=excluded.bio,city=excluded.city,specialties=excluded.specialties,service_modes=excluded.service_modes,public_contact_url=excluded.public_contact_url,ad_image_url=excluded.ad_image_url,price_from=excluded.price_from,is_published=excluded.is_published,updated_at=now();
end $$;
revoke all on function public.professional_save_profile(text,text,text,text,text,text[],text[],text,text,numeric,boolean) from public,anon;
grant execute on function public.professional_save_profile(text,text,text,text,text,text[],text[],text,text,numeric,boolean) to authenticated;

-- Include the ad image in the public showcase result while retaining the same visibility rules.
drop function if exists public.professional_public_directory(text, integer);
create function public.professional_public_directory(p_query text default null,p_limit integer default 60)
returns table(user_id uuid,profession text,display_name text,headline text,bio text,city text,specialties text[],service_modes text[],public_contact_url text,ad_image_url text,price_from numeric,is_featured boolean,featured_until timestamptz)
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select pp.user_id,pp.profession,pp.display_name,pp.headline,pp.bio,pp.city,pp.specialties,pp.service_modes,pp.public_contact_url,pp.ad_image_url,pp.price_from,
    (pp.is_featured and pp.featured_until>now()),pp.featured_until
  from public.professional_profiles pp where pp.is_published and (p_query is null or concat_ws(' ',pp.display_name,pp.headline,pp.city,array_to_string(pp.specialties,' ')) ilike '%'||trim(p_query)||'%')
  order by (pp.is_featured and pp.featured_until>now()) desc,pp.updated_at desc limit greatest(1,least(coalesce(p_limit,60),100));
$$;
revoke all on function public.professional_public_directory(text,integer) from public,anon;
grant execute on function public.professional_public_directory(text,integer) to authenticated;

-- A safe, link-based invitation for any member. Attribution happens on auth.users insert.
create table if not exists public.member_referral_invites (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invite_email text not null check (char_length(invite_email) between 3 and 254),
  accepted_user_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (accepted_user_id is null or accepted_user_id <> inviter_id)
);
create index if not exists member_referral_invites_inviter_idx on public.member_referral_invites(inviter_id,created_at desc);
create unique index if not exists member_referral_invites_pending_email_idx on public.member_referral_invites(inviter_id,lower(invite_email)) where accepted_user_id is null;
alter table public.member_referral_invites enable row level security;
revoke all on public.member_referral_invites from public,anon,authenticated;

create or replace function public.create_member_referral(p_email text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_email text:=lower(trim(p_email)); v_token uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para convidar alguém'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or v_email=lower(coalesce(auth.jwt()->>'email','')) then raise exception 'Informe um e-mail válido, diferente do seu'; end if;
  select id into v_token from public.member_referral_invites where inviter_id=auth.uid() and lower(invite_email)=v_email and accepted_user_id is null limit 1;
  if v_token is not null then return v_token; end if;
  insert into public.member_referral_invites(inviter_id,invite_email) values(auth.uid(),v_email) returning id into v_token;
  return v_token;
end $$;
revoke all on function public.create_member_referral(text) from public,anon;
grant execute on function public.create_member_referral(text) to authenticated;

create or replace function public.member_referral_summary() returns jsonb
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select jsonb_build_object(
    'accepted_count',count(*) filter(where accepted_user_id is not null),
    'pending_count',count(*) filter(where accepted_user_id is null)
  ) from public.member_referral_invites where inviter_id=auth.uid();
$$;
revoke all on function public.member_referral_summary() from public,anon;
grant execute on function public.member_referral_summary() to authenticated;

create or replace function public.attribute_member_referral() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_token uuid;
begin
  begin v_token := nullif(new.raw_user_meta_data->>'efit_referral_token','')::uuid;
  exception when invalid_text_representation then return new; end;
  if v_token is not null then
    update public.member_referral_invites
      set accepted_user_id=new.id,accepted_at=now()
      where id=v_token and accepted_user_id is null and lower(invite_email)=lower(new.email) and inviter_id<>new.id;
  end if;
  return new;
end $$;
revoke all on function public.attribute_member_referral() from public,anon,authenticated;
drop trigger if exists on_auth_user_created_attribute_referral on auth.users;
create trigger on_auth_user_created_attribute_referral after insert on auth.users
for each row execute function public.attribute_member_referral();

create or replace function public.trainer_update_link_details(p_link_id uuid,p_email text,p_student_name text,p_student_goal text,p_initial_note text)
returns void language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare v_link public.trainer_student_links%rowtype; v_email text:=lower(trim(p_email));
begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  select * into v_link from public.trainer_student_links where id=p_link_id for update;
  if not found or (v_link.trainer_id<>auth.uid() and not admin_private.is_admin()) then raise exception 'Vínculo não encontrado ou sem permissão'; end if;
  if v_link.status='pending' and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'E-mail inválido'; end if;
  update public.trainer_student_links set
    student_email=case when status='pending' then v_email else student_email end,
    student_name=nullif(trim(p_student_name),''),
    student_goal=nullif(trim(p_student_goal),''),
    initial_note=nullif(trim(p_initial_note),''),
    updated_at=now()
  where id=p_link_id;
end $$;
revoke all on function public.trainer_update_link_details(uuid,text,text,text,text) from public,anon;
grant execute on function public.trainer_update_link_details(uuid,text,text,text,text) to authenticated;
