// Keep one offline shell per installation path. GitHub Pages may share an origin
// with other projects, so only rotate caches belonging to this scope.
const PREFIX = 'studytube:' + self.registration.scope + ':';
const CACHE = PREFIX + '1.4.0-course';
const SHELL = [
  './', 'index.html', 'interface.css', 'quests.css', 'playlists.js', 'feeds.js', 'isles.js', 'adventure.js', 'lesson-flow.js', 'robot.js', 'workshop.js', 'workshop.css', 'fonts/pixelify-sans.woff2', 'study-tools.css', 'app.js', 'vendor/qr.js',
  'art/twilight.svg', 'fonts/dm-sans.woff2', 'manifest.webmanifest', 'icons/icon-192.png',
  'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];
const urls = new Set(SHELL.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(file => new Request(file, {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if(!urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if(res.ok){
        try { await cache.put(url.href, res.clone()); } catch { /* Serve the response even at quota. */ }
        return res;
      }
      return (await cache.match(url.href)) || res;
    } catch {
      return (await cache.match(url.href)) || Response.error();
    }
  })());
});
