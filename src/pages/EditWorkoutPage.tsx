import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Copy,
  CopyPlus,
  GripVertical,
  History,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ExerciseSetRow, type EditableSetValue } from '@/components/ExerciseSetRow';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { EXERCISES_CATALOG, MUSCLE_GROUPS } from '@/data/exercisesCatalog';
import { WORKOUT_TEMPLATES } from '@/data/workoutTemplates';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { createId } from '@/services/localStore';
import {
  createWorkout,
  getPreviousExerciseLoads,
  getWorkoutById,
  updateWorkout,
  type PreviousExerciseLoad,
} from '@/services/workoutService';
import type { WorkoutSource } from '@/types';
import { listMyGyms, type PartnerGym } from '@/services/socialService';
import { ExerciseIllustration } from '@/components/ExerciseIllustration';
import { getExerciseCatalog } from '@/services/exerciseCatalogService';

interface EditableExercise {
  localId: string;
  exercise_id: string | null;
  exercise_name: string;
  muscle_group: string;
  image_url?: string | null;
  notes: string;
  sets: EditableSetValue[];
}

function makeDefaultSet(): EditableSetValue {
  return {
    localId: createId(),
    set_type: 'work',
    target_reps: 10,
    target_reps_min: null,
    target_reps_max: null,
    target_weight_kg: 0,
    rest_seconds: 90,
    rpe_target: null,
    rir_target: null,
    tempo_under_tension: '',
    notes: '',
  };
}

