import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { BrandLogo } from './BrandLogo';
import { ErrorState, LoadingState } from './StateViews';
import { ThemeToggle } from './ThemeToggle';

export function AuthGate({ children }: { children: ReactNode }) {
  const { userId, loading, authError, retryAuth, isLocalFallback, signInWithEmail, signUpWithEmail } = useAuth();
  const { showToast } = useToast();
  const { pathname } = useLocation();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  if (isLocalFallback || userId || pathname === '/about' || pathname === '/contact') {
    return <>{children}</>;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
        showToast({ type: 'success', title: 'Bem-vindo de volta ao e.fit!' });
      } else {
        await signUpWithEmail(email.trim(), password, name);
        showToast({
          type: 'success',
          title: 'Conta criada!',
          description: 'Verifique seu e-mail caso a confirmação esteja ativa.',
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao autenticar. Tente novamente.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Falha na autenticação', description: msg });
    } finally {
      setSubmitting(false);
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
            {mode === 'login' ? 'Entrar na sua conta' : 'Criar conta no e.fit'}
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

            <div>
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
            </div>

            {errorMsg && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="touch-target efit-gradient w-full rounded-xl px-4 text-sm font-bold text-zinc-950 shadow-md transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting
                ? 'Processando...'
                : mode === 'login'
                  ? 'Entrar'
                  : 'Criar conta'}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-[var(--text-muted)]">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                }}
                className="touch-target font-semibold text-emerald-500 hover:underline"
              >
                Não tem conta? Cadastre-se
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className="touch-target font-semibold text-emerald-500 hover:underline"
              >
                Já possui conta? Entrar
              </button>
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
          <Link to="/about" className="font-semibold text-emerald-500 hover:underline">Sobre</Link>
          {' · '}
          <Link to="/contact" className="font-semibold text-emerald-500 hover:underline">Contato</Link>
        </p>
      </div>
    </div>
  );
}
