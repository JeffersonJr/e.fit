import { supabase } from '@/lib/supabase';

export interface AdminUserRow {
  id: string;
  name: string | null;
  email: string | null;
  created_at: string;
  onboarding_done: boolean;
  last_access_at: string | null;
  active_days: number;
}

export interface AdminActivityRow {
  id: string;
  user_id: string;
  email: string | null;
  name: string | null;
  action: string;
  route: string | null;
  platform: string | null;
  occurred_at: string;
}

export interface AdminFeedbackRow {
  id: string;
  user_id: string;
  email: string | null;
  name: string | null;
  impression: string;
  improvements: string;
  category: string | null;
  source_route: string;
  platform: string;
  status: 'new' | 'review' | 'resolved';
  created_at: string;
}

export interface AdminDashboardData {
  users: AdminUserRow[];
  activity: AdminActivityRow[];
  feedback: AdminFeedbackRow[];
}

export interface AdminDashboardFilters {
  userId: string;
  from: string;
  to: string;
  action: string;
}

export async function loadAdminDashboard(filters: AdminDashboardFilters): Promise<AdminDashboardData> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { data, error } = await supabase.rpc('admin_dashboard_data', {
    p_user_id: filters.userId || null,
    p_from: filters.from || null,
    p_to: filters.to || null,
    p_action: filters.action || null,
  });
  if (error) throw error;
  return data as unknown as AdminDashboardData;
}

export async function updateAdminFeedbackStatus(feedbackId: string, status: AdminFeedbackRow['status']): Promise<void> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { error } = await supabase.rpc('admin_update_feedback_status', {
    p_feedback_id: feedbackId,
    p_status: status,
  });
  if (error) throw error;
}
