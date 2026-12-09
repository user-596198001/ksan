/* KSAN offline cache (service worker). Lets KSAN install as an app and
   run without internet. The version below changes on every rebuild, so
   visitors pick up new files on their next visit. */
var VERSION = 'ksan-9ab9b010f9';
var FILES = [
"./",
"404.html",
"academics-page.js",
"academics.css",
"academics.html",
"academics.js",
"apple-touch-icon.png",
"assistant.js",
"car-sketch.js",
"chess.html",
"chess.js",
"counter.js",
"demo.css",
"demo.html",
"demo.js",
"desktop.html",
"desktop.js",
"favicon.svg",
"games.css",
"games.js",
"garage-data.js",
"garage.css",
"garage.html",
"garage.js",
"icon-192.png",
"icon-512.png",
"icon-maskable-512.png",
"index.html",
"journal.html",
"klinux.css",
"klinux.html",
"klinux.js",
"ksan-config.js",
"linux.html",
"manifest.webmanifest",
"os-data.js",
"os.css",
"os.html",
"os.js",
"os3.css",
"project-civic-audio.html",
"project-esp32-radar.html",
"project-majin-cb.html",
"projects.html",
"radar.js",
"range-counter.js",
"script.js",
"splash.css",
"style.css",
"term.css",
"terminal.js",
"tv.css",
"tv.html",
"tv.js"
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('ksan-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  var fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !fonts) return;           /* weather etc. go straight to the network */
  if (req.mode === 'navigate') {                                   /* pages: fresh when online, cached when not */
    e.respondWith(fetch(req).then(function (r) {
      var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); return r;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('./index.html'); });
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: !fonts }).then(function (hit) {   /* files: cached first, refreshed in the background */
    var net = fetch(req).then(function (r) {
      if (r && (r.ok || r.type === 'opaque')) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return r;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
