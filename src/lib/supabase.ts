import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface EnvRecord {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  EFIT_PUBLIC_SUPABASE_URL?: string;
  EFIT_PUBLIC_SUPABASE_ANON_KEY?: string;
}

const env = import.meta.env as unknown as EnvRecord;

export const SUPABASE_URL =
  env.VITE_SUPABASE_URL?.trim() || env.EFIT_PUBLIC_SUPABASE_URL?.trim() || '';

export const SUPABASE_ANON_KEY =
  env.VITE_SUPABASE_ANON_KEY?.trim() || env.EFIT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/**
 * Cliente Supabase singleton.
 * Quando as variáveis de ambiente ainda não foram preenchidas localmente,
 * retorna `null` de forma segura e a camada de serviços opera com armazenamento local isolado por usuário.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
