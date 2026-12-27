import { u } from '../lib/site';

// Always asks the network first, so news is never stale. The saved copy is only
// used when the phone is offline.
const worker = (home: string) => `const CACHE = 'pages-1', HOME = ${JSON.stringify(home)}, KEEP = 60;
addEventListener('install', (e) => { skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.add(HOME))); });
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(HOME)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()).then(async () => {
        const keys = (await cache.keys()).filter((k) => new URL(k.url).pathname !== HOME);
        await Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP)).map((k) => cache.delete(k)));
      }));
      return res;
    } catch (err) {
      const saved = (await cache.match(e.request)) ?? (e.request.mode === 'navigate' ? await cache.match(HOME) : undefined);
      if (saved) return saved;
      throw err;
    }
  })());
});
`;
export const GET = () => new Response(worker(u('/')), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
