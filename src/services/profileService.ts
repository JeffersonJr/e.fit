import { supabase } from '@/lib/supabase';
import type { Profile, TrainingLevel } from '@/types';
import { readLocalUserData, writeLocalUserData } from './localStore';

export function getOnboardingStorageKey(userId: string): string {
  return `onboarding_done_${userId}`;
}

export function isOnboardingMarkedLocally(userId: string): boolean {
  return localStorage.getItem(getOnboardingStorageKey(userId)) === 'true';
}

export function markOnboardingLocally(userId: string): void {
  localStorage.setItem(getOnboardingStorageKey(userId), 'true');
}

export async function getProfile(userId: string): Promise<Profile | null> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    return store.profile;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return (data as Profile | null) ?? null;
}

export async function updateProfileLevel(
  userId: string,
  level: TrainingLevel
): Promise<Profile> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const updated: Profile = {
      ...store.profile,
      level,
      onboarding_done: true,
      updated_at: new Date().toISOString(),
    };
    writeLocalUserData(userId, { ...store, profile: updated });
    return updated;
  }

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        level,
        onboarding_done: true,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function syncOnboardingCompletion(
  userId: string,
  level: TrainingLevel | null
): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const updated = {
      ...store.profile,
      onboarding_done: true,
      ...(level ? { level } : {}),
      updated_at: new Date().toISOString(),
    };
    writeLocalUserData(userId, { ...store, profile: updated });
    markOnboardingLocally(userId);
    return;
  }

  const { error } = await supabase
    .from('profiles')
    .upsert(
      { id: userId, onboarding_done: true, ...(level ? { level } : {}) },
      { onConflict: 'id' }
    );
  if (error) throw error;
}
