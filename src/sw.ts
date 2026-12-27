/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { buildNotificationOptions, normalizePushPayload, resolveNotificationUrl } from './pwa/pushHandlers';

type PrecacheManifest = Array<{ url: string; revision: string | null }>;

// O TypeScript do app usa a lib DOM (self = Window); no worker o objeto é outro.
// O literal `self.__WB_MANIFEST` abaixo é o ponto de injeção do Workbox.
declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: PrecacheManifest };

self.addEventListener('install', () => {
  // registerType: 'autoUpdate' — o novo worker assume assim que terminar o precache.
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

// Mesmo precache do generateSW anterior (sem runtimeCaching da API: dados de
// saúde/pagamento não podem ir para o Cache Storage; ver ADR 0005).
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('push', (event) => {
  const payload = normalizePushPayload(event.data?.text() ?? null, self.location.origin);
  event.waitUntil(
    self.registration.showNotification(payload.title, buildNotificationOptions(payload, import.meta.env.BASE_URL)),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const template = (event.notification.data as { url?: unknown } | undefined)?.url;
  const path = resolveNotificationUrl(template, self.location.origin);
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => client.url === target);
      if (existing) return existing.focus();
      return self.clients.openWindow(target);
    }),
  );
});
