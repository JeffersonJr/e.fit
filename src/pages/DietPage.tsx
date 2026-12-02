import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Plus,
  Save,
  ShoppingCart,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  computeMealMacros,
  groupDietMeals,
  MEAL_ICONS,
  MealCard,
} from '@/components/MealCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  getActiveDiet,
  saveDiet,
  type SaveDietMealInput,
} from '@/services/dietService';
import { createId } from '@/services/localStore';
import { NUTRITION_LIBRARY, scaleNutrition } from '@/data/nutritionLibrary';
import type { Diet, IngredientUnit } from '@/types';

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
  ingredients: EditableIngredient[];
}

const UNITS: IngredientUnit[] = ['g', 'ml', 'un', 'col'];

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
    ingredients: [createDefaultIngredient()],
  };
}

export function DietPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();

  const [diet, setDiet] = useState<Diet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Estado local de visualização (opções de refeição e variantes de ingrediente)
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  // Lista de compras
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [checkedShopping, setCheckedShopping] = useState<Record<string, boolean>>({});

  // Editor de dieta
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMeals, setEditMeals] = useState<EditableMeal[]>([]);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingRemoveMeal, setPendingRemoveMeal] =
    useState<EditableMeal | null>(null);
  const [separateCarbohydrates, setSeparateCarbohydrates] = useState(false);
  const [foodSearch, setFoodSearch] = useState<Record<string, string>>({});

  const loadDiet = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getActiveDiet(userId);
      setDiet(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dieta.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadDiet();
  }, [loadDiet]);

  const mealGroups = useMemo(
    () => (diet ? groupDietMeals(diet.meals) : []),
    [diet]
  );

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
      { name: string; quantity: number; unit: IngredientUnit; category: string }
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

        const key = `${active.name.trim().toLowerCase()}__${active.unit}`;
        const existing = map.get(key);
        if (existing) {
          existing.quantity += Number(active.quantity || 0);
        } else {
          map.set(key, {
            name: active.name.trim(),
            quantity: Number(active.quantity || 0),
            unit: active.unit,
            category: ing.category,
          });
        }
      }
    }

    return Array.from(map.values());
  }, [mealGroups, selectedOptions, selectedVariants]);

  function openEditor(sourceDiet: Diet | null) {
    setEditorError(null);
    setSeparateCarbohydrates(false);
    setFoodSearch({});
    if (sourceDiet) {
      setEditName(sourceDiet.name);
      setEditDescription(sourceDiet.description ?? '');
      setEditMeals(
        sourceDiet.meals.map((m) => ({
          localId: m.id || createId(),
          name: m.name,
          time: m.time,
          icon: m.icon,
          notes: m.notes ?? '',
          ingredients: m.ingredients.map((ing) => ({
            localId: ing.id || createId(),
            category: ing.category.replace(/\s*·\s*Fonte:.*$/i, ''),
            carbohydrateSource: ing.category.match(/\s*·\s*Fonte:\s*(.*)$/i)?.[1] ?? '',
            variants: ing.variants.map((v) => ({
              localId: v.id || createId(),
              name: v.name,
              quantity: v.quantity,
              unit: v.unit,
              calories: v.calories,
              protein_g: v.protein_g,
              carbs_g: v.carbs_g,
              fat_g: v.fat_g,
              is_default: v.is_default,
              autoNutrition: false,
            })),
          })),
        }))
      );
    } else {
      setEditName('Minha Dieta');
      setEditDescription('');
      setEditMeals([createDefaultMeal()]);
    }
    setEditing(true);
  }

  function addMeal() {
    setEditMeals((prev) => [...prev, createDefaultMeal()]);
  }

  function duplicateMeal(idx: number) {
    setEditMeals((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const optionMatch = target.name.match(/^(.*?)\s*-\s*Opção\s+(\d+)$/i);
      const baseName = optionMatch?.[1]?.trim() || target.name.trim();
      const highestOption = prev.reduce((highest, meal) => {
        const match = meal.name.match(/^(.*?)\s*-\s*Opção\s+(\d+)$/i);
        return match?.[1]?.trim().toLowerCase() === baseName.toLowerCase()
          ? Math.max(highest, Number(match[2]))
          : highest;
      }, 0);
      const nextOptionName = `${baseName} - Opção ${highestOption + 1}`;
      const copy: EditableMeal = {
        ...target,
        localId: createId(),
        name: nextOptionName,
        ingredients: target.ingredients.map((ing) => ({
          ...ing,
          localId: createId(),
          variants: ing.variants.map((v) => ({ ...v, localId: createId() })),
        })),
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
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
                      variants: ing.variants.filter((v) => v.localId !== varLocalId),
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
      ingredients: m.ingredients.map((ing) => ({
        category: `${ing.category.trim() || 'Outros'}${separateCarbohydrates && ing.carbohydrateSource?.trim() ? ` · Fonte: ${ing.carbohydrateSource.trim()}` : ing.carbohydrateSource?.trim() ? ` · Fonte: ${ing.carbohydrateSource.trim()}` : ''}`,
        variants: ing.variants
          .filter((v) => v.name.trim().length > 0)
          .map((v, idx) => ({
            name: v.name.trim(),
            quantity: Math.max(0, Number(v.quantity) || 0),
            unit: v.unit,
            calories: Math.max(0, Number(v.calories) || 0),
            protein_g: Math.max(0, Number(v.protein_g) || 0),
            carbs_g: Math.max(0, Number(v.carbs_g) || 0),
            fat_g: Math.max(0, Number(v.fat_g) || 0),
            is_default: idx === 0 ? true : v.is_default,
          })),
      })),
    }));

    setEditorError(null);
    setSaving(true);
    try {
      const saved = await saveDiet(userId, {
        id: diet?.id,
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
    if (shoppingItems.length === 0) {
      showToast({ type: 'info', title: 'A lista de compras está vazia.' });
      return;
    }
    const text = shoppingItems
      .map((item) => `- ${item.name}: ${item.quantity} ${item.unit} (${item.category})`)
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

  if (loading) return <LoadingState message="Carregando sua dieta..." />;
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              Refeições ({editMeals.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Dica: use &ldquo;Nome - Opção 1&rdquo; e &ldquo;Nome - Opção 2&rdquo;
              para agrupar opções no mesmo card.
            </p>
          </div>
          <button
            type="button"
            onClick={addMeal}
            className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova Refeição
          </button>
        </div>

        <div className="space-y-4">
          {editMeals.map((meal, mIdx) => (
            <article
              key={meal.localId}
              className="efit-surface space-y-4 rounded-2xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <span className="text-xs font-extrabold text-emerald-500 uppercase">
                  Refeição {mIdx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => duplicateMeal(mIdx)}
                    title="Duplicar refeição (criar opção)"
                    className="touch-target inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Duplicar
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

              {/* Categorias / ingredientes */}
              <div className="space-y-3">
                <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]"><input type="checkbox" checked={separateCarbohydrates} onChange={(e) => setSeparateCarbohydrates(e.target.checked)} className="accent-emerald-500" />Separar carboidratos <span className="text-[var(--text-muted)]">(opcional)</span></label>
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
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--text-muted)]">
                            Variante {vIdx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={ing.variants.length <= 1}
                            onClick={() =>
                              removeVariant(meal.localId, ing.localId, v.localId)
                            }
                            aria-label="Remover variante"
                            className="text-xs text-[var(--text-muted)] hover:text-red-500 disabled:opacity-30"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <input type="search" value={foodSearch[v.localId] ?? ''} onChange={(e) => setFoodSearch((prev) => ({ ...prev, [v.localId]: e.target.value }))} placeholder="Buscar na biblioteca nutricional" className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs" />
                          {foodSearch[v.localId]?.trim() && <div className="flex flex-wrap gap-1">{NUTRITION_LIBRARY.filter((food) => food.name.toLowerCase().includes(foodSearch[v.localId].toLowerCase())).slice(0, 5).map((food) => <button key={food.name} type="button" onClick={() => { const macros = scaleNutrition(food, v.quantity); updateVariant(meal.localId, ing.localId, v.localId, { name: food.name, unit: food.unit, ...macros, autoNutrition: true }); setFoodSearch((prev) => ({ ...prev, [v.localId]: '' })); }} className="rounded-lg border border-emerald-500/25 px-2 py-1 text-[10px] text-emerald-600">{food.name}</button>)}</div>}
                          <p className="text-[10px] text-[var(--text-muted)]">Valores aproximados por alimento; ajuste manualmente se necessário.</p>
                        </div>

                        <div className="grid grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={v.name}
                            onChange={(e) =>
                              updateVariant(meal.localId, ing.localId, v.localId, {
                                name: e.target.value, autoNutrition: false,
                              })
                            }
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
                                ...(v.autoNutrition ? scaleNutrition(NUTRITION_LIBRARY.find((food) => food.name === v.name)!, Number(e.target.value) || 0) : {}),
                              })
                            }
                            className="tabular-nums col-span-3 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-semibold"
                          />
                          <select
                            value={v.unit}
                            onChange={(e) =>
                              updateVariant(meal.localId, ing.localId, v.localId, {
                                unit: e.target.value as IngredientUnit,
                              })
                            }
                            className="col-span-3 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-bold"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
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
            </article>
          ))}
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
          <button
            type="button"
            onClick={() => setShoppingOpen(true)}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-sky-500/40"
          >
            <ShoppingCart className="h-4 w-4 text-sky-500" aria-hidden="true" />
            Lista de Compras
          </button>
          <button
            type="button"
            onClick={() => openEditor(diet)}
            className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950 shadow-sm"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Editar
          </button>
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
        {mealGroups.map((group) => (
          <MealCard
            key={group.key}
            group={group}
            selectedOptionIndex={selectedOptions[group.key] ?? 0}
            onSelectOptionIndex={(idx) =>
              setSelectedOptions((prev) => ({ ...prev, [group.key]: idx }))
            }
            selectedVariants={selectedVariants}
            onSelectVariant={(ingId, varId) =>
              setSelectedVariants((prev) => ({ ...prev, [ingId]: varId }))
            }
          />
        ))}
      </div>

      {/* Modal de Lista de Compras */}
      {shoppingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lista de Compras"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="efit-surface flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl border p-5 shadow-2xl sm:rounded-3xl">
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
              Consolidado com base nas opções e variantes selecionadas.
            </p>

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
              {shoppingItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Nenhum ingrediente na dieta atual.
                </p>
              ) : (
                shoppingItems.map((item) => {
                  const key = `${item.name}-${item.unit}`;
                  const checked = Boolean(checkedShopping[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setCheckedShopping((prev) => ({
                          ...prev,
                          [key]: !checked,
                        }))
                      }
                      className={`touch-target flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs ${
                        checked
                          ? 'border-emerald-500/30 bg-emerald-500/10 opacity-65 line-through'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded border ${
                            checked
                              ? 'efit-gradient border-transparent text-zinc-950'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                        {item.name}
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--text-secondary)]">
                        {item.quantity} {item.unit}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleCopyShoppingList()}
              className="touch-target efit-gradient mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-zinc-950"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copiar Lista
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
