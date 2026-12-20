/* StueForm 1.3: atomic offline installation, including all illustrations. */
const VERSION = '1.3';
const CACHE = 'stueform-offline-v1.3';
const FILES = [
  "./",
  "./index.html",
  "./styles.css?v=1.3",
  "./exercises.js?v=1.3",
  "./core.js?v=1.3",
  "./icons.js?v=1.3",
  "./app.js?v=1.3",
  "./manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/aroundworld.png?v=1.3",
  "./assets/climber-guide.webp?v=1.3",
  "./assets/climber.webp?v=1.3",
  "./assets/deadbug-guide.webp?v=1.3",
  "./assets/deadbug.webp?v=1.3",
  "./assets/deadlift-guide.webp?v=1.3",
  "./assets/deadlift.webp?v=1.3",
  "./assets/hammercurl.png?v=1.3",
  "./assets/icon-192.png?v=1.3",
  "./assets/icon-512.png?v=1.3",
  "./assets/planktap-guide.webp?v=1.3",
  "./assets/planktap.png?v=1.3",
  "./assets/planktap.webp?v=1.3",
  "./assets/pushup-guide.webp?v=1.3",
  "./assets/pushup.webp?v=1.3",
  "./assets/reversecrunch.png?v=1.3",
  "./assets/row-guide.webp?v=1.3",
  "./assets/row.webp?v=1.3",
  "./assets/squat-guide.webp?v=1.3",
  "./assets/squat-home.webp?v=1.3",
  "./assets/squat.webp?v=1.3",
  "./assets/suitcasecrunch.png?v=1.3",
  "./assets/suitcasesquat.png?v=1.3",
  "./assets/swing-guide.webp?v=1.3",
  "./assets/swing.webp?v=1.3",
  "./assets/triceps.png?v=1.3"
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(path => new Request(new URL(path, self.registration.scope), {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('stueform-offline-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'STUEFORM_STATUS' && event.ports?.[0]) event.ports[0].postMessage({version:VERSION,offline:true});
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request, {cache:'no-cache'});
        if (response.ok) { await cache.put(request, response.clone()); return response; }
        return await cache.match(request, {ignoreSearch:true}) || await cache.match(new URL('./index.html', self.registration.scope)) || response;
      } catch {
        return await cache.match(request, {ignoreSearch:true}) || await cache.match(new URL('./index.html', self.registration.scope)) || Response.error();
      }
    }
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch { return Response.error(); }
  })());
});
