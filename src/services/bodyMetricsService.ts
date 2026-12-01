import { supabase } from '@/lib/supabase';
import type { BodyMetric } from '@/types';
import { createId, readLocalUserData, writeLocalUserData } from './localStore';

export type CreateBodyMetricInput = Omit<BodyMetric, 'id' | 'user_id' | 'created_at'>;

export async function listBodyMetrics(userId: string): Promise<BodyMetric[]> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    return [...store.bodyMetrics].sort((a, b) => b.date.localeCompare(a.date));
  }

  const { data, error } = await supabase
    .from('body_metrics')
    .select('*')
    .eq('user_id', userId)
    .order('date', { ascending: false });

  if (error) throw error;
  return (data ?? []) as BodyMetric[];
}

export async function createBodyMetric(
  userId: string,
  input: CreateBodyMetricInput
): Promise<BodyMetric> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    const created: BodyMetric = {
      ...input,
      id: createId(),
      user_id: userId,
      created_at: new Date().toISOString(),
    };
    writeLocalUserData(userId, {
      ...store,
      bodyMetrics: [created, ...store.bodyMetrics],
    });
    return created;
  }

  const { data, error } = await supabase
    .from('body_metrics')
    .insert({
      ...input,
      user_id: userId,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as BodyMetric;
}

export async function deleteBodyMetric(
  userId: string,
  metricId: string
): Promise<void> {
  if (!supabase) {
    const store = readLocalUserData(userId);
    writeLocalUserData(userId, {
      ...store,
      bodyMetrics: store.bodyMetrics.filter(
        (m) => !(m.id === metricId && m.user_id === userId)
      ),
    });
    return;
  }

  const { error } = await supabase
    .from('body_metrics')
    .delete()
    .eq('id', metricId)
    .eq('user_id', userId);

  if (error) throw error;
}
