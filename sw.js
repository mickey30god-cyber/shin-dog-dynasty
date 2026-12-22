const CACHE = "shindog-pwa-v014";
const CORE = [
  "./", "./index.html", "./manifest.json",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
  "./css/style.css?v=0.1.4",
  "./js/data_terms.js?v=0.1.4",
  "./js/audio_engine.js?v=0.1.4",
  "./js/board_renderer.js?v=0.1.4",
  "./js/village_engine.js?v=0.1.4",
  "./js/ui_shell.js?v=0.1.4",
  "./js/autotest_sim.js?v=0.1.4",
  "./js/game_v014.js?v=0.1.4"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const url = e.request.url;
  // version.json 與主頁採網路優先，確保自動檢查更新即時準確
  if (url.includes("version.json") || e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request, { cache: "no-store" })
        .then(res => {
          if (res && res.ok && e.request.mode === "navigate") {
            const cp = res.clone();
            caches.open(CACHE).then(c => c.put("./index.html", cp));
          }
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
