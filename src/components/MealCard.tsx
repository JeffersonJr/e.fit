import {
  Apple,
  ArrowLeftRight,
  ChevronDown,
  Clock,
  Coffee,
  Dumbbell,
  Edit3,
  Moon,
  Sun,
  Utensils,
} from 'lucide-react';
import { useState } from 'react';
import { findEquivalents } from '@/data/foodEquivalents';
import type { DietMeal, IngredientVariant } from '@/types';

export const MEAL_ICONS = [
  { id: 'coffee', label: 'Café', Icon: Coffee },
  { id: 'sun', label: 'Dia', Icon: Sun },
  { id: 'utensils', label: 'Refeição', Icon: Utensils },
  { id: 'apple', label: 'Lanche', Icon: Apple },
  { id: 'dumbbell', label: 'Pré/Pós-Treino', Icon: Dumbbell },
  { id: 'moon', label: 'Noite', Icon: Moon },
] as const;

export function getMealIconComponent(iconId: string) {
  return MEAL_ICONS.find((m) => m.id === iconId)?.Icon ?? Utensils;
}

export interface MealOptionItem {
  optionLabel: string;
  meal: DietMeal;
}

export interface MealGroup {
  key: string;
  baseName: string;
  isOptionGroup: boolean;
  options: MealOptionItem[];
}

const OPTION_PATTERN = /^(.+?)\s*-\s*Opção\s+([a-z]|\d+)$/i;

function formatOptionLabel(optionNumber: string): string {
  return `Opção ${/^\d+$/.test(optionNumber) ? optionNumber : optionNumber.toLocaleUpperCase('pt-BR')}`;
}

function optionRank(label: string): number {
  const match = label.match(/(\d+)/);
  if (match) return Number(match[1]);
  const letter = label.match(/([A-Z])$/i)?.[1]?.toLocaleUpperCase('pt-BR');
  return letter ? letter.charCodeAt(0) - 64 : Number.MAX_SAFE_INTEGER;
}

/**
 * Agrupa refeições que seguem o padrão "Nome - Opção 1", "Nome - Opção 2" etc.
 * Refeições fora do padrão permanecem como cards simples sem pílulas.
 */
export function groupDietMeals(meals: DietMeal[]): MealGroup[] {
  const groups: MealGroup[] = [];
  const groupIndexByBase = new Map<string, number>();

  for (const meal of meals) {
    const match = meal.name.trim().match(OPTION_PATTERN);
    if (match) {
      const baseName = match[1].trim();
      const optionLabel = formatOptionLabel(match[2]);
      const normalizedKey = baseName.toLowerCase();
      const existingIdx = groupIndexByBase.get(normalizedKey);

      if (existingIdx !== undefined) {
        groups[existingIdx].options.push({ optionLabel, meal });
      } else {
        groupIndexByBase.set(normalizedKey, groups.length);
        groups.push({
          key: `group-${normalizedKey}-${meal.id}`,
          baseName,
          isOptionGroup: true,
          options: [{ optionLabel, meal }],
        });
      }
    } else {
      groups.push({
        key: `single-${meal.id}`,
        baseName: meal.name,
        isOptionGroup: false,
        options: [{ optionLabel: '', meal }],
      });
    }
  }

  for (const group of groups) {
    if (group.isOptionGroup) {
      group.options.sort((a, b) => optionRank(a.optionLabel) - optionRank(b.optionLabel));
    }
  }

  return groups;
}

export function computeMealMacros(
  meal: DietMeal,
  selectedVariants: Record<string, string>
) {
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;

  for (const ing of meal.ingredients) {
    const chosenId =
      selectedVariants[ing.id] ??
      ing.variants.find((v) => v.is_default)?.id ??
      ing.variants[0]?.id;
    const active =
      ing.variants.find((v) => v.id === chosenId) ?? ing.variants[0];
    if (active) {
      calories += Number(active.calories || 0);
      protein += Number(active.protein_g || 0);
      carbs += Number(active.carbs_g || 0);
      fat += Number(active.fat_g || 0);
    }
  }

  return {
    calories: Math.round(calories),
    protein: Math.round(protein * 10) / 10,
    carbs: Math.round(carbs * 10) / 10,
    fat: Math.round(fat * 10) / 10,
  };
}

interface MealCardProps {
  group: MealGroup;
  selectedOptionIndex: number;
  onSelectOptionIndex: (index: number) => void;
  selectedVariants: Record<string, string>;
  onSelectVariant: (ingredientId: string, variantId: string) => void;
  onEditMeal?: (mealId: string) => void;
}

