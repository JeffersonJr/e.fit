export interface InstagramGym {
  id: string;
  instagram_handle: string;
  display_name: string;
  logo_url: string | null;
  metadata_source: 'fallback' | 'provider' | 'manual';
}

interface GymLookupClient {
  functions: {
    invoke(name: string, options: { body: { handle: string } }): PromiseLike<{ data: { gym?: InstagramGym } | null; error: unknown | null }>;
  };
  rpc(name: string, args: { p_handle: string }): PromiseLike<{ data: InstagramGym | InstagramGym[] | null; error: unknown | null }>;
}

export function normalizeInstagramHandle(value: string): string {
  const handle = value.trim().replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle)) throw new Error('Confira o @handle do Instagram e tente novamente.');
  return handle;
}

/**
 * Uses the metadata lookup when available and falls back to an authenticated,
 * RLS-safe RPC that stores the handle even if the Edge Function/provider is down.
 */
export async function lookupAndLinkInstagramGym(client: GymLookupClient, value: string): Promise<InstagramGym> {
  const handle = normalizeInstagramHandle(value);
  try {
    const { data, error } = await client.functions.invoke('instagram-gym-lookup', { body: { handle } });
    if (!error && data?.gym?.id) return data.gym;
  } catch {
    // A network/CORS failure must not prevent linking a gym by its public handle.
  }

  try {
    const { data, error } = await client.rpc('link_partner_gym_by_handle', { p_handle: handle });
    if (error) throw error;
    const gym = Array.isArray(data) ? data[0] : data;
    if (gym?.id) return gym;
  } catch {
    // The caller receives a friendly, stable message without leaking backend details.
  }
  throw new Error('Não foi possível salvar esta academia agora. Confira o @handle e tente novamente.');
}
