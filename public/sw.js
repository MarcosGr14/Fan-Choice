const CACHE = 'fan-choice-shell-v4';
const MEDIA = 'fan-choice-media-v4';
const SHELL = ['/', '/manifest.webmanifest?v=2', '/icons/favicon-48.png?v=2',
  '/icons/icon-192.png?v=2', '/icons/icon-512.png?v=2'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => /^fan-choice-(?:shell|media)-v\d+$/.test(key) && key !== CACHE && key !== MEDIA)
    .map(key => caches.delete(key)))));
});

async function remember(cacheName, request, response) {
  if (!response.ok || response.status !== 200 || response.redirected) return;
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
  if (cacheName === MEDIA) {
    const entries = await cache.keys();
    await Promise.all(entries.slice(0, Math.max(0, entries.length - 80)).map(entry => cache.delete(entry)));
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
    url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname === '/health' ||
    request.headers.has('range')) return;

  const navigation = request.mode === 'navigate';
  const immutable = /^\/assets\/[^/]+-[\w-]{8}\.[a-z0-9]+$/i.test(url.pathname);
  const image = /\.(?:svg|png|webp|avif|jpe?g)$/i.test(url.pathname);
  if (!navigation && !immutable && !image) return;

  const shellAsset = SHELL.includes(url.pathname + url.search);
  const cacheName = navigation || immutable || shellAsset ? CACHE : MEDIA;
  const key = navigation ? '/' : request;
  const cached = caches.open(cacheName).then(cache => cache.match(key)).catch(() => undefined);
  const fetched = immutable ? cached.then(hit => hit ? null : fetch(request)) : fetch(request);

  event.waitUntil(fetched.then(response => {
    if (!response || (navigation && !response.headers.get('content-type')?.startsWith('text/html'))) return;
    return remember(cacheName, key, response.clone());
  }).catch(() => undefined));

  event.respondWith(fetched.then(async response => {
    if (response && (!navigation || response.status < 500)) return response;
    return await cached ?? response ?? Response.error();
  }).catch(async () => await cached ?? Response.error()));
});
