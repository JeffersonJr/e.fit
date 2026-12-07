import { INITIAL_WORKOUT_SEED } from '@/data/onboardingSeed';
import { supabase } from '@/lib/supabase';
import { getProfile, isOnboardingMarkedLocally } from './profileService';
import type { Workout, WorkoutExercise, WorkoutSet, WorkoutSource } from '@/types';
import { createId, readLocalUserData, writeLocalUserData } from './localStore';

export interface WorkoutSetInput {
  set_type: WorkoutSet['set_type'];
  target_reps: number;
  target_reps_min?: number | null;
  target_reps_max?: number | null;
  target_weight_kg: number;
  rest_seconds: number;
  rpe_target?: number | null;
  rir_target?: number | null;
  tempo_under_tension?: string | null;
  notes?: string | null;
}

export interface WorkoutExerciseInput {
  exercise_id?: string | null;
  exercise_name: string;
  muscle_group: string;
  notes?: string | null;
  image_url?: string | null;
  illustration_alt_text?: string | null;
  sets: WorkoutSetInput[];
}

export interface CreateWorkoutInput {
  name: string;
  description?: string | null;
  estimated_duration_min: number;
  source?: WorkoutSource;
  tags?: string[];
  gym_id?: string | null;
  exercises: WorkoutExerciseInput[];
}

export interface PreviousExerciseLoad {
  exercise_name: string;
  weight_kg: number;
  reps: number;
  date: string;
}

// workout_sets pertence a workout_exercises (FK workout_exercise_id), não à
// tabela workouts. Mantê-lo dentro deste relacionamento evita o embed de nível
// superior que causa PGRST200/HTTP 400 no PostgREST.
const WORKOUT_SELECT = `
  *,
  gym:partner_gyms (display_name, instagram_handle),
  workout_exercises (
    *,
    exercise:exercises (image_url, illustration_alt_text),
    workout_sets (*)
  )
`;

