import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

type Delivery = {
  delivery_id: string; user_id: string; device_id: string; platform: 'android'|'ios'|'web';
  push_token: string; title: string; body: string; category: 'reminder'|'inactivity'; milestone_days: number|null;
};

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

function b64url(bytes: Uint8Array | string) {
  const value = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let binary = ''; for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function pemBytes(pem: string) {
  const b64 = pem.replace(/-----BEGIN [^-]+-----|-----END [^-]+-----|\s/g, '');
  return Uint8Array.from(atob(b64), (char) => char.charCodeAt(0));
}
async function jwt(privateKeyPem: string, header: Record<string, unknown>, payload: Record<string, unknown>, algorithm: RsaHashedImportParams | EcKeyImportParams, signAlgorithm: AlgorithmIdentifier | EcdsaParams) {
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(privateKeyPem), algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign(signAlgorithm, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(signature))}`;
}

let fcmBearer: { token: string; expires: number } | null = null;
async function getFcmBearer() {
  if (fcmBearer && fcmBearer.expires > Date.now() + 60_000) return fcmBearer.token;
  const account = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') || '{}');
  if (!account.client_email || !account.private_key || !account.project_id) throw new Error('FCM_SERVICE_ACCOUNT_JSON is not configured');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await jwt(account.private_key, { alg: 'RS256', typ: 'JWT' }, { iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, 'RSASSA-PKCS1-v1_5');
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  const data = await response.json();
  if (!response.ok) throw new Error(`FCM token: ${JSON.stringify(data)}`);
  fcmBearer = { token: data.access_token, expires: Date.now() + Number(data.expires_in) * 1000 };
  return fcmBearer.token;
}

async function sendAndroid(delivery: Delivery) {
  const account = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') || '{}');
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
    method: 'POST', headers: { authorization: `Bearer ${await getFcmBearer()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token: delivery.push_token, notification: { title: delivery.title, body: delivery.body }, data: { category: delivery.category, milestone_days: String(delivery.milestone_days ?? '') }, android: { priority: 'HIGH' } } }),
  });
  if (!response.ok) throw new Error(`FCM ${response.status}: ${await response.text()}`);
}

async function sendIos(delivery: Delivery) {
  const key = Deno.env.get('APNS_AUTH_KEY_P8'); const keyId = Deno.env.get('APNS_KEY_ID'); const teamId = Deno.env.get('APNS_TEAM_ID'); const topic = Deno.env.get('APNS_BUNDLE_ID');
  if (!key || !keyId || !teamId || !topic) throw new Error('APNs secrets are not configured');
  const now = Math.floor(Date.now() / 1000);
  const token = await jwt(key, { alg: 'ES256', kid: keyId }, { iss: teamId, iat: now }, { name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' });
  const host = Deno.env.get('APNS_HOST') || 'api.sandbox.push.apple.com';
  const response = await fetch(`https://${host}/3/device/${delivery.push_token}`, { method: 'POST', headers: { authorization: `bearer ${token}`, 'apns-topic': topic, 'apns-push-type': 'alert', 'apns-priority': '10', 'content-type': 'application/json' }, body: JSON.stringify({ aps: { alert: { title: delivery.title, body: delivery.body }, sound: 'default' }, category: delivery.category }) });
  if (!response.ok) throw new Error(`APNs ${response.status}: ${await response.text()}`);
}

async function sendWeb(delivery: Delivery) {
  const publicKey = Deno.env.get('WEB_PUSH_VAPID_PUBLIC_KEY'); const privateKey = Deno.env.get('WEB_PUSH_VAPID_PRIVATE_KEY');
  if (!publicKey || !privateKey) throw new Error('Web Push VAPID keys are not configured');
  webpush.setVapidDetails(Deno.env.get('WEB_PUSH_VAPID_SUBJECT') || 'mailto:support@evolves.site', publicKey, privateKey);
  await webpush.sendNotification(JSON.parse(delivery.push_token), JSON.stringify({ title: delivery.title, body: delivery.body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: '/app', category: delivery.category } }));
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (request.headers.get('authorization') !== `Bearer ${serviceKey}`) return new Response('Unauthorized', { status: 401 });
  const { data, error } = await db.rpc('claim_due_push_deliveries');
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const results = await Promise.all((data as Delivery[]).map(async (delivery) => {
    try {
      if (delivery.platform === 'android') await sendAndroid(delivery);
      else if (delivery.platform === 'ios') await sendIos(delivery);
      else await sendWeb(delivery);
      await db.from('push_delivery_log').update({ status: 'sent', sent_at: new Date().toISOString(), error_message: null }).eq('id', delivery.delivery_id);
      return { ok: true };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message.slice(0, 1000) : 'Push delivery failed';
      await db.from('push_delivery_log').update({ status: 'failed', error_message: message }).eq('id', delivery.delivery_id);
      if (/registration-token-not-registered|UNREGISTERED|BadDeviceToken|410 Gone/i.test(message)) {
        await db.from('push_devices').delete().eq('user_id', delivery.user_id).eq('device_id', delivery.device_id);
      }
      return { ok: false, message };
    }
  }));
  return Response.json({ claimed: results.length, sent: results.filter((result) => result.ok).length, failed: results.filter((result) => !result.ok).length });
});
