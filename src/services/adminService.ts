import { supabase } from '@/lib/supabase';

const adminChecks = new Map<string, Promise<boolean>>();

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
  status: 'new' | 'review' | 'resolved' | 'blocked';
  created_at: string;
}

export interface AdminDashboardData {
  users: AdminUserRow[];
  activity: AdminActivityRow[];
  feedback: AdminFeedbackRow[];
  error_logs: AdminErrorLogRow[];
}

export interface AdminErrorLogRow {
  id: string; user_id: string | null; email: string | null; severity: string;
  error_name: string; message: string; context: string; route: string | null;
  platform: string | null; created_at: string;
}

export interface AdminDashboardFilters {
  userId: string;
  from: string;
  to: string;
  action: string;
}

export interface AdminPresenceRow {
  user_id: string;
  last_seen_at: string | null;
}

export function isCurrentUserAdmin(userId: string): Promise<boolean> {
  if (!supabase) return Promise.resolve(false);
  const existing = adminChecks.get(userId);
  if (existing) return existing;
  const request = (async () => {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (sessionData.session?.user.id !== userId) return false;
    const { data, error } = await supabase.rpc('is_current_user_admin');
    if (error) throw error;
    return data === true;
  })();
  adminChecks.set(userId, request);
  void request.finally(() => {
    if (adminChecks.get(userId) === request) adminChecks.delete(userId);
  }).catch(() => undefined);
  return request;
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

export async function loadAdminErrorLogs(): Promise<AdminErrorLogRow[]> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { data, error } = await supabase.rpc('admin_error_logs', { p_limit: 100 });
  if (error) throw error;
  return (data ?? []) as AdminErrorLogRow[];
}

export async function updateAdminFeedbackStatus(feedbackId: string, status: AdminFeedbackRow['status']): Promise<void> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { error } = await supabase.rpc('admin_update_feedback_status', {
    p_feedback_id: feedbackId,
    p_status: status,
  });
  if (error) throw error;
}

export async function deleteAdminFeedback(feedbackId: string): Promise<void> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { error } = await supabase.rpc('admin_delete_feedback', {
    p_feedback_id: feedbackId,
  });
  if (error) throw error;
}

export async function deleteAdminUser(userId: string): Promise<{ avatarCleanupFailed: boolean }> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { error } = await supabase.rpc('admin_delete_user', { p_user_id: userId });
  if (error) throw error;
  try {
    const paths: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error: listError } = await supabase.storage.from('avatars').list(userId, { limit: 100, offset });
      if (listError) throw listError;
      paths.push(...(data ?? []).filter((file) => file.name).map((file) => `${userId}/${file.name}`));
      if (!data || data.length < 100) break;
    }
    if (paths.length) {
      const { error: removeError } = await supabase.storage.from('avatars').remove(paths);
      if (removeError) throw removeError;
    }
    return { avatarCleanupFailed: false };
  } catch {
    // A conta já foi excluída; não fazemos DELETE direto em storage.objects.
    return { avatarCleanupFailed: true };
  }
}

export async function loadAdminPresence(): Promise<AdminPresenceRow[]> {
  if (!supabase) throw new Error('O painel exige uma sessão Supabase autenticada.');
  const { data, error } = await supabase.rpc('admin_user_presence');
  if (error) throw error;
  return (data ?? []) as AdminPresenceRow[];
}
