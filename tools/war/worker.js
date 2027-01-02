// build.py prefixes this file with the path -> content revision map.
// Never touch the lobby's caches or prefetch anything at installation time.
const root = self.registration.scope;
const name = 'war-assets:' + root;
const key = path => new URL(path + '?rev=' + revisions[path], root).href;
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  try {
    const cache = await caches.open(name);
    const live = new Set(Object.keys(revisions).map(key));
    for (const r of await cache.keys()) if (!live.has(r.url)) await cache.delete(r);
  } catch { /* private browsing or disk quota */ }
})()));

self.addEventListener('fetch', event => {
  const r = event.request;
  if (r.method !== 'GET' || !r.url.startsWith(root) || r.headers.has('range') ||
      r.mode === 'navigate' || r.cache === 'no-store') return;
  const path = r.url.slice(root.length).split('?')[0];
  if (!Object.hasOwn(revisions, path)) return;
  const task = (async () => {
    let cache;
    const id = key(path);
    try {
      cache = await caches.open(name);
      if (r.cache !== 'reload') {
        const hit = await cache.match(id);
        if (hit) return {response: hit};
      }
    } catch { /* continue on the network */ }
    const response = await fetch(r);
    if (!cache || response.status !== 200 || response.redirected ||
        /no-store/i.test(response.headers.get('cache-control')) ||
        /text\/html/i.test(response.headers.get('content-type'))) return {response};
    const stored = cache.put(id, response.clone()).catch(() => {});
    return {response, stored};
  })();
  event.respondWith(task.then(t => t.response));
  event.waitUntil(task.then(t => t.stored).catch(() => {}));
});
