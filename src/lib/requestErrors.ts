import { reportAppError } from '@/lib/appErrors';

export function friendlyRequestError(error: unknown, fallback: string, context = 'supabase.request'): string {
  const details = error as { status?: number; code?: string } | null;
  const isCriticalServerError = (details?.status ?? 0) >= 500;
  const isBrokenPostgrestQuery = details?.status === 400 && /^PGRST20[0-2]$/.test(details.code ?? '');
  void reportAppError(error, context, isCriticalServerError || isBrokenPostgrestQuery ? 'critical' : 'error');
  const value = error as { status?: number; code?: string; message?: string } | null;
  const message = value?.message ?? (error instanceof Error ? error.message : '');
  const isRateLimit =
    value?.status === 429 ||
    value?.code === '429' ||
    /\b429\b|rate.?limit|too many requests|email rate limit/i.test(message);

  if (isRateLimit) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.';
  }
  if (/network|fetch failed|failed to fetch|offline|timeout|timed out/i.test(message)) {
    return 'Parece que sua conexão oscilou. Confira a internet e tente novamente.';
  }
  if (/invalid login credentials|invalid.*password|user not found/i.test(message)) {
    return 'E-mail ou senha não conferem. Confira os dados e tente novamente.';
  }
  if (/jwt|token.*expired|session.*missing/i.test(message)) {
    return 'Sua sessão expirou. Entre novamente para continuar.';
  }
  if (/permission denied|row-level security|\b42501\b/i.test(message)) {
    return 'Você não tem permissão para concluir esta ação.';
  }
  return fallback;
}
