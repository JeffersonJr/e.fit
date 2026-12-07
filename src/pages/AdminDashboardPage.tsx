import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, Users, Activity, MessageSquareText, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { friendlyRequestError } from '@/lib/requestErrors';
import { useAuth } from '@/hooks/useAuth';
import {
  loadAdminDashboard,
  loadAdminErrorLogs,
  loadAdminPresence,
  deleteAdminFeedback,
  deleteAdminUser,
  updateAdminFeedbackStatus,
  type AdminDashboardData,
  type AdminDashboardFilters,
  type AdminFeedbackRow,
  type AdminUserRow,
} from '@/services/adminService';
import { ProfessionalBillingSettings } from '@/components/ProfessionalBillingSettings';

const EMPTY_DATA: AdminDashboardData = { users: [], activity: [], feedback: [], error_logs: [] };
const EMPTY_FILTERS: AdminDashboardFilters = { userId: '', from: '', to: '', action: '' };
const FEEDBACK_COLUMNS: { status: AdminFeedbackRow['status']; label: string; accent: string }[] = [
  { status: 'new', label: 'Novos', accent: 'border-t-sky-500' },
  { status: 'review', label: 'Resolvendo', accent: 'border-t-amber-500' },
  { status: 'resolved', label: 'Resolvido', accent: 'border-t-emerald-500' },
  { status: 'blocked', label: 'Bloqueado', accent: 'border-t-rose-500' },
];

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
  const { userId: adminId } = useAuth();
  const [data, setData] = useState<AdminDashboardData>(EMPTY_DATA);
  const [filters, setFilters] = useState<AdminDashboardFilters>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [statusSaving, setStatusSaving] = useState<string | null>(null);
  const [pendingDeleteFeedback, setPendingDeleteFeedback] = useState<AdminFeedbackRow | null>(null);
  const [feedbackDeleteSaving, setFeedbackDeleteSaving] = useState(false);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<AdminUserRow | null>(null);
  const [userDeleteSaving, setUserDeleteSaving] = useState(false);
  const [presenceFilter, setPresenceFilter] = useState<'all' | 'online' | 'recent' | 'inactive'>('all');
  const initialLoadStarted = useRef(false);

  const onlineCount = data.users.filter((user) => getPresence(user.last_access_at).online).length;
  const recentCount = data.users.filter((user) => user.last_access_at && Date.now() - new Date(user.last_access_at).getTime() <= 86_400_000).length;
  const visibleUsers = data.users.filter((user) => {
    const last = user.last_access_at ? Date.now() - new Date(user.last_access_at).getTime() : Infinity;
    if (presenceFilter === 'online') return last <= 180_000;
    if (presenceFilter === 'recent') return last <= 86_400_000;
    if (presenceFilter === 'inactive') return last > 86_400_000;
    return true;
  });

  const fetchData = useCallback(async (nextFilters: AdminDashboardFilters) => {
    setLoading(true);
    setError(null);
    setDenied(false);
    try {
      const [dashboard, errorLogs] = await Promise.all([loadAdminDashboard(nextFilters), loadAdminErrorLogs()]);
      setData({ ...dashboard, error_logs: errorLogs });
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
    const previousStatus = feedback.status;
    setStatusSaving(feedback.id);
    setError(null);
    setData((current) => ({
      ...current,
      feedback: current.feedback.map((item) => item.id === feedback.id ? { ...item, status } : item),
    }));
    try {
      await updateAdminFeedbackStatus(feedback.id, status);
    } catch (cause) {
      setData((current) => ({
        ...current,
        feedback: current.feedback.map((item) => item.id === feedback.id ? { ...item, status: previousStatus } : item),
      }));
      setError(friendlyRequestError(cause, 'Não foi possível atualizar o status do feedback.'));
    } finally {
      setStatusSaving(null);
    }
  }

  async function handleDeleteFeedback() {
    if (!pendingDeleteFeedback || feedbackDeleteSaving) return;
    const target = pendingDeleteFeedback;
    setFeedbackDeleteSaving(true);
    setError(null);
    try {
      await deleteAdminFeedback(target.id);
      setData((current) => ({ ...current, feedback: current.feedback.filter((item) => item.id !== target.id) }));
      setPendingDeleteFeedback(null);
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível excluir o feedback.'));
    } finally {
      setFeedbackDeleteSaving(false);
    }
  }

  async function handleDeleteUser() {
    if (!pendingDeleteUser || userDeleteSaving) return;
    const target = pendingDeleteUser; setUserDeleteSaving(true); setError(null);
    try {
      const result = await deleteAdminUser(target.id);
      setData((current) => ({ ...current, users: current.users.filter((user) => user.id !== target.id), activity: current.activity.filter((row) => row.user_id !== target.id), feedback: current.feedback.filter((row) => row.user_id !== target.id) }));
      setPendingDeleteUser(null);
      if (result.avatarCleanupFailed) setError('Conta excluída, mas a foto de perfil não pôde ser removida do Storage. Remova-a pelo painel Storage do Supabase.');
    } catch (cause) { setError(friendlyRequestError(cause, 'Não foi possível excluir a conta.')); }
    finally { setUserDeleteSaving(false); }
  }

  if (denied) {
    return <section className="efit-surface rounded-3xl border p-6" role="alert"><ShieldCheck className="h-8 w-8 text-amber-500" /><h1 className="mt-3 text-xl font-extrabold">Acesso restrito</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">{error}</p></section>;
  }

  return (
    <>
    <div className="min-w-0 space-y-5 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600"><ShieldCheck className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Acompanhamento do teste</p><h1 className="text-2xl font-extrabold">Painel e.fit</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Usuários, atividade e feedbacks do período de teste.</p></div></div>
        <button type="button" disabled={loading} onClick={() => void fetchData(filters)} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-semibold disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Atualizar</button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
      {loading && <p role="status" className="efit-surface rounded-2xl border p-5 text-sm text-[var(--text-secondary)]">Carregando dados administrativos...</p>}

      {!loading && !error && <>
        <ProfessionalBillingSettings />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryCard icon={<Users className="h-4 w-4" />} label="Usuários" value={data.users.length} />
          <SummaryCard icon={<Activity className="h-4 w-4" />} label="Registros de atividade" value={data.activity.length} />
          <SummaryCard icon={<MessageSquareText className="h-4 w-4" />} label="Feedbacks" value={data.feedback.length} />
        </div>

        <section className="efit-surface rounded-3xl border p-4 sm:p-5">
          <div className="flex items-center gap-2"><TriangleAlert className="h-4 w-4 text-amber-500"/><h2 className="text-sm font-extrabold">Erros críticos</h2><span className="text-xs text-[var(--text-muted)]">{data.error_logs.length} recentes</span></div>
          {data.error_logs.length === 0 ? <p className="mt-3 text-sm text-[var(--text-muted)]">Nenhum erro crítico registrado.</p> : <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">{data.error_logs.map((item) => <article key={item.id} className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold">{item.error_name} · {item.email || 'Conta removida'}</p><time className="text-[11px] text-[var(--text-muted)]">{formatDate(item.created_at)}</time></div><p className="mt-1 break-words text-xs text-[var(--text-secondary)]">{item.message}</p><p className="mt-1 break-all text-[11px] text-[var(--text-muted)]">{item.context} · {item.route || '/'} · {item.platform || 'unknown'}</p></article>)}</div>}
        </section>

        <section className="efit-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4" aria-label="Filtro de presença dos usuários">
          <div><h2 className="text-sm font-extrabold">Presença</h2><p className="text-xs text-[var(--text-secondary)]">{onlineCount} online agora · {recentCount} ativos nas últimas 24 h</p></div>
          <div className="flex flex-wrap gap-2">{([['all','Todos'],['online','Online'],['recent','Ativos 24 h'],['inactive','Mais antigos']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={presenceFilter===value} onClick={()=>setPresenceFilter(value)} className={`touch-target rounded-full border px-3 text-xs font-bold ${presenceFilter===value?'efit-gradient border-transparent text-zinc-950':'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>{label}</button>)}</div>
        </section>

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
          {data.users.length === 0 ? <p className="py-5 text-sm text-[var(--text-muted)]">Ainda não há usuários cadastrados.</p> : visibleUsers.length === 0 ? <p className="py-5 text-sm text-[var(--text-muted)]">Nenhum usuário corresponde a este filtro de presença.</p> : <div className="mt-3 space-y-2">{visibleUsers.map((user) => { const presence = getPresence(user.last_access_at); return <article key={user.id} className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"><div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><p className="break-words text-sm font-bold">{user.name || 'Sem nome'}</p><p className="break-all text-xs text-[var(--text-muted)]">{user.email || 'Sem e-mail'}</p></div><div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"><span className="inline-flex items-center gap-1.5 text-xs font-semibold"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${presence.online ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />{presence.label}</span><span className="text-xs font-semibold">{user.onboarding_done ? 'Onboarding concluído' : 'Onboarding pendente'}</span>{adminId !== user.id && <button type="button" disabled={userDeleteSaving} onClick={()=>setPendingDeleteUser(user)} className="touch-target inline-flex items-center gap-1 rounded-lg px-2 text-xs font-bold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/>Excluir conta</button>}</div></div><p className="mt-2 break-words text-[11px] text-[var(--text-secondary)]">Cadastro {formatDate(user.created_at)} · {user.active_days} {user.active_days === 1 ? 'dia ativo' : 'dias ativos'}</p></article>; })}</div>}
        </section>

        <section className="efit-surface rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold">Atividade por usuário</h2>
          {data.activity.length === 0 ? <p className="py-5 text-sm text-[var(--text-muted)]">Nenhuma atividade encontrada para os filtros selecionados.</p> : <div className="mt-3 max-h-[32rem] space-y-2 overflow-y-auto">{data.activity.map((item) => <article key={item.id} className="min-w-0 rounded-xl border border-[var(--border-subtle)] p-3"><div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:justify-between"><p className="min-w-0 break-all text-xs font-bold">{item.name || item.email || item.user_id} · {actionLabel(item.action)}</p><time className="shrink-0 text-[11px] text-[var(--text-muted)]">{formatDate(item.occurred_at)}</time></div><p className="mt-1 break-all text-[11px] text-[var(--text-secondary)]">{item.route || 'Ação registrada'}{item.platform ? ` · ${item.platform}` : ''}</p></article>)}</div>}
        </section>

        <section className="efit-surface min-w-0 rounded-3xl border p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">Caixa de feedbacks</h2>
            <span className="text-xs text-[var(--text-muted)]">{data.feedback.length} {data.feedback.length === 1 ? 'feedback' : 'feedbacks'}</span>
          </div>
          {data.feedback.length === 0 && !loading ? (
            <p className="mt-3 rounded-2xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-sm text-[var(--text-muted)]">Ainda não há feedbacks.</p>
          ) : (
            <div className="horizontal-chip-list -mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4">
              {FEEDBACK_COLUMNS.map((column) => {
                const items = data.feedback.filter((item) => item.status === column.status);
                return (
                  <section key={column.status} aria-label={`${column.label}: ${items.length} feedbacks`} className={`min-w-[min(86vw,22rem)] snap-start rounded-2xl border border-t-4 border-[var(--border-subtle)] ${column.accent} bg-[var(--bg-surface)] p-3 sm:min-w-0`}>
                    <header className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[var(--text-primary)]">{column.label}</h3>
                      <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-[var(--bg-elevated)] px-2 py-1 text-xs font-bold text-[var(--text-secondary)]">{items.length}</span>
                    </header>
                    {items.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-6 text-center text-xs text-[var(--text-muted)]">Nenhum feedback nesta coluna.</p>
                    ) : (
                      <div className="space-y-3">
                        {items.map((item) => (
                          <article key={item.id} className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                            <div className="flex min-w-0 items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="break-all text-xs font-bold">{item.name || 'Usuário'} · {item.email || item.user_id}</p>
                                <p className="mt-1 break-words text-[11px] leading-relaxed text-[var(--text-muted)]">{formatDate(item.created_at)} · {item.category || 'Geral'} · {item.source_route} · {item.platform}</p>
                              </div>
                              <button type="button" aria-label={`Excluir feedback de ${item.name || item.email || 'usuário'}`} disabled={feedbackDeleteSaving || statusSaving === item.id} onClick={() => setPendingDeleteFeedback(item)} className="touch-target inline-flex shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-50">
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                            <div className="mt-3 space-y-2">
                              <div>
                                <p className="text-[10px] font-bold uppercase text-emerald-600">O que achou</p>
                                <p className="mt-1 break-words whitespace-pre-wrap text-xs leading-relaxed">{item.impression}</p>
                              </div>
                              <div>
                                <p className="text-[10px] font-bold uppercase text-emerald-600">Pode melhorar</p>
                                <p className="mt-1 break-words whitespace-pre-wrap text-xs leading-relaxed">{item.improvements}</p>
                              </div>
                            </div>
                            <label className="mt-3 block text-[10px] font-bold text-[var(--text-muted)]" htmlFor={`feedback-status-${item.id}`}>Mover para</label>
                            <select id={`feedback-status-${item.id}`} aria-label="Mover feedback de coluna" value={item.status} disabled={statusSaving === item.id} onChange={(event) => void handleStatusChange(item, event.target.value as AdminFeedbackRow['status'])} className="touch-target mt-1 h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-semibold">
                              {FEEDBACK_COLUMNS.map((option) => <option key={option.status} value={option.status}>{option.label}</option>)}
                            </select>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </>}
    </div>
    <ConfirmDialog
      open={pendingDeleteFeedback !== null}
      title="Excluir feedback?"
      description="Esta ação remove permanentemente o feedback do painel. O usuário não poderá recuperá-lo."
      confirmLabel="Excluir feedback"
      loading={feedbackDeleteSaving}
      onConfirm={() => void handleDeleteFeedback()}
      onCancel={() => { if (!feedbackDeleteSaving) setPendingDeleteFeedback(null); }}
    />
    <ConfirmDialog open={pendingDeleteUser !== null} title="Excluir usuário permanentemente?" description={pendingDeleteUser ? `A conta ${pendingDeleteUser.email || pendingDeleteUser.name || ''} e os dados associados serão removidos. Esta ação não pode ser desfeita. Contas administrativas são protegidas.` : ''} confirmLabel="Excluir conta" loading={userDeleteSaving} onConfirm={()=>void handleDeleteUser()} onCancel={()=>{if(!userDeleteSaving)setPendingDeleteUser(null);}} />
    </>
  );
}

function SummaryCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return <div className="efit-surface rounded-2xl border p-4"><div className="flex items-center gap-2 text-[var(--text-muted)]">{icon}<span className="text-xs font-semibold">{label}</span></div><p className="mt-2 text-2xl font-extrabold">{value}</p></div>;
}
