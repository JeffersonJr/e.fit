import { supabase } from '@/lib/supabase';

export type StreakAction = 'workout' | 'diet' | 'rest';
export interface StreakSummary {
  currentStreak: number;
  bestStreak: number;
  lastActionDate: string | null;
  todayCounted: boolean;
  advanced: boolean;
}

const UPDATE_EVENT = 'efit:streak-update';
const CELEBRATION_EVENT = 'efit:streak-celebration';
const pendingActions = new Map<string, Promise<StreakSummary>>();
const celebrations = [
  'Você apareceu por você hoje. Continue assim!',
  'Consistência construída, um dia de cada vez!',
  'Mais um passo na direção do seu objetivo!',
  'Seu compromisso está ficando mais forte!',
  'Boa! O progresso também acontece na constância.',
];

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayDistance(first: string, second: string): number {
  const [fy, fm, fd] = first.split('-').map(Number);
  const [sy, sm, sd] = second.split('-').map(Number);
  return Math.round((Date.UTC(sy, sm - 1, sd) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function normalize(row: { current_streak?: number; best_streak?: number; last_action_date?: string | null } | null): StreakSummary {
  const lastActionDate = row?.last_action_date ?? null;
  const distance = lastActionDate ? dayDistance(lastActionDate, getLocalDateKey()) : Infinity;
  const todayCounted = distance === 0;
  return {
    currentStreak: distance <= 1 ? Number(row?.current_streak ?? 0) : 0,
    bestStreak: Number(row?.best_streak ?? 0),
    lastActionDate,
    todayCounted,
    advanced: false,
  };
}

function storageKey(userId: string) { return `efit-streak-v1:${userId}`; }

export async function getStreakSummary(userId: string): Promise<StreakSummary> {
  if (!userId) return normalize(null);
  if (!supabase) {
    try {
      const raw = localStorage.getItem(storageKey(userId));
      return normalize(raw ? JSON.parse(raw) : null);
    } catch { return normalize(null); }
  }
  const { data, error } = await supabase.from('user_streaks').select('current_streak,best_streak,last_action_date').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return normalize(data);
}

function publish(userId: string, summary: StreakSummary, message?: string) {
  window.dispatchEvent(new CustomEvent<{ userId: string; summary: StreakSummary }>(UPDATE_EVENT, { detail: { userId, summary } }));
  if (summary.advanced) {
    window.dispatchEvent(new CustomEvent(CELEBRATION_EVENT, {
      detail: { days: summary.currentStreak, message: message ?? celebrations[(summary.currentStreak - 1) % celebrations.length] },
    }));
  }
}

export async function recordStreakAction(userId: string, action: StreakAction): Promise<StreakSummary> {
  if (!userId) throw new Error('Entre na sua conta para registrar a ofensiva.');
  const date = getLocalDateKey();
  const key = `${userId}:${date}:${action}`;
  const pending = pendingActions.get(key);
  if (pending) return pending;

  const request = (async () => {
    let result: StreakSummary;
    if (supabase) {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const { data, error } = await supabase.rpc('record_streak_action', { p_action: action, p_local_date: date, p_timezone: timezone });
      if (error) throw error;
      const row = (data ?? {}) as { current_streak?: number; best_streak?: number; last_action_date?: string | null; advanced?: boolean };
      result = {
        currentStreak: Number(row.current_streak ?? 0),
        bestStreak: Number(row.best_streak ?? 0),
        lastActionDate: row.last_action_date ?? date,
        todayCounted: row.last_action_date === date,
        advanced: Boolean(row.advanced),
      };
    } else {
      const previous = await getStreakSummary(userId);
      const advanced = !previous.todayCounted;
      const currentStreak = advanced ? (previous.lastActionDate && dayDistance(previous.lastActionDate, date) === 1 ? previous.currentStreak + 1 : 1) : previous.currentStreak;
      result = { currentStreak, bestStreak: Math.max(previous.bestStreak, currentStreak), lastActionDate: advanced ? date : previous.lastActionDate ?? date, todayCounted: true, advanced };
      localStorage.setItem(storageKey(userId), JSON.stringify({ current_streak: result.currentStreak, best_streak: result.bestStreak, last_action_date: result.lastActionDate }));
      if (action === 'diet') {
        const dietKey = `efit-diet-days:${userId}`;
        let dates: string[] = [];
        try { dates = JSON.parse(localStorage.getItem(dietKey) ?? '[]') as string[]; } catch { /* limpa valor local inválido */ }
        localStorage.setItem(dietKey, JSON.stringify(Array.from(new Set([date, ...dates]))));
      }
    }
    publish(userId, result);
    return result;
  })();
  pendingActions.set(key, request);
  try { return await request; }
  finally { if (pendingActions.get(key) === request) pendingActions.delete(key); }
}

export function listenToStreakUpdates(listener: (userId: string, summary: StreakSummary) => void): () => void {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ userId: string; summary: StreakSummary }>).detail;
    listener(detail.userId, detail.summary);
  };
  window.addEventListener(UPDATE_EVENT, handler);
  return () => window.removeEventListener(UPDATE_EVENT, handler);
}

export function listenToStreakCelebrations(listener: (detail: { days: number; message: string }) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<{ days: number; message: string }>).detail);
  window.addEventListener(CELEBRATION_EVENT, handler);
  return () => window.removeEventListener(CELEBRATION_EVENT, handler);
}
