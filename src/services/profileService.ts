import { supabase } from '@/lib/supabase';
import type { DailyActivityLevel, Profile, ProfileSex, TrainingLevel } from '@/types';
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

export interface OnboardingProfileDetails {
  name: string;
  age_years: number;
  height_cm: number;
  weight_kg: number;
  sex: ProfileSex;
  activity_level: DailyActivityLevel;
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
  level: TrainingLevel,
  details?: OnboardingProfileDetails
): Promise<Profile> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const updated: Profile = {
      ...store.profile,
      ...(details ?? {}),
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
        ...(details ?? {}),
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

export async function updateProfileSex(
  userId: string,
  sex: ProfileSex | null
): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, {
      ...store,
      profile: { ...store.profile, sex, updated_at: new Date().toISOString() },
    });
    return;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ sex })
    .eq('id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Perfil não encontrado ou sem permissão para atualizar.');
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
