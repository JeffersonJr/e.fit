import type { IngredientUnit } from '@/types';

export interface EquivalentFoodOption {
  name: string;
  quantity: number;
  unit: IngredientUnit;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export const FOOD_EQUIVALENTS_BY_CATEGORY: Record<string, EquivalentFoodOption[]> = {
  Carboidratos: [
    { name: 'Aveia', quantity: 50, unit: 'g', calories: 190, protein_g: 7, carbs_g: 33, fat_g: 3.5 },
    { name: 'Pão Integral', quantity: 2, unit: 'un', calories: 135, protein_g: 6, carbs_g: 24, fat_g: 1.5 },
    { name: 'Arroz Branco Cozido', quantity: 140, unit: 'g', calories: 180, protein_g: 3.5, carbs_g: 39, fat_g: 0.4 },
    { name: 'Batata-doce Cozida', quantity: 180, unit: 'g', calories: 160, protein_g: 2.5, carbs_g: 36, fat_g: 0.2 },
    { name: 'Tapioca', quantity: 60, unit: 'g', calories: 195, protein_g: 0, carbs_g: 48, fat_g: 0 },
  ],
  Proteínas: [
    { name: 'Ovos', quantity: 3, unit: 'un', calories: 215, protein_g: 18, carbs_g: 1.5, fat_g: 15 },
    { name: 'Whey Protein', quantity: 30, unit: 'g', calories: 120, protein_g: 24, carbs_g: 3, fat_g: 1.5 },
    { name: 'Peito de Frango Grelhado', quantity: 120, unit: 'g', calories: 190, protein_g: 36, carbs_g: 0, fat_g: 4 },
    { name: 'Patinho Moído', quantity: 120, unit: 'g', calories: 220, protein_g: 32, carbs_g: 0, fat_g: 9 },
    { name: 'Iogurte Grego Zero', quantity: 170, unit: 'g', calories: 95, protein_g: 15, carbs_g: 7, fat_g: 0.5 },
  ],
  Gorduras: [
    { name: 'Pasta de Amendoim', quantity: 1, unit: 'col', calories: 95, protein_g: 4, carbs_g: 3, fat_g: 8 },
    { name: 'Azeite de Oliva', quantity: 10, unit: 'ml', calories: 88, protein_g: 0, carbs_g: 0, fat_g: 10 },
    { name: 'Abacate', quantity: 80, unit: 'g', calories: 128, protein_g: 1.6, carbs_g: 6.8, fat_g: 11.7 },
    { name: 'Castanha-do-pará', quantity: 15, unit: 'g', calories: 98, protein_g: 2.1, carbs_g: 1.8, fat_g: 9.9 },
  ],
  Frutas: [
    { name: 'Banana Prata', quantity: 1, unit: 'un', calories: 89, protein_g: 1.1, carbs_g: 22.8, fat_g: 0.3 },
    { name: 'Maçã', quantity: 1, unit: 'un', calories: 75, protein_g: 0.4, carbs_g: 19, fat_g: 0.2 },
    { name: 'Morango', quantity: 150, unit: 'g', calories: 48, protein_g: 1, carbs_g: 11.5, fat_g: 0.4 },
  ],
};

export function findEquivalents(
  category: string,
  currentName: string,
  targetCalories: number
): EquivalentFoodOption[] {
  const pool =
    FOOD_EQUIVALENTS_BY_CATEGORY[category.replace(/\s*·\s*Fonte:.*$/i, '').trim()] ??
    Object.values(FOOD_EQUIVALENTS_BY_CATEGORY).flat();

  return pool
    .filter((item) => item.name.toLowerCase() !== currentName.trim().toLowerCase())
    .sort(
      (a, b) =>
        Math.abs(a.calories - targetCalories) -
        Math.abs(b.calories - targetCalories)
    )
    .slice(0, 3);
}
