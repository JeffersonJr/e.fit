import { supabase } from '@/lib/supabase';

export interface MealComplianceLog {
  id: string;
  meal_id: string | null;
  meal_name: string;
  photo_path: string;
  photo_url: string;
  consumed_at: string;
  consumed_date: string;
}

export async function listMealComplianceLogs(userId: string, dietId: string): Promise<MealComplianceLog[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('meal_compliance_logs').select('*').eq('user_id', userId).eq('diet_id', dietId).order('consumed_at', { ascending: false });
  if (error) throw error;
  return Promise.all((data ?? []).map(async (row) => {
    const { data: signed } = await supabase!.storage.from('meal-photos').createSignedUrl(row.photo_path, 3600);
    return { ...row, photo_url: signed?.signedUrl ?? '' } as MealComplianceLog;
  }));
}

export async function uploadMealCompliancePhoto(userId: string, dietId: string, mealId: string, mealName: string, file: File) {
  if (!supabase) throw new Error('O registro com foto requer uma conta conectada.');
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  if (file.size > 10 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 10 MB.');
  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${userId}/${dietId}/${mealId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('meal-photos').upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;
  const { error } = await supabase.from('meal_compliance_logs').insert({ user_id: userId, diet_id: dietId, meal_id: mealId, meal_name: mealName, photo_path: path });
  if (error) { await supabase.storage.from('meal-photos').remove([path]); throw error; }
}
