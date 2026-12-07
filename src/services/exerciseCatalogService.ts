import { EXERCISES_CATALOG, type CatalogExerciseItem } from '@/data/exercisesCatalog';
import { supabase } from '@/lib/supabase';

export async function getExerciseCatalog(userId: string): Promise<CatalogExerciseItem[]> {
  if (!supabase) return EXERCISES_CATALOG;
  const { data, error } = await supabase.from('exercises').select('id,name,muscle_group,equipment,image_url,illustration_alt_text').or(`user_id.is.null,user_id.eq.${userId}`).order('name');
  if (error) return EXERCISES_CATALOG;
  const saved = (data ?? []).map((row) => ({ id:row.id,name:row.name,muscle_group:row.muscle_group,equipment:row.equipment ?? 'Equipamento livre',image_url:row.image_url,illustration_alt_text:row.illustration_alt_text }));
  const names = new Set(saved.map((item) => item.name.toLocaleLowerCase('pt-BR')));
  return [...saved,...EXERCISES_CATALOG.filter((item) => !names.has(item.name.toLocaleLowerCase('pt-BR')))];
}
