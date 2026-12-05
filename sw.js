// Uloží soubory aplikace do telefonu, aby fungovala i bez internetu.
// Při každé změně aplikace zvyš číslo verze.
const CACHE = 'demi-v10';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json',
  'img/logo-orez.png', 'img/ikona-192.png', 'img/ikona-512.png'];

// Při instalaci stáhne vždy čerstvé soubory (ne staré z paměti prohlížeče)
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) =>
    c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Nejdřív zkusí internet (nejnovější verze), bez internetu použije uloženou kopii.
// 'no-cache' = vždy se zeptá serveru, jestli nemá novější verzi (nepoužije 10min paměť)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(new Request(e.request.url, { cache: 'no-cache' }))
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })) // ignoruje ?v=…
  );
});
