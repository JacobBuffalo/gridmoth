// Keeps GridMoth working with no connection, by answering from a saved copy.
// workshop/release.py fills in the next two lines. Run it before publishing.
const VERSION = 'ceaf5c35ab';
const FILES = ["./", "css/app.css", "data/puzzles.json", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "js/art.js", "js/board.js", "js/controls.js", "js/engine.js", "js/game.js", "js/screens.js", "js/store.js", "manifest.webmanifest"];

const CACHE = `gridmoth-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' skips the browser's own cache, so old files can't slip in.
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('gridmoth-') && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request, { ignoreSearch: true })) || fetch(request);
  })());
});
