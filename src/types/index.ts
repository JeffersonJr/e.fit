export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';

export type TrainingGoal =
  | 'hypertrophy'
  | 'strength'
  | 'endurance'
  | 'fat_loss'
  | 'general_fitness';

export type ProfileSex = 'male' | 'female';
export type DailyActivityLevel = 'light' | 'moderate' | 'heavy';
export type AccountType = 'user' | 'personal' | 'student';

export type SetType = 'warmup' | 'feeder' | 'work' | 'top';

export type WorkoutSource = 'custom' | 'template' | 'ai';

export type WorkoutSessionStatus = 'active' | 'paused' | 'completed' | 'cancelled';

export type RoutineType = 'rest' | 'workout' | 'cardio' | 'mobility' | 'assessment';

export type IngredientUnit = 'g' | 'ml' | 'un' | 'col';

export interface NotificationPreferences {
  workout_reminders: boolean;
  rest_timer_sound: boolean;
}

export interface Profile {
  id: string;
  account_type?: AccountType;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
  goal: TrainingGoal | null;
  level: TrainingLevel | null;
  sex: ProfileSex | null;
  age_years: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: DailyActivityLevel | null;
  water_goal_ml?: number | null;
  region_city?: string | null;
  training_focus?: string[];
  social_visibility?: boolean;
  equipment: string[];
  notification_preferences: NotificationPreferences;
  onboarding_done: boolean;
  created_at: string;
  updated_at: string;
}

export interface Exercise {
  id: string;
  user_id: string | null;
  name: string;
  muscle_group: string;
  description: string | null;
  instructions: string | null;
  image_url: string | null;
  equipment: string | null;
  is_custom: boolean;
  created_at: string;
}

export interface WorkoutSet {
  id: string;
  workout_exercise_id: string;
  order_index: number;
  set_type: SetType;
  target_reps: number;
  target_reps_min?: number | null;
  target_reps_max?: number | null;
  target_weight_kg: number;
  rest_seconds: number;
  rpe_target: number | null;
  rir_target?: number | null;
  tempo_under_tension?: string | null;
  notes: string | null;
  created_at?: string;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string | null;
  exercise_name: string;
  muscle_group: string;
  order_index: number;
  notes: string | null;
  image_url?: string | null;
  illustration_alt_text?: string | null;
  sets: WorkoutSet[];
  created_at?: string;
}

export interface Workout {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  estimated_duration_min: number;
  source: WorkoutSource;
  tags: string[];
  gym_id?: string | null;
  gym_name?: string | null;
  gym_instagram_handle?: string | null;
  is_archived: boolean;
  exercises: WorkoutExercise[];
  created_at: string;
  updated_at: string;
}

export interface SessionSet {
  id: string;
  session_id: string;
  workout_set_id: string | null;
  workout_exercise_id: string | null;
  exercise_name: string;
  muscle_group: string;
  set_type: SetType;
  order_index: number;
  actual_reps: number;
  target_reps_target?: number | null;
  target_reps_min?: number | null;
  target_reps_max?: number | null;
  actual_weight_kg: number;
  completed: boolean;
  rest_seconds: number;
  notes: string | null;
  created_at?: string;
}

export interface WorkoutSession {
  id: string;
  user_id: string;
  workout_id: string | null;
  workout_name: string;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number;
  status: WorkoutSessionStatus;
  total_volume_kg: number;
  rpe_overall: number | null;
  notes: string | null;
  sets: SessionSet[];
  created_at?: string;
}

export interface WeeklyRoutine {
  id: string;
  user_id: string;
  weekday: number; // 0 = Segunda .. 6 = Domingo
  routine_type: RoutineType;
  workout_id: string | null;
  label: string | null;
  order_index: number;
  created_at?: string;
  updated_at?: string;
}

export interface IngredientVariant {
  id: string;
  ingredient_id: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  is_default: boolean;
  order_index: number;
  created_at?: string;
}

export interface MealIngredient {
  id: string;
  meal_id: string;
  category: string;
  order_index: number;
  variants: IngredientVariant[];
  created_at?: string;
}

export interface DietMeal {
  id: string;
  diet_id: string;
  name: string;
  time: string;
  icon: string;
  notes: string | null;
  training_days_only?: boolean;
  order_index: number;
  ingredients: MealIngredient[];
  created_at?: string;
}

export interface Diet {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  meals: DietMeal[];
  created_at: string;
  updated_at: string;
}

export interface BodyMetric {
  id: string;
  user_id: string;
  date: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  abdomen_cm: number | null;
  waist_cm?: number | null;
  chest_cm: number | null;
  shoulders_cm: number | null;
  hip_cm: number | null;
  neck_cm: number | null;
  biceps_right_cm: number | null;
  biceps_left_cm: number | null;
  forearm_right_cm: number | null;
  forearm_left_cm: number | null;
  thigh_right_cm: number | null;
  thigh_left_cm: number | null;
  calf_right_cm: number | null;
  calf_left_cm: number | null;
  notes: string | null;
  photo_url: string | null;
  created_at: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
