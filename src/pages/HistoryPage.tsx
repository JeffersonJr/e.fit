import {
  Calendar,
  Clock,
  Download,
  Dumbbell,
  FileText,
  Flame,
  History as HistoryIcon,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProgressStat } from '@/components/StatCards';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { listSessions } from '@/services/sessionService';
import type { WorkoutSession } from '@/types';

type PeriodFilter = 'all' | '7d' | '30d' | 'custom';

function formatDurationMin(seconds: number): string {
  const mins = Math.round(seconds / 60);
  return `${mins} min`;
}

function formatDateBr(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function HistoryPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(
    null
  );

  const loadHistory = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await listSessions(userId);
      setSessions(data.filter((s) => s.status === 'completed'));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar histórico.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();

    return sessions.filter((s) => {
      const dateMs = new Date(s.completed_at ?? s.started_at).getTime();

      if (period === '7d' && now - dateMs > 7 * 86400_000) return false;
      if (period === '30d' && now - dateMs > 30 * 86400_000) return false;
      if (period === 'custom') {
        if (customStart && dateMs < new Date(customStart).getTime()) return false;
        if (customEnd) {
          const endMs = new Date(customEnd).getTime() + 86400_000 - 1;
          if (dateMs > endMs) return false;
        }
      }

      if (q) {
        const hay = [
          s.workout_name,
          ...s.sets.map((set) => `${set.exercise_name} ${set.muscle_group}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [customEnd, customStart, period, searchQuery, sessions]);

  const aggregates = useMemo(() => {
    const count = filteredSessions.length;
    const totalVolume = filteredSessions.reduce(
      (acc, s) => acc + s.total_volume_kg,
      0
    );
    const avgMinutes =
      count > 0
        ? Math.round(
            filteredSessions.reduce((acc, s) => acc + s.duration_seconds, 0) /
              count /
              60
          )
        : 0;
    return {
      count,
      totalVolume: Math.round(totalVolume),
      avgMinutes,
    };
  }, [filteredSessions]);

  const comparisonSession = useMemo(() => {
    if (!selectedSession) return null;
    const idx = sessions.findIndex((s) => s.id === selectedSession.id);
    if (idx < 0) return null;
    return (
      sessions
        .slice(idx + 1)
        .find(
          (s) =>
            (selectedSession.workout_id &&
              s.workout_id === selectedSession.workout_id) ||
            s.workout_name === selectedSession.workout_name
        ) ?? null
    );
  }, [selectedSession, sessions]);

  function handleExportCsv() {
    if (filteredSessions.length === 0) {
      showToast({
        type: 'warning',
        title: 'Nada para exportar',
        description: 'Nenhuma sessão concluída no filtro atual.',
      });
      return;
    }

    const header = [
      'Data',
      'Treino',
      'Duração (min)',
      'Volume (kg)',
      'Séries concluídas',
      'Observações',
    ];
    const rows = filteredSessions.map((s) => [
      formatDateBr(s.completed_at ?? s.started_at),
      `"${s.workout_name.replace(/"/g, '""')}"`,
      Math.round(s.duration_seconds / 60),
      Math.round(s.total_volume_kg),
      s.sets.filter((set) => set.completed).length,
      `"${(s.notes ?? '').replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'efit-historico-treinos.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast({ type: 'success', title: 'CSV exportado com sucesso!' });
  }

  function handleExportPdf() {
    if (filteredSessions.length === 0) {
      showToast({
        type: 'warning',
        title: 'Nada para imprimir',
        description: 'Conclua pelo menos um treino antes de gerar PDF.',
      });
      return;
    }
    window.print();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Histórico
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Acompanhe sessões concluídas, cargas e compare sua evolução.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] hover:border-emerald-500/40"
          >
            <Download className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] hover:border-sky-500/40"
          >
            <FileText className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            PDF
          </button>
        </div>
      </div>

      {/* Métricas agregadas */}
      <section className="grid grid-cols-3 gap-3">
        <ProgressStat
          label="Treinos"
          value={aggregates.count}
          icon={<Dumbbell className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Volume total"
          value={aggregates.totalVolume}
          unit="kg"
          icon={<Flame className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Duração média"
          value={aggregates.avgMinutes}
          unit="min"
          icon={<Clock className="h-4 w-4" aria-hidden="true" />}
        />
      </section>

      {/* Busca e filtros */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome do treino ou músculo..."
            className="touch-target w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-4 pl-10 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: '7d', label: '7 dias' },
              { id: '30d', label: '30 dias' },
              { id: 'custom', label: 'Personalizado' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPeriod(f.id)}
              className={`touch-target rounded-xl border px-3.5 text-xs font-semibold ${
                period === f.id
                  ? 'efit-gradient border-transparent text-zinc-950'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                De
              </label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Até
              </label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingState message="Carregando histórico..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadHistory()} />
      ) : filteredSessions.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-6 w-6" />}
          title="Nenhum treino concluído ainda"
          description="Inicie e finalize uma sessão de treino para visualizar seu histórico aqui."
          action={
            <Link
              to="/workouts"
              className="touch-target efit-gradient inline-flex items-center rounded-xl px-4 text-sm font-bold text-zinc-950"
            >
              Ir para Meus Treinos
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((session) => {
            const doneSets = session.sets.filter((s) => s.completed).length;
            return (
              <button
                key={session.id}
                type="button"
                onClick={() => setSelectedSession(session)}
                className="efit-surface w-full rounded-2xl border p-4 text-left transition-colors hover:border-emerald-500/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--text-primary)]">
                      {session.workout_name}
                    </h2>
                    <p className="tabular-nums mt-0.5 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDateBr(session.completed_at ?? session.started_at)}
                    </p>
                  </div>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500">
                    Concluído
                  </span>
                </div>

                <div className="tabular-nums mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                  <span>
                    Volume:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {Math.round(session.total_volume_kg)} kg
                    </strong>
                  </span>
                  <span>
                    Duração:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatDurationMin(session.duration_seconds)}
                    </strong>
                  </span>
                  <span>
                    Séries:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {doneSets}/{session.sets.length}
                    </strong>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal de detalhe e comparação da sessão */}
      {selectedSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalhes da sessão"
          className="px-safe fixed inset-0 z-50 flex items-end justify-center bg-black/60 pt-safe pb-safe backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="efit-surface flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                  {selectedSession.workout_name}
                </h2>
                <p className="tabular-nums text-xs text-[var(--text-muted)]">
                  {formatDateBr(
                    selectedSession.completed_at ?? selectedSession.started_at
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                aria-label="Fechar detalhes"
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {comparisonSession && (
              <div className="mt-3 rounded-2xl border border-sky-500/25 bg-sky-500/10 p-3 text-xs">
                <p className="font-bold text-sky-500">
                  Comparação com a sessão anterior
                </p>
                {(() => {
                  const diff =
                    selectedSession.total_volume_kg -
                    comparisonSession.total_volume_kg;
                  const pct =
                    comparisonSession.total_volume_kg > 0
                      ? (diff / comparisonSession.total_volume_kg) * 100
                      : 0;
                  return (
                    <p className="tabular-nums mt-1 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      {diff >= 0 ? (
                        <TrendingUp
                          className="h-4 w-4 text-emerald-500"
                          aria-hidden="true"
                        />
                      ) : (
                        <TrendingDown
                          className="h-4 w-4 text-amber-500"
                          aria-hidden="true"
                        />
                      )}
                      {diff >= 0 ? '+' : ''}
                      {Math.round(diff)} kg ({diff >= 0 ? '+' : ''}
                      {pct.toFixed(1)}%) frente à sessão anterior (
                      {Math.round(comparisonSession.total_volume_kg)} kg)
                    </p>
                  );
                })()}
              </div>
            )}

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
              {selectedSession.sets.map((s, idx) => (
                <div
                  key={s.id}
                  className="tabular-nums flex flex-col gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span className="font-bold text-[var(--text-primary)]">
                      {idx + 1}. {s.exercise_name}
                    </span>
                    <span className="ml-2 text-[var(--text-muted)]">
                      ({s.set_type})
                    </span>
                    {s.target_reps_target != null && (
                      <span className="ml-2 text-[var(--text-muted)]">Meta {s.target_reps_min != null && s.target_reps_max != null ? `${s.target_reps_min}–${s.target_reps_max}` : s.target_reps_target} reps</span>
                    )}
                    {s.notes && <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-[var(--text-secondary)]">Nota: {s.notes}</p>}
                  </div>
                  <span
                    className={`font-bold ${
                      s.completed ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {s.completed
                      ? `${s.actual_weight_kg} kg × ${s.actual_reps} reps`
                      : 'Pendente'}
                  </span>
                </div>
              ))}
            </div>

            {selectedSession.notes && (
              <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
                <strong>Observações:</strong> {selectedSession.notes}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
