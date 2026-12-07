alter table public.trainer_student_links
  add column if not exists student_name text,
  add column if not exists student_goal text,
  add column if not exists initial_note text;

drop function if exists public.trainer_send_invite(text);

create function public.trainer_send_invite(
  p_email text,
  p_student_name text,
  p_student_goal text default null,
  p_initial_note text default null
) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth,admin_private as $$
declare
  v_id uuid;
  v_email text:=lower(trim(p_email));
  v_name text:=left(trim(coalesce(p_student_name,'')),100);
  v_goal text:=nullif(left(trim(coalesce(p_student_goal,'')),120),'');
  v_note text:=nullif(left(trim(coalesce(p_initial_note,'')),1000),'');
  v_account_exists boolean;
begin
  if auth.uid() is null or (admin_private.account_type(auth.uid())<>'personal' and not admin_private.is_admin()) then
    raise exception 'Convites são exclusivos para Personal';
  end if;
  if not exists(select 1 from public.professional_profiles pp where pp.user_id=auth.uid() and pp.profession in ('personal_trainer','nutritionist','both')) and not admin_private.is_admin() then
    raise exception 'Ative seu perfil profissional antes de convidar alunos';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or v_email=lower(coalesce(auth.jwt()->>'email','')) then
    raise exception 'E-mail de aluno inválido';
  end if;
  if v_name='' then raise exception 'Informe o nome completo do aluno'; end if;
  if (select count(*) from public.trainer_student_links where trainer_id=auth.uid() and status in ('pending','accepted'))>=500 then
    raise exception 'Limite de convites/alunos atingido';
  end if;
  if exists(select 1 from public.trainer_student_links where trainer_id=auth.uid() and lower(student_email)=v_email and status='accepted') then
    raise exception 'Este aluno já está vinculado à sua carteira';
  end if;

  select id into v_id from public.trainer_student_links
  where trainer_id=auth.uid() and lower(student_email)=v_email and status='pending' limit 1;
  if v_id is not null then
    update public.trainer_student_links set student_name=v_name,student_goal=v_goal,initial_note=v_note,updated_at=now() where id=v_id;
  else
    insert into public.trainer_student_links(trainer_id,trainer_label,student_email,student_name,student_goal,initial_note,invited_by)
    select auth.uid(),coalesce(pp.display_name,'Personal'),v_email,v_name,v_goal,v_note,auth.uid()
    from (select 1) as seed left join public.professional_profiles pp on pp.user_id=auth.uid()
    returning id into v_id;
  end if;

  select exists(select 1 from auth.users where lower(email)=v_email and email_confirmed_at is not null) into v_account_exists;
  return jsonb_build_object('link_id',v_id,'account_exists',v_account_exists);
end
$$;

revoke all on function public.trainer_send_invite(text,text,text,text) from public,anon;
grant execute on function public.trainer_send_invite(text,text,text,text) to authenticated;
