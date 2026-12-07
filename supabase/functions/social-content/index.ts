import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const blockedWords = /\b(?:puta|puto|putaria|merda|bosta|cuzao|cuzão|idiota|retardado|arrombado|vadia|viado|foda-se|fdp)\b/i;

type Decision = { status: 'published' | 'pending_review' | 'rejected'; moderation_status: 'approved' | 'pending' | 'rejected' | 'provider_unavailable'; moderation_provider: string | null; moderation_payload: Record<string, unknown> };

async function moderate(text: string, mediaPath?: string): Promise<Decision> {
  if (blockedWords.test(text)) return { status: 'rejected', moderation_status: 'rejected', moderation_provider: 'efit-word-filter', moderation_payload: { decision: 'rejected', reason: 'blocked_term' } };
  const endpoint = Deno.env.get('CONTENT_MODERATION_WEBHOOK_URL');
  if (!endpoint) return { status: 'published', moderation_status: 'approved', moderation_provider: 'efit-word-filter', moderation_payload: { decision: 'approved', external_provider: 'not_configured' } };
  try {
    if (new URL(endpoint).protocol !== 'https:') throw new Error('Moderation provider must use HTTPS');
    let mediaUrl: string | null = null;
    if (mediaPath) {
      const { data: signed, error } = await db.storage.from('social-media').createSignedUrl(mediaPath, 300);
      if (error) throw error;
      mediaUrl = signed.signedUrl;
    }
    const secret = Deno.env.get('CONTENT_MODERATION_WEBHOOK_SECRET');
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json', ...(secret ? { authorization: `Bearer ${secret}` } : {}) },
      body: JSON.stringify({ event: 'efit.content.pre_publish', text, media_url: mediaUrl }),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error(`Moderation provider returned ${response.status}`);
    const result = await response.json();
    const decision = String(result.decision ?? result.status ?? 'review').toLowerCase();
    const provider = String(result.provider ?? 'external-provider').slice(0, 80);
    const payload = { decision, provider_reference: result.id ?? null };
    if (['approved','allow','publish'].includes(decision)) return { status: 'published', moderation_status: 'approved', moderation_provider: provider, moderation_payload: payload };
    if (['rejected','block','deny'].includes(decision)) return { status: 'rejected', moderation_status: 'rejected', moderation_provider: provider, moderation_payload: payload };
    return { status: 'pending_review', moderation_status: 'pending', moderation_provider: provider, moderation_payload: payload };
  } catch (error) {
    console.error('[social-content] Moderation provider unavailable; content held for review.', error);
    return { status: 'pending_review', moderation_status: 'provider_unavailable', moderation_provider: 'external-provider', moderation_payload: { decision: 'review_required' } };
  }
}

