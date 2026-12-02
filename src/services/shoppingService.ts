import { supabase } from '@/lib/supabase';
import {
  createId,
  readLocalShoppingChecklist,
  writeLocalShoppingChecklist,
  type LocalShoppingChecklist,
  type ShoppingChecklistItem,
} from './localStore';

export type ShoppingPeriodDays = 7 | 30;

function isMissingPackageColumns(error: { code?: string } | null): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

export function getShoppingChecklistErrorMessage(error: unknown): string {
  const supabaseError = error as { code?: string; message?: string; details?: string; status?: number } | null;
  const message = `${supabaseError?.message ?? ''} ${supabaseError?.details ?? ''}`.toLowerCase();
  if (
    supabaseError?.code === 'PGRST202'
    || supabaseError?.status === 404
    || message.includes('replace_shopping_checklist')
    || message.includes('schema cache')
  ) {
    return 'O checklist ainda não está configurado no Supabase. Aplique a migration de reparo replace_shopping_checklist e tente novamente.';
  }
  if (isMissingPackageColumns(supabaseError)) {
    return 'A estrutura de embalagens ainda não está atualizada no Supabase. Aplique as migrations do checklist e tente novamente.';
  }
  if (supabaseError?.code === '42501') {
    return 'Sua sessão expirou ou não tem permissão para salvar este checklist. Entre novamente e tente de novo.';
  }
  return error instanceof Error && (error.message.startsWith('Revise a quantidade') || error.message.startsWith('Revise o fator') || error.message.startsWith('Aplique a migration'))
    ? error.message
    : 'Não foi possível salvar o checklist do mercado. Verifique sua conexão e tente novamente.';
}

export interface ShoppingChecklistInput {
  item_key: string;
  name: string;
  purchase_quantity: number;
  purchase_unit: string;
  package_count?: number | null;
  units_per_package?: number | null;
  unit_label?: string | null;
  diet_quantity?: number | null;
  raw_conversion_factor?: number | null;
  diet_unit?: string | null;
  conversion_note?: string | null;
}

type ShoppingChecklistDbRow = Omit<ShoppingChecklistItem, 'purchase_quantity'> & {
  purchase_quantity: number | string;
};

export async function loadShoppingChecklist(userId: string): Promise<LocalShoppingChecklist> {
  if (!supabase) return readLocalShoppingChecklist(userId);

  const initialResult = await supabase
    .from('shopping_checklist_items')
    .select('id, item_key, name, purchase_quantity, purchase_unit, package_count, units_per_package, unit_label, diet_quantity, raw_conversion_factor, diet_unit, conversion_note, period_days, checked')
    .eq('user_id', userId)
    .order('name', { ascending: true });
  let data: ShoppingChecklistDbRow[] = (initialResult.data ?? []) as ShoppingChecklistDbRow[];
  let error = initialResult.error;
  let hasPackageColumns = true;
  let hasConversionColumns = true;
  if (error && isMissingPackageColumns(error)) {
    const packageResult = await supabase
      .from('shopping_checklist_items')
      .select('id, item_key, name, purchase_quantity, purchase_unit, package_count, units_per_package, unit_label, period_days, checked')
      .eq('user_id', userId)
      .order('name', { ascending: true });
    if (!packageResult.error) {
      data = (packageResult.data ?? []).map((item) => ({ ...item, diet_quantity: null, raw_conversion_factor: null, diet_unit: null, conversion_note: null })) as ShoppingChecklistDbRow[];
      error = null;
      hasConversionColumns = false;
    } else if (isMissingPackageColumns(packageResult.error)) {
      const legacyResult = await supabase
        .from('shopping_checklist_items')
        .select('id, item_key, name, purchase_quantity, purchase_unit, period_days, checked')
        .eq('user_id', userId)
        .order('name', { ascending: true });
      data = (legacyResult.data ?? []).map((item) => ({ ...item, package_count: null, units_per_package: null, unit_label: null, diet_quantity: null, raw_conversion_factor: null, diet_unit: null, conversion_note: null })) as ShoppingChecklistDbRow[];
      error = legacyResult.error;
      hasPackageColumns = false;
      hasConversionColumns = false;
    } else {
      error = packageResult.error;
    }
  }
  if (error) throw error;

  const items = data.map((item) => ({
    ...item,
    purchase_quantity: Number(item.purchase_quantity),
    package_count: !hasPackageColumns || item.package_count == null ? null : Number(item.package_count),
    units_per_package: !hasPackageColumns || item.units_per_package == null ? null : Number(item.units_per_package),
    unit_label: hasPackageColumns ? item.unit_label ?? null : null,
    diet_quantity: hasConversionColumns && item.diet_quantity != null ? Number(item.diet_quantity) : null,
    raw_conversion_factor: hasConversionColumns && item.raw_conversion_factor != null ? Number(item.raw_conversion_factor) : null,
    diet_unit: hasConversionColumns ? item.diet_unit ?? null : null,
    conversion_note: hasConversionColumns ? item.conversion_note ?? null : null,
    period_days: Number(item.period_days) === 30 ? 30 as const : 7 as const,
    checked: Boolean(item.checked),
  }));
  return { period_days: items[0]?.period_days ?? 7, items };
}

