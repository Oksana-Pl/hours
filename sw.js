const CACHE = 'hours-v1';
const SHELL = ['./','index.html','styles.css','app.js','config.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hours-') && k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const own = u.origin === location.origin, sdk = u.host === 'www.gstatic.com';
  if (!own && !sdk) return;
  const fromNet = () => fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
  e.respondWith(sdk ? caches.match(e.request).then(r => r || fromNet())
                    : fromNet().catch(() => caches.match(e.request, {ignoreSearch:true})));
});
