import { supabase } from '@/lib/supabase';
export { buildReferralSignupUrl } from '@/lib/referralUrl';

export async function createMemberReferral(email: string): Promise<string> {
  if (!supabase) throw new Error('Convites exigem uma conta conectada.');
  const { data, error } = await supabase.rpc('create_member_referral', { p_email: email.trim() });
  if (error) throw error;
  return String(data);
}

export async function getMemberReferralSummary(): Promise<{ accepted: number; pending: number }> {
  if (!supabase) return { accepted: 0, pending: 0 };
  const { data, error } = await supabase.rpc('member_referral_summary');
  if (error) throw error;
  const result = data as { accepted_count?: number; pending_count?: number } | null;
  return { accepted: Number(result?.accepted_count ?? 0), pending: Number(result?.pending_count ?? 0) };
}
