import { INITIAL_DIET_SEED } from '@/data/onboardingSeed';
import { supabase } from '@/lib/supabase';
import type {
  Diet,
  DietMeal,
  IngredientUnit,
  IngredientVariant,
  MealIngredient,
} from '@/types';
import { createId, readLocalUserData, writeLocalUserData } from './localStore';

export interface SaveDietVariantInput {
  name: string;
  quantity: number;
  unit: IngredientUnit;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  is_default: boolean;
}

export interface SaveDietIngredientInput {
  category: string;
  variants: SaveDietVariantInput[];
}

export interface SaveDietMealInput {
  name: string;
  time: string;
  icon: string;
  notes: string | null;
  training_days_only?: boolean;
  ingredients: SaveDietIngredientInput[];
}

export interface SaveDietInput {
  id?: string;
  name: string;
  description: string | null;
  meals: SaveDietMealInput[];
}

export async function getActiveDiet(userId: string): Promise<Diet | null> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    return (
      store.diets.find((d) => d.is_active && d.user_id === userId) ??
      store.diets[0] ??
      null
    );
  }

  const { data, error } = await supabase
    .from('diets')
    .select(
      `
      *,
      diet_meals (
        *,
        meal_ingredients (
          *,
          ingredient_variants (*)
        )
      )
    `
    )
    .eq('user_id', userId)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data ? normalizeSupabaseDiet(data) : null;
}

export async function listDiets(userId: string): Promise<Diet[]> {
  if (!supabase) {
    return [...readLocalUserData(userId).diets]
      .filter((diet) => diet.user_id === userId)
      .sort((a, b) => Number(b.is_active) - Number(a.is_active) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }
  const { data, error } = await supabase
    .from('diets')
    .select(`*, diet_meals (*, meal_ingredients (*, ingredient_variants (*)))`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(normalizeSupabaseDiet);
}

export async function getDietById(userId: string, dietId: string): Promise<Diet | null> {
  if (!supabase) return readLocalUserData(userId).diets.find((diet) => diet.id === dietId && diet.user_id === userId) ?? null;
  const { data, error } = await supabase
    .from('diets')
    .select(`*, diet_meals (*, meal_ingredients (*, ingredient_variants (*)))`)
    .eq('user_id', userId)
    .eq('id', dietId)
    .maybeSingle();
  if (error) throw error;
  return data ? normalizeSupabaseDiet(data) : null;
}

export async function deleteDiet(userId: string, dietId: string): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, { ...store, diets: store.diets.filter((diet) => !(diet.id === dietId && diet.user_id === userId)) });
    return;
  }
  const { error } = await supabase.from('diets').delete().eq('user_id', userId).eq('id', dietId);
  if (error) throw error;
}

