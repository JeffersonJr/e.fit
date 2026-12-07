-- Bloco 4: profissionais, carteira, acompanhamento e atribuição de cobrança.
create table if not exists public.professional_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profession text not null check (profession in ('personal_trainer','nutritionist','both')),
  display_name text not null check (char_length(display_name) between 2 and 100),
  headline text not null default '' check (char_length(headline) <= 140),
  bio text not null default '' check (char_length(bio) <= 2000),
  city text not null default '' check (char_length(city) <= 120),
  specialties text[] not null default '{}',
  service_modes text[] not null default '{}',
  public_contact_url text,
  price_from numeric(10,2) check (price_from is null or price_from >= 0),
  is_published boolean not null default false,
  is_featured boolean not null default false,
  featured_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.professional_profiles enable row level security;
revoke all on public.professional_profiles from public,anon,authenticated;
grant select on public.professional_profiles to authenticated;
drop policy if exists professional_profiles_public_read on public.professional_profiles;
create policy professional_profiles_public_read on public.professional_profiles for select to authenticated using(is_published or user_id=(select auth.uid()));

create or replace function public.professional_save_profile(p_profession text,p_display_name text,p_headline text,p_bio text,p_city text,p_specialties text[],p_modes text[],p_contact_url text,p_price_from numeric,p_published boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public,auth as $$
begin
  if auth.uid() is null or p_profession not in ('personal_trainer','nutritionist','both') then raise exception 'Perfil profissional inválido'; end if;
  insert into public.professional_profiles(user_id,profession,display_name,headline,bio,city,specialties,service_modes,public_contact_url,price_from,is_published)
  values(auth.uid(),p_profession,trim(p_display_name),coalesce(trim(p_headline),''),coalesce(trim(p_bio),''),coalesce(trim(p_city),''),coalesce(p_specialties,'{}'),coalesce(p_modes,'{}'),nullif(trim(p_contact_url),''),p_price_from,p_published)
  on conflict(user_id) do update set profession=excluded.profession,display_name=excluded.display_name,headline=excluded.headline,bio=excluded.bio,city=excluded.city,specialties=excluded.specialties,service_modes=excluded.service_modes,public_contact_url=excluded.public_contact_url,price_from=excluded.price_from,is_published=excluded.is_published,updated_at=now();
end $$;
revoke all on function public.professional_save_profile(text,text,text,text,text,text[],text[],text,numeric,boolean) from public,anon;
grant execute on function public.professional_save_profile(text,text,text,text,text,text[],text[],text,numeric,boolean) to authenticated;

create table if not exists public.trainer_student_links (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references auth.users(id) on delete cascade,
  trainer_label text not null default 'Profissional',
  student_id uuid references auth.users(id) on delete cascade,
  student_email text not null,
  invited_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(trainer_id<>student_id)
);
create unique index if not exists trainer_student_pending_idx on public.trainer_student_links(trainer_id,lower(student_email)) where status='pending';
create unique index if not exists trainer_student_active_idx on public.trainer_student_links(trainer_id,student_id) where status='accepted';
create index if not exists trainer_student_roster_idx on public.trainer_student_links(trainer_id,status,accepted_at desc);
alter table public.trainer_student_links enable row level security;
revoke all on public.trainer_student_links from public,anon,authenticated;
grant select on public.trainer_student_links to authenticated;
drop policy if exists trainer_student_links_participant_read on public.trainer_student_links;
create policy trainer_student_links_participant_read on public.trainer_student_links for select to authenticated using(trainer_id=(select auth.uid()) or student_id=(select auth.uid()) or lower(student_email)=lower(coalesce((select auth.jwt()->>'email'),'')));

create table if not exists public.professional_billing_config (
  id boolean primary key default true check(id),
  max_trainer_paid_students integer not null default 5 check(max_trainer_paid_students between 0 and 500),
  student_monthly_cost numeric(10,2) not null default 0 check(student_monthly_cost>=0),
  featured_weekly_cost numeric(10,2) not null default 0 check(featured_weekly_cost>=0),
  currency text not null default 'BRL' check(currency='BRL'),
  updated_at timestamptz not null default now()
);
insert into public.professional_billing_config(id) values(true) on conflict(id) do nothing;
alter table public.professional_billing_config enable row level security;
revoke all on public.professional_billing_config from public,anon,authenticated;

create table if not exists public.professional_billing_allocations (
  link_id uuid primary key references public.trainer_student_links(id) on delete cascade,
  trainer_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  payer_type text not null check(payer_type in ('professional','student')),
  payer_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'not_configured' check(status in ('not_configured','pending','active','past_due','cancelled')),
  provider_subscription_id text,
  updated_at timestamptz not null default now()
);
alter table public.professional_billing_allocations enable row level security;
revoke all on public.professional_billing_allocations from public,anon,authenticated;

create table if not exists public.professional_boosts (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles(user_id) on delete cascade,
  starts_at timestamptz,
  ends_at timestamptz not null,
  amount numeric(10,2) not null default 0 check(amount>=0),
  currency text not null default 'BRL' check(currency='BRL'),
  payment_status text not null default 'pending' check(payment_status in ('pending','paid','failed','refunded','expired')),
  provider_payment_id text,
  created_at timestamptz not null default now()
);
create unique index if not exists professional_boost_pending_idx on public.professional_boosts(professional_id) where payment_status='pending';
alter table public.professional_boosts enable row level security;
revoke all on public.professional_boosts from public,anon,authenticated;
grant select on public.professional_boosts to authenticated;
drop policy if exists professional_boosts_owner_read on public.professional_boosts;
create policy professional_boosts_owner_read on public.professional_boosts for select to authenticated using(professional_id=(select auth.uid()));

create table if not exists public.student_checkin_feedback (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  period text not null check(period in ('daily','weekly','monthly')),
  period_start date not null,
  mood smallint check(mood between 1 and 5),
  adherence smallint check(adherence between 1 and 5),
  note text not null default '' check(char_length(note)<=1500),
  created_at timestamptz not null default now(),
  unique(student_id,period,period_start)
);
alter table public.student_checkin_feedback enable row level security;
revoke all on public.student_checkin_feedback from public,anon,authenticated;
grant select,insert,update on public.student_checkin_feedback to authenticated;
drop policy if exists student_checkin_self_write on public.student_checkin_feedback;
create policy student_checkin_self_write on public.student_checkin_feedback for all to authenticated using(student_id=(select auth.uid())) with check(student_id=(select auth.uid()));

create or replace function public.trainer_send_invite(p_email text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_id uuid; v_email text:=lower(trim(p_email));
begin
  if auth.uid() is null or not exists(select 1 from public.professional_profiles pp where pp.user_id=auth.uid() and pp.profession in ('personal_trainer','nutritionist','both')) then raise exception 'Ative um perfil profissional antes de convidar alunos'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or v_email=lower(coalesce(auth.jwt()->>'email','')) then raise exception 'E-mail de aluno inválido'; end if;
  if (select count(*) from public.trainer_student_links where trainer_id=auth.uid() and status in ('pending','accepted'))>=500 then raise exception 'Limite de convites/alunos atingido'; end if;
  select id into v_id from public.trainer_student_links where trainer_id=auth.uid() and lower(student_email)=v_email and status='pending' limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.trainer_student_links(trainer_id,trainer_label,student_email,invited_by)
  select auth.uid(),pp.display_name,v_email,auth.uid() from public.professional_profiles pp where pp.user_id=auth.uid() returning id into v_id;
  return v_id;
end $$;

create or replace function public.trainer_accept_invite(p_link_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
begin
  update public.trainer_student_links set student_id=auth.uid(),status='accepted',accepted_at=now(),updated_at=now()
  where id=p_link_id and status='pending' and lower(student_email)=lower(coalesce(auth.jwt()->>'email','')) and trainer_id<>auth.uid();
  if not found then raise exception 'Convite não encontrado para esta conta'; end if;
  perform public.refresh_professional_billing_allocations((select trainer_id from public.trainer_student_links where id=p_link_id));
end $$;

create or replace function public.refresh_professional_billing_allocations(p_trainer_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_limit integer; v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_trainer_id::text));
  select max_trainer_paid_students into v_limit from public.professional_billing_config where id=true;
  v_limit:=coalesce(v_limit,5);
  select count(*) into v_count from public.trainer_student_links where trainer_id=p_trainer_id and status='accepted';
  delete from public.professional_billing_allocations a where a.trainer_id=p_trainer_id and not exists(select 1 from public.trainer_student_links l where l.id=a.link_id and l.status='accepted');
  insert into public.professional_billing_allocations(link_id,trainer_id,student_id,payer_type,payer_user_id,status)
  select l.id,p_trainer_id,l.student_id,case when v_count<=v_limit then 'professional' else 'student' end,
    case when v_count<=v_limit then p_trainer_id else l.student_id end,'not_configured'
  from public.trainer_student_links l where l.trainer_id=p_trainer_id and l.status='accepted'
  on conflict(link_id) do update set
    status=case when professional_billing_allocations.payer_user_id<>excluded.payer_user_id then 'not_configured' else professional_billing_allocations.status end,
    provider_subscription_id=case when professional_billing_allocations.payer_user_id<>excluded.payer_user_id then null else professional_billing_allocations.provider_subscription_id end,
    payer_type=excluded.payer_type,payer_user_id=excluded.payer_user_id,updated_at=now();
end $$;

create or replace function public.trainer_update_link(p_link_id uuid,p_action text) returns void
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_trainer uuid;
begin
  if p_action not in ('decline','revoke','leave') then raise exception 'Ação inválida'; end if;
  update public.trainer_student_links set status=case when p_action='decline' then 'declined' else 'revoked' end,updated_at=now()
  where id=p_link_id and ((p_action='decline' and status='pending' and lower(student_email)=lower(coalesce(auth.jwt()->>'email',''))) or (p_action='revoke' and trainer_id=auth.uid()) or (p_action='leave' and student_id=auth.uid() and status='accepted')) returning trainer_id into v_trainer;
  if not found then raise exception 'Vínculo não encontrado'; end if;
  perform public.refresh_professional_billing_allocations(v_trainer);
end $$;

create or replace function public.trainer_list_links() returns setof public.trainer_student_links
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select * from public.trainer_student_links l where auth.uid() is not null and (trainer_id=auth.uid() or student_id=auth.uid() or lower(student_email)=lower(coalesce(auth.jwt()->>'email',''))) order by created_at desc;
$$;

create or replace function public.professional_public_directory(p_query text default null,p_limit integer default 60)
returns table(user_id uuid,profession text,display_name text,headline text,bio text,city text,specialties text[],service_modes text[],public_contact_url text,price_from numeric,is_featured boolean,featured_until timestamptz)
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select pp.user_id,pp.profession,pp.display_name,pp.headline,pp.bio,pp.city,pp.specialties,pp.service_modes,pp.public_contact_url,pp.price_from,
    (pp.is_featured and pp.featured_until>now()),pp.featured_until
  from public.professional_profiles pp where pp.is_published and (p_query is null or concat_ws(' ',pp.display_name,pp.headline,pp.city,array_to_string(pp.specialties,' ')) ilike '%'||trim(p_query)||'%')
  order by (pp.is_featured and pp.featured_until>now()) desc,pp.updated_at desc limit greatest(1,least(coalesce(p_limit,60),100));
$$;

create or replace function public.professional_request_boost(p_days integer default 7) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_id uuid;
begin
  if auth.uid() is null or not exists(select 1 from public.professional_profiles where user_id=auth.uid() and is_published) then raise exception 'Publique seu perfil profissional antes de solicitar destaque'; end if;
  insert into public.professional_boosts(professional_id,ends_at,amount,currency)
  select auth.uid(),now()+make_interval(days=>greatest(1,least(coalesce(p_days,7),30))),round(c.featured_weekly_cost*greatest(1,least(coalesce(p_days,7),30))/7.0,2),c.currency from public.professional_billing_config c where c.id=true returning id into v_id;
  return v_id;
end $$;

create or replace function public.professional_billing_summary(p_trainer_id uuid default auth.uid()) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
begin
  if p_trainer_id<>auth.uid() and not exists(select 1 from public.trainer_student_links l where l.trainer_id=p_trainer_id and l.student_id=auth.uid() and l.status='accepted') then raise exception 'Acesso não autorizado'; end if;
  return jsonb_build_object(
    'max_trainer_paid_students',(select max_trainer_paid_students from public.professional_billing_config where id=true),
    'student_monthly_cost',(select student_monthly_cost from public.professional_billing_config where id=true),
    'featured_weekly_cost',(select featured_weekly_cost from public.professional_billing_config where id=true),
    'currency',(select currency from public.professional_billing_config where id=true),
    'allocations',coalesce((select jsonb_agg(jsonb_build_object('student_id',a.student_id,'payer_type',a.payer_type,'payer_user_id',a.payer_user_id,'status',a.status)) from public.professional_billing_allocations a where a.trainer_id=p_trainer_id and (p_trainer_id=auth.uid() or a.student_id=auth.uid())),'[]'::jsonb)
  );
end $$;

create or replace function public.admin_update_professional_billing(p_max_students integer,p_student_cost numeric,p_featured_weekly_cost numeric) returns void
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_trainer record;
begin
  if auth.uid() is null or not admin_private.is_admin() then raise exception 'Acesso administrativo necessário'; end if;
  if p_max_students not between 0 and 500 or p_student_cost<0 or p_featured_weekly_cost<0 then raise exception 'Configuração de cobrança inválida'; end if;
  update public.professional_billing_config set max_trainer_paid_students=p_max_students,student_monthly_cost=p_student_cost,featured_weekly_cost=p_featured_weekly_cost,updated_at=now() where id=true;
  for v_trainer in select distinct trainer_id from public.trainer_student_links where status='accepted' loop perform public.refresh_professional_billing_allocations(v_trainer.trainer_id); end loop;
end $$;

create or replace function public.admin_set_professional_boost(p_boost_id uuid,p_status text,p_payment_ref text default null) returns void
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_professional uuid; v_end timestamptz;
begin
  if auth.uid() is null or not admin_private.is_admin() then raise exception 'Acesso administrativo necessário'; end if;
  if p_status not in ('paid','failed','refunded','expired') then raise exception 'Status inválido'; end if;
  update public.professional_boosts set payment_status=p_status,provider_payment_id=p_payment_ref,starts_at=case when p_status='paid' then now() else starts_at end where id=p_boost_id returning professional_id,ends_at into v_professional,v_end;
  if not found then raise exception 'Solicitação de destaque não encontrada'; end if;
  update public.professional_profiles set is_featured=(p_status='paid' and v_end>now()),featured_until=case when p_status='paid' then v_end else null end,updated_at=now() where user_id=v_professional;
end $$;

create or replace function public.admin_list_professional_boosts()
returns table(id uuid,professional_id uuid,display_name text,city text,amount numeric,currency text,created_at timestamptz)
language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
begin
  if auth.uid() is null or not admin_private.is_admin() then raise exception 'Acesso administrativo necessário'; end if;
  return query select b.id,b.professional_id,pp.display_name,pp.city,b.amount,b.currency,b.created_at from public.professional_boosts b join public.professional_profiles pp on pp.user_id=b.professional_id where b.payment_status='pending' order by b.created_at;
end $$;

create or replace function public.trainer_student_overview(p_student_id uuid,p_from date default current_date-30,p_to date default current_date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare v_result jsonb;
begin
  if not exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=p_student_id and l.status='accepted') then raise exception 'Acesso não autorizado a este aluno'; end if;
  select jsonb_build_object(
    'profile',(select jsonb_build_object('name',p.name,'avatar_url',p.avatar_url,'goal',p.goal,'region_city',p.region_city) from public.profiles p where p.id=p_student_id),
    'weights',coalesce((select jsonb_agg(jsonb_build_object('date',m.date,'weight_kg',m.weight_kg) order by m.date) from public.body_metrics m where m.user_id=p_student_id and m.date between p_from and p_to and m.weight_kg is not null),'[]'::jsonb),
    'adherence',coalesce((select round(100.0*count(distinct (l.meal_id,l.consumed_date))/nullif((select count(*) from public.diets d join public.diet_meals dm on dm.diet_id=d.id where d.user_id=p_student_id and d.is_active)*greatest(1,p_to-p_from+1),0)) from public.meal_compliance_logs l where l.user_id=p_student_id and l.meal_id is not null and l.consumed_date between p_from and p_to),0),
    'checkins',coalesce((select jsonb_agg(to_jsonb(c) order by c.period_start desc) from public.student_checkin_feedback c where c.student_id=p_student_id and c.period_start between p_from and p_to),'[]'::jsonb),
    'days',coalesce((select jsonb_agg(day_row order by day_row->>'date' desc) from (
      select jsonb_build_object('date',d.day::date,'weight_kg',(select m.weight_kg from public.body_metrics m where m.user_id=p_student_id and m.date=d.day::date order by m.created_at desc limit 1),
       'meals',coalesce((select jsonb_agg(jsonb_build_object('meal_name',cl.meal_name,'consumed_at',cl.consumed_at,'photo_path',cl.photo_path) order by cl.consumed_at) from public.meal_compliance_logs cl where cl.user_id=p_student_id and cl.consumed_date=d.day::date),'[]'::jsonb),
       'workouts',coalesce((select jsonb_agg(jsonb_build_object('name',ws.workout_name,'status',ws.status,'completed_at',ws.completed_at) order by ws.started_at) from public.workout_sessions ws where ws.user_id=p_student_id and ws.started_at::date=d.day::date),'[]'::jsonb)) as day_row
      from generate_series(p_to::timestamp,p_from::timestamp,interval '-1 day') d(day)
    ) days),'[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;

revoke all on function public.trainer_send_invite(text),public.trainer_accept_invite(uuid),public.trainer_update_link(uuid,text),public.trainer_list_links(),public.professional_save_profile(text,text,text,text,text,text[],text[],text,numeric,boolean),public.professional_public_directory(text,integer),public.professional_request_boost(integer),public.professional_billing_summary(uuid),public.admin_update_professional_billing(integer,numeric,numeric),public.admin_set_professional_boost(uuid,text,text),public.admin_list_professional_boosts(),public.trainer_student_overview(uuid,date,date),public.refresh_professional_billing_allocations(uuid) from public,anon;
grant execute on function public.trainer_send_invite(text),public.trainer_accept_invite(uuid),public.trainer_update_link(uuid,text),public.trainer_list_links(),public.professional_save_profile(text,text,text,text,text,text[],text[],text,numeric,boolean),public.professional_public_directory(text,integer),public.professional_request_boost(integer),public.professional_billing_summary(uuid),public.admin_update_professional_billing(integer,numeric,numeric),public.admin_set_professional_boost(uuid,text,text),public.admin_list_professional_boosts(),public.trainer_student_overview(uuid,date,date) to authenticated;

-- Trainer inherits ownership scope only for active accepted student links.
drop policy if exists workouts_select_linked_student on public.workouts;
create policy workouts_select_linked_student on public.workouts for select to authenticated using(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=workouts.user_id and l.status='accepted'));
drop policy if exists workouts_insert_linked_student on public.workouts;
create policy workouts_insert_linked_student on public.workouts for insert to authenticated with check(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=workouts.user_id and l.status='accepted'));
drop policy if exists workouts_update_linked_student on public.workouts;
create policy workouts_update_linked_student on public.workouts for update to authenticated using(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=workouts.user_id and l.status='accepted')) with check(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=workouts.user_id and l.status='accepted'));
drop policy if exists workouts_delete_linked_student on public.workouts;
create policy workouts_delete_linked_student on public.workouts for delete to authenticated using(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=workouts.user_id and l.status='accepted'));

