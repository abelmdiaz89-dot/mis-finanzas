// Primero la red (para recibir actualizaciones); sin conexión usa la copia guardada.
const CACHE = 'finanzas-v1';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => {
  const html = await (await fetch('./')).text();
  const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1]);
  await c.addAll(['./', ...assets]);
}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('./'))));
});
