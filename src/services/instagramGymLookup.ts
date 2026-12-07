export interface InstagramGym {
  id: string;
  instagram_handle: string;
  display_name: string;
  logo_url: string | null;
  metadata_source: 'fallback' | 'provider' | 'manual';
}
export type InstagramGymPreview = Omit<InstagramGym, 'id'> & { id?: string };

interface GymLookupClient {
  functions: {
    invoke(name: string, options: { body: { handle: string; action?: 'preview' | 'link' } }): PromiseLike<{ data: { gym?: InstagramGymPreview } | null; error: unknown | null }>;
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
    const { data, error } = await client.functions.invoke('instagram-gym-lookup', { body: { handle, action: 'link' } });
    if (!error && data?.gym?.id) return { ...data.gym, id: data.gym.id };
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

export async function previewInstagramGym(client: GymLookupClient, value: string): Promise<InstagramGymPreview> {
  const handle = normalizeInstagramHandle(value);
  try {
    const { data, error } = await client.functions.invoke('instagram-gym-lookup', { body: { handle, action: 'preview' } });
    if (!error && data?.gym) return data.gym;
  } catch {
    // A preview is optional metadata. The handle itself remains a safe preview.
  }
  return { instagram_handle: handle, display_name: `@${handle}`, logo_url: null, metadata_source: 'fallback' };
}
