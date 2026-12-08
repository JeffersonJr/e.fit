import { Archive, Dumbbell, Play, Plus, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState, ErrorState, WorkoutSkeleton } from '@/components/StateViews';
import { WorkoutCard } from '@/components/WorkoutCard';
import { MUSCLE_GROUPS } from '@/data/exercisesCatalog';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { useRoleView } from '@/hooks/useRoleView';
import { getTodayWeekdayIndex, getWeeklyRoutine } from '@/services/routineService';
import { friendlyRequestError } from '@/lib/requestErrors';
import {
  archiveWorkout,
  deleteWorkout,
  duplicateWorkout,
  listWorkouts,
} from '@/services/workoutService';
import type { Workout } from '@/types';
import { getScheduledWorkoutIdForDay } from '@/lib/studentWorkoutAccess';

export function WorkoutsPage() {
  const { userId, profile, supabaseUser } = useAuth();
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const [visibleRole] = useRoleView(isAdmin, profile?.account_type ?? 'user');
  const studentView = visibleRole === 'student';
  const canEditPlans = !studentView;
  const { showToast } = useToast();

  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [todayWorkoutId, setTodayWorkoutId] = useState<string | null>(null);
  const [restDay, setRestDay] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string>('Todos');
  const [showArchived, setShowArchived] = useState(false);
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Workout | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadWorkouts = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [data, routine] = await Promise.all([listWorkouts(userId, { includeArchived: true }), studentView ? getWeeklyRoutine(userId) : Promise.resolve([])]);
      setWorkouts(data);
      if (studentView) {
        const today = routine.filter((entry) => entry.weekday === getTodayWeekdayIndex());
        setTodayWorkoutId(getScheduledWorkoutIdForDay(routine, getTodayWeekdayIndex()));
        setRestDay(today.length === 0 || today.every((entry) => entry.routine_type === 'rest'));
      }
    } catch (err) {
      setError(
        friendlyRequestError(err, 'Não foi possível carregar seus treinos.', 'workouts.list')
      );
    } finally {
      setLoading(false);
    }
  }, [studentView, userId]);

  useEffect(() => {
    void loadWorkouts();
  }, [loadWorkouts]);

  const muscleFilters = useMemo(() => {
    const set = new Set<string>(MUSCLE_GROUPS);
    workouts.forEach((w) => {
      w.tags.forEach((tag) => set.add(tag));
      w.exercises.forEach((ex) => set.add(ex.muscle_group));
    });
    return ['Todos', ...Array.from(set)];
  }, [workouts]);

  const archivedCount = useMemo(
    () => workouts.filter((w) => w.is_archived).length,
    [workouts]
  );

  const filteredWorkouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workouts.filter((w) => {
      if (studentView && (restDay || !todayWorkoutId || w.id !== todayWorkoutId)) return false;
      if (!showArchived && w.is_archived) return false;
      if (showArchived && !w.is_archived) return false;

      if (selectedMuscle !== 'Todos') {
        const matchesMuscle =
          w.tags.includes(selectedMuscle) ||
          w.exercises.some((ex) => ex.muscle_group === selectedMuscle);
        if (!matchesMuscle) return false;
      }

      if (q) {
        const hay = [
          w.name,
          w.description ?? '',
          ...w.tags,
          ...w.exercises.map((e) => `${e.exercise_name} ${e.muscle_group}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    }).sort((a, b) => {
      const difference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortOrder === 'oldest' ? difference : -difference;
    });
  }, [searchQuery, selectedMuscle, showArchived, sortOrder, studentView, restDay, todayWorkoutId, workouts]);

  async function handleDuplicate(workout: Workout) {
    if (!userId || busyId) return;
    setBusyId(workout.id);
    try {
      const copy = await duplicateWorkout(userId, workout.id);
      setWorkouts((prev) => [copy, ...prev]);
      showToast({
        type: 'success',
        title: 'Treino duplicado',
        description: `"${copy.name}" foi criado.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao duplicar treino',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleArchiveToggle(workout: Workout) {
    if (!userId || busyId) return;
    setBusyId(workout.id);
    const nextArchived = !workout.is_archived;
    try {
      await archiveWorkout(userId, workout.id, nextArchived);
      setWorkouts((prev) =>
        prev.map((w) =>
          w.id === workout.id ? { ...w, is_archived: nextArchived } : w
        )
      );
      showToast({
        type: 'success',
        title: nextArchived ? 'Treino arquivado' : 'Treino restaurado',
        description: `"${workout.name}" foi ${
          nextArchived ? 'movido para arquivados' : 'restaurado para ativos'
        }.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao atualizar treino',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!userId || !pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteWorkout(userId, pendingDelete.id);
      setWorkouts((prev) => prev.filter((w) => w.id !== pendingDelete.id));
      showToast({
        type: 'success',
        title: 'Treino excluído',
        description: `"${pendingDelete.name}" foi removido.`,
      });
      setPendingDelete(null);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao excluir treino',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Meus Treinos
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {studentView ? 'Acesse o treino que seu Personal definiu para hoje.' : 'Gerencie suas fichas, séries, progressão e cargas de referência.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {import.meta.env.DEV && (
            <Link
              to="/active-workout/dev-summary"
              className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-bold text-amber-700 dark:text-amber-300"
              title="Abrir prévia local do resumo concluído, sem salvar uma sessão"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Gerar treino de teste
            </Link>
          )}
          {canEditPlans && archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className={`touch-target inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                showArchived
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Arquivados ({archivedCount})</span>
            </button>
          )}
          {canEditPlans && <Link
            to="/create"
            className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-zinc-950 shadow-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo
          </Link>}
        </div>
      </div>

      {/* Busca */}
      {!studentView && <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Buscar treinos por nome ou músculo"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por treino, exercício ou grupo muscular..."
          className="touch-target w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-10 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Limpar busca"
            className="touch-target absolute top-1/2 right-1 flex -translate-y-1/2 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>}

      {/* Filtros por grupo muscular */}
      {!studentView && <div className="relative -mx-4 sm:-mx-1">
        <div
          role="region"
          aria-label="Filtros por grupo muscular. Deslize horizontalmente para ver todos os grupos."
          tabIndex={0}
          className="horizontal-chip-list flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 sm:px-1"
        >
          {muscleFilters.map((muscle) => {
            const active = selectedMuscle === muscle;
            return (
              <button
                key={muscle}
                type="button"
                onClick={() => setSelectedMuscle(muscle)}
                className={`touch-target inline-flex min-h-11 shrink-0 snap-start items-center justify-center whitespace-nowrap rounded-xl border px-4 py-2 text-sm leading-5 font-semibold transition-colors ${
                  active
                    ? 'efit-gradient border-transparent text-zinc-950'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {muscle}
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--bg-primary)] to-transparent sm:hidden"
        />
        <span className="sr-only sm:hidden">Deslize para ver mais grupos musculares.</span>
      </div>}

      {!studentView && <div className="flex items-center justify-between gap-3">
        <label htmlFor="workout-sort" className="text-xs font-semibold text-[var(--text-secondary)]">Ordenar treinos</label>
        <select id="workout-sort" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as 'oldest' | 'newest')} className="touch-target max-w-[min(68vw,19rem)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]">
          <option value="oldest">Mais antigo → mais novo</option>
          <option value="newest">Mais novo → mais antigo</option>
        </select>
      </div>}

      {loading ? (
        <WorkoutSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadWorkouts()} />
      ) : filteredWorkouts.length === 0 ? (
        <EmptyState
          icon={<Dumbbell className="h-6 w-6" />}
          title={
            studentView ? (restDay ? 'Hoje é dia de descanso' : 'Nenhum treino definido para hoje') : showArchived
              ? 'Nenhum treino arquivado'
              : 'Nenhum treino encontrado'
          }
          description={
            studentView ? (restDay ? 'Seu Personal reservou este dia para recuperação. Os treinos ficam disponíveis nos dias definidos na rotina.' : 'Peça ao seu Personal para definir o treino de hoje na rotina semanal.') : searchQuery || selectedMuscle !== 'Todos'
              ? 'Tente limpar os filtros ou buscar por outro termo.'
              : 'Crie um novo treino do zero, escolha um template pronto ou gere com IA.'
          }
          action={
            !canEditPlans ? undefined :
            searchQuery || selectedMuscle !== 'Todos' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedMuscle('Todos');
                }}
                className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
              >
                Limpar filtros
              </button>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <Link
                  to="/create"
                  className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Templates & IA
                </Link>
                <Link
                  to="/edit-workout/new"
                  className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
                >
                  Criar do zero
                </Link>
              </div>
            )
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredWorkouts.map((workout) => (
            <WorkoutCard
              key={workout.id}
              workout={workout}
              canEdit={canEditPlans}
              busy={busyId === workout.id}
              onDuplicate={canEditPlans ? (w) => void handleDuplicate(w) : undefined}
              onArchiveToggle={canEditPlans ? (w) => void handleArchiveToggle(w) : undefined}
              onDelete={canEditPlans ? (w) => setPendingDelete(w) : undefined}
              canStart={!studentView || (!restDay && workout.id === todayWorkoutId)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={canEditPlans && Boolean(pendingDelete)}
        title="Excluir treino?"
        description={`Tem certeza que deseja excluir "${pendingDelete?.name ?? ''}"? Essa ação não pode ser desfeita.`}
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
