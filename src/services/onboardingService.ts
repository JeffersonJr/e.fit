import type { AccountType, TrainingLevel } from '@/types';
import { createInitialDiet } from './dietService';
import {
  getProfile,
  isOnboardingMarkedLocally,
  markOnboardingLocally,
  updateProfileLevel,
  type OnboardingProfileDetails,
} from './profileService';
import { createInitialWorkout } from './workoutService';

export interface CompleteOnboardingResult {
  profileUpdated: boolean;
  workoutCreated: boolean;
  dietCreated: boolean;
  warnings: string[];
}

/**
 * Conclui o onboarding do usuário:
 * 1. Atualiza o nível (`beginner` | `intermediate` | `advanced`) no perfil
 * 2. Grava `onboarding_done_{userId}` = "true" no localStorage
 * 3. Tenta criar o treino inicial "Treino Exemplo - Full Body" e a dieta inicial "Dieta Exemplo"
 *    (mesmo que uma das criações iniciais falhe, não bloqueia o redirecionamento para `/`)
 */
export async function completeOnboarding(
  userId: string,
  level: TrainingLevel,
  details: OnboardingProfileDetails,
  accountType: AccountType = 'user'
): Promise<CompleteOnboardingResult> {
  const warnings: string[] = [];
  const profile = await getProfile(userId);
  const isFirstOnboarding = !(
    profile?.onboarding_done || profile?.level || isOnboardingMarkedLocally(userId)
  );

  let workoutCreated = false;
  let dietCreated = false;

  if (isFirstOnboarding) {
    try {
      const workout = await createInitialWorkout(userId);
      workoutCreated = Boolean(workout);
    } catch (err) {
      console.warn('[e.fit] Falha ao criar treino inicial no onboarding:', err);
      warnings.push('Não foi possível criar o treino de exemplo agora.');
    }

    try {
      await createInitialDiet(userId);
      dietCreated = true;
    } catch (err) {
      console.warn('[e.fit] Falha ao criar dieta inicial no onboarding:', err);
      warnings.push('Não foi possível criar a dieta de exemplo agora.');
    }
  }

  await updateProfileLevel(userId, level, details, accountType);
  markOnboardingLocally(userId);

  return {
    profileUpdated: true,
    workoutCreated,
    dietCreated,
    warnings,
  };
}
