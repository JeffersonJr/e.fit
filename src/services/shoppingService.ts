import { supabase } from '@/lib/supabase';
import {
  createId,
  readLocalShoppingChecklist,
  writeLocalShoppingChecklist,
  type LocalShoppingChecklist,
  type ShoppingChecklistItem,
} from './localStore';

export type ShoppingPeriodDays = 7 | 30;

export interface ShoppingChecklistInput {
  item_key: string;
  name: string;
  purchase_quantity: number;
  purchase_unit: string;
}

export async function loadShoppingChecklist(userId: string): Promise<LocalShoppingChecklist> {
  if (!supabase) return readLocalShoppingChecklist(userId);

  const { data, error } = await supabase
    .from('shopping_checklist_items')
    .select('id, item_key, name, purchase_quantity, purchase_unit, period_days, checked')
    .eq('user_id', userId)
    .order('name', { ascending: true });
  if (error) throw error;

  const items = ((data ?? []) as Array<Omit<ShoppingChecklistItem, 'purchase_quantity'> & { purchase_quantity: number | string }>).map((item) => ({
    ...item,
    purchase_quantity: Number(item.purchase_quantity),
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
  const sanitized = inputs.map((item) => ({
    item_key: item.item_key,
    name: item.name.trim(),
    purchase_quantity: Math.max(0, Number(item.purchase_quantity) || 0),
    purchase_unit: item.purchase_unit.trim(),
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
