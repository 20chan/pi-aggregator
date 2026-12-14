// Plain JS on purpose: it is served as-is from /sw.js (no bundling).
const CACHE = 'agg-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key !== CACHE) {
          await caches.delete(key);
        }
      }
      await self.clients.claim();
    })(),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) {
    return;
  }
  // Live streams, auth redirects and the socket are never cached.
  if (
    url.pathname.endsWith('/events') ||
    url.pathname.startsWith('/api/auth/') ||
    url.pathname.startsWith('/ws/')
  ) {
    return;
  }
  // Opening an image or file link is a navigation too; it must reach the server, not the SPA shell.
  if (request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(
      networkFirst(new Request('/index.html')).catch(() => Response.error()),
    );
    return;
  }
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.includes('/artifacts/')
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirst(request));
  }
});

self.addEventListener('message', (event) => {
  // Sent on logout: cached transcripts must not outlive the session on a shared device.
  if (event.data === 'clear') {
    event.waitUntil(caches.delete(CACHE));
  }
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' });
      const visible = windows.some(
        (c) =>
          c.visibilityState === 'visible' &&
          new URL(c.url).pathname === data.url,
      );
      if (visible) {
        return;
      }
      await self.registration.showNotification(data.title ?? 'pi aggregator', {
        body: data.body ?? '',
        tag: data.tag,
        data: { url: data.url ?? '/' },
        icon: '/icon-192.png',
        badge: '/icon-192.png',
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/';
  event.waitUntil(
    (async () => {
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            await client.navigate(url);
          }
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
