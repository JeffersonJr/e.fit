import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
// Wildcard is intentional: requests are authenticated with the Supabase bearer
// token, not cookies. This covers localhost/Vite and the web/native app origins.
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-requested-with',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-max-age': '86400',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

function safeHttps(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try { const parsed = new URL(value); return parsed.protocol === 'https:' ? parsed.toString() : null; } catch { return null; }
}

async function handleRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Unauthorized' }, 401);
  const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401);
  let body: { handle?: unknown; action?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const handle = String(body.handle ?? '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle)) return json({ error: 'Informe um handle válido do Instagram.' }, 400);

  const providerUrl = Deno.env.get('INSTAGRAM_PROFILE_LOOKUP_URL');
  let displayName = `@${handle}`;
  let logoUrl: string | null = null;
  let metadataSource = 'fallback';
  const { data: existingGym } = await db.from('partner_gyms').select('display_name,logo_url,metadata_source').eq('instagram_handle', handle).maybeSingle();
  if (existingGym) {
    displayName = existingGym.display_name;
    logoUrl = existingGym.logo_url;
    metadataSource = existingGym.metadata_source;
  }
  if (providerUrl) {
    try {
      const endpoint = new URL(providerUrl);
      if (endpoint.protocol !== 'https:') throw new Error('Instagram lookup provider must use HTTPS');
      endpoint.searchParams.set('username', handle);
      const headers = new Headers({ accept: 'application/json' });
      const providerSecret = Deno.env.get('INSTAGRAM_PROFILE_LOOKUP_SECRET');
      if (providerSecret) headers.set('authorization', `Bearer ${providerSecret}`);
      const response = await fetch(endpoint, { headers, signal: AbortSignal.timeout(7000) });
      if (response.ok) {
        const result = await response.json();
        const data = result.profile ?? result.data ?? result;
        displayName = String(data.display_name ?? data.full_name ?? data.name ?? `@${handle}`).trim().slice(0, 120) || `@${handle}`;
        logoUrl = safeHttps(data.profile_picture_url ?? data.avatar_url ?? data.logo_url);
        metadataSource = 'provider';
      }
    } catch (error) {
      console.warn('[instagram-gym-lookup] Provider unavailable; using handle fallback.', error);
    }
  }

  if (body.action === 'preview') {
    return json({ gym: { instagram_handle: handle, display_name: displayName, logo_url: logoUrl, metadata_source: metadataSource }, lookup: metadataSource, linked: false });
  }

  const { data: gym, error: gymError } = await db.from('partner_gyms').upsert({
    instagram_handle: handle, display_name: displayName, logo_url: logoUrl,
    metadata_source: metadataSource, synced_at: new Date().toISOString(),
  }, { onConflict: 'instagram_handle' }).select('id,instagram_handle,display_name,logo_url,metadata_source').single();
  if (gymError) return json({ error: 'Não foi possível vincular esta academia agora.' }, 500);
  const { error: linkError } = await db.from('user_gyms').upsert({ user_id: authData.user.id, gym_id: gym.id }, { onConflict: 'user_id,gym_id', ignoreDuplicates: true });
  if (linkError) return json({ error: 'Academia encontrada, mas não foi possível vinculá-la ao perfil.' }, 500);
  return json({ gym, lookup: metadataSource });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  try {
    return await handleRequest(request);
  } catch (error) {
    // Keep CORS headers on unexpected database/auth/runtime errors as well.
    console.error('[instagram-gym-lookup] Request failed.', error);
    return json({ error: 'Não foi possível vincular esta academia agora. Tente novamente.' }, 500);
  }
});
