import { Capacitor } from '@capacitor/core';
import { supabase } from '@/lib/supabase';

export type ErrorSeverity = 'warning' | 'error' | 'critical';
const reported = new Map<string, number>();

function errorDetails(error: unknown) {
  if (error instanceof Error) return { name: error.name.slice(0, 80), message: error.message.slice(0, 800) };
  if (typeof error === 'string') return { name: 'Error', message: error.slice(0, 800) };
  return { name: 'UnknownError', message: 'Ocorreu um erro sem detalhes disponíveis.' };
}

/** Registra erros críticos somente pelo endpoint autenticado; falhas de telemetria não interrompem a tela. */
export async function reportAppError(error: unknown, context: string, severity: ErrorSeverity = 'error'): Promise<void> {
  if (severity !== 'critical' || !supabase) return;
  const details = errorDetails(error);
  const route = `${window.location.pathname}${window.location.search}`.slice(0, 300);
  const key = `${details.name}:${details.message}:${route}`;
  const now = Date.now();
  const previous = reported.get(key) ?? 0;
  if (now - previous < 60_000) return;
  reported.set(key, now);
  if (reported.size > 100) reported.clear();

  try {
    const { error: invokeError } = await supabase.functions.invoke('error-alert', {
      body: {
        severity,
        context: context.slice(0, 120),
        error_name: details.name,
        message: details.message,
        route,
        platform: Capacitor.getPlatform(),
      },
    });
    if (invokeError) console.error('[e.fit] Não foi possível registrar o erro crítico.', invokeError);
  } catch (cause) {
    console.error('[e.fit] Não foi possível registrar o erro crítico.', cause);
  }
}

