/*
 * FoodRush service worker — makes the web app installable and lets it open
 * without a connection.
 *
 * - App code, fonts and icons (/_expo/, /assets/, /icons/) have unique names
 *   per build, so they are served from the cache first.
 * - Pages always try the network first, so a new deploy shows up right away;
 *   the last copy is used only when offline.
 * - Requests to other sites (Supabase data, Unsplash photos) are never
 *   touched: live data is never served stale from here.
 */
const VERSION = 'v2';
const STATIC_CACHE = `foodrush-static-${VERSION}`;
const PAGE_CACHE = `foodrush-pages-${VERSION}`;
const MAX_STATIC_ENTRIES = 80;

// On install, save the page and the app code it loads (/_expo/static/...),
// so the app can open offline even right after the first visit.
async function precache() {
  const res = await fetch('/', { cache: 'no-cache' });
  if (!res.ok) return;
  const html = await res.clone().text();
  await (await caches.open(PAGE_CACHE)).put('/', res);
  const files = [...html.matchAll(/(?:src|href)="(\/_expo\/static\/[^"]+)"/g)].map((m) => m[1]);
  if (files.length) await (await caches.open(STATIC_CACHE)).addAll(files);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// The page sends the fonts/icons it loaded before this worker took control
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'cache-urls' || !Array.isArray(data.urls)) return;
  const own = data.urls.filter((u) => {
    try { return new URL(u).origin === self.location.origin && new URL(u).pathname.startsWith('/assets/'); }
    catch { return false; }
  });
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(own)).catch(() => {}));
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: network first, cached copy when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/', { cacheName: PAGE_CACHE }))
    );
    return;
  }

  // Build files with unique names: cache first
  if (/^\/(_expo|assets|icons)\//.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(STATIC_CACHE)
            .then((c) => c.put(req, copy))
            .then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES));
        }
        return res;
      }))
    );
  }
});

// ── Push notifications (sent by supabase/functions/notify-order) ──
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'FoodRush';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag || undefined,        // a newer update for the same order replaces the older one
      renotify: !!data.tag,
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
