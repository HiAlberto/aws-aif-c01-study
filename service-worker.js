const CACHE_NAME = 'aws-aif-c01-v1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  './questions.js',
  './icon-192.png',
  './icon-512.png',
  'https://unpkg.com/vis-network/standalone/umd/vis-network.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((response) => {
      return response || fetch(e.request);
    })
  );
});