export async function listWorkouts(
  userId: string,
  options?: { includeArchived?: boolean }
): Promise<Workout[]> {
  const includeArchived = options?.includeArchived ?? false;

  if (!supabase) {
    const store = readLocalUserData(userId);
    return store.workouts.filter((w) =>
      includeArchived ? true : !w.is_archived
    );
  }

  let query = supabase
    .from('workouts')
    .select(WORKOUT_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (!includeArchived) {
    query = query.eq('is_archived', false);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((row) => normalizeSupabaseWorkout(row));
}

export async function getWorkoutById(
  userId: string,
  workoutId: string
): Promise<Workout | null> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    return (
      store.workouts.find((w) => w.id === workoutId && w.user_id === userId) ??
      null
    );
  }

  const { data, error } = await supabase
    .from('workouts')
    .select(WORKOUT_SELECT)
    .eq('id', workoutId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data ? normalizeSupabaseWorkout(data) : null;
}

function buildLocalExercises(
  workoutId: string,
  exercisesInput: WorkoutExerciseInput[],
  now: string
): WorkoutExercise[] {
  return exercisesInput.map((ex, exIndex) => {
    const workoutExerciseId = createId();
    const sets: WorkoutSet[] = ex.sets.map((s, setIndex) => ({
      id: createId(),
      workout_exercise_id: workoutExerciseId,
      order_index: setIndex,
      set_type: s.set_type,
      target_reps: s.target_reps,
      target_reps_min: s.target_reps_min ?? null,
      target_reps_max: s.target_reps_max ?? null,
      target_weight_kg: s.target_weight_kg,
      rest_seconds: s.rest_seconds,
      rpe_target: s.rpe_target ?? null,
      rir_target: s.rir_target ?? null,
      tempo_under_tension: s.tempo_under_tension ?? null,
      notes: s.notes ?? null,
      created_at: now,
    }));
    return {
      id: workoutExerciseId,
      workout_id: workoutId,
      exercise_id: ex.exercise_id ?? null,
      exercise_name: ex.exercise_name,
      muscle_group: ex.muscle_group,
      image_url: ex.image_url ?? null,
      illustration_alt_text: ex.illustration_alt_text ?? null,
      order_index: exIndex,
      notes: ex.notes ?? null,
      sets,
      created_at: now,
    };
  });
}

async function insertSupabaseWorkoutExercises(
  workoutId: string,
  exercises: WorkoutExerciseInput[]
): Promise<void> {
  if (!supabase) return;

  for (let exIndex = 0; exIndex < exercises.length; exIndex += 1) {
    const ex = exercises[exIndex];
    const { data: weRow, error: weError } = await supabase
      .from('workout_exercises')
      .insert({
        workout_id: workoutId,
        exercise_id: ex.exercise_id ?? null,
        exercise_name: ex.exercise_name,
        muscle_group: ex.muscle_group,
        image_url: ex.image_url ?? null,
        illustration_alt_text: ex.illustration_alt_text ?? null,
        order_index: exIndex,
        notes: ex.notes ?? null,
      })
      .select('*')
      .single();

    if (weError) throw weError;

    if (ex.sets.length > 0) {
      const setsPayload = ex.sets.map((s, setIndex) => ({
        workout_exercise_id: weRow.id,
        order_index: setIndex,
        set_type: s.set_type,
        target_reps: s.target_reps,
        target_reps_min: s.target_reps_min ?? null,
        target_reps_max: s.target_reps_max ?? null,
        target_weight_kg: s.target_weight_kg,
        rest_seconds: s.rest_seconds,
        rpe_target: s.rpe_target ?? null,
        rir_target: s.rir_target ?? null,
        tempo_under_tension: s.tempo_under_tension ?? null,
        notes: s.notes ?? null,
      }));

      const { error: setsError } = await supabase
        .from('workout_sets')
        .insert(setsPayload);

      if (setsError) {
        // Fallback se o schema remoto ainda não tiver rir_target/tempo_under_tension
        const isMissingColumn =
          setsError.code === '42703' || setsError.code === 'PGRST204';
        if (!isMissingColumn) throw setsError;
        if (ex.sets.some((set) => set.target_reps_min != null || set.target_reps_max != null)) {
          throw new Error('Para salvar metas em faixa, aplique a migração 20261202080000_workout_rep_goals.sql no Supabase e tente novamente.');
        }

        const basePayload = ex.sets.map((s, setIndex) => ({
          workout_exercise_id: weRow.id,
          order_index: setIndex,
          set_type: s.set_type,
          target_reps: s.target_reps,
          target_weight_kg: s.target_weight_kg,
          rest_seconds: s.rest_seconds,
          rpe_target: s.rpe_target ?? null,
          notes: s.notes ?? null,
        }));
        const { error: retryError } = await supabase
          .from('workout_sets')
          .insert(basePayload);
        if (retryError) throw retryError;
      }
    }
  }
}

export async function createWorkout(
  userId: string,
  input: CreateWorkoutInput
): Promise<Workout> {
  const tags =
    input.tags && input.tags.length > 0
      ? input.tags
      : Array.from(new Set(input.exercises.map((e) => e.muscle_group)));

  if (!supabase) {
    const store = readLocalUserData(userId);
    const now = new Date().toISOString();
    const workoutId = createId();
    const exercises = buildLocalExercises(workoutId, input.exercises, now);

    const newWorkout: Workout = {
      id: workoutId,
      user_id: userId,
      name: input.name,
      description: input.description ?? null,
      estimated_duration_min: input.estimated_duration_min,
      source: input.source ?? 'custom',
      tags,
      gym_id: input.gym_id ?? null,
      is_archived: false,
      exercises,
      created_at: now,
      updated_at: now,
    };

    writeLocalUserData(userId, {
      ...store,
      workouts: [newWorkout, ...store.workouts],
    });
    return newWorkout;
  }

  const { data: workoutRow, error: workoutError } = await supabase
    .from('workouts')
    .insert({
      user_id: userId,
      name: input.name,
      description: input.description ?? null,
      estimated_duration_min: input.estimated_duration_min,
      source: input.source ?? 'custom',
      tags,
      gym_id: input.gym_id ?? null,
    })
    .select('*')
    .single();

  if (workoutError) throw workoutError;

  await insertSupabaseWorkoutExercises(workoutRow.id, input.exercises);

  const created = await getWorkoutById(userId, workoutRow.id);
  if (!created) {
    throw new Error('Treino criado, mas não foi possível carregá-lo.');
  }
  return created;
}

export async function updateWorkout(
  userId: string,
  workoutId: string,
  input: CreateWorkoutInput
): Promise<Workout> {
  const tags =
    input.tags && input.tags.length > 0
      ? input.tags
      : Array.from(new Set(input.exercises.map((e) => e.muscle_group)));

  if (!supabase) {
    const store = readLocalUserData(userId);
    const existing = store.workouts.find(
      (w) => w.id === workoutId && w.user_id === userId
    );
    if (!existing) {
      throw new Error('Treino não encontrado para edição.');
    }

    const now = new Date().toISOString();
    const updated: Workout = {
      ...existing,
      name: input.name,
      description: input.description ?? null,
      estimated_duration_min: input.estimated_duration_min,
      source: input.source ?? existing.source,
      tags,
      gym_id: input.gym_id !== undefined ? input.gym_id : existing.gym_id ?? null,
      exercises: buildLocalExercises(workoutId, input.exercises, now),
      updated_at: now,
    };

    writeLocalUserData(userId, {
      ...store,
      workouts: store.workouts.map((w) => (w.id === workoutId ? updated : w)),
    });
    return updated;
  }

  const { error: updateError } = await supabase
    .from('workouts')
    .update({
      name: input.name,
      description: input.description ?? null,
      estimated_duration_min: input.estimated_duration_min,
      tags,
      ...(input.gym_id !== undefined ? { gym_id: input.gym_id } : {}),
    })
    .eq('id', workoutId)
    .eq('user_id', userId);

  if (updateError) throw updateError;

  const { error: deleteExError } = await supabase
    .from('workout_exercises')
    .delete()
    .eq('workout_id', workoutId);

  if (deleteExError) throw deleteExError;

  await insertSupabaseWorkoutExercises(workoutId, input.exercises);

  const reloaded = await getWorkoutById(userId, workoutId);
  if (!reloaded) {
    throw new Error('Treino atualizado, mas não foi possível recarregá-lo.');
  }
  return reloaded;
}

export async function duplicateWorkout(
  userId: string,
  workoutId: string
): Promise<Workout> {
  const source = await getWorkoutById(userId, workoutId);
  if (!source) {
    throw new Error('Treino original não encontrado para duplicação.');
  }

  return createWorkout(userId, {
    name: `${source.name} (Cópia)`,
    description: source.description,
    estimated_duration_min: source.estimated_duration_min,
    source: source.source,
    gym_id: source.gym_id ?? null,
    tags: source.tags,
    exercises: source.exercises.map((ex) => ({
      exercise_id: ex.exercise_id,
      exercise_name: ex.exercise_name,
      muscle_group: ex.muscle_group,
      image_url: ex.image_url ?? null,
      illustration_alt_text: ex.illustration_alt_text ?? null,
      notes: ex.notes,
      sets: ex.sets.map((s) => ({
        set_type: s.set_type,
        target_reps: s.target_reps,
        target_reps_min: s.target_reps_min ?? null,
        target_reps_max: s.target_reps_max ?? null,
        target_weight_kg: s.target_weight_kg,
        rest_seconds: s.rest_seconds,
        rpe_target: s.rpe_target,
        rir_target: s.rir_target ?? null,
        tempo_under_tension: s.tempo_under_tension ?? null,
        notes: s.notes,
      })),
    })),
  });
}

export async function archiveWorkout(
  userId: string,
  workoutId: string,
  archived = true
): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const now = new Date().toISOString();
    writeLocalUserData(userId, {
      ...store,
      workouts: store.workouts.map((w) =>
        w.id === workoutId && w.user_id === userId
          ? { ...w, is_archived: archived, updated_at: now }
          : w
      ),
    });
    return;
  }

  const { error } = await supabase
    .from('workouts')
    .update({ is_archived: archived })
    .eq('id', workoutId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function deleteWorkout(userId: string, workoutId: string): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const exists = store.workouts.some(
      (workout) => workout.id === workoutId && workout.user_id === userId
    );
    if (!exists) throw new Error('Este treino não está mais salvo neste dispositivo.');
    writeLocalUserData(userId, {
      ...store,
      workouts: store.workouts.filter(
        (w) => !(w.id === workoutId && w.user_id === userId)
      ),
    });
    return;
  }

  const { data, error } = await supabase
    .from('workouts')
    .delete()
    .eq('id', workoutId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error('O treino não foi encontrado ou não pôde ser excluído.');
}