export async function saveDiet(
  userId: string,
  input: SaveDietInput
): Promise<Diet> {
  const now = new Date().toISOString();

  if (!supabase) {
    const store = readLocalUserData(userId);
    const dietId = input.id ?? createId();

    const meals: DietMeal[] = input.meals.map((m, mIndex) => {
      const mealId = createId();
      const ingredients: MealIngredient[] = m.ingredients.map((ing, ingIndex) => {
        const ingredientId = createId();
      const defaultVariantIndex = ing.variants.findIndex((v) => v.is_default);
      const variants: IngredientVariant[] = ing.variants.map((v, vIndex) => ({
          id: createId(),
          ingredient_id: ingredientId,
          name: v.name,
          quantity: v.quantity,
          unit: v.unit,
          calories: v.calories,
          protein_g: v.protein_g,
          carbs_g: v.carbs_g,
          fat_g: v.fat_g,
          is_default: defaultVariantIndex < 0 ? vIndex === 0 : vIndex === defaultVariantIndex,
          order_index: vIndex,
          created_at: now,
        }));
        return {
          id: ingredientId,
          meal_id: mealId,
          category: ing.category,
          order_index: ingIndex,
          variants,
          created_at: now,
        };
      });

      return {
        id: mealId,
        diet_id: dietId,
        name: m.name,
        time: m.time,
        icon: m.icon,
        notes: m.notes,
        training_days_only: Boolean(m.training_days_only),
        order_index: mIndex,
        ingredients,
        created_at: now,
      };
    });

    const existing = store.diets.find(
      (d) => d.id === dietId && d.user_id === userId
    );
    const saved: Diet = {
      id: dietId,
      user_id: userId,
      name: input.name,
      description: input.description,
      is_active: true,
      meals,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };

    const nextDiets = existing
      ? store.diets.map((d) => (d.id === dietId ? saved : { ...d, is_active: false }))
      : [saved, ...store.diets.map((d) => ({ ...d, is_active: false }))];

    writeLocalUserData(userId, { ...store, diets: nextDiets });
    return saved;
  }

  let dietId = input.id;

  if (dietId) {
    const { error: updErr } = await supabase
      .from('diets')
      .update({
        name: input.name,
        description: input.description,
        is_active: true,
      })
      .eq('id', dietId)
      .eq('user_id', userId);
    if (updErr) throw updErr;

    const { error: delMealsErr } = await supabase
      .from('diet_meals')
      .delete()
      .eq('diet_id', dietId);
    if (delMealsErr) throw delMealsErr;
  } else {
    const { data: dietRow, error: insErr } = await supabase
      .from('diets')
      .insert({
        user_id: userId,
        name: input.name,
        description: input.description,
        is_active: false,
      })
      .select('*')
      .single();
    if (insErr) throw insErr;
    dietId = dietRow.id as string;
  }

  for (let mIndex = 0; mIndex < input.meals.length; mIndex += 1) {
    const meal = input.meals[mIndex];
    const { data: mealRow, error: mealErr } = await supabase
      .from('diet_meals')
      .insert({
        diet_id: dietId,
        name: meal.name,
        time: meal.time,
        icon: meal.icon,
        notes: meal.notes,
        training_days_only: Boolean(meal.training_days_only),
        order_index: mIndex,
      })
      .select('*')
      .single();
    if (mealErr) throw mealErr;

    for (let iIndex = 0; iIndex < meal.ingredients.length; iIndex += 1) {
      const ing = meal.ingredients[iIndex];
      const { data: ingRow, error: ingErr } = await supabase
        .from('meal_ingredients')
        .insert({
          meal_id: mealRow.id,
          category: ing.category,
          order_index: iIndex,
        })
        .select('*')
        .single();
      if (ingErr) throw ingErr;

      if (ing.variants.length > 0) {
        const defaultVariantIndex = ing.variants.findIndex((v) => v.is_default);
        const { error: varErr } = await supabase
          .from('ingredient_variants')
          .insert(
            ing.variants.map((v, vIndex) => ({
              ingredient_id: ingRow.id,
              name: v.name,
              quantity: v.quantity,
              unit: v.unit,
              calories: v.calories,
              protein_g: v.protein_g,
              carbs_g: v.carbs_g,
              fat_g: v.fat_g,
              is_default: defaultVariantIndex < 0 ? vIndex === 0 : vIndex === defaultVariantIndex,
              order_index: vIndex,
            }))
          );
        if (varErr) throw varErr;
      }
    }
  }

  const { error: activateErr } = await supabase.from('diets').update({ is_active: true }).eq('id', dietId).eq('user_id', userId);
  if (activateErr) throw activateErr;
  const { error: deactivateErr } = await supabase.from('diets').update({ is_active: false }).eq('user_id', userId).neq('id', dietId);
  if (deactivateErr) throw deactivateErr;

  const reloaded = await getActiveDiet(userId);
  if (!reloaded) {
    throw new Error('Dieta salva, mas não foi possível recarregá-la.');
  }
  return reloaded;
}

export async function createInitialDiet(userId: string): Promise<Diet> {
  const existing = await getActiveDiet(userId);
  if (existing) return existing;

  return saveDiet(userId, {
    name: INITIAL_DIET_SEED.name,
    description: INITIAL_DIET_SEED.description,
    meals: INITIAL_DIET_SEED.meals,
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeSupabaseDiet(row: any): Diet {
  const rawMeals = Array.isArray(row.diet_meals) ? row.diet_meals : [];
  const meals: DietMeal[] = [...rawMeals]
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
    .map((m) => {
      const rawIngredients = Array.isArray(m.meal_ingredients)
        ? m.meal_ingredients
        : [];
      const ingredients: MealIngredient[] = [...rawIngredients]
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
        .map((ing) => {
          const rawVariants = Array.isArray(ing.ingredient_variants)
            ? ing.ingredient_variants
            : [];
          const variants: IngredientVariant[] = [...rawVariants]
            .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
            .map((v) => ({
              id: v.id,
              ingredient_id: v.ingredient_id,
              name: v.name,
              quantity: Number(v.quantity ?? 0),
              unit: v.unit ?? 'g',
              calories: Number(v.calories ?? 0),
              protein_g: Number(v.protein_g ?? 0),
              carbs_g: Number(v.carbs_g ?? 0),
              fat_g: Number(v.fat_g ?? 0),
              is_default: Boolean(v.is_default),
              order_index: v.order_index ?? 0,
              created_at: v.created_at,
            }));
          return {
            id: ing.id,
            meal_id: ing.meal_id,
            category: ing.category,
            order_index: ing.order_index ?? 0,
            variants,
            created_at: ing.created_at,
          };
        });

      return {
        id: m.id,
        diet_id: m.diet_id,
        name: m.name,
        time: m.time,
        icon: m.icon,
        notes: m.notes ?? null,
        training_days_only: Boolean(m.training_days_only),
        order_index: m.order_index ?? 0,
        ingredients,
        created_at: m.created_at,
      };
    });

  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    description: row.description ?? null,
    is_active: Boolean(row.is_active),
    meals,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
