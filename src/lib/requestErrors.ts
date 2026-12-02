export function friendlyRequestError(error: unknown, fallback: string): string {
  const value = error as { status?: number; code?: string; message?: string } | null;
  const message = value?.message ?? (error instanceof Error ? error.message : '');
  const isRateLimit =
    value?.status === 429 ||
    value?.code === '429' ||
    /\b429\b|rate.?limit|too many requests|email rate limit/i.test(message);

  if (isRateLimit) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.';
  }
  return message || fallback;
}
