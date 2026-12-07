import { supabase } from '@/lib/supabase';
import { readLocalUserData, writeLocalUserData } from '@/services/localStore';
import { lookupAndLinkInstagramGym, previewInstagramGym as lookupInstagramGymPreview, type InstagramGymPreview } from '@/services/instagramGymLookup';
import { validateSocialText } from '@/services/socialValidation';

export interface PartnerGym { id: string; instagram_handle: string; display_name: string; logo_url: string | null; metadata_source: 'fallback' | 'provider' | 'manual'; }
export interface SocialPerson { user_id: string; name: string | null; avatar_url: string | null; region_city: string | null; goal: string | null; level: string | null; shared_gyms?: number; similar_focus?: number; following?: boolean; }
export interface SocialFeedPost { id: string; user_id: string; author_name: string | null; author_avatar: string | null; kind: 'treino' | 'dieta'; caption: string; media_path: string; media_url: string | null; gym_id: string | null; gym_name: string | null; created_at: string; likes_count: number; comments_count: number; liked_by_me: boolean; following: boolean; }
export interface SocialComment { id: string; user_id: string; author_name: string | null; author_avatar: string | null; body: string; created_at: string; }

export { validateSocialText };

function requireSupabase() {
  if (!supabase) throw new Error('O Social precisa de uma conexão Supabase autenticada.');
  return supabase;
}

export async function saveSocialProfile(userId: string, data: { region_city: string | null; training_focus: string[]; social_visibility: boolean }) {
  if (!supabase) {
    const local = readLocalUserData(userId);
    writeLocalUserData(userId, { ...local, profile: { ...local.profile, ...data, updated_at: new Date().toISOString() } });
    return;
  }
  const { error } = await supabase.from('profiles').update(data).eq('id', userId);
  if (error) throw error;
}

export async function listMyGyms(userId: string): Promise<PartnerGym[]> {
  const client = requireSupabase();
  const { data, error } = await client.from('user_gyms').select('gym:partner_gyms(id,instagram_handle,display_name,logo_url,metadata_source)').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row: any) => row.gym).filter(Boolean) as PartnerGym[];
}

export async function linkInstagramGym(handle: string): Promise<PartnerGym> {
  const client = requireSupabase();
  return lookupAndLinkInstagramGym(client, handle);
}

export async function previewInstagramGym(handle: string): Promise<InstagramGymPreview> {
  return lookupInstagramGymPreview(requireSupabase(), handle);
}

export async function unlinkGym(userId: string, gymId: string) {
  const client = requireSupabase();
  const { error } = await client.from('user_gyms').delete().eq('user_id', userId).eq('gym_id', gymId);
  if (error) throw error;
}

export async function loadSocialCounts(userId: string): Promise<{ followers: number; following: number }> {
  const { data, error } = await requireSupabase().rpc('social_profile_counts', { p_user_id: userId });
  if (error) throw error;
  return (data ?? { followers: 0, following: 0 }) as { followers: number; following: number };
}

export async function loadMyConnections(kind: 'followers' | 'following'): Promise<SocialPerson[]> {
  const { data, error } = await requireSupabase().rpc('social_my_connections', { p_kind: kind });
  if (error) throw error;
  return (data ?? []) as SocialPerson[];
}

export async function discoverTrainingPartners(): Promise<SocialPerson[]> {
  const { data, error } = await requireSupabase().rpc('social_discover_people', { p_limit: 40 });
  if (error) throw error;
  return (data ?? []) as SocialPerson[];
}

export async function followUser(userId: string, targetUserId: string, following: boolean) {
  const client = requireSupabase();
  const query = following
    ? client.from('social_follows').delete().eq('follower_id', userId).eq('following_id', targetUserId)
    : client.from('social_follows').insert({ follower_id: userId, following_id: targetUserId });
  const { error } = await query;
  if (error) throw error;
}

