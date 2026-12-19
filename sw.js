// Ťuk-ťuk – offline support.
// The page itself: network first (so updates arrive right away), the saved copy when offline or when the
// network hasn't answered within 3 s (weak signal would otherwise leave a blank screen).
// Fonts (fonts/), the Supabase library and icons: served from the saved copy, refreshed in the background.
// Itinerary data (supabase.co) is not handled here: the page keeps its own copy of the last loaded days.
// Bump CACHE when a file in SHELL changes. v2: the Supabase library is checked by hash, which needs a fresh
// (CORS) copy. v3: the Thai font. v4: Ťuk-ťuk, the Barvy look and new icons.
const CACHE = 'ht-v4';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './tuk-tuk.png',
  './fonts/geist-latin.woff2', './fonts/geist-latin-ext.woff2',
  './fonts/noto-sans-thai-looped.woff2', './fonts/space-grotesk-latin.woff2', './fonts/space-grotesk-latin-ext.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return;

  if (req.mode === 'navigate') {
    const net = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy));
      }
      return res;
    });
    e.waitUntil(net.catch(() => {})); // keep fetching (and saving) the new page after the saved copy was shown
    e.respondWith(new Promise((resolve) => {
      const saved = () => caches.match('./index.html');
      const timer = setTimeout(() => saved().then((hit) => { if (hit) resolve(hit); }), 3000);
      net.then(
        (res) => { clearTimeout(timer); resolve(res); },
        () => { clearTimeout(timer); saved().then((hit) => resolve(hit || Response.error())); }
      );
    }));
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});
