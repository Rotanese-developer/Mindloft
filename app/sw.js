// Mindloft — service worker: keeps the app itself available offline.
// Your notes are not stored here; they live in IndexedDB on this device.
// VERSION and FILES are written by tools/stamp-sw.mjs — run it after changing any app file.

const VERSION = 'f6759f7ffbbe';
const FILES = ["./","./css/app.css","./icons/favicon-32.png","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./js/charts.js","./js/core/ailimit.js","./js/core/crypto.js","./js/core/importer.js","./js/core/llm.js","./js/core/markdown.js","./js/core/merge.js","./js/core/search.js","./js/core/text.js","./js/core/util.js","./js/core/zip.js","./js/db.js","./js/editor.js","./js/icons.js","./js/main.js","./js/media.js","./js/render.js","./js/router.js","./js/store.js","./js/sync/backup.js","./js/sync/filesync.js","./js/sync/github.js","./js/sync/sync.js","./js/themes.js","./js/ui.js","./js/views/ai.js","./js/views/calendar.js","./js/views/common.js","./js/views/graph.js","./js/views/home.js","./js/views/insights.js","./js/views/lists.js","./js/views/object.js","./js/views/search.js","./js/views/settings.js","./js/views/tasks.js","./manifest.webmanifest"];

const CACHE = 'mindloft-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Fetch fresh copies (not the browser's HTTP cache) so a new version is complete and consistent.
    await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('mindloft-') && key !== CACHE) await caches.delete(key);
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
  // Only the app's own files. Calls to GitHub or an AI provider always go to the network.
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // The app is a single page with #/routes: its own page gets the cached shell (works offline).
    // Other pages under this folder (such as the Crumbs app in crumbs/) are left to the network
    // and their own service worker.
    const scope = new URL(self.registration.scope).pathname;
    const rest = url.pathname.startsWith(scope) ? url.pathname.slice(scope.length) : null;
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
