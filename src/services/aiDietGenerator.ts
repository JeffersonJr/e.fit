import { NUTRITION_LIBRARY, scaleNutrition } from '@/data/nutritionLibrary';
import type { SaveDietInput, SaveDietMealInput } from '@/services/dietService';
import type { IngredientUnit, ProfileSex, TrainingLevel } from '@/types';

export type DietGoal = 'fat_loss' | 'maintain' | 'muscle_gain' | 'recomposition';
export type DietRoutine = 'sedentary' | 'light' | 'moderate' | 'high';

export interface DietTriage {
  goal: DietGoal;
  weightKg: number | null;
  heightCm: number | null;
  ageYears: number | null;
  sex: ProfileSex | null;
  routine: DietRoutine;
  mealsPerDay: number;
  trainingDaysPerWeek: number;
  restrictions: string[];
  allergies: string;
  intolerances: string;
  preferences: string;
  avoidFoods: string;
}

export interface CombinedTrainingTriage {
  goal: 'hypertrophy' | 'strength' | 'endurance' | 'fat_loss' | 'beginner_basics';
  focus: 'Peito' | 'Costas' | 'Ombros' | 'Braços' | 'Quadríceps' | 'Posterior' | 'Glúteos' | 'Full Body';
  secondaryFocus: 'Peito' | 'Costas' | 'Ombros' | 'Braços' | 'Quadríceps' | 'Posterior' | 'Glúteos' | 'Full Body';
  level: TrainingLevel;
  scheduleMode: 'single' | 'weekly';
  daysPerWeek: number;
  durationMin: 30 | 45 | 60 | 75;
  equipment: string[];
  restrictions: string[];
}

export interface GeneratedAiDiet {
  diet: SaveDietInput;
  estimatedDailyCalories: number | null;
  estimatedDailyProtein: number | null;
  notes: string[];
}

type FoodName = (typeof NUTRITION_LIBRARY)[number]['name'];
interface FoodLine { food: FoodName; quantity: number; category: string; unit?: IngredientUnit }
interface MealRecipe { label: string; time: string; options: [FoodLine[], FoodLine[]]; trainingOnly?: boolean }

const RECIPE_TEMPLATES: MealRecipe[] = [
  { label: 'Café da manhã', time: '07:00', options: [
    [{ food: 'Aveia em flocos', quantity: 40, category: 'Carboidratos' }, { food: 'Banana-prata', quantity: 80, category: 'Frutas' }, { food: 'Iogurte natural', quantity: 120, category: 'Proteínas e laticínios' }],
    [{ food: 'Ovo cozido', quantity: 100, category: 'Proteínas' }, { food: 'Aveia em flocos', quantity: 30, category: 'Carboidratos' }, { food: 'Maçã Fuji', quantity: 100, category: 'Frutas' }],
  ] },
  { label: 'Lanche da manhã', time: '10:00', options: [
    [{ food: 'Iogurte natural', quantity: 160, category: 'Proteínas e laticínios' }, { food: 'Banana-prata', quantity: 80, category: 'Frutas' }],
    [{ food: 'Ovo cozido', quantity: 50, category: 'Proteínas' }, { food: 'Maçã Fuji', quantity: 130, category: 'Frutas' }],
  ] },
  { label: 'Almoço', time: '13:00', options: [
    [{ food: 'Arroz branco cozido', quantity: 140, category: 'Carboidratos' }, { food: 'Feijão carioca cozido', quantity: 90, category: 'Leguminosas' }, { food: 'Peito de frango grelhado', quantity: 120, category: 'Proteínas' }, { food: 'Azeite de oliva', quantity: 5, category: 'Gorduras', unit: 'ml' }],
    [{ food: 'Batata-doce cozida', quantity: 180, category: 'Carboidratos' }, { food: 'Feijão carioca cozido', quantity: 80, category: 'Leguminosas' }, { food: 'Ovo cozido', quantity: 100, category: 'Proteínas' }, { food: 'Azeite de oliva', quantity: 5, category: 'Gorduras', unit: 'ml' }],
  ] },
  { label: 'Lanche da tarde', time: '16:00', options: [
    [{ food: 'Aveia em flocos', quantity: 25, category: 'Carboidratos' }, { food: 'Iogurte natural', quantity: 150, category: 'Proteínas e laticínios' }, { food: 'Banana-prata', quantity: 70, category: 'Frutas' }],
    [{ food: 'Ovo cozido', quantity: 50, category: 'Proteínas' }, { food: 'Maçã Fuji', quantity: 140, category: 'Frutas' }],
  ] },
  { label: 'Jantar', time: '19:30', options: [
    [{ food: 'Arroz integral cozido', quantity: 120, category: 'Carboidratos' }, { food: 'Feijão carioca cozido', quantity: 80, category: 'Leguminosas' }, { food: 'Peito de frango grelhado', quantity: 100, category: 'Proteínas' }],
    [{ food: 'Batata-doce cozida', quantity: 160, category: 'Carboidratos' }, { food: 'Ovo cozido', quantity: 100, category: 'Proteínas' }, { food: 'Iogurte natural', quantity: 80, category: 'Proteínas e laticínios' }],
  ] },
  { label: 'Ceia', time: '21:30', options: [
    [{ food: 'Iogurte natural', quantity: 120, category: 'Proteínas e laticínios' }, { food: 'Maçã Fuji', quantity: 80, category: 'Frutas' }],
    [{ food: 'Leite integral', quantity: 180, category: 'Proteínas e laticínios', unit: 'ml' }, { food: 'Aveia em flocos', quantity: 15, category: 'Carboidratos' }],
  ] },
];

