/* WDS service worker — cache-first so the app works offline after the first visit, plus web push. */
const VERSION = 'wds-v2.2.4';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/favicon-32.png',
  './icons/favicon.ico',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/autoprod-logo-64.png',
  './vendor/zxing.min.js',
  './vendor/xlsx.mini.min.js',
  './history-2026-11-23-25.json',
  './import-history.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchAndUpdate = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached || caches.match('./index.html'));
      return cached || fetchAndUpdate;
    })
  );
});

/* v2.0.0 web push: announcements, roster, leave, chat, assignments, low stock, handovers. */
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: 'WDS', body: event.data ? event.data.text() : '' }; }
  const title = d.title || 'WDS';
  event.waitUntil((async () => {
    await self.registration.showNotification(title, {
      body: d.body || '', tag: d.tag || 'wds', renotify: true,
      icon: './icons/icon-192.png', badge: './icons/favicon-32.png', data: { url: d.url || './#home' }
    });
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    list.forEach((c) => c.postMessage({ type: 'wds-push' }));
  })());
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './#home';
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if ('focus' in c) { c.postMessage({ type: 'wds-open', url }); return c.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});

/* v2.0.4: if the browser replaces this phone's push subscription, subscribe again with the same key
   and tell open WDS windows so they re-save it on the server. */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      const sub = event.newSubscription || await self.registration.pushManager.subscribe(key ? { userVisibleOnly: true, applicationServerKey: key } : { userVisibleOnly: true });
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      list.forEach((c) => c.postMessage({ type: 'wds-push-resub', sub: sub ? sub.toJSON() : null }));
    } catch (e) {}
  })());
});
