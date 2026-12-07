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
  Camera,
  CheckCircle2,
  LoaderCircle,
} from 'lucide-react';
import { useState } from 'react';
import { findEquivalents } from '@/data/foodEquivalents';
import type { DietMeal, IngredientVariant } from '@/types';
import type { MealComplianceLog } from '@/services/mealComplianceService';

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
          key: `group-${normalizedKey}`,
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
  compliance?: MealComplianceLog | null;
  uploadingPhoto?: boolean;
  onLogPhoto?: (meal: DietMeal, file: File) => void;
}

export function MealCard({
  group,
  selectedOptionIndex,
  onSelectOptionIndex,
  selectedVariants,
  onSelectVariant,
  onEditMeal,
  compliance,
  uploadingPhoto = false,
  onLogPhoto,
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
    <article className="efit-surface space-y-3 rounded-2xl border p-4 sm:p-5">
      {/* Cabeçalho: o título ocupa sua própria linha e não disputa espaço com macros. */}
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <h3 className="min-w-0 flex-1 break-words pt-0.5 text-base leading-snug font-extrabold text-[var(--text-primary)] sm:text-lg">
          {group.baseName}
        </h3>
        {onEditMeal && <button type="button" onClick={() => onEditMeal(meal.id)} aria-label={`Editar ${meal.name}`} title="Editar esta refeição" className="touch-target inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-emerald-600"><Edit3 className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Editar refeição</span></button>}
      </div>

      {/* Metadados e controle de expansão permanecem em uma faixa independente. */}
      <button type="button" aria-expanded={expanded} aria-controls={`meal-content-${group.key}`} aria-label={`${expanded ? 'Recolher' : 'Expandir'} ${group.baseName}`} onClick={() => setExpanded((value) => !value)} className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-left">
        <span className="tabular-nums flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{meal.time}</span>
          <span>{itemCount} {itemCount === 1 ? 'item' : 'itens'}</span>
          {meal.training_days_only && <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">Apenas em dias de treino</span>}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {/* Calorias em destaque; macros em três chips que se ajustam à largura. */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">Calorias da opção</span>
          <span className="tabular-nums text-base font-extrabold text-[var(--text-primary)]">{macros.calories} <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">kcal</span></span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <span className="min-w-0 rounded-xl bg-emerald-500/10 px-2 py-2 text-center text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 sm:text-xs"><span className="block">Proteínas</span><span className="tabular-nums mt-0.5 block text-xs font-extrabold sm:text-sm">{macros.protein}g</span></span>
          <span className="min-w-0 rounded-xl bg-sky-500/10 px-2 py-2 text-center text-[10px] font-semibold text-sky-700 dark:text-sky-300 sm:text-xs"><span className="block">Carboidratos</span><span className="tabular-nums mt-0.5 block text-xs font-extrabold sm:text-sm">{macros.carbs}g</span></span>
          <span className="min-w-0 rounded-xl bg-amber-500/10 px-2 py-2 text-center text-[10px] font-semibold text-amber-700 dark:text-amber-300 sm:text-xs"><span className="block">Gorduras</span><span className="tabular-nums mt-0.5 block text-xs font-extrabold sm:text-sm">{macros.fat}g</span></span>
        </div>
      </div>

      {onLogPhoto && <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
        {compliance?.photo_url ? <img src={compliance.photo_url} alt={`Prato registrado: ${meal.name}`} className="h-12 w-12 rounded-lg object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600"><Camera className="h-5 w-5" /></span>}
        <div className="min-w-0 flex-1">{compliance ? <p className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" />Refeição registrada · {new Date(compliance.consumed_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</p> : <p className="text-xs font-semibold text-[var(--text-secondary)]">Registre uma foto para acompanhar sua rotina.</p>}</div>
        <label className="touch-target inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)]">{uploadingPhoto ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}{compliance ? 'Nova foto' : 'Registrar'}<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={uploadingPhoto} className="sr-only" onChange={(event) => { const file=event.target.files?.[0]; event.target.value=''; if(file) onLogPhoto(meal,file); }} /></label>
      </div>}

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