const TRAINING_MEALS: MealRecipe[] = [
  { label: 'Pré-treino', time: '16:30', trainingOnly: true, options: [
    [{ food: 'Banana-prata', quantity: 100, category: 'Frutas' }, { food: 'Aveia em flocos', quantity: 25, category: 'Carboidratos' }],
    [{ food: 'Maçã Fuji', quantity: 150, category: 'Frutas' }, { food: 'Iogurte natural', quantity: 100, category: 'Proteínas e laticínios' }],
  ] },
  { label: 'Pós-treino', time: '20:00', trainingOnly: true, options: [
    [{ food: 'Arroz branco cozido', quantity: 130, category: 'Carboidratos' }, { food: 'Peito de frango grelhado', quantity: 120, category: 'Proteínas' }],
    [{ food: 'Batata-doce cozida', quantity: 180, category: 'Carboidratos' }, { food: 'Ovo cozido', quantity: 100, category: 'Proteínas' }],
  ] },
];

function estimateCalories(input: DietTriage): number | null {
  const weight = input.weightKg;
  if (!weight || weight <= 0) return null;
  const activity = { sedentary: 1.2, light: 1.375, moderate: 1.55, high: 1.725 }[input.routine];
  const hasFullProfile = Boolean(input.heightCm && input.ageYears && input.sex);
  const base = hasFullProfile
    ? (10 * weight + 6.25 * (input.heightCm ?? 0) - 5 * (input.ageYears ?? 0) + (input.sex === 'male' ? 5 : -161)) * activity
    : weight * 30 * activity / 1.55;
  const multiplier = input.goal === 'fat_loss' ? 0.88 : input.goal === 'muscle_gain' ? 1.08 : 1;
  return Math.round(base * multiplier / 50) * 50;
}

function exclusionTerms(input: DietTriage): string[] {
  const text = [input.allergies, input.intolerances, input.avoidFoods, ...input.restrictions].join(' ').toLocaleLowerCase('pt-BR');
  const terms = new Set(text.split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean));
  if (/vegana|vegan/.test(text)) ['frango', 'ovo', 'iogurte', 'leite'].forEach((term) => terms.add(term));
  if (/vegetariana|vegetarian/.test(text)) ['frango'].forEach((term) => terms.add(term));
  if (/sem lactose|lactose/.test(text)) ['iogurte', 'leite'].forEach((term) => terms.add(term));
  if (/sem gl[uú]ten|gl[uú]ten/.test(text)) ['aveia'].forEach((term) => terms.add(term));
  return [...terms].filter((term) => !['nenhuma', 'nenhum', 'não', 'nao', 'sem restrições', 'sem restricoes'].includes(term));
}

function foodAllowed(name: string, terms: string[]): boolean {
  const normalizedName = name.toLocaleLowerCase('pt-BR');
  return !terms.some((term) => term.length > 2 && normalizedName.includes(term));
}

