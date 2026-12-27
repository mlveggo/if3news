// The service worker, as text. It always asks the network first, so news is
// never stale. The saved copies are only used when the phone is offline.
//
// Browser caches are shared by every site on the same host, which on GitHub
// Pages means every project of the same owner. All names therefore start with
// this site's own prefix, and nothing without that prefix is touched.
//
// Pages and shared files (styles, fonts, scripts in _astro/) are kept apart, so
// that opening many pages never throws out the files those pages need.
export const worker = (home: string) => String.raw`const HOME = ${JSON.stringify(home)}, SHARED = HOME + '_astro/', KEEP = 60;
const MINE = 'if3news:' + HOME + ':', PAGES = MINE + 'pages-1', ASSETS = MINE + 'assets-1';
const get = async (url, options) => {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(url + ' answered ' + res.status);
  return res;
};
// Saves the homepage with the styles, scripts and fonts it needs. If any of them
// fails, the install fails and the browser tries again on the next visit.
const saveHome = async () => {
  const pages = await caches.open(PAGES), assets = await caches.open(ASSETS), seen = new Set();
  const saveAssets = (text) => Promise.all((text.match(new RegExp(SHARED + '[\\w.@~%-]+', 'g')) ?? []).map(async (url) => {
    if (seen.has(url)) return;
    seen.add(url);
    const res = await get(url), copy = res.clone();
    await assets.put(url, res);
    if (/\.(css|js)$/.test(url)) await saveAssets(await copy.text());
  }));
  const res = await get(HOME, { cache: 'reload' }), copy = res.clone();
  await saveAssets(await copy.text());
  await pages.put(HOME, res);
};
const savePage = async (request, res) => {
  const pages = await caches.open(PAGES);
  await pages.put(request, res);
  const keys = (await pages.keys()).filter((k) => new URL(k.url).pathname !== HOME);
  await Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP)).map((k) => pages.delete(k)));
};
addEventListener('install', (e) => { skipWaiting(); e.waitUntil(saveHome()); });
addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith(MINE) && k !== PAGES && k !== ASSETS);
  await Promise.all(old.map((k) => caches.delete(k)));
  await clients.claim();
})()));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), shared = url.pathname.startsWith(SHARED);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(HOME)) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(shared ? caches.open(ASSETS).then((c) => c.put(e.request, copy)) : savePage(e.request, copy));
      }
      return res;
    } catch (err) {
      const cache = await caches.open(shared ? ASSETS : PAGES);
      const saved = (await cache.match(e.request)) ?? (e.request.mode === 'navigate' ? await cache.match(HOME) : undefined);
      if (saved) return saved;
      throw err;
    }
  })());
});
`;
