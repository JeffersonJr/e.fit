import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clipboard,
  Copy,
  Edit3,
  Flame,
  Plus,
  Save,
  ShoppingCart,
  ClipboardCheck,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  computeMealMacros,
  groupDietMeals,
  MEAL_ICONS,
  MealCard,
} from '@/components/MealCard';
import { DietSkeleton, EmptyState, ErrorState } from '@/components/StateViews';
import { friendlyRequestError } from '@/lib/requestErrors';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { recordAppActivity } from '@/services/activityService';
import {
  getActiveDiet,
  getDietById,
  saveDiet,
  type SaveDietMealInput,
} from '@/services/dietService';
import {
  createId,
  readShoppingInventory,
  saveShoppingInventoryAmount,
} from '@/services/localStore';
import { matchNutritionFood, NUTRITION_LIBRARY, scaleNutrition } from '@/data/nutritionLibrary';
import { estimateRawConversion } from '@/data/cookingYield';
import { getShoppingChecklistErrorMessage, loadShoppingChecklist, saveShoppingChecklist, type ShoppingChecklistInput } from '@/services/shoppingService';
import { getWeeklyRoutine } from '@/services/routineService';
import type { Diet, IngredientUnit } from '@/types';
import { recordStreakAction } from '@/services/streakService';
import { useStreak } from '@/hooks/useStreak';
import { getFamilyShoppingItems, loadDietActiveChoices, saveDietActiveChoice, type FamilyShoppingDietItem } from '@/services/familyService';
import { listMealComplianceLogs, uploadMealCompliancePhoto, type MealComplianceLog } from '@/services/mealComplianceService';

interface EditableVariant {
  localId: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  is_default: boolean;
  autoNutrition?: boolean;
}

interface EditableIngredient {
  localId: string;
  category: string;
  carbohydrateSource?: string;
  variants: EditableVariant[];
}

interface EditableMeal {
  localId: string;
  name: string;
  time: string;
  icon: string;
  notes: string;
  trainingDaysOnly: boolean;
  ingredients: EditableIngredient[];
}

const UNITS: IngredientUnit[] = ['g', 'ml', 'un', 'col'];
type ShoppingPeriod = 7 | 30;

function shoppingItemKey(name: string, unit: IngredientUnit, category = ''): string {
  const normalized = name
    .trim()
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const normalizedCategory = category.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return `${normalized}__${unit}${normalizedCategory ? `__${normalizedCategory}` : ''}`;
}

function getPackageReference(name: string, unit: IngredientUnit) {
  if (unit === 'g' && /requeij[aã]o/i.test(name)) {
    return { size: 200, label: 'pote' };
  }
  if (unit === 'ml' && /leite|bebida vegetal/i.test(name)) {
    return { size: 1000, label: 'caixa' };
  }
  if (unit === 'ml' && /azeite/i.test(name)) {
    return { size: 500, label: 'garrafa' };
  }
  if (unit === 'g' && /aveia/i.test(name)) {
    return { size: 500, label: 'pacote' };
  }
  if (unit === 'g' && /arroz|feij[aã]o/i.test(name)) {
    return { size: 1000, label: 'pacote' };
  }
  if (unit === 'g' && /peito de frango|frango/i.test(name)) {
    return { size: 1000, label: 'pacote' };
  }
  if (unit === 'un' && /ovos?/i.test(name)) {
    return { size: 12, label: 'dúzia', unitLabel: 'ovos' };
  }
  if (unit === 'un' && /p[aã]o de forma|p[aã]o integral|torrada/i.test(name)) {
    return { size: 12, label: 'pacote', unitLabel: 'fatias' };
  }
  if (unit === 'un' && /barras? de prote[ií]na|barra/i.test(name)) {
    return { size: 6, label: 'caixa', unitLabel: 'barras' };
  }
  if (unit === 'un' && /sach[eê]/i.test(name)) {
    return { size: 10, label: 'caixa', unitLabel: 'sachês' };
  }
  if (unit === 'un' && /c[aá]psulas?/i.test(name)) {
    return { size: 30, label: 'frasco', unitLabel: 'cápsulas' };
  }
  if (unit === 'g' && /p[aã]o de forma|p[aã]o integral|torrada|wrap|tortilha/i.test(name)) {
    return { size: 450, label: 'pacote' };
  }
  return null;
}

interface ShoppingPurchaseOption {
  id: string;
  label: string;
  unit: string;
  factor: number;
}

function getShoppingPurchaseOptions(
  unit: IngredientUnit,
  packageReference: ReturnType<typeof getPackageReference>,
  unitsPerPackage?: number
): ShoppingPurchaseOption[] {
  const options: ShoppingPurchaseOption[] = [];
  if (unit === 'g') {
    options.push({ id: 'g', label: 'Gramas (g)', unit: 'g', factor: 1 });
    options.push({ id: 'kg', label: 'Quilos (kg)', unit: 'kg', factor: 1000 });
  } else if (unit === 'ml') {
    options.push({ id: 'ml', label: 'Mililitros (ml)', unit: 'ml', factor: 1 });
    options.push({ id: 'l', label: 'Litros (L)', unit: 'L', factor: 1000 });
  } else if (unit === 'un') {
    options.push({ id: 'un', label: 'Unidades', unit: 'un', factor: 1 });
  } else {
    options.push({ id: 'col', label: 'Colheres', unit: 'col', factor: 1 });
  }
  if (packageReference) {
    const packageFactor = unit === 'un' ? unitsPerPackage ?? packageReference.size : packageReference.size;
    options.push({
      id: 'package',
      label: unit === 'un'
        ? `${packageReference.label[0].toLocaleUpperCase('pt-BR')}${packageReference.label.slice(1)} (${packageFactor} ${packageReference.unitLabel ?? 'unidades'}/embalagem)`
        : `${packageReference.label[0].toLocaleUpperCase('pt-BR')}${packageReference.label.slice(1)} (${packageReference.size} ${unit})`,
      unit: packageReference.label,
      factor: packageFactor,
    });
  }
  if (unit === 'un' && !packageReference) {
    const packageFactor = unitsPerPackage ?? 12;
    options.push({ id: 'package', label: `Pacote (${packageFactor} unidades/embalagem)`, unit: 'pacote', factor: packageFactor });
  }
  return options;
}

function formatShoppingAmount(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
}

function findNutritionFood(name: string, unit?: IngredientUnit) {
  return matchNutritionFood(name, unit);
}

function hasNutrition(variant: Pick<EditableVariant, 'calories' | 'protein_g' | 'carbs_g' | 'fat_g'>) {
  return variant.calories > 0 || variant.protein_g > 0 || variant.carbs_g > 0 || variant.fat_g > 0;
}

