import { createClient } from 'npm:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
const corsHeaders = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } });
}

function clean(value: unknown, max: number, fallback: string): string {
  return (typeof value === 'string' ? value : fallback)
    .replace(/(?:Bearer\s+)[\w.-]+/gi, '[redigido]')
    .replace(/(password|secret|token|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '$1=[redigido]')
    .slice(0, max);
}

async function sendAlerts(payload: Record<string, unknown>) {
  const results = { emailSent: false, whatsappWebhookSent: false };
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (resendKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${resendKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: Deno.env.get('ERROR_ALERT_FROM') || 'e.fit alertas <onboarding@resend.dev>',
        to: ['contato@jeffersonjunior.com.br'],
        subject: `[e.fit] Erro crítico em ${payload.route}`,
        text: [`Severidade: ${payload.severity}`, `Erro: ${payload.error_name}`, `Contexto: ${payload.context}`, `Rota: ${payload.route}`, `Plataforma: ${payload.platform}`, `Usuário: ${payload.user_id ?? 'não identificado'}`, `Mensagem: ${payload.message}`, `Horário: ${payload.created_at}`].join('\n'),
      }),
    });
    results.emailSent = response.ok;
  }
  const webhook = Deno.env.get('WHATSAPP_ALERT_WEBHOOK_URL');
  const webhookSecret = Deno.env.get('WHATSAPP_ALERT_WEBHOOK_SECRET');
  if (webhook) {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(webhookSecret ? { authorization: `Bearer ${webhookSecret}` } : {}) },
      body: JSON.stringify({ event: 'efit.critical_error', ...payload }),
    });
    results.whatsappWebhookSent = response.ok;
  }
  return results;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Unauthorized' }, 401);
  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401);

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  if (body.severity !== 'critical') return json({ error: 'Only critical errors are accepted' }, 400);
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await db.from('error_logs').select('id', { count: 'exact', head: true }).eq('user_id', authData.user.id).gte('created_at', since);
  if ((count ?? 0) >= 10) return json({ error: 'Rate limit exceeded' }, 429);

  const record = {
    user_id: authData.user.id, severity: 'critical',
    error_name: clean(body.error_name, 80, 'Error'),
    message: clean(body.message, 800, 'Ocorreu um erro sem detalhes disponíveis.'),
    context: clean(body.context, 120, 'frontend'), route: clean(body.route, 300, '/'),
    platform: ['web', 'ios', 'android'].includes(String(body.platform)) ? body.platform : 'unknown',
    created_at: new Date().toISOString(),
  };
  const { data: inserted, error: insertError } = await db.from('error_logs').insert(record).select('id').single();
  if (insertError) return json({ error: 'Could not record critical error' }, 500);
  let alerts = { emailSent: false, whatsappWebhookSent: false };
  try { alerts = await sendAlerts({ id: inserted.id, ...record }); }
  catch (cause) { console.error('[error-alert] Alert delivery failed', cause); }
  return json({ logged: true, ...alerts });
});
