import { useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageSquareText } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { friendlyRequestError } from '@/lib/requestErrors';
import { submitFeedback, type FeedbackCategory } from '@/services/feedbackService';

const CATEGORIES: FeedbackCategory[] = ['Geral', 'Treinos', 'Dieta', 'Compras', 'Métricas', 'Bug'];

export function FeedbackPage() {
  const { userId, isLocalFallback } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = location.state as { sourceRoute?: string } | null;
  const sourceRoute = routeState?.sourceRoute || '/feedback';
  const [impression, setImpression] = useState('');
  const [improvements, setImprovements] = useState('');
  const [category, setCategory] = useState<FeedbackCategory | ''>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submitLock = useRef(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitLock.current || !userId) return;
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await submitFeedback(userId, { impression, improvements, category, sourceRoute });
      setSent(true);
      setImpression('');
      setImprovements('');
      setCategory('');
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível enviar agora. Tente novamente em instantes.'));
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 pb-8">
      <header className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600"><MessageSquareText className="h-5 w-5" aria-hidden="true" /></span>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Sua voz ajuda o e.fit</p>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Feedback</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Conte o que está funcionando e o que podemos melhorar.</p>
        </div>
      </header>

      {isLocalFallback && <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">Configure uma sessão Supabase para enviar feedback. Seu texto não será armazenado somente neste dispositivo.</p>}
      {sent && <div role="status" className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200"><strong>Feedback enviado. Obrigado!</strong><p className="mt-1">Sua resposta foi registrada para a equipe e.fit.</p></div>}

      <form onSubmit={(event) => void handleSubmit(event)} className="efit-surface space-y-4 rounded-3xl border p-4 sm:p-6">
        <label className="block text-sm font-bold text-[var(--text-primary)]" htmlFor="feedback-impression">O que achou do app?
          <span className="mt-1 block text-xs font-normal text-[var(--text-muted)]">Impressões gerais e pontos positivos.</span>
          <textarea id="feedback-impression" required minLength={2} maxLength={5000} rows={4} value={impression} onChange={(event) => setImpression(event.target.value)} placeholder="O que tem funcionado bem para você?" className="mt-2 w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm font-normal text-[var(--text-primary)]" />
        </label>
        <label className="block text-sm font-bold text-[var(--text-primary)]" htmlFor="feedback-improvements">O que pode melhorar?
          <span className="mt-1 block text-xs font-normal text-[var(--text-muted)]">Sugestões, dificuldades ou problemas encontrados.</span>
          <textarea id="feedback-improvements" required minLength={2} maxLength={5000} rows={4} value={improvements} onChange={(event) => setImprovements(event.target.value)} placeholder="Conte onde encontrou atrito ou o que gostaria de ver." className="mt-2 w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm font-normal text-[var(--text-primary)]" />
        </label>
        <label htmlFor="feedback-category" className="block text-xs font-semibold text-[var(--text-secondary)]">Área (opcional)
          <select id="feedback-category" value={category} onChange={(event) => setCategory(event.target.value as FeedbackCategory | '')} className="mt-1 h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]">
            <option value="">Escolha uma área</option>
            {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <p className="text-[11px] text-[var(--text-muted)]">Tela de origem: {sourceRoute}. Plataforma detectada automaticamente no envio.</p>
        {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={submitting || isLocalFallback || !impression.trim() || !improvements.trim()} className="touch-target efit-gradient rounded-xl px-5 text-sm font-bold text-zinc-950 disabled:opacity-50">{submitting ? 'Enviando...' : 'Enviar feedback'}</button>
          <button type="button" onClick={() => navigate(-1)} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-semibold text-[var(--text-secondary)]"><ArrowLeft className="h-4 w-4" />Voltar</button>
        </div>
      </form>
    </div>
  );
}
