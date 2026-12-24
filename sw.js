const CACHE_VERSION = 'tsa-shell-v62';

const APP_SHELL = [
  './',
  './index.html',
  './app.js',
  './sets.js',
  './styles.css',
  './board.js',
  './board.css',
  './scheme-editor.js',
  './library.js',
  './workouts.js',
  './earned.js',
  './machines.js',
  './transfer.js',
  './machine-editor.js',
  './manifest.json',
  './program_data.json',
  './firebase-config.js',
  './firebase-init.js',
  './assets/anvil-header.svg',
  './assets/anvil-logo.svg',
  './assets/anvil-mark.svg',
  './assets/anvil-mark-gold.svg',
  './assets/favicon-32.png',
  './assets/apple-touch-icon.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      // cache: 'reload' bypasses the browser's HTTP cache. Without it, a new version can precache a
      // stale copy of a file the host still allows caching (GitHub Pages: 10 minutes) and serve it until the next release.
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const isAppShell = request.method === 'GET' &&
    (url.origin === self.location.origin || url.href.startsWith('https://www.gstatic.com/firebasejs/'));
  // Firebase auth and Firestore traffic goes straight to the network instead of being proxied through here.
  if (!isAppShell) return;
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
