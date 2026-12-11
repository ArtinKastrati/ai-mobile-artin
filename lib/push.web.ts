import { supabase } from '@/lib/supabase';
import { VAPID_PUBLIC_KEY } from '@/lib/pushConfig';

/**
 * Website push. Uses the service worker in public/sw.js, which only runs in
 * the production build (not the dev server). On iPhone, web push works only
 * when the site has been added to the home screen.
 */

export type PushState = 'on' | 'off' | 'denied' | 'unsupported';

function supported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!supported()) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

function keyBytes(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function getPushState(): Promise<PushState> {
  const reg = await registration();
  if (!reg) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await reg.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export async function enablePush(lang: string): Promise<PushState> {
  const reg = await registration();
  if (!reg) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) as BufferSource }));
  const json = sub.toJSON();
  const { error } = await supabase.rpc('save_push_token', { p_kind: 'web', p_token: sub.endpoint, p_subscription: json, p_lang: lang });
  return error ? 'off' : 'on';
}

export async function disablePush(): Promise<PushState> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_tokens').delete().eq('token', sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
  return reg ? 'off' : 'unsupported';
}

/** The service worker opens the page itself when a notification is tapped. */
export function onPushOpened(_open: (url: string) => void): () => void {
  return () => {};
}
