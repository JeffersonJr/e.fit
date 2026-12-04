import type { IngredientUnit } from '@/types';

export interface NutritionFood {
  name: string;
  aliases?: string[];
  /** Reference quantity represented by the listed nutrition values. */
  basis: number;
  unit: IngredientUnit;
  /** Needed only when converting a food measured by volume to a weight basis. */
  densityGPerMl?: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

// Reference values per 100 g/ml, chiefly TACO (NEPA/UNICAMP) and TBCA (USP).
// Aliases are deliberately specific: brand-dependent/ambiguous foods stay manual.
export const NUTRITION_LIBRARY: NutritionFood[] = [
  { name: 'Arroz branco cozido', aliases: ['arroz cozido', 'arroz branco'], basis: 100, unit: 'g', calories: 128, protein_g: 2.5, carbs_g: 28.1, fat_g: 0.2 },
  { name: 'Arroz integral cozido', aliases: ['arroz integral'], basis: 100, unit: 'g', calories: 124, protein_g: 2.6, carbs_g: 25.8, fat_g: 1 },
  { name: 'Aveia em flocos', aliases: ['aveia', 'aveia em flocos finos', 'farelo de aveia'], basis: 100, unit: 'g', calories: 394, protein_g: 13.9, carbs_g: 66.6, fat_g: 8.5 },
  { name: 'Feijão carioca cozido', aliases: ['feijao carioca', 'feijao cozido', 'feijao carioquinha'], basis: 100, unit: 'g', calories: 76, protein_g: 4.8, carbs_g: 13.6, fat_g: 0.5 },
  { name: 'Feijão preto cozido', aliases: ['feijao preto'], basis: 100, unit: 'g', calories: 77, protein_g: 4.5, carbs_g: 14, fat_g: 0.5 },
  { name: 'Peito de frango grelhado', aliases: ['frango grelhado', 'peito de frango grelhado sem pele'], basis: 100, unit: 'g', calories: 159, protein_g: 32, carbs_g: 0, fat_g: 2.5 },
  { name: 'Peito de frango cozido', aliases: ['frango cozido', 'peito de frango cozido sem pele'], basis: 100, unit: 'g', calories: 163, protein_g: 31.5, carbs_g: 0, fat_g: 3.2 },
  { name: 'Peito de frango cru', aliases: ['frango cru', 'peito de frango sem pele cru'], basis: 100, unit: 'g', calories: 119, protein_g: 21.5, carbs_g: 0, fat_g: 3 },
  { name: 'Patinho grelhado', aliases: ['patinho grelhado sem oleo'], basis: 100, unit: 'g', calories: 219, protein_g: 35.9, carbs_g: 0, fat_g: 7.3 },
  { name: 'Patinho cru', aliases: ['patinho moido cru', 'patinho sem gordura cru'], basis: 100, unit: 'g', calories: 133, protein_g: 21.7, carbs_g: 0, fat_g: 4.5 },
  { name: 'Tilápia grelhada', aliases: ['tilapia grelhada', 'saint peter grelhado', 'st peter grelhado'], basis: 100, unit: 'g', calories: 90, protein_g: 18.5, carbs_g: 0, fat_g: 1.73 },
  { name: 'Tilápia crua', aliases: ['tilapia crua', 'saint peter cru', 'st peter cru'], basis: 100, unit: 'g', calories: 93, protein_g: 18.1, carbs_g: 0, fat_g: 2.3 },
  { name: 'Atum em conserva em óleo', aliases: ['atum enlatado em oleo', 'atum em lata em oleo'], basis: 100, unit: 'g', calories: 166, protein_g: 26.2, carbs_g: 0, fat_g: 6 },
  { name: 'Atum fresco cru', aliases: ['atum cru'], basis: 100, unit: 'g', calories: 118, protein_g: 25.7, carbs_g: 0, fat_g: 0.9 },
  { name: 'Macarrão cozido', aliases: ['macarrao cozido', 'massa cozida'], basis: 100, unit: 'g', calories: 157, protein_g: 5.8, carbs_g: 30.9, fat_g: 0.9 },
  { name: 'Mandioca cozida', aliases: ['aipim cozido', 'macaxeira cozida', 'mandioca'], basis: 100, unit: 'g', calories: 120, protein_g: 0.6, carbs_g: 29.8, fat_g: 0.2 },
  { name: 'Batata-doce cozida', aliases: ['batata doce cozida', 'batata-doce', 'batata doce'], basis: 100, unit: 'g', calories: 77, protein_g: 0.6, carbs_g: 18.4, fat_g: 0.1 },
  { name: 'Batata inglesa cozida', aliases: ['batata cozida', 'batata inglesa'], basis: 100, unit: 'g', calories: 52, protein_g: 1.2, carbs_g: 11.9, fat_g: 0 },
  { name: 'Brócolis cozido', aliases: ['brocolis cozido', 'brocolis'], basis: 100, unit: 'g', calories: 25, protein_g: 2.1, carbs_g: 4.4, fat_g: 0.5 },
  { name: 'Pão francês', aliases: ['pao frances', 'pao de sal', 'cacetinho'], basis: 100, unit: 'g', calories: 300, protein_g: 8, carbs_g: 58.6, fat_g: 3.1 },
  { name: 'Queijo ricota', aliases: ['ricota'], basis: 100, unit: 'g', calories: 140, protein_g: 12.6, carbs_g: 3.8, fat_g: 8.1 },
  { name: 'Requeijão cremoso', aliases: ['requeijao', 'requeijao cremoso'], basis: 100, unit: 'g', calories: 257, protein_g: 9.6, carbs_g: 2.4, fat_g: 23.4 },
  { name: 'Queijo muçarela', aliases: ['queijo mussarela', 'mussarela', 'mucarela'], basis: 100, unit: 'g', calories: 330, protein_g: 22.6, carbs_g: 3, fat_g: 25.2 },
  { name: 'Banana-prata', aliases: ['banana prata', 'banana prata crua'], basis: 100, unit: 'g', calories: 98, protein_g: 1.3, carbs_g: 26, fat_g: 0.1 },
  { name: 'Maçã Fuji', aliases: ['maca fuji', 'maca fuji com casca'], basis: 100, unit: 'g', calories: 56, protein_g: 0.3, carbs_g: 15.2, fat_g: 0 },
  { name: 'Ovo cozido', aliases: ['ovo cozido', 'ovo inteiro cozido'], basis: 100, unit: 'g', calories: 146, protein_g: 13.3, carbs_g: 0.6, fat_g: 9.5 },
  { name: 'Ovo mexido sem óleo', aliases: ['ovo mexido sem oleo', 'ovo mexido sem gordura'], basis: 100, unit: 'g', calories: 146, protein_g: 12.2, carbs_g: 2.3, fat_g: 9.77 },
  { name: 'Iogurte natural', aliases: ['iogurte natural integral', 'iogurte natural integral sem acucar'], basis: 100, unit: 'g', calories: 51, protein_g: 4.1, carbs_g: 1.9, fat_g: 3 },
  { name: 'Leite integral', aliases: ['leite integral UHT', 'leite integral de vaca'], basis: 100, unit: 'ml', calories: 61, protein_g: 3.2, carbs_g: 4.7, fat_g: 3.3 },
  { name: 'Mel', aliases: ['mel de abelha'], basis: 100, unit: 'g', calories: 309, protein_g: 0, carbs_g: 84, fat_g: 0.1 },
  { name: 'Leite condensado', aliases: ['leite condensado tradicional'], basis: 100, unit: 'g', calories: 313, protein_g: 7.7, carbs_g: 57, fat_g: 6.7 },
  { name: 'Doce de leite', aliases: ['doce de leite tradicional'], basis: 100, unit: 'g', calories: 306, protein_g: 5.5, carbs_g: 59.5, fat_g: 6 },
  { name: 'Azeite de oliva', aliases: ['azeite', 'azeite de oliva extra virgem'], basis: 100, unit: 'g', densityGPerMl: 0.91, calories: 884, protein_g: 0, carbs_g: 0, fat_g: 100 },
];

export function normalizeFoodName(value: string): string {
  return value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

/** Exact normalized name/alias matching avoids guessing brand-specific foods. */
export function matchNutritionFood(name: string, unit?: IngredientUnit): NutritionFood | undefined {
  const normalized = normalizeFoodName(name);
  if (!normalized) return undefined;
  const food = NUTRITION_LIBRARY.find((entry) => [entry.name, ...(entry.aliases ?? [])].some((candidate) => normalizeFoodName(candidate) === normalized));
  if (!food) return undefined;
  if (unit === 'g' && food.unit !== 'g') return undefined;
  if (unit === 'ml' && food.unit !== 'ml' && !food.densityGPerMl) return undefined;
  if (unit === 'un' || unit === 'col') return undefined;
  return food;
}

export function scaleNutrition(food: NutritionFood, quantity: number, unit: IngredientUnit = food.unit) {
  const safeQuantity = Math.max(0, Number.isFinite(quantity) ? quantity : 0);
  let referenceQuantity: number;
  if (unit === food.unit) referenceQuantity = safeQuantity;
  else if (unit === 'ml' && food.unit === 'g' && food.densityGPerMl) referenceQuantity = safeQuantity * food.densityGPerMl;
  else return { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  const factor = referenceQuantity / food.basis;
  return {
    calories: Math.round(food.calories * factor),
    protein_g: Math.round(food.protein_g * factor * 10) / 10,
    carbs_g: Math.round(food.carbs_g * factor * 10) / 10,
    fat_g: Math.round(food.fat_g * factor * 10) / 10,
  };
}
