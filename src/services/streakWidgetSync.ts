import { Capacitor, registerPlugin } from '@capacitor/core';
import type { StreakSummary } from '@/services/streakService';

/** Payload stays platform-neutral so an iOS WidgetKit/App Group bridge can consume the same fields later. */
export interface StreakWidgetPayload extends StreakSummary {
  bestStreak: number;
  timezone: string;
  updatedAt: string;
}

interface NativeStreakWidget {
  sync(payload: { currentStreak: number; bestStreak: number; lastActionDate: string | null; todayCounted: boolean }): Promise<{ synced: boolean }>;
}

const AndroidStreakWidget = registerPlugin<NativeStreakWidget>('StreakWidget');

export async function syncStreakWidget(summary: StreakSummary) {
  const payload: StreakWidgetPayload = {
    ...summary,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    updatedAt: new Date().toISOString(),
  };
  try { localStorage.setItem('efit-streak-widget-payload-v1', JSON.stringify(payload)); } catch { /* widget sync remains best effort */ }
  if (Capacitor.getPlatform() !== 'android') return;
  await AndroidStreakWidget.sync({
    currentStreak: payload.currentStreak,
    bestStreak: payload.bestStreak,
    lastActionDate: payload.lastActionDate,
    todayCounted: payload.todayCounted,
  });
}