export function MealCard({
  group,
  selectedOptionIndex,
  onSelectOptionIndex,
  selectedVariants,
  onSelectVariant,
  onEditMeal,
}: MealCardProps) {
  const [equivalentsForId, setEquivalentsForId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const safeIdx = Math.min(selectedOptionIndex, group.options.length - 1);
  const currentOption = group.options[safeIdx] ?? group.options[0];
  const meal = currentOption.meal;

  const Icon = getMealIconComponent(meal.icon);
  const itemCount = meal.ingredients.length;
  const macros = computeMealMacros(meal, selectedVariants);

  function getActiveVariant(
    ingredientId: string,
    variants: IngredientVariant[]
  ): IngredientVariant | undefined {
    const chosenId =
      selectedVariants[ingredientId] ??
      variants.find((v) => v.is_default)?.id ??
      variants[0]?.id;
    return variants.find((v) => v.id === chosenId) ?? variants[0];
  }

  return (
    <article className="efit-surface rounded-2xl border p-4 sm:p-5">
      {/* Topo: nome-base, horário, ícone e quantidade de itens da opção selecionada */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button type="button" aria-expanded={expanded} aria-controls={`meal-content-${group.key}`} onClick={() => setExpanded((value) => !value)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold text-[var(--text-primary)]">
              {group.baseName}
            </span>
            <span className="tabular-nums mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {meal.time}
              </span>
              <span>·</span>
              <span>
                {itemCount} {itemCount === 1 ? 'item' : 'itens'}
              </span>
            </span>
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>

        {/* Macros da refeição */}
        <div className="flex flex-wrap items-center gap-1.5">
          {macros.calories > 0 && <div className="tabular-nums flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="rounded-lg bg-[var(--bg-elevated)] px-2 py-1 text-[var(--text-primary)]">
              {macros.calories} kcal
            </span>
            <span className="rounded-lg bg-emerald-500/10 px-2 py-1 text-emerald-500">
              P {macros.protein}g
            </span>
            <span className="rounded-lg bg-sky-500/10 px-2 py-1 text-sky-500">
              C {macros.carbs}g
            </span>
            <span className="rounded-lg bg-amber-500/10 px-2 py-1 text-amber-500">
              G {macros.fat}g
            </span>
          </div>}
          {onEditMeal && <button type="button" onClick={() => onEditMeal(meal.id)} aria-label={`Editar ${meal.name}`} title="Editar esta refeição" className="touch-target inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-emerald-600"><Edit3 className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Editar</span></button>}
        </div>
      </div>

      {/* Pílulas horizontais para grupos "- Opção N" (estado local apenas) */}
      {group.isOptionGroup && (
        <div
          role="tablist"
          aria-label={`Opções de ${group.baseName}`}
          className="horizontal-chip-list -mx-1 mt-3 flex snap-x gap-2 overflow-x-auto px-1 pb-2"
        >
          {group.options.map((opt, idx) => {
            const isSelected = idx === safeIdx;
            return (
              <button
                key={opt.meal.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectOptionIndex(idx)}
                className={`touch-target inline-flex shrink-0 snap-start items-center whitespace-nowrap rounded-full px-3.5 py-2 text-xs leading-4 font-bold transition-colors ${
                  isSelected
                    ? 'efit-gradient text-zinc-950 shadow-xs'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.optionLabel}
              </button>
            );
          })}
        </div>
      )}

      <div id={`meal-content-${group.key}`} hidden={!expanded}>
      {meal.notes && (
        <p className="mt-3 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          {meal.notes}
        </p>
      )}

      {/* Ingredientes e variantes */}
      <div className="mt-4 space-y-3">
        {meal.ingredients.map((ing) => {
          const activeVariant = getActiveVariant(ing.id, ing.variants);
          const showEquiv = equivalentsForId === ing.id;
          const equivalents =
            showEquiv && activeVariant
              ? findEquivalents(
                  ing.category,
                  activeVariant.name,
                  activeVariant.calories || 150
                )
              : [];

          return (
            <div key={ing.id} className="rounded-xl bg-[var(--bg-elevated)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-[var(--text-muted)] uppercase">
                  {ing.category}
                </span>

                <div className="flex items-center gap-2">
                  {activeVariant && (
                    <span className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                      {activeVariant.name} · {activeVariant.quantity}{' '}
                      {activeVariant.unit}
                    </span>
                  )}
                  {activeVariant && (
                    <button
                      type="button"
                      onClick={() =>
                        setEquivalentsForId((prev) =>
                          prev === ing.id ? null : ing.id
                        )
                      }
                      title="Ver trocas equivalentes"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-sky-500 hover:bg-sky-500/10"
                    >
                      <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                      Trocas
                    </button>
                  )}
                </div>
              </div>

              {ing.variants.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ing.variants.map((variant) => {
                    const isSelected = variant.id === activeVariant?.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => onSelectVariant(ing.id, variant.id)}
                        className={`tabular-nums rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'efit-gradient text-zinc-950'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {variant.name} ({variant.quantity} {variant.unit})
                      </button>
                    );
                  })}
                </div>
              )}

              {showEquiv && equivalents.length > 0 && (
                <div className="mt-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 p-2.5 text-[11px]">
                  <p className="font-bold text-sky-500">
                    Trocas equivalentes aproximadas:
                  </p>
                  <ul className="tabular-nums mt-1 space-y-0.5 text-[var(--text-secondary)]">
                    {equivalents.map((eq) => (
                      <li key={eq.name}>
                        • {eq.name}: {eq.quantity} {eq.unit} ({eq.calories} kcal ·{' '}
                        P {eq.protein_g}g / C {eq.carbs_g}g / G {eq.fat_g}g)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
      </div>
    </article>
  );
}
