// Щоб сайт відкривався і без інтернету: спершу мережа, якщо її немає, остання збережена сторінка
const CACHE = 'page';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(6000) });
      if (r.ok) await cache.put('/', r.clone());
      return r;
    } catch {
      return (await cache.match('/')) || Response.error();
    }
  })());
});
