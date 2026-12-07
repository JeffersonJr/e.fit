import { createClient } from '@supabase/supabase-js';

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'INSTAGRAM_PROFILE_LOOKUP_URL'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Defina estas variáveis no ambiente seguro: ${missing.join(', ')}`);
  process.exit(1);
}

const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: gyms, error } = await client.from('partner_gyms').select('id,instagram_handle,metadata_source');
if (error) throw error;

let synced = 0;
let unchanged = 0;
let failed = 0;
for (const gym of gyms ?? []) {
  try {
    const endpoint = new URL(process.env.INSTAGRAM_PROFILE_LOOKUP_URL);
    if (endpoint.protocol !== 'https:') throw new Error('O provedor deve usar HTTPS.');
    endpoint.searchParams.set('username', gym.instagram_handle);
    const headers = { accept: 'application/json' };
    if (process.env.INSTAGRAM_PROFILE_LOOKUP_SECRET) headers.authorization = `Bearer ${process.env.INSTAGRAM_PROFILE_LOOKUP_SECRET}`;
    const response = await fetch(endpoint, { headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Provedor respondeu ${response.status}`);
    const result = await response.json();
    const profile = result.profile ?? result.data ?? result;
    const displayName = String(profile.display_name ?? profile.full_name ?? profile.name ?? '').trim().slice(0, 120);
    const candidateLogo = profile.profile_picture_url ?? profile.avatar_url ?? profile.logo_url ?? null;
    let logoUrl = null;
    if (typeof candidateLogo === 'string') {
      try { const parsed = new URL(candidateLogo); if (parsed.protocol === 'https:') logoUrl = parsed.toString(); } catch { /* URL inválida fica sem logo */ }
    }
    if (!displayName) { unchanged += 1; continue; }
    const { error: updateError } = await client.from('partner_gyms').update({ display_name: displayName, logo_url: logoUrl, metadata_source: 'provider', synced_at: new Date().toISOString() }).eq('id', gym.id);
    if (updateError) throw updateError;
    synced += 1;
  } catch (cause) {
    failed += 1;
    console.warn(`Não foi possível sincronizar @${gym.instagram_handle}: ${cause instanceof Error ? cause.message : 'falha desconhecida'}`);
  }
}
console.log(`Sincronização concluída: ${synced} atualizadas, ${unchanged} sem novos dados, ${failed} falharam.`);
