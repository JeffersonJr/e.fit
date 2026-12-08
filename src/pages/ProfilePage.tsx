import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Activity, Bell, Clock, Droplets, Flame, KeyRound, LoaderCircle, LogOut, Mail, Monitor, Moon, ShieldCheck, Sun, Target, Trophy, Upload, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AvatarCropDialog } from '@/components/AvatarCropDialog';
import { useAuth } from '@/hooks/useAuth';
import { useRoleView, type RoleView } from '@/hooks/useRoleView';
import { useTheme } from '@/hooks/useTheme';
import { useToast } from '@/hooks/useToast';
import { friendlyRequestError } from '@/lib/requestErrors';
import { APP_VERSION } from '@/lib/appVersion';
import { updateProfileAvatar, updateProfileGoal, updateProfileSex, updateProfileWaterGoal } from '@/services/profileService';
import { isCurrentUserAdmin } from '@/services/adminService';
import { listSessions } from '@/services/sessionService';
import { useStreak } from '@/hooks/useStreak';
import type { ProfileSex, TrainingGoal } from '@/types';
import { DEFAULT_PUSH_PREFERENCES, loadPushPreferences, savePushPreferences, type PushPreferences } from '@/services/pushService';
import { ProfileActivitySkeleton, ProfilePreferencesSkeleton, ProfileSkeleton } from '@/components/PageSkeletons';
import { ProfileSocialSettings } from '@/components/ProfileSocialSettings';
import { FamilyLinksPanel } from '@/components/FamilyLinksPanel';
import { ReferralInvitePanel } from '@/components/ReferralInvitePanel';

