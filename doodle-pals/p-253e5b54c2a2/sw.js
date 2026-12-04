// Doodle Pals offline cache (build mx8ml7bi)
const CACHE = 'doodlepals-mx8ml7bi';
const FILES = ["./","fonts/Baloo2-600-latin-ext.woff2","fonts/Baloo2-600-latin.woff2","fonts/Baloo2-800-latin-ext.woff2","fonts/Baloo2-800-latin.woff2","fonts/BalooBhaijaan2-600-arabic.woff2","fonts/BalooBhaijaan2-600-latin-ext.woff2","fonts/BalooBhaijaan2-600-latin.woff2","fonts/BalooBhaijaan2-800-arabic.woff2","fonts/BalooBhaijaan2-800-latin-ext.woff2","fonts/BalooBhaijaan2-800-latin.woff2","fonts/fonts.css","fonts/Nunito-600-latin-ext.woff2","fonts/Nunito-600-latin.woff2","fonts/Nunito-800-latin-ext.woff2","fonts/Nunito-800-latin.woff2","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","manifest.webmanifest"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('doodlepals-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // the page itself: network first (so updates arrive), cache when offline; everything else: cache first
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put('./', c)); return r; }).catch(() => caches.match('./')));
  } else {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  }
});