export async function loadSocialFeed(): Promise<SocialFeedPost[]> {
  const client = requireSupabase();
  const { data, error, status } = await client.rpc('social_feed', { p_limit: 40 });
  if (error) {
    // PostgrestError does not retain the HTTP status by default. Preserve it so
    // the shared request error handler can classify server failures as critical.
    if (status >= 500) Object.assign(error, { status });
    throw error;
  }
  const rows = (data ?? []) as Omit<SocialFeedPost, 'media_url'>[];
  if (!rows.length) return [];
  const { data: signed, error: signError } = await client.storage.from('social-media').createSignedUrls(rows.map((row) => row.media_path), 3600);
  const urls = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));
  return rows.map((row) => ({ ...row, media_url: signError ? null : urls.get(row.media_path) ?? null }));
}

export async function togglePostLike(userId: string, postId: string, liked: boolean) {
  const client = requireSupabase();
  const query = liked
    ? client.from('social_post_likes').delete().eq('post_id', postId).eq('user_id', userId)
    : client.from('social_post_likes').insert({ post_id: postId, user_id: userId });
  const { error } = await query;
  if (error) throw error;
}

export async function loadPostComments(postId: string): Promise<SocialComment[]> {
  const { data, error } = await requireSupabase().rpc('social_post_comments', { p_post_id: postId });
  if (error) throw error;
  return (data ?? []) as SocialComment[];
}

async function readFunctionError(error: unknown): Promise<string> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === 'function') {
    try { const body = await context.clone().json(); if (typeof body.error === 'string') return body.error; if (typeof body.message === 'string') return body.message; } catch { /* usa a mensagem abaixo */ }
  }
  return 'Não foi possível enviar agora. Tente novamente.';
}

export async function addSocialComment(postId: string, body: string) {
  const issue = validateSocialText(body, 500);
  if (issue) throw new Error(issue);
  const { data, error } = await requireSupabase().functions.invoke('social-content', { body: { action: 'comment', post_id: postId, body: body.trim() } });
  if (error) throw new Error(await readFunctionError(error));
  return data as { comment: { id: string; status: string }; message: string };
}

export async function createSocialPost(userId: string, input: { kind: 'treino' | 'dieta'; caption: string; photo: File; gymId: string | null }) {
  const issue = validateSocialText(input.caption, 1000);
  if (issue) throw new Error(issue);
  if (!['image/jpeg','image/png','image/webp'].includes(input.photo.type)) throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  if (input.photo.size > 10 * 1024 * 1024) throw new Error('A imagem pode ter no máximo 10 MB.');
  const client = requireSupabase();
  const extension = input.photo.type === 'image/jpeg' ? 'jpg' : input.photo.type === 'image/png' ? 'png' : 'webp';
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await client.storage.from('social-media').upload(path, input.photo, { contentType: input.photo.type, cacheControl: '3600', upsert: false });
  if (uploadError) throw new Error('Não foi possível enviar a foto. Confira a conexão e tente novamente.');
  try {
    const { data, error } = await client.functions.invoke('social-content', { body: { action: 'publish_post', kind: input.kind, caption: input.caption.trim(), media_path: path, gym_id: input.gymId } });
    if (error) throw new Error(await readFunctionError(error));
    if (!data?.post?.id) throw new Error('Não foi possível confirmar a publicação. Tente atualizar o feed.');
    return data as { post: { id: string; status: string }; message: string };
  } catch (error) {
    // A fetch/CORS failure can throw before invoke returns its { error } result.
    // Remove the uploaded object in both cases so failed posts do not orphan media.
    const { error: cleanupError } = await client.storage.from('social-media').remove([path]);
    if (cleanupError) console.warn('[e.fit] Não foi possível remover a foto de uma publicação incompleta.', cleanupError);
    throw error;
  }
}

export async function reportSocialContent(target: { postId?: string; commentId?: string }, reason: string, details = '') {
  if (Boolean(target.postId) === Boolean(target.commentId)) throw new Error('Selecione uma publicação ou comentário para denunciar.');
  const { error } = await requireSupabase().functions.invoke('social-content', { body: { action: 'report', post_id: target.postId ?? null, comment_id: target.commentId ?? null, reason, details: details.trim() } });
  if (error) throw new Error(await readFunctionError(error));
}
