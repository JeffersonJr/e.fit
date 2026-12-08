import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { friendlyRequestError } from '@/lib/requestErrors';
import { useToast } from '@/hooks/useToast';
import { BrandLogo } from './BrandLogo';
import { ErrorState, LoadingState } from './StateViews';
import { ThemeToggle } from './ThemeToggle';

export function AuthGate({ children }: { children: ReactNode }) {
  const { userId, loading, authError, retryAuth, signInWithEmail, signUpWithEmail, resendConfirmation, requestPasswordRecovery } = useAuth();
  const { showToast } = useToast();
  const { pathname, search } = useLocation();

  const [mode, setMode] = useState<'login' | 'signup' | 'recovery'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [secondarySubmitting, setSecondarySubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const submitLock = useRef(false);
  const secondaryLock = useRef(false);

  if (pathname === '/' || pathname === '/reset-password') {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-primary)] p-4">
        <div className="w-full max-w-sm">
          <LoadingState message="Preparando seu espaço e.fit..." />
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-primary)] p-4">
        <div className="w-full max-w-md">
          <ErrorState title="Não foi possível verificar sua conta" message={authError} onRetry={() => void retryAuth()} />
        </div>
      </div>
    );
  }

  if (userId) {
    return <>{children}</>;
  }

  if (pathname !== '/login') {
    return <Navigate to="/login" replace state={{ from: pathname }} />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setErrorMsg(null);
    setActionMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
        showToast({ type: 'success', title: 'Bem-vindo de volta ao e.fit!' });
      } else if (mode === 'signup') {
        await signUpWithEmail(email.trim(), password, name, new URLSearchParams(search).get('ref') ?? undefined);
        showToast({
          type: 'success',
          title: 'Conta criada!',
          description: 'Verifique seu e-mail caso a confirmação esteja ativa.',
        });
      } else {
        await requestPasswordRecovery(email.trim());
        setActionMessage('Se houver uma conta para esse endereço, enviaremos um link para redefinir sua senha. Confira também o spam.');
      }
    } catch (err) {
      const msg = friendlyRequestError(err, 'Não foi possível concluir a solicitação. Tente novamente.');
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Falha na autenticação', description: msg });
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  async function handleResendConfirmation() {
    if (secondaryLock.current || !email.trim()) return;
    secondaryLock.current = true;
    setSecondarySubmitting(true);
    setErrorMsg(null);
    setActionMessage(null);
    try {
      await resendConfirmation(email.trim());
      setActionMessage('Se houver uma confirmação pendente para esse endereço, enviaremos um novo link. Confira também o spam.');
    } catch (err) {
      setErrorMsg(friendlyRequestError(err, 'Não foi possível reenviar a confirmação. Tente novamente.'));
    } finally {
      secondaryLock.current = false;
      setSecondarySubmitting(false);
    }
  }

  return (
    <div className="pt-safe pb-safe px-safe flex min-h-dvh flex-col justify-center bg-[var(--bg-primary)] py-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo size="md" />
          <ThemeToggle compact />
        </div>

        <div className="efit-surface rounded-3xl border p-6 shadow-xl">
          <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
            {mode === 'login' ? 'Entrar na sua conta' : mode === 'signup' ? 'Criar conta no e.fit' : 'Recuperar senha'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Seus treinos, dietas e métricas ficam isolados com segurança.
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Nome
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                E-mail
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {mode !== 'recovery' && <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Senha
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
              />
            </div>}

            {errorMsg && (
              <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                {errorMsg}
              </p>
            )}
            {actionMessage && <p role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{actionMessage}</p>}

            <button
              type="submit"
              disabled={submitting || secondarySubmitting || (mode !== 'recovery' && !password)}
              className="touch-target efit-gradient w-full rounded-xl px-4 text-sm font-bold text-zinc-950 shadow-md transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting
                ? 'Processando...'
                : mode === 'login'
                  ? 'Entrar'
                  : mode === 'signup'
                    ? 'Criar conta'
                    : 'Enviar link de recuperação'}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-[var(--text-muted)]">
            {mode === 'login' ? (
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                <button type="button" disabled={submitting || secondarySubmitting} onClick={() => { setMode('signup'); setErrorMsg(null); setActionMessage(null); }} className="touch-target font-semibold text-emerald-500 hover:underline disabled:opacity-50">Não tem conta? Cadastre-se</button>
                <button type="button" disabled={submitting || secondarySubmitting || !email.trim()} onClick={() => { setMode('recovery'); setErrorMsg(null); setActionMessage(null); }} className="touch-target font-semibold text-emerald-500 hover:underline disabled:opacity-50">Esqueceu a senha?</button>
                <button type="button" disabled={submitting || secondarySubmitting || !email.trim()} onClick={() => void handleResendConfirmation()} className="touch-target font-semibold text-[var(--text-muted)] hover:underline disabled:opacity-50">{secondarySubmitting ? 'Enviando...' : 'Reenviar confirmação'}</button>
              </div>
            ) : mode === 'signup' ? (
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                <button type="button" disabled={submitting || secondarySubmitting} onClick={() => { setMode('login'); setErrorMsg(null); setActionMessage(null); }} className="touch-target font-semibold text-emerald-500 hover:underline disabled:opacity-50">Já possui conta? Entrar</button>
                <button type="button" disabled={submitting || secondarySubmitting || !email.trim()} onClick={() => void handleResendConfirmation()} className="touch-target font-semibold text-[var(--text-muted)] hover:underline disabled:opacity-50">{secondarySubmitting ? 'Enviando...' : 'Reenviar confirmação'}</button>
              </div>
            ) : (
              <button type="button" disabled={submitting || secondarySubmitting} onClick={() => { setMode('login'); setErrorMsg(null); setActionMessage(null); }} className="touch-target font-semibold text-emerald-500 hover:underline disabled:opacity-50">Voltar para entrar</button>
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
          <a href="https://www.evolves.site/pt/sobre" target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-500 hover:underline">Sobre a Evolves</a>
          {' · '}
          <Link to="/#contato" className="font-semibold text-emerald-500 hover:underline">Contato</Link>
        </p>
      </div>
    </div>
  );
}