function toMeal(recipe: MealRecipe, optionIndex: 0 | 1, input: DietTriage, quantityScale: number, exclusions: string[]): SaveDietMealInput {
  const source = recipe.options[optionIndex].filter((line) => foodAllowed(line.food, exclusions));
  const fallback = NUTRITION_LIBRARY.filter((food) => foodAllowed(food.name, exclusions)).slice(0, 1);
  const lines: FoodLine[] = source.length > 0 ? source : fallback.map((food) => ({ food: food.name, quantity: 100, category: 'Alimentos compatíveis' }));
  const ingredients = lines.map((line) => {
    const food = NUTRITION_LIBRARY.find((item) => item.name === line.food)!;
    const unit = line.unit ?? food.unit;
    const quantity = Math.max(1, Math.round(line.quantity * quantityScale));
    const macros = scaleNutrition(food, quantity, unit);
    return {
      category: line.category,
      variants: [{
        name: food.name,
        quantity,
        unit,
        calories: macros.calories,
        protein_g: macros.protein_g,
        carbs_g: macros.carbs_g,
        fat_g: macros.fat_g,
        is_default: true,
      }],
    };
  });
  return {
    name: `${recipe.label} - Opção ${optionIndex === 0 ? 'A' : 'B'}`,
    time: recipe.time,
    icon: recipe.label.toLowerCase().includes('café') ? 'coffee' : recipe.trainingOnly ? 'dumbbell' : 'utensils',
    notes: recipe.trainingOnly
      ? `Sugestão para dias de treino (${input.trainingDaysPerWeek}x/semana); ajuste o horário ao seu treino.`
      : 'Alternativa alimentar sugerida; escolha uma opção por vez.',
    training_days_only: Boolean(recipe.trainingOnly),
    ingredients,
  };
}

export function generateAiDiet(input: DietTriage, training: CombinedTrainingTriage | null, name = 'Plano alimentar sugerido'): GeneratedAiDiet {
  const exclusions = exclusionTerms(input);
  const baseMeals = RECIPE_TEMPLATES.slice(0, input.mealsPerDay);
  const recipes = input.trainingDaysPerWeek > 0 ? [...baseMeals, ...TRAINING_MEALS] : baseMeals;
  const calorieEstimate = estimateCalories(input);
  const quantityScale = calorieEstimate ? Math.max(0.7, Math.min(1.35, calorieEstimate / 2000)) : 1;
  const meals = recipes.flatMap((recipe) => [toMeal(recipe, 0, input, quantityScale, exclusions), toMeal(recipe, 1, input, quantityScale, exclusions)]);
  const firstDailyChoices = meals.filter((meal) => meal.name.endsWith('Opção A') && !meal.training_days_only);
  const averageKcal = firstDailyChoices.reduce((sum, meal) => sum + meal.ingredients.reduce((mealSum, ingredient) => mealSum + ingredient.variants[0].calories, 0), 0);
  const averageProtein = firstDailyChoices.reduce((sum, meal) => sum + meal.ingredients.reduce((mealSum, ingredient) => mealSum + ingredient.variants[0].protein_g, 0), 0);
  const notes = [
    'Calorias e macros são a soma estimada da Opção A nas refeições diárias, usando a biblioteca nutricional local; preparo, marcas e porções alteram os resultados.',
    ...(calorieEstimate ? [`As porções foram ajustadas por uma estimativa geral de energia (${calorieEstimate} kcal/dia), que não equivale a uma prescrição individual.`] : []),
    'Arroz, feijão, frango e tubérculos estão descritos como cozidos/preparados para a conversão estimada no checklist de compras.',
    'A Opção A ou B é uma alternativa para a mesma refeição; não some as duas no consumo diário.',
  ];
  if (training) notes.push(`Plano complementar: ${training.focus}, ${training.daysPerWeek} dias/semana, ${training.durationMin} min por sessão.`);
  if (!input.weightKg || !input.heightCm || !input.ageYears || !input.sex) notes.push('Perfil corporal incompleto: a estimativa energética é aproximada e não usa todos os dados individuais.');
  return {
    diet: {
      name,
      description: `Sugestão local baseada em regras para ${input.goal.replace('_', ' ')}, ${input.mealsPerDay} refeições diárias e rotina ${input.routine}. ${input.trainingDaysPerWeek} dias de treino/semana.${input.preferences.trim() ? ` Preferências: ${input.preferences.trim()}.` : ''}${input.avoidFoods.trim() ? ` Evitar: ${input.avoidFoods.trim()}.` : ''}`,
      meals,
    },
    estimatedDailyCalories: Math.round(averageKcal),
    estimatedDailyProtein: Math.round(averageProtein),
    notes,
  };
}
