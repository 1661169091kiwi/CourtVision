self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) => c.addAll(files))
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('cv-') && k !== version).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
)
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin || e.request.method !== 'GET') return
  const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
  if (files.includes(path))
    e.respondWith(caches.open(version).then(async (c) => (await c.match(path)) || fetch(e.request)))
})
