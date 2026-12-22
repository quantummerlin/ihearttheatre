/* iHeartTheatre — sw_v11.js
   Network-first for HTML, cache-first for static assets */

var CACHE_VERSION  = 'iht-v3';
var STATIC_CACHE   = 'iht-v3-static';
var PAGE_CACHE     = 'iht-v3-pages';

var PRECACHE_URLS = [
  '/css/style.css',
  '/css/app.css',
  '/css/shared.css',
  '/css/reviews.css',
  '/css/shows.css',
  '/css/musicals.css',
  '/css/submit-forms.css',
  '/js/main.js',
  '/js/shared.js',
  '/js/search.js',
  '/manifest.json',
  '/data/ticker.json',
  '/data/calendar.json',
  '/icons/icon-192x192.png',
  '/offline.html'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(STATIC_CACHE).then(function (cache) {
      return cache.addAll(PRECACHE_URLS.map(function (u) {
        return new Request(u, { cache: 'reload' });
      })).catch(function () {});
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.startsWith('iht-') && key !== STATIC_CACHE && key !== PAGE_CACHE) {
          return caches.delete(key);
        }
      }));
    }).then(function () { return clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);

  // Only handle same-origin GET requests
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  var isHTML = req.headers.get('Accept') && req.headers.get('Accept').indexOf('text/html') !== -1;
  var isStatic = /\.(css|js|woff2?|svg|png|jpg|webp|ico|json)$/.test(url.pathname);

  if (url.pathname.endsWith('.json') || ['/js/main.js','/js/journey.js','/js/playhouse.js'].includes(url.pathname)) {
    e.respondWith((async function () {
      var cache = await caches.open(STATIC_CACHE);
      try {
        var response = await fetch(req, { cache: 'no-cache' });
        if (response.ok) await cache.put(req, response.clone()).catch(function () {});
        if (response.status < 500) return response;
        return (await cache.match(req)) || response;
      } catch (error) {
        return (await cache.match(req)) || Response.error();
      }
    })());
  } else if (isHTML) {
    // Network-first for HTML
    e.respondWith(
      fetch(req).then(function (res) {
        var clone = res.clone();
        caches.open(PAGE_CACHE).then(function (c) { c.put(req, clone); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          return cached || caches.match('/offline.html') || new Response('Offline', { headers: { 'Content-Type': 'text/plain' } });
        });
      })
    );
  } else if (isStatic) {
    // Cache-first for static assets
    e.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          var clone = res.clone();
          caches.open(STATIC_CACHE).then(function (c) { c.put(req, clone); });
          return res;
        });
      })
    );
  }
});
