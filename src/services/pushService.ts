import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '@/lib/supabase';

export interface PushPreferences {
  reminders_enabled: boolean;
  reminder_time: string;
  inactivity_enabled: boolean;
  timezone: string;
}

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  reminders_enabled: false,
  reminder_time: '19:00',
  inactivity_enabled: false,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
};

function deviceId() {
  const key = 'efit-push-device-id-v1';
  let id = localStorage.getItem(key);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(key, id); }
  return id;
}

function vapidBytes(value: string) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

async function registerWebPush(userDeviceId: string) {
  const publicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY as string | undefined;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('Este navegador não oferece notificações push. Use o app instalado ou um navegador compatível.');
  }
  if (!publicKey) throw new Error('As notificações web ainda não foram configuradas para este ambiente.');
  if (!window.isSecureContext) throw new Error('Push no navegador precisa de HTTPS ou localhost. Um endereço IP local em HTTP não permite ativar notificações.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Permita notificações nas configurações do navegador para ativar os lembretes.');
  const worker = await navigator.serviceWorker.register('/push-sw.js');
  const subscription = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidBytes(publicKey) });
  const { error } = await supabase!.rpc('register_push_device', { p_device_id: userDeviceId, p_platform: 'web', p_push_token: JSON.stringify(subscription.toJSON()) });
  if (error) throw error;
}

async function registerNativePush(userDeviceId: string) {
  let permission = await PushNotifications.checkPermissions();
  if (permission.receive !== 'granted') permission = await PushNotifications.requestPermissions();
  if (permission.receive !== 'granted') throw new Error('Permita notificações nas configurações do aparelho para ativar os lembretes.');
  const platform = Capacitor.getPlatform();
  const token = await new Promise<string>(async (resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('O registro push demorou demais. Confira a configuração Firebase/APNs e tente novamente.')), 12000);
    const registration = await PushNotifications.addListener('registration', async ({ value }) => { window.clearTimeout(timeout); await registration.remove(); await failed.remove(); resolve(value); });
    const failed = await PushNotifications.addListener('registrationError', async (event) => { window.clearTimeout(timeout); await registration.remove(); await failed.remove(); reject(new Error(event.error || 'Não foi possível registrar este aparelho para notificações.')); });
    try { await PushNotifications.register(); } catch (error) { window.clearTimeout(timeout); await registration.remove(); await failed.remove(); reject(error); }
  });
  const { error } = await supabase!.rpc('register_push_device', { p_device_id: userDeviceId, p_platform: platform, p_push_token: token });
  if (error) throw error;
}

export async function registerPushDevice() {
  if (!supabase) throw new Error('Conecte uma conta sincronizada para salvar as preferências de notificações.');
  const id = deviceId();
  if (Capacitor.isNativePlatform()) await registerNativePush(id);
  else await registerWebPush(id);
}

export async function unregisterPushDevice() {
  if (!supabase) return;
  const id = localStorage.getItem('efit-push-device-id-v1');
  if (!id) return;
  if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
    const worker = await navigator.serviceWorker.getRegistration('/push-sw.js');
    const subscription = await worker?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  }
  const { error } = await supabase.rpc('unregister_push_device', { p_device_id: id });
  if (error) throw error;
}

export async function loadPushPreferences(userId: string): Promise<PushPreferences> {
  if (!supabase || !userId) return DEFAULT_PUSH_PREFERENCES;
  const { data, error } = await supabase.from('push_preferences').select('reminders_enabled,reminder_time,inactivity_enabled,timezone').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? { ...DEFAULT_PUSH_PREFERENCES, ...data, reminder_time: String(data.reminder_time).slice(0, 5) } : DEFAULT_PUSH_PREFERENCES;
}

export async function savePushPreferences(userId: string, preferences: PushPreferences) {
  if (!supabase || !userId) throw new Error('Conecte uma conta sincronizada para salvar suas preferências.');
  const values = { user_id: userId, ...preferences, updated_at: new Date().toISOString() };
  if (preferences.reminders_enabled || preferences.inactivity_enabled) await registerPushDevice();
  else await unregisterPushDevice();
  const { error } = await supabase.from('push_preferences').upsert(values, { onConflict: 'user_id' });
  if (error) throw error;
}
