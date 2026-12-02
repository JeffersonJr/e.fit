import { Capacitor } from '@capacitor/core';
import { supabase } from '@/lib/supabase';

export type ActivityAction = 'access' | 'shopping';

const pending = new Map<string, Promise<void>>();

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function currentPlatform(): 'web' | 'ios' | 'android' {
  const platform = Capacitor.getPlatform();
  return platform === 'ios' || platform === 'android' ? platform : 'web';
}

export async function recordAppActivity(action: ActivityAction, userId: string, route: string): Promise<void> {
  if (!supabase || !userId) return;
  const key = `efit-activity:${userId}:${action}:${todayKey()}`;
  if (localStorage.getItem(key)) return;
  const existing = pending.get(key);
  if (existing) return existing;

  const request = (async () => {
    const { error } = await supabase.rpc('record_app_activity', {
      p_action: action,
      p_route: route.slice(0, 300),
      p_platform: currentPlatform(),
    });
    if (error) throw error;
    localStorage.setItem(key, 'true');
  })();
  pending.set(key, request);
  try {
    await request;
  } finally {
    if (pending.get(key) === request) pending.delete(key);
  }
}
