export interface ScheduledRoutineLike {
  weekday: number;
  routine_type: string;
  workout_id: string | null;
}

export function getScheduledWorkoutIdForDay(entries: ScheduledRoutineLike[], weekday: number): string | null {
  return entries.find((entry) => entry.weekday === weekday && entry.routine_type === 'workout' && entry.workout_id)?.workout_id ?? null;
}

export function isWorkoutScheduledForDay(entries: ScheduledRoutineLike[], weekday: number, workoutId: string | undefined): boolean {
  return Boolean(workoutId && getScheduledWorkoutIdForDay(entries, weekday) === workoutId);
}