export function ProfilePage() {
  const {
    supabaseUser,
    userId,
    loading: authLoading,
    profile,
    isLocalFallback,
    saveProfileName,
    refreshProfile,
    updateEmail,
    updatePassword,
    signOut,
  } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [sexSaving, setSexSaving] = useState(false);
  const [name, setName] = useState(profile?.name ?? '');
  const [nameDirty, setNameDirty] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameMessage, setNameMessage] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [visibleRole, setRoleView] = useRoleView(isAdmin, profile?.account_type ?? 'user');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarCropSource, setAvatarCropSource] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState<TrainingGoal | ''>(profile?.goal ?? '');
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalMessage, setGoalMessage] = useState<string | null>(null);
  const [waterGoalDraft, setWaterGoalDraft] = useState(String(profile?.water_goal_ml ?? 2000));
  const [waterGoalBusy, setWaterGoalBusy] = useState(false);
  const [waterGoalMessage, setWaterGoalMessage] = useState<string | null>(null);
  const [waterGoalError, setWaterGoalError] = useState<string | null>(null);
  const [activityBusy, setActivityBusy] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activity, setActivity] = useState<{ completedCount: number; recentCount: number; lastWorkoutAt: string | null }>({ completedCount: 0, recentCount: 0, lastWorkoutAt: null });
  const [pushDraft, setPushDraft] = useState<PushPreferences>(DEFAULT_PUSH_PREFERENCES);
  const [pushLoading, setPushLoading] = useState(Boolean(userId));
  const [pushSaving, setPushSaving] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const { streak, loading: streakLoading, error: streakError, refresh: refreshStreak } = useStreak(userId);
  const nameSubmitLock = useRef(false);

  useEffect(() => {
    setGoalDraft(profile?.goal ?? '');
  }, [profile?.goal]);

  useEffect(() => { setWaterGoalDraft(String(profile?.water_goal_ml ?? (profile?.weight_kg ? Math.round((profile.weight_kg * 30) / 250) * 250 : 2000))); }, [profile?.water_goal_ml, profile?.weight_kg]);

  useEffect(() => () => {
    if (avatarCropSource) URL.revokeObjectURL(avatarCropSource);
  }, [avatarCropSource]);

  const currentEmail = supabaseUser?.email ?? profile?.email ?? null;
  const canManageAuth = Boolean(!isLocalFallback && supabaseUser);

  const loadActivity = useCallback(async () => {
    if (!userId) return;
    setActivityBusy(true);
    setActivityError(null);
    try {
      const sessions = await listSessions(userId);
      const completed = sessions.filter((session) => session.status === 'completed');
      const cutoff = Date.now() - 30 * 86_400_000;
      setActivity({
        completedCount: completed.length,
        recentCount: completed.filter((session) => new Date(session.completed_at ?? session.started_at).getTime() >= cutoff).length,
        lastWorkoutAt: completed[0]?.completed_at ?? completed[0]?.started_at ?? null,
      });
    } catch (error) {
      setActivityError(friendlyRequestError(error, 'Não foi possível carregar sua atividade.', 'profile.activity.load'));
    } finally { setActivityBusy(false); }
  }, [userId]);

  useEffect(() => { void loadActivity(); }, [loadActivity]);

  useEffect(() => {
    let active = true;
    if (!userId || isLocalFallback) { setPushLoading(false); return () => { active = false; }; }
    setPushLoading(true);
    void loadPushPreferences(userId).then((preferences) => { if (active) setPushDraft(preferences); })
      .catch((error) => { if (active) setPushError(friendlyRequestError(error, 'Não foi possível carregar as preferências de notificações.')); })
      .finally(() => { if (active) setPushLoading(false); });
    return () => { active = false; };
  }, [userId, isLocalFallback]);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !userId || avatarBusy) return;
    setAvatarError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarError('Formato não compatível. Escolha uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setAvatarError('A imagem deve ter no máximo 10 MB. Escolha um arquivo menor.');
      return;
    }
    setAvatarCropSource(URL.createObjectURL(file));
  }

  async function handleAvatarConfirm(file: File) {
    if (!userId || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      await updateProfileAvatar(userId, file);
      await refreshProfile();
      setAvatarCropSource(null);
      showToast({ type: 'success', title: 'Foto de perfil atualizada.' });
    } catch (error) {
      setAvatarError(friendlyRequestError(error, 'Não foi possível atualizar sua foto.'));
    } finally { setAvatarBusy(false); }
  }

  async function handleGoalSave(event: FormEvent) {
    event.preventDefault();
    if (!userId || goalBusy) return;
    setGoalBusy(true); setGoalError(null); setGoalMessage(null);
    try {
      await updateProfileGoal(userId, goalDraft || null);
      await refreshProfile();
      setGoalMessage('Objetivo atualizado com sucesso.');
    } catch (error) {
      setGoalError(friendlyRequestError(error, 'Não foi possível salvar seu objetivo.'));
    } finally { setGoalBusy(false); }
  }

  async function handleWaterGoalSave(event: FormEvent) {
    event.preventDefault();
    const value = Number(waterGoalDraft);
    if (!userId || waterGoalBusy) return;
    if (!Number.isInteger(value) || value < 250 || value > 10000) { setWaterGoalError('Escolha uma meta entre 250 ml e 10.000 ml.'); return; }
    setWaterGoalBusy(true); setWaterGoalError(null); setWaterGoalMessage(null);
    try {
      await updateProfileWaterGoal(userId, value);
      await refreshProfile();
      setWaterGoalMessage('Meta diária de água atualizada.');
    } catch (error) { setWaterGoalError(friendlyRequestError(error, 'Não foi possível salvar sua meta de água.')); }
    finally { setWaterGoalBusy(false); }
  }

  async function handlePushSave(event: FormEvent) {
    event.preventDefault();
    if (!userId || !canManageAuth || pushSaving) return;
    setPushSaving(true); setPushError(null); setPushMessage(null);
    try {
      const next = { ...pushDraft, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
      const result = await savePushPreferences(userId, next);
      setPushDraft(next);
      setPushMessage(result.deliveryWarning ?? 'Preferências de notificações salvas neste dispositivo.');
    } catch (error) {
      setPushError(friendlyRequestError(error, 'Não foi possível configurar as notificações. Verifique as permissões do aparelho e tente novamente.'));
    } finally { setPushSaving(false); }
  }

  useEffect(() => {
    if (!nameDirty) setName(profile?.name ?? '');
  }, [nameDirty, profile?.name]);

  useEffect(() => {
    let active = true;
    setIsAdmin(false);
    if (isLocalFallback || !supabaseUser) return () => { active = false; };
    void isCurrentUserAdmin(supabaseUser.id)
      .then((authorized) => { if (active) setIsAdmin(authorized); })
      .catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, [isLocalFallback, supabaseUser]);

  async function handleNameSave(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!userId || nameSubmitLock.current) return;
    if (!trimmed) {
      setNameError('Informe seu nome antes de salvar.');
      setNameMessage(null);
      return;
    }
    if (trimmed.length > 80) {
      setNameError('O nome deve ter no máximo 80 caracteres.');
      setNameMessage(null);
      return;
    }
    nameSubmitLock.current = true;
    setNameBusy(true);
    setNameError(null);
    setNameMessage(null);
    try {
      await saveProfileName(trimmed);
      setName(trimmed);
      setNameDirty(false);
      setNameMessage('Nome atualizado com sucesso.');
    } catch (error) {
      setNameError(friendlyRequestError(error, 'Não foi possível salvar seu nome. Tente novamente.'));
    } finally {
      nameSubmitLock.current = false;
      setNameBusy(false);
    }
  }

  async function handleSexChange(value: string) {
    if (!userId || sexSaving) return;
    setSexSaving(true);
    try {
      await updateProfileSex(userId, value ? value as ProfileSex : null);
      await refreshProfile();
      showToast({ type: 'success', title: 'Perfil corporal atualizado' });
    } catch (error) {
      showToast({ type: 'error', title: 'Não foi possível atualizar o perfil', description: friendlyRequestError(error, 'Tente novamente em instantes.', 'profile.sex.update') });
    } finally {
      setSexSaving(false);
    }
  }

  async function handleEmailChange(event: FormEvent) {
    event.preventDefault();
    if (!canManageAuth || emailBusy) return;
    setEmailBusy(true);
    setEmailError(null);
    setEmailMessage(null);
    try {
      const confirmationRequired = await updateEmail(email.trim());
      setEmail('');
      setEmailMessage(
        confirmationRequired
          ? 'Solicitação enviada. Confira sua caixa de entrada: o Supabase pode pedir confirmação no endereço atual e no novo antes de aplicar a mudança.'
          : 'Seu e-mail foi atualizado.'
      );
    } catch (error) {
      setEmailError(friendlyRequestError(error, 'Não foi possível alterar o e-mail.'));
    } finally {
      setEmailBusy(false);
    }
  }

  async function handlePasswordChange(event: FormEvent) {
    event.preventDefault();
    if (!canManageAuth || passwordBusy) return;
    if (newPassword.length < 6) {
      setPasswordError('Use uma senha com pelo menos 6 caracteres.');
      setPasswordMessage(null);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas não coincidem.');
      setPasswordMessage(null);
      return;
    }
    setPasswordBusy(true);
    setPasswordError(null);
    setPasswordMessage(null);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage('Senha alterada com sucesso.');
    } catch (error) {
      setPasswordError(friendlyRequestError(error, 'Não foi possível alterar a senha.'));
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      setConfirmSignOut(false);
      showToast({ type: 'success', title: 'Sessão encerrada' });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Não foi possível sair da conta',
        description: friendlyRequestError(error, 'Tente novamente em instantes.', 'profile.sign-out'),
      });
    } finally {
      setSigningOut(false);
    }
  }

  if (authLoading) return <ProfileSkeleton />;

  return (
    <div className="space-y-5 pb-8">
      <header>
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600">
          <UserRound className="h-4 w-4" aria-hidden="true" /> Conta
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
          Perfil e segurança
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Gerencie seu acesso ao e.fit e suas preferências.
        </p>
      </header>

      {userId && <ProfileSocialSettings userId={userId} profile={profile} onSaved={refreshProfile} accountType={visibleRole} />}
      {userId && !isLocalFallback && visibleRole !== 'personal' && <FamilyLinksPanel />}
      {userId && !isLocalFallback && <ReferralInvitePanel />}

      {isAdmin && <section className="efit-surface space-y-3 rounded-2xl border p-4 sm:p-5">
        <div><h2 className="text-sm font-extrabold text-[var(--text-primary)]">Prévia de perfil</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Altere a visão do app para revisar cada papel. Suas permissões de Admin continuam ativas.</p></div>
        <label htmlFor="admin-role-preview" className="block text-xs font-semibold text-[var(--text-secondary)]">Visualizar como
          <select id="admin-role-preview" aria-label="Alternador de Visão" value={visibleRole} onChange={(event) => setRoleView(event.target.value as RoleView)} className="touch-target mt-1 w-full max-w-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
            <option value="admin">Admin</option><option value="personal">Personal</option><option value="student">Aluno</option><option value="user">Usuário padrão</option>
          </select>
        </label>
      </section>}

      <section className="efit-surface space-y-4 rounded-3xl border p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-500/40 bg-[var(--bg-elevated)] text-[var(--text-muted)]">
            {profile?.avatar_url ? <img src={profile.avatar_url} alt="Foto de perfil" className="h-full w-full object-cover" /> : <UserRound className="h-9 w-9" aria-hidden="true" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Sua foto</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">JPG, PNG ou WebP, até 10 MB. Você poderá ajustar o enquadramento antes de enviar.</p>
            <label className="touch-target mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)]">
              {avatarBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 text-emerald-500" />}
              {avatarBusy ? 'Enviando foto…' : profile?.avatar_url ? 'Alterar foto' : 'Adicionar foto'}
              <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarBusy} onChange={(e) => void handleAvatarChange(e)} />
            </label>
          </div>
        </div>
        {avatarError && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">{avatarError}</p>}

        {visibleRole !== 'personal' && <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4">
            <div className="flex items-center gap-2 text-orange-500"><Flame className="h-5 w-5 fill-current" /><span className="text-xs font-bold uppercase">Ofensiva atual</span></div>
            <p className="tabular-nums mt-2 text-2xl font-black text-[var(--text-primary)]">{streakLoading ? '…' : `${streak.currentStreak} ${streak.currentStreak === 1 ? 'dia' : 'dias'}`}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Ação real registrada em dias consecutivos.</p>
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
            <div className="flex items-center gap-2 text-amber-600"><Trophy className="h-5 w-5" /><span className="text-xs font-bold uppercase">Maior ofensiva</span></div>
            <p className="tabular-nums mt-2 text-2xl font-black text-[var(--text-primary)]">{streakLoading ? '…' : `${streak.bestStreak} ${streak.bestStreak === 1 ? 'dia' : 'dias'}`}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Seu recorde pessoal.</p>
          </div>
        </div>}
        {visibleRole !== 'personal' && streakError && <div className="flex items-center justify-between gap-2 text-xs text-red-500"><span>{streakError}</span><button type="button" onClick={() => void refreshStreak()} className="font-bold underline">Tentar novamente</button></div>}

        {visibleRole !== 'personal' && <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
            <div className="flex items-center gap-2 text-emerald-600"><Target className="h-4 w-4" /><span className="text-xs font-bold uppercase">Objetivo e foco</span></div>
            <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">{profile?.goal ? ({hypertrophy:'Hipertrofia',strength:'Força',endurance:'Resistência',fat_loss:'Redução de gordura',general_fitness:'Condicionamento geral'} as const)[profile.goal] : 'Objetivo ainda não definido'}</p>
            <p className="text-xs text-[var(--text-secondary)]">{profile?.level ? `Nível ${profile.level === 'beginner' ? 'iniciante' : profile.level === 'intermediate' ? 'intermediário' : 'avançado'}` : 'Complete seu perfil para personalizar o foco.'}</p>
            <form onSubmit={(event) => void handleGoalSave(event)} className="mt-3 space-y-2">
              <label htmlFor="profile-goal" className="block text-xs font-semibold text-[var(--text-secondary)]">Editar objetivo</label>
              <select id="profile-goal" value={goalDraft} disabled={goalBusy} onChange={(event) => { setGoalDraft(event.target.value as TrainingGoal | ''); setGoalError(null); setGoalMessage(null); }} className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pr-10 text-xs text-[var(--text-primary)]">
                <option value="">Ainda não definido</option>
                <option value="hypertrophy">Hipertrofia</option><option value="strength">Força</option><option value="endurance">Resistência</option><option value="fat_loss">Redução de gordura</option><option value="general_fitness">Condicionamento geral</option>
              </select>
              {goalError && <p role="alert" className="text-xs text-red-500">{goalError}</p>}
              {goalMessage && <p role="status" className="text-xs text-emerald-600 dark:text-emerald-300">{goalMessage}</p>}
              <button type="submit" disabled={goalBusy || goalDraft === (profile?.goal ?? '')} className="touch-target rounded-lg border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50">{goalBusy ? 'Salvando…' : 'Salvar objetivo'}</button>
            </form>
          </div>
          <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
            <div className="flex items-center gap-2 text-sky-600"><Activity className="h-4 w-4" /><span className="text-xs font-bold uppercase">Atividade</span></div>
            {activityBusy ? <ProfileActivitySkeleton /> : activityError ? <div className="mt-2 flex items-center gap-2 text-xs text-red-500"><span>{friendlyRequestError(activityError, 'Não foi possível carregar sua atividade.')}</span><button type="button" onClick={() => void loadActivity()} className="shrink-0 font-bold underline">Tentar</button></div> : <><p className="mt-2 text-sm font-bold text-[var(--text-primary)]">{activity.recentCount} treinos nos últimos 30 dias</p><p className="text-xs text-[var(--text-secondary)]">{activity.completedCount} sessões concluídas no total{activity.lastWorkoutAt ? ` · último treino ${new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short'}).format(new Date(activity.lastWorkoutAt))}` : ''}</p></>}
          </div>
        </div>}
      </section>

      <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Seu nome</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          {profile?.name ? `Nome atual: ${profile.name}` : 'Seu nome ainda não foi informado.'} Ele aparece nas saudações do app.
        </p>
        <form onSubmit={(event) => void handleNameSave(event)} className="mt-4 space-y-3">
          <label htmlFor="profile-name" className="block text-xs font-semibold text-[var(--text-secondary)]">
            {profile?.name ? 'Alterar nome' : 'Adicionar nome'}
          </label>
          <input
            id="profile-name"
            type="text"
            autoComplete="name"
            required
            minLength={1}
            maxLength={80}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameDirty(true);
              setNameError(null);
              setNameMessage(null);
            }}
            placeholder="Como gostaria de ser chamado?"
            disabled={nameBusy}
            className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] disabled:opacity-60"
          />
          {nameError && <p role="alert" className="text-xs text-red-500">{nameError}</p>}
          {nameMessage && <p role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{nameMessage}</p>}
          <button
            type="submit"
            disabled={nameBusy || !name.trim() || name.trim().length > 80 || name.trim() === (profile?.name ?? '').trim()}
            className="touch-target efit-gradient rounded-xl px-4 text-xs font-bold text-zinc-950 disabled:opacity-50"
          >
            {nameBusy ? 'Salvando nome...' : profile?.name ? 'Salvar nome' : 'Adicionar nome'}
          </button>
        </form>
      </section>

      {isAdmin && (
        <Link
          to="/dashboardefit"
          className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 text-sm font-bold text-emerald-700 transition-colors hover:bg-emerald-500/10 dark:text-emerald-300 sm:w-auto"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Abrir painel administrativo
        </Link>
      )}

      <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="efit-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-zinc-950">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">E-mail da conta</h2>
            <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
              {currentEmail ?? 'Nenhum e-mail vinculado'}
            </p>
          </div>
        </div>
        {canManageAuth ? (
          <form onSubmit={(event) => void handleEmailChange(event)} className="mt-4 space-y-3">
            <label htmlFor="profile-new-email" className="block text-xs font-semibold text-[var(--text-secondary)]">
              Novo e-mail
            </label>
            <input
              id="profile-new-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@exemplo.com"
              className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
            {emailError && <p role="alert" className="text-xs text-red-500">{emailError}</p>}
            {emailMessage && <p role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{emailMessage}</p>}
            <button type="submit" disabled={emailBusy || !email.trim()} className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-zinc-950 disabled:opacity-50">
              {emailBusy ? 'Enviando solicitação...' : 'Alterar e-mail'}
            </button>
          </form>
        ) : (
          <p className="mt-4 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
            O modo local não usa autenticação por e-mail. Entre com uma conta Supabase para gerenciar o endereço.
          </p>
        )}
      </section>

      {visibleRole !== 'personal' && <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600"><Droplets className="h-5 w-5" aria-hidden="true"/></span><div><h2 className="text-sm font-extrabold text-[var(--text-primary)]">Meta diária de água</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Defina a meta que aparece no resumo da Home.</p></div></div>
        <form onSubmit={(event) => void handleWaterGoalSave(event)} className="mt-3 flex flex-wrap items-end gap-2"><label className="text-xs font-semibold text-[var(--text-secondary)]">Meta em mililitros<input aria-label="Meta diária de água em mililitros" type="number" min={250} max={10000} step={250} value={waterGoalDraft} disabled={waterGoalBusy} onChange={(event) => setWaterGoalDraft(event.target.value)} className="touch-target mt-1 block w-40 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"/></label><button type="submit" disabled={waterGoalBusy || Number(waterGoalDraft) === (profile?.water_goal_ml ?? (profile?.weight_kg ? Math.round((profile.weight_kg * 30) / 250) * 250 : 2000))} className="touch-target rounded-xl bg-sky-600 px-4 text-xs font-bold text-white disabled:opacity-50">{waterGoalBusy ? 'Salvando…' : 'Salvar meta'}</button></form>
        {waterGoalError && <p role="alert" className="mt-2 text-xs text-red-500">{waterGoalError}</p>}{waterGoalMessage && <p role="status" className="mt-2 text-xs text-emerald-600">{waterGoalMessage}</p>}
      </section>}

      {visibleRole !== 'personal' && <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Perfil corporal</h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">Essa escolha ajusta a silhueta e o cálculo de referência exibidos no app.</p>
        <label htmlFor="profile-sex" className="mt-3 block text-xs font-semibold text-[var(--text-secondary)]">Perfil para métricas</label>
        <select id="profile-sex" value={profile?.sex ?? ''} disabled={sexSaving} onChange={(event) => void handleSexChange(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-60">
          <option value="">Ainda não definido</option>
          <option value="female">Mulher</option>
          <option value="male">Homem</option>
        </select>
        {sexSaving && <p role="status" className="mt-2 text-xs text-[var(--text-muted)]">Salvando preferência...</p>}
      </section>}

      <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Senha</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Escolha uma senha nova e confirme antes de salvar.
            </p>
          </div>
        </div>
        {canManageAuth ? (
          <form onSubmit={(event) => void handlePasswordChange(event)} className="mt-4 space-y-3">
            <div>
              <label htmlFor="profile-new-password" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Nova senha</label>
              <input id="profile-new-password" type="password" required minLength={6} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
            </div>
            <div>
              <label htmlFor="profile-confirm-password" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Confirmar nova senha</label>
              <input id="profile-confirm-password" type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Digite a senha novamente" className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
            </div>
            {passwordError && <p role="alert" className="text-xs text-red-500">{passwordError}</p>}
            {passwordMessage && <p role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{passwordMessage}</p>}
            <button type="submit" disabled={passwordBusy || !newPassword || !confirmPassword} className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50">
              {passwordBusy ? 'Salvando senha...' : 'Alterar senha'}
            </button>
          </form>
        ) : (
          <p className="mt-4 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
            Alteração de senha disponível quando você estiver conectado com uma conta Supabase.
          </p>
        )}
      </section>

      <section className="efit-surface flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600">
            {theme === 'system' ? <Monitor className="h-5 w-5" aria-hidden="true" /> : resolvedTheme === 'light' ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Aparência</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Sistema acompanha o tema do seu dispositivo; sua escolha fica salva neste aparelho.</p>
          </div>
        </div>
        <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1" aria-label="Tema da interface">
          {(['system', 'light', 'dark'] as const).map((mode) => (
            <button key={mode} type="button" aria-pressed={theme === mode} onClick={() => setTheme(mode)} className={`touch-target rounded-lg px-3 text-xs font-bold ${theme === mode ? 'efit-gradient text-zinc-950' : 'text-[var(--text-secondary)]'}`}>
              {mode === 'system' ? 'Sistema' : mode === 'light' ? 'Claro' : 'Escuro'}
            </button>
          ))}
        </div>
      </section>

      <section className="efit-surface space-y-4 rounded-3xl border p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600"><Bell className="h-5 w-5" aria-hidden="true" /></span>
          <div><h2 className="text-sm font-extrabold text-[var(--text-primary)]">Notificações</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Escolha lembretes diários e avisos de retorno. O horário segue o fuso deste dispositivo ({pushDraft.timezone}).</p></div>
        </div>
        {pushLoading ? <ProfilePreferencesSkeleton /> : canManageAuth ? <form onSubmit={(event) => void handlePushSave(event)} className="space-y-3">
          <label className="flex items-start gap-3 rounded-2xl bg-[var(--bg-elevated)] p-3">
            <input type="checkbox" checked={pushDraft.reminders_enabled} disabled={pushSaving} onChange={(event) => setPushDraft((value) => ({ ...value, reminders_enabled: event.target.checked }))} className="mt-1 h-4 w-4 accent-emerald-500" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-[var(--text-primary)]">Lembrete diário</span><span className="mt-0.5 block text-xs text-[var(--text-secondary)]">Receba um lembrete se ainda não houve atividade hoje.</span></span>
            <span className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"><Clock className="h-4 w-4" aria-hidden="true" /><input aria-label="Horário do lembrete" type="time" value={pushDraft.reminder_time} disabled={pushSaving || !pushDraft.reminders_enabled} onChange={(event) => setPushDraft((value) => ({ ...value, reminder_time: event.target.value }))} className="touch-target w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[var(--text-primary)] disabled:opacity-50" /></span>
          </label>
          <label className="flex items-start gap-3 rounded-2xl bg-[var(--bg-elevated)] p-3">
            <input type="checkbox" checked={pushDraft.inactivity_enabled} disabled={pushSaving} onChange={(event) => setPushDraft((value) => ({ ...value, inactivity_enabled: event.target.checked }))} className="mt-1 h-4 w-4 accent-emerald-500" />
            <span><span className="block text-sm font-bold text-[var(--text-primary)]">Avisos de inatividade</span><span className="mt-0.5 block text-xs text-[var(--text-secondary)]">No 4º, 8º e 14º dia sem atividade válida. Cada marco é enviado uma vez por período.</span></span>
          </label>
          <label className="flex items-start gap-3 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3">
            <input type="checkbox" checked={pushDraft.push_notifications_enabled} disabled={pushSaving} onChange={(event) => setPushDraft((value) => ({ ...value, push_notifications_enabled: event.target.checked }))} className="mt-1 h-4 w-4 accent-sky-500" />
            <span><span className="block text-sm font-bold text-[var(--text-primary)]">Ativar Push remoto neste aparelho</span><span className="mt-0.5 block text-xs text-[var(--text-secondary)]">É separado do horário do lembrete. Android precisa de Firebase configurado; iOS precisa de APNs. Sem essa configuração, o horário permanece salvo e o app não tenta inicializar o serviço nativo.</span></span>
          </label>
          {pushError && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">{pushError}</p>}
          {pushMessage && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">{pushMessage}</p>}
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">O horário diário é salvo no seu perfil. A entrega de notificações depende de Push remoto habilitado e da configuração Firebase/APNs no build. No navegador, o endereço precisa usar HTTPS.</p>
          <button type="submit" disabled={pushSaving} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50">{pushSaving && <LoaderCircle className="h-4 w-4 animate-spin" />}{pushSaving ? 'Salvando…' : 'Salvar notificações'}</button>
        </form> : <p className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">Entre com uma conta sincronizada para configurar notificações e salvar essas preferências.</p>}
      </section>

      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-500" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Sessão e privacidade</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Ao sair, o Supabase encerra e remove a sessão autenticada deste dispositivo. Treinos, dieta, métricas e tema permanecem salvos na conta ou no armazenamento local.
            </p>
          </div>
        </div>
        {canManageAuth && (
          <button type="button" onClick={() => setConfirmSignOut(true)} className="touch-target mt-4 inline-flex items-center gap-2 rounded-xl border border-red-500/25 px-4 text-xs font-bold text-red-600 hover:bg-red-500/5">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sair da conta
          </button>
        )}
        {isLocalFallback && <p className="mt-4 text-xs text-[var(--text-muted)]">Nenhuma sessão Supabase está ativa no modo local.</p>}
      </section>

      <p className="px-1 text-center text-[11px] font-medium tracking-wide text-[var(--text-muted)]">e.fit v{APP_VERSION}</p>

      <ConfirmDialog
        open={confirmSignOut}
        title="Sair da conta?"
        description="Sua sessão será removida deste dispositivo. Seus dados salvos não serão apagados."
        confirmLabel="Sair da conta"
        loading={signingOut}
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => void handleSignOut()}
      />
      {avatarCropSource && <AvatarCropDialog src={avatarCropSource} busy={avatarBusy} onCancel={() => setAvatarCropSource(null)} onConfirm={(file) => void handleAvatarConfirm(file)} />}
    </div>
  );
}
