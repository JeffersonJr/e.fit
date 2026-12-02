import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import { friendlyRequestError } from '@/lib/requestErrors';

export function PasswordRecoveryPage() {
  const { updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const requestLock = useRef(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (requestLock.current || submitting) return;
    if (password.length < 6) {
      setError('Use uma senha com pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }

    requestLock.current = true;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await updatePassword(password);
      setPassword('');
      setConfirmation('');
      setSuccess('Senha redefinida. Você já pode entrar com a nova senha.');
      window.setTimeout(() => navigate('/login', { replace: true }), 1200);
    } catch (err) {
      setError(friendlyRequestError(err, 'O link pode ter expirado. Solicite uma nova recuperação e tente novamente.'));
    } finally {
      requestLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="pt-safe pb-safe px-safe flex min-h-dvh items-center justify-center bg-[var(--bg-primary)] py-8 text-[var(--text-primary)]">
      <section className="efit-surface mx-auto w-full max-w-md rounded-3xl border p-6 shadow-xl">
        <header className="mb-6 flex items-center justify-between">
          <BrandLogo size="md" />
          <ThemeToggle compact />
        </header>
        <h1 className="text-xl font-extrabold">Criar nova senha</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Use o link recebido por e-mail para definir uma senha nova.</p>
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <div>
            <label htmlFor="recovery-password" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Nova senha</label>
            <input id="recovery-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm" />
          </div>
          <div>
            <label htmlFor="recovery-confirmation" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Confirmar nova senha</label>
            <input id="recovery-confirmation" type="password" autoComplete="new-password" minLength={6} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm" />
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">{error}</p>}
          {success && <p role="status" className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{success}</p>}
          <button type="submit" disabled={submitting || !password || !confirmation} className="touch-target efit-gradient w-full rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-60">{submitting ? 'Salvando senha...' : 'Salvar nova senha'}</button>
        </form>
        <p className="mt-4 text-center text-xs text-[var(--text-muted)]"><Link to="/login" className="font-semibold text-emerald-600 hover:underline">Voltar para entrar</Link></p>
      </section>
    </main>
  );
}
