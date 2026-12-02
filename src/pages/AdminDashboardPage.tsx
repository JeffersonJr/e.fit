import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, Users, Activity, MessageSquareText, RefreshCw } from 'lucide-react';
import { friendlyRequestError } from '@/lib/requestErrors';
import {
  loadAdminDashboard,
  loadAdminPresence,
  updateAdminFeedbackStatus,
  type AdminDashboardData,
  type AdminDashboardFilters,
  type AdminFeedbackRow,
} from '@/services/adminService';

const EMPTY_DATA: AdminDashboardData = { users: [], activity: [], feedback: [] };
const EMPTY_FILTERS: AdminDashboardFilters = { userId: '', from: '', to: '', action: '' };

function formatDate(value: string | null): string {
  if (!value) return 'Ainda não registrado';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

function getPresence(value: string | null): { online: boolean; label: string } {
  if (!value) return { online: false, label: 'Sem atividade registrada' };
  const secondsSinceSeen = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  if (secondsSinceSeen <= 180) return { online: true, label: 'Online agora' };
  if (secondsSinceSeen < 3600) {
    return { online: false, label: `Visto por último há ${Math.max(1, Math.floor(secondsSinceSeen / 60))} min` };
  }
  return { online: false, label: `Visto por último em ${formatDate(value)}` };
}

function actionLabel(action: string): string {
  return ({ access: 'Acesso', workout: 'Treinos', diet: 'Dieta', measure: 'Medidas', shopping: 'Compras', feedback: 'Feedback' } as Record<string, string>)[action] ?? action;
}

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData>(EMPTY_DATA);
  const [filters, setFilters] = useState<AdminDashboardFilters>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [statusSaving, setStatusSaving] = useState<string | null>(null);
  const initialLoadStarted = useRef(false);

  const fetchData = useCallback(async (nextFilters: AdminDashboardFilters) => {
    setLoading(true);
    setError(null);
    setDenied(false);
    try {
      setData(await loadAdminDashboard(nextFilters));
      setAuthorized(true);
    } catch (cause) {
      const value = cause as { code?: string; message?: string };
      const forbidden = value.code === '42501' || value.code === '28000' || /admin access|required|permission denied|session supabase autenticada/i.test(value.message ?? '');
      setDenied(forbidden);
      setAuthorized(false);
      setError(forbidden ? 'Esta área é restrita à conta administradora autorizada.' : friendlyRequestError(cause, 'Não foi possível carregar os dados do painel.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialLoadStarted.current) return;
    initialLoadStarted.current = true;
    void fetchData(EMPTY_FILTERS);
  }, [fetchData]);

  useEffect(() => {
    if (!authorized || denied) return;
    let requestInProgress = false;
    const refreshPresence = async () => {
      if (document.visibilityState !== 'visible' || requestInProgress) return;
      requestInProgress = true;
      try {
        const presence = await loadAdminPresence();
        const lastSeenByUser = new Map(presence.map((row) => [row.user_id, row.last_seen_at]));
        setError(null);
        setData((current) => ({
          ...current,
          users: current.users.map((user) => ({
            ...user,
            last_access_at: lastSeenByUser.get(user.id) ?? user.last_access_at,
          })),
        }));
      } catch (cause) {
        const value = cause as { code?: string };
        if (value.code === '42501') {
          setDenied(true);
          setAuthorized(false);
          setError('Esta área é restrita à conta administradora autorizada.');
        } else {
          setError(friendlyRequestError(cause, 'Não foi possível atualizar o status de presença.'));
        }
      } finally {
        requestInProgress = false;
      }
    };
    const timer = window.setInterval(() => void refreshPresence(), 60_000);
    const onVisibility = () => { if (document.visibilityState === 'visible') void refreshPresence(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authorized, denied]);

  async function handleStatusChange(feedback: AdminFeedbackRow, status: AdminFeedbackRow['status']) {
    if (statusSaving) return;
    setStatusSaving(feedback.id);
    setError(null);
    try {
      await updateAdminFeedbackStatus(feedback.id, status);
      setData((current) => ({
        ...current,
        feedback: current.feedback.map((item) => item.id === feedback.id ? { ...item, status } : item),
      }));
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível atualizar o status do feedback.'));
    } finally {
      setStatusSaving(null);
    }
  }

  if (denied) {
    return <section className="efit-surface rounded-3xl border p-6" role="alert"><ShieldCheck className="h-8 w-8 text-amber-500" /><h1 className="mt-3 text-xl font-extrabold">Acesso restrito</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">{error}</p></section>;
  }

  return (
    <div className="min-w-0 space-y-5 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600"><ShieldCheck className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Acompanhamento do teste</p><h1 className="text-2xl font-extrabold">Painel e.fit</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Usuários, atividade e feedbacks do período de teste.</p></div></div>
        <button type="button" disabled={loading} onClick={() => void fetchData(filters)} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-semibold disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Atualizar</button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
      {loading && <p role="status" className="efit-surface rounded-2xl border p-5 text-sm text-[var(--text-secondary)]">Carregando dados administrativos...</p>}

      {!loading && !error && <>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryCard icon={<Users className="h-4 w-4" />} label="Usuários" value={data.users.length} />
          <SummaryCard icon={<Activity className="h-4 w-4" />} label="Registros de atividade" value={data.activity.length} />
          <SummaryCard icon={<MessageSquareText className="h-4 w-4" />} label="Feedbacks" value={data.feedback.length} />
        </div>

        <section className="efit-surface rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold">Filtrar atividade e feedback</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Usuário<select value={filters.userId} onChange={(event) => setFilters((current) => ({ ...current, userId: event.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-sm"><option value="">Todos</option>{data.users.map((user) => <option key={user.id} value={user.id}>{user.name || user.email || user.id}</option>)}</select></label>
            <label className="text-xs font-semibold text-[var(--text-secondary)]">De<input type="date" value={filters.from} onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-sm" /></label>
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Até<input type="date" value={filters.to} onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-sm" /></label>
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Ação<select value={filters.action} onChange={(event) => setFilters((current) => ({ ...current, action: event.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-sm"><option value="">Todas</option>{['access', 'workout', 'diet', 'measure', 'shopping', 'feedback'].map((action) => <option key={action} value={action}>{actionLabel(action)}</option>)}</select></label>
            <button type="button" disabled={loading} onClick={() => void fetchData(filters)} className="touch-target self-end rounded-lg efit-gradient px-3 text-xs font-bold text-zinc-950 disabled:opacity-50">Aplicar filtros</button>
          </div>
        </section>

        <section className="efit-surface rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold">Usuários cadastrados</h2>
          {data.users.length === 0 ? <p className="py-5 text-sm text-[var(--text-muted)]">Ainda não há usuários cadastrados.</p> : <div className="mt-3 space-y-2">{data.users.map((user) => { const presence = getPresence(user.last_access_at); return <article key={user.id} className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"><div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><p className="break-words text-sm font-bold">{user.name || 'Sem nome'}</p><p className="break-all text-xs text-[var(--text-muted)]">{user.email || 'Sem e-mail'}</p></div><div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"><span className="inline-flex items-center gap-1.5 text-xs font-semibold"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${presence.online ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />{presence.label}</span><span className="text-xs font-semibold">{user.onboarding_done ? 'Onboarding concluído' : 'Onboarding pendente'}</span></div></div><p className="mt-2 break-words text-[11px] text-[var(--text-secondary)]">Cadastro {formatDate(user.created_at)} · {user.active_days} {user.active_days === 1 ? 'dia ativo' : 'dias ativos'}</p></article>; })}</div>}
        </section>

        <section className="efit-surface rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold">Atividade por usuário</h2>
          {data.activity.length === 0 ? <p className="py-5 text-sm text-[var(--text-muted)]">Nenhuma atividade encontrada para os filtros selecionados.</p> : <div className="mt-3 max-h-[32rem] space-y-2 overflow-y-auto">{data.activity.map((item) => <article key={item.id} className="min-w-0 rounded-xl border border-[var(--border-subtle)] p-3"><div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:justify-between"><p className="min-w-0 break-all text-xs font-bold">{item.name || item.email || item.user_id} · {actionLabel(item.action)}</p><time className="shrink-0 text-[11px] text-[var(--text-muted)]">{formatDate(item.occurred_at)}</time></div><p className="mt-1 break-all text-[11px] text-[var(--text-secondary)]">{item.route || 'Ação registrada'}{item.platform ? ` · ${item.platform}` : ''}</p></article>)}</div>}
        </section>

        <section className="efit-surface rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold">Caixa de feedbacks</h2>
          {data.feedback.length === 0 ? <p className="py-5 text-sm text-[var(--text-muted)]">Ainda não há feedbacks.</p> : <div className="mt-3 space-y-3">{data.feedback.map((item) => <article key={item.id} className="min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:p-4"><div className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><p className="break-all text-xs font-bold">{item.name || 'Usuário'} · {item.email || item.user_id}</p><p className="mt-1 break-words text-[11px] text-[var(--text-muted)]">{formatDate(item.created_at)} · {item.category || 'Geral'} · {item.source_route} · {item.platform}</p></div><select aria-label="Status do feedback" value={item.status} disabled={statusSaving === item.id} onChange={(event) => void handleStatusChange(item, event.target.value as AdminFeedbackRow['status'])} className="touch-target h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs sm:w-auto"><option value="new">Novo</option><option value="review">Em análise</option><option value="resolved">Resolvido</option></select></div><div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2"><div className="min-w-0"><p className="text-[10px] font-bold uppercase text-emerald-600">O que achou</p><p className="mt-1 break-words whitespace-pre-wrap text-xs leading-relaxed">{item.impression}</p></div><div className="min-w-0"><p className="text-[10px] font-bold uppercase text-emerald-600">Pode melhorar</p><p className="mt-1 break-words whitespace-pre-wrap text-xs leading-relaxed">{item.improvements}</p></div></div></article>)}</div>}
        </section>
      </>}
    </div>
  );
}

function SummaryCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return <div className="efit-surface rounded-2xl border p-4"><div className="flex items-center gap-2 text-[var(--text-muted)]">{icon}<span className="text-xs font-semibold">{label}</span></div><p className="mt-2 text-2xl font-extrabold">{value}</p></div>;
}