export async function createInitialWorkout(userId: string): Promise<Workout | null> {
  const existing = await listWorkouts(userId, { includeArchived: true });
  const alreadyExists = existing.find((w) => w.name === INITIAL_WORKOUT_SEED.name);
  if (alreadyExists) return alreadyExists;

  // A conclusão do onboarding serve como flag persistida de que o seed já foi
  // processado. Lista vazia pode significar exclusão deliberada, não primeiro uso.
  const profile = await getProfile(userId);
  if (profile?.onboarding_done || profile?.level || isOnboardingMarkedLocally(userId)) {
    return null;
  }

  return createWorkout(userId, {
    name: INITIAL_WORKOUT_SEED.name,
    description: INITIAL_WORKOUT_SEED.description,
    estimated_duration_min: INITIAL_WORKOUT_SEED.estimated_duration_min,
    source: 'template',
    tags: INITIAL_WORKOUT_SEED.tags,
    exercises: INITIAL_WORKOUT_SEED.exercises,
  });
}

/**
 * Busca a última carga e repetições concluídas por nome de exercício em sessões anteriores.
 */
export async function getPreviousExerciseLoads(
  userId: string
): Promise<Record<string, PreviousExerciseLoad>> {
  const result: Record<string, PreviousExerciseLoad> = {};

  if (!supabase) {
    const store = readLocalUserData(userId);
    const completed = [...store.sessions]
      .filter((s) => s.status === 'completed')
      .sort(
        (a, b) =>
          new Date(b.completed_at ?? b.started_at).getTime() -
          new Date(a.completed_at ?? a.started_at).getTime()
      );

    for (const session of completed) {
      const date = session.completed_at ?? session.started_at;
      for (const set of session.sets) {
        if (!set.completed) continue;
        const key = set.exercise_name.trim().toLowerCase();
        const currentBest = result[key];
        if (!currentBest || set.actual_weight_kg > currentBest.weight_kg) {
          result[key] = {
            exercise_name: set.exercise_name,
            weight_kg: set.actual_weight_kg,
            reps: set.actual_reps,
            date,
          };
        }
      }
    }
    return result;
  }

  const { data, error } = await supabase
    .from('workout_sessions')
    .select(
      `
      started_at,
      completed_at,
      status,
      session_sets (
        exercise_name,
        actual_reps,
        actual_weight_kg,
        completed
      )
    `
    )
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .limit(20);

  if (error || !data) return result;

  for (const session of data) {
    const date = (session.completed_at ?? session.started_at) as string;
    const sets = Array.isArray(session.session_sets) ? session.session_sets : [];
    for (const set of sets) {
      if (!set.completed || !set.exercise_name) continue;
      const key = String(set.exercise_name).trim().toLowerCase();
      const weight = Number(set.actual_weight_kg ?? 0);
      const reps = Number(set.actual_reps ?? 0);
      const current = result[key];
      if (!current || weight > current.weight_kg) {
        result[key] = {
          exercise_name: String(set.exercise_name),
          weight_kg: weight,
          reps,
          date,
        };
      }
    }
  }

  return result;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeSupabaseWorkout(row: any): Workout {
  const rawExercises = Array.isArray(row.workout_exercises) ? row.workout_exercises : [];
  const exercises: WorkoutExercise[] = [...rawExercises]
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
    .map((ex) => {
      const rawSets = Array.isArray(ex.workout_sets) ? ex.workout_sets : [];
      const sets: WorkoutSet[] = [...rawSets]
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
        .map((s) => ({
          id: s.id,
          workout_exercise_id: s.workout_exercise_id,
          order_index: s.order_index ?? 0,
          set_type: s.set_type ?? 'work',
          target_reps: Number(s.target_reps ?? 0),
          target_reps_min: s.target_reps_min != null ? Number(s.target_reps_min) : null,
          target_reps_max: s.target_reps_max != null ? Number(s.target_reps_max) : null,
          target_weight_kg: Number(s.target_weight_kg ?? 0),
          rest_seconds: Number(s.rest_seconds ?? 90),
          rpe_target: s.rpe_target != null ? Number(s.rpe_target) : null,
          rir_target: s.rir_target != null ? Number(s.rir_target) : null,
          tempo_under_tension: s.tempo_under_tension ?? null,
          notes: s.notes ?? null,
          created_at: s.created_at,
        }));
      return {
        id: ex.id,
        workout_id: ex.workout_id,
        exercise_id: ex.exercise_id ?? null,
        exercise_name: ex.exercise_name,
        muscle_group: ex.muscle_group,
        image_url: ex.image_url ?? ex.exercise?.image_url ?? null,
        illustration_alt_text: ex.illustration_alt_text ?? ex.exercise?.illustration_alt_text ?? null,
        order_index: ex.order_index ?? 0,
        notes: ex.notes ?? null,
        sets,
        created_at: ex.created_at,
      };
    });

  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    description: row.description ?? null,
    estimated_duration_min: row.estimated_duration_min ?? 45,
    source: row.source ?? 'custom',
    tags: Array.isArray(row.tags) ? row.tags : [],
    gym_id: row.gym_id ?? null,
    gym_name: row.gym?.display_name ?? null,
    gym_instagram_handle: row.gym?.instagram_handle ?? null,
    is_archived: Boolean(row.is_archived),
    exercises,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
