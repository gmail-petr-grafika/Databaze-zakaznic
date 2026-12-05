// Uloží soubory aplikace do telefonu, aby fungovala i bez internetu.
// Při každé změně aplikace zvyš číslo verze.
const CACHE = 'demi-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json',
  'img/logo-orez.png', 'img/ikona-192.png', 'img/ikona-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Nejdřív zkusí internet (nejnovější verze), bez internetu použije uloženou kopii
self.addEventListener('fetch', (e) => {
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
