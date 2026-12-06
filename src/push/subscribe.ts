import { getSupabase } from '../data/supabase';

export function urlBase64ToUint8Array(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

export function subscriptionRow(sub: PushSubscription): { endpoint: string; p256dh: string; auth: string } {
  const j = sub.toJSON() as { endpoint?: string; keys: { p256dh: string; auth: string } };
  return { endpoint: j.endpoint ?? sub.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
}

export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'default' | 'granted';

export function pushState(): PushState {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return /iPhone|iPad/.test(navigator.userAgent) ? 'needs-install' : 'unsupported';
  }
  return Notification.permission as PushState;
}

/** Pide permiso (debe llamarse desde un toque del usuario) y guarda la suscripción. */
export async function subscribe(): Promise<PushState> {
  const st = pushState();
  if (st === 'unsupported' || st === 'needs-install') return st;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm as PushState;
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY) as BufferSource }));
  const { error } = await getSupabase().from('push_subscription').upsert(subscriptionRow(sub), { onConflict: 'endpoint' });
  if (error) throw new Error(error.message);
  return 'granted';
}

export interface PushSyncEnv {
  permission: NotificationPermission;
  getSubscription(): Promise<PushSubscription | null>;
  createSubscription(): Promise<PushSubscription>;
  save(row: { endpoint: string; p256dh: string; auth: string }): Promise<void>;
}

const browserEnv = (): PushSyncEnv | null => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return null;
  return {
    permission: Notification.permission,
    getSubscription: async () => (await navigator.serviceWorker.ready).pushManager.getSubscription(),
    createSubscription: async () => (await navigator.serviceWorker.ready).pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY) as BufferSource,
    }),
    async save(row) {
      const { error } = await getSupabase().from('push_subscription').upsert(row, { onConflict: 'endpoint' });
      if (error) throw new Error(error.message);
    },
  };
};

/**
 * Al abrir la app: si los avisos están permitidos, asegura que este dispositivo tiene suscripción guardada.
 * Recupera el caso en que el servidor la borró (404/410) o iOS la renovó.
 */
export async function syncPush(env: PushSyncEnv | null = browserEnv()): Promise<boolean> {
  if (!env || env.permission !== 'granted') return false;
  const sub = (await env.getSubscription()) ?? (await env.createSubscription());
  await env.save(subscriptionRow(sub));
  return true;
}
