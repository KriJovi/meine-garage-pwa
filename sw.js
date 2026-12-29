const CACHE_NAME = 'meine-garage-shell-v4';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './tokens.css',
  './base.css',
  './components.css',
  './print.css',
  './app.js',
  './defaultState.js',
  './store.js',
  './imageDb.js',
  './format.js',
  './maintenance.js',
  './fuelCalc.js',
  './imageCompress.js',
  './clipboard.js',
  './icons.js',
  './voiceInput.js',
  './qrCode.js',
  './dashboardView.js',
  './maintenanceView.js',
  './fuelView.js',
  './setupView.js',
  './vaultView.js',
  './studioView.js',
  './logbookView.js',
  './printSheet.js',
  './uiOverlays.js',
  './e46-hero.jpg',
  './e46-before.jpg',
  './e46-after-demo.jpg',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Google Fonts: stale-while-revalidate
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
    return;
  }

  // Own origin: cache-first with network fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => {
            if (request.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return undefined;
          });
      }),
    );
  }
});
