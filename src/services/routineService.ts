import { supabase } from '@/lib/supabase';
import type { RoutineType, WeeklyRoutine } from '@/types';
import { createId, readLocalUserData, writeLocalUserData } from './localStore';

export interface RoutineEntryInput {
  weekday: number; // 0 = Segunda .. 6 = Domingo
  routine_type: RoutineType;
  workout_id: string | null;
  label: string | null;
  order_index: number;
}

export const WEEKDAY_NAMES = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const;

export function getTodayWeekdayIndex(): number {
  const jsDay = new Date().getDay(); // 0=Domingo, 1=Segunda .. 6=Sábado
  return jsDay === 0 ? 6 : jsDay - 1;
}

function buildDefaultRoutine(userId: string): WeeklyRoutine[] {
  const now = new Date().toISOString();
  return WEEKDAY_NAMES.map((_, weekday) => ({
    id: createId(),
    user_id: userId,
    weekday,
    routine_type: 'rest',
    workout_id: null,
    label: null,
    order_index: 0,
    created_at: now,
    updated_at: now,
  }));
}

export async function getWeeklyRoutine(userId: string): Promise<WeeklyRoutine[]> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    if (store.weeklyRoutines.length === 0) {
      return buildDefaultRoutine(userId);
    }
    return [...store.weeklyRoutines].sort(
      (a, b) => a.weekday - b.weekday || a.order_index - b.order_index
    );
  }

  const { data, error } = await supabase
    .from('weekly_routines')
    .select('*')
    .eq('user_id', userId)
    .order('weekday', { ascending: true })
    .order('order_index', { ascending: true });

  if (error) throw error;
  if (!data || data.length === 0) {
    return buildDefaultRoutine(userId);
  }
  return data as WeeklyRoutine[];
}

export async function saveWeeklyRoutine(
  userId: string,
  entries: RoutineEntryInput[]
): Promise<WeeklyRoutine[]> {
  const now = new Date().toISOString();

  if (!supabase) {
    const store = readLocalUserData(userId);
    const saved: WeeklyRoutine[] = entries.map((e) => ({
      id: createId(),
      user_id: userId,
      weekday: e.weekday,
      routine_type: e.routine_type,
      workout_id: e.routine_type === 'workout' ? e.workout_id : null,
      label: e.label,
      order_index: e.order_index,
      created_at: now,
      updated_at: now,
    }));
    writeLocalUserData(userId, {
      ...store,
      weeklyRoutines: saved,
    });
    return saved;
  }

  const { error: deleteErr } = await supabase
    .from('weekly_routines')
    .delete()
    .eq('user_id', userId);

  if (deleteErr) throw deleteErr;

  if (entries.length === 0) return [];

  const payload = entries.map((e) => ({
    user_id: userId,
    weekday: e.weekday,
    routine_type: e.routine_type,
    workout_id: e.routine_type === 'workout' ? e.workout_id : null,
    label: e.label,
    order_index: e.order_index,
  }));

  const { data, error: insertErr } = await supabase
    .from('weekly_routines')
    .insert(payload)
    .select('*');

  if (insertErr) throw insertErr;
  return (data ?? []) as WeeklyRoutine[];
}
