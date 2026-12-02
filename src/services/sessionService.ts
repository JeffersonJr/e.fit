import { supabase } from '@/lib/supabase';
import type { SessionSet, Workout, WorkoutSession } from '@/types';
import { createId, readLocalUserData, writeLocalUserData } from './localStore';

const DRAFT_KEY_PREFIX = 'efit_session_draft_';

export interface PersonalRecord {
  exercise_name: string;
  weight_kg: number;
  reps: number;
  previous_best_kg: number;
}

export interface CompleteSessionResult {
  session: WorkoutSession;
  prs: PersonalRecord[];
}

function getDraftKey(userId: string, workoutId: string): string {
  return `${DRAFT_KEY_PREFIX}${userId}_${workoutId}`;
}

export function readSessionDraft(
  userId: string,
  workoutId: string
): WorkoutSession | null {
  const raw = localStorage.getItem(getDraftKey(userId, workoutId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as WorkoutSession;
    if (
      parsed.user_id === userId &&
      (parsed.status === 'active' || parsed.status === 'paused')
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSessionDraft(userId: string, workoutId: string): void {
  localStorage.removeItem(getDraftKey(userId, workoutId));
}

export function calculateSessionVolume(sets: SessionSet[]): number {
  return sets.reduce((sum, s) => {
    if (!s.completed) return sum;
    return sum + Number(s.actual_reps || 0) * Number(s.actual_weight_kg || 0);
  }, 0);
}

export async function listSessions(userId: string): Promise<WorkoutSession[]> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    return [...store.sessions].sort(
      (a, b) =>
        new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
    );
  }

  const { data, error } = await supabase
    .from('workout_sessions')
    .select(
      `
      *,
      session_sets (*)
    `
    )
    .eq('user_id', userId)
    .order('started_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row) => normalizeSupabaseSession(row));
}

export async function startWorkoutSession(
  userId: string,
  workout: Workout
): Promise<WorkoutSession> {
  const existingDraft = readSessionDraft(userId, workout.id);
  if (existingDraft) {
    return existingDraft;
  }

  const now = new Date().toISOString();
  const sessionId = createId();

  const initialSets: SessionSet[] = [];
  let orderCounter = 0;
  for (const ex of workout.exercises) {
    for (const s of ex.sets) {
      initialSets.push({
        id: createId(),
        session_id: sessionId,
        workout_set_id: s.id,
        workout_exercise_id: ex.id,
        exercise_name: ex.exercise_name,
        muscle_group: ex.muscle_group,
        set_type: s.set_type,
        order_index: orderCounter,
        actual_reps: s.target_reps,
        target_reps_target: s.target_reps,
        target_reps_min: s.target_reps_min ?? null,
        target_reps_max: s.target_reps_max ?? null,
        actual_weight_kg: s.target_weight_kg,
        completed: false,
        rest_seconds: s.rest_seconds,
        notes: s.notes ?? null,
        created_at: now,
      });
      orderCounter += 1;
    }
  }

  const draftSession: WorkoutSession = {
    id: sessionId,
    user_id: userId,
    workout_id: workout.id,
    workout_name: workout.name,
    started_at: now,
    completed_at: null,
    duration_seconds: 0,
    status: 'active',
    total_volume_kg: 0,
    rpe_overall: null,
    notes: null,
    sets: initialSets,
    created_at: now,
  };

  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, {
      ...store,
      sessions: [draftSession, ...store.sessions],
    });
    localStorage.setItem(
      getDraftKey(userId, workout.id),
      JSON.stringify(draftSession)
    );
    return draftSession;
  }

  const { data: sessionRow, error: sessionErr } = await supabase
    .from('workout_sessions')
    .insert({
      user_id: userId,
      workout_id: workout.id,
      workout_name: workout.name,
      started_at: now,
      duration_seconds: 0,
      status: 'active',
      total_volume_kg: 0,
    })
    .select('*')
    .single();

  if (sessionErr) throw sessionErr;

  if (initialSets.length > 0) {
    const { error: setsErr } = await supabase.from('session_sets').insert(
      initialSets.map((s) => ({
        session_id: sessionRow.id,
        workout_set_id: s.workout_set_id,
        workout_exercise_id: s.workout_exercise_id,
        exercise_name: s.exercise_name,
        muscle_group: s.muscle_group,
        set_type: s.set_type,
        order_index: s.order_index,
        actual_reps: s.actual_reps,
        target_reps_target: s.target_reps_target ?? null,
        target_reps_min: s.target_reps_min ?? null,
        target_reps_max: s.target_reps_max ?? null,
        actual_weight_kg: s.actual_weight_kg,
        completed: false,
        rest_seconds: s.rest_seconds,
        notes: s.notes,
      }))
    );
    if (setsErr) throw setsErr;
  }

  const { data: fullRow, error: reloadErr } = await supabase
    .from('workout_sessions')
    .select('*, session_sets(*)')
    .eq('id', sessionRow.id)
    .single();

  if (reloadErr) throw reloadErr;

  const normalized = normalizeSupabaseSession(fullRow);
  localStorage.setItem(
    getDraftKey(userId, workout.id),
    JSON.stringify(normalized)
  );
  return normalized;
}

export async function saveSessionDraft(
  userId: string,
  session: WorkoutSession
): Promise<void> {
  let previousSets: SessionSet[] | null = null;
  if (session.workout_id) {
    const previousRaw = localStorage.getItem(getDraftKey(userId, session.workout_id));
    if (previousRaw) {
      try {
        previousSets = (JSON.parse(previousRaw) as WorkoutSession).sets ?? null;
      } catch {
        previousSets = null;
      }
    }
  }
  const setState = (sets: SessionSet[]) => sets.map((set) => ({
    id: set.id,
    actual_reps: set.actual_reps,
    actual_weight_kg: set.actual_weight_kg,
    completed: set.completed,
    notes: set.notes,
  }));
  const setsChanged = !previousSets || JSON.stringify(setState(previousSets)) !== JSON.stringify(setState(session.sets));
  const computedVolume = calculateSessionVolume(session.sets);
  const updated: WorkoutSession = {
    ...session,
    total_volume_kg: computedVolume,
  };

  if (updated.workout_id) {
    localStorage.setItem(
      getDraftKey(userId, updated.workout_id),
      JSON.stringify(updated)
    );
  }

  if (!supabase) {
    const store = readLocalUserData(userId);
    const exists = store.sessions.some((s) => s.id === updated.id);
    writeLocalUserData(userId, {
      ...store,
      sessions: exists
        ? store.sessions.map((s) => (s.id === updated.id ? updated : s))
        : [updated, ...store.sessions],
    });
    return;
  }

  const { error: sessionError } = await supabase
    .from('workout_sessions')
    .update({
      duration_seconds: updated.duration_seconds,
      status: updated.status,
      total_volume_kg: updated.total_volume_kg,
      notes: updated.notes,
    })
    .eq('id', updated.id)
    .eq('user_id', userId);
  if (sessionError) throw sessionError;

  if (updated.sets.length > 0 && setsChanged) {
    const { error: setsError } = await supabase.from('session_sets').upsert(
      updated.sets.map((set) => ({
        id: set.id,
        session_id: updated.id,
        workout_set_id: set.workout_set_id,
        workout_exercise_id: set.workout_exercise_id,
        exercise_name: set.exercise_name,
        muscle_group: set.muscle_group,
        set_type: set.set_type,
        order_index: set.order_index,
        actual_reps: set.actual_reps,
        target_reps_target: set.target_reps_target ?? null,
        actual_weight_kg: set.actual_weight_kg,
        target_reps_min: set.target_reps_min ?? null,
        target_reps_max: set.target_reps_max ?? null,
        completed: set.completed,
        rest_seconds: set.rest_seconds,
        notes: set.notes,
      })),
      { onConflict: 'id' }
    );
    if (setsError) throw setsError;
  }
}

export async function completeWorkoutSession(
  userId: string,
  session: WorkoutSession,
  notes?: string | null
): Promise<CompleteSessionResult> {
  const completedAt = new Date().toISOString();
  const totalVolume = calculateSessionVolume(session.sets);

  // Detectar PRs comparando com sessões concluídas anteriores
  const previousSessions = (await listSessions(userId)).filter(
    (s) => s.status === 'completed' && s.id !== session.id
  );
  const previousBestByExercise: Record<string, number> = {};
  for (const prev of previousSessions) {
    for (const s of prev.sets) {
      if (!s.completed) continue;
      const key = s.exercise_name.trim().toLowerCase();
      previousBestByExercise[key] = Math.max(
        previousBestByExercise[key] ?? 0,
        Number(s.actual_weight_kg || 0)
      );
    }
  }

  const prMap: Record<string, PersonalRecord> = {};
  for (const s of session.sets) {
    if (!s.completed || s.actual_weight_kg <= 0) continue;
    const key = s.exercise_name.trim().toLowerCase();
    const prevBest = previousBestByExercise[key] ?? 0;
    if (s.actual_weight_kg > prevBest) {
      const currentPr = prMap[key];
      if (!currentPr || s.actual_weight_kg > currentPr.weight_kg) {
        prMap[key] = {
          exercise_name: s.exercise_name,
          weight_kg: s.actual_weight_kg,
          reps: s.actual_reps,
          previous_best_kg: prevBest,
        };
      }
    }
  }

  const finalSession: WorkoutSession = {
    ...session,
    status: 'completed',
    completed_at: completedAt,
    total_volume_kg: totalVolume,
    notes: notes !== undefined ? notes : session.notes,
  };

  if (finalSession.workout_id) {
    clearSessionDraft(userId, finalSession.workout_id);
  }

  if (!supabase) {
    const store = readLocalUserData(userId);
    const exists = store.sessions.some((s) => s.id === finalSession.id);
    writeLocalUserData(userId, {
      ...store,
      sessions: exists
        ? store.sessions.map((s) => (s.id === finalSession.id ? finalSession : s))
        : [finalSession, ...store.sessions],
    });
    return { session: finalSession, prs: Object.values(prMap) };
  }

  const { error: sessionErr } = await supabase
    .from('workout_sessions')
    .update({
      status: 'completed',
      completed_at: completedAt,
      duration_seconds: finalSession.duration_seconds,
      total_volume_kg: totalVolume,
      notes: finalSession.notes,
    })
    .eq('id', finalSession.id)
    .eq('user_id', userId);

  if (sessionErr) throw sessionErr;

  // Atualiza session_sets em lote (delete + insert garante consistência exata)
  await supabase.from('session_sets').delete().eq('session_id', finalSession.id);
  if (finalSession.sets.length > 0) {
    const { error: setsErr } = await supabase.from('session_sets').insert(
      finalSession.sets.map((s, idx) => ({
        session_id: finalSession.id,
        workout_set_id: s.workout_set_id,
        workout_exercise_id: s.workout_exercise_id,
        exercise_name: s.exercise_name,
        muscle_group: s.muscle_group,
        set_type: s.set_type,
        order_index: idx,
        actual_reps: s.actual_reps,
        target_reps_target: s.target_reps_target ?? null,
        target_reps_min: s.target_reps_min ?? null,
        target_reps_max: s.target_reps_max ?? null,
        actual_weight_kg: s.actual_weight_kg,
        completed: s.completed,
        rest_seconds: s.rest_seconds,
        notes: s.notes,
      }))
    );
    if (setsErr) throw setsErr;
  }

  return { session: finalSession, prs: Object.values(prMap) };
}

export async function updateCompletedSessionNotes(
  userId: string,
  sessionId: string,
  notes: string | null
): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, {
      ...store,
      sessions: store.sessions.map((s) =>
        s.id === sessionId && s.user_id === userId ? { ...s, notes } : s
      ),
    });
    return;
  }

  const { error } = await supabase
    .from('workout_sessions')
    .update({ notes })
    .eq('id', sessionId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function cancelWorkoutSession(
  userId: string,
  sessionId: string,
  workoutId?: string | null
): Promise<void> {
  if (workoutId) {
    clearSessionDraft(userId, workoutId);
  }

  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, {
      ...store,
      sessions: store.sessions.map((s) =>
        s.id === sessionId && s.user_id === userId
          ? { ...s, status: 'cancelled' }
          : s
      ),
    });
    return;
  }

  const { error } = await supabase
    .from('workout_sessions')
    .update({ status: 'cancelled' })
    .eq('id', sessionId)
    .eq('user_id', userId);

  if (error) throw error;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeSupabaseSession(row: any): WorkoutSession {
  const rawSets = Array.isArray(row.session_sets) ? row.session_sets : [];
  const sets: SessionSet[] = [...rawSets]
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
    .map((s) => ({
      id: s.id,
      session_id: s.session_id,
      workout_set_id: s.workout_set_id ?? null,
      workout_exercise_id: s.workout_exercise_id ?? null,
      exercise_name: s.exercise_name,
      muscle_group: s.muscle_group,
      set_type: s.set_type ?? 'work',
      order_index: s.order_index ?? 0,
      actual_reps: Number(s.actual_reps ?? 0),
      target_reps_target: s.target_reps_target != null ? Number(s.target_reps_target) : null,
      target_reps_min: s.target_reps_min != null ? Number(s.target_reps_min) : null,
      target_reps_max: s.target_reps_max != null ? Number(s.target_reps_max) : null,
      actual_weight_kg: Number(s.actual_weight_kg ?? 0),
      completed: Boolean(s.completed),
      rest_seconds: Number(s.rest_seconds ?? 90),
      notes: s.notes ?? null,
      created_at: s.created_at,
    }));

  return {
    id: row.id,
    user_id: row.user_id,
    workout_id: row.workout_id ?? null,
    workout_name: row.workout_name,
    started_at: row.started_at,
    completed_at: row.completed_at ?? null,
    duration_seconds: Number(row.duration_seconds ?? 0),
    status: row.status ?? 'active',
    total_volume_kg: Number(row.total_volume_kg ?? 0),
    rpe_overall: row.rpe_overall != null ? Number(row.rpe_overall) : null,
    notes: row.notes ?? null,
    sets,
    created_at: row.created_at,
  };
}
