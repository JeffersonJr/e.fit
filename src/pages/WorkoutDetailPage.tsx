import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Clock,
  Copy,
  Dumbbell,
  Edit3,
  Play,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ExerciseSetRow } from '@/components/ExerciseSetRow';
import { ExerciseIllustration } from '@/components/ExerciseIllustration';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  archiveWorkout,
  deleteWorkout,
  duplicateWorkout,
  getWorkoutById,
} from '@/services/workoutService';
import type { Workout } from '@/types';

export function WorkoutDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { userId: authUserId, profile, supabaseUser } = useAuth();
  const canEditPlan = profile?.account_type !== 'student' || supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const managedStudentId = searchParams.get('student');
  const userId = managedStudentId || authUserId;
  const { showToast } = useToast();

  const [workout, setWorkout] = useState<Workout | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadWorkout = useCallback(async () => {
    if (!userId || !id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getWorkoutById(userId, id);
      if (!data) {
        setError('Treino não encontrado ou inacessível.');
      }
      setWorkout(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar treino.');
    } finally {
      setLoading(false);
    }
  }, [id, userId]);

  useEffect(() => {
    void loadWorkout();
  }, [loadWorkout]);

  async function handleDuplicate() {
    if (!userId || !workout || actionBusy) return;
    setActionBusy(true);
    try {
      const copy = await duplicateWorkout(userId, workout.id);
      showToast({
        type: 'success',
        title: 'Treino duplicado!',
        description: `Abrindo "${copy.name}".`,
      });
      navigate(`/workout/${copy.id}${managedStudentId ? `?student=${managedStudentId}` : ''}`);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Falha ao duplicar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleArchiveToggle() {
    if (!userId || !workout || actionBusy) return;
    setActionBusy(true);
    const nextArchived = !workout.is_archived;
    try {
      await archiveWorkout(userId, workout.id, nextArchived);
      setWorkout((prev) => (prev ? { ...prev, is_archived: nextArchived } : prev));
      showToast({
        type: 'success',
        title: nextArchived ? 'Treino arquivado' : 'Treino restaurado',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Falha ao atualizar treino',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDelete() {
    if (!userId || !workout || deleting) return;
    setDeleting(true);
    try {
      await deleteWorkout(userId, workout.id);
      showToast({ type: 'success', title: 'Treino excluído com sucesso.' });
      navigate(managedStudentId ? '/professional' : '/workouts', { replace: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Falha ao excluir',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <LoadingState message="Carregando detalhes do treino..." />;
  if (error || !workout) {
    return (
      <ErrorState
        message={error ?? 'Treino não encontrado.'}
        onRetry={() => void loadWorkout()}
      />
    );
  }

  const totalSets = workout.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  return (
    <div className="space-y-5">
      {/* Barra de navegação e ações */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={managedStudentId ? '/professional' : '/workouts'}
          className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {managedStudentId ? 'Portal profissional' : 'Meus Treinos'}
        </Link>

        {canEditPlan && <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/edit-workout/${workout.id}${managedStudentId ? `?student=${managedStudentId}` : ''}`}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Editar
          </Link>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void handleDuplicate()}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Duplicar
          </button>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void handleArchiveToggle()}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-amber-500/40 hover:text-amber-500 disabled:opacity-50"
          >
            {workout.is_archived ? (
              <>
                <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                Restaurar
              </>
            ) : (
              <>
                <Archive className="h-4 w-4" aria-hidden="true" />
                Arquivar
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            aria-label="Excluir treino"
            className="touch-target inline-flex items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 px-3 text-red-500 hover:bg-red-500/20"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>}
      </div>

      {/* Cabeçalho do treino */}
      <section className="efit-surface rounded-3xl border p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
            {workout.name}
          </h1>
          {workout.is_archived && (
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-500">
              Arquivado
            </span>
          )}
        </div>

        {workout.description && (
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {workout.description}
          </p>
        )}

        <div className="tabular-nums mt-4 flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Dumbbell className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            {workout.exercises.length} exercícios · {totalSets} séries
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Clock className="h-4 w-4 text-sky-500" aria-hidden="true" />
            ~{workout.estimated_duration_min} min
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {workout.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
            >
              {tag}
            </span>
          ))}
        </div>

        <Link
          to={`/active-workout/${workout.id}`}
          className="touch-target efit-gradient mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-zinc-950 shadow-md sm:w-auto"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          Iniciar Treino
        </Link>
      </section>

      {/* Lista de exercícios e séries */}
      <section aria-label="Lista de exercícios" className="space-y-3">
        {workout.exercises.map((exercise, index) => {
          const isDuration = exercise.exercise_name.toLowerCase().includes('prancha');
          return (
            <article
              key={exercise.id}
              className="efit-surface rounded-2xl border p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3"><ExerciseIllustration imageUrl={exercise.image_url} muscleGroup={exercise.muscle_group} alt={exercise.illustration_alt_text} className="h-16 w-16" /><div>
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {index + 1}. {exercise.exercise_name}
                  </h2>
                  {exercise.notes && (
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {exercise.notes}
                    </p>
                  )}
                </div>
                </div></div>
                <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                  {exercise.muscle_group}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {exercise.sets.map((set, setIdx) => (
                  <ExerciseSetRow
                    key={set.id}
                    mode="view"
                    index={setIdx}
                    set={set}
                    isDurationReps={isDuration}
                  />
                ))}
              </div>
            </article>
          );
        })}
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Excluir treino?"
        description={`Deseja excluir permanentemente "${workout.name}"?`}
        loading={deleting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
