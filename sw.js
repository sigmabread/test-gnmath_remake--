const CACHE_NAME = 'gn-math-cache-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/script.js',
  '/style.css'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  // For navigation (HTML) use network-first then cache fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('/index.html')))
    );
    return;
  }

  // For other requests prefer cache, then network and cache the result
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      try { caches.open(CACHE_NAME).then(cache => cache.put(req, res.clone())); } catch (e) {}
      return res;
    })).catch(() => {
      // fallback to cached index for unknown failures
      return caches.match('/index.html');
    })
  );
});

// Allow main thread to ask the SW to cache a list of URLs (optional)
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data && data.type === 'CACHE_URLS' && Array.isArray(data.urls)) {
    caches.open(CACHE_NAME).then(cache => cache.addAll(data.urls)).catch(() => {});
  }
});
