import {
  Activity,
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  History,
  Play,
  PlusCircle,
  Ruler,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, type ChartPoint } from '@/components/MiniCharts';
import { ProgressStat } from '@/components/StatCards';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { WorkoutCard } from '@/components/WorkoutCard';
import { HomeUpdateNotice } from '@/components/HomeUpdateNotice';
import { useAuth } from '@/hooks/useAuth';
import {
  getTodayWeekdayIndex,
  getWeeklyRoutine,
  WEEKDAY_NAMES,
} from '@/services/routineService';
import { listSessions } from '@/services/sessionService';
import { listWorkouts } from '@/services/workoutService';
import type { WeeklyRoutine, Workout, WorkoutSession } from '@/types';
import { useStreak } from '@/hooks/useStreak';
import { recordStreakAction } from '@/services/streakService';
import { useToast } from '@/hooks/useToast';
import { friendlyRequestError } from '@/lib/requestErrors';
import { WaterIntakeWidget } from '@/components/WaterIntakeWidget';
import { AiCore } from '@/components/AiCore';
import { WorkoutCardsSkeleton } from '@/components/PageSkeletons';

const LEVEL_LABELS = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
} as const;

const SHORT_WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Dom..6=Sab
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toDayKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DashboardPage() {
  const { userId, profile, onboardingDone } = useAuth();
  const { streak, loading: streakLoading, error: streakError, refresh: refreshStreak } = useStreak(userId);
  const { showToast } = useToast();
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [routines, setRoutines] = useState<WeeklyRoutine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restSaving, setRestSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [wData, sData, rData] = await Promise.all([
        listWorkouts(userId),
        listSessions(userId),
        getWeeklyRoutine(userId),
      ]);
      setWorkouts(wData);
      setSessions(sData);
      setRoutines(rData);
    } catch (err) {
      setError(
        friendlyRequestError(err, 'Não foi possível carregar seus dados iniciais.', 'dashboard.load')
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed'),
    [sessions]
  );

  const weekStats = useMemo(() => {
    const startOfWeek = getStartOfWeek(new Date());
    const inWeek = completedSessions.filter(
      (s) => new Date(s.completed_at ?? s.started_at) >= startOfWeek
    );
    const totalVolume = inWeek.reduce((acc, s) => acc + s.total_volume_kg, 0);
    const totalMinutes = Math.round(
      inWeek.reduce((acc, s) => acc + s.duration_seconds, 0) / 60
    );

    const dayTotals = [0, 0, 0, 0, 0, 0, 0];
    for (const s of inWeek) {
      const d = new Date(s.completed_at ?? s.started_at);
      const idx = d.getDay() === 0 ? 6 : d.getDay() - 1;
      dayTotals[idx] += s.total_volume_kg;
    }

    const chartData: ChartPoint[] = SHORT_WEEKDAYS.map((label, idx) => ({
      label,
      value: Math.round(dayTotals[idx]),
    }));

    return {
      count: inWeek.length,
      volumeKg: Math.round(totalVolume),
      minutes: totalMinutes,
      chartData,
    };
  }, [completedSessions]);

  const streakDays = streak.currentStreak;

  async function confirmRestDay() {
    if (!userId || restSaving || streak.todayCounted) return;
    setRestSaving(true);
    try {
      const saved = await recordStreakAction(userId, 'rest');
      showToast({ type: 'success', title: saved.advanced ? 'Descanso registrado · +1 dia!' : 'Ação de hoje já registrada', description: 'Recuperação também faz parte da sua consistência.' });
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível registrar o descanso', description: cause instanceof Error ? cause.message : 'Tente novamente.' });
      void refreshStreak();
    } finally { setRestSaving(false); }
  }

  const dayStatus = useMemo(() => {
    const todayIdx = getTodayWeekdayIndex();
    const todayKey = toDayKey(new Date());
    const doneToday = completedSessions.some(
      (s) => toDayKey(s.completed_at ?? s.started_at) === todayKey
    );

    const todayRoutines = routines.filter((r) => r.weekday === todayIdx);
    const todayWorkoutEntry = todayRoutines.find(
      (r) => r.routine_type === 'workout' && r.workout_id
    );
    const todayWorkout = todayWorkoutEntry
      ? workouts.find((w) => w.id === todayWorkoutEntry.workout_id) ?? null
      : null;

    if (doneToday) {
      return {
        kind: 'completed' as const,
        badge: 'Treino concluído',
        message:
          'Excelente consistência! Sessão de hoje concluída e registrada no histórico.',
        ctaWorkout: todayWorkout ?? workouts[0] ?? null,
      };
    }

    if (todayWorkout) {
      return {
        kind: 'workout' as const,
        badge: `Treino de hoje · ${WEEKDAY_NAMES[todayIdx]}`,
        message: `Sua rotina aponta "${todayWorkout.name}" para hoje (~${todayWorkout.estimated_duration_min} min).`,
        ctaWorkout: todayWorkout,
      };
    }

    // Verifica se houve treino agendado em dias anteriores da semana sem sessão concluída
    const startOfWeek = getStartOfWeek(new Date());
    const completedWeekdays = new Set(
      completedSessions
        .filter((s) => new Date(s.completed_at ?? s.started_at) >= startOfWeek)
        .map((s) => {
          const d = new Date(s.completed_at ?? s.started_at);
          return d.getDay() === 0 ? 6 : d.getDay() - 1;
        })
    );
    const missedRoutine = routines.find(
      (r) =>
        r.weekday < todayIdx &&
        r.routine_type === 'workout' &&
        r.workout_id &&
        !completedWeekdays.has(r.weekday)
    );
    if (missedRoutine) {
      const missedWorkout =
        workouts.find((w) => w.id === missedRoutine.workout_id) ?? null;
      if (missedWorkout) {
        return {
          kind: 'overdue' as const,
          badge: 'Treino pendente na semana',
          message: `O treino "${missedWorkout.name}" (${WEEKDAY_NAMES[missedRoutine.weekday]}) ainda não foi registrado.`,
          ctaWorkout: missedWorkout,
        };
      }
    }

    const todayOtherActivity = todayRoutines.find((routine) => routine.routine_type !== 'rest' && routine.routine_type !== 'workout');
    if (todayOtherActivity) {
      const label = todayOtherActivity.label ?? (todayOtherActivity.routine_type === 'cardio' ? 'Cardio' : todayOtherActivity.routine_type === 'mobility' ? 'Mobilidade' : 'Avaliação');
      return {
        kind: 'routine' as const,
        badge: `Atividade de hoje · ${WEEKDAY_NAMES[todayIdx]}`,
        message: `${label} previsto para hoje. Registre uma ação válida na dieta para manter sua ofensiva.`,
        ctaWorkout: null,
      };
    }

    return {
      kind: 'rest' as const,
      badge: 'Dia de descanso',
      message:
        'Hoje é dia de recuperar. Descanse bem — o músculo cresce no repouso!',
      ctaWorkout: workouts[0] ?? null,
    };
  }, [completedSessions, routines, workouts]);

  const todayRoutineEntries = routines.filter((routine) => routine.weekday === getTodayWeekdayIndex());
  const isRestDay = todayRoutineEntries.length === 0 || todayRoutineEntries.every((routine) => routine.routine_type === 'rest');

  const todayFormatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  const statusBadgeClass = {
    completed: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-500',
    workout: 'border-sky-500/35 bg-sky-500/15 text-sky-500',
    overdue: 'border-amber-500/35 bg-amber-500/15 text-amber-500',
    routine: 'border-sky-500/35 bg-sky-500/15 text-sky-500',
    rest: 'border-amber-500/25 bg-amber-500/10 text-amber-500',
  }[dayStatus.kind];

  return (
    <div className="space-y-6">
      <HomeUpdateNotice />
      {/* Saudação e status do dia */}
      <section className="efit-surface relative overflow-hidden rounded-3xl border p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-52 w-52 rounded-full bg-emerald-500/15 blur-3xl"
        />

        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold tracking-wide text-emerald-500 uppercase capitalize">
                {todayFormatted}
              </p>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                · e.fit powered by evolves
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Olá{profile?.name ? `, ${profile.name}` : ''}!
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-bold ${statusBadgeClass}`}
              >
                {dayStatus.kind === 'completed' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : dayStatus.kind === 'overdue' ? (
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {dayStatus.badge}
              </span>

              {profile?.level && (
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-semibold text-[var(--text-secondary)]">
                  Nível: {LEVEL_LABELS[profile.level]}
                </span>
              )}

              {!onboardingDone && (
                <Link
                  to="/onboarding"
                  className="rounded-full bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-500 hover:underline"
                >
                  Configurar perfil
                </Link>
              )}
            </div>

            <p className="max-w-xl text-sm text-[var(--text-secondary)]">
              {dayStatus.message}
            </p>
            {isRestDay && !loading && !streakLoading && !streakError && !streak.todayCounted && <button type="button" disabled={restSaving} onClick={() => void confirmRestDay()} className="touch-target inline-flex items-center gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 text-sm font-bold text-orange-600 disabled:opacity-60 dark:text-orange-300"><Flame className="h-4 w-4" />{restSaving ? 'Registrando descanso…' : 'Confirmar descanso de hoje'}</button>}
            {isRestDay && streakError && <button type="button" onClick={() => void refreshStreak()} className="text-xs font-semibold text-red-500 underline">Não foi possível carregar a ofensiva · tentar novamente</button>}
          </div>

          <Link to="/create/ai" className="group flex items-center gap-3 self-start rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 transition hover:border-emerald-500/40 sm:self-center" aria-label="Abrir criação assistida por IA">
            <AiCore size={64} state="idle" />
            <span className="pr-2"><span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">Núcleo de I.A.</span><span className="mt-1 block text-xs font-semibold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">Criar com inteligência</span></span>
          </Link>

          {dayStatus.ctaWorkout && (
            <Link
              to={`/active-workout/${dayStatus.ctaWorkout.id}`}
              className="touch-target efit-gradient inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-zinc-950 shadow-md transition-transform active:scale-[0.99]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Começar treino
            </Link>
          )}
        </div>
      </section>

      <WaterIntakeWidget />

      {/* Indicadores da semana + sequência */}
      <section aria-label="Indicadores da semana" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ProgressStat
          label="Treinos na semana"
          value={weekStats.count}
          icon={<Dumbbell className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Volume total"
          value={weekStats.volumeKg}
          unit="kg"
          icon={<Activity className="h-4 w-4" aria-hidden="true" />}
        />
        <ProgressStat
          label="Tempo total"
          value={weekStats.minutes}
          unit="min"
          icon={<Clock className="h-4 w-4" aria-hidden="true" />}
        />
        <div className="efit-surface min-h-24 rounded-2xl border p-3 sm:p-4" aria-label="Ofensiva atual e recorde">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]"><Flame className="h-4 w-4 fill-orange-500/20 text-orange-500" aria-hidden="true" />Ofensiva atual</div>
          <p className="tabular-nums mt-1 text-2xl font-extrabold text-[var(--text-primary)]">{streakLoading ? '…' : `${streakDays} ${streakDays === 1 ? 'dia' : 'dias'}`}</p>
          {streakError ? <div className="flex items-center justify-between gap-1 text-[11px] text-red-500"><span>Falha ao carregar ofensiva.</span><button type="button" onClick={() => void refreshStreak()} className="font-bold underline">Tentar</button></div> : <><p className="text-[11px] text-[var(--text-muted)]">Recorde: {streak.bestStreak} {streak.bestStreak === 1 ? 'dia' : 'dias'}</p><p className={`mt-1 text-[11px] font-semibold ${streak.todayCounted ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}`}>{streakLoading ? 'Verificando ação de hoje…' : streak.todayCounted ? '✓ Ação de hoje confirmada' : 'Abra sua rotina e registre uma ação de hoje.'}</p></>}
        </div>
      </section>

      {/* Gráfico compacto de volume semanal */}
      <section className="efit-surface rounded-3xl border p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
            Volume semanal (kg)
          </h2>
          <Link
            to="/progress"
            className="text-xs font-semibold text-emerald-500 hover:underline"
          >
            Ver evolução
          </Link>
        </div>
        <BarChart data={weekStats.chartData} unit="kg" height={140} />
      </section>

      {/* Atalhos rápidos */}
      <section aria-label="Ações rápidas" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          to="/create/ai"
          className="touch-target efit-surface flex items-center gap-3 rounded-2xl border p-3.5 transition-colors hover:border-emerald-500/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <PlusCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[var(--text-primary)]">Criar</span>
        </Link>
        <Link
          to="/history"
          className="touch-target efit-surface flex items-center gap-3 rounded-2xl border p-3.5 transition-colors hover:border-sky-500/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500">
            <History className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[var(--text-primary)]">Histórico</span>
        </Link>
        <Link
          to="/body-metrics"
          className="touch-target efit-surface flex items-center gap-3 rounded-2xl border p-3.5 transition-colors hover:border-lime-500/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-500/15 text-lime-500">
            <Ruler className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[var(--text-primary)]">Métricas</span>
        </Link>
        <Link
          to="/weekly-routine"
          className="touch-target efit-surface flex items-center gap-3 rounded-2xl border p-3.5 transition-colors hover:border-amber-500/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[var(--text-primary)]">Rotina</span>
        </Link>
      </section>

      {/* Seus treinos */}
      <section aria-labelledby="dashboard-workouts-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="dashboard-workouts-heading"
            className="text-lg font-extrabold text-[var(--text-primary)]"
          >
            Seus treinos
          </h2>
          <Link
            to="/workouts"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500 hover:underline"
          >
            Ver todos
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <WorkoutCardsSkeleton />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadData()} />
        ) : workouts.length === 0 ? (
          <EmptyState
            icon={<Dumbbell className="h-6 w-6" />}
            title="Nenhum treino criado ainda"
            description="Comece escolhendo um template pronto ou gerando um treino personalizado com IA."
            action={
              <Link
                to="/create"
                className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950"
              >
                <Flame className="h-4 w-4" aria-hidden="true" />
                Criar primeiro treino
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {workouts.slice(0, 2).map((workout) => (
              <WorkoutCard key={workout.id} workout={workout} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