async function handleSocialRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Unauthorized' }, 401);
  const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const userId = authData.user.id;

  if (body.action === 'publish_post') {
    const kind = body.kind;
    const caption = String(body.caption ?? '').trim();
    const mediaPath = String(body.media_path ?? '');
    const gymId = typeof body.gym_id === 'string' ? body.gym_id : null;
    if (kind !== 'treino' && kind !== 'dieta') return json({ error: 'Escolha se a publicação é sobre treino ou dieta.' }, 400);
    if (caption.length > 1000) return json({ error: 'A legenda aceita até 1.000 caracteres.' }, 400);
    if (!mediaPath.startsWith(`${userId}/`) || mediaPath.includes('..') || mediaPath.includes('\\')) return json({ error: 'Arquivo de imagem inválido.' }, 400);
    const { error: mediaError } = await db.storage.from('social-media').createSignedUrl(mediaPath, 60);
    if (mediaError) return json({ error: 'A foto não foi recebida corretamente. Envie a imagem novamente.' }, 400);
    if (gymId) {
      const { data: link } = await db.from('user_gyms').select('gym_id').eq('user_id', userId).eq('gym_id', gymId).maybeSingle();
      if (!link) return json({ error: 'A academia escolhida não está vinculada ao seu perfil.' }, 403);
    }
    const review = await moderate(caption, mediaPath);
    const { data: post, error } = await db.from('social_posts').insert({ user_id: userId, kind, caption, media_path: mediaPath, gym_id: gymId, ...review }).select('id,status,moderation_status').single();
    if (error) return json({ error: 'Não foi possível publicar agora.' }, 500);
    return json({ post, message: review.status === 'rejected' ? 'Esta publicação contém termos que precisam ser ajustados.' : review.status === 'pending_review' ? 'Sua publicação foi recebida e aguarda revisão.' : 'Publicação criada.' }, review.status === 'rejected' ? 422 : 200);
  }

  if (body.action === 'comment') {
    const postId = String(body.post_id ?? '');
    const text = String(body.body ?? '').trim();
    if (!postId || text.length < 1 || text.length > 500) return json({ error: 'O comentário precisa ter de 1 a 500 caracteres.' }, 400);
    const { data: post } = await db.from('social_posts').select('id').eq('id', postId).eq('status','published').maybeSingle();
    if (!post) return json({ error: 'Esta publicação não está disponível.' }, 404);
    const review = await moderate(text);
    const { data: comment, error } = await db.from('social_comments').insert({ post_id: postId, user_id: userId, body: text, ...review }).select('id,status,moderation_status').single();
    if (error) return json({ error: 'Não foi possível enviar seu comentário.' }, 500);
    return json({ comment, message: review.status === 'rejected' ? 'Revise o texto antes de comentar.' : review.status === 'pending_review' ? 'Comentário recebido e aguardando revisão.' : 'Comentário publicado.' }, review.status === 'rejected' ? 422 : 200);
  }

  if (body.action === 'report') {
    const postId = typeof body.post_id === 'string' ? body.post_id : null;
    const commentId = typeof body.comment_id === 'string' ? body.comment_id : null;
    const reason = String(body.reason ?? 'outro');
    const allowedReasons = ['conteudo_inadequado','assédio','spam','desinformação','outro'];
    if (Boolean(postId) === Boolean(commentId) || !allowedReasons.includes(reason)) return json({ error: 'Selecione uma publicação ou comentário e um motivo válido.' }, 400);
    const targetQuery = postId
      ? db.from('social_posts').select('id,caption').eq('id',postId).eq('status','published').maybeSingle()
      : db.from('social_comments').select('id,body,post_id').eq('id',commentId).eq('status','published').maybeSingle();
    const { data: target } = await targetQuery;
    if (!target) return json({ error: 'O conteúdo não está disponível para denúncia.' }, 404);
    const details = String(body.details ?? '').trim().slice(0, 500) || null;
    const { data: report, error } = await db.from('social_reports').insert({ reporter_id: userId, post_id: postId, comment_id: commentId, reason, details }).select('id').single();
    if (error) return json({ error: 'Não foi possível registrar a denúncia.' }, 500);
    let providerStatus = 'not_configured';
    const endpoint = Deno.env.get('CONTENT_MODERATION_WEBHOOK_URL');
    if (endpoint) {
      try {
        if (new URL(endpoint).protocol !== 'https:') throw new Error('Moderation provider must use HTTPS');
        const secret = Deno.env.get('CONTENT_MODERATION_WEBHOOK_SECRET');
        const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json', ...(secret ? { authorization: `Bearer ${secret}` } : {}) }, body: JSON.stringify({ event: 'efit.content.report', report_id: report.id, target_type: postId ? 'post' : 'comment', target_id: postId ?? commentId, reporter_id: userId, reason, details, text: 'caption' in target ? target.caption : target.body }), signal: AbortSignal.timeout(9000) });
        providerStatus = response.ok ? 'sent' : 'failed';
      } catch { providerStatus = 'failed'; }
      await db.from('social_reports').update({ provider_status: providerStatus, provider_payload: { provider: 'content_moderation_webhook' } }).eq('id', report.id);
    }
    return json({ ok: true, provider_status: providerStatus });
  }

  return json({ error: 'Ação desconhecida.' }, 400);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  try {
    return await handleSocialRequest(request);
  } catch (error) {
    console.error('[social-content] Request failed.', error);
    return json({ error: 'Não foi possível concluir esta ação no Social. Tente novamente.' }, 500);
  }
});
