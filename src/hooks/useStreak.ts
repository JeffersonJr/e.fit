import { useCallback, useEffect, useState } from 'react';
import { getStreakSummary, listenToStreakUpdates, type StreakSummary } from '@/services/streakService';
import { syncStreakWidget } from '@/services/streakWidgetSync';

const EMPTY: StreakSummary = { currentStreak: 0, bestStreak: 0, lastActionDate: null, todayCounted: false, advanced: false };

export function useStreak(userId: string | null) {
  const [streak, setStreak] = useState(EMPTY);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!userId) { setStreak(EMPTY); setLoading(false); return; }
    setLoading(true);
    setError(null);
    try { setStreak(await getStreakSummary(userId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a ofensiva.'); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => listenToStreakUpdates((eventUserId, summary) => {
    if (eventUserId === userId) setStreak(summary);
  }), [userId]);
  useEffect(() => {
    if (!userId) { void syncStreakWidget(EMPTY).catch(() => undefined); return; }
    if (!loading && !error) void syncStreakWidget(streak).catch(() => undefined);
  }, [userId, loading, error, streak]);
  return { streak, loading, error, refresh };
}
