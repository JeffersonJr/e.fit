import { supabase } from '@/lib/supabase';
import type { DailyActivityLevel, AccountType, Profile, ProfileSex, TrainingGoal, TrainingLevel } from '@/types';
import { readLocalUserData, writeLocalUserData } from './localStore';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function assertCurrentSupabaseUser(userId: string): Promise<void> {
  if (!UUID_PATTERN.test(userId)) {
    throw new Error('ID de usuário inválido. Atualize a sessão e tente novamente.');
  }
  if (!supabase) return;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session?.user || data.session.user.id !== userId) {
    throw new Error('A sessão mudou ou expirou. Entre novamente para carregar seu perfil.');
  }
}

function throwProfileRequestError(error: { code?: string; message?: string }): never {
  if (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column .* does not exist|could not find .* column/i.test(error.message ?? '')
  ) {
    throw new Error(
      'O schema de profiles no Supabase está desatualizado. Aplique as migrations pendentes do projeto, incluindo a normalização de profiles.id e os campos de onboarding, e tente novamente.'
    );
  }
  throw error;
}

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

  await assertCurrentSupabaseUser(userId);

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throwProfileRequestError(error);
  return (data as Profile | null) ?? null;
}

export async function updateProfileLevel(
  userId: string,
  level: TrainingLevel,
  details?: OnboardingProfileDetails,
  accountType: AccountType = 'user'
): Promise<Profile> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const updated: Profile = {
      ...store.profile,
      ...(details ?? {}),
      account_type: accountType,
      level,
      onboarding_done: true,
      updated_at: new Date().toISOString(),
    };
    writeLocalUserData(userId, { ...store, profile: updated });
    return updated;
  }

  await assertCurrentSupabaseUser(userId);

  const { data, error } = await supabase.rpc('complete_user_onboarding', {
    p_account_type: accountType,
    p_level: level,
    p_name: details?.name ?? '',
    p_age_years: details?.age_years ?? null,
    p_height_cm: details?.height_cm ?? null,
    p_weight_kg: details?.weight_kg ?? null,
    p_sex: details?.sex ?? null,
    p_activity_level: details?.activity_level ?? null,
  });

  if (error) throwProfileRequestError(error);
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

  await assertCurrentSupabaseUser(userId);

  const { data, error } = await supabase
    .from('profiles')
    .update({ sex })
    .eq('id', userId)
    .select('id')
    .maybeSingle();
  if (error) throwProfileRequestError(error);
  if (!data) throw new Error('Perfil não encontrado ou sem permissão para atualizar.');
}

export async function updateProfileGoal(userId: string, goal: TrainingGoal | null): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, { ...store, profile: { ...store.profile, goal, updated_at: new Date().toISOString() } });
    return;
  }
  await assertCurrentSupabaseUser(userId);
  const { data, error } = await supabase.from('profiles').upsert({ id: userId, goal }, { onConflict: 'id' }).select('id').maybeSingle();
  if (error) throwProfileRequestError(error);
  if (!data) throw new Error('Não foi possível atualizar seu objetivo. Confira sua sessão e tente novamente.');
}

export async function updateProfileWaterGoal(userId: string, waterGoalMl: number): Promise<void> {
  if (!Number.isInteger(waterGoalMl) || waterGoalMl < 250 || waterGoalMl > 10000) {
    throw new Error('A meta de água deve ficar entre 250 ml e 10.000 ml.');
  }
  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, { ...store, profile: { ...store.profile, water_goal_ml: waterGoalMl, updated_at: new Date().toISOString() } });
    return;
  }
  await assertCurrentSupabaseUser(userId);
  const { data, error } = await supabase.from('profiles').update({ water_goal_ml: waterGoalMl }).eq('id', userId).select('id').maybeSingle();
  if (error) throwProfileRequestError(error);
  if (!data) throw new Error('Não foi possível atualizar sua meta de água. Confira seu perfil e tente novamente.');
}

export async function updateProfileName(userId: string, rawName: string): Promise<Profile> {
  const name = rawName.trim();
  if (!name || name.length > 80) {
    throw new Error('Informe um nome com até 80 caracteres.');
  }

  if (!supabase) {
    const store = readLocalUserData(userId);
    const updated: Profile = {
      ...store.profile,
      name,
      updated_at: new Date().toISOString(),
    };
    writeLocalUserData(userId, { ...store, profile: updated });
    return updated;
  }

  await assertCurrentSupabaseUser(userId);
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: userId, name }, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) throwProfileRequestError(error);
  return data as Profile;
}

export async function updateProfileAvatar(userId: string, file: File): Promise<string> {
  const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!acceptedTypes.includes(file.type)) throw new Error('Use uma imagem JPG, PNG ou WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 5 MB.');
  if (!supabase) {
    const store = readLocalUserData(userId);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Não foi possível ler a imagem.'));
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      reader.readAsDataURL(file);
    });
    writeLocalUserData(userId, { ...store, profile: { ...store.profile, avatar_url: dataUrl, updated_at: new Date().toISOString() } });
    return dataUrl;
  }

  await assertCurrentSupabaseUser(userId);
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
  const objectPath = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('avatars').upload(objectPath, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const publicUrl = supabase.storage.from('avatars').getPublicUrl(objectPath).data.publicUrl;
  const { data, error } = await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', userId).select('id').maybeSingle();
  if (error || !data) {
    await supabase.storage.from('avatars').remove([objectPath]);
    if (error) throwProfileRequestError(error);
    throw new Error('Perfil não encontrado ou sem permissão para atualizar a foto.');
  }
  return publicUrl;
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

  await assertCurrentSupabaseUser(userId);

  const { error } = await supabase
    .from('profiles')
    .upsert(
      { id: userId, onboarding_done: true, ...(level ? { level } : {}) },
      { onConflict: 'id' }
    );
  if (error) throwProfileRequestError(error);
}
