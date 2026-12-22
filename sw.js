const CACHE = "shindog-pwa-v012";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([
    "./", "./index.html", "./css/style.css?v=0.1.2",
    "./js/data_terms.js?v=0.1.2", "./js/board_renderer.js?v=0.1.2",
    "./js/village_engine.js?v=0.1.2", "./js/ui_shell.js?v=0.1.2", "./js/game_v012.js?v=0.1.2"
  ])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
