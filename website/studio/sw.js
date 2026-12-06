// Orange Studio's offline helper (a "service worker"). It keeps a copy of the Studio, and of Python
// for Orange+ once it has been used, so the installed app opens and runs without the internet.
const VERSION = '__VERSION__';
const APP = 'orange-studio-' + VERSION;
const PYTHON = 'orange-python-0.27.7';
const FONTS = 'orange-fonts';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('orange-studio-') && key !== APP) await caches.delete(key);
    await self.clients.claim();
  })());
});

// show the saved copy straight away, and fetch a newer one in the background for next time
async function staleWhileRevalidate(cacheName, request, key) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(key || request, { ignoreSearch: true });
  const fresh = fetch(request).then((res) => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(key || request, res.clone());
    return res;
  }).catch(() => null);
  return saved || (await fresh) || new Response('You are offline, and Orange Studio has not been saved on this computer yet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

// Python's files never change for one version, so a saved copy is always right
async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.startsWith(new URL('./', self.location).pathname)) {
    if (url.pathname.includes('/pyodide/')) return; // the desktop app's local Python; not on the website
    const key = req.mode === 'navigate' ? new Request('./', { mode: 'same-origin' }).url : undefined;
    event.respondWith(staleWhileRevalidate(APP, req, key));
  } else if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/pyodide/v0.27.7/')) {
    event.respondWith(cacheFirst(PYTHON, req));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(FONTS, req));
  }
});
