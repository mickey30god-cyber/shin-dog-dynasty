window.SHIN_EVENTS = (function () {
  const KINDS = ["kakashi", "grooming", "doorbell"];
  let lastTriggerMs = 0;
  let lastKind = "";
  let villageIdleSec = 0;
  const COOLDOWN_MS = 150000; // 至少間隔 2.5 分鐘，避免打斷玩家節奏

  function pickNextKind() {
    const pool = KINDS.filter(k => k !== lastKind);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || KINDS[0];
    lastKind = chosen;
    return chosen;
  }

  function openFunnyEventModal(ctx, kind) {
    const { save, UI, AUD, pushLog, persist, renderHudAndDocks } = ctx;
    const cfgs = {
      kakashi: {
        title: "🍥 白髮忍者犬・通靈之術亂入！",
        img: "assets/props/event_kakashi.jpg",
        desc: "一陣白煙炸開！白髮遮眼的神秘忍者犬結印召喚出一根替身木頭人，順手把關羽抓去隔壁棚客串 12 秒，並塞給你外派回禮！",
        rewardText: "🪵 木材 +25 · 🍖 鮮肉 +10",
        apply: () => { save.res.wood += 25; save.res.meat += 10; pushLog("🍥 白髮忍者犬通靈亂入！留替身木頭人並送 🪵+25 🍖+10！"); }
      },
      grooming: {
        title: "🚐 移動寵物美容車・突襲犬村！",
        img: "assets/props/event_grooming.jpg",
        desc: "「洗澡剪指甲時間到囉～」柴犬張飛當場尖叫逃竄，灰貴賓關羽硬著頭皮洗完吹澎香噴噴，烤坊士氣大振！",
        rewardText: "🍖 鮮肉 +30 · 🐾 毛球 +4",
        apply: () => { save.res.meat += 30; save.res.fur += 4; pushLog("🚐 寵物美容車突襲！洗出蓬鬆神犬，獲得 🍖+30 🐾+4！"); }
      },
      doorbell: {
        title: "🔔 神秘門鈴響起・全村狂吠警報！",
        img: "assets/props/event_doorbell.jpg",
        desc: "叮咚——不知哪隻黃巾鼠按完門鈴就跑，全村犬將齊聲狂吠震飛宵小，在門口撿到對方嚇掉的玄鐵袋！",
        rewardText: "🔩 玄鐵 +20 · 🪵 木材 +12",
        apply: () => { save.res.iron += 20; save.res.wood += 12; pushLog("🔔 神秘門鈴響起！全村狂吠嚇退宵小，撿到 🔩+20 🪵+12！"); }
      }
    };
    const kUse = (kind && cfgs[kind]) ? kind : pickNextKind();
    lastKind = kUse;
    lastTriggerMs = Date.now();
    villageIdleSec = 0;
    const ev = cfgs[kUse];
    ev.apply();
    persist();
    renderHudAndDocks(true);
    AUD.playSfx("coin");
    UI.openModal(ev.title, `
      <div class="resultBannerBox">
        <img src="${ev.img}" alt="${ev.title}" onerror="this.style.display='none'">
        <div class="resultBannerGrad"></div>
        <div class="resultBannerOverlay">
          <div class="resultBannerTitle">${ev.title}</div>
        </div>
      </div>
      <div class="cardPanel" style="line-height:1.65">${ev.desc}</div>
      <div class="cardPanel" style="border-color:#ffe084;color:#ffe084;font-weight:900">🎁 事件收穫：${ev.rewardText}</div>
      <button id="btnCloseFunnyEv" class="mBtn jade" style="width:100%" type="button">🤣 收下回禮</button>
    `, (b) => {
      UI.onTap(b.querySelector("#btnCloseFunnyEv"), () => UI.closeModal());
    });
  }

  function isOverlayBusy() {
    const ov = document.getElementById("modalOverlay");
    const st = document.getElementById("storyOverlay");
    const modalOpen = !!(ov && !ov.classList.contains("hidden"));
    const storyOpen = !!(st && !st.classList.contains("hidden"));
    return modalOpen || storyOpen;
  }

  /**
   * 戰後凱旋／退回犬村時有機率觸發犬村搞笑奇遇（僅在推進至 W5+ 後且過冷卻期）
   */
  function maybeTriggerPostBattleEvent(ctx, waveReached) {
    if ((waveReached || 0) < 5) return false;
    if (isOverlayBusy()) return false;
    if (Date.now() - lastTriggerMs < COOLDOWN_MS) return false;
    if (Math.random() < 0.28) {
      setTimeout(() => {
        if (!isOverlayBusy()) openFunnyEventModal(ctx);
      }, 650);
      return true;
    }
    return false;
  }

  /**
   * 玩家在犬村閒逛建設時累積時間，滿 180 秒後自然觸發一次搞笑奇遇（絕不打斷建築選位或彈窗）
   */
  function tickVillageEvent(ctx, dt, isVillageInteractiveFree) {
    if (!isVillageInteractiveFree || isOverlayBusy()) return false;
    villageIdleSec += dt;
    if (villageIdleSec >= 180 && (Date.now() - lastTriggerMs >= COOLDOWN_MS)) {
      villageIdleSec = 0;
      openFunnyEventModal(ctx);
      return true;
    }
    return false;
  }

  return { KINDS, openFunnyEventModal, maybeTriggerPostBattleEvent, tickVillageEvent };
})();
