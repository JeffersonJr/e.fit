import type { IngredientUnit } from '@/types';

export interface NutritionFood {
  name: string;
  basis: number;
  unit: IngredientUnit;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

// Reference values adapted from TACO/NEPA (per 100 g edible portion); estimates may vary by preparation.
export const NUTRITION_LIBRARY: NutritionFood[] = [
  { name: 'Arroz branco cozido', basis: 100, unit: 'g', calories: 128, protein_g: 2.5, carbs_g: 28.1, fat_g: 0.2 },
  { name: 'Arroz integral cozido', basis: 100, unit: 'g', calories: 124, protein_g: 2.6, carbs_g: 25.8, fat_g: 1 },
  { name: 'Aveia em flocos', basis: 100, unit: 'g', calories: 394, protein_g: 13.9, carbs_g: 66.6, fat_g: 8.5 },
  { name: 'Feijão carioca cozido', basis: 100, unit: 'g', calories: 76, protein_g: 4.8, carbs_g: 13.6, fat_g: 0.5 },
  { name: 'Peito de frango grelhado', basis: 100, unit: 'g', calories: 159, protein_g: 32, carbs_g: 0, fat_g: 2.5 },
  { name: 'Batata-doce cozida', basis: 100, unit: 'g', calories: 77, protein_g: 0.6, carbs_g: 18.4, fat_g: 0.1 },
  { name: 'Banana-prata', basis: 100, unit: 'g', calories: 98, protein_g: 1.3, carbs_g: 26, fat_g: 0.1 },
  { name: 'Maçã Fuji', basis: 100, unit: 'g', calories: 56, protein_g: 0.3, carbs_g: 15.2, fat_g: 0 },
  { name: 'Ovo cozido', basis: 100, unit: 'g', calories: 146, protein_g: 13.3, carbs_g: 0.6, fat_g: 9.5 },
  { name: 'Iogurte natural', basis: 100, unit: 'g', calories: 51, protein_g: 4.1, carbs_g: 1.9, fat_g: 3 },
  { name: 'Azeite de oliva', basis: 100, unit: 'ml', calories: 884, protein_g: 0, carbs_g: 0, fat_g: 100 },
  { name: 'Leite integral', basis: 100, unit: 'ml', calories: 61, protein_g: 3.2, carbs_g: 4.7, fat_g: 3.3 },
];

export function scaleNutrition(food: NutritionFood, quantity: number) {
  const factor = Math.max(0, quantity) / food.basis;
  return { calories: Math.round(food.calories * factor), protein_g: Math.round(food.protein_g * factor * 10) / 10, carbs_g: Math.round(food.carbs_g * factor * 10) / 10, fat_g: Math.round(food.fat_g * factor * 10) / 10 };
}
