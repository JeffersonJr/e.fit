import { Capacitor } from '@capacitor/core';
import { supabase } from '@/lib/supabase';

export type FeedbackCategory = 'Geral' | 'Treinos' | 'Dieta' | 'Compras' | 'Métricas' | 'Bug';

export interface FeedbackSubmission {
  impression: string;
  improvements: string;
  category: FeedbackCategory | '';
  sourceRoute: string;
}

export async function submitFeedback(userId: string, input: FeedbackSubmission): Promise<void> {
  if (!supabase) throw new Error('O envio de feedback exige conexão com o Supabase.');
  if (!userId) throw new Error('Entre na sua conta para enviar um feedback.');
  const platform = Capacitor.getPlatform();
  const { error } = await supabase.from('feedback_submissions').insert({
    user_id: userId,
    impression: input.impression.trim(),
    improvements: input.improvements.trim(),
    category: input.category || null,
    source_route: input.sourceRoute.slice(0, 300),
    platform: platform === 'ios' || platform === 'android' ? platform : 'web',
  });
  if (error) throw error;
}
