import { supabase } from '@/lib/supabase';

const HEARTBEAT_INTERVAL_MS = 90_000;
const pending = new Map<string, Promise<void>>();

export async function touchUserPresence(userId: string): Promise<void> {
  if (!supabase || !userId || document.visibilityState !== 'visible') return;
  const key = `efit-presence-last-ping:${userId}`;
  const now = Date.now();
  const previous = Number(localStorage.getItem(key)) || 0;
  if (now - previous < HEARTBEAT_INTERVAL_MS) return;
  const inFlight = pending.get(userId);
  if (inFlight) return inFlight;

  // Write the throttle synchronously so other tabs do not issue the same heartbeat.
  localStorage.setItem(key, String(now));
  const request = (async () => {
    const { error } = await supabase.rpc('touch_user_presence');
    if (error) {
      if (localStorage.getItem(key) === String(now)) {
        if (previous) localStorage.setItem(key, String(previous));
        else localStorage.removeItem(key);
      }
      throw error;
    }
  })();
  pending.set(userId, request);
  try {
    await request;
  } finally {
    if (pending.get(userId) === request) pending.delete(userId);
  }
}
