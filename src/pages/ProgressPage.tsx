import { Award, CheckCircle2, Clock, Dumbbell, Flame, TrendingUp, Utensils } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  LineTrendChart,
  type ChartPoint,
} from '@/components/MiniCharts';
import { ProgressStat } from '@/components/StatCards';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { listBodyMetrics } from '@/services/bodyMetricsService';
import { listSessions } from '@/services/sessionService';
import { getDietActionDates } from '@/services/waterService';
import type { BodyMetric, WorkoutSession } from '@/types';

type ProgressPeriod = '7d' | '30d' | '90d' | 'custom';

function localDayKey(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function ProgressPage() {
  const { userId } = useAuth();

  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [dietDates, setDietDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [period, setPeriod] = useState<ProgressPeriod>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [selectedExercise, setSelectedExercise] = useState<string>('');

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [sData, mData, dData] = await Promise.all([
        listSessions(userId),
        listBodyMetrics(userId),
        getDietActionDates(userId),
      ]);
      setSessions(sData.filter((s) => s.status === 'completed'));
      setMetrics(mData);
      setDietDates(dData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar evolução.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSessions = useMemo(() => {
    const now = Date.now();
    return sessions
      .filter((s) => {
        const ms = new Date(s.completed_at ?? s.started_at).getTime();
        if (period === '7d') return now - ms <= 7 * 86400_000;
        if (period === '30d') return now - ms <= 30 * 86400_000;
        if (period === '90d') return now - ms <= 90 * 86400_000;
        if (period === 'custom') {
          if (customStart && ms < new Date(customStart).getTime()) return false;
          if (customEnd && ms > new Date(customEnd).getTime() + 86400_000 - 1)
            return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.completed_at ?? a.started_at).getTime() -
          new Date(b.completed_at ?? b.started_at).getTime()
      );
  }, [customEnd, customStart, period, sessions]);

  const filteredMetrics = useMemo(() => {
    const now = Date.now();
    return metrics
      .filter((m) => {
        const ms = new Date(`${m.date}T12:00:00`).getTime();
        if (period === '7d') return now - ms <= 7 * 86400_000;
        if (period === '30d') return now - ms <= 30 * 86400_000;
        if (period === '90d') return now - ms <= 90 * 86400_000;
        if (period === 'custom') {
          if (customStart && ms < new Date(customStart).getTime()) return false;
          if (customEnd && ms > new Date(customEnd).getTime() + 86400_000 - 1)
            return false;
        }
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [customEnd, customStart, metrics, period]);

  const volumeSeries = useMemo<ChartPoint[]>(() => {
    return filteredSessions.slice(-10).map((s) => ({
      label: new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      }).format(new Date(s.completed_at ?? s.started_at)),
      value: Math.round(s.total_volume_kg),
    }));
  }, [filteredSessions]);

  const durationSeries = useMemo<ChartPoint[]>(() => {
    return filteredSessions.slice(-10).map((s) => ({
      label: new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      }).format(new Date(s.completed_at ?? s.started_at)),
      value: Math.round(s.duration_seconds / 60),
    }));
  }, [filteredSessions]);

  const maxLoadByExercise = useMemo(() => {
    const map: Record<string, { name: string; maxKg: number; points: ChartPoint[] }> =
      {};
    for (const s of filteredSessions) {
      const dateLabel = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      }).format(new Date(s.completed_at ?? s.started_at));

      const sessionMax: Record<string, number> = {};
      for (const set of s.sets) {
        if (!set.completed) continue;
        const name = set.exercise_name;
        sessionMax[name] = Math.max(sessionMax[name] ?? 0, set.actual_weight_kg);
      }

      for (const [exName, kg] of Object.entries(sessionMax)) {
        if (!map[exName]) {
          map[exName] = { name: exName, maxKg: kg, points: [] };
        }
        map[exName].maxKg = Math.max(map[exName].maxKg, kg);
        map[exName].points.push({ label: dateLabel, value: kg });
      }
    }
    return Object.values(map).sort((a, b) => b.maxKg - a.maxKg);
  }, [filteredSessions]);

  const activeExerciseName =
    selectedExercise && maxLoadByExercise.some((e) => e.name === selectedExercise)
      ? selectedExercise
      : maxLoadByExercise[0]?.name ?? '';

  const activeExerciseChart =
    maxLoadByExercise.find((e) => e.name === activeExerciseName)?.points ?? [];

  const weightSeries = useMemo<ChartPoint[]>(() => {
    return filteredMetrics
      .filter((m) => m.weight_kg != null)
      .map((m) => ({
        label: new Intl.DateTimeFormat('pt-BR', {
          day: '2-digit',
          month: '2-digit',
        }).format(new Date(`${m.date}T12:00:00`)),
        value: Number(m.weight_kg),
      }));
  }, [filteredMetrics]);

  const summary = useMemo(() => {
    const count = filteredSessions.length;
    const totalVol = Math.round(
      filteredSessions.reduce((acc, s) => acc + s.total_volume_kg, 0)
    );
    const avgMin =
      count > 0
        ? Math.round(
            filteredSessions.reduce((acc, s) => acc + s.duration_seconds, 0) /
              count /
              60
          )
        : 0;
    return { count, totalVol, avgMin };
  }, [filteredSessions]);

  if (loading) return <LoadingState message="Analisando sua evolução..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />;

  if (sessions.length === 0 && metrics.length === 0 && dietDates.length === 0) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
          Evolução
        </h1>
        <EmptyState
          icon={<TrendingUp className="h-6 w-6" />}
          title="Complete treinos para ver sua evolução"
          description="Seus gráficos de volume, frequência, duração, cargas máximas e medidas corporais aparecerão aqui."
          action={
            <Link
              to="/workouts"
              className="touch-target efit-gradient inline-flex items-center rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              Escolher treino
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Evolução
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Volume, frequência, cargas máximas e medidas por período.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: '7d', label: '7 dias' },
              { id: '30d', label: '30 dias' },
              { id: '90d', label: '90 dias' },
              { id: 'custom', label: 'Personalizado' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`touch-target rounded-xl border px-3 text-xs font-bold ${
                period === p.id
                  ? 'efit-gradient border-transparent text-zinc-950'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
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

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ProgressStat
          label="Frequência"
          value={summary.count}
          unit="treinos"
          icon={<Dumbbell className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Volume"
          value={summary.totalVol}
          unit="kg"
          icon={<Flame className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Duração média"
          value={summary.avgMin}
          unit="min"
          icon={<Clock className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Treino sem erro"
          value={new Set(filteredSessions.map((s) => localDayKey(s.completed_at ?? s.started_at))).size}
          unit="dias"
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Dieta sem erro"
          value={dietDates.filter((date) => {
            const ms = new Date(`${date}T12:00:00`).getTime(); const now = Date.now();
            if (period === '7d') return now - ms <= 7 * 86400_000;
            if (period === '30d') return now - ms <= 30 * 86400_000;
            if (period === '90d') return now - ms <= 90 * 86400_000;
            if (customStart && ms < new Date(customStart).getTime()) return false;
            if (customEnd && ms > new Date(customEnd).getTime() + 86400_000 - 1) return false;
            return true;
          }).length}
          unit="dias"
          icon={<Utensils className="h-4 w-4" aria-hidden="true" />}
        />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
            Volume por sessão (kg)
          </h2>
          <BarChart data={volumeSeries} unit="kg" />
        </section>

        <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5">
          <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
            Duração das sessões (min)
          </h2>
          <LineTrendChart data={durationSeries} unit="min" />
        </section>
      </div>

      {/* Cargas máximas por exercício */}
      <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-lime-500" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
              Cargas máximas por exercício
            </h2>
          </div>

          {maxLoadByExercise.length > 0 && (
            <select
              aria-label="Selecionar exercício"
              value={activeExerciseName}
              onChange={(e) => setSelectedExercise(e.target.value)}
              className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold"
            >
              {maxLoadByExercise.map((ex) => (
                <option key={ex.name} value={ex.name}>
                  {ex.name} (máx: {ex.maxKg} kg)
                </option>
              ))}
            </select>
          )}
        </div>

        <LineTrendChart
          data={activeExerciseChart}
          unit="kg"
          emptyLabel="Conclua séries com carga para ver a progressão por exercício"
        />
      </section>

      {/* Evolução corporal */}
      <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
            Peso corporal no período (kg)
          </h2>
          <Link
            to="/body-metrics"
            className="text-xs font-semibold text-emerald-500 hover:underline"
          >
            Registrar medição
          </Link>
        </div>
        <LineTrendChart
          data={weightSeries}
          unit="kg"
          emptyLabel="Nenhuma medição de peso no período selecionado"
        />
      </section>
    </div>
  );
}
