import type {
  BodyMetric,
  Diet,
  Profile,
  WeeklyRoutine,
  Workout,
  WorkoutSession,
} from '@/types';

export interface LocalUserData {
  profile: Profile;
  workouts: Workout[];
  sessions: WorkoutSession[];
  weeklyRoutines: WeeklyRoutine[];
  diets: Diet[];
  bodyMetrics: BodyMetric[];
  shoppingInventory?: Record<string, number>;
  shoppingChecklist?: LocalShoppingChecklist;
}

export interface ShoppingChecklistItem {
  id: string;
  item_key: string;
  name: string;
  purchase_quantity: number;
  purchase_unit: string;
  package_count?: number | null;
  units_per_package?: number | null;
  unit_label?: string | null;
  diet_quantity?: number | null;
  raw_conversion_factor?: number | null;
  diet_unit?: string | null;
  conversion_note?: string | null;
  period_days: 7 | 30;
  checked: boolean;
}

export interface LocalShoppingChecklist {
  period_days: 7 | 30;
  items: ShoppingChecklistItem[];
}

const STORAGE_PREFIX = 'efit_data_v1_';
const LOCAL_USER_ID_KEY = 'efit_local_user_id';

export function getOrCreateLocalUserId(): string {
  const existing = localStorage.getItem(LOCAL_USER_ID_KEY);
  if (existing) return existing;
  const generated =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `local-${Date.now()}`;
  localStorage.setItem(LOCAL_USER_ID_KEY, generated);
  return generated;
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function readLocalUserData(userId: string): LocalUserData {
  const key = getStorageKey(userId);
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      return JSON.parse(raw) as LocalUserData;
    } catch {
      // fallback para estrutura limpa se storage estiver corrompido
    }
  }

  const now = new Date().toISOString();
  const initial: LocalUserData = {
    profile: {
      id: userId,
      name: 'Atleta e.fit',
      email: null,
      avatar_url: null,
      goal: null,
      level: null,
      sex: null,
      age_years: null,
      height_cm: null,
      weight_kg: null,
      activity_level: null,
      equipment: [],
      notification_preferences: {
        workout_reminders: false,
        rest_timer_sound: true,
      },
      onboarding_done: localStorage.getItem(`onboarding_done_${userId}`) === 'true',
      created_at: now,
      updated_at: now,
    },
    workouts: [],
    sessions: [],
    weeklyRoutines: [],
    diets: [],
    bodyMetrics: [],
  };
  writeLocalUserData(userId, initial);
  return initial;
}

export function writeLocalUserData(userId: string, data: LocalUserData): void {
  localStorage.setItem(getStorageKey(userId), JSON.stringify(data));
}

export function readShoppingInventory(userId: string): Record<string, number> {
  return readLocalUserData(userId).shoppingInventory ?? {};
}

export function saveShoppingInventoryAmount(
  userId: string,
  itemKey: string,
  quantity: number
): void {
  const store = readLocalUserData(userId);
  writeLocalUserData(userId, {
    ...store,
    shoppingInventory: {
      ...(store.shoppingInventory ?? {}),
      [itemKey]: Math.max(0, Number.isFinite(quantity) ? quantity : 0),
    },
  });
}

export function readLocalShoppingChecklist(userId: string): LocalShoppingChecklist {
  return readLocalUserData(userId).shoppingChecklist ?? { period_days: 7, items: [] };
}

export function writeLocalShoppingChecklist(
  userId: string,
  checklist: LocalShoppingChecklist
): void {
  const store = readLocalUserData(userId);
  writeLocalUserData(userId, { ...store, shoppingChecklist: checklist });
}