function summarizeMealMacros(meal: EditableMeal) {
  const totals = meal.ingredients.reduce(
    (sum, ingredient) => {
      const variant =
        ingredient.variants.find((item) => item.is_default) ??
        ingredient.variants[0];
      if (!variant) return sum;
      return {
        calories: sum.calories + variant.calories,
        protein: sum.protein + variant.protein_g,
        carbs: sum.carbs + variant.carbs_g,
        fat: sum.fat + variant.fat_g,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
  return {
    calories: Math.round(totals.calories),
    protein: Math.round(totals.protein * 10) / 10,
    carbs: Math.round(totals.carbs * 10) / 10,
    fat: Math.round(totals.fat * 10) / 10,
  };
}

function createDefaultVariant(isDefault = true): EditableVariant {
  return {
    localId: createId(),
    name: '',
    quantity: 100,
    unit: 'g',
    calories: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    is_default: isDefault,
  };
}

function createDefaultIngredient(): EditableIngredient {
  return {
    localId: createId(),
    category: 'Proteínas',
    variants: [createDefaultVariant(true)],
  };
}

function createDefaultMeal(): EditableMeal {
  return {
    localId: createId(),
    name: 'Nova Refeição',
    time: '12:00',
    icon: 'utensils',
    notes: '',
    trainingDaysOnly: false,
    ingredients: [createDefaultIngredient()],
  };
}

export function DietPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { userId: authUserId, profile, supabaseUser } = useAuth();
  const managedStudentId = searchParams.get('student');
  const editDietId = searchParams.get('edit_diet');
  const createDietFromPortal = searchParams.get('new_diet') === '1';
  const isManagedView = Boolean(managedStudentId && managedStudentId !== authUserId);
  const canEditPlan = profile?.account_type !== 'student' || supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const userId = managedStudentId || authUserId;
  const { showToast } = useToast();
  const { streak, loading: streakLoading, error: streakError, refresh: refreshStreak } = useStreak(userId);
  const [streakActionSaving, setStreakActionSaving] = useState(false);

  const [diet, setDiet] = useState<Diet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Estado local de visualização (opções de refeição e variantes de ingrediente)
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [familyDietItems, setFamilyDietItems] = useState<FamilyShoppingDietItem[]>([]);
  const [mealLogs, setMealLogs] = useState<MealComplianceLog[]>([]);
  const [photoBusyMealId, setPhotoBusyMealId] = useState<string | null>(null);

  // Lista de compras
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [shoppingPeriod, setShoppingPeriod] = useState<ShoppingPeriod>(7);
  const [trainingDaysPerWeek, setTrainingDaysPerWeek] = useState(0);
  const [shoppingInventory, setShoppingInventory] = useState<
    Record<string, number>
  >({});
  const [inventoryInputMode, setInventoryInputMode] = useState<
    Record<string, 'quantity' | 'package'>
  >({});
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [purchaseUnits, setPurchaseUnits] = useState<Record<string, string>>({});
  const [rawConversionFactors, setRawConversionFactors] = useState<Record<string, number>>({});
  const [packagePlans, setPackagePlans] = useState<Record<string, { unitsPerPackage: number; packageCount: number | null }>>({});
  const [savingChecklist, setSavingChecklist] = useState(false);

  async function registerDietInteraction() {
    if (!userId || streakActionSaving || streak.todayCounted) return;
    setStreakActionSaving(true);
    try {
      const saved = await recordStreakAction(userId, 'diet');
      showToast({ type: 'success', title: saved.advanced ? 'Dieta registrada · +1 dia!' : 'Ação de hoje já registrada', description: 'Um cuidado consciente com sua rotina alimentar conta.' });
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível registrar a ação de hoje', description: cause instanceof Error ? cause.message : 'Tente novamente.' });
    } finally { setStreakActionSaving(false); }
  }

  // Editor de dieta
  const [editing, setEditing] = useState(false);
  const [editorDietId, setEditorDietId] = useState<string | null>(null);
  const autoOpenedEditor = useRef<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMeals, setEditMeals] = useState<EditableMeal[]>([]);
  const [expandedMeals, setExpandedMeals] = useState<Record<string, boolean>>({});
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingRemoveMeal, setPendingRemoveMeal] =
    useState<EditableMeal | null>(null);
  const [separateCarbohydrates, setSeparateCarbohydrates] = useState(false);
  const [foodSearch, setFoodSearch] = useState<Record<string, string>>({});
  const [quickPasteMeal, setQuickPasteMeal] = useState<string | null>(null);
  const [quickPasteText, setQuickPasteText] = useState('');
  const [quickPasteError, setQuickPasteError] = useState<string | null>(null);

  function updateInventory(itemKey: string, rawValue: string, multiplier = 1) {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    const quantity = Number.isFinite(parsed)
      ? Math.max(0, parsed * multiplier)
      : 0;
    const next = { ...shoppingInventory, [itemKey]: quantity };
    setShoppingInventory(next);
    setPackagePlans((current) => current[itemKey]
      ? { ...current, [itemKey]: { ...current[itemKey], packageCount: null } }
      : current);
    setInventoryError(null);
    if (!userId) return;
    try {
      saveShoppingInventoryAmount(userId, itemKey, quantity);
    } catch (err) {
      setInventoryError(
        err instanceof Error ? err.message : 'Não foi possível salvar o estoque.'
      );
    }
  }

  const loadDiet = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = editDietId ? await getDietById(userId, editDietId) : await getActiveDiet(userId);
      setDiet(data);
      setSelectedOptions({});
      setSelectedVariants({});
      if (data) {
        const choices = await loadDietActiveChoices(userId, data.id);
        const groups = groupDietMeals(data.meals);
        const options: Record<string,number> = {};
        const variants: Record<string,string> = {};
        for (const choice of choices) {
          const group = groups.find((item) => item.key === choice.group_key);
          const index = group?.options.findIndex((option) => option.meal.id === choice.selected_meal_id) ?? -1;
          if (group && index >= 0) options[group.key] = index;
          Object.assign(variants, choice.selected_variants ?? {});
        }
        setSelectedOptions(options); setSelectedVariants(variants);
        setMealLogs(await listMealComplianceLogs(userId,data.id));
      } else { setMealLogs([]); }
    } catch (err) {
      setError(friendlyRequestError(err, 'Não foi possível carregar sua dieta.', 'diet.load'));
    } finally {
      setLoading(false);
    }
  }, [editDietId, userId]);

  useEffect(() => {
    void loadDiet();
  }, [loadDiet]);

  useEffect(() => {
    const editorKey = editDietId ?? (createDietFromPortal ? '__new_diet__' : null);
    if (!editorKey) {
      autoOpenedEditor.current = null;
      return;
    }
    if (!canEditPlan) {
      navigate('/diet', { replace: true });
      return;
    }
    if (loading || autoOpenedEditor.current === editorKey) return;
    if (editDietId && diet?.id !== editDietId) return;
    autoOpenedEditor.current = editorKey;
    openEditor(editDietId ? diet : null);
  }, [canEditPlan, createDietFromPortal, diet, editDietId, loading, navigate]);

  useEffect(() => {
    if (!userId) {
      setShoppingInventory({});
      return;
    }
    setInventoryLoading(true);
    setInventoryError(null);
    try {
      setShoppingInventory(readShoppingInventory(userId));
    } catch (err) {
      setInventoryError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar o estoque salvo.'
      );
    } finally {
      setInventoryLoading(false);
    }
  }, [userId]);

  async function openShoppingList() {
    setShoppingOpen(true);
    if (!userId) return;
    setInventoryLoading(true);
    setInventoryError(null);
    try {
      const [saved, routine, familyItems] = await Promise.all([
        loadShoppingChecklist(userId),
        getWeeklyRoutine(userId),
        getFamilyShoppingItems(),
      ]);
      setFamilyDietItems(familyItems);
      setTrainingDaysPerWeek(new Set(routine.filter((entry) => entry.routine_type === 'workout').map((entry) => entry.weekday)).size);
      if (saved.items.length > 0) setShoppingPeriod(saved.period_days);
      const savedPlans: Record<string, { unitsPerPackage: number; packageCount: number | null }> = {};
      const savedUnits: Record<string, string> = {};
      for (const item of saved.items) {
        if (item.package_count != null && item.units_per_package != null) {
          savedPlans[item.item_key] = { packageCount: item.package_count, unitsPerPackage: item.units_per_package };
          savedUnits[item.item_key] = 'package';
        } else if (['g', 'kg', 'ml', 'l', 'un', 'col'].includes(item.purchase_unit)) {
          savedUnits[item.item_key] = item.purchase_unit;
        }
      }
      setPackagePlans((current) => ({ ...current, ...savedPlans }));
      setPurchaseUnits((current) => ({ ...current, ...savedUnits }));
      setRawConversionFactors((current) => ({
        ...current,
        ...Object.fromEntries(saved.items.flatMap((item) => item.raw_conversion_factor != null ? [[item.item_key, item.raw_conversion_factor]] : [])),
      }));
    } catch (err) {
      setInventoryError(err instanceof Error ? err.message : 'Não foi possível carregar as embalagens salvas.');
    } finally {
      setInventoryLoading(false);
    }
  }

  const mealGroups = useMemo(
    () => (diet ? groupDietMeals(diet.meals) : []),
    [diet]
  );

  async function handleMealPhoto(meal: import('@/types').DietMeal, file: File) {
    if (!userId || !diet) return;
    setPhotoBusyMealId(meal.id);
    try {
      await uploadMealCompliancePhoto(userId,diet.id,meal.id,meal.name,file);
      setMealLogs(await listMealComplianceLogs(userId,diet.id));
      showToast({ type:'success',title:'Refeição registrada',description:'Sua foto e o horário foram salvos na rotina de hoje.' });
    } catch (cause) { showToast({ type:'error',title:'Não foi possível salvar a foto',description:friendlyRequestError(cause, 'Confira a imagem e tente novamente.', 'diet.meal-photo.upload') }); }
    finally { setPhotoBusyMealId(null); }
  }

  const nutritionFoods = useMemo(() => {
    const foods = new Map(NUTRITION_LIBRARY.map((food) => [food.name.toLocaleLowerCase('pt-BR'), food]));
    const savedVariants = (diet?.meals ?? []).flatMap((meal) => meal.ingredients.flatMap((ingredient) => ingredient.variants));
    const editingVariants = editMeals.flatMap((meal) => meal.ingredients.flatMap((ingredient) => ingredient.variants));
    for (const variant of [...savedVariants, ...editingVariants]) {
      if (!variant.name.trim()) continue;
      foods.set(variant.name.trim().toLocaleLowerCase('pt-BR'), {
        name: variant.name.trim(),
        basis: variant.quantity > 0 ? variant.quantity : 100,
        unit: variant.unit,
        calories: variant.calories,
        protein_g: variant.protein_g,
        carbs_g: variant.carbs_g,
        fat_g: variant.fat_g,
      });
    }
    return Array.from(foods.values());
  }, [diet, editMeals]);

  const editDailyTotals = useMemo(() => {
    const selected = new Map<string, { meal: EditableMeal; rank: number }>();
    for (const meal of editMeals) {
      const option = meal.name.trim().match(/^(.+?)\s*-\s*Opção\s+([a-z]|\d+)$/i);
      const key = option ? `group:${option[1].trim().toLocaleLowerCase('pt-BR')}` : `single:${meal.localId}`;
      const rank = option ? (/^\d+$/.test(option[2]) ? Number(option[2]) : option[2].toUpperCase().charCodeAt(0) - 64) : 0;
      const current = selected.get(key);
      if (!current || rank < current.rank) selected.set(key, { meal, rank });
    }
    return Array.from(selected.values()).reduce((sum, { meal }) => {
      const macros = summarizeMealMacros(meal);
      return {
        calories: sum.calories + macros.calories,
        protein: sum.protein + macros.protein,
        carbs: sum.carbs + macros.carbs,
        fat: sum.fat + macros.fat,
      };
    }, { calories: 0, protein: 0, carbs: 0, fat: 0 });
  }, [editMeals]);

  // Totais diários considerando a opção selecionada de cada card e variante escolhida
  const dailyTotals = useMemo(() => {
    let calories = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;

    for (const group of mealGroups) {
      const idx = Math.min(
        selectedOptions[group.key] ?? 0,
        group.options.length - 1
      );
      const meal = group.options[idx]?.meal;
      if (!meal) continue;
      const m = computeMealMacros(meal, selectedVariants);
      calories += m.calories;
      protein += m.protein;
      carbs += m.carbs;
      fat += m.fat;
    }

    return {
      calories: Math.round(calories),
      protein: Math.round(protein * 10) / 10,
      carbs: Math.round(carbs * 10) / 10,
      fat: Math.round(fat * 10) / 10,
    };
  }, [mealGroups, selectedOptions, selectedVariants]);

  // Lista de compras consolidada a partir das opções ativas
  const shoppingItems = useMemo(() => {
    const map = new Map<
      string,
      { key: string; legacyInventoryKeys: string[]; name: string; dietNames: string[]; quantity: number; trainingQuantity: number; familyQuantity: number; familyTrainingQuantity: number; unit: IngredientUnit; category: string; cookingConversion: ReturnType<typeof estimateRawConversion> }
    >();

    for (const group of mealGroups) {
      const idx = Math.min(
        selectedOptions[group.key] ?? 0,
        group.options.length - 1
      );
      const meal = group.options[idx]?.meal;
      if (!meal) continue;

      for (const ing of meal.ingredients) {
        const chosenId =
          selectedVariants[ing.id] ??
          ing.variants.find((v) => v.is_default)?.id ??
          ing.variants[0]?.id;
        const active =
          ing.variants.find((v) => v.id === chosenId) ?? ing.variants[0];
        if (!active || !active.name.trim()) continue;

        const cookingConversion = estimateRawConversion(active.name, active.unit);
        const dietKey = shoppingItemKey(active.name, active.unit);
        const key = shoppingItemKey(cookingConversion?.rawName ?? active.name, active.unit, ing.category);
        const existing = map.get(key);
        if (existing) {
          if (!existing.legacyInventoryKeys.includes(dietKey)) existing.legacyInventoryKeys.push(dietKey);
          if (!existing.dietNames.includes(active.name.trim())) existing.dietNames.push(active.name.trim());
          if (meal.training_days_only) existing.trainingQuantity += Number(active.quantity || 0);
          else existing.quantity += Number(active.quantity || 0);
        } else {
          map.set(key, {
            key,
            name: cookingConversion?.rawName ?? active.name.trim(),
            dietNames: [active.name.trim()],
            legacyInventoryKeys: [dietKey],
            quantity: meal.training_days_only ? 0 : Number(active.quantity || 0),
            trainingQuantity: meal.training_days_only ? Number(active.quantity || 0) : 0,
            familyQuantity: 0,
            familyTrainingQuantity: 0,
            unit: active.unit,
            category: ing.category,
            cookingConversion,
          });
        }
      }
    }

    for (const row of familyDietItems) {
      const conversion = estimateRawConversion(row.ingredient_name,row.unit);
      const name = conversion?.rawName ?? row.ingredient_name.trim();
      const key = shoppingItemKey(name,row.unit,row.category);
      const existing = map.get(key);
      if (existing) {
        if (!existing.dietNames.includes(row.ingredient_name.trim())) existing.dietNames.push(row.ingredient_name.trim());
        if (row.training_days_only) existing.familyTrainingQuantity += row.quantity * row.training_days_per_week / 7;
        else existing.familyQuantity += row.quantity;
      } else {
        map.set(key,{ key,name,dietNames:[row.ingredient_name.trim()],legacyInventoryKeys:[shoppingItemKey(row.ingredient_name,row.unit)],quantity:0,trainingQuantity:0,familyQuantity:row.training_days_only?0:row.quantity,familyTrainingQuantity:row.training_days_only?row.quantity*row.training_days_per_week/7:0,unit:row.unit,category:row.category,cookingConversion:conversion });
      }
    }
    return Array.from(map.values());
  }, [mealGroups, selectedOptions, selectedVariants, familyDietItems]);

  const shoppingPlan = useMemo(
    () =>
      shoppingItems.map((item) => {
        const key = item.key;
        const plannedTrainingDays = trainingDaysPerWeek * shoppingPeriod / 7;
        const dietRequired = (item.quantity + item.familyQuantity) * shoppingPeriod + item.trainingQuantity * plannedTrainingDays + item.familyTrainingQuantity * shoppingPeriod;
        const defaultFactor = item.cookingConversion?.rawPerCooked ?? 1;
        const conversionFactor = item.cookingConversion
          ? Math.max(0.1, Number(rawConversionFactors[key] ?? defaultFactor) || defaultFactor)
          : 1;
        const required = dietRequired * conversionFactor;
        const legacyOwned = item.legacyInventoryKeys
          .map((legacyKey) => Number(shoppingInventory[legacyKey]) || 0)
          .find((quantity) => quantity > 0) ?? 0;
        const owned = Math.max(0, Number(shoppingInventory[key] ?? legacyOwned) || 0);
        const remaining = Math.max(0, required - owned);
        const packageReference = getPackageReference(item.name, item.unit);
        const savedPackagePlan = packagePlans[key];
        const unitsPerPackage = item.unit === 'un'
          ? Math.max(1, Number(savedPackagePlan?.unitsPerPackage ?? packageReference?.size ?? 12) || 1)
          : packageReference?.size ?? 1;
        const unitLabel = packageReference?.unitLabel ?? 'unidades';
        const purchaseOptions = getShoppingPurchaseOptions(item.unit, packageReference, unitsPerPackage);
        const preferredUnitId = purchaseUnits[key]
          ?? (packageReference ? 'package' : item.unit === 'g' && remaining >= 1000 ? 'kg' : item.unit);
        const purchaseOption = purchaseOptions.find((option) => option.id === preferredUnitId) ?? purchaseOptions[0];
        const packageCount = remaining > 0 && purchaseOption?.id === 'package'
          ? item.unit === 'un'
            ? savedPackagePlan?.packageCount ?? Math.ceil(remaining / unitsPerPackage)
            : packageReference ? Math.ceil(remaining / packageReference.size) : 0
          : 0;
        const purchaseAmount = purchaseOption?.id === 'package'
          ? packageCount
          : remaining / (purchaseOption?.factor ?? 1);
        return {
          ...item,
          key,
          required,
          dietRequired,
          conversionFactor,
          owned,
          remaining,
          packageReference,
          packageCount,
          unitsPerPackage,
          unitLabel,
          totalPackageUnits: item.unit === 'un' && purchaseOption?.id === 'package' ? packageCount * unitsPerPackage : null,
          packageMode: item.unit === 'un' && purchaseOption?.id === 'package',
          purchaseOptions,
          purchaseOption,
          purchaseAmount,
        };
      }),
    [shoppingItems, shoppingPeriod, shoppingInventory, purchaseUnits, packagePlans, trainingDaysPerWeek, rawConversionFactors]
  );

  function openEditor(sourceDiet: Diet | null, focusMealId?: string) {
    if (!canEditPlan) return;
    if (!canEditPlan) return;
    setEditorDietId(sourceDiet?.id ?? null);
    setEditorError(null);
    setSeparateCarbohydrates(false);
    setFoodSearch({});
    if (sourceDiet) {
      setEditName(sourceDiet.name);
      setEditDescription(sourceDiet.description ?? '');
      const editableMeals = sourceDiet.meals.map((m) => ({
          localId: m.id || createId(),
          name: m.name,
          time: m.time,
          icon: m.icon,
          notes: m.notes ?? '',
          trainingDaysOnly: Boolean(m.training_days_only),
          ingredients: m.ingredients.map((ing) => ({
            localId: ing.id || createId(),
            category: ing.category.replace(/\s*·\s*Fonte:.*$/i, ''),
            carbohydrateSource: ing.category.match(/\s*·\s*Fonte:\s*(.*)$/i)?.[1] ?? '',
            variants: ing.variants.map((v) => ({
              localId: v.id || createId(),
              name: v.name,
              quantity: v.quantity,
              unit: v.unit,
              ...(v.calories === 0 && v.protein_g === 0 && v.carbs_g === 0 && v.fat_g === 0 && findNutritionFood(v.name, v.unit)
                ? scaleNutrition(findNutritionFood(v.name, v.unit)!, v.quantity, v.unit)
                : { calories: v.calories, protein_g: v.protein_g, carbs_g: v.carbs_g, fat_g: v.fat_g }),
              is_default: v.is_default,
              autoNutrition: false,
            })),
          })),
        }));
      setEditMeals(editableMeals);
      const focusedMealLocalId = editableMeals.find((meal) => meal.localId === focusMealId)?.localId;
      const firstMealLocalId = editableMeals[0]?.localId;
      setExpandedMeals(Object.fromEntries(editableMeals.map((meal) => [meal.localId, meal.localId === (focusedMealLocalId ?? firstMealLocalId)])));
    } else {
      setEditName('Minha Dieta');
      setEditDescription('');
      const firstMeal = createDefaultMeal();
      setEditMeals([firstMeal]);
      setExpandedMeals({ [firstMeal.localId]: true });
    }
    setEditing(true);
  }

  function addMeal() {
    const meal = createDefaultMeal();
    setEditMeals((prev) => [...prev, meal]);
    setExpandedMeals((prev) => ({ ...prev, [meal.localId]: true }));
  }

  function duplicateMeal(idx: number) {
    const target = editMeals[idx];
    if (!target) return;
    const optionMatch = target.name.match(/^(.*?)\s*-\s*Opção\s+([a-z]|\d+)$/i);
    const baseName = optionMatch?.[1]?.trim() || target.name.trim();
    const alphaOptions = editMeals.flatMap((meal) => {
      const match = meal.name.match(/^(.*?)\s*-\s*Opção\s+([a-z])$/i);
      return match?.[1]?.trim().toLowerCase() === baseName.toLowerCase() ? [match[2].toUpperCase().charCodeAt(0) - 64] : [];
    });
    const useAlphaOptions = Boolean(optionMatch && /^[a-z]$/i.test(optionMatch[2]) && alphaOptions.length > 0);
    const highestOption = editMeals.reduce((highest, meal) => {
      const match = meal.name.match(/^(.*?)\s*-\s*Opção\s+(\d+)$/i);
      return match?.[1]?.trim().toLowerCase() === baseName.toLowerCase()
        ? Math.max(highest, Number(match[2]))
        : highest;
    }, 0);
    const copy: EditableMeal = {
      ...target,
      localId: createId(),
      name: useAlphaOptions
        ? `${baseName} - Opção ${String.fromCharCode(64 + Math.max(...alphaOptions) + 1)}`
        : `${baseName} - Opção ${highestOption + 1}`,
      ingredients: target.ingredients.map((ingredient) => ({
        ...ingredient,
        localId: createId(),
        variants: ingredient.variants.map((variant) => ({
          ...variant,
          localId: createId(),
        })),
      })),
    };
    setEditMeals((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setExpandedMeals((prev) => ({ ...prev, [copy.localId]: true }));
  }

  function updateMeal(mealLocalId: string, patch: Partial<EditableMeal>) {
    setEditMeals((prev) =>
      prev.map((m) => (m.localId === mealLocalId ? { ...m, ...patch } : m))
    );
  }

  function addIngredient(mealLocalId: string) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? { ...m, ingredients: [...m.ingredients, createDefaultIngredient()] }
          : m
      )
    );
  }

  function duplicateIngredient(mealLocalId: string, ingLocalId: string) {
    setEditMeals((prev) => prev.map((meal) => {
      if (meal.localId !== mealLocalId) return meal;
      const source = meal.ingredients.find((ingredient) => ingredient.localId === ingLocalId);
      if (!source) return meal;
      const copy = { ...source, localId: createId(), variants: source.variants.map((variant) => ({ ...variant, localId: createId(), is_default: variant.is_default })) };
      return { ...meal, ingredients: [...meal.ingredients, copy] };
    }));
  }

  function updateIngredientCategory(
    mealLocalId: string,
    ingLocalId: string,
    category: string
  ) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? {
              ...m,
              ingredients: m.ingredients.map((ing) =>
                ing.localId === ingLocalId ? { ...ing, category } : ing
              ),
            }
          : m
      )
    );
  }

  function removeIngredient(mealLocalId: string, ingLocalId: string) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? {
              ...m,
              ingredients: m.ingredients.filter((i) => i.localId !== ingLocalId),
            }
          : m
      )
    );
  }

  function addVariant(mealLocalId: string, ingLocalId: string) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? {
              ...m,
              ingredients: m.ingredients.map((ing) =>
                ing.localId === ingLocalId
                  ? {
                      ...ing,
                      variants: [...ing.variants, createDefaultVariant(false)],
                    }
                  : ing
              ),
            }
          : m
      )
    );
  }

  function duplicateVariant(mealLocalId: string, ingLocalId: string, varLocalId: string) {
    setEditMeals((prev) => prev.map((meal) => meal.localId !== mealLocalId ? meal : {
      ...meal,
      ingredients: meal.ingredients.map((ingredient) => {
        if (ingredient.localId !== ingLocalId) return ingredient;
        const source = ingredient.variants.find((variant) => variant.localId === varLocalId);
        return source ? { ...ingredient, variants: [...ingredient.variants, { ...source, localId: createId(), is_default: false, autoNutrition: false }] } : ingredient;
      }),
    }));
  }

  function addPastedIngredients(mealLocalId: string) {
    const lines = quickPasteText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) { setQuickPasteError('Cole ao menos um alimento, um por linha.'); return; }
    const added = lines.map((line) => {
      const columns = line.split(/[;\t,]/).map((part) => part.trim()).filter(Boolean);
      const lineText = columns[0] ?? line;
      const inline = lineText.match(/^(.*?)[\s-]+(\d+(?:[.,]\d+)?)\s*(g|ml|un|col)?$/i);
      const name = (inline?.[1] ?? columns[0] ?? line).trim();
      const quantityText = inline?.[2] ?? columns[1]?.match(/\d+(?:[.,]\d+)?/)?.[0];
      const unitText = (inline?.[3] ?? columns[2] ?? 'g').toLocaleLowerCase('pt-BR');
      const unit = (['g', 'ml', 'un', 'col'].includes(unitText) ? unitText : 'g') as IngredientUnit;
      const quantity = quantityText ? Number(quantityText.replace(',', '.')) : 100;
      const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 100;
      const food = findNutritionFood(name, unit);
      const macros = food ? scaleNutrition(food, safeQuantity, unit) : { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
      const variant = { ...createDefaultVariant(true), name, quantity: safeQuantity, unit, ...macros, autoNutrition: Boolean(food) };
      return { localId: createId(), category: 'Alimentos', variants: [variant] };
    });
    setEditMeals((prev) => prev.map((meal) => meal.localId === mealLocalId ? { ...meal, ingredients: [...meal.ingredients, ...added] } : meal));
    setQuickPasteText(''); setQuickPasteError(null); setQuickPasteMeal(null);
  }

  function updateVariant(
    mealLocalId: string,
    ingLocalId: string,
    varLocalId: string,
    patch: Partial<EditableVariant>
  ) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? {
              ...m,
              ingredients: m.ingredients.map((ing) =>
                ing.localId === ingLocalId
                  ? {
                      ...ing,
                      variants: ing.variants.map((v) =>
                        v.localId === varLocalId ? { ...v, ...patch } : v
                      ),
                    }
                  : ing
              ),
            }
          : m
      )
    );
  }

  function setDefaultVariant(
    mealLocalId: string,
    ingLocalId: string,
    varLocalId: string
  ) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? {
              ...m,
              ingredients: m.ingredients.map((ing) =>
                ing.localId === ingLocalId
                  ? {
                      ...ing,
                      variants: ing.variants.map((v) => ({
                        ...v,
                        is_default: v.localId === varLocalId,
                      })),
                    }
                  : ing
              ),
            }
          : m
      )
    );
  }

  function removeVariant(
    mealLocalId: string,
    ingLocalId: string,
    varLocalId: string
  ) {
    setEditMeals((prev) =>
      prev.map((m) =>
        m.localId === mealLocalId
          ? {
              ...m,
              ingredients: m.ingredients.map((ing) =>
                ing.localId === ingLocalId && ing.variants.length > 1
                  ? {
                      ...ing,
                      variants: (() => {
                        const remaining = ing.variants.filter((v) => v.localId !== varLocalId);
                        return remaining.some((v) => v.is_default)
                          ? remaining
                          : remaining.map((v, index) => ({ ...v, is_default: index === 0 }));
                      })(),
                    }
                  : ing
              ),
            }
          : m
      )
    );
  }

  async function handleSaveDiet() {
    if (!userId || saving) return;

    if (!editName.trim()) {
      const msg = 'Dê um nome à sua dieta';
      setEditorError(msg);
      showToast({ type: 'error', title: msg });
      return;
    }

    const mealsPayload: SaveDietMealInput[] = editMeals.map((m) => ({
      name: m.name.trim() || 'Refeição',
      time: m.time || '08:00',
      icon: m.icon || 'utensils',
      notes: m.notes.trim() || null,
      training_days_only: m.trainingDaysOnly,
      ingredients: m.ingredients.map((ing) => ({
        category: `${ing.category.trim() || 'Outros'}${separateCarbohydrates && ing.carbohydrateSource?.trim() ? ` · Fonte: ${ing.carbohydrateSource.trim()}` : ing.carbohydrateSource?.trim() ? ` · Fonte: ${ing.carbohydrateSource.trim()}` : ''}`,
        variants: ing.variants
          .filter((v) => v.name.trim().length > 0)
          .map((v) => ({
            name: v.name.trim(),
            quantity: Math.max(0, Number(v.quantity) || 0),
            unit: v.unit,
            calories: Math.max(0, Number(v.calories) || 0),
            protein_g: Math.max(0, Number(v.protein_g) || 0),
            carbs_g: Math.max(0, Number(v.carbs_g) || 0),
            fat_g: Math.max(0, Number(v.fat_g) || 0),
            is_default: v.is_default,
          })),
      })),
    }));

    setEditorError(null);
    setSaving(true);
    try {
      const saved = await saveDiet(userId, {
        id: editorDietId ?? undefined,
        name: editName.trim(),
        description: editDescription.trim() || null,
        meals: mealsPayload,
      });
      setDiet(saved);
      setEditing(false);
      showToast({
        type: 'success',
        title: 'Dieta salva!',
        description: `"${saved.name}" atualizada com sucesso.`,
      });
      if (managedStudentId && (editDietId || createDietFromPortal)) navigate(`/professional/students?student=${encodeURIComponent(managedStudentId)}`);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar dieta',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyShoppingList() {
    const itemsToBuy = shoppingPlan.filter((item) => item.remaining > 0);
    if (itemsToBuy.length === 0) {
      showToast({ type: 'info', title: 'A lista de compras está vazia.' });
      return;
    }
    const text = itemsToBuy
      .map((item) => {
        const option = item.purchaseOption;
        return item.packageMode
          ? `- ${item.name}${item.cookingConversion ? ' (cru estimado)' : ''}: ${item.packageCount} ${option?.unit ?? 'pacotes'} × ${item.unitsPerPackage} ${item.unitLabel}/pacote = ${item.totalPackageUnits} ${item.unit}`
          : `- ${item.name}${item.cookingConversion ? ' (cru estimado)' : ''}: ${formatShoppingAmount(item.purchaseAmount)} ${option?.unit ?? item.unit} a comprar (exato: ${formatShoppingAmount(item.remaining)} ${item.unit})`;
      })
      .join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement('textarea');
        field.value = text;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.append(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('A cópia não está disponível neste dispositivo.');
      }
      showToast({ type: 'success', title: 'Lista de compras copiada!' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Não foi possível copiar a lista',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    }
  }

  function updatePackageCount(itemKey: string, rawValue: string, unitsPerPackage: number) {
    const parsed = rawValue === '' ? 0 : Math.max(0, Math.floor(Number(rawValue) || 0));
    setPackagePlans((current) => ({
      ...current,
      [itemKey]: { unitsPerPackage, packageCount: parsed },
    }));
  }

  function updateUnitsPerPackage(itemKey: string, rawValue: string) {
    const parsed = rawValue === '' ? 0 : Math.max(1, Math.floor(Number(rawValue) || 1));
    setPackagePlans((current) => ({
      ...current,
      [itemKey]: { unitsPerPackage: parsed, packageCount: null },
    }));
  }

  function updateTotalPackageUnits(itemKey: string, rawValue: string, unitsPerPackage: number) {
    const requested = rawValue === '' ? 0 : Math.max(0, Math.floor(Number(rawValue) || 0));
    const packageCount = requested === 0 ? 0 : Math.ceil(requested / unitsPerPackage);
    setPackagePlans((current) => ({
      ...current,
      [itemKey]: { unitsPerPackage, packageCount },
    }));
  }

  function updateRawConversionFactor(itemKey: string, rawValue: string) {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 3) return;
    setRawConversionFactors((current) => ({ ...current, [itemKey]: parsed }));
  }

  async function handleOpenMarketChecklist() {
    if (!userId || savingChecklist) return;
    const items: ShoppingChecklistInput[] = shoppingPlan
      .filter((item) => item.remaining > 0)
      .map((item) => ({
        item_key: item.key,
        name: item.name,
        purchase_quantity: item.purchaseAmount,
        purchase_unit: item.purchaseOption?.unit ?? item.unit,
        ...(item.cookingConversion ? {
          diet_quantity: item.dietRequired,
          raw_conversion_factor: item.conversionFactor,
          diet_unit: item.unit,
          conversion_note: `${item.dietNames.join(' / ')} · ${item.cookingConversion.cookedYield}`,
        } : {}),
        ...(item.packageMode ? {
          package_count: item.packageCount,
          units_per_package: item.unitsPerPackage,
          unit_label: item.unitLabel,
        } : {}),
      }));
    const invalidPackage = items.find((item) => item.package_count != null && (!Number.isInteger(item.package_count) || item.package_count < 1 || !Number.isInteger(item.units_per_package) || (item.units_per_package ?? 0) < 1));
    if (invalidPackage) {
      setInventoryError(`Informe uma quantidade positiva de pacotes e unidades por embalagem para ${invalidPackage.name}.`);
      return;
    }
    if (items.length === 0) {
      showToast({ type: 'info', title: 'Você já tem tudo o que precisa em casa.' });
      return;
    }
    setSavingChecklist(true);
    try {
      await saveShoppingChecklist(userId, shoppingPeriod, items);
      setShoppingOpen(false);
      navigate('/shopping');
    } catch (err) {
      setInventoryError(getShoppingChecklistErrorMessage(err));
    } finally {
      setSavingChecklist(false);
    }
  }

  if (loading) return <DietSkeleton />;
  if (error) return <ErrorState message={error} onRetry={() => void loadDiet()} />;

  // Modo Edição da Dieta
  if (editing) {
    return (
      <div className="space-y-5 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">
            Editar Dieta
          </h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(false)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveDiet()}
              className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Salvando...' : 'Salvar Dieta'}
            </button>
          </div>
        </div>

        {editorError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-bold text-red-500"
          >
            {editorError}
          </div>
        )}

        <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5">
          <div>
            <label
              htmlFor="diet-name"
              className="mb-1 block text-xs font-bold text-[var(--text-secondary)]"
            >
              Nome da dieta *
            </label>
            <input
              id="diet-name"
              type="text"
              value={editName}
              onChange={(e) => {
                setEditName(e.target.value);
                if (editorError) setEditorError(null);
              }}
              placeholder="Ex: Dieta Hipertrofia"
              className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm font-bold"
            />
          </div>

          <div>
            <label
              htmlFor="diet-desc"
              className="mb-1 block text-xs font-bold text-[var(--text-secondary)]"
            >
              Descrição (opcional)
            </label>
            <input
              id="diet-desc"
              type="text"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              placeholder="Objetivo calórico ou orientações gerais"
              className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm"
            />
          </div>
        </section>

        <section aria-label="Totais nutricionais atuais da dieta" className="efit-surface rounded-2xl border p-3">
          <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">Total diário estimado · usa a primeira opção de cada refeição alternativa</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[['Calorias', `${Math.round(editDailyTotals.calories)} kcal`], ['Proteínas', `${Math.round(editDailyTotals.protein * 10) / 10} g`], ['Carboidratos', `${Math.round(editDailyTotals.carbs * 10) / 10} g`], ['Gorduras', `${Math.round(editDailyTotals.fat * 10) / 10} g`]].map(([label, value]) => <div key={label} className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2"><p className="text-[10px] text-[var(--text-muted)]">{label}</p><p className="tabular-nums text-sm font-extrabold text-[var(--text-primary)]">{value}</p></div>)}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              Refeições ({editMeals.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Dica: use &ldquo;Nome - Opção A/B&rdquo; ou &ldquo;Nome - Opção 1/2&rdquo; para alternativas
              para agrupar opções no mesmo card.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const shouldExpand = !editMeals.every((meal) => expandedMeals[meal.localId]);
                setExpandedMeals(Object.fromEntries(editMeals.map((meal) => [meal.localId, shouldExpand])));
              }}
              className="touch-target rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-secondary)]"
            >
              {editMeals.length > 0 && editMeals.every((meal) => expandedMeals[meal.localId]) ? 'Recolher todas' : 'Expandir todas'}
            </button>
            <button
              type="button"
              onClick={addMeal}
              className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova Refeição
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {editMeals.map((meal, mIdx) => {
            const macros = summarizeMealMacros(meal);
            const MealIcon =
              MEAL_ICONS.find((item) => item.id === meal.icon)?.Icon ?? Utensils;
            return (
            <article
              key={meal.localId}
              className="efit-surface space-y-4 rounded-2xl border p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <button
                  type="button"
                  aria-expanded={Boolean(expandedMeals[meal.localId])}
                  aria-controls={`meal-editor-${meal.localId}`}
                  onClick={() => setExpandedMeals((prev) => ({
                    ...prev,
                    [meal.localId]: !prev[meal.localId],
                  }))}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left"
                >
                  <span className="efit-gradient grid h-10 w-10 shrink-0 place-items-center rounded-xl text-zinc-950">
                    <MealIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold text-[var(--text-primary)]">
                      {meal.name.trim() || `Refeição ${mIdx + 1}`}
                      <span className="ml-2 text-[10px] font-semibold uppercase text-emerald-500">Refeição {mIdx + 1}</span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                      <span>{macros.calories} kcal</span>
                      <span>Prot {macros.protein}g</span>
                      <span>Carb {macros.carbs}g</span>
                      <span>Gord {macros.fat}g</span>
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${expandedMeals[meal.localId] ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => duplicateMeal(mIdx)}
                    title="Duplicar refeição (criar opção)"
                    className="touch-target inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Duplicar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRemoveMeal(meal)}
                    aria-label={`Remover refeição ${meal.name}`}
                    className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              {expandedMeals[meal.localId] && (
                <div id={`meal-editor-${meal.localId}`} className="space-y-4 pt-1">

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    Nome da refeição
                  </label>
                  <input
                    type="text"
                    value={meal.name}
                    onChange={(e) =>
                      updateMeal(meal.localId, { name: e.target.value })
                    }
                    placeholder="Ex: Almoço - Opção 1"
                    className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-bold"
                  />
                  <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">Alternativas compartilham o mesmo horário e podem usar o sufixo “- Opção A/B” ou “- Opção 1/2”.</p>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={meal.time}
                    onChange={(e) =>
                      updateMeal(meal.localId, { time: e.target.value })
                    }
                    className="tabular-nums touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold"
                  />
                </div>
              </div>

              {/* Seletor visual de ícone */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  Ícone
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {MEAL_ICONS.map(({ id, label, Icon }) => {
                    const selected = meal.icon === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateMeal(meal.localId, { icon: id })}
                        className={`touch-target inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                          selected
                            ? 'efit-gradient border-transparent text-zinc-950'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                  Observação da refeição
                </label>
                <input
                  type="text"
                  value={meal.notes}
                  onChange={(e) =>
                    updateMeal(meal.localId, { notes: e.target.value })
                  }
                  placeholder="Opcional"
                  className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs"
                />
              </div>

              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={meal.trainingDaysOnly}
                  onChange={(event) => updateMeal(meal.localId, { trainingDaysOnly: event.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
                Apenas em dias de treino
                <span className="ml-auto text-[10px] font-normal text-[var(--text-muted)]">calculado pela Rotina Semanal</span>
              </label>

              {/* Categorias / ingredientes */}
              <div className="space-y-3">
                <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]"><input type="checkbox" checked={separateCarbohydrates} onChange={(e) => setSeparateCarbohydrates(e.target.checked)} className="accent-emerald-500" />Separar carboidratos <span className="text-[var(--text-muted)]">(opcional)</span></label>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => { setQuickPasteMeal(quickPasteMeal === meal.localId ? null : meal.localId); setQuickPasteError(null); }} className="touch-target inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-secondary)]"><Clipboard className="h-3.5 w-3.5"/>Colar lista rápida</button>
                  <span className="text-[10px] text-[var(--text-muted)]">Um item por linha, ex.: Frango grelhado 150g</span>
                </div>
                {quickPasteMeal === meal.localId && <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"><textarea rows={4} value={quickPasteText} onChange={(event) => setQuickPasteText(event.target.value)} placeholder={'Frango grelhado 150g\nArroz branco cozido 120g\nBrócolis cozido 80g'} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--text-primary)]"/>{quickPasteError && <p role="alert" className="text-xs text-red-500">{quickPasteError}</p>}<button type="button" onClick={() => addPastedIngredients(meal.localId)} className="touch-target efit-gradient rounded-lg px-3 text-xs font-bold text-zinc-950">Adicionar itens</button></div>}
                {meal.ingredients.map((ing) => (
                  <div
                    key={ing.localId}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={ing.category}
                        onChange={(e) =>
                          updateIngredientCategory(
                            meal.localId,
                            ing.localId,
                            e.target.value
                          )
                        }
                        placeholder="Categoria (ex: Carboidratos, Proteínas)"
                        className="h-9 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => duplicateIngredient(meal.localId, ing.localId)}
                        aria-label="Duplicar categoria e variantes"
                        className="touch-target flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-emerald-500"
                      ><Copy className="h-4 w-4" /></button>
                      <button
                        type="button"
                        onClick={() => removeIngredient(meal.localId, ing.localId)}
                        aria-label="Remover categoria"
                        className="touch-target flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {separateCarbohydrates && /^carboidratos/i.test(ing.category.trim()) && <label className="block text-[10px] font-semibold text-[var(--text-muted)]">Fonte do carboidrato (opcional)<select value={ing.carbohydrateSource ?? ''} onChange={(e) => setEditMeals((prev) => prev.map((item) => item.localId === meal.localId ? { ...item, ingredients: item.ingredients.map((ingredient) => ingredient.localId === ing.localId ? { ...ingredient, carbohydrateSource: e.target.value } : ingredient) } : item))} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"><option value="">Sem separação por fonte</option><option value="Grãos e cereais">Grãos e cereais</option><option value="Tubérculos">Tubérculos</option><option value="Frutas">Frutas</option><option value="Leguminosas">Leguminosas</option><option value="Outras fontes">Outras fontes</option></select></label>}
                    {ing.variants.map((v, vIdx) => (
                      <div
                        key={v.localId}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--text-muted)]">
                            Variante {vIdx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setDefaultVariant(meal.localId, ing.localId, v.localId)}
                              aria-pressed={v.is_default}
                              className={`min-h-9 rounded-full border px-2.5 text-[10px] font-bold ${v.is_default ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)]'}`}
                            >
                              {v.is_default ? 'Principal' : 'Usar como principal'}
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateVariant(meal.localId, ing.localId, v.localId)}
                              aria-label="Duplicar variante"
                              className="touch-target flex items-center justify-center text-xs text-[var(--text-muted)] hover:text-emerald-500"
                            ><Copy className="h-3.5 w-3.5" /></button>
                            <button
                              type="button"
                              disabled={ing.variants.length <= 1}
                              onClick={() => removeVariant(meal.localId, ing.localId, v.localId)}
                              aria-label="Remover variante"
                              className="touch-target flex items-center justify-center text-xs text-[var(--text-muted)] hover:text-red-500 disabled:opacity-30"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <input type="search" value={foodSearch[v.localId] ?? ''} onChange={(e) => setFoodSearch((prev) => ({ ...prev, [v.localId]: e.target.value }))} placeholder="Buscar na biblioteca nutricional" className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs" />
                          {foodSearch[v.localId]?.trim() && <div className="flex flex-wrap gap-1">{nutritionFoods.filter((food) => food.name.toLowerCase().includes(foodSearch[v.localId].toLowerCase())).slice(0, 6).map((food) => <button key={food.name} type="button" onClick={() => { const macros = scaleNutrition(food, v.quantity); updateVariant(meal.localId, ing.localId, v.localId, { name: food.name, unit: food.unit, ...macros, autoNutrition: true }); setFoodSearch((prev) => ({ ...prev, [v.localId]: '' })); }} className="touch-target max-w-full whitespace-normal rounded-lg border border-emerald-500/25 px-2 py-1 text-left text-[10px] leading-4 text-emerald-700 dark:text-emerald-300">{food.name}</button>)}</div>}
                          <p className="text-[10px] text-[var(--text-muted)]">Valores aproximados por alimento; ajuste manualmente se necessário.</p>
                        </div>

                        <div className="grid grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={v.name}
                            onChange={(e) => {
                              const name = e.target.value;
                              const canFill = v.autoNutrition || !hasNutrition(v);
                              const food = canFill ? findNutritionFood(name, v.unit) : undefined;
                              updateVariant(meal.localId, ing.localId, v.localId, {
                                name,
                                ...(food ? { ...scaleNutrition(food, v.quantity, v.unit), autoNutrition: true } : canFill ? { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, autoNutrition: false } : { autoNutrition: false }),
                              });
                            }}
                            placeholder="Alimento (ex: Aveia)"
                            className="col-span-6 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold"
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={v.quantity}
                            onChange={(e) =>
                              updateVariant(meal.localId, ing.localId, v.localId, {
                                quantity: Number(e.target.value) || 0,
                                ...(v.autoNutrition && findNutritionFood(v.name, v.unit) ? scaleNutrition(findNutritionFood(v.name, v.unit)!, Number(e.target.value) || 0, v.unit) : {}),
                              })
                            }
                            className="tabular-nums col-span-3 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-semibold"
                          />
                          <select
                            value={v.unit}
                            onChange={(e) => {
                              const unit = e.target.value as IngredientUnit;
                              const food = v.autoNutrition ? findNutritionFood(v.name, unit) : undefined;
                              updateVariant(meal.localId, ing.localId, v.localId, { unit, ...(food ? scaleNutrition(food, v.quantity, unit) : v.autoNutrition ? { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, autoNutrition: false } : {}) });
                            }}
                            className="col-span-3 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-bold"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <details className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-2">
                          <summary className="cursor-pointer list-none text-[10px] font-semibold text-[var(--text-secondary)]">{hasNutrition(v) ? `${v.calories} kcal · P ${v.protein_g}g · C ${v.carbs_g}g · G ${v.fat_g}g` : findNutritionFood(v.name, v.unit) ? 'Valores zerados para esta quantidade' : 'Macros não identificados · preencher manualmente'} <span className="ml-1 text-emerald-600 dark:text-emerald-400">Ajustar macros</span></summary>
                        <div className="mt-2 grid grid-cols-4 gap-1.5">
                          <label className="text-[10px] text-[var(--text-muted)]">
                            kcal
                            <input
                              type="number"
                              min={0}
                              value={v.calories}
                              onChange={(e) =>
                                updateVariant(meal.localId, ing.localId, v.localId, {
                                  calories: Number(e.target.value) || 0, autoNutrition: false,
                                })
                              }
                              className="tabular-nums mt-0.5 h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs"
                            />
                          </label>
                          <label className="text-[10px] text-[var(--text-muted)]">
                            Prot (g)
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              value={v.protein_g}
                              onChange={(e) =>
                                updateVariant(meal.localId, ing.localId, v.localId, {
                                  protein_g: Number(e.target.value) || 0, autoNutrition: false,
                                })
                              }
                              className="tabular-nums mt-0.5 h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs"
                            />
                          </label>
                          <label className="text-[10px] text-[var(--text-muted)]">
                            Carb (g)
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              value={v.carbs_g}
                              onChange={(e) =>
                                updateVariant(meal.localId, ing.localId, v.localId, {
                                  carbs_g: Number(e.target.value) || 0, autoNutrition: false,
                                })
                              }
                              className="tabular-nums mt-0.5 h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs"
                            />
                          </label>
                          <label className="text-[10px] text-[var(--text-muted)]">
                            Gord (g)
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              value={v.fat_g}
                              onChange={(e) =>
                                updateVariant(meal.localId, ing.localId, v.localId, {
                                  fat_g: Number(e.target.value) || 0, autoNutrition: false,
                                })
                              }
                              className="tabular-nums mt-0.5 h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs"
                            />
                          </label>
                        </div>
                        </details>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => addVariant(meal.localId, ing.localId)}
                      className="text-xs font-bold text-emerald-500 hover:underline"
                    >
                      + Adicionar variante
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => addIngredient(meal.localId)}
                  className="touch-target w-full rounded-xl border border-dashed border-[var(--border-strong)] py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-emerald-500 hover:text-emerald-500"
                >
                  + Adicionar categoria/ingrediente
                </button>
              </div>
                </div>
              )}
            </article>
            );
          })}
        </div>

        <ConfirmDialog
          open={Boolean(pendingRemoveMeal)}
          title="Remover refeição?"
          description={`Deseja remover "${pendingRemoveMeal?.name ?? ''}" desta dieta?`}
          confirmLabel="Remover refeição"
          onCancel={() => setPendingRemoveMeal(null)}
          onConfirm={() => {
            if (pendingRemoveMeal) {
              setEditMeals((prev) =>
                prev.filter((m) => m.localId !== pendingRemoveMeal.localId)
              );
            }
            setPendingRemoveMeal(null);
          }}
        />
      </div>
    );
  }

  // Estado vazio quando ainda não há dieta
  if (!diet) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
          Dieta
        </h1>
        <EmptyState
          icon={<Utensils className="h-6 w-6" />}
          title="Nenhuma dieta cadastrada"
          description="Monte suas refeições com opções, variantes, macros e lista de compras."
          action={
            <button
              type="button"
              onClick={() => openEditor(null)}
              className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Criar Dieta
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            {diet.name}
          </h1>
          {diet.description && (
            <p className="text-sm text-[var(--text-secondary)]">
              {diet.description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isManagedView && <button
            type="button"
            onClick={() => void openShoppingList()}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-sky-500/40"
          >
            <ShoppingCart className="h-4 w-4 text-sky-500" aria-hidden="true" />
            Lista de Compras
          </button>}
          {canEditPlan && <button
            type="button"
            onClick={() => openEditor(diet)}
            className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950 shadow-sm"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Editar
          </button>}
        </div>
      </div>

      {/* Aviso profissional obrigatório */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          As recomendações alimentares, macros e trocas exibidas têm caráter
          informativo e <strong>devem ser validadas por nutricionista</strong>.
        </p>
      </div>

      <section className="efit-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4" aria-label="Ação de consistência alimentar">
        <div className="flex items-center gap-3"><Flame className="h-5 w-5 shrink-0 fill-orange-500/20 text-orange-500" /><div><p className="text-sm font-bold text-[var(--text-primary)]">Dieta de hoje</p><p className="text-xs text-[var(--text-secondary)]">Registre sua consulta/interação para contar como ação real na ofensiva.</p></div></div>
      {!isManagedView && (streakError ? <button type="button" onClick={() => void refreshStreak()} className="touch-target text-xs font-bold text-red-500 underline">Erro ao carregar · tentar</button> : streak.todayCounted ? <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Ação de hoje contabilizada</span> : <button type="button" disabled={streakLoading || streakActionSaving} onClick={() => void registerDietInteraction()} className="touch-target rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 text-xs font-bold text-orange-600 disabled:opacity-50 dark:text-orange-300">{streakActionSaving ? 'Registrando…' : 'Registrar dieta de hoje'}</button>)}
      </section>

      {/* Resumo diário de calorias e macros */}
      <section className="grid grid-cols-4 gap-2">
        <div className="efit-surface rounded-2xl border p-3 text-center">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Calorias</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-[var(--text-primary)]">
            {dailyTotals.calories}
          </p>
        </div>
        <div className="efit-surface rounded-2xl border p-3 text-center">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Proteínas</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-emerald-500">
            {dailyTotals.protein}g
          </p>
        </div>
        <div className="efit-surface rounded-2xl border p-3 text-center">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Carbos</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-sky-500">
            {dailyTotals.carbs}g
          </p>
        </div>
        <div className="efit-surface rounded-2xl border p-3 text-center">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Gorduras</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-amber-500">
            {dailyTotals.fat}g
          </p>
        </div>
      </section>

      {/* Cards de refeição agrupados por "- Opção N" ou simples */}
      <div className="space-y-4">
        {isManagedView&&<p className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-[var(--text-secondary)]">Visualização profissional. As alterações são salvas na dieta do aluno, respeitando o vínculo ativo.</p>}
        {mealGroups.map((group) => (
          <MealCard
            key={group.key}
            group={group}
            selectedOptionIndex={selectedOptions[group.key] ?? 0}
            onSelectOptionIndex={(idx) =>
              { setSelectedOptions((prev) => ({ ...prev, [group.key]: idx })); const chosen=group.options[idx]?.meal; if(userId && diet && chosen) void saveDietActiveChoice(userId,diet.id,group.key,chosen.id,Object.fromEntries(chosen.ingredients.flatMap((ing)=>selectedVariants[ing.id]?[[ing.id,selectedVariants[ing.id]]]:[]))).catch(()=>showToast({type:'error',title:'Opção não sincronizada',description:'Sua seleção foi mantida neste aparelho.'})); }
            }
            selectedVariants={selectedVariants}
            onEditMeal={(mealId) => openEditor(diet, mealId)}
            onSelectVariant={(ingId, varId) => { const next={...selectedVariants,[ingId]:varId}; setSelectedVariants(next); const meal=group.options[Math.min(selectedOptions[group.key]??0,group.options.length-1)]?.meal; if(userId && diet && meal) void saveDietActiveChoice(userId,diet.id,group.key,meal.id,Object.fromEntries(meal.ingredients.flatMap((ing)=>next[ing.id]?[[ing.id,next[ing.id]]]:[]))).catch(()=>showToast({type:'error',title:'Variante não sincronizada',description:'Sua escolha foi mantida neste aparelho.'})); }}
            compliance={mealLogs.filter((log) => log.meal_id === group.options[Math.min(selectedOptions[group.key]??0,group.options.length-1)]?.meal.id && log.consumed_date === new Date().toISOString().slice(0,10))[0] ?? null}
            uploadingPhoto={photoBusyMealId === group.options[Math.min(selectedOptions[group.key]??0,group.options.length-1)]?.meal.id}
            onLogPhoto={isManagedView ? undefined : (meal,file)=>void handleMealPhoto(meal,file)}
          />
        ))}
      </div>

      {/* Modal de Lista de Compras */}
      {shoppingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lista de Compras"
          className="px-safe fixed inset-0 z-50 flex items-end justify-center bg-black/60 pt-safe pb-safe backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="efit-surface flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  Lista de Compras
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShoppingOpen(false)}
                aria-label="Fechar lista de compras"
                className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Considera uma alternativa por refeição e as variantes escolhidas. {familyDietItems.length ? `Inclui também ${new Set(familyDietItems.map((item) => item.member_id)).size} familiar(es) vinculado(s).` : 'Convide familiares no Perfil para somar as dietas deles.'}
            </p>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
              <p className="min-w-0 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {trainingDaysPerWeek > 0
                  ? `Refeições “apenas em dias de treino” usam ${trainingDaysPerWeek} ${trainingDaysPerWeek === 1 ? 'dia' : 'dias'} de treino por semana da sua rotina.`
                  : 'Sua rotina semanal não tem dias de treino configurados; refeições exclusivas de treino não serão somadas.'}
              </p>
              <button type="button" onClick={() => navigate('/weekly-routine')} className="touch-target shrink-0 rounded-lg px-2 text-[11px] font-bold text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400">
                Ajustar rotina
              </button>
            </div>

            <div
              className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-elevated)] p-1"
              aria-label="Período da lista"
            >
              {[
                { days: 7 as const, label: 'Semana · 7 dias' },
                { days: 30 as const, label: 'Mês · 30 dias' },
              ].map(({ days, label }) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={shoppingPeriod === days}
                  onClick={() => {
                    setShoppingPeriod(days);
                    setPackagePlans((current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, { ...value, packageCount: null }])));
                  }}
                  className={`touch-target rounded-lg px-2 text-xs font-bold ${
                    shoppingPeriod === days
                      ? 'efit-gradient text-zinc-950'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {inventoryError && (
              <p
                role="alert"
                className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600"
              >
                {inventoryError}
              </p>
            )}

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {inventoryLoading ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Carregando estoque salvo...
                </p>
              ) : shoppingPlan.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Nenhum ingrediente na dieta atual.
                </p>
              ) : (
                shoppingPlan.map((item) => {
                  const inputMode = inventoryInputMode[item.key] ?? 'quantity';
                  const packageReference = item.packageReference;
                  const inventoryPackageSize = item.unit === 'un' ? item.unitsPerPackage : packageReference?.size ?? 1;
                  const isPackageMode = inputMode === 'package' && (item.unit === 'un' || Boolean(packageReference));
                  const inventoryInput = isPackageMode
                    ? item.owned / inventoryPackageSize
                    : item.owned;

                  return (
                    <article
                      key={item.key}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-xs font-bold text-[var(--text-primary)]">
                            {item.name}{item.cookingConversion ? ' · cru estimado' : ''}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Necessário: {item.required.toLocaleString('pt-BR')} {item.unit}
                            {item.category ? ` · ${item.category}` : ''}
                          </p>
                          {item.cookingConversion && (
                            <div className="mt-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2.5">
                              <p className="text-[10px] leading-relaxed text-[var(--text-secondary)]">
                                Dieta: {formatShoppingAmount(item.dietRequired)} {item.unit} de {item.dietNames.join(' / ')}. Compra estimada: {formatShoppingAmount(item.required)} {item.unit} cru ({item.cookingConversion.cookedYield}).
                              </p>
                              <label className="mt-2 flex max-w-[16rem] items-center gap-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                                Fator cru/cozido
                                <input type="number" min="0.1" max="3" step="0.01" inputMode="decimal" aria-label={`Fator cru sobre cozido de ${item.name}`} value={item.conversionFactor.toFixed(2)} onChange={(event) => updateRawConversionFactor(item.key, event.target.value)} className="h-9 w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-bold text-[var(--text-primary)]" />
                              </label>
                              <p className="mt-1 text-[9px] leading-relaxed text-[var(--text-muted)]">Estimativa culinária. Ajuste conforme seu rendimento; será salva ao gerar o checklist.</p>
                            </div>
                          )}
                          {item.trainingQuantity > 0 && (
                            <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
                              Inclui {formatShoppingAmount(item.quantity)} {item.unit}/dia nas demais refeições + {formatShoppingAmount(item.trainingQuantity)} {item.unit}/dia de treino × {trainingDaysPerWeek} dias/semana.
                            </p>
                          )}
                          <label className="mt-2 block max-w-full text-[10px] font-semibold text-[var(--text-secondary)]">
                            Comprar em
                            <select
                              aria-label={`Forma de compra de ${item.name}`}
                              value={item.purchaseOption?.id ?? item.unit}
                              onChange={(event) => setPurchaseUnits((current) => ({ ...current, [item.key]: event.target.value }))}
                              className="mt-1 h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 pr-8 text-xs text-[var(--text-primary)] sm:max-w-[min(52vw,18rem)]"
                            >
                              {item.purchaseOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                            </select>
                          </label>
                          {item.packageMode && (
                            <div className="mt-2 grid max-w-full grid-cols-2 gap-2 sm:max-w-[min(72vw,25rem)]">
                              <label className="text-[10px] font-semibold text-[var(--text-secondary)]">
                                Pacotes
                                <input type="number" min="0" step="1" inputMode="numeric" value={item.packageCount} onChange={(event) => updatePackageCount(item.key, event.target.value, item.unitsPerPackage)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-bold text-[var(--text-primary)]" />
                              </label>
                              <label className="text-[10px] font-semibold text-[var(--text-secondary)]">
                                Unidades/embalagem
                                <input type="number" min="1" step="1" inputMode="numeric" value={item.unitsPerPackage} onChange={(event) => updateUnitsPerPackage(item.key, event.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-bold text-[var(--text-primary)]" />
                              </label>
                              <label className="col-span-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                                Total de {item.unitLabel}
                                <input type="number" min="0" step="1" inputMode="numeric" value={item.totalPackageUnits ?? 0} onChange={(event) => updateTotalPackageUnits(item.key, event.target.value, item.unitsPerPackage)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-bold text-[var(--text-primary)]" />
                                <span className="mt-1 block font-normal text-[var(--text-muted)]">Total calculado por pacotes × unidades por embalagem; ao ajustar o total, arredondamos para pacotes inteiros.</span>
                              </label>
                            </div>
                          )}
                        </div>
                        <label className="w-full text-[10px] font-semibold text-[var(--text-secondary)] sm:w-auto sm:min-w-[9rem] sm:max-w-[11rem] sm:shrink-0">
                          Já tenho
                          {(packageReference || item.unit === 'un') && (
                            <select
                              aria-label={`Unidade do estoque de ${item.name}`}
                              value={inputMode}
                              onChange={(e) =>
                                setInventoryInputMode((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.value as 'quantity' | 'package',
                                }))
                              }
                              className="mt-1 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 pr-7 text-[10px] text-[var(--text-primary)]"
                            >
                              <option value="quantity">Em {item.unit}</option>
                              <option value="package">Em {item.unit === 'un' ? packageReference?.label ?? 'pacotes' : packageReference?.label ?? 'pacotes'} ({inventoryPackageSize} {item.unit === 'un' ? item.unitLabel : item.unit}/embalagem)</option>
                            </select>
                          )}
                          <span className="mt-1 flex min-w-0 items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              inputMode="decimal"
                              value={inventoryInput || ''}
                              onBlur={() => { if (userId) void recordAppActivity('shopping', userId, '/diet').catch(() => undefined); }}
                              onChange={(e) =>
                                updateInventory(
                                  item.key,
                                  e.target.value,
                                  isPackageMode ? inventoryPackageSize : 1
                                )
                              }
                              placeholder="0"
                              aria-label={`Quanto de ${item.name} já tenho em casa?`}
                              className="h-10 w-28 max-w-[65%] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                            />
                            <span>
                              {isPackageMode ? packageReference?.label ?? 'pacote(s)' : item.unit}
                            </span>
                          </span>
                        </label>
                      </div>
                      {item.remaining > 0 ? (
                        <div className="mt-2 rounded-lg bg-sky-500/10 px-2.5 py-2 text-[11px] text-sky-700 dark:text-sky-300">
                          Faltam{' '}
                          <strong>
                            {item.remaining.toLocaleString('pt-BR')} {item.unit}
                          </strong>{' '}
                          para o período.
                          <span className="mt-0.5 block">
                            Forma selecionada: <strong>{formatShoppingAmount(item.purchaseAmount)} {item.purchaseOption?.unit ?? item.unit}</strong>.
                          </span>
                          {item.packageMode && item.totalPackageUnits != null && (
                            <span className="mt-0.5 block">
                              Cada embalagem leva {item.unitsPerPackage} {item.unitLabel}; os pacotes selecionados somam {item.totalPackageUnits} {item.unit}.
                              {item.totalPackageUnits > item.remaining ? ` Você levará ${item.totalPackageUnits - item.remaining} ${item.unit} a mais que o necessário.` : item.totalPackageUnits < item.remaining ? ` Ainda faltam ${item.remaining - item.totalPackageUnits} ${item.unit} para cobrir a necessidade.` : ''}
                            </span>
                          )}
                          {packageReference && item.unit !== 'un' && (
                            <span className="mt-0.5 block">
                              Equivale a {item.packageCount}{' '}
                              {packageReference.label}
                              {item.packageCount > 1 ? 's' : ''} de{' '}
                              {packageReference.size} {item.unit}.
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Estoque suficiente · 0 {item.unit} a comprar
                        </p>
                      )}
                    </article>
                  );
                })
              )}
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleCopyShoppingList()}
                className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)]"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copiar lista
              </button>
              <button
                type="button"
                disabled={savingChecklist || inventoryLoading || shoppingPlan.every((item) => item.remaining <= 0)}
                onClick={() => void handleOpenMarketChecklist()}
                className="touch-target efit-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold text-zinc-950 disabled:opacity-50"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                {savingChecklist ? 'Preparando checklist…' : 'Checklist do mercado'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
