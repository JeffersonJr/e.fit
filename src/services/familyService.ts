import { supabase } from '@/lib/supabase';

export interface FamilyLink {
  id: string;
  inviter_id: string;
  invitee_id: string | null;
  invite_email: string;
  inviter_email: string;
  status: 'pending' | 'accepted' | 'declined' | 'revoked';
  created_at: string;
}

export interface FamilyShoppingDietItem {
  member_id: string;
  meal_name: string;
  category: string;
  ingredient_name: string;
  unit: 'g' | 'ml' | 'un' | 'col';
  quantity: number;
  training_days_only: boolean;
  training_days_per_week: number;
}

export async function listFamilyLinks(): Promise<FamilyLink[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('family_list_links');
  if (error) throw error;
  return (data ?? []) as FamilyLink[];
}

export async function inviteFamilyMember(email: string) {
  if (!supabase) throw new Error('Convites familiares exigem uma conta conectada.');
  const { error } = await supabase.rpc('family_invite', { p_email: email.trim() });
  if (error) throw error;
}

export async function respondFamilyInvite(id: string, action: 'accept' | 'decline' | 'revoke' | 'leave') {
  if (!supabase) throw new Error('A conexão com a conta não está disponível.');
  const result = action === 'accept'
    ? await supabase.rpc('family_accept_invite', { p_link_id: id })
    : await supabase.rpc('family_update_link', { p_link_id: id, p_action: action });
  if (result.error) throw result.error;
}

export async function getFamilyShoppingItems(): Promise<FamilyShoppingDietItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('family_shopping_diet_items');
  if (error) throw error;
  return ((data ?? []) as FamilyShoppingDietItem[]).map((row) => ({ ...row, quantity: Number(row.quantity) || 0 }));
}

export async function loadDietActiveChoices(userId: string, dietId: string) {
  if (!supabase) return [];
  const { data, error } = await supabase.from('diet_active_choices').select('group_key,selected_meal_id,selected_variants').eq('user_id', userId).eq('diet_id', dietId);
  if (error) throw error;
  return data ?? [];
}

export async function saveDietActiveChoice(userId: string, dietId: string, groupKey: string, mealId: string, variants: Record<string,string>) {
  if (!supabase) return;
  const { error } = await supabase.from('diet_active_choices').upsert({ user_id:userId,diet_id:dietId,group_key:groupKey,selected_meal_id:mealId,selected_variants:variants,updated_at:new Date().toISOString() }, { onConflict:'user_id,diet_id,group_key' });
  if (error) throw error;
}
