import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Clock,
  Copy,
  Dumbbell,
  Edit3,
  Play,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Workout } from '@/types';

interface WorkoutCardProps {
  workout: Workout;
  onDuplicate?: (workout: Workout) => void;
  onArchiveToggle?: (workout: Workout) => void;
  onDelete?: (workout: Workout) => void;
  busy?: boolean;
  canEdit?: boolean;
  canStart?: boolean;
}

export function WorkoutCard({
  workout,
  onDuplicate,
  onArchiveToggle,
  onDelete,
  busy = false,
  canEdit = true,
  canStart = true,
}: WorkoutCardProps) {
  const totalSets = workout.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  return (
    <article
      className={`efit-surface flex flex-col justify-between rounded-2xl border p-4 transition-all hover:border-emerald-500/40 ${
        workout.is_archived ? 'opacity-75' : ''
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/workout/${workout.id}`}
                className="text-base font-bold text-[var(--text-primary)] hover:text-emerald-500"
              >
                {workout.name}
              </Link>
              {workout.is_archived && (
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500 uppercase">
                  Arquivado
                </span>
              )}
            </div>
            {workout.description && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {workout.description}
              </p>
            )}
        {(workout.gym_name || workout.gym_instagram_handle) && <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><Dumbbell className="h-3.5 w-3.5" aria-hidden="true"/>{workout.gym_name || `@${workout.gym_instagram_handle}`}</p>}
          </div>

          <Link
            to={`/workout/${workout.id}`}
            aria-label={`Abrir detalhes de ${workout.name}`}
            className="touch-target -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-emerald-500"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>

        {/* Tags musculares */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {workout.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="tabular-nums flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 font-medium">
              <Dumbbell className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              {workout.exercises.length} exercícios · {totalSets} séries
            </span>
            <span className="inline-flex items-center gap-1 font-medium">
              <Clock className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
              ~{workout.estimated_duration_min} min
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {canStart && <Link
              to={`/active-workout/${workout.id}`}
              className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-zinc-950 shadow-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Iniciar
            </Link>}
            {canEdit && <Link
              to={`/edit-workout/${workout.id}`}
              aria-label={`Editar ${workout.name}`}
              title="Editar"
              className="touch-target inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>}
          </div>

          <div className="flex items-center gap-1">
            {canEdit && onDuplicate && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onDuplicate(workout)}
                aria-label={`Duplicar ${workout.name}`}
                title="Duplicar treino"
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {canEdit && onArchiveToggle && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onArchiveToggle(workout)}
                aria-label={
                  workout.is_archived
                    ? `Restaurar ${workout.name}`
                    : `Arquivar ${workout.name}`
                }
                title={workout.is_archived ? 'Restaurar treino' : 'Arquivar treino'}
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-amber-500/10 hover:text-amber-500 disabled:opacity-50"
              >
                {workout.is_archived ? (
                  <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Archive className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}
            {canEdit && onDelete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onDelete(workout)}
                aria-label={`Excluir ${workout.name}`}
                title="Excluir treino"
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