export function EditWorkoutPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { userId: authUserId } = useAuth();
  const managedStudentId = searchParams.get('student');
  const userId = managedStudentId || authUserId;
  const { showToast } = useToast();

  const isNewMode = !id || id === 'new';
  const templateId = searchParams.get('template');

  const [loading, setLoading] = useState(!isNewMode);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedDuration, setEstimatedDuration] = useState(45);
  const [source, setSource] = useState<WorkoutSource>('custom');
  const [gymId, setGymId] = useState('');
  const [gyms, setGyms] = useState<PartnerGym[]>([]);
  const [exercises, setExercises] = useState<EditableExercise[]>([]);
  const [catalogItems, setCatalogItems] = useState(EXERCISES_CATALOG);
  const [expandedExercises, setExpandedExercises] = useState<Record<string, boolean>>({});

  const [previousLoads, setPreviousLoads] = useState<
    Record<string, PreviousExerciseLoad>
  >({});

  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingRemoveExercise, setPendingRemoveExercise] =
    useState<EditableExercise | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  useEffect(() => { if (userId) void getExerciseCatalog(userId).then(setCatalogItems); }, [userId]);

  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogMuscle, setCatalogMuscle] = useState<string>('Todos');

  const loadInitialData = useCallback(async () => {
    if (!userId) return;

    // Carrega histórico de cargas anteriores em paralelo
    void getPreviousExerciseLoads(userId)
      .then(setPreviousLoads)
      .catch(() => setPreviousLoads({}));

    if (isNewMode) {
      if (templateId) {
        const tpl = WORKOUT_TEMPLATES.find((t) => t.id === templateId);
        if (tpl) {
          setName(tpl.name);
          setDescription(tpl.description);
          setEstimatedDuration(tpl.estimated_duration_min);
          setSource('template');
          const templateExercises = tpl.exercises.map((ex) => ({
              localId: createId(),
              exercise_id: null,
              exercise_name: ex.exercise_name,
              muscle_group: ex.muscle_group,
              image_url: null,
              notes: '',
              sets: ex.sets.map((s) => ({
                localId: createId(),
                set_type: s.set_type,
                target_reps: s.target_reps,
                target_reps_min: null,
                target_reps_max: null,
                target_weight_kg: s.target_weight_kg,
                rest_seconds: s.rest_seconds,
                rpe_target: null,
                rir_target: null,
                tempo_under_tension: '',
                notes: '',
              })),
            }));
          setExercises(templateExercises);
          setExpandedExercises(templateExercises[0] ? { [templateExercises[0].localId]: true } : {});
          setLoading(false);
          return;
        }
      }

      setName('');
      setDescription('');
      setEstimatedDuration(45);
      setSource('custom');
      setExercises([]);
      setExpandedExercises({});
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const workout = await getWorkoutById(userId, id);
      if (!workout) {
        setLoadError('Treino não encontrado para edição.');
        return;
      }
      setName(workout.name);
      setDescription(workout.description ?? '');
      setEstimatedDuration(workout.estimated_duration_min);
      setSource(workout.source);
      setGymId(workout.gym_id ?? '');
      const loadedExercises = workout.exercises.map((ex) => ({
          localId: ex.id || createId(),
          exercise_id: ex.exercise_id,
          exercise_name: ex.exercise_name,
          muscle_group: ex.muscle_group,
          image_url: ex.image_url ?? null,
          notes: ex.notes ?? '',
          sets: ex.sets.map((s) => ({
            localId: s.id || createId(),
            set_type: s.set_type,
            target_reps: s.target_reps,
            target_reps_min: s.target_reps_min ?? null,
            target_reps_max: s.target_reps_max ?? null,
            target_weight_kg: s.target_weight_kg,
            rest_seconds: s.rest_seconds,
            rpe_target: s.rpe_target ?? null,
            rir_target: s.rir_target ?? null,
            tempo_under_tension: s.tempo_under_tension ?? '',
            notes: s.notes ?? '',
          })),
        }));
      setExercises(loadedExercises);
      setExpandedExercises(loadedExercises[0] ? { [loadedExercises[0].localId]: true } : {});
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro ao carregar treino.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, isNewMode, templateId, userId]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void listMyGyms(userId).then((values) => { if (active) setGyms(values); }).catch(() => undefined);
    return () => { active = false; };
  }, [userId]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (catalogMuscle !== 'Todos' && item.muscle_group !== catalogMuscle) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.muscle_group} ${item.equipment}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [catalogItems, catalogMuscle, catalogSearch]);

  function addExerciseFromCatalog(exerciseName: string, muscleGroup: string, imageUrl?: string | null, exerciseId?: string | null) {
    const newExercise: EditableExercise = {
      localId: createId(),
      exercise_id: exerciseId ?? null,
      exercise_name: exerciseName,
      muscle_group: muscleGroup,
      image_url: imageUrl ?? null,
      notes: '',
      sets: [makeDefaultSet()],
    };
    setExercises((prev) => [...prev, newExercise]);
    setExpandedExercises({ [newExercise.localId]: true });
    setValidationError(null);
    setCatalogOpen(false);
    setCatalogSearch('');
  }

  function addBlankExercise() {
    addExerciseFromCatalog(catalogSearch.trim() || 'Novo Exercício', 'Peito');
  }

  function addCustomExercise() {
    addExerciseFromCatalog('Exercício personalizado', 'Peito');
  }

  function updateExercise(
    localId: string,
    patch: Partial<EditableExercise>
  ) {
    setExercises((prev) =>
      prev.map((ex) => (ex.localId === localId ? { ...ex, ...patch } : ex))
    );
  }

  function copyExercise(index: number) {
    const target = exercises[index];
    if (!target) return;
    const cloned: EditableExercise = {
      ...target,
      localId: createId(),
      sets: target.sets.map((s) => ({ ...s, localId: createId() })),
    };
    setExercises((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, cloned);
      return next;
    });
    setExpandedExercises({ [cloned.localId]: true });
    showToast({ type: 'info', title: 'Exercício copiado' });
  }

  function moveExercise(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= exercises.length || fromIndex === toIndex) return;
    setExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }

  function confirmRemoveExercise() {
    if (!pendingRemoveExercise) return;
    setExercises((prev) =>
      prev.filter((ex) => ex.localId !== pendingRemoveExercise.localId)
    );
    setExpandedExercises((prev) => {
      const next = { ...prev };
      delete next[pendingRemoveExercise.localId];
      return next;
    });
    setPendingRemoveExercise(null);
  }

  function addSet(exerciseLocalId: string) {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== exerciseLocalId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        const nextSet: EditableSetValue = last
          ? { ...last, localId: createId() }
          : makeDefaultSet();
        return { ...ex, sets: [...ex.sets, nextSet] };
      })
    );
  }

  function updateSet(
    exerciseLocalId: string,
    setLocalId: string,
    updated: EditableSetValue
  ) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.localId === exerciseLocalId
          ? {
              ...ex,
              sets: ex.sets.map((s) => (s.localId === setLocalId ? updated : s)),
            }
          : ex
      )
    );
  }

  function copySet(exerciseLocalId: string, setIndex: number) {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== exerciseLocalId) return ex;
        const target = ex.sets[setIndex];
        if (!target) return ex;
        const cloned = { ...target, localId: createId() };
        const nextSets = [...ex.sets];
        nextSets.splice(setIndex + 1, 0, cloned);
        return { ...ex, sets: nextSets };
      })
    );
  }

  function removeSet(exerciseLocalId: string, setLocalId: string) {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== exerciseLocalId || ex.sets.length <= 1) return ex;
        return {
          ...ex,
          sets: ex.sets.filter((s) => s.localId !== setLocalId),
        };
      })
    );
  }

  function validateForm(): string | null {
    if (!name.trim()) {
      return 'Informe um nome para o treino antes de salvar.';
    }
    if (exercises.length === 0) {
      return 'Adicione pelo menos 1 exercício ao treino.';
    }
    const emptyName = exercises.find((e) => !e.exercise_name.trim());
    if (emptyName) {
      return 'Todos os exercícios precisam ter um nome preenchido.';
    }
    const emptySets = exercises.find((e) => e.sets.length === 0);
    if (emptySets) {
      return `O exercício "${emptySets.exercise_name}" precisa de pelo menos 1 série.`;
    }
    for (const exercise of exercises) {
      for (let index = 0; index < exercise.sets.length; index += 1) {
        const set = exercise.sets[index];
        const rangeEnabled = set.target_reps_min != null || set.target_reps_max != null;
        if (rangeEnabled) {
          if (!Number.isInteger(set.target_reps_min) || !Number.isInteger(set.target_reps_max) || set.target_reps_min! < 1 || set.target_reps_max! < 1) {
            return `Informe repetições mínimas e máximas válidas na série ${index + 1} de "${exercise.exercise_name}".`;
          }
          if (set.target_reps_min! > set.target_reps_max!) {
            return `O mínimo não pode ser maior que o máximo na série ${index + 1} de "${exercise.exercise_name}".`;
          }
        } else if (!Number.isInteger(set.target_reps) || set.target_reps < 1) {
          return `Informe uma meta de repetições maior que zero na série ${index + 1} de "${exercise.exercise_name}".`;
        }
      }
    }
    return null;
  }

  function buildPayload(overrideName?: string) {
    const finalName = (overrideName ?? name).trim();
    return {
      name: finalName,
      description: description.trim() || null,
      estimated_duration_min: Math.max(5, Number(estimatedDuration) || 45),
      source,
      gym_id: gymId || null,
      tags: Array.from(new Set(exercises.map((e) => e.muscle_group))),
      exercises: exercises.map((ex) => ({
        exercise_id: ex.exercise_id,
        exercise_name: ex.exercise_name.trim(),
        muscle_group: ex.muscle_group,
        image_url: ex.image_url ?? null,
        notes: ex.notes.trim() || null,
        sets: ex.sets.map((s) => ({
          set_type: s.set_type,
          target_reps: s.target_reps_min ?? Math.max(0, Number(s.target_reps) || 0),
          target_reps_min: s.target_reps_min,
          target_reps_max: s.target_reps_max,
          target_weight_kg: Math.max(0, Number(s.target_weight_kg) || 0),
          rest_seconds: Math.max(0, Number(s.rest_seconds) || 0),
          rpe_target: s.rpe_target,
          rir_target: s.rir_target,
          tempo_under_tension: s.tempo_under_tension.trim() || null,
          notes: s.notes.trim() || null,
        })),
      })),
    };
  }

  async function handleSave(saveAsNew = false) {
    if (!userId || saving) return;
    const err = validateForm();
    if (err) {
      setValidationError(err);
      showToast({ type: 'error', title: 'Validação', description: err });
      return;
    }

    setValidationError(null);
    setSaving(true);
    try {
      if (isNewMode || saveAsNew) {
        const createdName = saveAsNew ? `${name.trim()} (Cópia)` : name.trim();
        const created = await createWorkout(userId, buildPayload(createdName));
        showToast({
          type: 'success',
          title: saveAsNew ? 'Salvo como novo treino!' : 'Treino criado!',
          description: `"${created.name}" foi salvo com sucesso.`,
        });
        navigate(`/workout/${created.id}${managedStudentId ? `?student=${managedStudentId}` : ''}`, { replace: true });
      } else {
        const updated = await updateWorkout(userId, id, buildPayload());
        showToast({
          type: 'success',
          title: 'Alterações salvas!',
          description: `"${updated.name}" atualizado.`,
        });
        navigate(`/workout/${updated.id}${managedStudentId ? `?student=${managedStudentId}` : ''}`, { replace: true });
      }
    } catch (errSave) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar treino',
        description:
          errSave instanceof Error ? errSave.message : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Carregando editor de treino..." />;
  if (loadError) {
    return (
      <ErrorState message={loadError} onRetry={() => void loadInitialData()} />
    );
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Topo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={isNewMode ? '/workouts' : `/workout/${id}`}
          className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar
        </Link>
        <h1 className="text-lg font-extrabold text-[var(--text-primary)] sm:text-xl">
          {isNewMode ? 'Novo Treino' : 'Editar Treino'}
        </h1>
      </div>

      {/* Dados gerais */}
      <section className="efit-surface space-y-4 rounded-3xl border p-4 sm:p-6">
        <div>
          <label
            htmlFor="workout-name"
            className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
          >
            Nome do treino *
          </label>
          <input
            id="workout-name"
            type="text"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Ex: Push Day Hipertrofia"
            className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="workout-description"
              className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
            >
              Descrição (opcional)
            </label>
            <input
              id="workout-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Foco, observações gerais ou objetivo"
              className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="workout-duration"
              className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
            >
              Duração estimada (min)
            </label>
            <input
              id="workout-duration"
              type="number"
              min={5}
              max={240}
              value={estimatedDuration}
              onChange={(e) =>
                setEstimatedDuration(Math.max(5, Number(e.target.value) || 45))
              }
              className="tabular-nums touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
        <label htmlFor="workout-gym" className="block text-xs font-bold text-[var(--text-secondary)]">Academia deste treino <span className="font-normal">(opcional)</span>
          <select id="workout-gym" value={gymId} onChange={(event) => setGymId(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"><option value="">Sem academia vinculada</option>{gyms.map((gym) => <option key={gym.id} value={gym.id}>{gym.display_name} · @{gym.instagram_handle}</option>)}</select>
        </label>
      </section>

      {/* Cabeçalho exercícios */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            Exercícios ({exercises.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Arraste pelo ícone ou use as setas para reordenar.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCatalogOpen(true)}
          className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950 shadow-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Novo Exercício
        </button>
      </div>

      {validationError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-500"
        >
          {validationError}
        </div>
      )}

      {/* Lista de exercícios */}
      {exercises.length === 0 ? (
        <div className="efit-surface rounded-2xl border border-dashed p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum exercício adicionado
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Toque em &ldquo;Novo Exercício&rdquo; para escolher da biblioteca ou
            criar um personalizado.
          </p>
          <button
            type="button"
            onClick={addCustomExercise}
            className="touch-target efit-gradient mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Exercício personalizado
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {exercises.map((ex, index) => {
            const prevLoad =
              previousLoads[ex.exercise_name.trim().toLowerCase()] ?? null;

            return (
              <article
                key={ex.localId}
                draggable
                onDragStart={() => setDraggedIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedIndex !== null) {
                    moveExercise(draggedIndex, index);
                    setDraggedIndex(null);
                  }
                }}
                onDragEnd={() => setDraggedIndex(null)}
                className={`efit-surface rounded-2xl border p-4 transition-all ${
                  draggedIndex === index ? 'border-emerald-500 opacity-70' : ''
                }`}
              >
                {/* Cabeçalho do exercício */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      title="Arrastar para reordenar"
                      className="cursor-grab text-[var(--text-muted)] active:cursor-grabbing"
                    >
                      <GripVertical className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="tabular-nums rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-extrabold text-emerald-500">
                      #{index + 1}
                    </span>
                    <button
                      type="button"
                      aria-expanded={Boolean(expandedExercises[ex.localId])}
                      aria-controls={`exercise-editor-${ex.localId}`}
                      onClick={() => setExpandedExercises((prev) => prev[ex.localId] ? {} : { [ex.localId]: true })}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-[var(--text-primary)]">{ex.exercise_name || 'Exercício sem nome'}</span>
                        <span className="block truncate text-[10px] text-[var(--text-muted)]">{ex.muscle_group} · {ex.sets.length} {ex.sets.length === 1 ? 'série' : 'séries'}</span>
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${expandedExercises[ex.localId] ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveExercise(index, index - 1)}
                      aria-label={`Mover ${ex.exercise_name} para cima`}
                      title="Mover para cima"
                      className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={index === exercises.length - 1}
                      onClick={() => moveExercise(index, index + 1)}
                      aria-label={`Mover ${ex.exercise_name} para baixo`}
                      title="Mover para baixo"
                      className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => copyExercise(index)}
                      aria-label={`Copiar exercício ${ex.exercise_name}`}
                      title="Copiar exercício"
                      className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-emerald-500"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRemoveExercise(ex)}
                      aria-label={`Remover exercício ${ex.exercise_name}`}
                      title="Remover exercício"
                      className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {expandedExercises[ex.localId] && <div id={`exercise-editor-${ex.localId}`} className="mt-3">
                {/* Campos do exercício */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3 flex items-center gap-3"><ExerciseIllustration imageUrl={ex.image_url} muscleGroup={ex.muscle_group} className="h-20 w-20" /><div className="min-w-0 flex-1"><label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Imagem demonstrativa (URL opcional)</label><input type="url" value={ex.image_url ?? ''} onChange={(event) => updateExercise(ex.localId, { image_url: event.target.value || null })} placeholder="https://…" className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]" /></div></div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Nome do exercício
                    </label>
                    <input
                      type="text"
                      value={ex.exercise_name}
                      onChange={(e) =>
                        updateExercise(ex.localId, {
                          exercise_name: e.target.value,
                        })
                      }
                      className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-bold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Grupo muscular
                    </label>
                    <select
                      value={ex.muscle_group}
                      onChange={(e) =>
                        updateExercise(ex.localId, {
                          muscle_group: e.target.value,
                        })
                      }
                      className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    >
                      {MUSCLE_GROUPS.map((mg) => (
                        <option key={mg} value={mg}>
                          {mg}
                        </option>
                      ))}
                      {!MUSCLE_GROUPS.includes(
                        ex.muscle_group as (typeof MUSCLE_GROUPS)[number]
                      ) && (
                        <option value={ex.muscle_group}>
                          {ex.muscle_group}
                        </option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={ex.notes}
                    onChange={(e) =>
                      updateExercise(ex.localId, { notes: e.target.value })
                    }
                    placeholder="Observação do exercício (opcional)"
                    className="h-9 flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                  />

                  {prevLoad && (
                    <span className="tabular-nums inline-flex items-center gap-1.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-500">
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      Última carga: {prevLoad.weight_kg} kg × {prevLoad.reps} reps
                    </span>
                  )}
                </div>

                {/* Séries */}
                <div className="mt-3 space-y-2.5">
                  {ex.sets.map((set, setIdx) => (
                    <ExerciseSetRow
                      key={set.localId}
                      mode="edit"
                      index={setIdx}
                      set={set}
                      canDelete={ex.sets.length > 1}
                      onChange={(updated) =>
                        updateSet(ex.localId, set.localId, updated)
                      }
                      onCopy={() => copySet(ex.localId, setIdx)}
                      onRemove={() => removeSet(ex.localId, set.localId)}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => addSet(ex.localId)}
                  className="touch-target mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-emerald-500 hover:text-emerald-500"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar Série
                </button>
                </div>}
              </article>
            );
          })}
          <div className="efit-surface flex flex-col gap-2 rounded-2xl border border-dashed p-4 sm:flex-row">
            <button type="button" onClick={addCustomExercise} className="touch-target efit-gradient inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950"><Plus className="h-4 w-4"/>Exercício personalizado</button>
            <button type="button" onClick={() => { setCatalogSearch(''); setCatalogOpen(true); }} className="touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-semibold text-[var(--text-secondary)]"><Search className="h-4 w-4"/>Escolher da biblioteca</button>
          </div>
        </div>
      )}

      {/* Ações finais de salvamento */}
      <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:justify-end">
        {!isNewMode && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(true)}
            className="touch-target inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            <CopyPlus className="h-4 w-4" aria-hidden="true" />
            Salvar como novo treino
          </button>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave(false)}
          className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-zinc-950 shadow-lg disabled:opacity-50"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {saving
            ? 'Salvando...'
            : isNewMode
              ? 'Salvar Treino'
              : 'Salvar Alterações'}
        </button>
      </div>

      {/* Modal de biblioteca de exercícios */}
      {catalogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Selecionar exercício"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="efit-surface flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                Adicionar Exercício
              </h2>
              <button
                type="button"
                onClick={() => setCatalogOpen(false)}
                aria-label="Fechar biblioteca"
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mt-3">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Buscar exercício ou criar personalizado..."
                className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pr-3 pl-10 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div
              role="region"
              aria-label="Filtrar por grupo muscular"
              className="horizontal-chip-list -mx-2 mt-3 flex snap-x gap-2 overflow-x-auto px-2 pb-2"
            >
              {['Todos', ...MUSCLE_GROUPS].map((mg) => (
                <button
                  key={mg}
                  type="button"
                  onClick={() => setCatalogMuscle(mg)}
                  className={`inline-flex min-h-10 shrink-0 snap-start items-center whitespace-nowrap rounded-xl px-3 py-2 text-xs leading-4 font-semibold ${
                    catalogMuscle === mg
                      ? 'efit-gradient text-zinc-950'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {mg}
                </button>
              ))}
            </div>

            <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filteredCatalog.map((item) => (
                <button
                  key={`${item.name}-${item.muscle_group}`}
                  type="button"
                  onClick={() =>
                    addExerciseFromCatalog(item.name, item.muscle_group, item.image_url, item.id)
                  }
                  className="touch-target flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-left hover:border-emerald-500/40"
                >
                  <ExerciseIllustration imageUrl={item.image_url} muscleGroup={item.muscle_group} className="mr-3 h-12 w-12" />
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="line-clamp-2 text-left text-sm font-bold leading-5 text-[var(--text-primary)]">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.equipment}
                    </p>
                  </div>
                  <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                    {item.muscle_group}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={addBlankExercise}
                className="touch-target mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 px-3.5 py-3 text-xs font-bold text-emerald-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar &ldquo;{catalogSearch.trim() || 'Exercício personalizado'}&rdquo;
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingRemoveExercise)}
        title="Remover exercício?"
        description={`Remover "${pendingRemoveExercise?.exercise_name ?? ''}" deste treino?`}
        confirmLabel="Remover exercício"
        onCancel={() => setPendingRemoveExercise(null)}
        onConfirm={confirmRemoveExercise}
      />
    </div>
  );
}
