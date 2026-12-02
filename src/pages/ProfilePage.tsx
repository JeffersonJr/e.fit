import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, LogOut, Mail, Monitor, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { useToast } from '@/hooks/useToast';
import { friendlyRequestError } from '@/lib/requestErrors';
import { APP_VERSION } from '@/lib/appVersion';
import { updateProfileSex } from '@/services/profileService';
import { isCurrentUserAdmin } from '@/services/adminService';
import type { ProfileSex } from '@/types';

export function ProfilePage() {
  const {
    supabaseUser,
    userId,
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
  const nameSubmitLock = useRef(false);

  const currentEmail = supabaseUser?.email ?? profile?.email ?? null;
  const canManageAuth = Boolean(!isLocalFallback && supabaseUser);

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
      showToast({ type: 'error', title: 'Não foi possível atualizar o perfil', description: error instanceof Error ? error.message : 'Tente novamente.' });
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
        description: error instanceof Error ? error.message : 'Tente novamente.',
      });
    } finally {
      setSigningOut(false);
    }
  }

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

      <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Perfil corporal</h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">Essa escolha ajusta a silhueta e o cálculo de referência exibidos no app.</p>
        <label htmlFor="profile-sex" className="mt-3 block text-xs font-semibold text-[var(--text-secondary)]">Perfil para métricas</label>
        <select id="profile-sex" value={profile?.sex ?? ''} disabled={sexSaving} onChange={(event) => void handleSexChange(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-60">
          <option value="">Ainda não definido</option>
          <option value="female">Mulher</option>
          <option value="male">Homem</option>
        </select>
        {sexSaving && <p role="status" className="mt-2 text-xs text-[var(--text-muted)]">Salvando preferência...</p>}
      </section>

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
    </div>
  );
}
