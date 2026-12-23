const CACHE = "shindog-pwa-v021";
const CORE = [
  "./", "./index.html", "./manifest.json?v=0.1.8",
  "./icons/icon-192.png?v=0.1.8", "./icons/icon-512.png?v=0.1.8", "./icons/apple-touch-icon.png?v=0.1.8",
  "./assets/heroes/battle/shu/guanyu.png",
  "./assets/heroes/battle/shu/zhangfei.png",
  "./assets/heroes/battle/shu/zhaoyun.png",
  "./assets/heroes/battle/shu/machao.png",
  "./assets/heroes/battle/shu/huangzhong.png",
  "./assets/heroes/battle/shu/zhuge.png",
  "./assets/heroes/battle/shu/liubei.png",
  "./assets/heroes/battle/wei/caocao.png",
  "./assets/heroes/battle/wu/zhouyu.png",
  "./assets/heroes/battle/wu/sunquan.png",
  "./assets/heroes/battle/neutral/lubu.png",
  "./assets/heroes/battle/shu/pangtong.png",
  "./assets/heroes/battle/shu/jiangwei.png",
  "./assets/heroes/battle/shu/weiyan.png",
  "./assets/heroes/battle/wei/simayi.png",
  "./assets/heroes/battle/wei/guojia.png",
  "./assets/heroes/battle/wei/xiahoudun.png",
  "./assets/heroes/battle/wei/zhangliao.png",
  "./assets/heroes/battle/wei/dianwei.png",
  "./assets/heroes/battle/wei/xuchu.png",
  "./assets/heroes/battle/wei/zhanghe.png",
  "./assets/heroes/battle/wu/luxun.png",
  "./assets/heroes/battle/wu/lumeng.png",
  "./assets/heroes/battle/wu/ganning.png",
  "./assets/heroes/battle/wu/taishici.png",
  "./assets/heroes/battle/wu/sunshangxiang.png",
  "./assets/heroes/battle/wu/daqiao.png",
  "./assets/heroes/battle/neutral/diaochan.png",
  "./assets/heroes/battle/neutral/huatuo.png",
  "./assets/heroes/battle/neutral/demon_guanyu.png",
  "./assets/heroes/demon/guanyu_demon.png",
  "./assets/heroes/soldiers/soldier_shield.png",
  "./assets/heroes/soldiers/soldier_spear.png",
  "./assets/heroes/soldiers/soldier_archer.png",
  "./assets/heroes/soldiers/soldier_logistics.png",
  "./assets/enemies/enemy_rat.png",
  "./assets/enemies/enemy_boar_armor.png",
  "./assets/enemies/enemy_cat_mres.png",
  "./assets/enemies/enemy_turtle_shield.png",
  "./assets/enemies/enemy_crow_fly.png",
  "./assets/enemies/enemy_boss_bull.png",
  "./assets/battle/tile_battle_highland.jpg",
  "./assets/battle/tile_battle_road.jpg",
  "./assets/battle/tile_battle_bridge.jpg",
  "./assets/village/tiles/tile_village_grass.jpg",
  "./assets/village/tiles/tile_village_path.jpg",
  "./assets/battle/prop_enemy_gate.png",
  "./assets/battle/prop_ally_gate.png",
  "./assets/village/tiles/prop_fog_forest.png",
  "./assets/village/tiles/prop_peach_tree.png",
  "./assets/village/tiles/prop_stone_lantern.png",
  "./assets/props/event_delivery_smug.png",
  "./assets/props/event_kakashi.jpg",
  "./assets/props/event_grooming.jpg",
  "./assets/props/event_doorbell.jpg",
  "./assets/story/prologue_meteor.jpg",
  "./assets/village/buildings/bldg_mansion.png",
  "./assets/village/buildings/bldg_forge.png",
  "./assets/village/buildings/bldg_academy.png",
  "./assets/village/buildings/bldg_bbq.png",
  "./assets/village/buildings/bldg_barracks.png",
  "./assets/village/buildings/bldg_kennel.png",
  "./assets/village/buildings/bldg_mansion_lv3.png",
  "./assets/village/buildings/bldg_forge_lv3.png",
  "./assets/village/buildings/bldg_academy_lv3.png",
  "./assets/village/buildings/bldg_bbq_lv3.png",
  "./assets/village/buildings/bldg_barracks_lv3.png",
  "./assets/village/buildings/bldg_kennel_lv3.png",
  "./assets/story/result_victory.jpg",
  "./assets/story/result_defeat.jpg",
  "./css/style.css?v=0.1.9",
  "./js/data_terms.js?v=0.2.1",
  "./js/audio_engine.js?v=0.1.4",
  "./js/board_renderer.js?v=0.2.1",
  "./js/village_engine.js?v=0.2.1",
  "./js/ui_shell.js?v=0.1.9",
  "./js/autotest_sim.js?v=0.1.9",
  "./js/game.js?v=0.2.1"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.allSettled(CORE.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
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
