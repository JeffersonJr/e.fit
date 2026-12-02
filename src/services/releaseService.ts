import { Capacitor } from '@capacitor/core';
import { supabase } from '@/lib/supabase';

export type AppPlatform = 'web' | 'ios' | 'android';

export interface AppRelease {
  platform: AppPlatform;
  latest_version: string;
  store_url: string | null;
}

const releaseRequests = new Map<AppPlatform, Promise<AppRelease | null>>();

export function getAppPlatform(): AppPlatform {
  const platform = Capacitor.getPlatform();
  return platform === 'ios' || platform === 'android' ? platform : 'web';
}

export function isVersionNewer(candidate: string, current: string): boolean {
  const parse = (version: string) => {
    const match = version.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/);
    return match ? match.slice(1, 4).map(Number) : null;
  };
  const next = parse(candidate);
  const installed = parse(current);
  if (!next || !installed) return false;
  for (let index = 0; index < 3; index += 1) {
    if (next[index] !== installed[index]) return next[index] > installed[index];
  }
  return false;
}

export function getLatestRelease(platform: AppPlatform): Promise<AppRelease | null> {
  if (!supabase) return Promise.resolve(null);
  const existing = releaseRequests.get(platform);
  if (existing) return existing;
  const request = (async () => {
    const { data, error } = await supabase
      .from('app_releases')
      .select('platform, latest_version, store_url')
      .eq('platform', platform)
      .maybeSingle();
    if (error) throw error;
    return (data as AppRelease | null) ?? null;
  })();
  releaseRequests.set(platform, request);
  void request.catch(() => releaseRequests.delete(platform));
  return request;
}
