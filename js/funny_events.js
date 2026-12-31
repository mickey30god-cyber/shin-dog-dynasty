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
    const clearedCnt = Object.keys(save.clearedStages || {}).length;
    const scale = 1 + clearedCnt * 0.28;
    const cfgs = {
      kakashi: {
        title: "🍥 白髮忍者犬・通靈之術亂入！",
        img: "assets/props/event_kakashi.jpg",
        desc: "一陣白煙炸開！白髮遮眼的神秘忍者犬結印召喚出一根替身木頭人，笑稱可以送你封地物資，或把「木樁替身」借你帶上戰場擋漏怪！",
        optA: {
          label: `🎁 收下外派回禮（🪵+${Math.round(28 * scale)} · 🍖+${Math.round(14 * scale)}）`,
          apply: () => {
            const w = Math.round(28 * scale), m = Math.round(14 * scale);
            save.res.wood += w; save.res.meat += m;
            pushLog(`🍥 白髮忍者犬通靈亂入！收下回禮 🪵+${w} 🍖+${m}！`);
            UI.toast(`🍥 收下忍者犬回禮：🪵+${w} 🍖+${m}！`);
          }
        },
        optB: {
          label: "🪵 借用替身木頭人（下場出征自動抵擋前 2 點漏怪！）",
          apply: () => {
            save.pendingEventBuff = { id: "kakashi", ico: "🪵", name: "替身木頭人", desc: "自動抵擋前 2 點漏怪傷害" };
            pushLog("🍥 獲得奇遇增益【🪵 替身木頭人】：下場出征抵擋前 2 點漏怪！");
            UI.toast("🪵 已獲得下場戰鬥增益【替身木頭人】：抵擋前 2 點漏怪！", 3800);
          }
        }
      },
      grooming: {
        title: "🚐 移動寵物美容車・突襲犬村！",
        img: "assets/props/event_grooming.jpg",
        desc: "「洗澡剪指甲時間到囉～」柴犬張飛當場尖叫逃竄，洗完吹澎香噴噴的犬將們毛髮閃閃發亮！你要把梳下來的獸皮換烤肉，還是讓全軍頂著蓬鬆神髮直接出征？",
        optA: {
          label: `🍖 領取美容慰勞餐（🍖生肉+${Math.round(32 * scale)} · 🐾獸皮+${Math.round(4 * scale)}）`,
          apply: () => {
            const m = Math.round(32 * scale), f = Math.round(4 * scale);
            save.res.meat += m; save.res.fur += f;
            pushLog(`🚐 寵物美容車突襲！獲得慰勞餐 🍖+${m} 🐾+${f}！`);
            UI.toast(`🚐 獲得美容慰勞餐：🍖+${m} 🐾+${f}！`);
          }
        },
        optB: {
          label: "🛁 蓬鬆閃亮毛髮（下場前 5 波全軍攻速 +12%！）",
          apply: () => {
            save.pendingEventBuff = { id: "grooming", ico: "🛁", name: "蓬鬆閃亮毛髮", desc: "前 5 波全軍攻速 +12%" };
            pushLog("🚐 獲得奇遇增益【🛁 蓬鬆閃亮毛髮】：下場前 5 波攻速 +12%！");
            UI.toast("🛁 已獲得下場戰鬥增益【蓬鬆閃亮毛髮】：前 5 波全軍攻速 +12%！", 3800);
          }
        }
      },
      doorbell: {
        title: "🔔 神秘門鈴響起・全村狂吠警報！",
        img: "assets/props/event_doorbell.jpg",
        desc: "叮咚——不知哪隻黃巾鼠按完門鈴就跑，全村犬將齊聲狂吠震飛宵小，門口掉了一袋鐵礦與一張急件軍餉匯票！",
        optA: {
          label: `🔩 搬回鐵礦與木材（🔩鐵礦+${Math.round(22 * scale)} · 🪵木材+${Math.round(16 * scale)}）`,
          apply: () => {
            const ir = Math.round(22 * scale), w = Math.round(16 * scale);
            save.res.iron += ir; save.res.wood += w;
            pushLog(`🔔 神秘門鈴響起！撿回 🔩+${ir} 🪵+${w}！`);
            UI.toast(`🔔 嚇退宵小，撿回 🔩+${ir} 🪵+${w}！`);
          }
        },
        optB: {
          label: "📦 兌現急件軍餉（下場出征開局額外 💰+45 銅錢！）",
          apply: () => {
            save.pendingEventBuff = { id: "doorbell", ico: "📦", name: "急件軍餉外送", desc: "開局額外獲得 💰+45 銅錢" };
            pushLog("🔔 獲得奇遇增益【📦 急件軍餉外送】：下場出征開局 💰+45！");
            UI.toast("📦 已獲得下場戰鬥增益【急件軍餉外送】：開局額外 💰+45！", 3800);
          }
        }
      }
    };
    const kUse = (kind && cfgs[kind]) ? kind : pickNextKind();
    lastKind = kUse;
    lastTriggerMs = Date.now();
    villageIdleSec = 0;
    const ev = cfgs[kUse];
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
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
        <button id="btnEvOptA" class="mBtn amber" style="width:100%;padding:11px;text-align:left" type="button">🅰️ ${ev.optA.label}</button>
        <button id="btnEvOptB" class="mBtn jade" style="width:100%;padding:11px;text-align:left" type="button">🅱️ ${ev.optB.label}</button>
      </div>
    `, (b) => {
      UI.onTap(b.querySelector("#btnEvOptA"), () => {
        ev.optA.apply(); persist(); renderHudAndDocks(true); AUD.playSfx("coin"); UI.closeModal(true);
      });
      UI.onTap(b.querySelector("#btnEvOptB"), () => {
        ev.optB.apply(); persist(); renderHudAndDocks(true); AUD.playSfx("coin"); UI.closeModal(true);
      });
    }, true);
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

  function resetState() {
    lastTriggerMs = 0;
    lastKind = "";
    villageIdleSec = 0;
  }

  return { KINDS, openFunnyEventModal, maybeTriggerPostBattleEvent, tickVillageEvent, resetState };
})();
