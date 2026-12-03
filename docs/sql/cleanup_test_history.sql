-- Limpa dados de teste do contato@jeffersonjunior.com.br, mantendo auth.users,
-- public.profiles e public.admin_users intactos. Revise o e-mail antes de executar.
begin;

do $$
declare
  v_user_id uuid;
begin
  select id into v_user_id
  from auth.users
  where lower(email) = lower('contato@jeffersonjunior.com.br')
  for update;

  if v_user_id is null then
    raise exception 'Conta contato@jeffersonjunior.com.br não encontrada; nenhuma limpeza foi feita.';
  end if;

  -- Remove primeiro registros que referenciam os treinos; filhos são removidos
  -- por ON DELETE CASCADE sem apagar a conta ou perfil.
  delete from public.workout_sessions where user_id = v_user_id;
  delete from public.weekly_routines where user_id = v_user_id;
  delete from public.workouts where user_id = v_user_id;
  delete from public.diets where user_id = v_user_id;
  delete from public.body_metrics where user_id = v_user_id;
  delete from public.exercises where user_id = v_user_id and is_custom;
  delete from public.shopping_checklist_items where user_id = v_user_id;
  delete from public.water_intake_days where user_id = v_user_id;
  delete from public.user_streak_days where user_id = v_user_id;
  delete from public.user_streaks where user_id = v_user_id;
  delete from public.feedback_submissions where user_id = v_user_id;
  delete from public.app_activity where user_id = v_user_id;
  delete from public.user_activity_days where user_id = v_user_id;

  -- Fotos são gerenciadas pela Storage API; não apagar storage.objects via SQL.
  raise notice 'Histórico de teste limpo para %, conta, perfil e foto preservados.', v_user_id;
end;
$$;

commit;