export async function saveShoppingChecklist(
  userId: string,
  periodDays: ShoppingPeriodDays,
  inputs: ShoppingChecklistInput[]
): Promise<void> {
  const invalidPackage = inputs.find((item) => {
    const supplied = item.package_count != null || item.units_per_package != null || item.unit_label != null;
    return supplied && (
      !Number.isInteger(item.package_count) || (item.package_count ?? 0) < 1
      || !Number.isInteger(item.units_per_package) || (item.units_per_package ?? 0) < 1
      || !item.unit_label?.trim()
      || Number(item.purchase_quantity) !== item.package_count
    );
  });
  if (invalidPackage) throw new Error(`Revise a quantidade e o conteúdo da embalagem de ${invalidPackage.name}.`);

  const invalidConversion = inputs.find((item) => item.raw_conversion_factor != null && (
    !Number.isFinite(item.raw_conversion_factor) || item.raw_conversion_factor <= 0
    || !Number.isFinite(item.diet_quantity) || (item.diet_quantity ?? -1) < 0
    || !item.diet_unit?.trim() || !item.conversion_note?.trim()
  ));
  if (invalidConversion) throw new Error(`Revise o fator de conversão de ${invalidConversion.name}.`);

  if (supabase && inputs.some((item) => item.package_count != null)) {
    const { error: packageSchemaError } = await supabase
      .from('shopping_checklist_items')
      .select('package_count')
      .limit(1);
    if (packageSchemaError && isMissingPackageColumns(packageSchemaError)) {
      throw new Error('Aplique a migração 20261202100000_shopping_package_contents.sql no Supabase para salvar embalagens por unidade.');
    }
    if (packageSchemaError) throw packageSchemaError;
  }

  if (supabase && inputs.some((item) => item.raw_conversion_factor != null)) {
    const { error: conversionSchemaError } = await supabase
      .from('shopping_checklist_items')
      .select('raw_conversion_factor')
      .limit(1);
    if (conversionSchemaError && isMissingPackageColumns(conversionSchemaError)) {
      throw new Error('Aplique a migration 20261202130000_shopping_cooking_conversion.sql no Supabase para salvar a referência do peso cru.');
    }
    if (conversionSchemaError) throw conversionSchemaError;
  }

  const sanitized = inputs.map((item) => ({
    item_key: item.item_key,
    name: item.name.trim(),
    purchase_quantity: Math.max(0, Number(item.purchase_quantity) || 0),
    purchase_unit: item.purchase_unit.trim(),
    ...(item.package_count != null && item.units_per_package != null && item.unit_label?.trim() ? {
      package_count: item.package_count,
      units_per_package: item.units_per_package,
      unit_label: item.unit_label.trim(),
    } : {}),
    ...(item.raw_conversion_factor != null ? {
      diet_quantity: item.diet_quantity,
      raw_conversion_factor: item.raw_conversion_factor,
      diet_unit: item.diet_unit?.trim(),
      conversion_note: item.conversion_note?.trim(),
    } : {}),
  }));

  if (!supabase) {
    const existing = readLocalShoppingChecklist(userId);
    const checkedByKey = new Map(existing.items.map((item) => [item.item_key, item.checked]));
    const items: ShoppingChecklistItem[] = sanitized.map((item) => ({
      ...item,
      id: existing.items.find((existingItem) => existingItem.item_key === item.item_key)?.id ?? createId(),
      period_days: periodDays,
      checked: checkedByKey.get(item.item_key) ?? false,
    }));
    writeLocalShoppingChecklist(userId, { period_days: periodDays, items });
    return;
  }

  const { error } = await supabase.rpc('replace_shopping_checklist', {
    p_period_days: periodDays,
    p_items: sanitized,
  });
  if (error) throw error;
}

export async function setShoppingChecklistItemChecked(
  userId: string,
  itemId: string,
  checked: boolean
): Promise<void> {
  if (!supabase) {
    const checklist = readLocalShoppingChecklist(userId);
    writeLocalShoppingChecklist(userId, {
      ...checklist,
      items: checklist.items.map((item) => item.id === itemId ? { ...item, checked } : item),
    });
    return;
  }

  const { data, error } = await supabase
    .from('shopping_checklist_items')
    .update({ checked, updated_at: new Date().toISOString() })
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('O item não foi encontrado ou você não tem permissão para alterá-lo.');
}
