// Crumbs — service worker: keeps the app itself available offline.
// What you log is not stored here; it lives in IndexedDB on this device.
// VERSION and FILES are written by tools/stamp-sw.mjs — run `npm run stamp` after changing any Crumbs file.

const VERSION = '9086c00d68cd';
const FILES = ["./","./css/app.css","./icons/favicon-32.png","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./js/catalog.js","./js/db.js","./js/logic.js","./js/main.js","./js/ui.js","./js/units.js","./manifest.webmanifest"];

const CACHE = 'crumbs-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Fresh copies (not the HTTP cache), so a new version is complete and consistent.
    await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('crumbs-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  if (req.mode === 'navigate') {
    // One page app with #/routes: its own page gets the cached shell, so it opens offline.
    const rest = url.pathname.slice(scope.pathname.length);
    if (rest !== '' && rest !== 'index.html') return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match('./index.html')) || (await cache.match('./')) || fetch(req);
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (e) {
      return new Response('Offline and not cached: ' + url.pathname, { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  })());
});