drop policy if exists workout_exercises_linked_student on public.workout_exercises;
create policy workout_exercises_linked_student on public.workout_exercises for all to authenticated using(exists(select 1 from public.workouts w join public.trainer_student_links l on l.student_id=w.user_id and l.trainer_id=auth.uid() and l.status='accepted' where w.id=workout_exercises.workout_id)) with check(exists(select 1 from public.workouts w join public.trainer_student_links l on l.student_id=w.user_id and l.trainer_id=auth.uid() and l.status='accepted' where w.id=workout_exercises.workout_id));
drop policy if exists workout_sets_linked_student on public.workout_sets;
create policy workout_sets_linked_student on public.workout_sets for all to authenticated using(exists(select 1 from public.workout_exercises we join public.workouts w on w.id=we.workout_id join public.trainer_student_links l on l.student_id=w.user_id and l.trainer_id=auth.uid() and l.status='accepted' where we.id=workout_sets.workout_exercise_id)) with check(exists(select 1 from public.workout_exercises we join public.workouts w on w.id=we.workout_id join public.trainer_student_links l on l.student_id=w.user_id and l.trainer_id=auth.uid() and l.status='accepted' where we.id=workout_sets.workout_exercise_id));

drop policy if exists diets_linked_student on public.diets;
create policy diets_linked_student on public.diets for all to authenticated using(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=diets.user_id and l.status='accepted')) with check(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=diets.user_id and l.status='accepted'));
drop policy if exists diet_meals_linked_student on public.diet_meals;
create policy diet_meals_linked_student on public.diet_meals for all to authenticated using(exists(select 1 from public.diets d join public.trainer_student_links l on l.student_id=d.user_id and l.trainer_id=auth.uid() and l.status='accepted' where d.id=diet_meals.diet_id)) with check(exists(select 1 from public.diets d join public.trainer_student_links l on l.student_id=d.user_id and l.trainer_id=auth.uid() and l.status='accepted' where d.id=diet_meals.diet_id));
drop policy if exists meal_ingredients_linked_student on public.meal_ingredients;
create policy meal_ingredients_linked_student on public.meal_ingredients for all to authenticated using(exists(select 1 from public.diet_meals dm join public.diets d on d.id=dm.diet_id join public.trainer_student_links l on l.student_id=d.user_id and l.trainer_id=auth.uid() and l.status='accepted' where dm.id=meal_ingredients.meal_id)) with check(exists(select 1 from public.diet_meals dm join public.diets d on d.id=dm.diet_id join public.trainer_student_links l on l.student_id=d.user_id and l.trainer_id=auth.uid() and l.status='accepted' where dm.id=meal_ingredients.meal_id));
drop policy if exists ingredient_variants_linked_student on public.ingredient_variants;
create policy ingredient_variants_linked_student on public.ingredient_variants for all to authenticated using(exists(select 1 from public.meal_ingredients mi join public.diet_meals dm on dm.id=mi.meal_id join public.diets d on d.id=dm.diet_id join public.trainer_student_links l on l.student_id=d.user_id and l.trainer_id=auth.uid() and l.status='accepted' where mi.id=ingredient_variants.ingredient_id)) with check(exists(select 1 from public.meal_ingredients mi join public.diet_meals dm on dm.id=mi.meal_id join public.diets d on d.id=dm.diet_id join public.trainer_student_links l on l.student_id=d.user_id and l.trainer_id=auth.uid() and l.status='accepted' where mi.id=ingredient_variants.ingredient_id));
drop policy if exists diet_choices_linked_trainer_read on public.diet_active_choices;
create policy diet_choices_linked_trainer_read on public.diet_active_choices for select to authenticated using(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=diet_active_choices.user_id and l.status='accepted'));

drop policy if exists meal_compliance_linked_student_read on public.meal_compliance_logs;
create policy meal_compliance_linked_student_read on public.meal_compliance_logs for select to authenticated using(exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=meal_compliance_logs.user_id and l.status='accepted'));
drop policy if exists workout_media_linked_trainer_read on storage.objects;
create policy workout_media_linked_trainer_read on storage.objects for select to authenticated using(bucket_id='meal-photos' and exists(select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id::text=(storage.foldername(name))[1] and l.status='accepted'));
