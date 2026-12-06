/// <reference lib="webworker" />
import { precacheAndRoute } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope;
precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

interface PushPayload { title: string; body: string; kind: string; data?: { silent?: boolean; surgery?: boolean; snoozeToken?: string } }

self.addEventListener('push', (event) => {
  const p = (event.data?.json() ?? { title: 'Hábitos', body: '', kind: 'otro' }) as PushPayload;
  const surgery = Boolean(p.data?.surgery);
  event.waitUntil(self.registration.showNotification(p.title, {
    body: p.body,
    tag: p.kind,
    silent: Boolean(p.data?.silent),
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: p.data ?? {},
    // @ts-expect-error: `actions` existe en NotificationOptions de los service workers
    actions: surgery ? [{ action: 'snooze', title: 'Silenciar 4 h' }] : [],
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data as { snoozeToken?: string };
  if (event.action === 'snooze' && data.snoozeToken) {
    event.waitUntil(fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/snooze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      body: JSON.stringify({ token: data.snoozeToken }),
    }));
    return;
  }
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all[0]) return all[0].focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});
