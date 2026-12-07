-- Roles selected at first onboarding; administrative access remains centrally controlled.
alter table public.profiles add column if not exists account_type text not null default 'user';
do $$ begin
  if not exists (select 1 from pg_constraint where conname='profiles_account_type_check' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_account_type_check check (account_type in ('user','personal','student'));
  end if;
end $$;

create or replace function admin_private.is_admin() returns boolean
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select auth.uid() is not null and (
    lower(coalesce(auth.jwt()->>'email',''))=lower('contato@jeffersonjunior.com.br')
    or exists(select 1 from public.admin_users a where a.user_id=auth.uid())
  );
$$;
revoke all on function admin_private.is_admin() from public,anon,authenticated;
grant execute on function admin_private.is_admin() to authenticated;

create or replace function admin_private.account_type(p_user_id uuid) returns text
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select coalesce((select p.account_type from public.profiles p where p.id=p_user_id),'user');
$$;
revoke all on function admin_private.account_type(uuid) from public,anon,authenticated;

create or replace function admin_private.can_edit_user_data(p_owner uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public,auth as $$
  select auth.uid() is not null and (
    admin_private.is_admin()
    or (p_owner=auth.uid() and admin_private.account_type(auth.uid()) in ('user','personal'))
    or (admin_private.account_type(auth.uid())='personal' and exists(
      select 1 from public.trainer_student_links l where l.trainer_id=auth.uid() and l.student_id=p_owner and l.status='accepted'
    ))
  );
$$;
revoke all on function admin_private.can_edit_user_data(uuid) from public,anon,authenticated;

create or replace function public.complete_user_onboarding(
  p_account_type text,p_level text,p_name text,p_age_years smallint,p_height_cm numeric,p_weight_kg numeric,p_sex text,p_activity_level text
) returns public.profiles language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare result public.profiles;
begin
  if auth.uid() is null then raise exception 'Sessão necessária' using errcode='42501'; end if;
  if p_account_type not in ('user','personal','student') then raise exception 'Tipo de perfil inválido' using errcode='22023'; end if;
  if p_level not in ('beginner','intermediate','advanced') then raise exception 'Nível inválido' using errcode='22023'; end if;
  if not exists(select 1 from public.profiles p where p.id=auth.uid()) then raise exception 'Perfil não encontrado'; end if;
  perform set_config('app.allow_account_type_update','on',true);
  update public.profiles set account_type=p_account_type,level=p_level,name=left(trim(p_name),80),age_years=p_age_years,
    height_cm=p_height_cm,weight_kg=p_weight_kg,sex=p_sex,activity_level=p_activity_level,onboarding_done=true,updated_at=now()
  where id=auth.uid() returning * into result;
  return result;
end $$;
revoke all on function public.complete_user_onboarding(text,text,text,smallint,numeric,numeric,text,text) from public,anon;
grant execute on function public.complete_user_onboarding(text,text,text,smallint,numeric,numeric,text,text) to authenticated;

create or replace function admin_private.protect_account_type() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
begin
  if tg_op='INSERT' then
    if new.account_type<>'user' and not admin_private.is_admin() then raise exception 'Tipo de perfil deve ser definido pelo onboarding'; end if;
  elsif new.account_type is distinct from old.account_type
    and current_setting('app.allow_account_type_update',true) is distinct from 'on'
    and not admin_private.is_admin() then
    raise exception 'Tipo de perfil não pode ser alterado diretamente';
  end if;
  return new;
end $$;
revoke all on function admin_private.protect_account_type() from public,anon,authenticated;
drop trigger if exists profiles_protect_account_type on public.profiles;
create trigger profiles_protect_account_type before insert or update of account_type on public.profiles
for each row execute function admin_private.protect_account_type();

-- Enforce plan ownership in the database as well as in the UI.
create or replace function admin_private.guard_workout_write() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare owner_id uuid; workout_exercise_id uuid;
begin
  if tg_table_name='workouts' then
    owner_id:=case when tg_op='DELETE' then old.user_id else new.user_id end;
  elsif tg_table_name='workout_exercises' then
    workout_exercise_id:=case when tg_op='DELETE' then old.workout_id else new.workout_id end;
    select w.user_id into owner_id from public.workouts w where w.id=workout_exercise_id;
  else
    workout_exercise_id:=case when tg_op='DELETE' then old.workout_exercise_id else new.workout_exercise_id end;
    select w.user_id into owner_id from public.workout_exercises we join public.workouts w on w.id=we.workout_id where we.id=workout_exercise_id;
  end if;
  if not admin_private.can_edit_user_data(owner_id) then raise exception 'Somente o Personal vinculado pode editar este plano' using errcode='42501'; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function admin_private.guard_workout_write() from public,anon,authenticated;
create or replace function admin_private.guard_diet_write() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare owner_id uuid; diet_row_id uuid; meal_row_id uuid;
begin
  if tg_table_name='diets' then
    owner_id:=case when tg_op='DELETE' then old.user_id else new.user_id end;
  elsif tg_table_name='diet_meals' then
    diet_row_id:=case when tg_op='DELETE' then old.diet_id else new.diet_id end;
    select d.user_id into owner_id from public.diets d where d.id=diet_row_id;
  else
    meal_row_id:=case when tg_op='DELETE' then old.meal_id else new.meal_id end;
    select d.user_id into owner_id from public.diet_meals m join public.diets d on d.id=m.diet_id where m.id=meal_row_id;
  end if;
  if not admin_private.can_edit_user_data(owner_id) then raise exception 'Somente o Personal vinculado pode editar esta dieta' using errcode='42501'; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function admin_private.guard_diet_write() from public,anon,authenticated;

drop trigger if exists workouts_role_write_guard on public.workouts;
create trigger workouts_role_write_guard before insert or update or delete on public.workouts for each row execute function admin_private.guard_workout_write();
drop trigger if exists workout_exercises_role_write_guard on public.workout_exercises;
create trigger workout_exercises_role_write_guard before insert or update or delete on public.workout_exercises for each row execute function admin_private.guard_workout_write();
drop trigger if exists workout_sets_role_write_guard on public.workout_sets;
create trigger workout_sets_role_write_guard before insert or update or delete on public.workout_sets for each row execute function admin_private.guard_workout_write();
drop trigger if exists diets_role_write_guard on public.diets;
create trigger diets_role_write_guard before insert or update or delete on public.diets for each row execute function admin_private.guard_diet_write();
drop trigger if exists diet_meals_role_write_guard on public.diet_meals;
create trigger diet_meals_role_write_guard before insert or update or delete on public.diet_meals for each row execute function admin_private.guard_diet_write();
drop trigger if exists meal_ingredients_role_write_guard on public.meal_ingredients;
create trigger meal_ingredients_role_write_guard before insert or update or delete on public.meal_ingredients for each row execute function admin_private.guard_diet_write();
drop trigger if exists ingredient_variants_role_write_guard on public.ingredient_variants;
create trigger ingredient_variants_role_write_guard before insert or update or delete on public.ingredient_variants for each row execute function admin_private.guard_diet_write();

-- Admin retains direct access for review/support; ordinary users stay under existing RLS.
create policy profiles_admin_all on public.profiles for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy workouts_admin_all on public.workouts for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy workout_exercises_admin_all on public.workout_exercises for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy workout_sets_admin_all on public.workout_sets for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy diets_admin_all on public.diets for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy diet_meals_admin_all on public.diet_meals for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy meal_ingredients_admin_all on public.meal_ingredients for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy ingredient_variants_admin_all on public.ingredient_variants for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
grant select,insert,update,delete on public.profiles,public.workouts,public.workout_exercises,public.workout_sets,public.diets,public.diet_meals,public.meal_ingredients,public.ingredient_variants to authenticated;

create policy trainer_student_links_admin_all on public.trainer_student_links for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy professional_profiles_admin_all on public.professional_profiles for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
create policy student_checkin_feedback_admin_all on public.student_checkin_feedback for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
grant select,insert,update,delete on public.trainer_student_links,public.professional_profiles,public.student_checkin_feedback to authenticated;

-- Enable RLS before granting admin-only table privileges. The policy is the
-- only access path for these rows when using an authenticated client.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'admin_users','error_logs','exercises','workout_sessions','session_sets','weekly_routines','body_metrics',
    'user_gyms','social_follows','social_posts','social_post_likes','social_comments','social_reports',
    'family_links','diet_active_choices','meal_compliance_logs','partner_gyms','push_preferences',
    'professional_billing_config','professional_billing_allocations','feedback_submissions'
  ] loop
    if to_regclass(format('public.%I',table_name)) is not null then
      execute format('alter table public.%I enable row level security',table_name);
      execute format('drop policy if exists admin_unrestricted_all on public.%I',table_name);
      execute format('create policy admin_unrestricted_all on public.%I for all to authenticated using (admin_private.is_admin()) with check (admin_private.is_admin())',table_name);
      execute format('grant all privileges on table public.%I to authenticated',table_name);
    end if;
  end loop;
end $$;

-- Preserve existing professional/student roles when upgrading existing accounts.
select set_config('app.allow_account_type_update','on',true);
update public.profiles p set account_type='student'
where p.account_type='user' and exists(select 1 from public.trainer_student_links l where l.student_id=p.id and l.status in ('pending','accepted'));
update public.profiles p set account_type='personal'
where exists(select 1 from public.professional_profiles pp where pp.user_id=p.id);
select set_config('app.allow_account_type_update','off',true);

create or replace function public.professional_save_profile(p_profession text,p_display_name text,p_headline text,p_bio text,p_city text,p_specialties text[],p_modes text[],p_contact_url text,p_price_from numeric,p_published boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
begin
  if auth.uid() is null or (admin_private.account_type(auth.uid())<>'personal' and not admin_private.is_admin()) then raise exception 'Este recurso é exclusivo para Personal'; end if;
  if p_profession not in ('personal_trainer','nutritionist','both') then raise exception 'Perfil profissional inválido'; end if;
  insert into public.professional_profiles(user_id,profession,display_name,headline,bio,city,specialties,service_modes,public_contact_url,price_from,is_published)
  values(auth.uid(),p_profession,trim(p_display_name),coalesce(trim(p_headline),''),coalesce(trim(p_bio),''),coalesce(trim(p_city),''),coalesce(p_specialties,'{}'),coalesce(p_modes,'{}'),nullif(trim(p_contact_url),''),p_price_from,p_published)
  on conflict(user_id) do update set profession=excluded.profession,display_name=excluded.display_name,headline=excluded.headline,bio=excluded.bio,city=excluded.city,specialties=excluded.specialties,service_modes=excluded.service_modes,public_contact_url=excluded.public_contact_url,price_from=excluded.price_from,is_published=excluded.is_published,updated_at=now();
end $$;
revoke all on function public.professional_save_profile(text,text,text,text,text,text[],text[],text,numeric,boolean) from public,anon;
grant execute on function public.professional_save_profile(text,text,text,text,text,text[],text[],text,numeric,boolean) to authenticated;

create or replace function public.trainer_send_invite(p_email text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare v_id uuid; v_email text:=lower(trim(p_email));
begin
  if auth.uid() is null or (admin_private.account_type(auth.uid())<>'personal' and not admin_private.is_admin()) then raise exception 'Convites são exclusivos para Personal'; end if;
  if not exists(select 1 from public.professional_profiles pp where pp.user_id=auth.uid() and pp.profession in ('personal_trainer','nutritionist','both')) and not admin_private.is_admin() then raise exception 'Ative seu perfil profissional antes de convidar alunos'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or v_email=lower(coalesce(auth.jwt()->>'email','')) then raise exception 'E-mail de aluno inválido'; end if;
  if (select count(*) from public.trainer_student_links where trainer_id=auth.uid() and status in ('pending','accepted'))>=500 then raise exception 'Limite de convites/alunos atingido'; end if;
  select id into v_id from public.trainer_student_links where trainer_id=auth.uid() and lower(student_email)=v_email and status='pending' limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.trainer_student_links(trainer_id,trainer_label,student_email,invited_by)
  select auth.uid(),coalesce(pp.display_name,'Admin'),v_email,auth.uid() from (select 1) s left join public.professional_profiles pp on pp.user_id=auth.uid() returning id into v_id;
  return v_id;
end $$;
revoke all on function public.trainer_send_invite(text) from public,anon;
grant execute on function public.trainer_send_invite(text) to authenticated;

create policy professional_boosts_admin_all on public.professional_boosts for all to authenticated using(admin_private.is_admin()) with check(admin_private.is_admin());
grant select,insert,update,delete on public.professional_boosts to authenticated;

create or replace function public.professional_request_boost(p_days integer default 7) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare v_id uuid;
begin
  if auth.uid() is null or (admin_private.account_type(auth.uid())<>'personal' and not admin_private.is_admin()) then raise exception 'Destaque pago é exclusivo para Personal'; end if;
  if not exists(select 1 from public.professional_profiles where user_id=auth.uid() and is_published) then raise exception 'Publique seu perfil profissional antes de solicitar destaque'; end if;
  insert into public.professional_boosts(professional_id,ends_at,amount,currency)
  select auth.uid(),now()+make_interval(days=>greatest(1,least(coalesce(p_days,7),30))),round(c.featured_weekly_cost*greatest(1,least(coalesce(p_days,7),30))/7.0,2),c.currency from public.professional_billing_config c where c.id=true returning id into v_id;
  return v_id;
end $$;
revoke all on function public.professional_request_boost(integer) from public,anon;
grant execute on function public.professional_request_boost(integer) to authenticated;
