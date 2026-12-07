/* global self, caches */
const fallbackCache = 'mcs-offline-v1';
const offline = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(fallbackCache).then(cache => cache.add(offline)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('mcs-offline-') && key !== fallbackCache).map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(async () => {
    const fallback = await caches.match(offline);
    return fallback ?? Response.error();
  }));
});
