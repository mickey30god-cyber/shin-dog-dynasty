(function () {
  const D = window.SHIN_DATA;
  const AUD = window.SHIN_AUDIO;
  const GFX = window.SHIN_BOARD_GFX;
  const VIL = window.SHIN_VILLAGE;
  const UI = window.SHIN_UI;
  const AT = window.SHIN_AUTOTEST;
  const NET = window.SHIN_NET;
  const CLOUD = window.SHIN_CLOUD;
  const SAVE = window.SHIN_SAVE;
  const CALC = window.SHIN_CALC;
  const EVT = window.SHIN_EVENTS;

  const makeBoard = (stageForDrums) => SAVE.makeBoard(stageForDrums);
  const starterBlueprints = () => SAVE.starterBlueprints();
  const freshSave = () => SAVE.freshSave();
  const loadSave = () => SAVE.loadSave();

  let save = loadSave();
  let devUnlocked = false; // 僅限當次連線，絕不存入 localStorage，重開必重新輸入 888
  let screen = "title";
  let battleMode = "solo";
  let speedMul = 1;
  let playerBoard = makeBoard(D.stages[save.stageIdx || 0]);
  let partnerBoard = makeBoard(D.stages[0]);
  let selCell = null;
  let selUnitUid = null;
  let popFilter = "全部";
  let popElemFilter = "全部";
  let popShowAll = false;
  let devSubTab = "battle";
  let customRandomStage = null;
  let heroMgrFaction = "本國";
  let lastLayout = null;
  let lastHudSig = "";
  let lastElemSig = "";
  let lastBondSig = "";
  let placeMode = null;
  let brushMode = null;
  let buildDrawerTab = "core";
  let heroMgrFilter = "全部";
  let heroMgrElem = "全部";
  let heroMgrId = D.heroes[0].id;
  let heroMgrTab = "stats";
  let heroMgrSkin = "battle";
  let tabHidden = false;
  let lastTs = performance.now();
  let coopKillCounter = 0;
  let coopEmoteIdx = 0;
  let lastCoopRallyTs = 0;
  let lastFramePaint = 0;
  let timeSec = 0;
  let chapterStep1Open = false;
  let heroFilterOpen = false;
  let heroMgrSelNode = "root";
  let riftPickTier = Math.max(1, save.riftTier || 1);
  let forgeTicketSlot = "weapon";
  let selectedPlotId = null;
  const fmtK = (n) => {
    const v = Math.floor(Number(n) || 0);
    return v >= 10000 ? `${(v / 1000).toFixed(1)}K` : (v >= 1000 ? `${(v / 1000).toFixed(1)}K` : String(v));
  };
  const isDesktopSolo = () => battleMode === "solo" && window.innerWidth >= 960;

  function createSoloBattleBoard(st) {
    const bd = makeBoard(st);
    const pros = CALC.computeVillageProsperity(save).tier;
    if (pros.startGold) bd.gold += pros.startGold;
    if (pros.gateHpAdd) { bd.hp += pros.gateHpAdd; bd.maxHp = bd.hp; }
    const msgs = [];
    if (pros.startGold || pros.gateHpAdd || pros.critAdd) {
      msgs.push(`🏙️${pros.name}加持`);
    }
    if (save.pendingEventBuff) {
      const eb = save.pendingEventBuff;
      if (eb.id === "kakashi") { bd.leakShield = 2; msgs.push("🪵替身擋2漏"); }
      else if (eb.id === "grooming") { bd.groomSpdWaves = 5; msgs.push("🛁前5波攻速+12%"); }
      else if (eb.id === "doorbell") { bd.gold += 45; msgs.push("📦軍餉+45💰"); }
      save.pendingEventBuff = null;
    }
    if (save.barracksVow) {
      bd.barracksVow = true;
      save.barracksVow = false;
      msgs.push("⛺兵營誓師生效");
    }
    if (save.teahouseReroll) {
      bd.cardRerollLeft = 1;
      save.teahouseReroll = false;
      msgs.push("🍵錦囊免費重抽×1");
    }
    bd.startBannerMsg = msgs.length ? `✨ 犬村增益生效：${msgs.join(" · ")}！` : "";
    bd.w1BonusCardPending = !!pros.w1BonusCard;
    return bd;
  }

  function persist() { SAVE.persist(save); }
  function pushLog(msg) {
    save.villageLogs.unshift(msg);
    save.villageLogs = save.villageLogs.slice(0, 28);
  }

  function updateTitleLordBadge() {
    const el = document.getElementById("titleLordBadge");
    const fInfo = D.FACTIONS[save.faction] || D.FACTIONS.shu;
    if (el) el.textContent = save.playerName ? `🚩 ${fInfo.name}・${save.playerName}` : `🚩 ${fInfo.name}・封測主公`;
  }

  // ==================== 第一次進遊戲：創名稱 ＋ 刪檔封測「請不要靠杯」公告 ====================
  function checkFirstRunOnboarding() {
    updateTitleLordBadge();
    if (!save.playerName) {
      UI.openModal("🐾 歡迎來到《真•犬國無雙》・建立主公名號", `
        <div class="cardPanel">
          <b>請輸入你的主公名稱（會記錄在本地存檔中）：</b>
          <div style="margin-top:8px">
            <input id="inpLordName" class="nameInput" type="text" maxlength="12" placeholder="例如：乾冰、犬國霸主...">
          </div>
          <div style="margin-top:10px;font-weight:800;color:#eab955">🚩 選擇效忠勢力（出征只派本國10名將＋4客卿）：</div>
          <div class="facPickGrid" id="onboardFacGrid">
            ${Object.values(D.FACTIONS).map(f => `<button class="facPickBtn ${f.id} ${save.faction === f.id ? "active" : ""}" data-ofac="${f.id}" type="button"><b>${f.seal}・${f.name}</b><small>${f.desc}</small></button>`).join("")}
          </div>
          <div style="margin-top:10px;text-align:right">
            <button id="btnSaveLordName" class="mBtn jade" type="button">✅ 確認名號與勢力</button>
          </div>
        </div>
      `, (body) => {
        const submit = () => {
          const v = (body.querySelector("#inpLordName").value || "").trim();
          if (!v) { UI.toast("請先輸入主公名稱喔！"); return; }
          save.playerName = v;
          save.cbtAck = false;
          persist();
          updateTitleLordBadge();
          AUD.playSfx("coin");
          showClosedBetaWarningModal();
        };
        body.querySelectorAll("[data-ofac]").forEach(fb => UI.onTap(fb, () => {
          save.faction = fb.dataset.ofac;
          body.querySelectorAll("[data-ofac]").forEach(x => x.classList.toggle("active", x.dataset.ofac === save.faction));
          UI.renderTitleHeroStage(save.faction);
        }));
        UI.onTap(body.querySelector("#btnSaveLordName"), submit);
        body.querySelector("#inpLordName").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
      }, true);
    } else if (!save.cbtAck) {
      showClosedBetaWarningModal();
    }
  }

  function showClosedBetaWarningModal() {
    UI.openModal("📢 封閉測試重要公告（刪檔警告）", `
      <div class="cardPanel" style="border-color:#ff8a7a;background:rgba(130,30,22,0.22);line-height:1.7">
        <div style="font-size:15px;font-weight:900;color:#ffe084;margin-bottom:6px">主公【${save.playerName}】你好！</div>
        <div>⚠️ 目前《真•犬國無雙》正處於 <b>「會刪除檔案的封閉測試（刪檔封測）」</b> 階段！</div>
        <div style="margin-top:6px">之後正式大改版或封測結束時，<b>所有遊戲資料（包括神兵武器、裝備、製作圖、武將培養與犬村進度）都會全部刪除重置</b>。</div>
        <div style="margin-top:8px;font-size:14.5px;font-weight:900;color:#ff9e94">👉 請做好心理準備，到時候請不要靠杯！</div>
      </div>
      <div style="text-align:center;margin-top:10px">
        <button id="btnAckCbt" class="mBtn amber" style="width:100%;padding:11px;font-size:14px" type="button">👌 好啦我知道會刪檔，我不靠杯！</button>
      </div>
    `, (body) => {
      UI.onTap(body.querySelector("#btnAckCbt"), () => {
        save.cbtAck = true; persist(); AUD.playSfx("coin");
        UI.closeModal(true);
        UI.toast(`歡迎主公【${save.playerName}】進入犬國！`);
      });
    }, true);
  }

  // ==================== 🧨 完整回復出廠設定（清除全部資料，100% 回到第一次遊玩狀態） ====================
  function performFullFactoryReset(options) {
    const opts = options || {};
    const keepAdminCmdId = opts.keepAdminCmdId || 0;
    const toastMsg = opts.toastMsg || "";

    // 1. 若在雙人連線中，先斷開連線
    if (NET && NET.isOnline && NET.isOnline()) {
      try { NET.disconnect(); } catch (e) {}
    }

    // 2. 清除所有本地與工作階段儲存資料（存檔、音效設定、雲端自訂網址、熱更新旗標等）
    try {
      const rmKeys = [D.storageKey];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.toLowerCase().includes("shindog") && !rmKeys.includes(k)) rmKeys.push(k);
      }
      rmKeys.forEach(k => localStorage.removeItem(k));
    } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}

    // 3. 重置各子模組內部狀態（音效、雲端後台、犬村奇遇冷卻、鏡頭）
    if (AUD && AUD.resetPrefs) AUD.resetPrefs();
    if (CLOUD && CLOUD.resetState) CLOUD.resetState();
    if (EVT && EVT.resetState) EVT.resetState();
    if (VIL && VIL.resetCam) VIL.resetCam();

    // 4. 清除所有暫時性畫面、彈窗、劇情層、橫幅與舊提示
    if (cutinTimer) { clearTimeout(cutinTimer); cutinTimer = null; }
    const cutinEl = document.getElementById("cutinBanner");
    if (cutinEl) cutinEl.classList.remove("show");
    ["storyOverlay", "battlePauseBanner", "repositionBanner", "placeBanner", "buildDrawer", "unitDockBar", "gridPopover"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    });
    const toastBox = document.getElementById("toast");
    if (toastBox) { toastBox.innerHTML = ""; toastBox.classList.add("hidden"); }
    const spdBtn = document.getElementById("btnSpeed");
    if (spdBtn) spdBtn.textContent = "1x";
    const pauseBtn = document.getElementById("btnBattlePause");
    if (pauseBtn) { pauseBtn.textContent = "⏸️"; pauseBtn.classList.remove("paused"); }
    const autoBtn = document.getElementById("btnAutoWave");
    if (autoBtn) { autoBtn.textContent = "🔁連:關"; autoBtn.classList.remove("on", "active"); }
    const mOv = document.getElementById("modalOverlay");
    if (mOv) mOv.classList.remove("parchmentModal");
    UI.hidePopover();
    UI.closeModal(true);

    // 5. 將全部執行期記憶體狀態還原至首次啟動預設值
    devUnlocked = false;
    save = freshSave();
    if (keepAdminCmdId) save.lastAdminCmdId = keepAdminCmdId;
    battleMode = "solo";
    speedMul = 1;
    customRandomStage = null;
    playerBoard = makeBoard(D.stages[0]);
    partnerBoard = makeBoard(D.stages[0]);
    selCell = null;
    selUnitUid = null;
    popFilter = "全部";
    popElemFilter = "全部";
    popShowAll = false;
    devSubTab = "battle";
    heroMgrFaction = "本國";
    heroMgrFilter = "全部";
    heroMgrElem = "全部";
    heroMgrId = D.heroes[0].id;
    heroMgrTab = "stats";
    heroMgrSkin = "battle";
    heroMgrSelNode = "root";
    lastHeroStripScroll = 0;
    placeMode = null;
    brushMode = null;
    buildDrawerTab = "core";
    selectedPlotId = null;
    chapterStep1Open = false;
    heroFilterOpen = false;
    riftPickTier = 1;
    forgeTicketSlot = "weapon";
    coopKillCounter = 0;
    coopEmoteIdx = 0;
    lastCoopRallyTs = 0;
    netSyncTimer = 0;
    lastVsSendTs = 0;
    lastCanvasTap = 0;
    lastLayout = null;
    lastHudSig = "";
    lastElemSig = "";
    lastBondSig = "";
    timeSec = 0;
    lastTs = performance.now();
    lastFramePaint = 0;

    // 6. 僅遠端清檔指令需寫回 lastAdminCmdId 以避免重複觸發；玩家手動清除資料則維持完全空白儲存狀態（與初次開啟一致）
    if (keepAdminCmdId) persist();

    // 7. 切回主畫面、重繪預設蜀漢主舞台，並立即觸發初次遊玩引導（建立主公名號 → 刪檔封測公告）
    enterView("title", "solo");
    updateTitleLordBadge();
    UI.renderTitleHeroStage(save.faction);
    renderHudAndDocks(true);
    if (toastMsg) UI.toast(toastMsg, 5000);
    checkFirstRunOnboarding();
  }

  function hasBarracks() { return save.buildings.some(b => b.id === "barracks"); }
  const isDrumTile = (board, c, r) => CALC.isDrumTile(board, c, r);
  const isNearDrum = (board, c, r) => CALC.isNearDrum(board, c, r);
  const getDrumTier = (board, c, r) => CALC.getDrumTier(board, c, r);
  const sortHeroesByRole = (arr) => CALC.sortHeroesByRole(arr);

  function triggerShake(board, mag, dur) {
    if (!board || save.powerSaver) return;
    board.shakeMag = Math.max(board.shakeMag || 0, mag || 4);
    board.shakeT = Math.max(board.shakeT || 0, dur || 0.25);
  }

  function recordHeroDmg(board, heroId, amt, isKill, isSupportAct) {
    if (!board || !heroId) return;
    board.heroDmg = board.heroDmg || {};
    if (!board.heroDmg[heroId]) board.heroDmg[heroId] = { dmg: 0, kills: 0, supportActs: 0 };
    if (amt > 0) board.heroDmg[heroId].dmg += amt;
    if (isKill) board.heroDmg[heroId].kills += 1;
    if (isSupportAct) board.heroDmg[heroId].supportActs += 1;
  }

  let cutinTimer = null;
  function showCutinBanner(title, sub, portraitImg, themeCls) {
    const el = document.getElementById("cutinBanner");
    if (!el) return;
    const imgEl = document.getElementById("cutinImg");
    const tEl = document.getElementById("cutinTitle");
    const sEl = document.getElementById("cutinSub");
    if (imgEl) {
      if (portraitImg) { imgEl.src = portraitImg; imgEl.style.display = "block"; }
      else { imgEl.style.display = "none"; }
    }
    if (tEl) tEl.textContent = title || "";
    if (sEl) sEl.textContent = sub || "";
    el.className = `cutinBanner ${themeCls || "gold"}`;
    void el.offsetWidth;
    el.classList.add("show");
    if (cutinTimer) clearTimeout(cutinTimer);
    cutinTimer = setTimeout(() => { el.classList.remove("show"); }, 1450);
  }

  function toggleBattlePause(forceVal) {
    if (screen !== "march" || battleMode !== "solo") return;
    playerBoard.paused = (typeof forceVal === "boolean") ? forceVal : !playerBoard.paused;
    const pb = document.getElementById("battlePauseBanner");
    if (pb) pb.classList.toggle("hidden", !playerBoard.paused);
    const btn = document.getElementById("btnBattlePause");
    if (btn) {
      btn.textContent = playerBoard.paused ? "▶️" : "⏸️";
      btn.classList.toggle("paused", !!playerBoard.paused);
    }
    AUD.playSfx("ui_click");
    if (playerBoard.paused) UI.toast("⏸️ 戰局已暫停 — 可安心檢視陣容、調整索敵與規劃佈陣", 2200);
    renderHudAndDocks(true);
  }

  function triggerWarDrumBeat() {
    if (screen !== "march") return;
    const drums = playerBoard.drumTiles || [];
    if (!drums.length) { UI.toast("本場尚未生成戰鼓祭壇！"); return; }
    if ((playerBoard.drumCharge || 0) < 100) {
      UI.toast(`🥁 戰鼓蓄能中（${Math.floor(playerBoard.drumCharge || 0)}%），開戰後自動充能！`, 1800);
      return;
    }
    playerBoard.drumCharge = 0;
    playerBoard.drumFlashT = 0.65;
    playerBoard.hitStopT = 0.065;
    triggerShake(playerBoard, 7, 0.36);
    AUD.playSfx("war_drum");

    const st = activeStage();
    const rMods = CALC.getRunCardMods(playerBoard.runCards);
    const radius = rMods.drumPowerAdd > 0 ? 3.8 : 3.2;
    const stunDur = rMods.drumPowerAdd > 0 ? 1.5 : 1.0;
    const waveNum = Math.max(1, playerBoard.wave || 1);
    const baseWaveDmg = Math.round((220 + waveNum * 110) * (1 + (rMods.drumPowerAdd || 0)));

    let hitCnt = 0;
    for (const dk of drums) {
      const [dc, dr] = dk.split(",").map(Number);
      playerBoard.vfx.push({ kind: "drum_wave", c2: dc, r2: dr, radius, color: "#ffe066", life: 0.55, maxLife: 0.55 });
      for (const e of playerBoard.enemies) {
        if (e.hp <= 0) continue;
        const [ec, er] = st.path[Math.min(st.path.length - 1, Math.floor(e.pathIdx))];
        if (Math.hypot(ec - dc, er - dr) <= radius) {
          hitCnt++;
          e.stun = Math.max(e.stun || 0, stunDur);
          e.vulnT = Math.max(e.vulnT || 0, 5.0);
          if (e.stealthed) { e.stealthed = false; e.stealthTimer = 0; }
          if (e.shield > 0) {
            const sCut = Math.min(e.shield, Math.round(baseWaveDmg * 1.4));
            e.shield -= sCut; e.shieldHit = 1.0;
          } else {
            e.hp -= baseWaveDmg; e.hitFlash = 0.18;
          }
          playerBoard.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -20, text: `🥁震暈-${baseWaveDmg}`, color: "#ffe47a", big: true, isCrit: false, life: 1.0 });
        }
      }
    }

    let buffCnt = 0;
    for (const u of playerBoard.units) {
      if (u.isSupport) continue;
      const dtier = getDrumTier(playerBoard, u.c, u.r);
      if (dtier) {
        buffCnt++;
        u.buffTimer = Math.max(u.buffTimer || 0, 6.0);
        u.buffType = "drumBeat";
        u.buffSource = "戰鼓沸騰";
        if (!u.demon) u.rage = Math.min(100, (u.rage || 0) + 20);
        u.healFlash = 0.45;
        playerBoard.vfx.push({ kind: "levelup", c2: u.c, r2: u.r, color: "#ffe078", life: 0.42, maxLife: 0.42 });
      }
    }

    showCutinBanner("🥁 擊鼓震陣・威震三軍！", `震暈 ${hitCnt} 敵 ${stunDur}s ＋ 易傷5s · ${buffCnt} 位鼓陣名將戰意沸騰！`, "assets/battle/prop_drum_buff.png", "gold");
    UI.toast(`🥁 擊鼓震陣！震懾 ${hitCnt} 敵軍＋鼓舞 ${buffCnt} 位名將戰意沸騰 6 秒！`, 3000);
    renderHudAndDocks(true);
  }

  function buildMvpRankingHtml(board) {
    const dmgMap = (board && board.heroDmg) || {};
    const elapsed = Math.max(1, (board && board.battleElapsed) || 1);
    const rows = Object.entries(dmgMap).map(([hid, rec]) => {
      const h = D.heroes.find(x => x.id === hid);
      return h ? { h, dmg: Math.round(rec.dmg || 0), kills: rec.kills || 0, supportActs: rec.supportActs || 0 } : null;
    }).filter(Boolean).sort((a, b) => (b.dmg - a.dmg) || (b.supportActs - a.supportActs));
    if (!rows.length) return `<div class="cardPanel" style="text-align:center;color:#d6ccb5">尚無本場戰鬥傷害紀錄，開打第 1 波後即可查看即時 DPS！</div>`;
    const totalDmg = Math.max(1, rows.reduce((s, x) => s + x.dmg, 0));
    const maxDmg = Math.max(1, rows[0].dmg);
    return `
      <div class="mvpChartList">
        ${rows.slice(0, 6).map((row, idx) => {
          const pct = Math.round((row.dmg * 100) / totalDmg);
          const barW = row.h.isSupport ? 100 : Math.max(4, Math.round((row.dmg * 100) / maxDmg));
          const dps = Math.round(row.dmg / elapsed);
          const rankIco = idx === 0 ? "👑" : (idx === 1 ? "🥈" : (idx === 2 ? "🥉" : `#${idx + 1}`));
          return `<div class="mvpChartRow">
            <img class="mvpChartImg" src="${row.h.imgBattle}" alt="${row.h.name}" onerror="this.style.display='none'">
            <div class="mvpChartBody">
              <div class="mvpChartHead">
                <span><b>${rankIco} ${row.h.name}</b> ${D.elemBadgeHtml(row.h.elem)} <small class="mvpRoleTag">${row.h.role}</small></span>
                <span class="mvpChartVal">${row.h.isSupport ? `🚩支援 ${row.supportActs} 次` : `${row.dmg.toLocaleString()} (${pct}% · ${dps}/s)`}</span>
              </div>
              <div class="mvpBarTrack"><div class="mvpBarFill ${row.h.isSupport ? "sup" : (idx === 0 ? "top" : "")}" style="width:${barW}%"></div></div>
            </div>
          </div>`;
        }).join("")}
      </div>
    `;
  }

  function openLiveDpsModal() {
    AUD.playSfx("paper");
    const elapsed = Math.floor(playerBoard.battleElapsed || 0);
    const totalDmg = Math.round(Object.values(playerBoard.heroDmg || {}).reduce((s, x) => s + (x.dmg || 0), 0));
    UI.openModal("📊 本場即時傷害統計 (DPS)", `
      <div class="cardPanel" style="display:flex;justify-content:space-between;align-items:center;border-color:#eab955">
        <span><b>⚔️ 總輸出：${totalDmg.toLocaleString()}</b></span>
        <span style="color:#d6cbb5">⏱️ 累計作戰 ${elapsed} 秒 · 均秒傷 ${Math.round(totalDmg / Math.max(1, elapsed))}/s</span>
      </div>
      ${buildMvpRankingHtml(playerBoard)}
    `);
  }
  function maxSquadPick() { return 8; }
  function maxDeployCap() {
    const hall = save.buildings.find(b => b.id === "hall");
    const lv = hall ? (hall.lv || 1) : 1;
    return lv >= 3 ? 15 : (lv >= 2 ? 13 : 12);
  }
  function getActiveSquadIds() {
    const f = save.faction || "shu";
    if (!save.squads) save.squads = { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] };
    const pickCap = maxSquadPick();
    const list = (save.squads[f] || D.DEFAULT_SQUADS[f] || []).filter(id => D.heroes.some(h => h.id === id));
    return list.slice(0, pickCap);
  }
  function getLifeSkillInfo(key) {
    const cfg = D.LIFE_SKILLS[key];
    const xp = (save.lifeXp && save.lifeXp[key]) || 0;
    const lv = Math.min(cfg.tiers.length, Math.floor(xp / 100) + 1);
    return { key, name: cfg.name, lv, title: cfg.tiers[lv - 1], xp, nextXp: lv * 100, bonusText: cfg.bonusText };
  }
  function addLifeXp(key, amt) {
    if (!save.lifeXp) save.lifeXp = {};
    const prev = getLifeSkillInfo(key).lv;
    save.lifeXp[key] = (save.lifeXp[key] || 0) + amt;
    const now = getLifeSkillInfo(key);
    if (now.lv > prev) UI.toast(`✨ 生活技能晉升！【${now.name}】達到【${now.title}】！`);
  }

  // ==================== 裝備、天賦、羈絆與屬性計算（委派至 js/combat_calc.js） ====================
  const getEquipStats = (item) => CALC.getEquipStats(item);
  const formatEquipStatsLine = (item) => CALC.formatEquipStatsLine(item);
  const getItemHolder = (uid) => CALC.getItemHolder(save, uid);
  const scoreEquipForHero = (item, hero) => CALC.scoreEquipForHero(item, hero);
  const getTalentStats = (heroId) => CALC.getTalentStats(save, heroId);
  const getHeroFullStats = (heroId, inBattleLv) => CALC.getHeroFullStats(save, heroId, inBattleLv);
  const rangeBadgeText = (h) => CALC.rangeBadgeText(h);
  const recomputeBoardSynergies = (board) => CALC.recomputeBoardSynergies(board);
  const detectWeakestElement = (board) => CALC.detectWeakestElement(board);

  function dispatchDeliveryShiba(board, stage, label, onArrive) {
    board.deliveries.push({
      id: Math.random(),
      pathIdx: stage.path.length - 1,
      targetIdx: Math.floor(stage.path.length * 0.45),
      label,
      delivered: false,
      onArrive
    });
  }

  // ==================== 畫面切換與章節選擇 ====================
  function activeStage() { if (battleMode === "solo" && customRandomStage) return customRandomStage; return D.stages[save.stageIdx] || D.stages[0]; }
  function activeDifficulty() { return (D.DIFFICULTIES || []).find(d => d.id === save.diffId) || { id: "novice", name: "初入江湖", ico: "🌱", mul: 1.0, dropMul: 1.0 }; }

  function enterView(targetScreen, targetBattleMode, triggerStory) {
    AUD.unlock();
    screen = targetScreen;
    placeMode = null;
    brushMode = null;
    document.getElementById("placeBanner").classList.add("hidden");
    document.getElementById("buildDrawer").classList.add("hidden");
    if (targetBattleMode) setBattleMode(targetBattleMode, true);

    document.getElementById("titleScreen").classList.toggle("hidden", screen !== "title");
    document.getElementById("gameShell").classList.toggle("hidden", screen === "title");
    document.getElementById("stageMarch").classList.toggle("active", screen === "march");
    document.getElementById("stageVillage").classList.toggle("active", screen === "village");
    document.getElementById("elemStripBar").classList.toggle("hidden", screen !== "march");
    const vResRow = document.getElementById("villageResRow");
    if (vResRow) vResRow.classList.toggle("hidden", screen !== "village");
    const deskShell = document.getElementById("marchDesktopShell");
    if (deskShell) deskShell.classList.toggle("is-multi", battleMode !== "solo");
    document.getElementById("btnVilHome").classList.toggle("hidden", screen !== "village");
    document.getElementById("btnVilBattle").classList.toggle("hidden", screen !== "village");
    document.getElementById("btnAutoWave").classList.toggle("hidden", screen !== "march");
    document.getElementById("btnSpeed").classList.toggle("hidden", screen !== "march");
    document.getElementById("gameShell").classList.toggle("villageMode", screen === "village");
    const mOv = document.getElementById("modalOverlay");
    if (mOv) mOv.classList.toggle("parchmentModal", screen === "village");
    if (screen !== "village") { selectedPlotId = null; placeMode = null; }

    clearSelection();
    lastHudSig = ""; lastElemSig = ""; lastBondSig = "";
    renderHudAndDocks(true);

    if (screen === "march") {
      AUD.playBgm("battle");
      const st = activeStage();
      const afterStoryOrStart = () => {
        if (playerBoard.startBannerMsg) {
          UI.toast(playerBoard.startBannerMsg, 4000);
          playerBoard.startBannerMsg = "";
        }
        if (battleMode === "solo" && playerBoard.w1BonusCardPending) {
          playerBoard.w1BonusCardPending = false;
          openTacticalCardModal(1);
        }
      };
      if (triggerStory && st.introStory && !save.seenStories[st.id + "_intro"]) {
        UI.playStory(st.introStory, () => {
          save.seenStories[st.id + "_intro"] = true; persist();
          UI.toast("⚔️ 點任意高台招將！把王牌站上【🥁戰鼓祭壇】吃超強加成！");
          afterStoryOrStart();
        });
      } else {
        afterStoryOrStart();
      }
    } else if (screen === "village") {
      AUD.playBgm("title");
    } else if (screen === "title") {
      updateTitleLordBadge();
      UI.renderTitleHeroStage(save.faction);
    }
  }

  function setBattleMode(mode, silent) {
    battleMode = mode;
    document.getElementById("battleArenaWrap").className = "battleArenaWrap mode-" + mode;
    const deskShell = document.getElementById("marchDesktopShell");
    if (deskShell) deskShell.classList.toggle("is-multi", mode !== "solo");
    document.getElementById("partnerBoardPane").classList.toggle("hidden", mode === "solo");
    document.getElementById("versusStrip").classList.toggle("hidden", mode === "solo");
    const vsBtn = document.getElementById("btnPvpSend");
    const rallyBtn = document.getElementById("btnCoopRally");
    const online = NET && NET.isOnline();
    vsBtn.classList.toggle("hidden", mode === "solo" || (mode === "coop" && !online));
    vsBtn.classList.toggle("coopGold", mode === "coop");
    vsBtn.textContent = mode === "pvp" ? "👹送魔怪 $55" : "💰支援 $30";
    if (rallyBtn) rallyBtn.classList.toggle("hidden", mode !== "coop");
    document.getElementById("partnerBadgeName").textContent = online
      ? ((mode === "pvp" ? "🔥 對手：" : "🤝 隊友：") + (NET.getState().peerName || "好友"))
      : (mode === "pvp" ? "🔥 對手AI" : "🤝 隊友AI");
    document.getElementById("vsModeTag").textContent = mode === "pvp" ? "🔥 雙人PK對決" : (online ? "🤝 合體犬村防線" : "🤝 協力AI練習");
    if (mode !== "solo") partnerBoard = makeBoard(activeStage());
    if (!silent) UI.toast(mode === "solo" ? "單人出征" : (mode === "coop" ? "進入雙人合作" : "進入雙人 PK"));
  }


  // ==================== 📜 劇情回顧館（史記卷軸・隨時重看序章與各章劇情） ====================
  function openStoryArchiveModal() {
    const html = `
      <div class="cardPanel" style="border-color:#ffe084">
        <b>📜 犬國史記・劇情回顧館</b><br>
        <small style="color:#c8bca4">忘了剛剛發生什麼事？隨時免費重看已解鎖的章節護村劇情（不影響關卡進度）！</small>
      </div>
      ${D.stages.filter(st => st.introStory).map((st, idx) => {
        const seen = !!save.seenStories[st.id + "_intro"] || !!save.clearedStages[st.id] || idx === 0 || devUnlocked;
        return `<div class="cardPanel ${seen ? "" : "stageLocked"}">
          <div class="cardRow">
            <div>
              <b>${st.introStory.title}</b><br>
              <small style="color:#b8ae99">${st.name}（共 ${st.introStory.lines.length} 段對話）</small>
            </div>
            ${seen
              ? `<button class="mBtn jade" data-replay-st="${st.id}" type="button">▶ 重看劇情</button>`
              : `<button class="mBtn poor" type="button" disabled>🔒 通關前章解鎖</button>`}
          </div>
        </div>`;
      }).join("")}
    `;
    UI.openModal("📜 劇情回顧館・史記卷軸", html, (body) => {
      body.querySelectorAll("[data-replay-st]").forEach(btn => UI.onTap(btn, () => {
        const st = D.stages.find(x => x.id === btn.dataset.replaySt);
        if (!st || !st.introStory) return;
        UI.closeModal();
        UI.playStory(st.introStory, () => { UI.toast(`📜 重溫完畢：${st.introStory.title}`); });
      }));
    });
  }

  function openChapterSelectModal(preserveScroll) {
    const hasOngoing = playerBoard.wave > 0 && playerBoard.hp > 0 && battleMode === "solo";
    const curSt = activeStage();
    const curFac = D.FACTIONS[save.faction] || D.FACTIONS.shu;
    const curDiff = activeDifficulty();
    const sqIds = getActiveSquadIds();
    const facShortName = curFac.seal + "國出征";

    const html = `
      ${hasOngoing ? `
        <div class="cardPanel ongoingCard">
          <div class="cardRow">
            <div>
              <b style="color:#96ffd0">⚔️ 繼續目前戰局：${curSt.name}</b><br>
              <small style="color:#d6cbb5">勢力：${curFac.name}｜難度：${curDiff.ico}${curDiff.name}｜W${playerBoard.wave}/20・❤️${playerBoard.hp}</small>
            </div>
            <button id="btnResumeMarch" class="mBtn jade" type="button">繼續出征 ▶</button>
          </div>
        </div>
      ` : ""}

      <div class="step1SummaryBar">
        <div style="min-width:0">
          <div style="font-size:13px;font-weight:900;color:#ffe699">🚩 ${curFac.seal}・${curFac.name} ｜ 精銳 ${sqIds.length}/${maxSquadPick()} 位（上限${maxDeployCap()}席）</div>
          <div style="font-size:11px;color:#cbbda3;margin-top:2px">勢力主公技：${(D.FACTION_SKILLS[curFac.id] || D.FACTION_SKILLS.shu).ico} ${(D.FACTION_SKILLS[curFac.id] || D.FACTION_SKILLS.shu).name}</div>
        </div>
        <button id="btnToggleStep1" class="btnTealCarved" type="button">${chapterStep1Open ? "▲ 收合" : "🔧 換國／編隊"}</button>
      </div>

      <div id="step1Wrap" class="${chapterStep1Open ? "" : "hidden"}">
        <div class="secStepHead">
          <span class="secStepTitle">🚩 第一步：選擇本場出戰國家（鎖定本國10將＋4客卿）</span>
        </div>
        <div class="facPickGrid">
          ${Object.values(D.FACTIONS).map(f => `
            <button class="facPickBtn facWarFlag ${f.id} ${save.faction === f.id ? "active" : ""}" data-pick-fac="${f.id}" type="button">
              <span class="flagPoleTop" aria-hidden="true"></span>
              <span class="flagBody">
                <span class="flagSealCrest">${f.seal}</span>
                <b>${f.name}</b>
                <small>${f.desc}</small>
              </span>
            </button>
          `).join("")}
        </div>

        <div class="squadCabinet">
          <div class="cardRow" style="margin-bottom:5px">
            <div>
              <b style="font-size:14px;color:#f7e2a8">🎖️ 精銳點將名單 (${sqIds.length}/${maxSquadPick()} 位)</b><br>
              <small style="color:#c8bfa9">選 8 位進戰場點將；進場最多可召喚 ${maxDeployCap()} 隻且不限同名重複！</small>
            </div>
            <button id="btnToggleSquadEdit" class="btnTealCarved" type="button">🔧 調整編隊</button>
          </div>
          <div id="squadPreviewRow" class="squadMiniGrid">
            ${sortHeroesByRole(sqIds.map(id => D.heroes.find(x => x.id === id)).filter(Boolean)).map(hh => {
              const el = D.ELEMENTS[hh.elem] || D.ELEMENTS.wind;
              return `<div class="sqHeroChip el-${hh.elem}">
                <span class="sqHeroAv"><img src="${hh.imgBattle}" alt="${hh.name}" onerror="this.style.display='none'"></span>
                <span class="sqHeroName">${hh.name}</span>
                <span class="sqHeroEl">${el.ico}</span>
              </div>`;
            }).join("")}
          </div>
          <div id="squadEditGrid" class="squadChipGrid hidden">
            ${D.heroes.filter(h => h.faction === curFac.id || h.faction === "neutral").map(h => {
              const on = sqIds.includes(h.id);
              return `<button class="squadPickBtn ${on ? "on" : ""}" data-sq-id="${h.id}" type="button">
                <span style="display:flex;align-items:center;gap:5px">
                  <span class="sqHeroAv sm"><img src="${h.imgBattle}" alt="${h.name}" onerror="this.style.display='none'"></span>
                  <span>${D.ELEMENTS[h.elem].ico} ${h.name} <small style="color:#b8ad96">(${h.role})</small></span>
                </span>
                <span>${on ? "✅" : "＋"}</span>
              </button>`;
            }).join("")}
          </div>
        </div>
      </div>

      <div class="secStepHead" style="margin-top:8px">
        <span class="secStepTitle">🔥 選擇戰役難度</span>
        <button id="btnModalAutoWave" class="toggleSwitchPill ${save.autoWave ? "on" : ""}" type="button">
          <span class="tsTxt">🔁 連續出波：${save.autoWave ? "開" : "關"}</span>
          <span class="tsTrack"><span class="tsThumb"></span></span>
        </button>
      </div>
      <div class="diffPickGrid">
        ${D.DIFFICULTIES.map(d => `
          <button class="diffPickBtn ${save.diffId === d.id ? "active" : ""}" data-pick-diff="${d.id}" type="button">
            <b>${d.ico} ${d.name} (${d.mul}×)</b>
            <small>${d.desc}</small>
          </button>
        `).join("")}
      </div>

      <div class="secStepHead" style="margin-top:10px">
        <span class="secStepTitle">🗺️ 選擇戰役關卡（逐章通關解鎖）</span>
        <button id="btnOpenStoryArc" class="btnBronzeCarved" type="button">📜 劇情回顧</button>
      </div>
      ${D.stages.map((st, idx) => {
        const cleared = !!save.clearedStages[st.id];
        const unlocked = idx === 0 || !!save.clearedStages[D.stages[idx - 1].id] || devUnlocked;
        const elems = [...new Set(st.waves.slice(0, 5).map(w => w.elem))].map(e => D.elemBadgeHtml(e)).join(" ");
        const bgUrl = st.bannerImg || "assets/ui/banner_ch1.jpg";
        const bossImg = st.bossImg || "assets/enemies/enemy_boss_bull.png";
        const bossName = st.bossName || "魔罐牛魔王";
        return `<div class="stageScenicCard ${unlocked ? "" : "stageLocked"}" style="background-image:url('${bgUrl}')">
          <div class="stageScenicBody">
            <div class="stageTitleLine">
              <b>${st.name}</b>
              ${cleared ? `<span class="equippedTag">✅已通關</span>` : (!unlocked ? `<span class="recBadge">🔒需先通關前章</span>` : "")}
            </div>
            <div class="stageMetaLine">${st.diffLabel} ｜ 主要屬性：${elems}</div>
            <div class="stageBossRow">
              <span class="bossMiniAv"><img src="${bossImg}" alt="${bossName}" onerror="this.style.display='none'"></span>
              <span>${bossName} (Boss)${st.bossSkill ? ` · <small style="color:#ffb894">${st.bossSkill.ico}${st.bossSkill.name}</small>` : ""}</span>
            </div>
            <div class="stageGoWrap">
              ${unlocked
                ? `<button class="btnDragonGo" data-go-stage="${idx}" type="button"><span class="dgDiamond">◆</span><span>${facShortName} ▶</span><span class="dgDiamond">◆</span></button>`
                : `<button class="mBtn poor" style="width:100%" type="button" disabled>🔒 需先通關前章解鎖</button>`}
            </div>
          </div>
        </div>`;
      }).join("")}

      <div class="stageScenicCard randomScenicCard" style="background-image:url('assets/ui/banner_ch6.jpg')">
        <div class="stageScenicBody">
          <div class="stageTitleLine">
            <b>🌀 無盡裂隙（已解鎖至 T${save.riftTier || 1}）</b>
            <span class="riftTierPill">倍率 ${(1.45 + ((Math.min(save.riftTier || 1, riftPickTier) - 1) * 0.18)).toFixed(2)}×</span>
          </div>
          <div class="stageMetaLine" style="color:#e5d8f7">每層隨機地貌＋1~2條裂隙詞綴！通關推進更高層，每 3 層額外掉落 🔥神話火種＋大量軍功章！</div>
          <div class="riftTierRow">
            <button id="btnRiftMinus" class="mBtn" type="button">－ 降層</button>
            <span class="riftTierPill">挑戰層數：Tier ${Math.min(save.riftTier || 1, riftPickTier)} / ${save.riftTier || 1}</span>
            <button id="btnRiftPlus" class="mBtn" type="button">＋ 升層</button>
          </div>
          <div class="stageGoWrap">
            <button id="btnGoRandomStage" class="btnDragonGo purple" type="button"><span class="dgDiamond">◆</span><span>🌀 出征無盡裂隙 T${Math.min(save.riftTier || 1, riftPickTier)} ▶</span><span class="dgDiamond">◆</span></button>
          </div>
        </div>
      </div>
    `;
    UI.openModal("⚔️ 選國・選難度・選擇出征關卡", html, (body) => {
      const s1Btn = body.querySelector("#btnToggleStep1");
      if (s1Btn) UI.onTap(s1Btn, () => { chapterStep1Open = !chapterStep1Open; openChapterSelectModal(true); });
      const stArc = body.querySelector("#btnOpenStoryArc");
      if (stArc) UI.onTap(stArc, openStoryArchiveModal);
      const resBtn = body.querySelector("#btnResumeMarch");
      if (resBtn) UI.onTap(resBtn, () => { UI.closeModal(); enterView("march", "solo", false); });

      const mAw = body.querySelector("#btnModalAutoWave");
      if (mAw) UI.onTap(mAw, () => {
        save.autoWave = !save.autoWave;
        persist();
        renderHudAndDocks(true);
        openChapterSelectModal(true);
      });

      body.querySelectorAll("[data-pick-fac]").forEach(btn => {
        UI.onTap(btn, () => {
          const nextFac = btn.dataset.pickFac;
          if (save.faction !== nextFac) {
            save.faction = nextFac;
            persist();
            updateTitleLordBadge();
            UI.renderTitleHeroStage(save.faction);
            openChapterSelectModal(true);
          }
        });
      });

      const sqTog = body.querySelector("#btnToggleSquadEdit");
      if (sqTog) UI.onTap(sqTog, () => body.querySelector("#squadEditGrid").classList.toggle("hidden"));
      body.querySelectorAll("[data-sq-id]").forEach(btn => UI.onTap(btn, () => {
        const hid = btn.dataset.sqId;
        const f = save.faction || "shu";
        const pickCap = maxSquadPick();
        let arr = [...getActiveSquadIds()];
        if (arr.includes(hid)) {
          if (arr.length <= 3) { UI.toast("至少需帶 3 位武將出征！"); return; }
          arr = arr.filter(x => x !== hid);
        } else {
          if (arr.length >= pickCap) { UI.toast(`精銳點將名單上限為 ${pickCap} 位（進場可同名重複招滿 ${maxDeployCap()} 隻）！`); return; }
          arr.push(hid);
        }
        save.squads[f] = arr; persist();
        openChapterSelectModal(true);
        const g = document.getElementById("modalBody").querySelector("#squadEditGrid");
        if (g) g.classList.remove("hidden");
      }));

      body.querySelectorAll("[data-pick-diff]").forEach(btn => {
        UI.onTap(btn, () => {
          save.diffId = btn.dataset.pickDiff;
          persist();
          openChapterSelectModal(true);
        });
      });

      body.querySelectorAll("[data-go-stage]").forEach(btn => {
        UI.onTap(btn, () => {
          customRandomStage = null;
          save.stageIdx = Number(btn.dataset.goStage);
          playerBoard = createSoloBattleBoard(activeStage());
          persist(); UI.closeModal();
          enterView("march", "solo", true);
        });
      });

      const rMin = body.querySelector("#btnRiftMinus");
      const rPls = body.querySelector("#btnRiftPlus");
      if (rMin) UI.onTap(rMin, () => { riftPickTier = Math.max(1, Math.min(save.riftTier || 1, riftPickTier) - 1); openChapterSelectModal(true); });
      if (rPls) UI.onTap(rPls, () => { riftPickTier = Math.min(save.riftTier || 1, riftPickTier + 1); openChapterSelectModal(true); });

      const rndBtn = body.querySelector("#btnGoRandomStage");
      if (rndBtn) UI.onTap(rndBtn, () => {
        const tUse = Math.max(1, Math.min(save.riftTier || 1, riftPickTier));
        customRandomStage = D.generateRandomStage(Math.floor(1000 + Math.random() * 8999), tUse);
        playerBoard = createSoloBattleBoard(activeStage());
        persist(); UI.closeModal();
        UI.toast(`🌀 已開啟【${customRandomStage.name}】！詞綴：${(customRandomStage.riftAffixes || []).map(a => a.ico + a.name).join(" / ")}`, 4000);
        enterView("march", "solo", false);
      });
    }, false, !!preserveScroll);
  }

  // ==================== 頂部狀態、元素相剋環、威脅預警、桌機三欄同步、底部控制列 ====================
  function makeWaveThreatBadges(wd) {
    if (!wd) return "";
    const tags = [];
    if (wd.isBoss) tags.push(`<span class="threatBadge boss">👹魔王</span>`);
    if (wd.flying) tags.push(`<span class="threatBadge air">🦇飛怪</span>`);
    if ((wd.shield || 0) > 0) tags.push(`<span class="threatBadge shield">💎護盾</span>`);
    if ((wd.armor || 0) >= 0.45) tags.push(`<span class="threatBadge">🛡️高物防</span>`);
    if ((wd.mdef || 0) >= 0.45) tags.push(`<span class="threatBadge">🔮高魔防</span>`);
    return tags.join("");
  }

  function buildSvgElemWheel(activeElemId) {
    const nodes = [
      { id: "fire",    cx: 90,  cy: 26,  ico: "🔥", name: "火", col: "#ff724c" },
      { id: "ice",     cx: 152, cy: 70,  ico: "❄️", name: "冰", col: "#68e1ff" },
      { id: "wind",    cx: 128, cy: 142, ico: "🌪️", name: "風", col: "#5beea8" },
      { id: "earth",   cx: 52,  cy: 142, ico: "🪨", name: "岩", col: "#ebb95c" },
      { id: "thunder", cx: 28,  cy: 70,  ico: "⚡", name: "雷", col: "#c48aff" }
    ];
    const counterNode = nodes.find(n => D.ELEMENTS[n.id] && D.ELEMENTS[n.id].beats === activeElemId);
    const activeIdx = nodes.findIndex(n => n.id === activeElemId);
    const counterIdx = counterNode ? nodes.findIndex(n => n.id === counterNode.id) : -1;
    let arrows = "";
    for (let i = 0; i < 5; i++) {
      const a = nodes[i], b = nodes[(i + 1) % 5];
      const dx = b.cx - a.cx, dy = b.cy - a.cy, len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const x1 = a.cx + ux * 23, y1 = a.cy + uy * 23;
      const x2 = b.cx - ux * 25, y2 = b.cy - uy * 25;
      const isHot = (i === counterIdx);
      arrows += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isHot ? "#ffe066" : "rgba(232,205,152,0.42)"}" stroke-width="${isHot ? 3.2 : 1.8}" marker-end="url(#${isHot ? "arrHot" : "arrDim"})"/>`;
    }
    const circles = nodes.map((n, idx) => {
      const isEnemy = idx === activeIdx;
      const isCounter = idx === counterIdx;
      const stroke = isCounter ? "#5cf0a8" : (isEnemy ? "#ff5c5c" : n.col);
      const sw = (isCounter || isEnemy) ? 3.0 : 1.8;
      const cls = isCounter ? "svgElNode counter" : (isEnemy ? "svgElNode enemy" : "svgElNode");
      const inn = D.ELEM_INNATAS && D.ELEM_INNATAS[n.id];
      return `<g class="${cls}"><title>${n.ico}${n.name}（${inn ? inn.name + "：" + inn.desc : ""}）</title>
        ${(isCounter || isEnemy) ? `<circle cx="${n.cx}" cy="${n.cy}" r="24" fill="none" stroke="${stroke}" stroke-width="2" opacity="0.45"/>` : ""}
        <circle cx="${n.cx}" cy="${n.cy}" r="19" fill="#1d140e" stroke="${stroke}" stroke-width="${sw}"/>
        <text x="${n.cx}" y="${n.cy + 4}" text-anchor="middle" font-size="15">${n.ico}</text>
        <text x="${n.cx}" y="${n.cy + 29}" text-anchor="middle" font-size="10" font-weight="900" fill="${isCounter ? "#8effc8" : (isEnemy ? "#ff9e94" : "#f2e4c8")}">${isCounter ? "推薦" + n.name : (isEnemy ? "敵" + n.name : n.name)}</text>
      </g>`;
    }).join("");
    return `<svg class="elemWheelSvg" viewBox="0 0 180 176" role="img" aria-label="五行相剋環">
      <defs>
        <marker id="arrDim" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="rgba(232,205,152,0.55)"/></marker>
        <marker id="arrHot" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="#ffe066"/></marker>
      </defs>
      <circle cx="90" cy="92" r="56" fill="rgba(20,12,8,0.35)" stroke="rgba(212,175,98,0.18)" stroke-dasharray="4 4"/>
      ${arrows}
      <text x="90" y="90" text-anchor="middle" font-size="10" font-weight="900" fill="#e8cfa0">剋制</text>
      <text x="90" y="103" text-anchor="middle" font-size="10.5" font-weight="900" fill="#8effc8">1.5×</text>
      ${circles}
    </svg>`;
  }

  function makeEnemyPortraitCards(st, curW) {
    const nxtW = Math.min(20, curW + (playerBoard.running ? 1 : 0));
    const wd = st.waves[Math.min(st.waves.length - 1, nxtW - 1)];
    if (!wd) return "";
    const clsMap = { boss: "boss", elite: "boss", turtle: "shield", crow: "air", boar: "armor", cat: "mdef", rat: "" };
    const cards = [];
    if (Array.isArray(wd.composition) && wd.composition.length) {
      for (const c of wd.composition) {
        cards.push({
          img: c.kind === "boss" ? (st.bossImg || c.img) : c.img,
          label: `${c.name.slice(-2)} ×${c.count}`,
          tag: c.tag,
          cls: clsMap[c.kind] || ""
        });
      }
    } else {
      if (wd.flying) cards.push({ img: "assets/enemies/enemy_crow_fly.png", label: "飛行", tag: "🦇對空", cls: "air" });
      if ((wd.shield || 0) > 0) cards.push({ img: "assets/enemies/enemy_turtle_shield.png", label: "重盾", tag: "💎碎盾", cls: "shield" });
      if ((wd.armor || 0) >= 0.40) cards.push({ img: "assets/enemies/enemy_boar_armor.png", label: "鐵甲", tag: "🪓破甲", cls: "armor" });
      if ((wd.mdef || 0) >= 0.40) cards.push({ img: "assets/enemies/enemy_cat_mres.png", label: "魔抗", tag: "⚔️物理", cls: "mdef" });
      if (wd.isBoss) cards.push({ img: st.bossImg || "assets/enemies/enemy_boss_bull.png", label: "首領", tag: "👹魔王", cls: "boss" });
      if (!cards.length) cards.push({ img: "assets/enemies/enemy_rat.png", label: "常規軍", tag: "🌀清海", cls: "" });
    }
    return `
      <div class="waveIntelHead">
        <span>${playerBoard.running ? `下波 W${nxtW}` : `本波 W${nxtW}`} <small style="opacity:0.82">共${wd.count}隻</small></span>
        ${D.elemBadgeHtml(wd.elem)}
      </div>
      <div class="enemyWarnCards">
        ${cards.slice(0, 6).map(c => `
          <div class="enemyWarnCard ${c.cls}">
            <img src="${c.img}" alt="${c.label}" onerror="this.style.display='none'">
            <div class="ewLabel">${c.label}</div>
            <div class="ewTag">${c.tag}</div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderElemStrip(st) {
    const curW = Math.max(1, playerBoard.wave || 1);
    const curDef = st.waves[Math.min(st.waves.length - 1, curW - 1)];
    const nxtDef = st.waves[Math.min(st.waves.length - 1, curW)];
    const sig = `${curDef.elem}|${curDef.defTag}|${curDef.flying}|${curDef.shield}|${curDef.isBoss}|${nxtDef ? nxtDef.elem + "|" + nxtDef.flying + "|" + nxtDef.shield : ""}|${playerBoard.wave}|${playerBoard.running}|${playerBoard.activeBentoElem}|${save.bentoPendingPct}`;
    if (sig === lastElemSig) return;
    lastElemSig = sig;

    const ringHtml = D.ELEM_CYCLE.map((eid, idx) => {
      const e = D.ELEMENTS[eid];
      const isCounter = e.beats === curDef.elem;
      return `<span class="ecNode el-${eid} ${isCounter ? "hl" : ""}">${e.ico}</span>${idx < D.ELEM_CYCLE.length - 1 ? `<span class="ecArr">▶</span>` : ""}`;
    }).join("");
    const cycEl = document.getElementById("elemCycleWrap");
    if (cycEl) cycEl.innerHTML = ringHtml;

    const curThreats = makeWaveThreatBadges(curDef);
    const defHint = curThreats || (curDef.defTag ? `<span style="color:#ffd078;font-size:9.5px">${curDef.defTag}</span>` : "");
    const bentoPill2 = (playerBoard.activeBentoElem && playerBoard.activeBentoPct > 0)
      ? `<span style="color:#86ffbd;font-size:10px;font-weight:900">🍱剋${D.ELEMENTS[playerBoard.activeBentoElem].ico}+${Math.round(playerBoard.activeBentoPct * 100)}%</span>`
      : (save.bentoPendingPct > 0 ? `<span style="color:#ffe078;font-size:10px;font-weight:900">🛵便當</span>` : "");
    const wb = document.getElementById("waveElemBadge");
    if (wb) wb.innerHTML = `${bentoPill2}<span>本</span>${D.elemBadgeHtml(curDef.elem)}${defHint}${nxtDef && curW < 20 ? `<span style="opacity:0.68">下</span>${D.elemBadgeHtml(nxtDef.elem)}${nxtDef.flying ? "🦇" : (nxtDef.shield > 0 ? "💎" : (nxtDef.isBoss ? "👹" : ""))}` : ""}`;

    const dRing = document.getElementById("deskElemRing");
    if (dRing) dRing.innerHTML = buildSvgElemWheel(curDef.elem);
    const dWave = document.getElementById("deskWaveInfo");
    if (dWave) {
      dWave.innerHTML = `
        ${makeEnemyPortraitCards(st, curW)}
        ${bentoPill2 ? `<div style="margin-top:4px">${bentoPill2}</div>` : ""}
      `;
    }
  }

  function refreshLiveAffordance() {
    const refreshScope = (root) => {
      if (!root) return;
      root.querySelectorAll("[data-cost]").forEach(btn => {
        const ok = playerBoard.gold >= Number(btn.dataset.cost);
        btn.classList.toggle("poor", !ok);
        btn.classList.toggle("canAfford", ok);
      });
    };
    const pop = document.getElementById("gridPopover");
    if (pop && !pop.classList.contains("hidden")) refreshScope(pop);
    const uBar = document.getElementById("unitDockBar");
    if (uBar && !uBar.classList.contains("hidden")) refreshScope(uBar);
    const dRight = document.getElementById("deskRightBody");
    if (dRight && isDesktopSolo()) refreshScope(dRight);

    const dr = document.getElementById("buildDrawer");
    if (dr && !dr.classList.contains("hidden")) {
      dr.querySelectorAll("[data-bw]").forEach(btn => {
        const ok = save.res.wood >= Number(btn.dataset.bw) && save.res.meat >= Number(btn.dataset.bm);
        btn.classList.toggle("poor", !ok);
        btn.classList.toggle("canAfford", ok);
      });
    }
  }

  function renderHudAndDocks(force) {
    const st = activeStage();
    const ph = VIL.getDayPhase(save.daySec);
    const distinctElems = new Set(playerBoard.units.filter(u => !u.isSupport && D.heroes.find(x => x.id === u.heroId).elem !== "light").map(u => D.heroes.find(x => x.id === u.heroId).elem)).size;
    const readyDemonCnt = playerBoard.units.filter(u => !u.isSupport && !u.demon && (u.rage || 0) >= 100).length;
    const fCdCeil = Math.ceil(playerBoard.factionSkillCd || 0);
    const cardCnt = (playerBoard.runCards || []).length;
    const drumPct = Math.floor(Math.min(100, playerBoard.drumCharge || 0));
    const hudSig = screen === "march"
      ? `M|${st.id}|${save.faction}|${battleMode}|${playerBoard.wave}|${partnerBoard.wave}|${playerBoard.units.length}|${playerBoard.hp}|${partnerBoard.hp}|${Math.floor(playerBoard.gold)}|${playerBoard.running}|${!!playerBoard.paused}|${playerBoard.enemies.length + playerBoard.spawnLeft}|${save.autoWave}|${playerBoard.activeBentoElem}|${save.bentoPendingPct}|${distinctElems}|${readyDemonCnt}|${fCdCeil}|${cardCnt}|${drumPct}`
      : `V|${ph.label}|${Math.floor(save.res.wood)}|${Math.floor(save.res.meat)}|${Math.floor(save.res.iron)}|${Math.floor(save.res.fur || 0)}|${Math.floor(save.res.snacks || 0)}|${save.buildings.length}|${(save.villageDecors || []).length}|${Math.ceil(save.villageOnsenBoost || 0)}|${save.buildings.reduce((s, b) => s + Math.floor(b.pending || 0), 0)}`;

    if (force || hudSig !== lastHudSig) {
      lastHudSig = hudSig;
      const topInfo = document.getElementById("topLeftInfo");
      const vResRow = document.getElementById("villageResRow");
      const pauseBtn = document.getElementById("btnBattlePause");
      const dpsBtn = document.getElementById("btnLiveDps");
      if (pauseBtn) {
        pauseBtn.classList.toggle("hidden", screen !== "march" || battleMode !== "solo");
        pauseBtn.textContent = playerBoard.paused ? "▶️" : "⏸️";
        pauseBtn.classList.toggle("paused", !!playerBoard.paused);
      }
      if (dpsBtn) dpsBtn.classList.toggle("hidden", screen !== "march");

      if (screen === "march") {
        topInfo.innerHTML = `
          <span class="battleStageTag">${st.shortName || st.name}</span>
          <span class="statPill wave">W${playerBoard.wave}/20</span>
          <span class="statPill">👥${playerBoard.units.length}/${maxDeployCap()}</span>
          <span class="statPill hp">❤️${playerBoard.hp}</span>
          <span class="statPill gold">💰${Math.floor(playerBoard.gold)}</span>
        `;
        if (vResRow) vResRow.classList.add("hidden");
        const aw = document.getElementById("btnAutoWave");
        aw.classList.toggle("on", !!save.autoWave);
        aw.textContent = save.autoWave ? "🔁連:開" : "🔁連:關";

        const wBtn = document.getElementById("btnWaveStart");
        wBtn.classList.toggle("busy", playerBoard.running);
        wBtn.classList.toggle("canPulse", !playerBoard.running && playerBoard.units.length > 0);
        document.getElementById("dwTopTxt").textContent = playerBoard.running ? `⚔️ 激戰 W${playerBoard.wave}` : `⚔️ 第 ${Math.min(20, playerBoard.wave + 1)} 波`;
        document.getElementById("dwSubTxt").textContent = playerBoard.running ? `剩 ${playerBoard.enemies.length + playerBoard.spawnLeft} 敵` : (playerBoard.units.length ? "開戰出怪" : "點高台招將");
        const hpCapTxt = (battleMode === "coop" && NET && NET.isOnline()) ? `${playerBoard.hp}/30` : `${playerBoard.hp}`;
        document.getElementById("playerBadgeStat").textContent = `W${playerBoard.wave} · ❤️${hpCapTxt} · ${playerBoard.units.length}將`;
        document.getElementById("partnerBadgeStat").textContent = `W${partnerBoard.wave} · ❤️${partnerBoard.hp} · ${partnerBoard.units.length}將`;

        // v0.7.0：三國勢力主公技、王牌戰鼓擊鼓震陣、一鍵全軍魔化、軍師錦囊檢視
        const facId = save.faction || "shu";
        const fSkill = (D.FACTION_SKILLS && D.FACTION_SKILLS[facId]) || { id: "shu", ico: "🍑", name: "桃園結義", cost: 35, cd: 45 };
        const cMods = CALC.getRunCardMods(playerBoard.runCards);
        const skCost = Math.max(10, fSkill.cost - (cMods.skillCostDisc || 0));
        const skTxt = fCdCeil > 0 ? `${fSkill.ico} ${fSkill.name} (${fCdCeil}s)` : `${fSkill.ico} ${fSkill.name} 💰${skCost}`;
        const skReady = fCdCeil <= 0 && playerBoard.gold >= skCost;
        for (const id of ["btnFactionSkill", "btnDeskFactionSkill"]) {
          const btn = document.getElementById(id);
          if (!btn) continue;
          if (id === "btnFactionSkill") btn.classList.toggle("hidden", battleMode !== "solo");
          btn.textContent = skTxt;
          btn.classList.toggle("wei", facId === "wei");
          btn.classList.toggle("wu", facId === "wu");
          btn.classList.toggle("cd", !skReady);
          btn.title = `${fSkill.desc || ""}（快捷鍵 Q）`;
        }
        const drumReadyNow = drumPct >= 100 && (playerBoard.drumTiles || []).length > 0;
        for (const id of ["btnWarDrum", "btnDeskWarDrum"]) {
          const btn = document.getElementById(id);
          if (!btn) continue;
          btn.classList.toggle("ready", drumReadyNow);
          btn.classList.toggle("cd", !drumReadyNow);
          btn.textContent = drumReadyNow ? "🥁 擊鼓震陣!" : `🥁 戰鼓 ${drumPct}%`;
          btn.title = "戰鼓蓄滿100%即可敲響：大範圍震暈1秒＋破隱＋5秒易傷＋鼓陣友軍戰意沸騰！（快捷鍵 D）";
        }
        for (const id of ["btnAllDemon", "btnDeskAllDemon"]) {
          const btn = document.getElementById(id);
          if (!btn) continue;
          btn.classList.toggle("hidden", readyDemonCnt <= 0);
          btn.textContent = `🩸 全軍魔化 (${readyDemonCnt})`;
        }
        const rcBtn = document.getElementById("btnRunCardsView");
        if (rcBtn) {
          rcBtn.classList.toggle("hidden", cardCnt <= 0);
          rcBtn.textContent = `📜 錦囊(${cardCnt})`;
        }
        renderElemStrip(st);
      } else {
        const pros = computeVillageProsperity();
        topInfo.innerHTML = `
          <button id="btnProsPlaque" class="vilPlaqueBtn" type="button" title="點擊查看繁榮度與戰鬥加成">
            <span class="vilPlaqueTitle">${pros.tier.name}</span>
            <span class="vilPlaquePros">🏯 繁榮度 ${pros.score.toLocaleString()}</span>
          </button>
        `;
        if (vResRow) {
          vResRow.classList.remove("hidden");
          vResRow.innerHTML = `
            <div class="vResCard"><span class="vResIco">🪵</span><span class="vResTxt"><small>木材</small><b>${fmtK(save.res.wood)}</b></span></div>
            <div class="vResCard"><span class="vResIco">🍖</span><span class="vResTxt"><small>生肉</small><b>${fmtK(save.res.meat)}</b></span></div>
            <div class="vResCard"><span class="vResIco">🔩</span><span class="vResTxt"><small>鐵礦</small><b>${fmtK(save.res.iron)}</b></span></div>
            <div class="vResCard"><span class="vResIco">🐾</span><span class="vResTxt"><small>獸皮</small><b>${fmtK(save.res.fur || 0)}</b></span></div>
            <button id="btnSnackHelpPill" class="vResCard clickable" type="button" title="點擊查看骨頭取得管道"><span class="vResIco">🦴</span><span class="vResTxt"><small>骨頭</small><b>${fmtK(save.res.snacks || 0)}</b></span></button>
          `;
        }
        const phPill = document.getElementById("vilPhasePill");
        if (phPill) {
          const ob = Math.ceil(save.villageOnsenBoost || 0);
          phPill.classList.toggle("boost", ob > 0);
          phPill.textContent = ob > 0 ? `♨️ 溫泉祭 1.5× (${ob}s)` : ph.label;
        }
        const claimBtn = document.getElementById("btnClaimAll");
        if (claimBtn) {
          const pendTot = save.buildings.reduce((s, b) => s + Math.floor(b.pending || 0), 0);
          claimBtn.textContent = pendTot > 0 ? `🧺 收菜 (+${pendTot})` : "🧺 收菜";
          claimBtn.classList.toggle("amber", pendTot > 0);
        }
      }
      refreshLiveAffordance();
    }

    // 底部羈絆與錦囊即時條（同步至桌機左側欄）
    const bSig = `${distinctElems}|${playerBoard.activeBonds.map(b => b.label).join(",")}|${(playerBoard.runCards || []).join(",")}`;
    if (force || bSig !== lastBondSig) {
      lastBondSig = bSig;
      const strip = document.getElementById("bondLiveStrip");
      const chips = [];
      if (distinctElems >= 5) chips.push(`<span class="bondChip tiger">🌈五行齊聚+20%</span>`);
      else if (distinctElems >= 3) chips.push(`<span class="bondChip">🌈三行共鳴+10%</span>`);
      playerBoard.activeBonds.forEach(b => chips.push(`<span class="bondChip ${b.css}">${b.ico}${b.label}</span>`));
      strip.innerHTML = chips.length ? chips.join("") : `<span class="bondHint">點空高台招將 · 把王牌放【🥁戰鼓祭壇】吃超強加成！</span>`;

      const dBond = document.getElementById("deskBondList");
      if (dBond) {
        const cardChips = (playerBoard.runCards || []).map(cid => {
          const cd = (D.TACTICAL_CARDS || []).find(x => x.id === cid);
          return cd ? `<span class="bondChip tiger" title="${cd.desc}">${cd.ico}${cd.name}</span>` : "";
        }).filter(Boolean);
        dBond.innerHTML = [...chips, ...cardChips].join("") || `<span class="bondHint">湊三國群體羈絆、搶佔【🥁戰鼓祭壇】，W5/W10/W15 抽錦囊！</span>`;
      }
    }

    // 若正在顯示某隻已上陣武將的操作卡，即時刷新魔氣百分比與倒數
    if (selUnitUid && screen === "march") {
      const u = playerBoard.units.find(x => x.uid === selUnitUid);
      if (u) updateSelectedUnitRageBtn(u);
    }
  }

  function cancelReposition() {
    if (playerBoard) playerBoard.repositionUid = null;
    const rb = document.getElementById("repositionBanner");
    if (rb) rb.classList.add("hidden");
  }

  function clearSelection() {
    selCell = null; selUnitUid = null;
    cancelReposition();
    UI.hidePopover();
    document.getElementById("unitDockBar").classList.add("hidden");
    document.getElementById("marchNormalDock").classList.remove("hidden");
    const dRight = document.getElementById("deskRightBody");
    if (dRight && isDesktopSolo()) {
      dRight.innerHTML = `<div class="deskRightEmpty">點擊棋盤空高台招將，或點擊已上陣武將進行升等、🔄移位、🎯切換索敵與🩸魔化！</div>`;
    }
  }

  function triggerAllDemonBurst() {
    const readyUnits = playerBoard.units.filter(u => !u.isSupport && !u.demon && (u.rage || 0) >= 100);
    if (!readyUnits.length) { UI.toast("目前尚無蓄魔滿 100% 的武將！"); return; }
    const cMods = CALC.getRunCardMods(playerBoard.runCards);
    const dur = 14 + (cMods.demonDurAdd || 0);
    for (const u of readyUnits) {
      u.demon = true; u.rage = 0; u.demonTimer = dur;
      playerBoard.vfx.push({ kind: "demonBurst", c2: u.c, r2: u.r, color: "#ff2e63", life: 0.50, maxLife: 0.50 });
    }
    const leadH = D.heroes.find(x => x.id === readyUnits[0].heroId);
    playerBoard.hitStopT = 0.07;
    triggerShake(playerBoard, 7, 0.34);
    AUD.playSfx("demon");
    showCutinBanner("🩸 全軍魔化・修羅覺醒！", `${readyUnits.length} 位名將同步覺醒 ${dur} 秒（傷 1.45× · 速 1.28×）！`, leadH ? (leadH.imgDemon || leadH.imgBattle) : "", "crimson");
    UI.toast(`🩸 一鍵全軍魔化！${readyUnits.length} 位名將同步覺醒 ${dur} 秒！`, 3400);
    if (selUnitUid) {
      const selU = playerBoard.units.find(x => x.uid === selUnitUid);
      if (selU) openUnitDockBar(selU);
    }
    renderHudAndDocks(true);
  }

  function triggerFactionSkill() {
    if (battleMode !== "solo") { UI.toast("雙人模式請使用專用鼓舞／干擾計策！"); return; }
    const facId = save.faction || "shu";
    const fSkill = D.FACTION_SKILLS && D.FACTION_SKILLS[facId];
    if (!fSkill) return;
    const cMods = CALC.getRunCardMods(playerBoard.runCards);
    const skCost = Math.max(10, fSkill.cost - (cMods.skillCostDisc || 0));
    const skCd = Math.max(18, Math.round(fSkill.cd * (1 - (cMods.skillCdDisc || 0))));
    if ((playerBoard.factionSkillCd || 0) > 0) {
      UI.toast(`⏳ 【${fSkill.name}】冷卻中（剩 ${Math.ceil(playerBoard.factionSkillCd)} 秒）`);
      return;
    }
    if (playerBoard.gold < skCost) { UI.toast(`銅錢不足 💰${skCost}`); return; }
    if (facId !== "shu" && !playerBoard.enemies.length) {
      UI.toast("⚔️ 場上目前沒有敵軍，等敵軍進場再施放吧！");
      return;
    }
    playerBoard.gold -= skCost;
    playerBoard.factionSkillCd = skCd;
    playerBoard.hitStopT = 0.07;
    triggerShake(playerBoard, 6, 0.30);
    const st = activeStage();
    const facDef = D.FACTIONS && D.FACTIONS[facId];
    const leadHero = D.heroes.find(x => x.id === (facDef && facDef.leader)) || D.heroes[0];

    if (facId === "shu") {
      for (const u of playerBoard.units) {
        if (u.isSupport) continue;
        u.buffTimer = Math.max(u.buffTimer || 0, 6.0);
        u.buffType = "shuSkill";
        u.buffSource = "桃園結義";
        if (!u.demon) u.rage = Math.min(100, (u.rage || 0) + 25);
        u.healFlash = 0.45;
        playerBoard.vfx.push({ kind: "levelup", c2: u.c, r2: u.r, color: "#6ef2b4", life: 0.45, maxLife: 0.45 });
      }
      AUD.playSfx("demon");
      showCutinBanner("🍑 主公絕策・桃園結義！", "全軍 6 秒攻速 +30% · 立刻補充 +25 魔氣！", leadHero.imgBattle, "jade");
      UI.toast(`🍑 【桃園結義】發動！全軍 6 秒 +30% 攻速並立刻 +25 魔氣！`, 3400);
    } else if (facId === "wei") {
      for (const e of playerBoard.enemies) {
        e.stun = Math.max(e.stun || 0, 2.2);
        e.vulnT = Math.max(e.vulnT || 0, 5.0);
        const [ec, er] = st.path[Math.min(st.path.length - 1, Math.floor(e.pathIdx))];
        playerBoard.vfx.push({ kind: "magic_ice", c2: ec, r2: er, color: "#78d8ff", life: 0.36, maxLife: 0.36 });
      }
      AUD.playSfx("shatter");
      showCutinBanner("❄️ 主公絕策・寒冰封路！", "全場敵軍冰封定身 2.2 秒 ＋ 易傷 5 秒！", leadHero.imgBattle, "ice");
      UI.toast(`❄️ 【寒冰封路】發動！全場敵軍定身 2.2 秒＋易傷 5 秒！`, 3400);
    } else {
      for (const e of playerBoard.enemies) {
        const [ec, er] = st.path[Math.min(st.path.length - 1, Math.floor(e.pathIdx))];
        if (e.shield > 0) {
          const shCut = Math.max(1, Math.round(e.shield * 0.50));
          e.shield = Math.max(0, e.shield - shCut);
          e.shieldHit = 1.0;
        }
        const hpCut = Math.max(1, Math.round(e.hp * 0.15));
        e.hp = Math.max(1, e.hp - hpCut);
        e.burnT = Math.max(e.burnT || 0, 6.0);
        e.burnDps = Math.max(e.burnDps || 0, Math.max(25, Math.round(e.maxHp * 0.028)));
        playerBoard.vfx.push({ kind: "fire", c2: ec, r2: er, color: "#ff784c", life: 0.38, maxLife: 0.38 });
        playerBoard.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -18, text: `🔥-${hpCut}`, color: "#ff9b54", big: true, isCrit: false, life: 0.9 });
      }
      AUD.playSfx("demon");
      showCutinBanner("🔥 主公絕策・赤壁連營！", "全場敵軍削半盾、灼傷 15% 血並持續燃燒 6 秒！", leadHero.imgBattle, "crimson");
      UI.toast(`🔥 【赤壁連營】發動！全場敵軍破半盾、削血 15% 並持續灼燒 6 秒！`, 3400);
    }
    renderHudAndDocks(true);
  }

  function openTacticalCardModal(waveNum) {
    const owned = new Set(playerBoard.runCards || []);
    const pool = (D.TACTICAL_CARDS || []).filter(c => !owned.has(c.id));
    if (!pool.length) return;
    const teaCnt = Math.min(3, save.buildings.filter(b => b.id === "teahouse").length);
    const weighted = [...pool].sort((a, b) => {
      const wa = Math.random() + (a.rar === "epic" ? teaCnt * 0.14 : 0);
      const wb = Math.random() + (b.rar === "epic" ? teaCnt * 0.14 : 0);
      return wb - wa;
    });
    const picks = weighted.slice(0, 3);
    playerBoard.pendingCardPick = true;
    const canReroll = (playerBoard.cardRerollLeft || 0) > 0;
    const titleLabel = waveNum === 1 ? "🏯 無雙帝城・開局贈送軍師錦囊！" : `📜 第 ${waveNum} 波凱旋・軍師三選一錦囊！`;
    const html = `
      <div class="cardPanel" style="border-color:#ffe084;background:rgba(95,70,22,0.22)">
        <div class="cardRow">
          <div>
            <b>${titleLabel}</b><br>
            <small style="color:#d8ccb5">選擇一張本局生效的戰術秘策！（連續出波已自動暫停${teaCnt > 0 ? ` · 🍵茶亭加成史詩率` : ""}）</small>
          </div>
          ${canReroll ? `<button id="btnRerollCards" class="mBtn jade" type="button">🍵 免費重抽 (${playerBoard.cardRerollLeft})</button>` : ""}
        </div>
      </div>
      <div class="tactCardGrid">
        ${picks.map(c => `
          <button class="tactCardBtn rar-${c.rar || "common"}" data-pick-card="${c.id}" type="button">
            <div class="tactCardHead"><span>${c.ico}</span><span>${c.name}</span></div>
            <div class="tactCardDesc">${c.desc}</div>
          </button>
        `).join("")}
      </div>
    `;
    UI.openModal(`📜 軍師錦囊（W${waveNum} 三選一）`, html, (body) => {
      const rr = body.querySelector("#btnRerollCards");
      if (rr) UI.onTap(rr, () => {
        if ((playerBoard.cardRerollLeft || 0) <= 0) return;
        playerBoard.cardRerollLeft--;
        AUD.playSfx("coin");
        openTacticalCardModal(waveNum);
      });
      body.querySelectorAll("[data-pick-card]").forEach(btn => UI.onTap(btn, () => {
        const cid = btn.dataset.pickCard;
        const card = (D.TACTICAL_CARDS || []).find(x => x.id === cid);
        if (!card) return;
        playerBoard.runCards = playerBoard.runCards || [];
        playerBoard.runCards.push(card.id);
        playerBoard.pendingCardPick = false;
        if (card.fx && card.fx.instantHeal) {
          const capHp = (battleMode === "coop" && NET && NET.isOnline()) ? 30 : (playerBoard.maxHp || 20);
          playerBoard.hp = Math.min(capHp, playerBoard.hp + card.fx.instantHeal);
        }
        AUD.playSfx("coin");
        UI.closeModal(true);
        UI.toast(`📜 已獲得軍師錦囊【${card.ico}${card.name}】！${card.desc}`, 3800);
        renderHudAndDocks(true);
      }));
    }, true);
  }

  function openRunCardsOverviewModal() {
    const cards = (playerBoard.runCards || []).map(cid => (D.TACTICAL_CARDS || []).find(x => x.id === cid)).filter(Boolean);
    const html = cards.length
      ? `<div class="tactCardGrid">${cards.map(c => `<div class="tactCardBtn rar-${c.rar || "common"}"><div class="tactCardHead"><span>${c.ico}</span><span>${c.name}</span></div><div class="tactCardDesc">${c.desc}</div></div>`).join("")}</div>`
      : `<div class="cardPanel">本局尚未抽取軍師錦囊（通關第 5、10、15 波可三選一）。</div>`;
    UI.openModal(`📜 本局已啟用軍師錦囊 (${cards.length})`, html);
  }

  function updateSelectedUnitRageBtn(u) {
    const btn = document.getElementById("popDemon");
    if (!btn || u.isSupport) return;
    const ready = !u.demon && (u.rage || 0) >= 100;
    btn.classList.toggle("poor", !u.demon && !ready);
    btn.classList.toggle("canAfford", ready || u.demon);
    btn.innerHTML = u.demon
      ? `🩸 魔化 ${Math.ceil(u.demonTimer || 0)}s`
      : (ready ? `🩸 啟動魔化!` : `🩸 蓄魔 ${Math.floor(u.rage || 0)}%`);
  }

  // 點已上陣武將：手機停靠底部外框／桌機停靠右側欄（100% 不遮擋棋盤、攻擊範圍與怪物！）
  function openUnitDockBar(existing) {
    UI.hidePopover();
    cancelReposition();
    selUnitUid = existing.uid;
    const h = D.heroes.find(x => x.id === existing.heroId);
    const st = getHeroFullStats(h.id, existing.lv);
    const cMods = CALC.getRunCardMods(playerBoard.runCards);
    const maxBLv = D.MAX_BATTLE_LV || 5;
    const isMaxBLv = existing.lv >= maxBLv;
    const bCostArr = D.BATTLE_LV_COSTS || [0, 55, 110, 185, 290];
    const baseUp = bCostArr[existing.lv] || (55 + existing.lv * 65);
    const upCost = Math.max(25, Math.round(baseUp * (h.upCostMul || 1) * (1 - (cMods.upCostDisc || 0))));
    const ok = !isMaxBLv && playerBoard.gold >= upCost;
    const reposCost = 15;
    const reposOk = playerBoard.gold >= reposCost;
    const invested = existing.investedGold || h.cost;
    const refundGold = Math.round(invested * 0.75);
    const curMode = existing.targetMode || (h.isRangedPhys ? "farthest" : "first");
    const modeIds = h.isRangedPhys ? ["farthest", "first", "strongest", "flying"] : ["first", "strongest", "shield", "flying"];
    const modeDefs = modeIds.map(id => (D.TARGET_MODES || []).find(m => m.id === id)).filter(Boolean);

    const bm = (playerBoard.unitBondMap && playerBoard.unitBondMap.get(existing.uid)) || { names: [] };
    const supUnits = playerBoard.units.filter(x => x.isSupport);
    const supPct = Math.round((playerBoard.supAuraPct != null ? playerBoard.supAuraPct : supUnits.reduce((acc, s) => acc + getHeroFullStats(s.heroId, s.lv).supAura, 0)) * 100);
    const supNames = [...new Set(supUnits.map(s => (D.heroes.find(x => x.id === s.heroId) || {}).name || "輔助"))].join("/");
    const supTagHtml = (!h.isSupport && !existing.demon && supPct > 0)
      ? [`<span class="bondChip tiger">👑${supNames}光環 +${supPct}%攻</span>`]
      : [];
    const buffDesc = existing.buffType === "drumBeat"
      ? "+30%速/+20%暴"
      : (existing.buffType === "shuSkill"
        ? "+30%攻速"
        : (existing.buffType === "huatuo"
          ? "+25%速/+25%暴傷"
          : (existing.buffType === "rally" ? "+25%速/+15%暴" : (existing.buffType === "caocao" ? "+20%速/+12%暴" : "+20%速/+10%暴"))));
    const bentoTagHtml = (!h.isSupport && (existing.buffTimer || 0) > 0)
      ? [`<span class="bondChip combo">🍱${existing.buffSource || "輔助激勵"} ${buffDesc} (${existing.buffTimer.toFixed(1)}s)</span>`]
      : [];
    const drumTierNow = getDrumTier(playerBoard, existing.c, existing.r);
    const windStackTag = ((existing.windStacks || 0) > 0) ? [`<span class="bondChip">🌪️順風×${existing.windStacks} (+${existing.windStacks * 4}%速)</span>`] : [];
    const extraTags = [
      ...supTagHtml,
      ...bentoTagHtml,
      ...(drumTierNow ? [`<span class="bondChip tiger">${drumTierNow.label}</span>`] : []),
      ...windStackTag,
      ...bm.names.map(n => `<span class="bondChip">${n}</span>`)
    ].join("");
    const statBrief = h.isSupport
      ? `光環+${Math.round(st.supAura * 100)}%攻${st.supAuraCrit > 0 ? `/+${Math.round(st.supAuraCrit * 100)}%暴` : ""}｜派兵${st.supSolCd}s`
      : `攻${st.totalAtk}｜速${st.realCd.toFixed(2)}s｜${rangeBadgeText(h)}｜暴${Math.round(st.crit * 100)}%`;
    const dmgTag = h.isSupport ? "純輔助" : (h.dmgType === "magic" ? "法術" : (h.isRangedPhys ? "遠距物理" : "近戰物理"));
    const specTxt = D.getHeroSpecialty(h);
    const callLogiCost = 25;
    const canCallLogi = playerBoard.gold >= callLogiCost && !(existing.soldier && existing.soldier.active) && ((existing.manualLogiCd || 0) <= 0);

    const cardHtml = `
      <div class="udTopRow">
        <div class="udPortraitWrap">
          <img class="udPortrait" src="${existing.demon ? (h.imgDemon || h.imgBattle) : h.imgBattle}" alt="${h.name}" onerror="this.style.display='none'">
          <div class="udMeta">
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              <b style="font-size:14.5px">${h.name} ${isMaxBLv ? "👑MAX" : "Lv." + existing.lv + "/" + maxBLv}</b>
              ${D.elemBadgeHtml(h.elem)}
              <span class="udRolePill">${h.role}・${dmgTag}</span>
            </div>
            <span class="udSubStat">${statBrief}</span>
          </div>
        </div>
        <button class="popClose" id="btnCloseUnitBar" type="button">✕</button>
      </div>
      <div class="udSpecLine">🎯 ${specTxt}${extraTags ? `<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">${extraTags}</div>` : ""}</div>
      ${!h.isSupport ? `
        <div class="udTargetRow">
          <span class="udTargetLabel">🎯索敵</span>
          ${modeDefs.map(m => `<button class="tModeBtn ${curMode === m.id ? "active" : ""}" data-tmode="${m.id}" title="${m.desc}" type="button">${m.ico}${m.label}</button>`).join("")}
        </div>
      ` : ""}
      <div class="udBtnRow udActionRow">
        ${isMaxBLv
          ? `<button class="popActBtn up" id="popUp" type="button" disabled>👑 已達滿級 Lv.${maxBLv}</button>`
          : `<button class="popActBtn up ${ok ? "canAfford" : "poor"}" data-cost="${upCost}" id="popUp" type="button">⬆️ 升Lv.${existing.lv + 1} 💰${upCost}</button>`}
        <button class="popActBtn repos ${reposOk ? "canAfford" : "poor"}" data-cost="${reposCost}" id="popRepos" type="button">🔄 移位 💰${reposCost}</button>
        ${h.isSupport
          ? `<button class="popActBtn demon ${canCallLogi ? "canAfford" : "poor"}" data-cost="${callLogiCost}" id="popCallLogi" type="button">🚩 急派 💰${callLogiCost}${(existing.manualLogiCd || 0) > 0 ? ` (${Math.ceil(existing.manualLogiCd)}s)` : ""}</button>`
          : `<button class="popActBtn demon ${!existing.demon && (existing.rage || 0) < 100 ? "poor" : "canAfford"}" id="popDemon" type="button">🩸 蓄魔 ${Math.floor(existing.rage || 0)}%</button>`}
        <button class="popActBtn sell" id="popSell" type="button">↩️ 撤退 +💰${refundGold}</button>
      </div>
    `;

    let container;
    if (isDesktopSolo()) {
      document.getElementById("unitDockBar").classList.add("hidden");
      document.getElementById("marchNormalDock").classList.remove("hidden");
      container = document.getElementById("deskRightBody");
      container.innerHTML = `<div class="deskPanelCard" style="display:flex;flex-direction:column;gap:7px">${cardHtml}</div>`;
    } else {
      document.getElementById("marchNormalDock").classList.add("hidden");
      container = document.getElementById("unitDockBar");
      container.innerHTML = cardHtml;
      container.classList.remove("hidden");
    }

    UI.onTap(container.querySelector("#btnCloseUnitBar"), clearSelection);
    container.querySelectorAll("[data-tmode]").forEach(btn => UI.onTap(btn, () => {
      existing.targetMode = btn.dataset.tmode;
      const mDef = (D.TARGET_MODES || []).find(x => x.id === existing.targetMode);
      UI.toast(`🎯 ${h.name} 改為【${mDef ? mDef.ico + mDef.label : existing.targetMode}】優先索敵！`, 2000);
      openUnitDockBar(existing);
    }));
    UI.onTap(container.querySelector("#popUp"), () => {
      if (existing.lv >= maxBLv) { UI.toast(`👑 ${h.name} 已達戰場滿級 Lv.${maxBLv}！`); return; }
      if (playerBoard.gold < upCost) { UI.toast("銅錢不足"); return; }
      playerBoard.gold -= upCost;
      existing.investedGold = (existing.investedGold || h.cost) + upCost;
      existing.lv++; AUD.playSfx("coin");
      playerBoard.vfx.push({ kind: "levelup", c2: existing.c, r2: existing.r, color: "#ffe078", life: 0.48, maxLife: 0.48 });
      UI.toast(existing.lv >= maxBLv ? `👑 ${h.name} 突破戰場滿級 MAX（傷+112%/速+32%）！` : `⬆️ ${h.name} 升至 Lv.${existing.lv}/${maxBLv}！`);
      openUnitDockBar(existing); renderHudAndDocks(true);
    });
    UI.onTap(container.querySelector("#popRepos"), () => {
      if (playerBoard.gold < reposCost) { UI.toast(`移位需要 💰${reposCost} 銅錢！`); return; }
      playerBoard.repositionUid = existing.uid;
      document.getElementById("unitDockBar").classList.add("hidden");
      document.getElementById("marchNormalDock").classList.remove("hidden");
      const rb = document.getElementById("repositionBanner");
      const rTxt = document.getElementById("repositionBannerTxt");
      if (rTxt) rTxt.textContent = `🔄 點任一高台將【${h.name}】移位或與他將互換 (💰${reposCost})`;
      if (rb) rb.classList.remove("hidden");
      UI.toast(`🔄 請點擊棋盤上的目標高台完成移位或互換！`, 2600);
    });
    const dBtn = container.querySelector("#popDemon");
    if (dBtn) UI.onTap(dBtn, () => {
      if (existing.demon) { UI.toast(`🩸 ${h.name} 魔化中（剩 ${Math.ceil(existing.demonTimer || 0)}s）`); return; }
      if ((existing.rage || 0) < 100) { UI.toast(`魔氣尚未滿 100%（目前 ${Math.floor(existing.rage || 0)}%）`); return; }
      const dur = 14 + (cMods.demonDurAdd || 0);
      existing.demon = true; existing.rage = 0; existing.demonTimer = dur; AUD.playSfx("demon");
      playerBoard.vfx.push({ kind: "demonBurst", c2: existing.c, r2: existing.r, color: "#ff2e63", life: 0.45, maxLife: 0.45 });
      UI.toast(`🩸 ${h.name} 魔化覺醒 ${dur} 秒！`);
      openUnitDockBar(existing); renderHudAndDocks(true);
    });
    const lBtn = container.querySelector("#popCallLogi");
    if (lBtn) UI.onTap(lBtn, () => {
      if (existing.soldier && existing.soldier.active) { UI.toast(`${h.soldier} 正在全線奔跑支援中！`); return; }
      if ((existing.manualLogiCd || 0) > 0) { UI.toast(`⏳ 急派冷卻中（剩 ${Math.ceil(existing.manualLogiCd)} 秒）`); return; }
      if (playerBoard.gold < callLogiCost) { UI.toast(`銅錢不足 💰${callLogiCost}`); return; }
      playerBoard.gold -= callLogiCost;
      existing.manualLogiCd = 16;
      existing.solCd = Math.max(10, Math.round(st.supSolCd / (1 + (cMods.supCdMul || 0))));
      spawnSoldier(playerBoard, existing, activeStage());
      AUD.playSfx("coin"); UI.toast(`🚩 花費 💰${callLogiCost} 急派【${h.soldier}】全線出動！`);
      openUnitDockBar(existing); renderHudAndDocks(true);
    });
    UI.onTap(container.querySelector("#popSell"), () => {
      playerBoard.gold += refundGold;
      playerBoard.units = playerBoard.units.filter(u => u.uid !== existing.uid);
      recomputeBoardSynergies(playerBoard);
      AUD.playSfx("coin");
      UI.toast(`↩️ ${h.name} 已撤退，返還 75% 總投資 💰+${refundGold}！`);
      clearSelection(); renderHudAndDocks(true);
    });
    updateSelectedUnitRageBtn(existing);
  }

  // ==================== 頭像填滿式點將卡片（含已召喚小數字圈、⚔️1/2/3、絕不被下波關閉！） ====================
  function makeElemCardBackdrop(elem) {
    if (elem === "fire") {
      return `<svg class="popElemArtSvg" viewBox="0 0 120 128" preserveAspectRatio="none" aria-hidden="true">
        <defs><radialGradient id="efG" cx="50%" cy="38%" r="55%"><stop offset="0%" stop-color="#ffd580" stop-opacity="0.34"/><stop offset="100%" stop-color="#ff4d1a" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="48" r="46" fill="url(#efG)"/>
        <path d="M10 112 Q35 66 60 76 T112 24" fill="none" stroke="#ff9a52" stroke-opacity="0.32" stroke-width="3"/>
        <path d="M8 94 Q42 42 74 56 T116 14" fill="none" stroke="#ffe08a" stroke-opacity="0.22" stroke-width="1.6"/>
        <circle cx="24" cy="28" r="2.2" fill="#ffe499" fill-opacity="0.65"/><circle cx="96" cy="42" r="2" fill="#ff9e66" fill-opacity="0.7"/>
      </svg>`;
    }
    if (elem === "ice") {
      return `<svg class="popElemArtSvg" viewBox="0 0 120 128" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="60,12 96,34 96,76 60,98 24,76 24,34" fill="none" stroke="#9ef2ff" stroke-opacity="0.26" stroke-width="1.8"/>
        <polygon points="60,24 84,39 84,71 60,86 36,71 36,39" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1.2"/>
        <path d="M60 6 L60 104 M16 55 L104 55 M28 24 L92 86 M92 24 L28 86" stroke="#80ebff" stroke-opacity="0.16" stroke-width="1.2"/>
      </svg>`;
    }
    if (elem === "wind") {
      return `<svg class="popElemArtSvg" viewBox="0 0 120 128" preserveAspectRatio="none" aria-hidden="true">
        <path d="M12 72 C32 28 88 28 108 62" fill="none" stroke="#8affcb" stroke-opacity="0.30" stroke-width="2.4"/>
        <path d="M6 90 C36 44 86 44 114 78" fill="none" stroke="#d8ffec" stroke-opacity="0.22" stroke-width="1.6"/>
        <circle cx="60" cy="54" r="36" fill="none" stroke="#6ef2b4" stroke-opacity="0.20" stroke-width="1.5" stroke-dasharray="10 6"/>
      </svg>`;
    }
    if (elem === "earth") {
      return `<svg class="popElemArtSvg" viewBox="0 0 120 128" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="60,14 102,54 60,94 18,54" fill="none" stroke="#ffd87a" stroke-opacity="0.26" stroke-width="2"/>
        <polygon points="60,26 88,54 60,82 32,54" fill="none" stroke="#ffeab3" stroke-opacity="0.18" stroke-width="1.2"/>
        <path d="M8 96 L42 64 L66 84 L96 52 L114 74" fill="none" stroke="#f2c66d" stroke-opacity="0.24" stroke-width="2"/>
      </svg>`;
    }
    if (elem === "thunder") {
      return `<svg class="popElemArtSvg" viewBox="0 0 120 128" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="60" cy="52" r="40" fill="none" stroke="#df9eff" stroke-opacity="0.24" stroke-width="1.6"/>
        <polyline points="22,12 44,44 34,48 56,88" fill="none" stroke="#e9bdff" stroke-opacity="0.36" stroke-width="2.2"/>
        <polyline points="98,16 78,46 88,50 68,86" fill="none" stroke="#ffe580" stroke-opacity="0.28" stroke-width="1.8"/>
      </svg>`;
    }
    return `<svg class="popElemArtSvg" viewBox="0 0 120 128" preserveAspectRatio="none" aria-hidden="true">
      <circle cx="60" cy="50" r="38" fill="none" stroke="#fff0a6" stroke-opacity="0.34" stroke-width="2"/>
      <circle cx="60" cy="50" r="26" fill="none" stroke="#ffe078" stroke-opacity="0.24" stroke-width="1.4" stroke-dasharray="5 5"/>
      <path d="M60 6 L60 94 M16 50 L104 50 M28 18 L92 82 M92 18 L28 82" stroke="#fff4c4" stroke-opacity="0.18" stroke-width="1.4"/>
    </svg>`;
  }

  function openCellPopover(c, r, tapY) {
    const stageEl = document.getElementById("playerCanvasStage");
    const existing = playerBoard.units.find(u => u.c === c && u.r === r);
    if (existing) {
      openUnitDockBar(existing);
      return;
    }

    selUnitUid = null;
    document.getElementById("unitDockBar").classList.add("hidden");
    document.getElementById("marchNormalDock").classList.remove("hidden");

    const cap = maxDeployCap();
    const atCap = playerBoard.units.length >= cap;
    if (atCap) {
      UI.toast(`👥 已達上陣上限 ${cap}/${cap} 席！請點擊場上武將「⬆️ 升等」或「↩️ 撤退」替換！`);
      clearSelection();
      return;
    }
    const roles = ["全部", "群攻", "碎盾", "破甲", "對空", "控場", "法師", "輔助"];
    const elems = ["全部", "fire", "ice", "wind", "earth", "thunder", "light"];
    const curFac = D.FACTIONS[save.faction] || D.FACTIONS.shu;
    const squadIds = getActiveSquadIds();
    const basePool = popShowAll
      ? D.heroes.filter(h => h.faction === curFac.id || h.faction === "neutral")
      : squadIds.map(id => D.heroes.find(h => h.id === id)).filter(Boolean);
    const filteredList = popShowAll
      ? basePool.filter(h => (popFilter === "全部" || h.role === popFilter) && (popElemFilter === "全部" || h.elem === popElemFilter))
      : basePool;
    const list = sortHeroesByRole(filteredList);
    const countMap = {};
    playerBoard.units.forEach(u => { countMap[u.heroId] = (countMap[u.heroId] || 0) + 1; });

    const html = `
      <div class="popHead">
        <span>🚩 ${curFac.name}點將 (${c},${r})・${playerBoard.units.length}/${cap}</span>
        <div style="display:flex;gap:5px;align-items:center">
          <button class="peBtn popHeadToggle ${popShowAll ? "active" : ""}" id="btnTogglePopAll" type="button">${popShowAll ? "🎴 只看精銳" : "📖 全部本國"}</button>
          <button class="popClose" id="btnPopClose" type="button">✕</button>
        </div>
      </div>
      ${popShowAll ? `
        <div class="popFilterRow">
          ${roles.map(rl => `<button class="pfBtn ${popFilter === rl ? "active" : ""}" data-pf="${rl}" type="button">${rl}</button>`).join("")}
        </div>
        <div class="popElemRow">
          ${elems.map(el => `<button class="peBtn ${popElemFilter === el ? "active" : ""}" data-pe="${el}" type="button">${el === "全部" ? "全屬" : D.ELEMENTS[el].ico + D.ELEMENTS[el].name}</button>`).join("")}
        </div>
      ` : ""}
      <div class="popHeroGrid">
        ${list.map(h => {
          const cnt = countMap[h.id] || 0;
          const ok = playerBoard.gold >= h.cost;
          const el = D.ELEMENTS[h.elem];
          const full = getHeroFullStats(h.id, 1);
          const atkStr = h.isSupport ? "輔助" : `攻${full.totalAtk}`;
          return `<button class="popHeroBtn bg-${h.elem} ${ok ? "canAfford" : "poor"} ${h.isBossHero ? "isBossHero" : ""}" data-sum="${h.id}" data-cost="${h.cost}" type="button">
            <div class="popPortraitBg">
              ${makeElemCardBackdrop(h.elem)}
              <img class="popPortraitImg" src="${h.imgBattle}" alt="${h.name}" onerror="this.style.display='none'">
            </div>
            <div class="popCardGrad"></div>
            <span class="popCornerElem">${el.ico}</span>
            <span class="popRoleTag r-${h.role}">${h.role}</span>
            ${cnt > 0 ? `<span class="popCountCircle">${cnt}</span>` : ""}
            <div class="popCardFoot">
              <div class="popCardRow1"><b>${h.name}</b><em>${rangeBadgeText(h)}</em></div>
              <div class="popCardRow2"><span class="pAtk">${atkStr}</span><span class="pCost">💰${h.cost}</span></div>
            </div>
          </button>`;
        }).join("")}
      </div>
    `;

    const bindSummonPanel = (pop) => {
      UI.onTap(pop.querySelector("#btnPopClose"), clearSelection);
      const togAll = pop.querySelector("#btnTogglePopAll");
      if (togAll) UI.onTap(togAll, () => { popShowAll = !popShowAll; openCellPopover(c, r, tapY); });
      pop.querySelectorAll("[data-pf]").forEach(b => {
        UI.onTap(b, () => { popFilter = b.dataset.pf; openCellPopover(c, r, tapY); });
      });
      pop.querySelectorAll("[data-pe]").forEach(b => {
        UI.onTap(b, () => { popElemFilter = b.dataset.pe; openCellPopover(c, r, tapY); });
      });
      pop.querySelectorAll("[data-sum]").forEach(btn => {
        UI.onTap(btn, () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sum);
          if (playerBoard.units.length >= maxDeployCap()) { UI.toast(`👥 已達上陣上限 ${maxDeployCap()} 席，請先升等或撤退！`); return; }
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost; AUD.playSfx("coin");
          const dormRage = h.isSupport ? 0 : Math.min(30, save.buildings.filter(b => b.id === "dorm").length * 10);
          const snackRage = (!h.isSupport && save.heroStartRage && save.heroStartRage[h.id]) ? save.heroStartRage[h.id] : 0;
          if (snackRage > 0) { delete save.heroStartRage[h.id]; persist(); }
          const initRage = h.isSupport ? 0 : Math.min(100, dormRage + snackRage);
          playerBoard.units.push({
            uid: Date.now() + Math.random(), heroId: h.id, c, r, lv: 1,
            investedGold: h.cost,
            targetMode: h.isRangedPhys ? "farthest" : "first",
            isSupport: !!h.isSupport, demon: false, rage: initRage, demonTimer: 0,
            hp: 320, maxHp: 320, ghostHp: 320, healFlash: 0, buffTimer: 0, frostT: 0,
            atkCount: 0, windStacks: 0, windDecayT: 0,
            cdTimer: 0.15, solCd: h.isSupport ? 10 : (playerBoard.barracksVow ? 9 : 14), atkAnim: 0, atkDirX: 0, atkDirY: 0,
            facingLeft: false, spawnAnim: 1.0, dmgDealt: 0, soldier: null
          });
          recomputeBoardSynergies(playerBoard);
          const dTier = getDrumTier(playerBoard, c, r);
          if (dTier && dTier.tier === "center") {
            AUD.playSfx("war_drum");
            UI.toast(`🥁 【${h.fullName}】登上戰鼓祭壇！成為擂鼓主將（+35%攻 / +45%速 / +50%魔氣）！`, 3400);
          } else if (snackRage > 0) {
            UI.toast(`🔥 ${h.fullName} 帶著爆幹勁出征（開局魔氣 ${initRage}%）！`);
          } else {
            UI.toast(`部署 ${h.fullName}${dTier ? "（🥁吃滿鄰鼓光環！）" : ""}${initRage > 0 ? `（🛏️宿舍開局魔氣 ${initRage}%）` : ""}！`);
          }
          clearSelection(); renderHudAndDocks(true);
        });
      });
    };

    if (isDesktopSolo()) {
      UI.hidePopover();
      const dRight = document.getElementById("deskRightBody");
      dRight.innerHTML = `<div class="deskPanelCard">${html}</div>`;
      bindSummonPanel(dRight);
    } else {
      UI.showPopoverSmart(stageEl, tapY, html, bindSummonPanel);
    }
  }

  // ==================== 20 波戰鬥引擎（7職業×5元素固有、戰鼓祭壇、魔王蓄力預警、物魔雙防、群體羈絆、全程後勤與外送員） ====================
  function launchNextWave(fromRemote, forcedWave) {
    const st = activeStage();
    const isRemote = fromRemote === true;
    if (playerBoard.paused) toggleBattlePause(false);
    if (isRemote && Number.isInteger(forcedWave) && forcedWave > playerBoard.wave && forcedWave <= 20) {
      const wDefSync = st.waves[forcedWave - 1];
      playerBoard.wave = forcedWave;
      playerBoard.curWaveDef = wDefSync;
      const syncQ = Array.isArray(wDefSync.spawnQueue) ? [...wDefSync.spawnQueue] : [];
      playerBoard.spawnQueue = (playerBoard.running && Array.isArray(playerBoard.spawnQueue)) ? playerBoard.spawnQueue.concat(syncQ) : syncQ;
      playerBoard.spawnLeft = (playerBoard.running ? playerBoard.spawnLeft : 0) + wDefSync.count;
      playerBoard.spawnTimer = 0.25;
      playerBoard.running = true;
      playerBoard.autoNextTimer = 0;
      UI.toast(`⚔️ 與隊友同步進入第 ${forcedWave} 波！`, 2600);
      renderHudAndDocks(true);
      return;
    }
    if (playerBoard.running || playerBoard.wave >= 20) return;
    playerBoard.wave++;
    const wDef = st.waves[playerBoard.wave - 1];
    playerBoard.curWaveDef = wDef;
    playerBoard.spawnQueue = Array.isArray(wDef.spawnQueue) ? [...wDef.spawnQueue] : [];
    playerBoard.spawnLeft = wDef.count;
    playerBoard.spawnTimer = 0.35;
    playerBoard.running = true;
    playerBoard.autoNextTimer = 0;

    // v0.7.0~v0.8.0：開波戰鼓聲 ＋ W15/W20 無縫淡接魔王決戰配樂 ＋ W20 魔王駕臨緋紅捲軸！
    if (playerBoard.wave === 20 || wDef.isBoss) {
      AUD.playBgm("boss");
      AUD.playSfx("boss_gong");
      triggerShake(playerBoard, 8, 0.45);
      showCutinBanner(`👹 魔王駕臨・${st.bossName || "章節大王"}`, st.bossSkill ? `⚠️ 提防絕技【${st.bossSkill.ico}${st.bossSkill.name}】` : "最終決戰波！全力守住犬村！", st.bossImg || "assets/enemies/enemy_boss_bull.png", "boss");
    } else if (playerBoard.wave === 15) {
      AUD.playBgm("boss");
      AUD.playSfx("wave_drum");
    } else {
      AUD.playSfx("wave_drum");
    }

    // 若玩家在烤坊預訂了動態剋屬便當，第 5 波起或一旦漏怪自動由 🛵柴犬外送員飆車送達！
    if (save.bentoPendingPct > 0 && !playerBoard.bentoDelivered && (playerBoard.wave >= 4 || playerBoard.hp < 20)) {
      playerBoard.bentoDelivered = true;
      const weakEl = detectWeakestElement(playerBoard);
      const pct = save.bentoPendingPct;
      dispatchDeliveryShiba(playerBoard, st, `🍱剋${D.ELEMENTS[weakEl].ico}`, () => {
        playerBoard.activeBentoElem = weakEl;
        playerBoard.activeBentoPct = pct;
        save.bentoPendingPct = 0; persist();
        AUD.playSfx("coin");
        UI.toast(`🛵 柴犬外送抵達！偵測你最怕【${D.ELEMENTS[weakEl].ico}${D.ELEMENTS[weakEl].name}】，送上剋制便當 +${Math.round(pct * 100)}% 傷！`);
        renderHudAndDocks(true);
      });
    }

    if (battleMode !== "solo") {
      if (NET && NET.isOnline()) {
        if (!fromRemote) NET.send({ type: "wave_start", wave: playerBoard.wave });
        sendBoardSnapshot();
      } else {
        partnerBoard.wave = playerBoard.wave;
        partnerBoard.curWaveDef = wDef;
        partnerBoard.spawnQueue = Array.isArray(wDef.spawnQueue) ? [...wDef.spawnQueue] : [];
        partnerBoard.spawnLeft = wDef.count;
        partnerBoard.spawnTimer = 0.4;
        partnerBoard.running = true;
        aiExpandPartnerBoard(st);
      }
    }
    // 關鍵修正：不再呼叫 closePopover()，讓玩家開著招將面板等收錢時絕不會被下一波關掉！
    renderHudAndDocks(true);
  }

  function aiExpandPartnerBoard(st) {
    const pathSet = new Set(st.path.map(([c, r]) => `${c},${r}`));
    const pool = ["guanyu", "zhaoyun", "zhouyu", "machao", "zhuge", "huangzhong", "liubei"];
    while (partnerBoard.gold >= 60 && partnerBoard.units.length < 10) {
      const hid = pool[partnerBoard.units.length % pool.length];
      const h = D.heroes.find(x => x.id === hid);
      if (!h || partnerBoard.gold < h.cost) break;
      let chosen = null;
      for (let r = 1; r < st.rows - 1 && !chosen; r++) for (let c = 1; c < st.cols - 1 && !chosen; c++) {
        if (!pathSet.has(`${c},${r}`) && !isDrumTile(partnerBoard, c, r) && !partnerBoard.units.some(u => u.c === c && u.r === r)) chosen = { c, r };
      }
      if (!chosen) break;
      partnerBoard.gold -= h.cost;
      partnerBoard.units.push({ uid: Math.random(), heroId: h.id, c: chosen.c, r: chosen.r, lv: 1, isSupport: !!h.isSupport, demon: false, rage: 0, demonTimer: 0, hp: 320, maxHp: 320, ghostHp: 320, healFlash: 0, buffTimer: 0, cdTimer: 0.2, solCd: 6, atkAnim: 0, soldier: null });
    }
    recomputeBoardSynergies(partnerBoard);
  }

  function spawnSoldier(board, u, stage) {
    if (!u.isSupport && !hasBarracks()) return;
    const h = D.heroes.find(x => x.id === u.heroId);
    const st = getHeroFullStats(u.heroId, u.lv);
    const rMods = CALC.getRunCardMods(board.runCards);
    const drillBonus = (getLifeSkillInfo("drill").lv - 1) * 2;
    // v0.8.0 修復犬兵出兵位置：所有犬兵（後勤與戰鬥犬兵）皆從犬村大門／武將身旁出發，逆向迎擊往敵門推進！
    let startIdx = stage.path.length - 1;
    if (!u.isSupport) {
      let bestI = stage.path.length - 2, bestD = 999;
      for (let i = 2; i < stage.path.length - 1; i++) {
        const [pc, pr] = stage.path[i];
        const d = Math.hypot(pc - u.c, pr - u.r);
        if (d < bestD) { bestD = d; bestI = i; }
      }
      startIdx = Math.min(stage.path.length - 1, Math.max(2, bestI));
    }
    u.soldier = {
      active: true, kind: h.soldier, pathIdx: startIdx,
      life: u.isSupport ? 999 : (14 + st.solLife + drillBonus + (rMods.solLifeAdd || 0)),
      returning: false, blockId: null, blockIds: [], actCd: 0.35, actAnim: 0
    };
  }

  function stepBoard(board, stage, dt, isPlayer) {
    if (board.shakeT > 0) board.shakeT = Math.max(0, board.shakeT - dt);
    if (board.drumFlashT > 0) board.drumFlashT = Math.max(0, board.drumFlashT - dt);
    if (isPlayer && board.paused) return;
    if (board.hitStopT > 0) {
      board.hitStopT = Math.max(0, board.hitStopT - dt);
      return;
    }
    if (board.running) board.battleElapsed = (board.battleElapsed || 0) + dt;
    if (board.factionSkillCd > 0) board.factionSkillCd = Math.max(0, board.factionSkillCd - dt);
    const rModsEarly = isPlayer ? CALC.getRunCardMods(board.runCards) : CALC.getRunCardMods([]);
    if (isPlayer && board.running && (board.drumTiles || []).length && (board.drumCharge || 0) < 100) {
      const hasDrummer = board.units.some(u => isDrumTile(board, u.c, u.r));
      const rate = 6.2 * (hasDrummer ? 1.25 : 1.0) * (1 + (rModsEarly.drumChargeMul || 0));
      board.drumCharge = Math.min(100, (board.drumCharge || 0) + rate * dt);
    }

    const isCoopGuest = battleMode === "coop" && NET && NET.isOnline() && !NET.getState().isHost;
    if (isPlayer && !isCoopGuest && !board.running && !board.pendingCardPick && save.autoWave && board.wave > 0 && board.wave < 20 && board.hp > 0) {
      board.autoNextTimer += dt;
      if (board.autoNextTimer >= 1.8) { launchNextWave(false); return; }
    }

    if (board.running && board.spawnLeft > 0 && board.curWaveDef) {
      const wd = board.curWaveDef;
      board.spawnTimer -= dt;
      if (board.spawnTimer <= 0) {
        board.spawnTimer = wd.spawnGap;
        const dMul = isPlayer ? activeDifficulty().mul : 1.0;
        // v0.8.0 混編大軍陣出兵：依序自 spawnQueue 取出各兵種原型（鼠海/盾龜/鐵甲豬/魔抗貓/飛鴉/精銳/魔王）
        const nextKind = (board.spawnQueue && board.spawnQueue.length) ? board.spawnQueue.shift() : null;
        const comp = (nextKind && Array.isArray(wd.composition)) ? wd.composition.find(x => x.kind === nextKind) : null;
        let eHp, eSh, eArmor, eMdef, eSpeed, eFlying, eIsBoss, eIsElite, eGold;
        if (comp) {
          eHp = Math.max(60, Math.round(comp.hp * dMul));
          eSh = Math.round((comp.shield || 0) * dMul);
          eArmor = comp.armor || 0;
          eMdef = comp.mdef || 0;
          eSpeed = Number(((wd.speed || 0.68) * (comp.speedMul || 1)).toFixed(3));
          eFlying = !!comp.flying;
          eIsBoss = !!comp.isBoss;
          eIsElite = !!comp.isElite;
          eGold = comp.gold || wd.goldPerKill || 3;
        } else {
          const isTrueBossUnit = wd.isBoss && board.spawnLeft === wd.count;
          const baseUnitHp = wd.isBoss ? (isTrueBossUnit ? wd.hp : (wd.escortHp || Math.round(wd.hp * 0.28))) : wd.hp;
          eHp = Math.round(baseUnitHp * dMul);
          eSh = Math.round((isTrueBossUnit ? (wd.shield || 0) : (wd.isBoss ? Math.round((wd.shield || 0) * 0.35) : (wd.shield || 0))) * dMul);
          eArmor = wd.armor || 0;
          eMdef = wd.mdef || 0;
          eSpeed = isTrueBossUnit ? wd.speed : (wd.isBoss ? 0.66 : wd.speed);
          eFlying = !!wd.flying;
          eIsBoss = isTrueBossUnit;
          eIsElite = wd.isElite || (wd.isBoss && !isTrueBossUnit);
          eGold = isTrueBossUnit ? wd.goldPerKill : (wd.isBoss ? 6 : wd.goldPerKill);
        }
        board.enemies.push({
          id: Math.random(), kind: nextKind || (eIsBoss ? "boss" : "rat"), pathIdx: 0, hp: eHp, maxHp: eHp, ghostHp: eHp,
          shield: eSh, maxShield: eSh, armor: eArmor, mdef: eMdef, elem: wd.elem,
          speed: eSpeed, flying: eFlying, isBoss: eIsBoss, isElite: eIsElite,
          stealthed: false, stealthTimer: 0,
          goldVal: eGold, isPvpSent: false, hitFlash: 0, hitShake: 0, shieldHit: 0,
          stun: 0, stunVulnExtra: 0, slowT: 0, vulnT: 0, shredT: 0,
          burnT: 0, burnDps: 0, burnAcc: 0, burnStacks: 0, burnSrc: null, burnExplode: false,
          frostStacks: 0, frostT: 0, rockShredT: 0, rockShredVal: 0, hawkVulnT: 0,
          telegraphT: 0, pendingBossSkill: null, lastHitHeroId: null
        });
        board.spawnLeft--;
      }
    }

    // 🛵 外送員飆車推進
    for (let i = board.deliveries.length - 1; i >= 0; i--) {
      const d = board.deliveries[i];
      d.pathIdx -= dt * 3.8;
      if (!d.delivered && d.pathIdx <= d.targetIdx) {
        d.delivered = true;
        if (typeof d.onArrive === "function") d.onArrive();
      }
      if (d.pathIdx <= 0) board.deliveries.splice(i, 1);
    }

    // 香油緩速帶衰減
    for (let i = board.oilPuddles.length - 1; i >= 0; i--) {
      board.oilPuddles[i].life -= dt;
      if (board.oilPuddles[i].life <= 0) board.oilPuddles.splice(i, 1);
    }

    const rMods = isPlayer ? CALC.getRunCardMods(board.runCards) : CALC.getRunCardMods([]);
    const distinctElems = new Set(board.units.filter(u => !u.isSupport).map(u => {
      const hh = D.heroes.find(x => x.id === u.heroId); return hh && hh.elem !== "light" ? hh.elem : null;
    }).filter(Boolean)).size;
    const synMul = distinctElems >= 5 ? 1.20 : (distinctElems >= 3 ? 1.10 : 1.0);
    const synElemExtra = distinctElems >= 5 ? 0.10 : 0;
    const allySupBonus = (isPlayer && battleMode === "coop" && partnerBoard && partnerBoard.units) ? Math.min(0.12, partnerBoard.units.filter(u => u.isSupport).length * 0.06) : 0;
    let supAuraSum = allySupBonus;
    let supCritSum = 0;
    for (const s of board.units) {
      if (!s.isSupport) continue;
      if (isPlayer) {
        const sst = getHeroFullStats(s.heroId, s.lv);
        supAuraSum += sst.supAura + (rMods.supAuraAdd || 0);
        supCritSum += sst.supAuraCrit;
      } else {
        supAuraSum += 0.12 + ((s.lv || 1) - 1) * 0.04;
      }
    }
    const supportAura = 1 + Math.min(1.45, supAuraSum);
    const supportCritAura = Math.min(0.35, supCritSum);
    board.supAuraPct = supportAura - 1;

    for (const u of board.units) {
      u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
      if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
      if (u.buffTimer > 0) u.buffTimer = Math.max(0, u.buffTimer - dt);
      if (u.frostT > 0) u.frostT = Math.max(0, u.frostT - dt);
      if (u.manualLogiCd > 0) u.manualLogiCd = Math.max(0, u.manualLogiCd - dt);
      if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt * 3.4);
      if (u.spawnAnim > 0) u.spawnAnim = Math.max(0, u.spawnAnim - dt * 3.8);
      if (u.demon) {
        u.demonTimer = Math.max(0, (u.demonTimer || 0) - dt);
        if (u.demonTimer <= 0) { u.demon = false; u.rage = rMods.demonRefund || 0; }
      }

      // 小兵與全程後勤犬（v0.8.0 修復：戰鬥犬兵與後勤犬全面逆向往敵門迎敵，收隊才退回犬村！）
      if (!u.soldier || !u.soldier.active) {
        if (board.running && (u.isSupport || (isPlayer && hasBarracks()))) {
          u.solCd -= dt;
          if (u.solCd <= 0) {
            const activeLogi = board.units.filter(x => x.isSupport && x.soldier && x.soldier.active).length;
            const activeCombat = board.units.filter(x => !x.isSupport && x.soldier && x.soldier.active).length;
            const canSpawnNow = u.isSupport ? (activeLogi < 1) : (activeCombat < 2);
            if (canSpawnNow) {
              spawnSoldier(board, u, stage);
              const baseSupCd = isPlayer ? getHeroFullStats(u.heroId, u.lv).supSolCd : 36;
              const barB = isPlayer ? save.buildings.find(x => x.id === "barracks") : null;
              const barLv = barB ? (barB.lv || 1) : 1;
              const barCdMul = barLv >= 3 ? 0.75 : (barLv >= 2 ? 0.85 : 1.0);
              u.solCd = u.isSupport ? Math.max(10, Math.round(baseSupCd / (1 + (rMods.supCdMul || 0)))) : Math.round((board.barracksVow ? 28 : 40) * barCdMul);
            } else {
              u.solCd = 1.5;
            }
          }
        }
      } else {
        const s = u.soldier;
        if (s.actAnim > 0) s.actAnim = Math.max(0, s.actAnim - dt * 3);
        s.actCd -= dt;
        const [sc, sr] = stage.path[Math.max(0, Math.min(stage.path.length - 1, Math.floor(s.pathIdx)))];

        if (u.isSupport) {
          // 後勤兵從犬村大門一路快跑到敵門，沿途觸發 Buff＋抵達發動專屬天賦回血／發錢／充魔！
          const supSt = isPlayer ? getHeroFullStats(u.heroId, u.lv) : { supSolSpd: 2.15, supBuffDur: 6.0, logiHealBonus: 0, logiGoldAdd: 0, logiRageAdd: 0 };
          s.pathIdx -= dt * (supSt.supSolSpd || 2.15);
          if (s.actCd <= 0) {
            s.actCd = 1.65; s.actAnim = 1;
            recordHeroDmg(board, u.heroId, 0, false, true);
            const lvScale = 1 + (u.lv - 1) * 0.22;
            const bDur = supSt.supBuffDur || 6.0;
            if (u.heroId === "liubei") {
              const nearAllies = board.units.filter(a => !a.isSupport && Math.hypot(a.c - sc, a.r - sr) <= 3.2);
              const tgt = nearAllies[0] || board.units.find(a => !a.isSupport);
              if (tgt) {
                tgt.rage = Math.min(100, (tgt.rage || 0) + Math.round(18 * lvScale));
                tgt.buffTimer = Math.max(tgt.buffTimer || 0, bDur); tgt.buffType = "liubei"; tgt.buffSource = "劉備便當"; tgt.healFlash = 0.35;
                board.vfx.push({ kind: "toss", c1: sc, r1: sr, c2: tgt.c, r2: tgt.r, ico: "🍱", life: 0.42, maxLife: 0.42 });
                board.fxTexts.push({ cx: tgt.c, cy: tgt.r, ox: 0, oy: -18, text: "🍱+魔速", color: "#68ffb4", big: false, isCrit: false, life: 0.65 });
              }
            } else if (u.heroId === "huatuo") {
              board.units.forEach(a => {
                if (!a.isSupport && Math.hypot(a.c - sc, a.r - sr) <= 3.2) {
                  a.buffTimer = Math.max(a.buffTimer || 0, bDur); a.buffType = "huatuo"; a.buffSource = "華佗青囊"; a.healFlash = 0.35;
                }
              });
              board.enemies.forEach(e => {
                if (e.stealthed && Math.abs(e.pathIdx - s.pathIdx) <= 2.6) { e.stealthed = false; e.stealthTimer = 0; }
              });
              board.vfx.push({ kind: "earth", c2: sc, r2: sr, color: "#5effad", life: 0.30, maxLife: 0.30 });
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -16, text: "💊青囊暴傷!", color: "#7affc8", big: false, isCrit: false, life: 0.65 });
            } else if (u.heroId === "caocao") {
              board.units.forEach(a => { if (!a.isSupport && Math.hypot(a.c - sc, a.r - sr) <= 3.2) { a.buffTimer = Math.max(a.buffTimer || 0, bDur); a.buffType = "caocao"; a.buffSource = "曹操督戰"; } });
              board.enemies.forEach(e => { if (Math.abs(e.pathIdx - s.pathIdx) <= 2.4) e.vulnT = 4.0; });
              board.vfx.push({ kind: "earth", c2: sc, r2: sr, color: "#7ba7ff", life: 0.28, maxLife: 0.28 });
            } else if (u.heroId === "sunquan") {
              const gain = Math.round(3 * (1 + (u.lv - 1) * 0.14));
              board.gold += gain;
              board.oilPuddles.push({ pathIdx: s.pathIdx, life: 6.5 });
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -16, text: `+💰${gain}`, color: "#ffe078", big: false, isCrit: false, life: 0.65 });
            }
          }
          if (s.pathIdx <= 0) {
            const maxHpNow = (battleMode === "coop" && NET && NET.isOnline()) ? 30 : (board.maxHp || 20);
            const healBase = (u.heroId === "liubei" || u.heroId === "huatuo") ? 1 : 0;
            const totalHeal = healBase + (supSt.logiHealBonus || 0);
            if (totalHeal > 0 && board.hp < maxHpNow) {
              board.hp = Math.min(maxHpNow, board.hp + totalHeal);
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -18, text: `❤️+${totalHeal}犬村`, color: "#5effad", big: true, isCrit: false, life: 0.95 });
              if (isPlayer && battleMode === "coop" && NET && NET.isOnline()) {
                partnerBoard.hp = board.hp;
                NET.send({ type: "coop_heal", amt: totalHeal });
              }
            } else if (u.heroId === "huatuo") {
              board.units.forEach(a => { if (!a.isSupport && !a.demon) a.rage = Math.min(100, (a.rage || 0) + 22); });
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -18, text: "💊全軍+22魔!", color: "#78ffd6", big: true, isCrit: false, life: 0.95 });
            }
            if ((supSt.logiGoldAdd || 0) > 0) {
              board.gold += supSt.logiGoldAdd;
              board.fxTexts.push({ cx: sc, cy: sr, ox: 12, oy: -26, text: `💰+${supSt.logiGoldAdd}`, color: "#ffe67a", big: true, isCrit: false, life: 1.0 });
            }
            if ((supSt.logiRageAdd || 0) > 0) {
              board.units.forEach(a => { if (!a.isSupport && !a.demon) a.rage = Math.min(100, (a.rage || 0) + supSt.logiRageAdd); });
              board.fxTexts.push({ cx: sc, cy: sr, ox: -10, oy: -28, text: `🔥全軍+${supSt.logiRageAdd}魔`, color: "#ff9b78", big: true, isCrit: false, life: 1.0 });
            }
            s.active = false;
          }
        } else {
          // v0.8.0 修復：戰鬥犬兵（重盾犬/長槍犬/弓箭犬）主動往敵門（pathIdx 減小方向）迎擊敵軍！
          s.life -= dt;
          if (s.life <= 0) s.returning = true;
          if (!s.returning) {
            const nearE = board.enemies.find(e => e.hp > 0 && Math.abs(e.pathIdx - s.pathIdx) <= (s.kind === "弓箭犬" ? 2.8 : 0.95));
            const vowMul = board.barracksVow ? 2 : 1;
            if (nearE && s.actCd <= 0) {
              s.actCd = 1.05; s.actAnim = 1;
              const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(nearE.pathIdx))];
              const barObjS = isPlayer ? save.buildings.find(x => x.id === "barracks") : null;
              const barDmgMul = barObjS && (barObjS.lv || 1) >= 2 ? (barObjS.lv >= 3 ? 1.45 : 1.22) : 1.0;
              const solOffDmg = Math.round((24 + (board.wave || 1) * 4) * vowMul * barDmgMul);
              const solShdDmg = Math.round((16 + (board.wave || 1) * 3) * vowMul * barDmgMul);
              if (s.kind === "弓箭犬") {
                nearE.hp -= solOffDmg; nearE.lastHitHeroId = u.heroId;
                board.vfx.push({ kind: "arrow", c1: sc, r1: sr, c2: ec, r2: er, color: "#80ffbd", life: 0.2, maxLife: 0.2 });
              } else if (s.kind === "長槍犬") {
                nearE.vulnT = 3.5; nearE.hp -= solOffDmg; nearE.lastHitHeroId = u.heroId;
                board.vfx.push({ kind: "slash", c1: sc, r1: sr, c2: ec, r2: er, color: "#7cc8ff", life: 0.2, maxLife: 0.2 });
              } else {
                nearE.hp -= solShdDmg; nearE.lastHitHeroId = u.heroId;
                board.vfx.push({ kind: "earth", c2: sc, r2: sr, color: "#6ec8ff", life: 0.22, maxLife: 0.22 });
              }
            }
            const hasBlocking = (s.blockIds && s.blockIds.length > 0) || !!s.blockId;
            if (!hasBlocking) {
              // 主動逆向往敵門（index 0）迎敵；若前方已有更靠近犬村的敵人則回頭攔截！
              const aheadEnemy = board.enemies.find(e => e.hp > 0 && !e.flying && e.pathIdx > s.pathIdx + 0.65);
              if (aheadEnemy && s.kind !== "弓箭犬") {
                s.pathIdx = Math.min(stage.path.length - 1.5, s.pathIdx + dt * 1.35);
              } else if (!nearE || s.kind === "重盾犬") {
                s.pathIdx = Math.max(1.0, s.pathIdx - dt * 1.15);
              }
            }
          } else {
            // 下班撤回犬村大門（pathIdx 增大方向）
            s.pathIdx = Math.min(stage.path.length - 1, s.pathIdx + dt * 2.9);
            if (s.pathIdx >= stage.path.length - 1) s.active = false;
          }
        }
      }

      if (u.isSupport) continue;
      if ((u.windDecayT || 0) > 0) {
        u.windDecayT = Math.max(0, u.windDecayT - dt);
        if (u.windDecayT <= 0) u.windStacks = 0;
      }
      u.cdTimer -= dt;
      if (u.cdTimer <= 0 && board.enemies.length) {
        const h = D.heroes.find(x => x.id === u.heroId);
        const st = isPlayer ? getHeroFullStats(u.heroId, u.lv) : { totalAtk: Math.round(h.atk * (1 + (Math.min(D.MAX_BATTLE_LV || 5, u.lv) - 1) * 0.28)), realCd: h.cd, crit: h.crit, critDmg: h.critDmg, elemBonus: 0, shieldBonus: 0, bossBonus: 0, demonDmg: 0, targets: h.targets };
        const bm = (board.unitBondMap && board.unitBondMap.get(u.uid)) || { dmg: 0, spd: 0, crit: 0, mpen: 0, goldBonus: 0, rageAdd: 0 };
        const drumTier = getDrumTier(board, u.c, u.r);
        const onDrum = !!drumTier;
        const activeBuffSpd = u.buffTimer > 0 ? ((u.buffType === "shuSkill" || u.buffType === "drumBeat") ? 0.30 : ((u.buffType === "huatuo" || u.buffType === "rally") ? 0.25 : 0.20)) : 0;
        const activeBuffCrit = u.buffTimer > 0 ? (u.buffType === "drumBeat" ? 0.20 : (u.buffType === "rally" ? 0.15 : (u.buffType === "caocao" ? 0.12 : (u.buffType === "huatuo" ? 0.05 : (u.buffType === "shuSkill" ? 0.05 : 0.10))))) : 0;
        const activeBuffCritDmg = (u.buffTimer > 0 && u.buffType === "huatuo") ? 0.25 : 0;
        const groomSpd = (isPlayer && board.wave <= (board.groomSpdWaves || 0)) ? 0.12 : 0;
        const frostPenalty = (u.frostT || 0) > 0 ? -0.35 : 0;
        const mageBoost = (h.role === "法師" || h.dmgType === "magic") ? 1.50 : 1.0;
        const windMaxCap = 5 + (st.windCapAdd || 0);
        const windSpdBonus = h.elem === "wind" ? Math.min(windMaxCap * 0.04 * mageBoost, (u.windStacks || 0) * 0.04 * mageBoost) : 0;
        const buffSpd = Math.max(-0.35, activeBuffSpd + (drumTier ? drumTier.spd : 0) + windSpdBonus + (rMods.spdAll || 0) + groomSpd + frostPenalty);
        const drumAtkMul = drumTier ? (1 + drumTier.atk) : 1.0;
        const drumCritAdd = drumTier ? drumTier.crit : 0;
        const drumRageMul = drumTier ? drumTier.rage : 0;

        const inRng = board.enemies.filter(e => {
          const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
          const d = Math.hypot(ec - u.c, er - u.r);
          if (d > h.range + 0.35) return false;
          if (e.stealthed && h.isRangedPhys && !onDrum && !(rMods.antiStealthRanged > 0)) return false;
          return true;
        });
        if (inRng.length) {
          const riftRageAdd = (stage.riftAffixes && stage.riftAffixes.some(a => a.id === "double_rage")) ? 0.50 : 0;
          u.cdTimer = Math.max(0.22, st.realCd / Math.max(0.55, 1 + bm.spd + buffSpd)) / (u.demon ? 1.28 : 1);
          u.atkAnim = 1;
          u.atkCount = (u.atkCount || 0) + 1;
          // 🌪️ 風元素固有【順風連擊】：每次普攻疊加順風（預設5層+天賦擴容）
          if (h.elem === "wind") {
            u.windStacks = Math.min(windMaxCap, (u.windStacks || 0) + 1);
            u.windDecayT = 3.0 * mageBoost;
          }
          const baseRageGain = Math.round((10 + bm.rageAdd) * (1 + drumRageMul + (rMods.rageMul || 0) + riftRageAdd));
          if (!u.demon) u.rage = Math.min(100, (u.rage || 0) + baseRageGain);
          const cnt = Math.max(1, st.targets + (u.demon && h.role === "群攻" ? 2 : (u.demon && h.isBossHero ? 1 : 0)));
          const list = CALC.sortTargetsByMode(inRng, u, h, stage).slice(0, cnt);

          const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;
          if (list.length) {
            const [fc0, fr0] = stage.path[Math.min(stage.path.length - 1, Math.floor(list[0].pathIdx))];
            const dx0 = fc0 - u.c, dy0 = fr0 - u.r, len0 = Math.hypot(dx0, dy0) || 1;
            u.atkDirX = dx0 / len0; u.atkDirY = dy0 / len0;
            if (Math.abs(dx0) > 0.15) u.facingLeft = dx0 < 0;
            if (isPlayer) {
              if (h.isRangedPhys) AUD.playSfx("bow");
              else if (h.dmgType === "magic") AUD.playSfx(h.elem || "fire");
              else AUD.playSfx("slash");
            }
          }

          const prosCritAdd = isPlayer ? (computeVillageProsperity().tier.critAdd || 0) : 0;
          const cleaveInterval = (st.cleaveEvery3 > 0) ? 3 : 4;
          const isCleaveProc = ((h.role === "群攻" || st.cleaveEvery3 > 0) && (u.atkCount % cleaveInterval === 0));

          for (const e of list) {
            const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
            const dist = Math.hypot(ec - u.c, er - u.r);
            const distMul = h.isRangedPhys
              ? (dist <= 1.35 ? 0.72 : (dist >= h.range * 0.68 ? (1.55 + (st.snipeMulAdd || 0)) : 1.08))
              : 1.0;

            const em = D.getElemMult(h.elem, e.elem);
            if (isPlayer && em.state === "weak" && board.elemDmgStats[e.elem]) board.elemDmgStats[e.elem].weak++;

            const bentoMul = (isPlayer && board.activeBentoPct > 0 && board.activeBentoElem === e.elem) ? (1 + board.activeBentoPct) : 1;
            const elemExtra = em.state === "strong" ? (1 + st.elemBonus + synElemExtra + (rMods.elemStrongAdd || 0)) : 1;
            // v0.8.0 鮮明對空分化：對空職業 2.25×(+天賦)，法師 1.0×，其他遠距 0.90×，近戰打飛怪僅 0.35×！
            const baseFlyMul = h.role === "對空"
              ? (2.25 + (st.airDmgAdd || 0))
              : (h.dmgType === "magic" ? 1.00 : (h.isRangedPhys ? 0.90 : 0.35));
            const flyMul = e.flying ? (baseFlyMul + (rMods.airDmgAdd || 0)) : 1.0;
            const isAirWeak = e.flying && baseFlyMul < 0.50;
            const bossMul = (e.isBoss || e.isElite) ? (1 + st.bossBonus + (rMods.bossMulAdd || 0)) : 1.0;
            const critChance = Math.min(0.94, st.crit + bm.crit + drumCritAdd + (u.demon ? 0 : supportCritAura) + activeBuffCrit + (u.demon ? 0.12 : 0) + (rMods.critAll || 0) + prosCritAdd);
            const crit = Math.random() < critChance;
            if (crit && st.critDoubleRage && !u.demon) {
              u.rage = Math.min(100, (u.rage || 0) + Math.round(baseRageGain * 0.8));
            }
            const demonMul = u.demon ? (1.45 + st.demonDmg + (rMods.demonDmgAdd || 0)) : 1.0;
            const effAura = u.demon ? synMul : (supportAura * synMul);
            const inMudTgt = !e.flying && !!(stage.special && stage.special.mud && stage.special.mud.includes(`${ec},${er}`));
            // v0.8.0 控場【鎮壓易傷】：暈眩中敵軍承受全隊傷害 +28%(+天賦)！對空【鷹眼標記】：+20% 易傷！
            const stunVulnMul = (e.stun > 0) ? (1.28 + (e.stunVulnExtra || 0)) : 1.0;
            const hawkVulnMul = (e.hawkVulnT > 0) ? 1.20 : 1.0;
            const vulnMul = (e.vulnT > 0 ? 1.25 : 1.0) * (inMudTgt ? 1.18 : 1.0) * stunVulnMul * hawkVulnMul;
            const cardAtkMul = 1 + (rMods.atkPctAll || 0);
            // v0.8.0 破甲【殘血斬殺】：對生命 < 35%(+天賦) 目標傷害 +45%(+天賦)
            const canExec = (h.role === "破甲" || (st.execDmgAdd || 0) > 0);
            const execThreshold = 0.35 + (st.execPct || 0);
            const isExecute = (canExec && e.shield <= 0 && e.hp > 0 && (e.hp / Math.max(1, e.maxHp)) < execThreshold);
            const execMul = isExecute ? (1 + (h.role === "破甲" ? 0.45 : 0) + (st.execDmgAdd || 0)) : 1.0;

            const raw = st.totalAtk * cardAtkMul * drumAtkMul * effAura * (1 + bm.dmg) * bentoMul * distMul * em.mult * elemExtra * flyMul * bossMul * demonMul * vulnMul * execMul * (crit ? (st.critDmg + activeBuffCritDmg + (rMods.critDmgAll || 0)) : 1);

            // 對空職業【鷹眼標記】：普攻標記目標 3.5 秒 +20% 易傷
            if (h.role === "對空") e.hawkVulnT = Math.max(e.hawkVulnT || 0, 3.5);

            // 🪨 岩元素固有【震甲破防】：3s 削弱 12%(+天賦) 雙防（法師強化 +50%）
            if (h.elem === "earth") {
              e.rockShredT = Math.max(e.rockShredT || 0, 3.0 * mageBoost);
              e.rockShredVal = Math.max(e.rockShredVal || 0, Math.min(0.45, (0.12 + (st.rockShredAdd || 0)) * (mageBoost > 1 ? 1.50 : 1.0)));
            }
            // ❄️ 冰元素固有【寒霜碎冰】：2.5s -18% 緩速，疊滿 4 層（天賦降為 3 層）觸發【碎冰爆裂】真傷！
            if (h.elem === "ice") {
              e.slowT = Math.max(e.slowT || 0, 2.5 * mageBoost);
              e.slowVal = Math.max(e.slowVal || 0, Math.min(0.36, 0.18 * (mageBoost > 1 ? 1.30 : 1.0)));
              e.frostT = 4.2 * mageBoost;
              e.frostStacks = (e.frostStacks || 0) + 1;
              const frostNeed = (st.frostNeed3 > 0) ? 3 : 4;
              if (e.frostStacks >= frostNeed) {
                e.frostStacks = 0;
                const shBurst = Math.max(20, Math.round(raw * 1.18 * (mageBoost > 1 ? 1.30 : 1.0)));
                e.hp -= shBurst; e.hitFlash = 0.18; e.lastHitHeroId = u.heroId;
                if (st.frostFreeze > 0) {
                  e.stun = Math.max(e.stun || 0, 1.1);
                  if ((st.stunVulnAdd || 0) > 0) e.stunVulnExtra = Math.max(e.stunVulnExtra || 0, st.stunVulnAdd);
                }
                u.dmgDealt = (u.dmgDealt || 0) + shBurst;
                recordHeroDmg(board, u.heroId, shBurst, false, false);
                if (isPlayer) AUD.playSfx("shatter");
                board.vfx.push({ kind: "frost_shatter", c2: ec, r2: er, color: "#78f2ff", life: 0.36, maxLife: 0.36, seed: Math.random() * 6 });
                board.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -26, text: `❄️${st.frostFreeze ? "冰封" : "碎冰"}-${shBurst}!`, color: "#7cf4ff", big: true, isCrit: false, life: 1.15 });
              }
            }
            // 🔥 火元素固有【灼燒餘燼】：3s 可疊 3(+天賦) 層灼燒 DoT；天賦解鎖敵亡火爆！
            if (h.elem === "fire") {
              const burnCap = 3 + (st.burnCapAdd || 0);
              e.burnStacks = Math.min(burnCap, (e.burnStacks || 0) + 1);
              e.burnT = Math.max(e.burnT || 0, 3.2 * mageBoost);
              const burnPerSec = Math.max(15, raw * 0.11 * e.burnStacks * (mageBoost > 1 ? 1.45 : 1.0));
              e.burnDps = Math.max(e.burnDps || 0, burnPerSec);
              e.burnSrc = u.heroId;
              if (st.burnExplode > 0) e.burnExplode = true;
            }
            // ⚡ 雷元素固有【連鎖感電】：28% 機率彈跳電擊周圍 1(+天賦) 敵 ＋ 回 +2 魔氣
            if (h.elem === "thunder" && Math.random() < (mageBoost > 1 ? 0.42 : 0.28)) {
              if (!u.demon) u.rage = Math.min(100, (u.rage || 0) + 2);
              const chainMax = 1 + (st.chainAdd || 0);
              const chainTgts = board.enemies.filter(oe => oe !== e && oe.hp > 0 && Math.abs(oe.pathIdx - e.pathIdx) <= 2.6).slice(0, chainMax);
              let prevC = ec, prevR = er;
              for (const chainTgt of chainTgts) {
                const [cc2, cr2] = stage.path[Math.min(stage.path.length - 1, Math.floor(chainTgt.pathIdx))];
                const chainDmg = Math.max(1, Math.round(raw * (mageBoost > 1 ? 0.65 : 0.48)));
                if (chainTgt.shield > 0) {
                  const chShMul = h.role === "碎盾" ? 1.8 : 0.20;
                  chainTgt.shield = Math.max(0, chainTgt.shield - Math.max(1, Math.round(chainDmg * chShMul)));
                } else {
                  chainTgt.hp -= chainDmg; chainTgt.hitFlash = 0.12; chainTgt.lastHitHeroId = u.heroId;
                  u.dmgDealt = (u.dmgDealt || 0) + chainDmg;
                  recordHeroDmg(board, u.heroId, chainDmg, false, false);
                }
                board.vfx.push({ kind: "lightning", c1: prevC, r1: prevR, c2: cc2, r2: cr2, color: "#d498ff", life: 0.22, maxLife: 0.22, seed: Math.random() * 10 });
                board.fxTexts.push({ cx: cc2, cy: cr2, ox: 0, oy: -18, text: `⚡-${chainDmg}`, color: "#dc9eff", big: false, isCrit: false, life: 0.75 });
                prevC = cc2; prevR = cr2;
              }
            }

            let vKind = "melee_slash";
            if (h.isRangedPhys) {
              vKind = "arrow";
            } else if (h.dmgType === "magic") {
              vKind = h.elem === "thunder" ? "lightning" : (h.elem === "fire" ? "fire" : (h.elem === "ice" ? "magic_ice" : (h.elem === "wind" ? "magic_wind" : "earth")));
            } else {
              const thrustIds = ["zhaoyun","machao","zhangfei","jiangwei","zhangliao","lubu"];
              const smashIds = ["xuchu","dianwei","caoren","huanggai"];
              vKind = thrustIds.includes(h.id) ? "melee_thrust" : (smashIds.includes(h.id) ? "melee_smash" : "melee_slash");
            }
            board.vfx.push({ kind: vKind, c1: u.c, r1: u.r, c2: ec, r2: er, color: u.demon ? "#ff3b6b" : elDef.color, life: 0.24, maxLife: 0.24, seed: Math.random() * 10 });
            if (!save.powerSaver) {
              for (let sp = 0; sp < (crit ? 4 : 2); sp++) {
                board.vfx.push({ kind: "spark", c2: ec, r2: er, vx: (Math.random() - 0.5) * 1.4, vy: (Math.random() - 0.5) * 1.4, color: crit ? "#ffe66d" : elDef.color, life: 0.22, maxLife: 0.22, seed: 0 });
              }
            }

            if (e.shield > 0) {
              // v0.8.0 鮮明碎盾分化：碎盾角色 3.8×，鬼神客卿 0.45×，其餘非碎盾角色僅 0.15×（明顯刮痧提示 🛡️需碎盾！）
              const sMul = (h.role === "碎盾" ? 3.80 : (h.isBossHero ? 0.45 : 0.15)) * (1 + st.shieldBonus + (rMods.shieldMulAdd || 0));
              const sDmg = Math.max(1, Math.round(raw * sMul));
              e.shield = Math.max(0, e.shield - sDmg);
              e.shieldHit = 1.0;
              e.lastHitHeroId = u.heroId;
              u.dmgDealt = (u.dmgDealt || 0) + sDmg;
              recordHeroDmg(board, u.heroId, sDmg, false, false);
              if (e.shield <= 0) {
                if (isPlayer) AUD.playSfx("shatter");
                board.vfx.push({ kind: "shatter", c2: ec, r2: er, color: "#7ef6ff", life: 0.38, maxLife: 0.38, seed: Math.random() * 6 });
                // 💎 碎盾職業【破盾震爆】：擊碎護盾瞬間引發周圍 22%(+天賦) 真傷＋1.0s 震暈！
                if (h.role === "碎盾") {
                  triggerShake(board, 5, 0.22);
                  const boomRad = 1.85 * (1 + (st.shatterRadMul || 0));
                  const boomDmg = Math.max(50, Math.round((e.maxShield || sDmg * 2) * (0.22 + (st.shatterDmgAdd || 0))));
                  for (const oe of board.enemies) {
                    if (oe.hp <= 0) continue;
                    if (Math.abs(oe.pathIdx - e.pathIdx) <= boomRad) {
                      oe.hp -= boomDmg; oe.stun = Math.max(oe.stun || 0, 1.0); oe.hitFlash = 0.16; oe.lastHitHeroId = u.heroId;
                      if ((st.stunVulnAdd || 0) > 0) oe.stunVulnExtra = Math.max(oe.stunVulnExtra || 0, st.stunVulnAdd);
                      u.dmgDealt = (u.dmgDealt || 0) + boomDmg;
                      recordHeroDmg(board, u.heroId, boomDmg, false, false);
                    }
                  }
                  board.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -26, text: `💥破盾震爆-${boomDmg}!`, color: "#80f6ff", big: true, isCrit: true, life: 1.15 });
                } else {
                  board.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -24, text: "💎破盾!", color: "#80f6ff", big: true, isCrit: false, life: 0.7 });
                }
              } else {
                const shTxt = sMul < 0.35 ? `🛡️需碎盾-${sDmg}` : `💎-${sDmg}`;
                board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 14, oy: -16, text: shTxt, color: sMul > 1 ? "#74f2ff" : "#a8b2bc", big: sMul > 1, isCrit: false, isWeak: sMul < 1, life: 0.62 });
              }
            } else {
              const rockShred = (e.rockShredT > 0) ? (e.rockShredVal || 0.12) : 0;
              const shred = (e.shredT > 0 ? 0.28 : 0) + rockShred + (rMods.defPenAll || 0) + (st.defPen || 0);
              const defVal = h.dmgType === "magic"
                ? Math.max(0, (e.mdef || 0) - bm.mpen - shred)
                : (h.role === "破甲" ? 0 : Math.max(0, (e.armor || 0) - shred));
              const finalDmg = Math.max(1, Math.round(raw * (1 - defVal)));
              e.hp -= finalDmg;
              e.lastHitHeroId = u.heroId;
              u.dmgDealt = (u.dmgDealt || 0) + finalDmg;
              recordHeroDmg(board, u.heroId, finalDmg, false, false);
              e.hitFlash = 0.14;

              if (isExecute) {
                if (isPlayer) AUD.playSfx("execute");
                board.vfx.push({ kind: "execute_slash", c2: ec, r2: er, color: "#ff3b5c", life: 0.28, maxLife: 0.28, seed: 0 });
              }

              // 🌀 群攻職業【橫掃旋風】：每第 4 次（天賦每 3 次）對周圍 4 敵造成 70%(+天賦) 額外範圍傷害！
              if (isCleaveProc && e === list[0]) {
                if (isPlayer) AUD.playSfx("cleave");
                board.vfx.push({ kind: "cleave_arc", c2: ec, r2: er, color: elDef.color, life: 0.30, maxLife: 0.30, seed: 0 });
                const cleaveDmg = Math.max(1, Math.round(finalDmg * (0.70 + (st.cleaveDmgAdd || 0))));
                let clvCnt = 0;
                for (const oe of board.enemies) {
                  if (oe === e || oe.hp <= 0) continue;
                  if (Math.abs(oe.pathIdx - e.pathIdx) <= 1.75) {
                    if (oe.shield > 0) oe.shield = Math.max(0, oe.shield - Math.max(1, Math.round(cleaveDmg * 0.18)));
                    else {
                      oe.hp -= cleaveDmg; oe.hitFlash = 0.12; oe.lastHitHeroId = u.heroId;
                      u.dmgDealt = (u.dmgDealt || 0) + cleaveDmg;
                      recordHeroDmg(board, u.heroId, cleaveDmg, false, false);
                    }
                    clvCnt++;
                    if (clvCnt >= 4) break;
                  }
                }
                if (clvCnt > 0) {
                  board.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -28, text: `🌀橫掃×${clvCnt}!`, color: "#80ffc2", big: true, isCrit: false, life: 0.85 });
                }
              }

              if (crit || em.state === "strong" || distMul >= 1.4 || isExecute) {
                e.hitShake = 0.18;
                if (isPlayer && crit) AUD.playSfx("crit");
              }
              // ⛓️ 控場震暈＋濺射暈眩＋擊退天賦！
              const stunChance = (h.stun || 0) + (st.stunAdd || 0);
              let didStun = false;
              if (stunChance > 0 && Math.random() < stunChance) {
                didStun = true;
                e.stun = Math.max(e.stun || 0, 0.85);
                if ((st.stunVulnAdd || 0) > 0) e.stunVulnExtra = Math.max(e.stunVulnExtra || 0, st.stunVulnAdd);
                if (st.stunAoe > 0) {
                  const splashE = board.enemies.find(oe => oe !== e && oe.hp > 0 && Math.abs(oe.pathIdx - e.pathIdx) <= 1.8);
                  if (splashE) {
                    splashE.stun = Math.max(splashE.stun || 0, 0.75);
                    if ((st.stunVulnAdd || 0) > 0) splashE.stunVulnExtra = Math.max(splashE.stunVulnExtra || 0, st.stunVulnAdd);
                  }
                }
              }
              if ((st.pushBack || 0) > 0 && (crit || didStun) && !e.isBoss && !(e.chargeT > 0)) {
                e.pathIdx = Math.max(0.2, e.pathIdx - st.pushBack);
                board.fxTexts.push({ cx: ec, cy: er, ox: 12, oy: -24, text: "💨擊退!", color: "#a6f0ff", big: false, isCrit: false, life: 0.75 });
              }

              const snipeTag = (h.isRangedPhys && distMul >= 1.4) ? "🎯" : "";
              const execTag = isExecute ? "🩸斬" : "";
              const defResist = defVal >= 0.45;
              const STRONG_COLORS = { fire: "#ff5c28", ice: "#38f2ff", wind: "#36ff98", earth: "#ffd238", thunder: "#df82ff" };
              const isStrongHit = em.state === "strong" || (e.flying && h.role === "對空");
              const isWeakHit = em.state === "weak" || defResist || isAirWeak;
              const strongTag = isStrongHit ? (e.flying && h.role === "對空" ? "🦅空剋" : `${elDef.ico}剋`) : "";
              const weakLabel = isAirWeak ? "🦇高空" : (defResist ? (h.dmgType === "magic" ? "🔮魔抗" : "🛡️重甲") : "▼");
              const txtStr = crit
                ? `${execTag}${strongTag}${snipeTag}${finalDmg}!`
                : (isWeakHit ? `${weakLabel}${finalDmg}` : (isStrongHit || isExecute ? `${execTag}${strongTag}${finalDmg}` : `${snipeTag}-${finalDmg}`));
              const txtCol = isExecute
                ? "#ff5c7a"
                : (isStrongHit ? (STRONG_COLORS[h.elem] || "#ffe666") : (isWeakHit ? "#96a2ad" : (snipeTag ? "#ffd966" : "#f5f2eb")));
              board.fxTexts.push({
                cx: ec, cy: er, ox: (Math.random() - 0.5) * 20, oy: -16,
                text: txtStr, color: txtCol,
                big: isStrongHit || isExecute || u.demon || !!snipeTag,
                isStrong: isStrongHit || isExecute, isCrit: crit, isWeak: isWeakHit,
                life: (crit || isStrongHit || isExecute) ? 1.95 : 1.55
              });
            }
          }
        }
      }
    }

    for (let i = board.enemies.length - 1; i >= 0; i--) {
      const e = board.enemies[i];
      e.ghostHp += (e.hp - e.ghostHp) * Math.min(1, dt * 3.5);
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.hitShake > 0) e.hitShake -= dt;
      if (e.shieldHit > 0) e.shieldHit = Math.max(0, e.shieldHit - dt * 5);
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowVal = 0; }
      if (e.frostT > 0) { e.frostT -= dt; if (e.frostT <= 0) e.frostStacks = 0; }
      if (e.rockShredT > 0) { e.rockShredT -= dt; if (e.rockShredT <= 0) e.rockShredVal = 0; }
      if (e.hawkVulnT > 0) e.hawkVulnT -= dt;
      if (e.vulnT > 0) e.vulnT -= dt;
      if (e.shredT > 0) e.shredT -= dt;
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.burnAcc = (e.burnAcc || 0) + (e.burnDps || 30) * dt;
        if (e.burnAcc >= 1) {
          const bTick = Math.floor(e.burnAcc);
          e.burnAcc -= bTick;
          e.hp -= bTick;
          if (e.burnSrc) { e.lastHitHeroId = e.burnSrc; recordHeroDmg(board, e.burnSrc, bTick, false, false); }
        }
        if (e.burnT <= 0) { e.burnStacks = 0; e.burnDps = 0; }
      }
      if (e.chargeT > 0) e.chargeT = Math.max(0, e.chargeT - dt);
      if (e.stun > 0 && !(e.chargeT > 0)) { e.stun -= dt; if (e.stun <= 0) e.stunVulnExtra = 0; continue; }

      const [curC, curR] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
      const tileKey = `${curC},${curR}`;
      const inMud = !e.flying && !!(stage.special && stage.special.mud && stage.special.mud.includes(tileKey));
      const inBush = !e.flying && !!(stage.special && stage.special.bush && stage.special.bush.includes(tileKey));
      const wasStealthed = !!e.stealthed;
      if (inBush) {
        e.stealthTimer = 2.6;
      } else if ((e.stealthTimer || 0) > 0) {
        e.stealthTimer = Math.max(0, e.stealthTimer - dt);
      }
      if ((e.stealthTimer || 0) > 0) {
        const revealed = board.units.some(u => {
          const uh = D.heroes.find(x => x.id === u.heroId);
          if (!uh) return false;
          const distU = Math.hypot(curC - u.c, curR - u.r);
          const uDrum = !!getDrumTier(board, u.c, u.r);
          const solReveal = u.soldier && u.soldier.active && Math.abs(u.soldier.pathIdx - e.pathIdx) < 0.85;
          return solReveal || (distU <= 1.25 && !uh.isRangedPhys) || (uDrum && distU <= 2.55);
        });
        if (wasStealthed && revealed) {
          board.fxTexts.push({ cx: curC, cy: curR, ox: 0, oy: -14, text: "👁️破隱!", color: "#ffe078", big: true, isCrit: false, life: 1.1 });
          e.stealthTimer = 0;
        } else if (!wasStealthed && !revealed && inBush) {
          board.fxTexts.push({ cx: curC, cy: curR, ox: 0, oy: -12, text: "🌿潛行!", color: "#80ffb8", big: false, isCrit: false, life: 1.0 });
        }
        e.stealthed = !revealed;
      } else {
        e.stealthed = false;
      }

      const inOil = board.oilPuddles.some(op => Math.abs(op.pathIdx - e.pathIdx) < 0.75);
      let blocked = false;
      const barBlockB = isPlayer ? save.buildings.find(x => x.id === "barracks") : null;
      const barBlockAdd = (barBlockB && (barBlockB.lv || 1) >= 3) ? 1 : 0;
      const maxBlock = 1 + (rMods.shieldBlockAdd || 0) + (board.barracksVow ? 1 : 0) + barBlockAdd;
      if (!(e.chargeT > 0)) {
        for (const u of board.units) {
          const s = u.soldier;
          if (!u.isSupport && s && s.active && !s.returning && s.kind === "重盾犬" && !e.flying) {
            s.blockIds = (s.blockIds || (s.blockId ? [s.blockId] : [])).filter(bid => board.enemies.some(en => en.id === bid && en.hp > 0));
            if (Math.abs(s.pathIdx - e.pathIdx) < 0.65) {
              if (s.blockIds.includes(e.id)) { blocked = true; break; }
              if (s.blockIds.length < maxBlock) { s.blockIds.push(e.id); s.blockId = s.blockIds[0]; blocked = true; break; }
            }
          }
        }
      }

      // v0.7.0：6 大章節魔王專屬絕技（70% / 35% 血量先觸發 1.2 秒紅圈蓄力預警，讓玩家能敲戰鼓或開計策反制！）
      if (isPlayer && e.isBoss && e.hp > 0 && stage.bossSkill) {
        const hpPct = e.hp / Math.max(1, e.maxHp);
        const trig1 = !e.bossSkill1 && hpPct <= 0.70;
        const trig2 = !e.bossSkill2 && hpPct <= 0.35;
        if ((trig1 || trig2) && !e.pendingBossSkill) {
          if (trig1) e.bossSkill1 = true;
          else e.bossSkill2 = true;
          e.pendingBossSkill = stage.bossSkill;
          e.telegraphT = 1.2;
          AUD.playSfx("boss_rage");
          UI.toast(`⚠️ 魔王【${stage.bossName}】正在蓄力【${stage.bossSkill.ico}${stage.bossSkill.name}】！快敲戰鼓或開計策！`, 2600);
        }
        if (e.pendingBossSkill && e.telegraphT > 0) {
          e.telegraphT = Math.max(0, e.telegraphT - dt);
          if (e.telegraphT <= 0) {
            const sk = e.pendingBossSkill;
            e.pendingBossSkill = null;
            const infMul = activeDifficulty().bossPhase2 ? 1.30 : 1.0;
            AUD.playSfx("boss_gong");
            triggerShake(board, 7, 0.38);
            board.vfx.push({ kind: "demonBurst", c2: curC, r2: curR, color: "#ff4872", life: 0.60, maxLife: 0.60 });
            board.fxTexts.push({ cx: curC, cy: curR, ox: 0, oy: -28, text: `${sk.ico}${sk.name}!`, color: "#ff8c78", big: true, isCrit: true, life: 1.7 });
            if (sk.id === "bull_charge") {
              e.chargeT = 3.5 * infMul;
              for (const u of board.units) if (u.soldier && u.soldier.active) { u.soldier.blockId = null; u.soldier.blockIds = []; }
            } else if (sk.id === "jiao_stealth") {
              e.stealthTimer = 3.2 * infMul; e.stealthed = true;
              const addS = Math.round((e.maxShield || Math.round(e.maxHp * 0.25)) * 0.25 * infMul);
              e.shield = Math.max(e.shield || 0, addS); e.maxShield = Math.max(e.maxShield || 0, e.shield);
            } else if (sk.id === "ape_roar") {
              for (const u of board.units) {
                if (!u.isSupport && Math.hypot(u.c - curC, u.r - curR) <= 2.65) {
                  u.cdTimer = Math.max(u.cdTimer || 0, 1.8 * infMul);
                  board.fxTexts.push({ cx: u.c, cy: u.r, ox: 0, oy: -16, text: "💫震懾!", color: "#ffb878", big: false, isCrit: false, life: 1.0 });
                }
              }
              e.armor = Math.min(0.62, (e.armor || 0) + 0.10);
              e.mdef = Math.min(0.60, (e.mdef || 0) + 0.10);
            } else if (sk.id === "fox_shift") {
              const others = D.ELEM_CYCLE.filter(el => el !== e.elem);
              e.elem = others[Math.floor(Math.random() * others.length)] || "fire";
              for (let k = 0; k < 2; k++) {
                const fHp = Math.max(200, Math.round(e.maxHp * 0.20));
                board.enemies.push({
                  id: Math.random(), kind: "elite", pathIdx: Math.max(0, e.pathIdx - 0.35 * (k + 1)), hp: fHp, maxHp: fHp, ghostHp: fHp,
                  shield: 0, maxShield: 0, armor: 0.10, mdef: 0.15, elem: e.elem, speed: 0.85,
                  flying: false, isBoss: false, isElite: true, stealthed: false, stealthTimer: 0,
                  goldVal: 8, isPvpSent: false, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0, stunVulnExtra: 0, slowT: 0, vulnT: 0, shredT: 0,
                  burnT: 0, burnDps: 0, burnAcc: 0, burnStacks: 0, burnExplode: false, frostStacks: 0, frostT: 0, rockShredT: 0, rockShredVal: 0, hawkVulnT: 0, telegraphT: 0, pendingBossSkill: null
                });
              }
            } else if (sk.id === "bear_frost") {
              for (const u of board.units) {
                if (!u.isSupport && Math.hypot(u.c - curC, u.r - curR) <= 2.85) {
                  u.frostT = Math.max(u.frostT || 0, 4.5 * infMul);
                  board.fxTexts.push({ cx: u.c, cy: u.r, ox: 0, oy: -16, text: "❄️冰封-35%速", color: "#80ecff", big: false, isCrit: false, life: 1.1 });
                }
              }
              const addS = Math.round((e.maxShield || Math.round(e.maxHp * 0.30)) * 0.35 * infMul);
              e.shield = Math.max(e.shield || 0, addS); e.maxShield = Math.max(e.maxShield || 0, e.shield);
            } else if (sk.id === "dragon_cataclysm") {
              for (const u of board.units) { if (!u.isSupport && !u.demon) u.rage = Math.max(0, (u.rage || 0) - 20); }
              const addS = Math.round((e.maxShield || Math.round(e.maxHp * 0.30)) * 0.30 * infMul);
              e.shield = Math.max(e.shield || 0, addS); e.maxShield = Math.max(e.maxShield || 0, e.shield);
              for (let k = 0; k < 3; k++) {
                const gHp = Math.max(260, Math.round(e.maxHp * 0.16));
                board.enemies.push({
                  id: Math.random(), kind: "elite", pathIdx: Math.max(0, e.pathIdx - 0.3 * (k + 1)), hp: gHp, maxHp: gHp, ghostHp: gHp,
                  shield: Math.round(gHp * 0.35), maxShield: Math.round(gHp * 0.35), armor: 0.25, mdef: 0.25, elem: "thunder", speed: 0.72,
                  flying: false, isBoss: false, isElite: true, stealthed: false, stealthTimer: 0,
                  goldVal: 8, isPvpSent: false, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0, stunVulnExtra: 0, slowT: 0, vulnT: 0, shredT: 0,
                  burnT: 0, burnDps: 0, burnAcc: 0, burnStacks: 0, burnExplode: false, frostStacks: 0, frostT: 0, rockShredT: 0, rockShredVal: 0, hawkVulnT: 0, telegraphT: 0, pendingBossSkill: null
                });
              }
            }
            UI.toast(`${sk.ico} 魔王絕技【${stage.bossName}・${sk.name}】：${sk.desc}`, 3800);
          }
        }
      }

      // 煉獄魔潮專屬：魔王半血二階段狂暴（回40%魔盾＋移速+22%＋雙防+12%）！
      if (isPlayer && e.isBoss && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.5 && activeDifficulty().bossPhase2) {
        e.enraged = true;
        const addSh = Math.round((e.maxShield || Math.round(e.maxHp * 0.25)) * 0.40);
        e.shield = Math.max(e.shield || 0, addSh);
        e.maxShield = Math.max(e.maxShield || 0, e.shield);
        e.speed = Number((e.speed * 1.22).toFixed(3));
        e.armor = Math.min(0.58, (e.armor || 0) + 0.12);
        e.mdef = Math.min(0.55, (e.mdef || 0) + 0.12);
        AUD.playSfx("boss_rage");
        triggerShake(board, 8, 0.42);
        board.vfx.push({ kind: "demonBurst", c2: curC, r2: curR, color: "#ff2e63", life: 0.65, maxLife: 0.65 });
        board.fxTexts.push({ cx: curC, cy: curR, ox: 0, oy: -28, text: "💀魔王二階狂暴!", color: "#ff5c7a", big: true, isCrit: true, life: 1.8 });
        UI.toast(`💀 【${stage.bossName || "大王"}】血量低於 50%，進入二階段狂暴！再生護盾並加速衝鋒！`, 4200);
      }

      const slowPct = (e.chargeT > 0) ? 0 : Math.max(inMud ? 0.40 : 0, inOil ? 0.32 : 0, e.slowT > 0 ? (e.slowVal || 0.30) : 0);
      const spdMul = (e.chargeT > 0) ? 1.45 : Math.max(0.50, 1 - slowPct);
      if (!blocked) e.pathIdx += e.speed * spdMul * dt;
      if (e.hp <= 0) {
        const bondGoldBonus = (board.activeBonds || []).reduce((acc, b) => Math.max(acc, b.goldBonus || 0), 0);
        const teaGoldBonus = isPlayer ? Math.min(0.12, save.buildings.filter(b => b.id === "teahouse").length * 0.04) : 0;
        const diffGoldMul = isPlayer ? (activeDifficulty().goldMul || 1.0) : 1.0;
        const jgBonus = (1 + bondGoldBonus + teaGoldBonus + (rMods.goldKillMul || 0)) * diffGoldMul;
        let killGold = Math.round((e.goldVal || 3) * jgBonus);
        const [kc, kr] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
        // 🔥 灼燒屍爆天賦（龐統/周瑜/陸遜/夏侯惇/魏延/呂布）：敵亡引爆 20% 血量真傷！
        if (e.burnExplode && e.burnT > 0) {
          const exDmg = Math.max(60, Math.round(e.maxHp * 0.20));
          board.vfx.push({ kind: "fire", c1: kc, r1: kr, c2: kc, r2: kr, color: "#ff5c28", life: 0.32, maxLife: 0.32, seed: Math.random() * 6 });
          board.fxTexts.push({ cx: kc, cy: kr, ox: 0, oy: -26, text: `💥火爆-${exDmg}!`, color: "#ff8c42", big: true, isCrit: true, life: 0.9 });
          for (const oe of board.enemies) {
            if (oe !== e && oe.hp > 0 && Math.abs(oe.pathIdx - e.pathIdx) <= 1.75) {
              oe.hp -= exDmg; oe.hitFlash = 0.14;
              if (e.burnSrc) recordHeroDmg(board, e.burnSrc, exDmg, false, false);
            }
          }
        }
        // 🦅 對空職業【鷹眼賞金】：擊落飛行敵軍額外掉落 💰+5(+天賦)！ ＋ 擊殺回魔天賦！
        if (e.lastHitHeroId) {
          recordHeroDmg(board, e.lastHitHeroId, 0, true, false);
          const killerH = D.heroes.find(x => x.id === e.lastHitHeroId);
          const killerSt = isPlayer ? getHeroFullStats(e.lastHitHeroId, 1) : { airGoldAdd: 0, killRage: 0 };
          if (e.flying && killerH && killerH.role === "對空") {
            const airBounty = 5 + (killerSt.airGoldAdd || 0);
            killGold += airBounty;
            if (isPlayer) AUD.playSfx("coin");
            board.fxTexts.push({ cx: kc, cy: kr, ox: 0, oy: -24, text: `🦅賞金+${airBounty}💰`, color: "#ffe270", big: true, isCrit: false, life: 1.0 });
          }
          if ((killerSt.killRage || 0) > 0) {
            const ku = board.units.find(x => x.heroId === e.lastHitHeroId && !x.demon);
            if (ku) ku.rage = Math.min(100, (ku.rage || 0) + killerSt.killRage);
          }
        }
        board.gold += killGold;
        if (isPlayer && battleMode === "coop" && NET && NET.isOnline()) {
          coopKillCounter++;
          if (coopKillCounter >= 10) {
            coopKillCounter = 0;
            NET.send({ type: "coop_share_gold", amt: 3 });
            const [kc, kr] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
            board.fxTexts.push({ cx: kc, cy: kr, ox: 0, oy: -24, text: "🤝分隊友$3", color: "#88ffd0", big: false, isCrit: false, life: 1.0 });
          }
        }
        for (const u of board.units) {
          if (!u.soldier) continue;
          if (u.soldier.blockId === e.id) u.soldier.blockId = null;
          if (u.soldier.blockIds) {
            u.soldier.blockIds = u.soldier.blockIds.filter(bid => bid !== e.id);
            u.soldier.blockId = u.soldier.blockIds[0] || null;
          }
        }
        board.enemies.splice(i, 1);
      } else if (e.pathIdx >= stage.path.length - 1) {
        let leakDmg = e.isBoss ? 5 : 1;
        if (isPlayer && (board.leakShield || 0) > 0) {
          const absorbed = Math.min(board.leakShield, leakDmg);
          board.leakShield -= absorbed;
          leakDmg -= absorbed;
          const [lc, lr] = stage.path[stage.path.length - 1];
          board.fxTexts.push({ cx: lc, cy: lr, ox: 0, oy: -22, text: `🪵替身擋${absorbed}!`, color: "#ffe084", big: true, isCrit: false, life: 1.2 });
          UI.toast(`🪵 忍者替身木頭人幫你擋下了 ${absorbed} 點漏怪傷害！（剩餘抵擋：${board.leakShield}）`, 2600);
        }
        if (leakDmg > 0) {
          board.hp = Math.max(0, board.hp - leakDmg);
          board.lastLeakElem = e.elem; board.lastLeakWave = board.wave;
          triggerShake(board, e.isBoss ? 9 : 4, 0.25);
          if (isPlayer && board.elemDmgStats[e.elem]) board.elemDmgStats[e.elem].leaks++;
          if (isPlayer && battleMode === "coop" && NET && NET.isOnline()) {
            partnerBoard.hp = board.hp;
            NET.send({ type: "coop_leak", dmg: leakDmg, elem: e.elem });
          }
        }
        board.enemies.splice(i, 1);
      }
    }

    for (let i = board.vfx.length - 1; i >= 0; i--) { board.vfx[i].life -= dt; if (board.vfx[i].life <= 0) board.vfx.splice(i, 1); }
    for (let i = board.fxTexts.length - 1; i >= 0; i--) { board.fxTexts[i].oy -= 14 * dt; board.fxTexts[i].life -= dt; if (board.fxTexts[i].life <= 0) board.fxTexts.splice(i, 1); }

    // 戰敗結算（v0.5.1 修正 W19 自殺刷軍功漏洞：戰敗軍功封頂 10 枚且不吃難度倍率，通關永大於戰敗！）
    if (isPlayer && board.running && board.hp <= 0) {
      board.running = false;
      AUD.playSfx("defeat");
      AUD.playBgm("battle");
      const medalsGot = board.wave >= 3 ? Math.min(10, Math.floor(board.wave * 0.45)) : 0;
      if (medalsGot > 0) save.res.medals += medalsGot;
      persist();
      const leakElemId = board.lastLeakElem || (board.curWaveDef && board.curWaveDef.elem) || "earth";
      if (NET && NET.isOnline()) NET.send({ type: (battleMode === "coop" ? "coop_defeat" : "defeat") });
      openDefeatResultModal(stage, board.wave, medalsGot, leakElemId, board.runLoot, buildMvpRankingHtml(board));
      renderHudAndDocks(true);
      return;
    }

    // 波次守住 ＋ 里程碑掉落「神兵製作圖」＋ W5/W10/W15 軍師三選一錦囊 ＋ 第 20 波凱旋結算！
    if (board.running && board.spawnLeft === 0 && board.enemies.length === 0) {
      board.running = false;
      if (isPlayer) {
        const diffNow = activeDifficulty();
        const diffResMul = diffNow.resMul || 1.0;
        const diffGoldMul = diffNow.goldMul || 1.0;
        const prosTier = computeVillageProsperity().tier;
        if (board.wave < 20) {
          board.gold += Math.round((18 + board.wave * 1.5) * diffGoldMul);
          if (rMods.waveInterest > 0) {
            const interest = Math.min(35, Math.floor(board.gold * rMods.waveInterest));
            if (interest > 0) {
              board.gold += interest;
              UI.toast(`💰 富國強兵利息 +${interest} 銅錢！`, 2000);
            }
          }
          if (rMods.regenEvery5 > 0 && board.wave % 5 === 0) {
            const maxHpNow = (battleMode === "coop" && NET && NET.isOnline()) ? 30 : (board.maxHp || 20);
            if (board.hp < maxHpNow) {
              board.hp = Math.min(maxHpNow, board.hp + rMods.regenEvery5);
              UI.toast(`❤️ 固若金湯自動修復犬村防禦 +${rMods.regenEvery5}！`, 2200);
            }
          }
        }
        const msKey = "w" + board.wave;
        if (stage.rewards && stage.rewards[msKey] && !board.claimedMilestones[msKey]) {
          board.claimedMilestones[msKey] = true;
          const rw = stage.rewards[msKey];
          const gotW = Math.round(rw.wood * diffResMul);
          const gotM = Math.round(rw.meat * diffResMul);
          const gotI = Math.round(rw.iron * diffResMul);
          save.res.wood += gotW; save.res.meat += gotM; save.res.iron += gotI;
          save.res.snacks = (save.res.snacks || 0) + (board.wave >= 15 ? 2 : 1);
          board.runLoot.wood += gotW; board.runLoot.meat += gotM; board.runLoot.iron += gotI;

          const pool = (rw.bpPool || []).filter(id => !save.blueprints.includes(id));
          let bpMsg = "";
          if (pool.length) {
            const baseChance = board.wave >= 20 ? 0.45 : (board.wave >= 15 ? 0.30 : 0.22);
            const chance = Math.min(0.88, baseChance * (1 / Math.max(0.40, diffNow.dropMul || 1)) + (prosTier.bpBonus || 0));
            const hitPity = (save.bpPity || 0) >= 4;
            if (hitPity || Math.random() < chance) {
              save.bpPity = 0;
              const droppedId = pool[Math.floor(Math.random() * pool.length)];
              save.blueprints.push(droppedId);
              const tpl = D.EQUIP_TEMPLATES.find(t => t.id === droppedId);
              if (tpl) {
                board.runLoot.blueprints.push(`${tpl.ico}${tpl.name}`);
                bpMsg = ` ＋ 📜${hitPity ? "保底" : ""}解鎖製作圖【${tpl.ico}${tpl.name}】`;
              }
            } else {
              save.bpPity = (save.bpPity || 0) + 1;
            }
          }
          persist();
          if (board.wave < 20) {
            dispatchDeliveryShiba(board, stage, bpMsg ? "📜送製作圖!" : "🎁送戰利品!", () => {
              UI.toast(`🛵 第 ${board.wave} 波補給送達！🪵+${gotW} 🍖+${gotM} 🔩+${gotI}${bpMsg}`);
            });
          }
          pushLog(`🎁 出征【${stage.name}】W${board.wave}：🪵${gotW} 🍖${gotM} 🔩${gotI}${bpMsg}`);
        }
        // 單人模式第 5 / 10 / 15 波通關彈出「軍師錦囊三選一」
        board.claimedCards = board.claimedCards || {};
        if (battleMode === "solo" && (board.wave === 5 || board.wave === 10 || board.wave === 15) && !board.claimedCards[msKey]) {
          board.claimedCards[msKey] = true;
          openTacticalCardModal(board.wave);
        }
        if (board.wave >= 20) {
          save.clearedStages[stage.id] = true;
          // v0.5.1：通關正式發放高額凱旋軍功章（14 × 難度倍率），並推進無盡裂隙層數！
          const vicMedals = Math.round(14 * diffResMul) + (stage.isRift ? Math.min(20, (stage.riftTier || 1) * 2) : 0);
          save.res.medals = (save.res.medals || 0) + vicMedals;
          board.runLoot.medals = (board.runLoot.medals || 0) + vicMedals;

          let gotCores = diffNow.mythicCore || 0;
          if (stage.isRift) {
            if ((stage.riftTier || 1) >= (save.riftTier || 1)) {
              save.riftTier = Math.min(99, (stage.riftTier || 1) + 1);
              riftPickTier = save.riftTier;
            }
            if ((stage.riftTier || 1) % 3 === 0) gotCores += 1;
          }
          if (gotCores > 0) {
            save.res.mythicCores = (save.res.mythicCores || 0) + gotCores;
            board.runLoot.mythicCores = (board.runLoot.mythicCores || 0) + gotCores;
          }
          if (battleMode !== "solo" && NET && NET.isOnline()) {
            const totD = board.units.reduce((s, x) => s + (x.dmgDealt || 0), 0);
            NET.send({ type: "victory", hpLeft: board.hp, totalDmg: Math.round(totD) });
          }
          addLifeXp("drill", 40); addLifeXp("govern", 35);
          for (const u of board.units) if (u.demon) { const dog = save.dogsVillage.find(d => d.heroId === u.heroId); if (dog) dog.demonAfterglow = 45; }
          AUD.playSfx("victory");
          AUD.playBgm("battle");
          const snapHp = board.hp;
          const snapMaxHp = board.maxHp || 20;
          const mvpU = [...board.units].sort((a, b) => (b.dmgDealt || 0) - (a.dmgDealt || 0))[0];
          const mvpHero = mvpU ? D.heroes.find(x => x.id === mvpU.heroId) : D.heroes[0];
          const totDmg = Math.max(1, board.units.reduce((s, x) => s + (x.dmgDealt || 0), 0));
          const mvpInfo = mvpHero ? { name: mvpHero.fullName, img: mvpHero.imgBattle, pct: Math.round(((mvpU && mvpU.dmgDealt) || 0) * 100 / totDmg) } : null;
          const mvpChartHtml = buildMvpRankingHtml(board);
          const snapLoot = { wood: board.runLoot.wood, meat: board.runLoot.meat, iron: board.runLoot.iron, medals: board.runLoot.medals || 0, mythicCores: board.runLoot.mythicCores || 0, maxHp: snapMaxHp, blueprints: [...board.runLoot.blueprints], mvp: mvpInfo, mvpChartHtml };
          playerBoard = createSoloBattleBoard(activeStage()); clearSelection(); persist();
          openVictoryResultModal(stage, snapHp, snapLoot);
        }
        renderHudAndDocks(true);
      }
    }
  }


  // ==================== 🏆 勝利／戰敗 16:9 圖片結算畫面（免戰後劇情） ====================
  function openVictoryResultModal(stage, hpLeft, loot) {
    const maxHp = (battleMode === "coop" && NET && NET.isOnline()) ? 30 : ((loot && loot.maxHp) || 20);
    const hpRatio = hpLeft / maxHp;
    const stars = hpRatio >= 0.85 ? "⭐⭐⭐" : (hpRatio >= 0.50 ? "⭐⭐" : "⭐");
    const grade = hpRatio >= 0.90 ? "甲" : (hpRatio >= 0.60 ? "乙" : "丙");
    const mvp = (loot && loot.mvp) || { name: "灰貴賓・關羽", img: "assets/heroes/battle/shu/guanyu.png", pct: 42 };
    const curDiff = activeDifficulty();
    const medalChip = (loot && loot.medals > 0) ? `<span class="lootChip bp" style="border-color:#ffe084;color:#ffe699">🎖️ 軍功章 +${loot.medals}</span>` : "";
    const coreChip = (loot && loot.mythicCores > 0) ? `<span class="lootChip bp" style="border-color:#ff9d3b;color:#ffd066">🔥 神話火種 +${loot.mythicCores}</span>` : "";
    const bpChips = (loot && loot.blueprints && loot.blueprints.length)
      ? loot.blueprints.map(name => `<span class="lootChip bp">📜 ${name}</span>`).join("")
      : `<span class="lootChip">📜 保底累積 ${save.bpPity || 0}/5</span>`;
    UI.openModal("🏆 出征凱旋・大字戰報", `
      <div class="resultBannerBox">
        <img src="assets/story/result_victory.jpg" alt="凱旋結算" onerror="this.style.display='none'">
        <div class="resultBannerGrad"></div>
        <div class="resultBannerOverlay" style="display:flex;justify-content:space-between;align-items:flex-end;width:100%">
          <div>
            <div class="resultBannerTitle">🏆 ${stage.name}</div>
            <div class="resultStars">${stars} · ${curDiff.ico}${curDiff.name}${stage.isRift ? ` · 🌀已解鎖 T${save.riftTier}` : ""}</div>
          </div>
          <span class="sealStamp">${grade}</span>
        </div>
      </div>
      <div class="resultGridAsym">
        <div class="resultMvpCard">
          <div style="font-size:12px;color:#ffe084;font-weight:900">👑 本場 MVP</div>
          <img src="${mvp.img}" alt="${mvp.name}" style="width:92px;height:92px;object-fit:contain;margin:2px auto;display:block" onerror="this.style.display='none'">
          <div style="font-size:14px;font-weight:900;color:#fff">${mvp.name}</div>
          <div style="font-size:12px;color:#80f0bd;font-weight:800">輸出佔比 ${mvp.pct}%</div>
        </div>
        <div class="resultLootBig">
          <div style="font-size:13px;color:#cfc2aa;font-weight:800">犬村防禦剩餘 ❤️ ${hpLeft}/${maxHp}</div>
          <div class="lootBigLine">🪵 木材 +${(loot && loot.wood) || 0}</div>
          <div class="lootBigLine">🍖 生肉 +${(loot && loot.meat) || 0}</div>
          <div class="lootBigLine">🔩 鐵礦 +${(loot && loot.iron) || 0}</div>
          <div class="resultLootRow" style="margin-top:2px">${medalChip}${coreChip}${bpChips}</div>
        </div>
      </div>
      ${(loot && loot.mvpChartHtml) ? `<div class="cardPanel"><b>📊 本場武將貢獻排行 (Top MVP)</b><div style="margin-top:6px">${loot.mvpChartHtml}</div></div>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${stage.isRift
          ? `<button id="btnVicNextRift" class="mBtn purple" style="flex:1.2" type="button">🌀 挑戰下一層 T${save.riftTier}</button>`
          : (save.stageIdx + 1 < D.stages.length ? `<button id="btnVicNext" class="mBtn jade" style="flex:1.2" type="button">➡️ 進軍下一關</button>` : "")}
        <button id="btnVicVillage" class="mBtn amber" style="flex:1" type="button">🏡 回犬村</button>
        <button id="btnVicReplay" class="mBtn" style="flex:0.9" type="button">🔄 再戰</button>
      </div>
    `, (b) => {
      const nRift = b.querySelector("#btnVicNextRift");
      if (nRift) UI.onTap(nRift, () => {
        customRandomStage = D.generateRandomStage(Math.floor(1000 + Math.random() * 8999), save.riftTier || 1);
        playerBoard = createSoloBattleBoard(activeStage()); clearSelection(); persist(); UI.closeModal(); enterView("march", "solo", false);
      });
      const nb = b.querySelector("#btnVicNext");
      if (nb) UI.onTap(nb, () => {
        customRandomStage = null;
        save.stageIdx = Math.min(D.stages.length - 1, save.stageIdx + 1);
        playerBoard = createSoloBattleBoard(activeStage()); clearSelection(); persist(); UI.closeModal(); enterView("march", "solo", true);
      });
      UI.onTap(b.querySelector("#btnVicVillage"), () => { UI.closeModal(); enterView("village"); EVT.maybeTriggerPostBattleEvent(eventCtx(), 20); });
      UI.onTap(b.querySelector("#btnVicReplay"), () => { playerBoard = createSoloBattleBoard(activeStage()); clearSelection(); UI.closeModal(); renderHudAndDocks(true); });
    });
  }

  function openDefeatResultModal(stage, waveReached, medalsGot, leakElemId, loot, mvpChartHtml) {
    const leakEl = D.ELEMENTS[leakElemId] || D.ELEMENTS.earth;
    const counterEl = Object.values(D.ELEMENTS).find(x => x.beats === leakEl.id) || D.ELEMENTS.fire;
    const bpChips = (loot && loot.blueprints && loot.blueprints.length)
      ? loot.blueprints.map(name => `<span class="lootChip bp">📜 ${name}</span>`).join("")
      : "";
    UI.openModal("😭 犬村遭攻破・結算與戰術診斷", `
      <div class="resultBannerBox defeat">
        <img src="assets/story/result_defeat.jpg" alt="戰敗結算" onerror="this.style.display='none'">
        <div class="resultBannerGrad"></div>
        <div class="resultBannerOverlay">
          <div class="resultBannerTitle">😭 犬村失守・止步第 ${waveReached}/20 波</div>
          <div class="resultStars" style="font-size:13px;color:#ffe084">🛵 柴犬外送慰問</div>
        </div>
      </div>
      <div class="cardPanel">
        <b>🎁 已安全帶回的里程碑物資與軍功</b>
        <div class="resultLootRow">
          <span class="lootChip">🎖️ 軍功章 +${medalsGot}</span>
          <span class="lootChip">🪵 +${(loot && loot.wood) || 0}</span>
          <span class="lootChip">🍖 +${(loot && loot.meat) || 0}</span>
          <span class="lootChip">🔩 +${(loot && loot.iron) || 0}</span>
          ${bpChips}
        </div>
      </div>
      <div class="cardPanel" style="border-color:#7be8ff">
        <b>🧠 戰術診斷：</b><br>
        本場主要被 <b>${leakEl.ico}${leakEl.name}屬性</b> 敵軍突破！建議將王牌主將站上 <b>🥁戰鼓祭壇</b>（+35%攻/+45%速/+50%魔氣）、多派 <b>${counterEl.ico}${counterEl.name}屬性</b> 剋制，關鍵時刻敲響 <b>🥁擊鼓震陣</b>，或去犬王烤肉坊預訂「🛵動態剋屬便當」！
      </div>
      ${mvpChartHtml ? `<div class="cardPanel"><b>📊 本場武將輸出統計</b><div style="margin-top:6px">${mvpChartHtml}</div></div>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btnDefRetry" class="mBtn jade" style="flex:1" type="button">🔄 調整站位重打</button>
        <button id="btnDefVillage" class="mBtn amber" style="flex:1" type="button">🏡 回犬村補強</button>
      </div>
    `, (b) => {
      UI.onTap(b.querySelector("#btnDefRetry"), () => { playerBoard = createSoloBattleBoard(activeStage()); clearSelection(); UI.closeModal(); renderHudAndDocks(true); });
      UI.onTap(b.querySelector("#btnDefVillage"), () => { playerBoard = createSoloBattleBoard(activeStage()); clearSelection(); UI.closeModal(); enterView("village"); EVT.maybeTriggerPostBattleEvent(eventCtx(), waveReached); });
    });
  }


  // ==================== 🍥 搞笑隨機事件插畫視窗＆犬村繁榮度（委派至 js/funny_events.js & js/combat_calc.js） ====================
  function eventCtx() { return { save, UI, AUD, pushLog, persist, renderHudAndDocks }; }
  function openFunnyEventModal(kind) { EVT.openFunnyEventModal(eventCtx(), kind); }

  const SLACK_REASONS = ["偷溜出去追蝴蝶", "躲在樹下打瞌睡", "跑去偷聞烤肉串", "溜出來閒晃曬太陽", "偷偷跑去散步放風"];
  const computeVillageProsperity = () => CALC.computeVillageProsperity(save);

  function openBuildingModalByObj(b) {
    if (!b) return;
    if (b.id === "forge") openForgeModal(b, "bag");
    else if (b.id === "academy") openHeroCultivateModal(b);
    else if (b.id === "hall") openHallModal(b);
    else if (b.id === "bbq") openBbqModal(b);
    else if (b.id === "barracks") openBarracksModal(b);
    else if (b.id === "kennel") openKennelModal(b);
    else openCivicBuildingModal(b);
  }

  function openBuildingDirectoryModal() {
    const builtById = {};
    for (const b of save.buildings) {
      if (!builtById[b.id]) builtById[b.id] = [];
      builtById[b.id].push(b);
    }
    const builtCoreCnt = D.buildings.filter(d => d.cat === "core" && builtById[d.id]).length;
    const html = `
      <div class="cardPanel">
        <b>🗺️ 犬村建築總覽（已興建 ${save.buildings.length} 棟｜核心建築 ${builtCoreCnt}/6）</b><br>
        <small class="txtMuted">每棟建築皆解鎖獨立功能！點「開啟」立即進入並將視角對準該建築；未蓋的建築可直接點擊興建！</small>
      </div>
      <div class="bldgDirGrid">
        ${D.buildings.map(def => {
          const list = builtById[def.id] || [];
          const built = list.length > 0;
          const firstB = list[0];
          const cw = def.wood, cm = def.meat;
          const ok = save.res.wood >= cw && save.res.meat >= cm;
          const statusTag = built
            ? `<span class="equippedTag">${def.multi ? `已蓋 ${list.length} 棟` : `Lv.${firstB.lv}`}</span>`
            : `<span class="recBadge">🔒 尚未興建</span>`;
          return `<div class="bldgDirCard ${built ? "built" : "locked"}">
            <div class="bldgDirTop">
              <div class="bldgDirName"><span>${def.ico}</span><span>${def.name}</span></div>
              ${statusTag}
            </div>
            <div class="bldgDirDesc">${def.desc}</div>
            <div class="bldgDirFoot">
              <small class="txtGold">🏙️繁榮+${def.prosperity}${built ? "" : ` · 🪵${cw} 🍖${cm}`}</small>
              <div style="display:flex;gap:5px">
                ${built ? `<button class="mBtn jade" data-dir-open="${firstB.uid}" type="button">📍 開啟</button>` : ""}
                ${(!built || def.multi) ? `<button class="mBtn amber ${ok ? "" : "poor"}" data-dir-build="${def.id}" type="button">🏗️ ${built ? "再蓋" : "興建"}</button>` : ""}
              </div>
            </div>
          </div>`;
        }).join("")}
      </div>
    `;
    UI.openModal("🗺️ 犬村建築總覽與功能解鎖", html, (body) => {
      body.querySelectorAll("[data-dir-open]").forEach(btn => UI.onTap(btn, () => {
        const b = save.buildings.find(x => x.uid === btn.dataset.dirOpen);
        if (!b) return;
        if (VIL.focusOnPlot && b.plotId) VIL.focusOnPlot(b.plotId);
        openBuildingModalByObj(b);
      }));
      body.querySelectorAll("[data-dir-build]").forEach(btn => UI.onTap(btn, () => {
        const def = D.buildings.find(x => x.id === btn.dataset.dirBuild);
        if (!def) return;
        if (save.res.wood < def.wood || save.res.meat < def.meat) {
          UI.toast(`需要 🪵${def.wood} 木材 ＋ 🍖${def.meat} 生肉！`);
          return;
        }
        UI.closeModal();
        startPlaceBuilding(def.id, null, def.wood, def.meat);
      }));
    });
  }

  function openVillageInfoModal() {
    const pros = computeVillageProsperity();
    const dormCnt = save.buildings.filter(b => b.id === "dorm").length;
    const teaCnt = save.buildings.filter(b => b.id === "teahouse").length;
    const boostedHeroes = Object.keys(save.heroStartRage || {}).map(id => (D.heroes.find(h => h.id === id) || {}).name).filter(Boolean);
    const activeBuffLines = [];
    if (dormCnt > 0) activeBuffLines.push(`🛏️ 武將宿舍 ×${dormCnt}：全軍開局初始魔氣 +${Math.min(30, dormCnt * 10)}%`);
    if (teaCnt > 0) activeBuffLines.push(`🍵 觀景茶亭 ×${teaCnt}：戰場擊殺銅錢 +${Math.min(12, teaCnt * 4)}% · 史詩錦囊機率提升`);
    if (save.bentoPendingPct > 0) activeBuffLines.push(`🍱 和牛便當已預訂：下場剋屬傷害 +${Math.round(save.bentoPendingPct * 100)}%`);
    if (save.barracksVow) activeBuffLines.push(`⛺ 兵營出征誓師：下場犬兵速出＋2×傷害＋額外擋怪`);
    if (save.teahouseReroll) activeBuffLines.push(`🍵 茶亭悟道：下場軍師錦囊免費重抽 1 次`);
    if (save.pendingEventBuff) activeBuffLines.push(`${save.pendingEventBuff.ico} 奇遇【${save.pendingEventBuff.name}】：${save.pendingEventBuff.desc}`);
    if (boostedHeroes.length) activeBuffLines.push(`🔥 骨頭爆幹勁（+50%開局魔氣）：${boostedHeroes.join("、")}`);
    if ((save.villageOnsenBoost || 0) > 0) activeBuffLines.push(`♨️ 全村溫泉祭 1.5× 產出中（剩 ${Math.ceil(save.villageOnsenBoost)}s）`);

    const html = `
      <div class="cardPanel" style="border-color:#c89844">
        <b>🏙️ 當前繁榮等級：【${pros.tier.name}】(${pros.score} 分)</b><br>
        <div class="vilAccentTxt" style="font-size:12px;margin-top:4px">✨ 封地產出 +${Math.round(pros.tier.bonus * 100)}%｜戰鬥聯動：${pros.tier.battleDesc}</div>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:4px">
          ${D.PROSPERITY_TIERS.map(t => {
            const reached = pros.score >= t.min;
            return `<div class="prosTierItem ${reached ? "reached" : ""}">
              <b>${reached ? "✅" : "🔒"} ${t.name} (${t.min}+)</b>：${t.battleDesc}
            </div>`;
          }).join("")}
        </div>
      </div>
      <div class="cardPanel">
        <b>⚔️ 目前生效中的出征／犬村增益</b>
        <div style="font-size:12px;line-height:1.65;margin-top:4px">
          ${activeBuffLines.length ? activeBuffLines.map(x => `<div>• ${x}</div>`).join("") : "<small class='mutedNote'>目前無額外臨時增益；去烤肉坊訂便當、兵營誓師、茶亭品茗或餵骨頭皆可累積強力戰前加成！</small>"}
        </div>
      </div>
      <div class="cardPanel">
        <b>📜 近期犬村動態</b>
        <div style="margin-top:5px;font-size:12px">${save.villageLogs.slice(0, 12).map(x => `<div class="vilLogLine">• ${x}</div>`).join("")}</div>
      </div>
    `;
    UI.openModal("📜 犬村繁榮戰力聯動與動態", html);
  }

  function claimOfflineIncomeIfEligible() {
    const pros = computeVillageProsperity();
    const maxHrs = pros.tier.offlineHrs || 0;
    if (maxHrs <= 0) return;
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.floor((now - (save.lastSeenTs || now)) / 1000));
    if (elapsedSec < 300) return;
    const capSec = Math.min(elapsedSec, maxHrs * 3600);
    const govMul = 1 + (getLifeSkillInfo("govern").lv - 1) * 0.10;
    const cookMul = 1 + (getLifeSkillInfo("cook").lv - 1) * 0.15;
    const prosMul = 1 + pros.tier.bonus * 0.5;
    const caps = D.OFFLINE_CAPS || { wood: 90, meat: 75, iron: 45, fur: 8 };
    const gained = { wood: 0, meat: 0, iron: 0, fur: 0 };
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def || !def.rate) continue;
      const wh = b.workerId ? D.heroes.find(x => x.id === b.workerId) : null;
      const favMul = (wh && wh.favBuilding === b.id) ? 1.25 : 1.0;
      const lvScale = 1 + (Math.min(D.MAX_BUILDING_LV || 3, b.lv || 1) - 1) * 0.45;
      const amt = Math.floor((def.rate * lvScale * (b.id === "bbq" ? cookMul : 1) * govMul * prosMul * favMul / 60) * capSec * 0.35);
      if (amt > 0 && gained[def.resKey] != null) gained[def.resKey] += amt;
    }
    gained.wood = Math.min(caps.wood, gained.wood);
    gained.meat = Math.min(caps.meat, gained.meat);
    gained.iron = Math.min(caps.iron, gained.iron);
    gained.fur  = Math.min(caps.fur,  gained.fur);
    const tot = gained.wood + gained.meat + gained.iron + gained.fur;
    if (tot <= 0) return;
    save.res.wood += gained.wood; save.res.meat += gained.meat; save.res.iron += gained.iron; save.res.fur += gained.fur;
    save.lastSeenTs = now;
    persist(); renderHudAndDocks(true);
    const hrsTxt = (capSec / 3600 >= 1) ? `${(capSec / 3600).toFixed(1)} 小時` : `${Math.floor(capSec / 60)} 分鐘`;
    pushLog(`🌙 【${pros.tier.name}】離線掛機 ${hrsTxt} 補助收穫：🪵+${gained.wood} 🍖+${gained.meat} 🔩+${gained.iron} 🐾+${gained.fur}`);
    UI.toast(`🌙 歡迎回來！離線 ${hrsTxt} 補助收穫 🪵+${gained.wood} 🍖+${gained.meat} 🔩+${gained.iron}${gained.fur ? ` 🐾+${gained.fur}` : ""}（上限節制）`, 5200);
  }

  function openSnackGuideModal() {
    const mkt = save.buildings.find(b => b.id === "market");
    const knl = save.buildings.find(b => b.id === "kennel");
    const ons = save.buildings.find(b => b.id === "onsen");
    const html = `
      <div class="cardPanel" style="border-color:#c89844">
        <b>🦴 目前持有叫工骨頭：${Math.floor(save.res.snacks || 0)} 根</b><br>
        <small class="mutedNote">駐守武將摸魚時<b>不會鎖住設施</b>（僅被動產量降為 50%）；餵 1 根骨頭召回可觸發【🔥 爆幹勁】：<b>180 秒 2.0× 產出 ＋ 該武將下場出征開局自帶 50% 魔氣！</b></small>
      </div>
      <div class="cardPanel">
        <b>📌 叫工骨頭 5 大取得管道：</b>
        <div style="font-size:12.5px;line-height:1.75;margin-top:5px">
          1. ⚔️ <b>出征關卡里程碑</b>：W5／W10（🦴+1）、W15／W20（🦴+2）。<br>
          2. 🍖 <b>犬王烤肉坊收菜</b>：烤肉坊一次收成滿 4 份生肉附贈 🦴+1。<br>
          3. 🏮 <b>犬村市集購買</b>：需興建【犬村市集】，🍖15 或 🪵18 買 🦴3。<br>
          4. 🏠 <b>木香豪華犬舍互動</b>：需興建【木香豪華犬舍】，免費梳毛或 🐾2 換 🦴3。<br>
          5. ♨️ <b>犬湯溫泉泡湯</b>：需興建【犬湯溫泉】，🐾2 換 🦴3 骨頭！
        </div>
      </div>
      <div class="cardPanel">
        <b>📍 前往已興建的補給設施</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          <button id="btnGoMkt" class="mBtn amber ${mkt ? "" : "poor"}" type="button">${mkt ? "📍 前往犬村市集" : "🔒 尚未興建市集"}</button>
          <button id="btnGoKnl" class="mBtn jade ${knl ? "" : "poor"}" type="button">${knl ? "📍 前往豪華犬舍" : "🔒 尚未興建犬舍"}</button>
          <button id="btnGoOns" class="mBtn jade ${ons ? "" : "poor"}" type="button">${ons ? "📍 前往犬湯溫泉" : "🔒 尚未興建溫泉"}</button>
        </div>
      </div>
    `;
    UI.openModal("🦴 叫工骨頭指南", html, (body) => {
      UI.onTap(body.querySelector("#btnGoMkt"), () => mkt ? openCivicBuildingModal(mkt) : UI.toast("請先在犬村點「🏗️ 建設」興建【🏮 犬村市集】！"));
      UI.onTap(body.querySelector("#btnGoKnl"), () => knl ? openKennelModal(knl) : UI.toast("請先在犬村點「🏗️ 建設」興建【🏠 木香豪華犬舍】！"));
      UI.onTap(body.querySelector("#btnGoOns"), () => ons ? openCivicBuildingModal(ons) : UI.toast("請先在犬村點「🏗️ 建設」興建【♨️ 犬湯溫泉】！"));
    });
  }

  function ensureDogInVillage(heroId, plotIdOrX) {
    let d = save.dogsVillage.find(x => x.heroId === heroId);
    const nodes = D.VILLAGE_PATH_NODES || [{ id: "n4", nx: 0.45, ny: 0.64, label: "🚶散步" }];
    const p = typeof plotIdOrX === "string" ? VIL.getPlotById(plotIdOrX) : null;
    let pickNode = nodes[Math.floor(Math.random() * nodes.length)];
    if (p) {
      let bestDist = 99;
      for (const nd of nodes) {
        const dist = Math.hypot(nd.nx - p.nx, nd.ny - p.ny);
        if (dist < bestDist) { bestDist = dist; pickNode = nd; }
      }
    }
    if (!d) {
      d = { heroId, x: pickNode.nx, y: pickNode.ny, nodeId: pickNode.id, vx: Math.random() < 0.5 ? 0.55 : -0.55, fightTimer: 0, demonAfterglow: 0, actState: "walk", actLabel: "" };
      save.dogsVillage.push(d);
    } else {
      d.x = pickNode.nx; d.y = pickNode.ny; d.nodeId = pickNode.id; d.actState = "walk"; d.tx = null; d.ty = null;
    }
    return d;
  }

  function recallWorkerWithSnack(bObj, onReopen) {
    if (!bObj || !bObj.workerId) return;
    const h = D.heroes.find(x => x.id === bObj.workerId);
    const def = D.buildings.find(x => x.id === bObj.id);
    if ((save.res.snacks || 0) < 1) {
      UI.toast("🦴 骨頭不足！請至已興建的【🏮犬村市集】或【🏠木香豪華犬舍】補給！");
      return;
    }
    save.res.snacks--;
    bObj.workerState = "working";
    bObj.slackGrace = 240;
    bObj.boostTimer = 180;
    bObj.handoverCd = 0;
    bObj.slackReason = "";
    save.heroStartRage = save.heroStartRage || {};
    if (h && !h.isSupport) save.heroStartRage[h.id] = 50;
    AUD.playSfx("coin");
    if (VIL.triggerUpgradeFx && bObj.plotId) VIL.triggerUpgradeFx(bObj.plotId, null, null, null, false);
    persist(); renderHudAndDocks(true);
    const rageTxt = (h && !h.isSupport) ? `＋下場出征開局自帶 50% 魔氣` : "";
    const msg = `🔥 爆幹勁！【${h ? h.name : "武將"}】咬著骨頭衝回【${def ? def.name : "工坊"}】：180 秒 2.0× 產出${rageTxt}！`;
    pushLog(msg);
    UI.toast(msg, 4800);
    if (typeof onReopen === "function") onReopen();
  }

  function triggerRandomSlackTest() {
    const cands = save.buildings.filter(b => {
      const def = D.buildings.find(x => x.id === b.id);
      return def && def.canGarrison && b.workerId && b.workerState !== "slacking";
    });
    if (!cands.length) { UI.toast("目前沒有正在開工的駐守武將可摸魚！"); return; }
    const b = cands[Math.floor(Math.random() * cands.length)];
    const def = D.buildings.find(x => x.id === b.id);
    const h = D.heroes.find(x => x.id === b.workerId);
    b.workerState = "slacking";
    b.slackGrace = 0;
    b.boostTimer = 0;
    b.slackReason = SLACK_REASONS[Math.floor(Math.random() * SLACK_REASONS.length)];
    ensureDogInVillage(b.workerId, b.plotId);
    persist(); renderHudAndDocks(true);
    const msg = `🐟 摸魚奇遇！【${h ? h.name : "武將"}】溜出去${b.slackReason}了！餵🦴骨頭召回觸發 2.0× 爆幹勁＋50% 開局魔氣！`;
    pushLog(msg);
    UI.toast(msg, 5200);
  }

  function makeGarrisonBarHtml(bObj) {
    if (!bObj) return "";
    const def = D.buildings.find(x => x.id === bObj.id);
    if (!def || !def.canGarrison) return "";
    const h = bObj.workerId ? D.heroes.find(x => x.id === bObj.workerId) : null;
    const isSlacking = !!(h && bObj.workerState === "slacking");
    const isBoosted = (bObj.boostTimer || 0) > 0;
    const isHandover = (bObj.handoverCd || 0) > 0;
    const isFav = !!(h && h.favBuilding === bObj.id);
    const busySet = new Set(save.buildings.filter(x => x.uid !== bObj.uid && x.workerId).map(x => x.workerId));
    const options = D.heroes.map(x => {
      const busy = busySet.has(x.id);
      const favMark = x.favBuilding === bObj.id ? "★擅長 " : "";
      return `<option value="${x.id}" ${x.id === bObj.workerId ? "selected" : ""} ${busy ? "disabled" : ""}>${favMark}${x.fullName}${busy ? " (值班中)" : ""}</option>`;
    }).join("");

    const statusLine = !h
      ? "⚠️ 尚未指派駐守武將（被動產量停擺；設施功能仍可使用，派駐享完整產量！）"
      : (isSlacking
        ? `🐟 摸魚中（${bObj.slackReason || "溜出去閒晃"}）· 產量暫降 50%！餵🦴骨頭觸發 180s 2.0× 爆幹勁＋下場 50% 魔氣！`
        : (isBoosted
          ? `🔥 爆幹勁中！建築被動產出 2.0×（剩 ${Math.ceil(bObj.boostTimer)}s）`
          : (isHandover ? `⏳ 交接適應中（50% 產量，剩 ${Math.ceil(bObj.handoverCd)}s）` : "🟢 乖乖開工中，全速生產中")));

    return `
      <div class="garrisonBar ${isSlacking ? "slacking" : ""}">
        <div class="cardRow">
          <div>
            <b>👷 駐守武將：${h ? `${h.fullName}` : "（未指派）"}</b>
            ${isFav ? `<span class="equippedTag">★擅長+30%</span>` : ""}
            <div class="garrisonStatus ${isSlacking ? "isSlack" : (isBoosted ? "isBoost" : "isOk")}">
              ${statusLine}
            </div>
          </div>
          ${isSlacking ? `<button id="btnSnackRecall" class="mBtn amber" type="button">🦴 餵骨頭爆幹勁 (🦴${Math.floor(save.res.snacks || 0)})</button>` : ""}
        </div>
        <div style="display:flex;gap:6px;margin-top:7px;align-items:center">
          <select id="selGarrisonHero" class="devSelectFull" style="padding:6px 8px;font-size:12px">
            <option value="">— 取消駐守 —</option>
            ${options}
          </select>
          <button id="btnSetGarrison" class="mBtn jade" style="flex:none" type="button">🔄 指派</button>
        </div>
      </div>
    `;
  }

  function bindGarrisonBar(body, bObj, onReopen) {
    if (!bObj) return;
    const recallBtn = body.querySelector("#btnSnackRecall");
    if (recallBtn) UI.onTap(recallBtn, () => recallWorkerWithSnack(bObj, onReopen));
    const setBtn = body.querySelector("#btnSetGarrison");
    if (setBtn) UI.onTap(setBtn, () => {
      const sel = body.querySelector("#selGarrisonHero");
      const nextId = sel ? sel.value : "";
      if (nextId && save.buildings.some(x => x.uid !== bObj.uid && x.workerId === nextId)) {
        UI.toast("這位武將正在別棟建築值班中！"); return;
      }
      const wasSlacking = bObj.workerState === "slacking";
      bObj.workerId = nextId || null;
      bObj.workerState = "working";
      bObj.slackGrace = 90;
      bObj.boostTimer = 0;
      bObj.handoverCd = (wasSlacking && nextId) ? 30 : 0; // 防免費換人繞過摸魚：交接期 30 秒降速且無爆幹勁
      bObj.slackReason = "";
      AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
      const nh = nextId ? D.heroes.find(x => x.id === nextId) : null;
      UI.toast(nh ? (wasSlacking ? `👷 已改派【${nh.fullName}】接班（交接期 30s 產量 50%，餵骨頭才享爆幹勁）` : `👷 已指派【${nh.fullName}】進駐開工！`) : "已取消此建築駐守");
      if (typeof onReopen === "function") onReopen();
    });
  }

  // v0.5.1：嚴格建築解鎖制（沒蓋建築絕對不能使用該功能！但駐守摸魚絕不鎖 UI！）
  function isFacilityBlocked(bObj, requiredId) {
    if (!bObj) {
      const reqDef = requiredId ? D.buildings.find(x => x.id === requiredId) : null;
      UI.toast(`🏗️ 請先在犬村點「🏗️ 建設」蓋好【${reqDef ? reqDef.ico + reqDef.name : "對應建築"}】才能解鎖此功能！`, 4400);
      return true;
    }
    return false;
  }

  function stepVillage(dt) {
    if (!save.playerName || !save.cbtAck) return;
    save.daySec += dt;
    if ((save.villageOnsenBoost || 0) > 0) save.villageOnsenBoost = Math.max(0, save.villageOnsenBoost - dt);
    EVT.tickVillageEvent(eventCtx(), dt, screen === "village" && !placeMode && !brushMode);
    const cookMul = 1 + (getLifeSkillInfo("cook").lv - 1) * 0.22;
    const govMul = 1 + (getLifeSkillInfo("govern").lv - 1) * 0.12;
    const prosMul = 1 + computeVillageProsperity().tier.bonus;
    const onsenMul = (save.villageOnsenBoost || 0) > 0 ? 1.50 : 1.0;
    const dormCnt = save.buildings.filter(b => b.id === "dorm").length;
    const slackRate = Math.max(0.0018, 0.0055 - dormCnt * 0.0012);

    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      if (b.slackGrace > 0) b.slackGrace = Math.max(0, b.slackGrace - dt);
      if (b.boostTimer > 0) b.boostTimer = Math.max(0, b.boostTimer - dt);
      if (b.handoverCd > 0) b.handoverCd = Math.max(0, b.handoverCd - dt);
      const hasStaff = !def.canGarrison || !!b.workerId;
      if (hasStaff) {
        const wh = b.workerId ? D.heroes.find(x => x.id === b.workerId) : null;
        const favMul = (wh && wh.favBuilding === b.id) ? 1.30 : 1.0;
        const stateMul = b.workerState === "slacking" ? 0.50 : ((b.handoverCd || 0) > 0 ? 0.50 : ((b.boostTimer || 0) > 0 ? 2.0 : 1.0));
        const lvScale = 1 + (Math.min(D.MAX_BUILDING_LV || 3, b.lv || 1) - 1) * 0.45;
        const maxPending = Math.max(12, Math.round(def.rate * lvScale * 24));
        if (b.pending < maxPending) {
          b.pending = Math.min(maxPending, b.pending + (def.rate * lvScale * (b.id === "bbq" ? cookMul : 1) * govMul * prosMul * favMul * stateMul * onsenMul / 60) * dt);
        }
      }
      if (screen === "village" && def.canGarrison && b.id !== "hall" && b.id !== "market" && b.workerId && b.workerState === "working" && (b.slackGrace || 0) <= 0 && (b.boostTimer || 0) <= 0) {
        const curSlacking = save.buildings.filter(x => x.workerState === "slacking").length;
        if (curSlacking < 2 && Math.random() < dt * slackRate) {
          b.workerState = "slacking";
          b.slackReason = SLACK_REASONS[Math.floor(Math.random() * SLACK_REASONS.length)];
          ensureDogInVillage(b.workerId, b.plotId);
          const wh = D.heroes.find(x => x.id === b.workerId);
          const msg = `🐟 【${wh ? wh.name : "武將"}】從【${def.name}】${b.slackReason}去了！餵🦴骨頭召回觸發 2.0× 爆幹勁＋50% 開局魔氣！`;
          pushLog(msg);
          UI.toast(msg, 4800);
        }
      }
    }

    // 沿著全景山水黃土主幹道與木橋優雅漫步（嚴格沿路走，絕不踩水飛山！）
    const nodes = D.VILLAGE_PATH_NODES || [{ id: "n4", nx: 0.45, ny: 0.64, label: "🚶散步", links: [] }];
    const nodeById = Object.fromEntries(nodes.map(n => [n.id, n]));
    const phaseNow = VIL.getDayPhase(save.daySec);

    function pickNextPathNode(dog) {
      const cur = nodeById[dog.nodeId] || nodes[0];
      const nextIds = (cur.links && cur.links.length) ? cur.links : [nodes[Math.floor(Math.random() * nodes.length)].id];
      const filtered = nextIds.length > 1 ? nextIds.filter(id => id !== dog.prevNodeId) : nextIds;
      const chosenId = filtered[Math.floor(Math.random() * filtered.length)] || nextIds[0];
      const target = nodeById[chosenId] || cur;
      let lbl = target.label || "🚶巡村";
      if (phaseNow.isNight && Math.random() < 0.45) lbl = "💤月下打盹";
      else if (save.buildings.some(b => b.id === "bbq") && chosenId === "n5") lbl = "🍖聞烤肉香";
      else if (save.buildings.some(b => b.id === "teahouse") && chosenId === "n12") lbl = "🍵茶亭乘涼";
      else if (save.buildings.some(b => b.id === "onsen") && chosenId === "n9") lbl = "♨️想去泡湯";
      return { node: target, label: lbl };
    }

    for (let i = 0; i < save.dogsVillage.length; i++) {
      const a = save.dogsVillage[i];
      if (a.demonAfterglow > 0) a.demonAfterglow = Math.max(0, a.demonAfterglow - dt);
      if (a.fightTimer > 0) { a.fightTimer -= dt; continue; }

      if (a.x > 1.05 || a.y > 1.05 || a.x < 0 || a.y < 0 || !nodeById[a.nodeId]) {
        const nd = nodes[i % nodes.length];
        a.x = nd.nx; a.y = nd.ny; a.nodeId = nd.id; a.tx = null; a.ty = null; a.actState = "idle"; a.actTimer = 1.5;
      }

      if (a.actState === "idle") {
        a.actTimer = (a.actTimer || 0) - dt;
        if (a.actTimer <= 0) {
          const g = pickNextPathNode(a);
          a.prevNodeId = a.nodeId;
          a.targetNodeId = g.node.id;
          a.tx = g.node.nx; a.ty = g.node.ny; a.nextLabel = g.label;
          a.actState = "walk"; a.actLabel = "";
        }
      } else {
        if (a.tx == null || a.ty == null) {
          const g = pickNextPathNode(a);
          a.prevNodeId = a.nodeId;
          a.targetNodeId = g.node.id;
          a.tx = g.node.nx; a.ty = g.node.ny; a.nextLabel = g.label;
          a.actState = "walk";
        }
        const dx = a.tx - a.x, dy = a.ty - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.012) {
          a.x = a.tx; a.y = a.ty;
          if (a.targetNodeId) a.nodeId = a.targetNodeId;
          a.actState = "idle";
          a.actLabel = a.nextLabel || "🍵歇息";
          a.actTimer = 3.2 + Math.random() * 4.2;
        } else {
          const spd = 0.048; // 柔和散步速度（正規化世界座標/秒）
          const stepX = (dx / dist) * spd * dt;
          const stepY = (dy / dist) * spd * dt;
          if (Math.abs(stepX) > 0.0002) a.vx = stepX >= 0 ? 0.6 : -0.6;
          a.x += stepX;
          a.y += stepY;
        }
      }

      for (let j = i + 1; j < save.dogsVillage.length; j++) {
        const b = save.dogsVillage[j];
        const ha = D.heroes.find(x => x.id === a.heroId), hb = D.heroes.find(x => x.id === b.heroId);
        if (ha && hb && (ha.rival === hb.id || hb.rival === ha.id || a.demonAfterglow > 0) && Math.hypot(a.x - b.x, a.y - b.y) < 0.045 && Math.random() < dt * 0.08) {
          a.fightTimer = b.fightTimer = 4.2; save.res.fur += 2;
          pushLog(`💥 ${ha.name} 與 ${hb.name} 狹路開打，掉出 🐾+2 獸皮！`);
        }
      }
    }
  }

  function findFirstFreePlot(bId, moveUid) {
    const plots = D.VILLAGE_PLOTS || [];
    const pref = plots.find(p => p.defaultBldg === bId && VIL.canPlaceOnPlot(save, p.id, moveUid));
    return pref || plots.find(p => VIL.canPlaceOnPlot(save, p.id, moveUid)) || null;
  }

  function startPlaceBuilding(bId, moveUid, costW, costM, targetPlotId) {
    brushMode = null;
    const def = D.buildings.find(x => x.id === bId);
    if (!def) return;

    // 若使用者是點了特定空地基開抽屜，直接於該地基落成（零多餘步驟！）
    if (!moveUid && targetPlotId && VIL.canPlaceOnPlot(save, targetPlotId, null)) {
      placeMode = { bId, moveUid: null, plotId: targetPlotId, costW: costW || 0, costM: costM || 0 };
      confirmPlaceBuilding();
      return;
    }

    const freePlot = findFirstFreePlot(bId, moveUid);
    if (!freePlot) {
      UI.toast("🏞️ 目前已解鎖地基皆已蓋滿！請前往【🏯 主公府】拓荒解鎖更多山水地基！", 4400);
      return;
    }
    placeMode = { bId, moveUid: moveUid || null, plotId: freePlot.id, costW: costW || 0, costM: costM || 0 };
    document.getElementById("buildDrawer").classList.add("hidden");
    document.getElementById("placeBannerTxt").textContent = moveUid
      ? `📦 搬移【${def.name}】：點擊任一發光空地基即搬遷，或按確認搬至【${freePlot.label}】`
      : `🏗️ 興建【${def.name}】：點擊發光空地基落成，或按確認蓋於【${freePlot.label}】`;
    document.getElementById("placeBanner").classList.remove("hidden");
    UI.closeModal();
  }

  function confirmPlaceBuilding() {
    if (!placeMode) return;
    const def = D.buildings.find(x => x.id === placeMode.bId);
    const plotId = placeMode.plotId;
    if (!def || !VIL.canPlaceOnPlot(save, plotId, placeMode.moveUid)) {
      UI.toast("🚫 此地基無法建造，請選擇其他已解鎖空地基！");
      return;
    }
    const pObj = VIL.getPlotById(plotId);
    if (placeMode.moveUid) {
      const b = save.buildings.find(x => x.uid === placeMode.moveUid);
      if (b) b.plotId = plotId;
      UI.toast(`📦 【${def.name}】已搬遷至【${pObj ? pObj.label : plotId}】！`);
    } else {
      if (save.res.wood < placeMode.costW || save.res.meat < placeMode.costM) { UI.toast("木材或生肉不足！"); return; }
      save.res.wood -= placeMode.costW; save.res.meat -= placeMode.costM;
      const busySet = new Set(save.buildings.map(x => x.workerId).filter(Boolean));
      const freeHero = def.canGarrison
        ? (D.heroes.find(h => h.favBuilding === def.id && !busySet.has(h.id)) || D.heroes.find(h => !busySet.has(h.id)))
        : null;
      save.buildings.push({
        uid: "b_" + Date.now() + "_" + Math.floor(Math.random() * 99),
        id: def.id, plotId, x: 14, y: 14, lv: 1, pending: 0,
        workerId: freeHero ? freeHero.id : null, workerState: "working", slackGrace: 100, slackReason: "", boostTimer: 0, handoverCd: 0
      });
      UI.toast(`🏗️ 【${def.name}】已落成於【${pObj ? pObj.label : ""}】！${freeHero ? `👷 ${freeHero.name} 已自動進駐開工！` : ""}`, 4200);
    }
    if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(plotId, null, null, null, false);
    if (VIL.focusOnPlot) VIL.focusOnPlot(plotId);
    AUD.playSfx("coin");
    placeMode = null;
    selectedPlotId = null;
    document.getElementById("placeBanner").classList.add("hidden");
    document.getElementById("buildDrawer").classList.add("hidden");
    persist(); renderHudAndDocks(true);
  }

  // ==================== v0.8.0 寬敞全尺寸宣紙「犬村營建大圖鑑」彈窗（告別狹小底部抽屜！） ====================
  function openBuildBlueprintModal(preserveScroll) {
    const oldDr = document.getElementById("buildDrawer");
    if (oldDr) oldDr.classList.add("hidden");
    const targetPlot = selectedPlotId && VIL.canPlaceOnPlot(save, selectedPlotId, null) ? VIL.getPlotById(selectedPlotId) : null;
    const freeCnt = (D.VILLAGE_PLOTS || []).filter(p => VIL.canPlaceOnPlot(save, p.id, null)).length;

    const headHtml = `
      <div class="bpTabsBar">
        <button class="subTabBtn ${buildDrawerTab === "core" ? "active" : ""}" data-btab="core" type="button">🏛️ 軍政核心</button>
        <button class="subTabBtn ${buildDrawerTab === "civic" ? "active" : ""}" data-btab="civic" type="button">🏘️ 民生設施</button>
        <button class="subTabBtn ${buildDrawerTab === "decor" ? "active" : ""}" data-btab="decor" type="button">🌸 山水園林</button>
      </div>
      <div class="bpPlotBanner">
        <span>${targetPlot
          ? `📍 指定落成地基：【<b>${targetPlot.label}</b>】— 點選任一建築立即落成！`
          : `🏞️ 目前可用空地基：<b>${freeCnt}</b> 處（點擊「選地興建」將回到地圖亮起全部可建地基）`}</span>
        <span>現有：🪵${Math.floor(save.res.wood)} · 🍖${Math.floor(save.res.meat)}</span>
      </div>
    `;

    let bodyHtml = "";
    if (buildDrawerTab === "decor") {
      const owned = new Set(save.villageDecors || []);
      bodyHtml = `<div class="bpModalGrid">${(D.VILLAGE_DECORS || []).map(dec => {
        const has = owned.has(dec.id);
        const ok = !has && save.res.wood >= dec.wood;
        return `<div class="bpModalCard ${has ? "owned" : ""}">
          <div class="bpCardHead">
            <div class="bpCardTitle">${dec.ico} ${dec.name}</div>
            <span class="bpStateBadge ${has ? "built" : ""}">${has ? "✅ 已佈置" : "永久景觀"}</span>
          </div>
          <div class="bpArtFrame">
            <img src="${dec.img}" alt="${dec.name}" onerror="this.style.display='none'">
            <span class="bpProsPill">🏯 繁榮度 +${dec.pros}</span>
          </div>
          <div class="bpDescFull">${dec.desc}</div>
          <div class="bpCostRow">
            <span class="${save.res.wood >= dec.wood || has ? "ok" : "lack"}">🪵 木材 ${dec.wood}</span>
          </div>
          <button class="mBtn ${has ? "" : (ok ? "jade" : "poor")}" data-decor-buy="${dec.id}" type="button" ${has ? "disabled" : ""}>${has ? "✅ 已完成佈置" : "🌸 佈置此景觀"}</button>
        </div>`;
      }).join("")}</div>`;
    } else {
      const list = D.buildings.filter(d => d.cat === buildDrawerTab);
      bodyHtml = `<div class="bpModalGrid">${list.map(def => {
        const ex = !def.multi ? save.buildings.find(b => b.id === def.id) : null;
        const builtCnt = save.buildings.filter(b => b.id === def.id).length;
        const maxBLv = D.MAX_BUILDING_LV || 3;
        const isMaxB = !!(ex && (ex.lv || 1) >= maxBLv);
        const upC = ex && !isMaxB ? buildingUpgradeCost(ex) : { w: def.wood, m: def.meat, iron: 0, fur: 0 };
        const cw = upC.w, cm = upC.m, ci = upC.iron || 0, cf = upC.fur || 0;
        const okW = save.res.wood >= cw, okM = save.res.meat >= cm, okI = (save.res.iron || 0) >= ci, okF = (save.res.fur || 0) >= cf;
        const ok = !isMaxB && okW && okM && okI && okF;
        const artSrc = (ex && ex.lv >= 3 && def.imgLv3) ? def.imgLv3 : def.img;
        const subBadge = isMaxB ? `👑 Lv.${maxBLv} 滿級` : (ex ? `已建 Lv.${ex.lv}/${maxBLv}` : (builtCnt > 0 ? `已蓋 ${builtCnt} 棟` : def.actionLabel));
        const nextPreview = ex && !isMaxB ? (ex.lv === 1 ? def.lv2Desc : def.lv3Desc) : "";
        const btnTxt = isMaxB ? `✨ Lv.${maxBLv} 已滿級（日後逐步開放）` : (ex ? `⬆️ 升級至 Lv.${ex.lv + 1}` : (targetPlot ? `🏗️ 立即蓋於【${targetPlot.label}】` : "📍 選地興建"));
        return `<div class="bpModalCard ${ex || builtCnt > 0 ? "owned" : ""}">
          <div class="bpCardHead">
            <div class="bpCardTitle">${def.ico} ${def.name}</div>
            <span class="bpStateBadge ${ex || builtCnt > 0 ? "built" : ""}">${subBadge}</span>
          </div>
          <div class="bpArtFrame">
            <img src="${artSrc}" alt="${def.name}" onerror="this.style.display='none'">
            <span class="bpProsPill">🏯 繁榮度 +${def.prosperity}</span>
          </div>
          <div class="bpDescFull"><b>【${def.actionLabel}】</b>${def.desc}${nextPreview ? `<div class="txtGood" style="margin-top:3px">✨ 升 Lv.${ex.lv + 1} 解鎖：${nextPreview}</div>` : ""}</div>
          <div class="bpCostRow">
            ${isMaxB ? `<span class="ok">✅ 目前版本已達上限 Lv.${maxBLv}</span>` : `
              <span class="${okW ? "ok" : "lack"}">🪵 木材 ${cw}</span>
              ${cm > 0 ? `<span class="${okM ? "ok" : "lack"}">🍖 生肉 ${cm}</span>` : ""}
              ${ci > 0 ? `<span class="${okI ? "ok" : "lack"}">🔩 鐵礦 ${ci}</span>` : ""}
              ${cf > 0 ? `<span class="${okF ? "ok" : "lack"}">🐾 獸皮 ${cf}</span>` : ""}
            `}
          </div>
          <button class="mBtn ${isMaxB ? "" : (ok ? "jade" : "poor")}" data-bid="${def.id}" data-bw="${cw}" data-bm="${cm}" type="button" ${isMaxB ? "disabled" : ""}>${btnTxt}</button>
        </div>`;
      }).join("")}</div>`;
    }

    UI.openModal("🏗️ 犬村營建大圖鑑・規劃山水家園", `${headHtml}${bodyHtml}`, (body) => {
      body.querySelectorAll("[data-btab]").forEach(btn => UI.onTap(btn, () => {
        buildDrawerTab = btn.dataset.btab;
        openBuildBlueprintModal(false);
      }));
      body.querySelectorAll("[data-decor-buy]").forEach(btn => UI.onTap(btn, () => {
        const dec = (D.VILLAGE_DECORS || []).find(d => d.id === btn.dataset.decorBuy);
        if (!dec) return;
        save.villageDecors = save.villageDecors || [];
        if (save.villageDecors.includes(dec.id)) return;
        if (save.res.wood < dec.wood) { UI.toast(`木材不足 🪵${dec.wood}！`); return; }
        save.res.wood -= dec.wood;
        save.villageDecors.push(dec.id);
        AUD.playSfx("coin");
        if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(0.45, 0.64, 0, 0, true);
        persist(); openBuildBlueprintModal(true); renderHudAndDocks(true);
        pushLog(`🌸 園林升級：完成【${dec.ico}${dec.name}】，繁榮度 +${dec.pros}！`);
        UI.toast(`✨ 已佈置【${dec.ico}${dec.name}】！犬村景緻煥然一新，繁榮度 +${dec.pros}！`, 4400);
      }));
      body.querySelectorAll("[data-bid]").forEach(btn => {
        UI.onTap(btn, () => {
          const def = D.buildings.find(x => x.id === btn.dataset.bid);
          const ex = !def.multi ? save.buildings.find(b => b.id === def.id) : null;
          const maxBLv = D.MAX_BUILDING_LV || 3;
          if (ex) {
            if ((ex.lv || 1) >= maxBLv) { UI.toast(`✨ 【${def.name}】已達目前上限 Lv.${maxBLv}（未來版本將逐步開放更高階）！`); return; }
            const c = buildingUpgradeCost(ex);
            if (save.res.wood < c.w || save.res.meat < c.m || (save.res.iron || 0) < c.iron || (save.res.fur || 0) < c.fur) {
              UI.toast(`資源不足！升級需 🪵${c.w} 🍖${c.m}${c.iron ? ` 🔩${c.iron}` : ""}${c.fur ? ` 🐾${c.fur}` : ""}`);
              return;
            }
            save.res.wood -= c.w; save.res.meat -= c.m; save.res.iron -= c.iron; save.res.fur -= c.fur;
            ex.lv++; AUD.playSfx("coin");
            const evolved = ex.lv === 3;
            if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(ex.plotId, null, null, null, evolved);
            persist(); openBuildBlueprintModal(true); renderHudAndDocks(true);
            UI.toast(evolved ? `✨ 【${def.name}】達滿級 Lv.3！解鎖終極外觀與強化！` : `⬆️ 【${def.name}】升至 Lv.${ex.lv}！`);
          } else {
            if (save.res.wood < def.wood || save.res.meat < def.meat) { UI.toast("木材或生肉不足！"); return; }
            startPlaceBuilding(def.id, null, def.wood, def.meat, targetPlot ? targetPlot.id : null);
          }
        });
      });
    }, false, !!preserveScroll);
  }
  function renderBuildDrawer() { openBuildBlueprintModal(false); }

  function buildingUpgradeCost(bObj) {
    const def = D.buildings.find(x => x.id === bObj.id);
    const lv = bObj.lv || 1;
    // v0.9.0 節制曲線：Lv.1→2 需 2.4× 木肉＋鐵礦；Lv.2→3 需 5.0× 木肉＋鐵礦＋獸皮（日後開放 Lv.4+ 沿用平滑倍率）
    const mul = lv === 1 ? 2.4 : (lv === 2 ? 5.0 : 5.0 + (lv - 2) * 3.0);
    const w = Math.round(def.wood * mul);
    const m = Math.round(def.meat * mul);
    const iron = Math.max(12, Math.round(def.wood * (lv === 1 ? 0.35 : 0.80)));
    const fur = lv >= 2 ? 3 : 0;
    return { def, w, m, iron, fur };
  }
  function makeBuildingUpgradeBtnHtml(bObj) {
    if (!bObj) return "";
    const maxBLv = D.MAX_BUILDING_LV || 3;
    if ((bObj.lv || 1) >= maxBLv) {
      return `<button id="btnUpBldg" class="mBtn" type="button" disabled>👑 Lv.${maxBLv} 滿級（預留擴充）</button>`;
    }
    const { def, w, m, iron, fur } = buildingUpgradeCost(bObj);
    const ok = save.res.wood >= w && save.res.meat >= m && (save.res.iron || 0) >= iron && (save.res.fur || 0) >= fur;
    const evolveHint = (!def.multi && bObj.lv === 2) ? "✨外觀進化" : "";
    return `<button id="btnUpBldg" class="mBtn jade ${ok ? "" : "poor"}" type="button">⬆️ 升Lv.${bObj.lv + 1}${evolveHint} (🪵${w}${m ? ` 🍖${m}` : ""}${iron ? ` 🔩${iron}` : ""}${fur ? ` 🐾${fur}` : ""})</button>`;
  }
  function bindBuildingUpgradeBtn(body, bObj, onReopen) {
    const btn = body.querySelector("#btnUpBldg");
    if (!btn || !bObj) return;
    UI.onTap(btn, () => {
      const maxBLv = D.MAX_BUILDING_LV || 3;
      if ((bObj.lv || 1) >= maxBLv) { UI.toast(`👑 已達目前版本建築上限 Lv.${maxBLv}（未來版本逐步開放）！`); return; }
      const { def, w, m, iron, fur } = buildingUpgradeCost(bObj);
      if (save.res.wood < w || save.res.meat < m || (save.res.iron || 0) < iron || (save.res.fur || 0) < fur) {
        UI.toast(`需要 🪵${w} 木材${m ? ` ＋ 🍖${m} 生肉` : ""}${iron ? ` ＋ 🔩${iron} 鐵礦` : ""}${fur ? ` ＋ 🐾${fur} 獸皮` : ""}！`);
        return;
      }
      save.res.wood -= w; save.res.meat -= m; save.res.iron -= iron; save.res.fur -= fur;
      bObj.lv++; AUD.playSfx("coin");
      const evolved = !def.multi && bObj.lv === 3;
      if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(bObj.plotId, null, null, null, evolved);
      persist(); renderHudAndDocks(true);
      UI.toast(evolved ? `✨ 【${def.name}】達滿級 Lv.3！解鎖終極豪華外觀與強化！` : `⬆️ 【${def.name}】升至 Lv.${bObj.lv}！`);
      if (typeof onReopen === "function") onReopen();
    });
  }

  // v0.5.1~v0.8.0 民生建築專屬視窗（高對比宣紙配色！）
  function openCivicBuildingModal(bObj) {
    const def = D.buildings.find(x => x.id === bObj.id);
    if (!def) return;
    const pros = computeVillageProsperity();
    const refundW = Math.round(def.wood * 0.6);
    let extraActionHtml = "";
    if (bObj.id === "market") {
      extraActionHtml = `
        <div class="cardPanel">
          <b>🏮 犬村市集・骨頭補給與商貿交換</b>
          <div class="txtMuted" style="font-size:12px;margin-top:3px">現有：🦴${Math.floor(save.res.snacks || 0)} 骨頭｜🪵${Math.floor(save.res.wood)} 木｜🍖${Math.floor(save.res.meat)} 肉｜🔩${Math.floor(save.res.iron)} 鐵</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
            <button id="btnBuySnackMeat" class="mBtn amber" type="button">🦴 買 3 骨頭 (🍖15)</button>
            <button id="btnBuySnackWood" class="mBtn jade" type="button">🦴 買 3 骨頭 (🪵18)</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
            <button id="btnTradeWoodMeat" class="mBtn" type="button">🔄 木換肉：🪵40 → 🍖20</button>
            <button id="btnTradeWoodIron" class="mBtn" type="button">🔄 木換鐵：🪵40 → 🔩15</button>
          </div>
        </div>
      `;
    } else if (bObj.id === "onsen") {
      const festRem = Math.ceil(save.villageOnsenBoost || 0);
      const slackCnt = save.buildings.filter(x => x.workerState === "slacking").length;
      extraActionHtml = `
        <div class="cardPanel">
          <b>♨️ 露天犬湯・溫泉祭與點心台</b>
          <div class="txtGood" style="font-size:12px;margin-top:3px">
            ${festRem > 0 ? `🔥 溫泉祭進行中：全村產量 1.5×（剩 ${festRem} 秒）` : "舉辦溫泉祭可立即讓全村建築產量 1.5×（180 秒），並喚醒全部摸魚武將進入爆幹勁！"}
            ${slackCnt > 0 ? `（目前有 ${slackCnt} 位摸魚武將可一鍵喚醒！）` : ""}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
            <button id="btnOnsenFestival" class="mBtn amber" type="button">♨️ 全村溫泉祭 1.5× (🐾3)</button>
            <button id="btnOnsenSnack" class="mBtn jade" type="button">🦴 泡湯領 3 骨頭 (🐾2)</button>
          </div>
        </div>
      `;
    } else if (bObj.id === "dorm") {
      const dormCnt = save.buildings.filter(x => x.id === "dorm").length;
      const ragePct = Math.min(30, dormCnt * 10);
      extraActionHtml = `
        <div class="cardPanel">
          <b>🛏️ 武將宿舍加成：目前共 ${dormCnt} 棟宿舍</b><br>
          <div class="txtGold" style="font-size:12.5px;margin-top:4px">
            🔥 <b>戰場開局魔氣加成：全體輸出武將部署即自帶 +${ragePct}% 魔氣</b>（每棟 +10%，最高 +30%）！
          </div>
          <small class="txtMuted">並大幅降低全村武將摸魚機率，同時提供高額繁榮度！</small>
        </div>
      `;
    } else if (bObj.id === "teahouse") {
      const teaCnt = save.buildings.filter(x => x.id === "teahouse").length;
      const goldPct = Math.min(12, teaCnt * 4);
      extraActionHtml = `
        <div class="cardPanel">
          <b>🍵 桃花茶亭・軍師品茶與戰術增益（共 ${teaCnt} 棟）</b>
          <div class="txtGood" style="font-size:12px;margin-top:4px">
            • <b>被動加成</b>：出征殺敵銅錢 <b>+${goldPct}%</b>（每棟 +4%，最高 +12%）＋ 提高戰中錦囊出現史詩金卡機率！<br>
            • <b>下場錦囊免費重抽</b>：${save.teahouseReroll ? `<span class="txtGold">✅ 已就緒（下場錦囊可免費重抽 1 次！）</span>` : "尚未品茶悟道"}
          </div>
          <div style="margin-top:8px">
            <button id="btnTeaMeditate" class="mBtn jade" type="button">🍵 品茶悟道：免費錦囊重抽＋學問內政經驗 (🪵12)</button>
          </div>
        </div>
      `;
    }

    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>${def.ico} ${def.name} Lv.${bObj.lv}</b><br><small>目前城鎮：${pros.tier.name}（繁榮 ${pros.score} · 全村產量+${Math.round(pros.tier.bonus * 100)}%）</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            ${makeBuildingUpgradeBtnHtml(bObj)}
            <button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>
            <button id="btnDemolishB" class="mBtn danger" type="button">🔨 拆除(+🪵${refundW})</button>
          </div>
        </div>
      </div>
      ${extraActionHtml}
    `;
    UI.openModal(`${def.ico} ${def.name}・模擬犬村建設`, html, (body) => {
      bindGarrisonBar(body, bObj, () => openCivicBuildingModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openCivicBuildingModal(bObj));
      UI.onTap(body.querySelector("#btnMoveB"), () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnDemolishB"), () => {
        if (!confirm(`確定拆除【${def.name}】並回收 🪵+${refundW} 木材嗎？`)) return;
        save.buildings = save.buildings.filter(x => x.uid !== bObj.uid);
        save.res.wood += refundW;
        AUD.playSfx("coin"); persist(); UI.closeModal(); renderHudAndDocks(true);
        UI.toast(`🔨 已拆除【${def.name}】，回收 🪵+${refundW}`);
      });
      const bsm = body.querySelector("#btnBuySnackMeat");
      if (bsm) UI.onTap(bsm, () => {
        if (save.res.meat < 15) { UI.toast("生肉不足 🍖15"); return; }
        save.res.meat -= 15; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 購得 3 份叫工骨頭！"); openCivicBuildingModal(bObj);
      });
      const bsw = body.querySelector("#btnBuySnackWood");
      if (bsw) UI.onTap(bsw, () => {
        if (save.res.wood < 18) { UI.toast("木材不足 🪵18"); return; }
        save.res.wood -= 18; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 購得 3 份叫工骨頭！"); openCivicBuildingModal(bObj);
      });
      const twm = body.querySelector("#btnTradeWoodMeat");
      if (twm) UI.onTap(twm, () => {
        if (save.res.wood < 40) { UI.toast("木材不足 🪵40"); return; }
        save.res.wood -= 40; save.res.meat += 20; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🔄 市集商貿成交：🪵40 → 🍖+20 生肉！"); openCivicBuildingModal(bObj);
      });
      const twi = body.querySelector("#btnTradeWoodIron");
      if (twi) UI.onTap(twi, () => {
        if (save.res.wood < 40) { UI.toast("木材不足 🪵40"); return; }
        save.res.wood -= 40; save.res.iron += 15; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🔄 市集商貿成交：🪵40 → 🔩+15 鐵礦！"); openCivicBuildingModal(bObj);
      });
      const osn = body.querySelector("#btnOnsenSnack");
      if (osn) UI.onTap(osn, () => {
        if (isFacilityBlocked(bObj, "onsen")) return;
        if (save.res.fur < 2) { UI.toast("獸皮不足 🐾2"); return; }
        save.res.fur -= 2; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("♨️ 泡湯舒暢！領取 🦴+3 骨頭！"); openCivicBuildingModal(bObj);
      });
      const ofest = body.querySelector("#btnOnsenFestival");
      if (ofest) UI.onTap(ofest, () => {
        if (isFacilityBlocked(bObj, "onsen")) return;
        if (save.res.fur < 3) { UI.toast("獸皮不足 🐾3"); return; }
        save.res.fur -= 3;
        save.villageOnsenBoost = 180;
        let woke = 0;
        save.heroStartRage = save.heroStartRage || {};
        for (const bd of save.buildings) {
          if (bd.workerState === "slacking") {
            bd.workerState = "working";
            bd.slackGrace = 240;
            bd.boostTimer = 180;
            bd.handoverCd = 0;
            bd.slackReason = "";
            const wh = D.heroes.find(x => x.id === bd.workerId);
            if (wh && !wh.isSupport) save.heroStartRage[wh.id] = 50;
            woke++;
          }
        }
        AUD.playSfx("coin");
        if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(bObj.plotId, null, null, null, true);
        persist(); renderHudAndDocks(true);
        const msg = `♨️ 全村溫泉祭開啟！180 秒全村產量 1.5×${woke ? `，並喚醒 ${woke} 位摸魚武將進入 2.0× 爆幹勁！` : "！"}`;
        pushLog(msg); UI.toast(msg, 5000);
        openCivicBuildingModal(bObj);
      });
      const teaBtn = body.querySelector("#btnTeaMeditate");
      if (teaBtn) UI.onTap(teaBtn, () => {
        if (isFacilityBlocked(bObj, "teahouse")) return;
        if (save.res.wood < 12) { UI.toast("木材不足 🪵12"); return; }
        save.res.wood -= 12;
        save.teahouseReroll = true;
        addLifeXp("scholar", 35);
        addLifeXp("govern", 35);
        AUD.playSfx("coin");
        persist(); renderHudAndDocks(true);
        UI.toast("🍵 品茶悟道完成！學問＆內政經驗 +35，下場戰中錦囊享免費重抽 1 次！", 4600);
        openCivicBuildingModal(bObj);
      });
    });
  }

  // ==================== ⚒️ 百煉鍛造坊（嚴格建築解鎖＋定向打造＋指定部位精良券＋神話重鑄！） ====================
  function rollForgedEquipmentFromUnlocked(opts) {
    opts = opts || {};
    const sk = getLifeSkillInfo("smith");
    const unlockedTpls = D.EQUIP_TEMPLATES.filter(t => save.blueprints.includes(t.id));
    let poolBase = unlockedTpls.length ? unlockedTpls : D.EQUIP_TEMPLATES.filter(t => t.starter);

    let tpl = null;
    if (opts.exactTplId) {
      tpl = poolBase.find(t => t.id === opts.exactTplId) || D.EQUIP_TEMPLATES.find(t => t.id === opts.exactTplId);
    }
    if (!tpl) {
      if (opts.slot) {
        const bySlot = poolBase.filter(t => t.slot === opts.slot);
        if (bySlot.length) poolBase = bySlot;
      }
      if (opts.minRarity === "rare") {
        const noCommon = poolBase.filter(t => t.rarity !== "common");
        if (noCommon.length) poolBase = noCommon;
      }
      const legC = Math.min(40, (opts.minRarity === "rare" ? 12 : 6) + (sk.lv - 1) * 7.5);
      const epicC = Math.min(46, (opts.minRarity === "rare" ? 28 : 18) + (sk.lv - 1) * 7);
      const r = Math.random() * 100;
      const prefRar = r < legC ? "legend" : (r < legC + epicC ? "epic" : (opts.minRarity === "rare" || r < 76 ? "rare" : "common"));
      const byRar = poolBase.filter(t => t.rarity === prefRar);
      const src = byRar.length ? byRar : poolBase;
      tpl = src[Math.floor(Math.random() * src.length)];
    }

    const afxCount = (tpl.rarity === "legend" || tpl.rarity === "epic") ? 2 : 1;
    const pickedKeys = new Set(), random = [];
    const skillScale = 0.55 + (sk.lv - 1) * 0.11;
    for (let i = 0; i < afxCount; i++) {
      const cands = D.AFFIX_POOL.filter(a => !pickedKeys.has(a.key));
      const a = cands[Math.floor(Math.random() * cands.length)];
      pickedKeys.add(a.key);
      const raw = a.min + Math.random() * (a.max - a.min) * Math.min(1.1, skillScale + Math.random() * 0.35);
      random.push({ key: a.key, val: a.isInt ? Math.max(a.min, Math.round(raw)) : Number(raw.toFixed(2)) });
    }
    return {
      uid: "eq_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      tplId: tpl.id, name: tpl.name, slot: tpl.slot, ico: tpl.ico, rarity: tpl.rarity,
      star: 1, fixed: { ...tpl.fixed }, random
    };
  }

  function renderAffixHtml(item) {
    const maxStar = D.MAX_EQUIP_STAR || 3;
    const starLv = Math.min(maxStar, Math.max(1, (item && item.star) || 1));
    const starMul = (starLv === 1 ? 1.00 : (starLv === 2 ? 1.30 : 1.65)) * (item && item.rarity === "mythic" ? 1.35 : 1.0);
    const fixedStr = Object.entries((item && item.fixed) || {}).map(([k, v]) => {
      const def = D.AFFIX_POOL.find(a => a.key === k);
      const scaled = (k === "atk" || k === "solLife") ? Math.round(v * starMul) : Number((v * starMul).toFixed(3));
      return `<span class="affixFixed">固定 ${def ? def.label : k} ${def ? def.fmt(scaled) : scaled}</span>`;
    }).join(" · ");
    const randStr = ((item && item.random) || []).map(r => {
      const def = D.AFFIX_POOL.find(a => a.key === r.key);
      return `<span class="affixRand">隨機 ${def ? def.label : r.key} ${def ? def.fmt(r.val) : r.val}</span>`;
    }).join(" · ");
    return `${fixedStr}${randStr ? "<br>" + randStr : ""}`;
  }

  function openDupCompareModal(oldItem, newItem, onDone) {
    const sOld = getEquipStats(oldItem), sNew = getEquipStats(newItem);
    const diffLine = (k, lbl, pct) => {
      const a = sOld[k] || 0, b = sNew[k] || 0;
      if (!a && !b) return "";
      const d = b - a, fmt = v => pct ? `${Math.round(v * 100)}%` : `${v}`;
      const cls = d > 0 ? "diffUp" : (d < 0 ? "diffDown" : "diffEq");
      return `<div>${lbl}：${fmt(a)} → <b>${fmt(b)}</b> <span class="${cls}">(${d > 0 ? "+" + fmt(d) : (d < 0 ? fmt(d) : "持平")})</span></div>`;
    };
    const salvageIron = newItem.rarity === "legend" ? 18 : (newItem.rarity === "epic" ? 12 : 7);

    UI.openModal(`⚖️ 鍛造出同名裝備・新舊對比！`, `
      <div class="cmpGrid">
        <div class="cmpBox"><b>📦 倉庫舊裝 (★${oldItem.star})</b><div style="font-size:12px;margin-top:5px;line-height:1.5">${renderAffixHtml(oldItem)}</div></div>
        <div class="cmpBox newOne"><b>✨ 剛出爐新裝 (★1)</b><div style="font-size:12px;margin-top:5px;line-height:1.5">${renderAffixHtml(newItem)}</div></div>
      </div>
      <div class="cardPanel" style="font-size:12.5px;line-height:1.6">
        <b>📊 差異總覽：</b>
        ${diffLine("atk", "攻擊", false)}${diffLine("spd", "攻速", true)}${diffLine("crit", "暴擊", true)}${diffLine("critDmg", "暴傷", true)}
        ${diffLine("elemBonus", "剋屬傷", true)}${diffLine("shieldBonus", "碎盾傷", true)}${diffLine("bossBonus", "打王傷", true)}${diffLine("solLife", "犬兵秒數", false)}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btnKeepNew" class="mBtn jade" type="button">✨ 保留新裝（拆舊得 🔩+${salvageIron}）</button>
        <button id="btnKeepOld" class="mBtn amber" type="button">📦 保留舊裝（拆新得 🔩+${salvageIron}）</button>
      </div>
    `, (body) => {
      UI.onTap(body.querySelector("#btnKeepNew"), () => {
        newItem.star = oldItem.star;
        const holder = getItemHolder(oldItem.uid);
        save.bag = save.bag.filter(x => x.uid !== oldItem.uid);
        save.bag.unshift(newItem);
        if (holder) save.equipped[holder.id][newItem.slot] = newItem.uid;
        save.res.iron += salvageIron; persist();
        UI.toast(`✨ 已換成新裝並拆舊獲得 🔩+${salvageIron}！`);
        if (onDone) onDone();
      });
      UI.onTap(body.querySelector("#btnKeepOld"), () => {
        save.res.iron += salvageIron; persist();
        UI.toast(`🔨 已拆新裝，獲得 🔩+${salvageIron} 鐵礦！`);
        if (onDone) onDone();
      });
    });
  }

  function renderEquipThumbHtml(itemOrTpl, isSmall) {
    const tpl = (itemOrTpl && itemOrTpl.img)
      ? itemOrTpl
      : (D.EQUIP_TEMPLATES.find(t => t.id === (itemOrTpl && (itemOrTpl.tplId || itemOrTpl.id))) || itemOrTpl);
    const ico = (tpl && tpl.ico) || (itemOrTpl && itemOrTpl.ico) || "🗡️";
    const img = tpl && tpl.img;
    return `<span class="eqIconThumb${isSmall ? " sm" : ""}">${img ? `<img src="${img}" alt="${(tpl && tpl.name) || ""}" onerror="this.parentNode.textContent='${ico}'">` : ico}</span>`;
  }

  function openForgeModal(bObj, fTab) {
    fTab = fTab || "bag";
    const sk = getLifeSkillInfo("smith");
    const unlockedCnt = save.blueprints.length;
    const totalBp = D.EQUIP_TEMPLATES.length;
    const forgeDef = D.buildings.find(x => x.id === "forge");

    let bodyHtml = "";
    if (fTab === "bag") {
      const sortedBag = [...save.bag].sort((a, b) => {
        const ha = getItemHolder(a.uid) ? 1 : 0, hb = getItemHolder(b.uid) ? 1 : 0;
        if (ha !== hb) return ha - hb;
        const ord = { mythic: 0, legend: 1, epic: 2, rare: 3, common: 4 };
        return (ord[a.rarity] ?? 9) - (ord[b.rarity] ?? 9);
      });
      bodyHtml = `
        <div class="txtGold" style="margin:6px 0">🎒 神兵倉庫（${sortedBag.length} 件｜🔥神話火種：${Math.floor(save.res.mythicCores || 0)}｜★${D.MAX_EQUIP_STAR || 3} 絕世裝可於 Lv.3 鍛造坊昇華神話無雙！）</div>
        ${sortedBag.map(it => {
          const holder = getItemHolder(it.uid);
          const slotCfg = D.EQUIP_SLOTS[it.slot] || { name: "裝備" };
          const maxStar = D.MAX_EQUIP_STAR || 3;
          const starCosts = D.EQUIP_STAR_COSTS || [0, 25, 60];
          const nextStarCost = starCosts[it.star] || 60;
          const canAscend = it.rarity === "legend" && it.star >= maxStar;
          const isMythic = it.rarity === "mythic";
          const rarTag = isMythic ? `<span class="equippedTag mythicTag">🔥神話無雙</span>` : "";
          return `<div class="cardPanel rar-${it.rarity}" style="${holder ? "opacity:0.86" : ""}">
            <div class="cardRow">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
                ${renderEquipThumbHtml(it, false)}
                <div style="min-width:0">
                  <b>${it.name} ★${it.star}</b> <small>[${slotCfg.name}]</small> ${rarTag} ${holder ? `<span class="equippedTag">已裝備：${holder.name}</span>` : ""}<br>
                  <div style="font-size:11.5px;margin-top:2px;line-height:1.45">${renderAffixHtml(it)}</div>
                </div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end">
                ${canAscend
                  ? `<button class="mBtn amber ${bObj ? "" : "poor"}" data-asc-eq="${it.uid}" type="button">🔥昇華神話 (🔥1 🔩30)</button>`
                  : (isMythic
                    ? `<button class="mBtn purple ${bObj ? "" : "poor"}" data-reforge-eq="${it.uid}" type="button">🔥重鑄第3詞條 (🔥1 🪵50)</button>`
                    : (it.star < maxStar ? `<button class="mBtn ${bObj ? "" : "poor"}" data-up-eq="${it.uid}" type="button">升★${it.star + 1} (🔩${nextStarCost})</button>` : `<span class="equippedTag">★${maxStar}滿星</span>`))}
                ${!holder ? `<button class="mBtn danger ${bObj ? "" : "poor"}" data-del-eq="${it.uid}" type="button">🔨拆</button>` : ""}
              </div>
            </div>
          </div>`;
        }).join("")}
      `;
    } else {
      bodyHtml = `
        <div class="txtGold" style="margin:6px 0">📜 神兵製作圖圖鑑（已解鎖 ${unlockedCnt}/${totalBp}｜解鎖後可花費 🪵30 🔩18 定向打造指定神兵！）</div>
        ${D.EQUIP_TEMPLATES.map(tpl => {
          const has = save.blueprints.includes(tpl.id);
          return `<div class="cardPanel rar-${tpl.rarity} ${has ? "" : "bpLocked"}">
            <div class="cardRow">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
                ${renderEquipThumbHtml(tpl, false)}
                <div style="min-width:0">
                  <b>${tpl.name}</b> <small>[${D.EQUIP_SLOTS[tpl.slot].name}]</small>
                  ${has ? `<span class="equippedTag">✅已解鎖</span>` : `<span class="recBadge">🔒 掉落：${tpl.dropHint}</span>`}<br>
                  <small class="txtMuted">${tpl.desc}</small>
                </div>
              </div>
              ${has ? `<button class="mBtn jade ${bObj ? "" : "poor"}" data-craft-bp="${tpl.id}" type="button">🎯 定向打造 (🪵30 🔩18)</button>` : ""}
            </div>
          </div>`;
        }).join("")}
      `;
    }

    const slotOptions = Object.values(D.EQUIP_SLOTS).map(sl =>
      `<option value="${sl.id}" ${sl.id === forgeTicketSlot ? "selected" : ""}>${sl.ico}${sl.name}</option>`
    ).join("");

    const html = `
      ${bObj ? makeGarrisonBarHtml(bObj) : `
        <div class="garrisonBar slacking">
          <div class="cardRow">
            <div>
              <b>🔒 尚未興建【⚒️ 百煉鍛造坊】</b>
              <div class="txtBad" style="font-size:12px;margin-top:2px">沒蓋鍛造坊僅可檢視倉庫與圖鑑；打鐵、升星、拆裝、昇華與定向打造皆須先蓋好建築！</div>
            </div>
            <button id="btnGoBuildForge" class="mBtn amber" type="button">🏗️ 興建鍛造坊 (🪵${forgeDef.wood} 🍖${forgeDef.meat})</button>
          </div>
        </div>`}
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>⚒️ 工匠：【${sk.title} (Lv.${sk.lv})】</b>｜製作圖 <b>${unlockedCnt}/${totalBp}</b>｜🔥火種 <b>${Math.floor(save.res.mythicCores || 0)}</b><br>
            <small class="txtMuted">裝備精簡為 ★3 滿星（每星質變 +30%~+65%）；Lv.3 鍛造坊可將 ★3 絕世裝昇華為神話無雙！</small>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">
            <button id="btnDoForge" class="mBtn amber ${bObj ? "" : "poor"}" type="button">🔥 隨機鍛造 (🔩12 🪵8)</button>
            ${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveBldg" class="mBtn" type="button">📦 搬家</button>` : ""}
          </div>
        </div>
        ${save.res.forgeTickets > 0 ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:7px;border-top:1px solid rgba(150,106,60,0.28)">
            <span class="txtPurple" style="font-size:12px">🎫 精良+保底部位：</span>
            <select id="selForgeSlot" class="devSelectFull" style="width:auto;padding:5px 8px;font-size:12px">${slotOptions}</select>
            <button id="btnTicketForge" class="mBtn purple ${bObj ? "" : "poor"}" type="button">🎫 指定部位精良+鍛造 (${save.res.forgeTickets})</button>
          </div>` : ""}
      </div>
      <div class="subTabs">
        <button class="subTabBtn ${fTab === "bag" ? "active" : ""}" data-ftab="bag" type="button">🎒 裝備倉庫 (${save.bag.length})</button>
        <button class="subTabBtn ${fTab === "bp" ? "active" : ""}" data-ftab="bp" type="button">📜 製作圖冊・定向打造 (${unlockedCnt}/${totalBp})</button>
      </div>
      ${bodyHtml}
    `;
    UI.openModal("⚒️ 百煉鍛造坊・製作圖煉神兵", html, (body) => {
      body.querySelectorAll("[data-ftab]").forEach(b => UI.onTap(b, () => openForgeModal(bObj, b.dataset.ftab)));
      bindGarrisonBar(body, bObj, () => openForgeModal(bObj, fTab));
      const goBuild = body.querySelector("#btnGoBuildForge");
      if (goBuild && forgeDef) UI.onTap(goBuild, () => {
        if (save.res.wood < forgeDef.wood || save.res.meat < forgeDef.meat) {
          UI.toast(`資源不足！興建鍛造坊需要 🪵${forgeDef.wood} ＋ 🍖${forgeDef.meat}`);
          return;
        }
        startPlaceBuilding("forge", null, forgeDef.wood, forgeDef.meat);
      });
      const slotSel = body.querySelector("#selForgeSlot");
      if (slotSel) slotSel.onchange = () => { forgeTicketSlot = slotSel.value; };

      const finishForge = (newItem, label) => {
        const dup = save.bag.find(x => x.tplId === newItem.tplId);
        if (dup) { persist(); renderHudAndDocks(true); openDupCompareModal(dup, newItem, () => openForgeModal(bObj, "bag")); }
        else { save.bag.unshift(newItem); persist(); renderHudAndDocks(true); UI.toast(`${label}【${newItem.ico}${newItem.name}】！`); openForgeModal(bObj, "bag"); }
      };

      const doForge = (useTicket) => {
        if (isFacilityBlocked(bObj, "forge")) return;
        if (useTicket) {
          if (save.res.forgeTickets <= 0) return;
          save.res.forgeTickets--;
          AUD.playSfx("forge"); addLifeXp("smith", 38);
          finishForge(rollForgedEquipmentFromUnlocked({ minRarity: "rare", slot: forgeTicketSlot }), "🎫 指定部位精良+打造出");
        } else {
          if (save.res.iron < 12 || save.res.wood < 8) { UI.toast("需要 🔩12 鐵礦 ＋ 🪵8 木材！"); return; }
          save.res.iron -= 12; save.res.wood -= 8;
          AUD.playSfx("forge"); addLifeXp("smith", 34);
          finishForge(rollForgedEquipmentFromUnlocked(), "🔥 依製作圖打造出");
        }
      };
      UI.onTap(body.querySelector("#btnDoForge"), () => doForge(false));
      const tf = body.querySelector("#btnTicketForge"); if (tf) UI.onTap(tf, () => doForge(true));
      bindBuildingUpgradeBtn(body, bObj, () => openForgeModal(bObj, fTab));
      const mv = body.querySelector("#btnMoveBldg"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));

      body.querySelectorAll("[data-craft-bp]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const tplId = btn.dataset.craftBp;
        if (!save.blueprints.includes(tplId)) { UI.toast("尚未解鎖此製作圖！"); return; }
        if (save.res.wood < 30 || save.res.iron < 18) { UI.toast("定向打造需要 🪵30 木材 ＋ 🔩18 鐵礦！"); return; }
        save.res.wood -= 30; save.res.iron -= 18;
        AUD.playSfx("forge"); addLifeXp("smith", 42);
        finishForge(rollForgedEquipmentFromUnlocked({ exactTplId: tplId }), "🎯 定向打造出");
      }));

      body.querySelectorAll("[data-up-eq]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const maxStar = D.MAX_EQUIP_STAR || 3;
        const starCosts = D.EQUIP_STAR_COSTS || [0, 25, 60];
        const it = save.bag.find(x => x.uid === btn.dataset.upEq);
        if (!it || it.star >= maxStar) { UI.toast(`已達滿星 ★${maxStar}！`); return; }
        const cost = starCosts[it.star] || 60;
        if (save.res.iron < cost) { UI.toast(`鐵礦不足 🔩${cost}`); return; }
        save.res.iron -= cost; it.star++; addLifeXp("smith", 24); AUD.playSfx("forge");
        persist(); renderHudAndDocks(true); UI.toast(`✨ 【${it.name}】躍升至 ★${it.star}/${maxStar}（主屬大幅強化）！`); openForgeModal(bObj, "bag");
      }));
      body.querySelectorAll("[data-asc-eq]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const maxStar = D.MAX_EQUIP_STAR || 3;
        if ((bObj.lv || 1) < 3) { UI.toast("🔒 需將【⚒️ 百煉鍛造坊】升至 Lv.3 才可進行神話昇華！"); return; }
        const it = save.bag.find(x => x.uid === btn.dataset.ascEq);
        if (!it || it.rarity !== "legend" || it.star < maxStar) return;
        if ((save.res.mythicCores || 0) < 1) { UI.toast("🔥 神話火種不足！通關無盡裂隙每 3 層或於主公府軍功兌換！"); return; }
        if (save.res.iron < 30) { UI.toast("🔩 鐵礦不足 30！"); return; }
        save.res.mythicCores--; save.res.iron -= 30;
        it.rarity = "mythic";
        const usedKeys = new Set((it.random || []).map(r => r.key));
        const pool = D.AFFIX_POOL.filter(a => !usedKeys.has(a.key));
        if (pool.length) {
          const pick = pool.find(a => a.key === "atkPct") || pool[Math.floor(Math.random() * pool.length)];
          it.random = [...(it.random || []), { key: pick.key, val: pick.isInt ? pick.max : Number(pick.max.toFixed(2)) }];
        }
        addLifeXp("smith", 55); AUD.playSfx("ascend");
        persist(); renderHudAndDocks(true);
        UI.toast(`🔥 神話降臨！【${it.name}】昇華為神話無雙金紅神兵（主屬1.3×＋第3頂配詞條）！`, 5200);
        openForgeModal(bObj, "bag");
      }));
      body.querySelectorAll("[data-reforge-eq]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const it = save.bag.find(x => x.uid === btn.dataset.reforgeEq);
        if (!it || it.rarity !== "mythic") return;
        if ((save.res.mythicCores || 0) < 1 || save.res.wood < 50) { UI.toast("重鑄神話第 3 詞條需要 🔥1 神話火種 ＋ 🪵50 木材！"); return; }
        it.random = it.random || [];
        const baseKeys = new Set(it.random.slice(0, 2).map(r => r.key));
        const oldKey = it.random[2] ? it.random[2].key : "";
        const cands = D.AFFIX_POOL.filter(a => !baseKeys.has(a.key) && a.key !== oldKey);
        if (!cands.length) { UI.toast("已無其他可重鑄詞條"); return; }
        save.res.mythicCores--; save.res.wood -= 50;
        const pick = cands[Math.floor(Math.random() * cands.length)];
        const valRaw = pick.min + (pick.max - pick.min) * (0.85 + Math.random() * 0.15);
        const rolled = { key: pick.key, val: pick.isInt ? Math.max(pick.min, Math.round(valRaw)) : Number(valRaw.toFixed(2)) };
        if (it.random.length >= 3) it.random[2] = rolled;
        else it.random.push(rolled);
        addLifeXp("smith", 40); AUD.playSfx("forge");
        persist(); renderHudAndDocks(true);
        UI.toast(`🔥 神話重鑄成功！【${it.name}】第 3 詞條 → ${pick.label} ${pick.fmt(rolled.val)}！`, 4800);
        openForgeModal(bObj, "bag");
      }));
      body.querySelectorAll("[data-del-eq]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const it = save.bag.find(x => x.uid === btn.dataset.delEq);
        if (!it) return;
        const got = it.rarity === "mythic" ? 32 : (it.rarity === "legend" ? 18 : (it.rarity === "epic" ? 12 : 7));
        save.bag = save.bag.filter(x => x.uid !== it.uid); save.res.iron += got; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🔨 拆除【${it.name}】獲得 🔩+${got}`); openForgeModal(bObj, "bag");
      }));
    });
  }

  // ==================== 🥋 v0.8.0 武將培養大廳（記住橫向捲軸＋全軍一鍵整軍＋SVG 連線互斥雙流派技能樹！） ====================
  let lastHeroStripScroll = 0;

  function openHeroCultivateModal(bObj, preserveScroll) {
    // 記憶目前武將條橫向捲軸位置，切換武將或點技能絕不再跳回第一隻！
    const prevStrip = document.querySelector("#modalBody .heroRosterStrip");
    if (prevStrip) lastHeroStripScroll = prevStrip.scrollLeft;

    const sk = getLifeSkillInfo("scholar");
    const acadLv = bObj ? (bObj.lv || 1) : 1;
    const acadDisc = acadLv >= 3 ? 0.22 : (acadLv >= 2 ? 0.12 : 0);
    const disc = Math.max(0.62, 1 - Math.min(0.16, (sk.lv - 1) * 0.04) - acadDisc);
    const roles = ["全部", "群攻", "碎盾", "破甲", "對空", "控場", "法師", "輔助"];
    const elems = ["全部", "fire", "ice", "wind", "earth", "thunder", "light"];
    const acadDef = D.buildings.find(x => x.id === "academy");

    const facTabs = ["本國", "蜀漢", "曹魏", "東吳", "客卿", "全部"];
    const facMap = { "蜀漢": "shu", "曹魏": "wei", "東吳": "wu", "客卿": "neutral" };
    const filtered = D.heroes.filter(h => {
      const fOk = heroMgrFaction === "全部" ? true
        : (heroMgrFaction === "本國" ? (h.faction === save.faction || h.faction === "neutral") : h.faction === facMap[heroMgrFaction]);
      return fOk && (heroMgrFilter === "全部" || h.role === heroMgrFilter) && (heroMgrElem === "全部" || h.elem === heroMgrElem);
    });
    if (!filtered.some(x => x.id === heroMgrId) && filtered.length) heroMgrId = filtered[0].id;
    const h = D.heroes.find(x => x.id === heroMgrId) || D.heroes[0];
    const st = getHeroFullStats(h.id, 1);
    const maxHeroLv = D.MAX_HERO_LV || 5;
    const heroLvCosts = D.HERO_LV_COSTS || [0, 45, 95, 175, 280];
    const isMaxLv = st.metaLv >= maxHeroLv;
    const lvCost = Math.round((heroLvCosts[st.metaLv] || 280) * disc);
    const eqRec = save.equipped[h.id] || {};
    const lifeSk = D.LIFE_SKILLS[h.lifeSkill];

    const recItems = {};
    for (const slot of Object.keys(D.EQUIP_SLOTS)) {
      const cands = save.bag.filter(x => x.slot === slot && (!getItemHolder(x.uid) || getItemHolder(x.uid).id === h.id));
      cands.sort((a, b) => scoreEquipForHero(b, h) - scoreEquipForHero(a, h));
      recItems[slot] = cands[0] || null;
    }

    // 計算單將或全軍已點技能
    const learnBranchForHero = (heroObj, branchCode) => {
      const order = ["root", `${branchCode.toLowerCase()}1`, `${branchCode.toLowerCase()}2`, `${branchCode.toLowerCase()}3`];
      let learned = 0, spent = 0;
      for (const nid of order) {
        const chk = CALC.canLearnTalentNode(save, heroObj.id, nid);
        if (!chk.ok) continue;
        const nd = heroObj.tree.find(x => x.id === nid);
        if (!nd) continue;
        const c = Math.round(nd.cost * disc);
        if (save.res.meat < c) break;
        save.res.meat -= c;
        save.talents[heroObj.id] = save.talents[heroObj.id] || [];
        save.talents[heroObj.id].push(nid);
        learned++; spent += c;
      }
      return { learned, spent };
    };

    let bodySection = "";
    if (heroMgrTab === "stats") {
      const showSrc = heroMgrSkin === "demon" ? h.imgDemon : (heroMgrSkin === "casual" ? h.imgCasual : h.imgBattle);
      const rb = D.ROLE_BADGES && D.ROLE_BADGES[h.role];
      bodySection = `
        <div class="heroShowcaseWrap">
          <div class="heroShowcaseFrame ${heroMgrSkin === "demon" ? "isDemon" : ""}">
            <img src="${showSrc}" alt="${h.fullName}" onerror="this.src='${h.imgBattle}'">
          </div>
          <div>
            <div class="txtGold" style="font-size:15.5px">${h.fullName} ${D.elemBadgeHtml(h.elem)} ${rb ? `<span class="equippedTag">${rb.ico}${h.role}</span>` : ""}</div>
            <div style="font-size:12px;margin-top:3px"><b>${h.role}</b>・${rangeBadgeText(h)}｜階級 <b>【${st.metaRankTitle}】Lv.${st.metaLv}/${maxHeroLv}</b>｜${lifeSk.name}</div>
            <div class="txtMuted" style="font-size:11px;margin-top:1px">精簡 5 階質變突破：每階攻+4 / 總攻+12% / 暴+2%（滿階共 +48% 總攻＋8% 暴擊！）</div>
            <div class="skinPillRow">
              <button class="skinPillBtn ${heroMgrSkin === "battle" ? "active" : ""}" data-hskin="battle" type="button">⚔️ 戰甲</button>
              <button class="skinPillBtn demonBtn ${heroMgrSkin === "demon" ? "active" : ""}" data-hskin="demon" type="button">🩸 魔化形態</button>
              <button class="skinPillBtn ${heroMgrSkin === "casual" ? "active" : ""}" data-hskin="casual" type="button">🏡 犬村便服</button>
            </div>
            <div style="margin-top:7px">
              ${isMaxLv
                ? `<button id="btnTrainLv" class="mBtn" type="button" disabled>👑 已達無雙滿階 Lv.${maxHeroLv}</button>`
                : `<button id="btnTrainLv" class="mBtn jade ${(!bObj || save.res.meat < lvCost) ? "poor" : ""}" type="button">${bObj ? `🍖 突破至【${(D.HERO_RANK_TITLES || [])[st.metaLv] || "Lv." + (st.metaLv + 1)}】Lv.${st.metaLv + 1} (🍖${lvCost})` : `🔒 需先蓋演武院 (🍖${lvCost})`}</button>`}
            </div>
          </div>
        </div>
        <div class="cardPanel">
          <div class="statGrid">
            ${h.isSupport ? `
              <div class="statCell"><small>全隊攻擊光環 (含培養/裝/天賦)</small><b>+${Math.round(st.supAura * 100)}%</b></div>
              <div class="statCell"><small>全隊暴擊光環</small><b>+${Math.round(st.supAuraCrit * 100)}%</b></div>
              <div class="statCell"><small>後勤出車冷卻 / 移速</small><b>${st.supSolCd}s / ${st.supSolSpd}x</b></div>
              <div class="statCell"><small>激勵持續時間</small><b>${st.supBuffDur} 秒</b></div>
              <div class="statCell"><small>後勤兵種</small><b>${h.soldier}</b></div>
              <div class="statCell"><small>覆蓋範圍</small><b>👑 全圖光環</b></div>
            ` : `
              <div class="statCell"><small>總攻擊力 (基礎+裝+天賦)</small><b>${st.totalAtk} (${st.baseAtk}+${st.eqAtk}+${st.talAtk})</b></div>
              <div class="statCell"><small>攻擊間隔 / 攻速</small><b>${st.realCd.toFixed(2)}s (+${Math.round(st.spdPct * 100)}%)</b></div>
              <div class="statCell"><small>暴擊 / 暴傷</small><b>${Math.round(st.crit * 100)}% / ${Math.round(st.critDmg * 100)}%</b></div>
              <div class="statCell"><small>射程 / 目標數</small><b>${rangeBadgeText(h)} / ${st.targets}敵</b></div>
              <div class="statCell"><small>剋屬傷 / 碎盾傷</small><b>+${Math.round(st.elemBonus * 100)}% / +${Math.round(st.shieldBonus * 100)}%</b></div>
              <div class="statCell"><small>打王傷 / 帶兵</small><b>+${Math.round(st.bossBonus * 100)}% / ${h.soldier}</b></div>
            `}
          </div>
        </div>
        <div class="cardRow" style="margin:6px 0">
          <b class="txtGold">🛡️ 4 部位裝備欄（${bObj ? "點擊更換＋新舊對比" : "🔒 需先興建演武院才可換裝"}）</b>
          <button id="btnAutoEquip" class="mBtn amber ${bObj ? "" : "poor"}" type="button">${bObj ? "✨ 本將適性配裝" : "🔒 需演武院換裝"}</button>
        </div>
        <div class="equipSlotGrid">
          ${Object.values(D.EQUIP_SLOTS).map(sl => {
            const cur = eqRec[sl.id] ? save.bag.find(x => x.uid === eqRec[sl.id]) : null;
            const best = recItems[sl.id];
            const hasBetter = best && (!cur || scoreEquipForHero(best, h) > scoreEquipForHero(cur, h));
            return `<button class="equipSlotCard ${cur ? "rar-" + cur.rarity : ""}" data-pick-slot="${sl.id}" type="button">
              <b>${sl.ico} ${sl.name}：${cur ? `${cur.ico}${cur.name} ★${cur.star}` : "（空槽）"}</b>
              <small>${cur ? formatEquipStatsLine(cur) : (bObj ? "點擊挑選裝備" : "🔒 興建演武院後開放穿戴")}</small>
              ${hasBetter ? `<span class="recBadge">💡建議換：${best.ico}${best.name}</span>` : ""}
            </button>`;
          }).join("")}
        </div>
      `;
    } else {
      const picked = new Set(save.talents[h.id] || []);
      const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
      if (!byId[heroMgrSelNode]) heroMgrSelNode = h.tree[0] ? h.tree[0].id : "root";
      const selN = byId[heroMgrSelNode] || h.tree[0];
      const selOn = picked.has(selN.id);
      const selChk = CALC.canLearnTalentNode(save, h.id, selN.id);
      const selOk = !selOn && selChk.ok;
      const selCost = Math.round(selN.cost * disc);
      const lockedBranch = CALC.getHeroBranchLock(save, h.id);
      const brMeta = (D.getHeroBranches && D.getHeroBranches(h.id)) || { rec: "L", L: { name: "左流派", ico: "⚡", tagline: "" }, R: { name: "右流派", ico: "💥", tagline: "" } };
      const tierNames = { 1: "第 1 階・本命覺醒", 2: "第 2 階・流派抉擇", 3: "第 3 階・核心質變", 4: "第 4 階・終極奧義" };

      const reqStr = selOn
        ? "✅ 已學會此天賦"
        : (selOk
          ? "✅ 前置已滿足，可立即點亮！"
          : `🔒 ${selChk.reason}`);

      const ts = CALC.getTalentStats(save, h.id);
      const sumParts = [];
      if (ts.flatAtk) sumParts.push(`基礎攻+${ts.flatAtk}`);
      if (ts.atkPct) sumParts.push(`攻擊+${Math.round(ts.atkPct * 100)}%`);
      if (ts.spd) sumParts.push(`攻速+${Math.round(ts.spd * 100)}%`);
      if (ts.crit) sumParts.push(`暴擊+${Math.round(ts.crit * 100)}%`);
      if (ts.critDmg) sumParts.push(`暴傷+${Math.round(ts.critDmg * 100)}%`);
      if (ts.targets) sumParts.push(`目標+${ts.targets}`);
      if (ts.elemBonus) sumParts.push(`剋屬+${Math.round(ts.elemBonus * 100)}%`);
      if (ts.shieldBonus) sumParts.push(`碎盾+${Math.round(ts.shieldBonus * 100)}%`);
      if (ts.bossBonus) sumParts.push(`打王+${Math.round(ts.bossBonus * 100)}%`);
      if (ts.demonDmg) sumParts.push(`魔傷+${Math.round(ts.demonDmg * 100)}%`);
      if (ts.solLife) sumParts.push(`犬兵+${ts.solLife}s`);
      if (ts.cleaveEvery3) sumParts.push(`每3擊旋風`);
      if (ts.cleaveDmgAdd) sumParts.push(`旋風傷+${Math.round(ts.cleaveDmgAdd * 100)}%`);
      if (ts.killRage) sumParts.push(`殺敵+${ts.killRage}魔`);
      if (ts.critDoubleRage) sumParts.push(`暴擊雙倍魔`);
      if (ts.shatterRadMul) sumParts.push(`盾爆半徑+${Math.round(ts.shatterRadMul * 100)}%`);
      if (ts.shatterDmgAdd) sumParts.push(`盾爆真傷+${Math.round(ts.shatterDmgAdd * 100)}%`);
      if (ts.execPct) sumParts.push(`斬殺線+${Math.round(ts.execPct * 100)}%`);
      if (ts.execDmgAdd) sumParts.push(`斬殺傷+${Math.round(ts.execDmgAdd * 100)}%`);
      if (ts.airDmgAdd) sumParts.push(`對空+${Math.round(ts.airDmgAdd * 100)}%`);
      if (ts.airGoldAdd) sumParts.push(`擊空💰+${ts.airGoldAdd}`);
      if (ts.snipeMulAdd) sumParts.push(`遠狙+${Math.round(ts.snipeMulAdd * 100)}%`);
      if (ts.stunAdd) sumParts.push(`暈率+${Math.round(ts.stunAdd * 100)}%`);
      if (ts.stunVulnAdd) sumParts.push(`暈易傷+${Math.round(ts.stunVulnAdd * 100)}%`);
      if (ts.stunAoe) sumParts.push(`暈眩濺射`);
      if (ts.chainAdd) sumParts.push(`感電+${ts.chainAdd}跳`);
      if (ts.burnCapAdd) sumParts.push(`灼燒+${ts.burnCapAdd}層`);
      if (ts.burnExplode) sumParts.push(`灼燒敵亡火爆`);
      if (ts.frostNeed3) sumParts.push(`3層碎冰`);
      if (ts.frostFreeze) sumParts.push(`碎冰定身`);
      if (ts.rockShredAdd) sumParts.push(`岩破防+${Math.round(ts.rockShredAdd * 100)}%`);
      if (ts.windCapAdd) sumParts.push(`順風+${ts.windCapAdd}層`);
      if (ts.pushBack) sumParts.push(`震退${ts.pushBack}格`);
      if (ts.defPen) sumParts.push(`穿雙防+${Math.round(ts.defPen * 100)}%`);
      if (ts.auraPct) sumParts.push(`全隊攻光環+${Math.round(ts.auraPct * 100)}%`);
      if (ts.auraCrit) sumParts.push(`全隊暴光環+${Math.round(ts.auraCrit * 100)}%`);
      if (ts.solCdPct) sumParts.push(`後勤CD-${Math.round(ts.solCdPct * 100)}%`);
      if (ts.solSpd) sumParts.push(`後勤速+${Math.round(ts.solSpd * 100)}%`);
      if (ts.buffDur) sumParts.push(`激勵+${ts.buffDur}s`);
      if (ts.logiHealBonus) sumParts.push(`後勤回血+${ts.logiHealBonus}`);
      if (ts.logiGoldAdd) sumParts.push(`後勤💰+${ts.logiGoldAdd}`);
      if (ts.logiRageAdd) sumParts.push(`後勤全軍+${ts.logiRageAdd}魔`);

      const confirmBtnHtml = selOn
        ? `<button id="btnConfirmLearnTal" class="mBtn" type="button" disabled>✅ 已學會此技能</button>`
        : (!bObj
          ? `<button id="btnConfirmLearnTal" class="mBtn danger" type="button">🔒 需先蓋觀星演武院</button>`
          : (selChk.blockedByBranch
            ? `<button id="btnConfirmLearnTal" class="mBtn danger" type="button">⛔ 流派互斥已鎖（點洗點切換）</button>`
            : (!selOk
              ? `<button id="btnConfirmLearnTal" class="mBtn poor" type="button">🔒 前置尚未解鎖</button>`
              : `<button id="btnConfirmLearnTal" class="mBtn ${save.res.meat >= selCost ? "jade" : "poor"}" type="button">✨ 確認點亮此技能 (🍖${selCost})</button>`)));

      // 建立 SVG 連線（root → L1 → L2 → L3 & root → R1 → R2 → R3）
      const edges = [
        ["root", "l1", "L"], ["l1", "l2", "L"], ["l2", "l3", "L"],
        ["root", "r1", "R"], ["r1", "r2", "R"], ["r2", "r3", "R"]
      ];
      const svgLinesHtml = edges.map(([fromId, toId, br]) => {
        const a = byId[fromId], b = byId[toId];
        if (!a || !b) return "";
        const bothOn = picked.has(fromId) && picked.has(toId);
        const canGo = picked.has(fromId) && !picked.has(toId) && (!lockedBranch || lockedBranch === br);
        const isLockedOut = !!(lockedBranch && lockedBranch !== br);
        const stroke = bothOn ? "#1f8554" : (canGo ? "#d48816" : (isLockedOut ? "#b54b42" : "#9c7b52"));
        const sw = bothOn ? 1.45 : (canGo ? 1.15 : 0.75);
        const dash = bothOn ? "" : (isLockedOut ? 'stroke-dasharray="2.2 2.2"' : (canGo ? "" : 'stroke-dasharray="2 1.6"'));
        const op = isLockedOut ? 0.52 : (bothOn ? 0.96 : 0.85);
        // 使用流暢折線讓 root → L1 / R1 清楚分岔
        const midY = (a.y + b.y) / 2;
        const pathD = a.x === b.x
          ? `M ${a.x} ${a.y} L ${b.x} ${b.y}`
          : `M ${a.x} ${a.y} L ${a.x} ${midY} L ${b.x} ${midY} L ${b.x} ${b.y}`;
        return `<path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="${sw}" ${dash} opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }).join("");

      const nodesPosHtml = h.tree.map(n => {
        const on = picked.has(n.id);
        const chk = CALC.canLearnTalentNode(save, h.id, n.id);
        const ok = !on && chk.ok;
        const brLock = !on && chk.blockedByBranch;
        const isSel = n.id === selN.id;
        const c = Math.round(n.cost * disc);
        const stateCls = on ? "on" : (brLock ? "branchLocked" : (ok ? "avail" : "locked"));
        const statusBadge = on ? "✅" : (brLock ? `<span class="svgLockTag">⛔互斥</span>` : (ok ? "🔓" : "🔒"));
        return `<div class="svgNodePos ${n.id === "root" ? "isRoot" : ""}" style="left:${n.x}%;top:${n.y}%">
          <button class="talNodeCard ${stateCls} ${isSel ? "selected" : ""}" data-nid="${n.id}" type="button">
            <div class="svgNodeRow1">
              <span class="talNodeName">${n.ico || "✨"} ${n.name}</span>
              <span>${statusBadge}</span>
            </div>
            <div class="talNodeFx">${n.shortFx || n.desc}</div>
            <div class="talNodeCost">${on ? "已習得" : (brLock ? "互斥鎖定" : `🍖${c}${ok ? " · 可學" : ""}`)}</div>
          </button>
        </div>`;
      }).join("");

      bodySection = `
        <div class="cardRow" style="margin-bottom:6px;gap:6px">
          <span><b>${h.fullName}</b> 專屬雙流派（已點 <b>${picked.size}/4</b>｜生肉 🍖${Math.floor(save.res.meat)}｜折扣 ${Math.round(disc * 100)}%）</span>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button id="btnOneClickBranchL" class="mBtn jade ${(!bObj || lockedBranch === "R") ? "poor" : ""}" type="button">⚡ 一鍵左流派</button>
            <button id="btnOneClickBranchR" class="mBtn amber ${(!bObj || lockedBranch === "L") ? "poor" : ""}" type="button">💥 一鍵右流派</button>
            <button id="btnResetTal" class="mBtn danger ${bObj ? "" : "poor"}" type="button">🔄 免費洗點</button>
          </div>
        </div>
        <div class="talSummaryStrip">
          <b>🌟 已學加成：</b>
          ${sumParts.length ? sumParts.map(p => `<span class="equippedTag">${p}</span>`).join("") : `<span>雙流派二選一互斥！點選節點先預覽詳情，隨時可「🔄 免費洗點」全額退肉換流派！</span>`}
        </div>
        <div class="talInspector" id="talentInspector">
          <div class="talInspHead">
            <div class="talInspTitle">${selN.ico || "✨"} ${selN.name} <span class="txtGood" style="font-size:12px">（${selN.shortFx || ""}）</span></div>
            <span class="talTierPill">${tierNames[selN.tier || 1]}</span>
          </div>
          <div class="talInspDesc">${selN.desc}</div>
          <div class="talInspFoot">
            <small class="${selOk || selOn ? "txtGood" : "txtBad"}">${reqStr}</small>
            ${confirmBtnHtml}
          </div>
        </div>
        <div class="svgTreeWrap">
          <div class="svgBranchHeads">
            <div class="svgBranchPill ${lockedBranch === "L" ? "chosen" : (lockedBranch === "R" ? "lockedOut" : "")}">
              <div class="svgBranchTitle">
                <span>${brMeta.L.ico} 左・${brMeta.L.name}</span>
                <span>${lockedBranch === "L" ? "✅ 已選" : (lockedBranch === "R" ? "⛔ 互斥已鎖" : (brMeta.rec === "L" ? "⭐推薦" : "可選"))}</span>
              </div>
              <div class="svgBranchTag">${brMeta.L.tagline}</div>
            </div>
            <div class="svgBranchPill ${lockedBranch === "R" ? "chosen" : (lockedBranch === "L" ? "lockedOut" : "")}">
              <div class="svgBranchTitle">
                <span>${brMeta.R.ico} 右・${brMeta.R.name}</span>
                <span>${lockedBranch === "R" ? "✅ 已選" : (lockedBranch === "L" ? "⛔ 互斥已鎖" : (brMeta.rec === "R" ? "⭐推薦" : "可選"))}</span>
              </div>
              <div class="svgBranchTag">${brMeta.R.tagline}</div>
            </div>
          </div>
          <div class="svgTreeCanvas">
            <svg class="svgTreeSvg" viewBox="0 0 100 100" preserveAspectRatio="none">${svgLinesHtml}</svg>
            ${nodesPosHtml}
          </div>
        </div>
      `;
    }

    const elemLbl = heroMgrElem === "全部" ? "全屬性" : (D.ELEMENTS[heroMgrElem].ico + D.ELEMENTS[heroMgrElem].name);
    const html = `
      ${bObj ? makeGarrisonBarHtml(bObj) : `
        <div class="garrisonBar slacking">
          <div class="cardRow">
            <div>
              <b>🔒 尚未興建【🔭 觀星演武院】</b>
              <div class="txtBad" style="font-size:12px;margin-top:2px">目前僅為名將圖鑑預覽；特訓升等、穿戴裝備、點亮天賦與全軍整軍皆須先蓋好觀星演武院！</div>
            </div>
            <button id="btnGoBuildAcad" class="mBtn amber" type="button">🏗️ 興建演武院 (🪵${acadDef.wood} 🍖${acadDef.meat})</button>
          </div>
        </div>`}
      <div class="armyQuickBar">
        <div class="armyQuickHead">
          <span>⚡ 全軍一鍵整軍（優先強化出征 8 將，生肉 🍖${Math.floor(save.res.meat)}）</span>
          <small class="txtMuted">一鍵搞定配裝／升等／配技能／全洗點</small>
        </div>
        <div class="armyQuickBtns">
          <button id="btnArmyAutoEquip" class="mBtn jade ${bObj ? "" : "poor"}" type="button">✨ 全軍適性配裝</button>
          <button id="btnArmyUnequipAll" class="mBtn ${bObj ? "" : "poor"}" type="button">↩️ 全軍卸裝</button>
          <button id="btnArmyLevelUp" class="mBtn amber ${bObj ? "" : "poor"}" type="button">⬆️ 全軍一鍵升等</button>
          <button id="btnArmyAutoSkill" class="mBtn purple ${bObj ? "" : "poor"}" type="button">🌳 全軍一鍵配技能</button>
          <button id="btnArmyResetAllSkill" class="mBtn danger ${bObj ? "" : "poor"}" type="button">🔄 全軍免費洗點</button>
        </div>
      </div>
      <div class="cardRow" style="margin-bottom:6px">
        <div class="subTabs" style="margin:0">
          <button class="subTabBtn ${heroMgrTab === "stats" ? "active" : ""}" data-htab="stats" type="button">📊 屬性＆裝備</button>
          <button class="subTabBtn ${heroMgrTab === "tree" ? "active" : ""}" data-htab="tree" type="button">🌳 專屬互斥雙流派</button>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveAcad" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
      </div>
      <div class="heroFilterToggleRow">
        <button id="btnToggleHeroFilters" class="heroFilterSummaryBtn" type="button">🔍 篩選：${heroMgrFaction} · ${heroMgrFilter} · ${elemLbl}（共 ${filtered.length} 將） ${heroFilterOpen ? "▲" : "▼"}</button>
      </div>
      <div class="heroFilterDrawer ${heroFilterOpen ? "" : "hidden"}">
        <div class="subTabs">${facTabs.map(ft => `<button class="subTabBtn ${heroMgrFaction === ft ? "active" : ""}" data-hfac="${ft}" type="button">${ft}</button>`).join("")}</div>
        <div class="subTabs">${roles.map(r => `<button class="subTabBtn ${heroMgrFilter === r ? "active" : ""}" data-hrole="${r}" type="button">${r}</button>`).join("")}</div>
        <div class="subTabs" style="margin-bottom:0">${elems.map(el => `<button class="subTabBtn ${heroMgrElem === el ? "active" : ""}" data-helem="${el}" type="button">${el === "全部" ? "全屬性" : D.ELEMENTS[el].ico + D.ELEMENTS[el].name}</button>`).join("")}</div>
      </div>
      <div class="heroRosterStrip">
        ${filtered.map(x => `<button class="heroStripCard ${x.id === h.id ? "active" : ""}" data-hid="${x.id}" type="button">
          <img src="${x.imgBattle}" alt="${x.name}" onerror="this.style.display='none'">
          <span>${D.ELEMENTS[x.elem].ico}${x.name}</span>
          <small>Lv.${save.heroLv[x.id] || 1}</small>
        </button>`).join("") || "<small style='padding:8px'>無符合武將</small>"}
      </div>
      ${bodySection}
    `;
    const modalTitleTxt = bObj ? `🥋 武將培養・觀星演武院 (${sk.title})` : `📖 武將圖鑑預覽（尚未蓋觀星演武院）`;
    UI.openModal(modalTitleTxt, html, (body) => {
      // 恢復橫向捲軸位置並持續追蹤，徹底解決點選武將跳回第一隻！
      const stripEl = body.querySelector(".heroRosterStrip");
      if (stripEl) {
        stripEl.scrollLeft = lastHeroStripScroll;
        stripEl.addEventListener("scroll", () => { lastHeroStripScroll = stripEl.scrollLeft; }, { passive: true });
      }

      const goBuild = body.querySelector("#btnGoBuildAcad");
      if (goBuild && acadDef) UI.onTap(goBuild, () => {
        if (save.res.wood < acadDef.wood || save.res.meat < acadDef.meat) {
          UI.toast(`資源不足！興建觀星演武院需要 🪵${acadDef.wood} ＋ 🍖${acadDef.meat}`);
          return;
        }
        startPlaceBuilding("academy", null, acadDef.wood, acadDef.meat);
      });

      // ⚡ 全軍一鍵整軍五大功能
      const getPriorityHeroOrder = () => {
        const sqIds = (save.squads && save.squads[save.faction]) ? save.squads[save.faction] : D.DEFAULT_SQUADS[save.faction] || [];
        const sqSet = new Set(sqIds);
        const sqHeroes = sqIds.map(id => D.heroes.find(x => x.id === id)).filter(Boolean);
        const rest = D.heroes.filter(x => !sqSet.has(x.id));
        return { sqHeroes, allOrdered: [...sqHeroes, ...rest] };
      };

      const btnArmyEq = body.querySelector("#btnArmyAutoEquip");
      if (btnArmyEq) UI.onTap(btnArmyEq, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        for (const hh of D.heroes) save.equipped[hh.id] = { weapon: null, armor: null, mount: null, trinket: null };
        const usedUids = new Set();
        let eqCount = 0;
        const { allOrdered } = getPriorityHeroOrder();
        for (const hh of allOrdered) {
          for (const slot of Object.keys(D.EQUIP_SLOTS)) {
            const cands = save.bag.filter(it => it.slot === slot && !usedUids.has(it.uid));
            if (!cands.length) continue;
            cands.sort((a, b) => scoreEquipForHero(b, hh) - scoreEquipForHero(a, hh));
            save.equipped[hh.id][slot] = cands[0].uid;
            usedUids.add(cands[0].uid);
            eqCount++;
          }
        }
        persist(); AUD.playSfx("coin");
        UI.toast(eqCount ? `✨ 全軍適性配裝完成！優先配妥出征 8 將，共穿戴 ${eqCount} 件神裝！` : "倉庫目前尚無裝備可穿！");
        openHeroCultivateModal(bObj, true);
      });

      const btnArmyUn = body.querySelector("#btnArmyUnequipAll");
      if (btnArmyUn) UI.onTap(btnArmyUn, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        let removed = 0;
        for (const hh of D.heroes) {
          const rec = save.equipped[hh.id] || {};
          for (const slot of Object.keys(D.EQUIP_SLOTS)) {
            if (rec[slot]) { rec[slot] = null; removed++; }
          }
        }
        persist(); AUD.playSfx("coin");
        UI.toast(removed ? `↩️ 已全軍卸裝，共回收 ${removed} 件裝備至倉庫！` : "全軍目前皆未穿戴裝備。");
        openHeroCultivateModal(bObj, true);
      });

      const btnArmyLv = body.querySelector("#btnArmyLevelUp");
      if (btnArmyLv) UI.onTap(btnArmyLv, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        const { sqHeroes } = getPriorityHeroOrder();
        let ups = 0, spent = 0;
        while (ups < 40) {
          const cands = sqHeroes.filter(hh => (save.heroLv[hh.id] || 1) < maxHeroLv);
          if (!cands.length) break;
          cands.sort((a, b) => (save.heroLv[a.id] || 1) - (save.heroLv[b.id] || 1));
          const pick = cands[0];
          const curLv = save.heroLv[pick.id] || 1;
          const cost = Math.round((heroLvCosts[curLv] || 280) * disc);
          if (save.res.meat < cost) break;
          save.res.meat -= cost;
          save.heroLv[pick.id] = curLv + 1;
          addLifeXp("scholar", 20);
          ups++; spent += cost;
        }
        persist(); renderHudAndDocks(true);
        if (ups > 0) { AUD.playSfx("coin"); UI.toast(`⬆️ 全軍突破完成！出征主力共進階 ${ups} 階（耗 🍖${spent}）！`, 4000); }
        else UI.toast(`🍖 生肉不足或出征主力已全數滿階 Lv.${maxHeroLv}！`);
        openHeroCultivateModal(bObj, true);
      });

      const btnArmySk = body.querySelector("#btnArmyAutoSkill");
      if (btnArmySk) UI.onTap(btnArmySk, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        const { sqHeroes } = getPriorityHeroOrder();
        let totLearned = 0, totSpent = 0;
        for (const hh of sqHeroes) {
          const lock = CALC.getHeroBranchLock(save, hh.id);
          const br = lock || ((D.getHeroBranches && D.getHeroBranches(hh.id).rec) || "L");
          const r = learnBranchForHero(hh, br);
          totLearned += r.learned; totSpent += r.spent;
          if (r.learned > 0) addLifeXp("scholar", r.learned * 18);
        }
        persist(); renderHudAndDocks(true);
        if (totLearned > 0) { AUD.playSfx("coin"); UI.toast(`🌳 全軍一鍵配技能完成！點亮 ${totLearned} 個推薦流派節點（耗 🍖${totSpent}）！`, 4400); }
        else UI.toast("🍖 生肉不足或出征主力推薦流派皆已點滿！");
        openHeroCultivateModal(bObj, true);
      });

      const btnArmyReset = body.querySelector("#btnArmyResetAllSkill");
      if (btnArmyReset) UI.onTap(btnArmyReset, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        let totRef = 0, heroCnt = 0;
        for (const hh of D.heroes) {
          const arr = save.talents[hh.id] || [];
          if (!arr.length) continue;
          const mapN = Object.fromEntries(hh.tree.map(n => [n.id, n]));
          for (const id of arr) { if (mapN[id]) totRef += Math.round(mapN[id].cost * disc); }
          save.talents[hh.id] = [];
          heroCnt++;
        }
        save.res.meat += totRef;
        persist(); renderHudAndDocks(true);
        UI.toast(heroCnt ? `🔄 已為全軍 ${heroCnt} 位武將免費洗點，全額退還 🍖+${totRef} 生肉！` : "目前全軍尚未點亮任何天賦。");
        openHeroCultivateModal(bObj, true);
      });

      const fTog = body.querySelector("#btnToggleHeroFilters");
      if (fTog) UI.onTap(fTog, () => { heroFilterOpen = !heroFilterOpen; openHeroCultivateModal(bObj, true); });
      body.querySelectorAll("[data-htab]").forEach(b => UI.onTap(b, () => { heroMgrTab = b.dataset.htab; openHeroCultivateModal(bObj, false); }));
      body.querySelectorAll("[data-hskin]").forEach(b => UI.onTap(b, () => { heroMgrSkin = b.dataset.hskin; openHeroCultivateModal(bObj, true); }));
      body.querySelectorAll("[data-hfac]").forEach(b => UI.onTap(b, () => { heroMgrFaction = b.dataset.hfac; lastHeroStripScroll = 0; openHeroCultivateModal(bObj, true); }));
      body.querySelectorAll("[data-hrole]").forEach(b => UI.onTap(b, () => { heroMgrFilter = b.dataset.hrole; lastHeroStripScroll = 0; openHeroCultivateModal(bObj, true); }));
      body.querySelectorAll("[data-helem]").forEach(b => UI.onTap(b, () => { heroMgrElem = b.dataset.helem; lastHeroStripScroll = 0; openHeroCultivateModal(bObj, true); }));
      body.querySelectorAll("[data-hid]").forEach(b => UI.onTap(b, () => {
        if (stripEl) lastHeroStripScroll = stripEl.scrollLeft;
        heroMgrId = b.dataset.hid;
        heroMgrSelNode = "root";
        openHeroCultivateModal(bObj, true);
      }));
      bindGarrisonBar(body, bObj, () => openHeroCultivateModal(bObj, true));
      bindBuildingUpgradeBtn(body, bObj, () => openHeroCultivateModal(bObj, true));
      const mv = body.querySelector("#btnMoveAcad"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));

      const tr = body.querySelector("#btnTrainLv");
      if (tr) UI.onTap(tr, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        if (st.metaLv >= maxHeroLv) { UI.toast(`👑 已達無雙滿階 Lv.${maxHeroLv}！`); return; }
        if (save.res.meat < lvCost) { UI.toast(`生肉不足 🍖${lvCost}`); return; }
        save.res.meat -= lvCost; save.heroLv[h.id] = st.metaLv + 1; addLifeXp("scholar", 28); AUD.playSfx("coin");
        const newRank = (D.HERO_RANK_TITLES || [])[st.metaLv] || `Lv.${st.metaLv + 1}`;
        persist(); renderHudAndDocks(true); UI.toast(`🥋 ${h.name} 突破為【${newRank}】Lv.${st.metaLv + 1}/${maxHeroLv}（總攻+12%/攻+4/暴+2%）！`); openHeroCultivateModal(bObj, true);
      });
      const autoBtn = body.querySelector("#btnAutoEquip");
      if (autoBtn) UI.onTap(autoBtn, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        let changed = 0;
        for (const slot of Object.keys(D.EQUIP_SLOTS)) {
          const best = recItems[slot];
          if (best && save.equipped[h.id][slot] !== best.uid) { save.equipped[h.id][slot] = best.uid; changed++; }
        }
        persist(); AUD.playSfx("coin");
        UI.toast(changed ? `✨ 已為 ${h.name} 穿妥 ${changed} 件最佳神裝！` : "目前已是最佳配裝！");
        openHeroCultivateModal(bObj, true);
      });
      body.querySelectorAll("[data-pick-slot]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        openSlotEquipPicker(h, btn.dataset.pickSlot, bObj);
      }));

      // 技能節點互動（先預覽再確認＋嚴格左右流派互斥鎖定！）
      const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
      body.querySelectorAll("[data-nid]").forEach(b => UI.onTap(b, () => {
        heroMgrSelNode = b.dataset.nid;
        openHeroCultivateModal(bObj, true);
      }));
      const confirmBtn = body.querySelector("#btnConfirmLearnTal");
      if (confirmBtn) UI.onTap(confirmBtn, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        const node = byId[heroMgrSelNode];
        if (!node) return;
        const chk = CALC.canLearnTalentNode(save, h.id, node.id);
        if (!chk.ok) { UI.toast(`🔒 ${chk.reason}`, 3600); return; }
        const c = Math.round(node.cost * disc);
        if (save.res.meat < c) { UI.toast(`生肉不足 🍖${c}`); return; }
        save.res.meat -= c; save.talents[h.id] = save.talents[h.id] || []; save.talents[h.id].push(node.id);
        addLifeXp("scholar", 25); AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast(`🌳 成功點亮【${node.ico || ""}${node.name}】${node.shortFx || node.desc}`, 4200);
        openHeroCultivateModal(bObj, true);
      });

      const btnBrL = body.querySelector("#btnOneClickBranchL");
      if (btnBrL) UI.onTap(btnBrL, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        if (CALC.getHeroBranchLock(save, h.id) === "R") { UI.toast("⛔ 已鎖定右流派，請先點「🔄 免費洗點」即可換流派！"); return; }
        const r = learnBranchForHero(h, "L");
        if (r.learned > 0) { addLifeXp("scholar", r.learned * 20); AUD.playSfx("coin"); persist(); renderHudAndDocks(true); UI.toast(`⚡ 一鍵點亮左流派 ${r.learned} 個節點（耗 🍖${r.spent}）！`); openHeroCultivateModal(bObj, true); }
        else UI.toast("🍖 生肉不足或左流派已點滿！");
      });
      const btnBrR = body.querySelector("#btnOneClickBranchR");
      if (btnBrR) UI.onTap(btnBrR, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        if (CALC.getHeroBranchLock(save, h.id) === "L") { UI.toast("⛔ 已鎖定左流派，請先點「🔄 免費洗點」即可換流派！"); return; }
        const r = learnBranchForHero(h, "R");
        if (r.learned > 0) { addLifeXp("scholar", r.learned * 20); AUD.playSfx("coin"); persist(); renderHudAndDocks(true); UI.toast(`💥 一鍵點亮右流派 ${r.learned} 個節點（耗 🍖${r.spent}）！`); openHeroCultivateModal(bObj, true); }
        else UI.toast("🍖 生肉不足或右流派已點滿！");
      });

      const rs = body.querySelector("#btnResetTal");
      if (rs) UI.onTap(rs, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        let ref = 0; (save.talents[h.id] || []).forEach(id => { if (byId[id]) ref += Math.round(byId[id].cost * disc); });
        save.res.meat += ref; save.talents[h.id] = []; persist(); renderHudAndDocks(true);
        UI.toast(`🔄 已免費洗點退還 🍖${ref}，左右流派已重新解鎖！`); openHeroCultivateModal(bObj, true);
      });
    }, false, !!preserveScroll);
  }

  function openSlotEquipPicker(hero, slotId, bObj) {
    if (isFacilityBlocked(bObj, "academy")) return;
    const slotCfg = D.EQUIP_SLOTS[slotId], curUid = save.equipped[hero.id][slotId];
    const curItem = curUid ? save.bag.find(x => x.uid === curUid) : null;
    const curScore = curItem ? scoreEquipForHero(curItem, hero) : 0;
    const list = save.bag.filter(x => x.slot === slotId).sort((a, b) => {
      const ha = getItemHolder(a.uid) ? 1 : 0, hb = getItemHolder(b.uid) ? 1 : 0;
      if (ha !== hb) return ha - hb;
      return scoreEquipForHero(b, hero) - scoreEquipForHero(a, hero);
    });
    const html = `
      <div class="cardRow" style="margin-bottom:8px">
        <span>為 <b>${hero.fullName}</b> 更換【${slotCfg.ico}${slotCfg.name}】</span>
        <button id="btnBackHero" class="mBtn" type="button">← 返回培養</button>
      </div>
      <div class="cardPanel">
        <b>目前穿戴：</b>${curItem ? `${curItem.ico} ${curItem.name} ★${curItem.star}（${formatEquipStatsLine(curItem)}）` : "無"}
        ${curItem ? `<button id="btnUnequip" class="mBtn danger" style="float:right" type="button">卸下</button>` : ""}
      </div>
      ${list.map((it, idx) => {
        const holder = getItemHolder(it.uid), sc = scoreEquipForHero(it, hero), diff = sc - curScore;
        const diffTag = diff > 0 ? `<span class="diffUp">▲戰力提升 +${diff}</span>` : (diff < 0 ? `<span class="diffDown">▼略低 ${diff}</span>` : `<span class="diffEq">持平</span>`);
        return `<div class="cardPanel rar-${it.rarity}" style="${holder ? "opacity:0.74" : ""}">
          <div class="cardRow">
            <div>
              <b>${it.ico} ${it.name} ★${it.star}</b> ${idx === 0 && !holder ? `<span class="recBadge">💡職業屬性推薦</span>` : ""} ${holder ? `<span class="equippedTag">已裝備：${holder.name}</span>` : ""}<br>
              <div style="font-size:11px;margin-top:2px">${renderAffixHtml(it)}</div>
              <div style="font-size:11px;margin-top:2px">${diffTag}</div>
            </div>
            <button class="mBtn jade" data-wear="${it.uid}" type="button">${it.uid === curUid ? "穿戴中" : "換上"}</button>
          </div>
        </div>`;
      }).join("") || `<div class="cardPanel">倉庫還沒有【${slotCfg.name}】，先出征打製作圖再去鍛造坊！</div>`}
    `;
    UI.openModal(`🗡️ 更換裝備・新舊對比`, html, (body) => {
      UI.onTap(body.querySelector("#btnBackHero"), () => openHeroCultivateModal(bObj));
      const un = body.querySelector("#btnUnequip");
      if (un) UI.onTap(un, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        save.equipped[hero.id][slotId] = null; persist(); openHeroCultivateModal(bObj);
      });
      body.querySelectorAll("[data-wear]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        const uid = btn.dataset.wear;
        for (const h2 of D.heroes) if (save.equipped[h2.id][slotId] === uid) save.equipped[h2.id][slotId] = null;
        save.equipped[hero.id][slotId] = uid; AUD.playSfx("coin"); persist();
        UI.toast(`✅ 已為 ${hero.name} 換裝！`); openHeroCultivateModal(bObj);
      }));
    });
  }

  // 其他建築視窗：主公府（拓荒＋軍功兌換）、烤坊（動態剋屬便當）、兵營（出征誓師）、狗窩（免費梳毛＋獸皮換資源）
  function openHallModal(bObj) {
    const sk = getLifeSkillInfo("govern");
    const curT = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    const nxtT = D.LAND_TIERS[(save.landTier || 0) + 1];
    const lockedBps = D.EQUIP_TEMPLATES.filter(t => !save.blueprints.includes(t.id));
    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🏯 內政統御：【${sk.title} (Lv.${sk.lv})】</b><br><small>目前封地：${curT.label}｜主公府 Lv.${bObj ? bObj.lv : 1}</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
        </div>
      </div>
      <div class="cardPanel">
        ${nxtT ? `<div class="cardRow"><div><b>🌲 拓荒擴建：${nxtT.label}</b></div><button id="btnExpand" class="mBtn jade" type="button">拓荒 (🪵${nxtT.costWood})</button></div>`
          : `<b>🎉 已解鎖 全部 12 處無雙巨城山水地基！</b>`}
      </div>
      <div class="cardPanel" style="border-color:#ffe084">
        <b>🎖️ 軍功章兌換（勝利＆敗戰皆可得｜現有 🎖️${Math.floor(save.res.medals)}）</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          ${lockedBps.length ? `<button id="btnExBp" class="mBtn purple" type="button">📜 換1張未解鎖製作圖 (🎖️4)</button>` : ""}
          <button id="btnExTicket" class="mBtn amber" type="button">🎫 換指定部位精良+鍛造券 (🎖️3)</button>
          <button id="btnExRes" class="mBtn jade" type="button">📦 換 🍖35＋🔩25 (🎖️2)</button>
          <button id="btnExCore" class="mBtn amber" type="button">🔥 換神話火種×1 (🎖️8)</button>
        </div>
      </div>
    `;
    UI.openModal("🏯 主公府・拓荒＆軍功兌換", html, (body) => {
      bindGarrisonBar(body, bObj, () => openHallModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openHallModal(bObj));
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      const ex = body.querySelector("#btnExpand");
      if (ex && nxtT) UI.onTap(ex, () => {
        if (isFacilityBlocked(bObj, "hall")) return;
        if (save.res.wood < nxtT.costWood) { UI.toast("木材不足"); return; }
        save.res.wood -= nxtT.costWood; save.landTier++; addLifeXp("govern", 45); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🌲 拓荒完成：${nxtT.label}`); openHallModal(bObj);
      });
      const ebp = body.querySelector("#btnExBp");
      if (ebp) UI.onTap(ebp, () => {
        if (isFacilityBlocked(bObj, "hall")) return;
        if (save.res.medals < 4) { UI.toast("軍功章不足 4 枚"); return; }
        const pick = lockedBps[Math.floor(Math.random() * lockedBps.length)];
        save.res.medals -= 4; save.blueprints.push(pick.id); AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast(`📜 解鎖新製作圖：【${pick.ico}${pick.name}】！`); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExTicket"), () => {
        if (isFacilityBlocked(bObj, "hall")) return;
        if (save.res.medals < 3) { UI.toast("軍功章不足 3 枚"); return; }
        save.res.medals -= 3; save.res.forgeTickets++; AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast("🎫 兌換成功！可於鍛造坊指定部位打造精良+神兵！"); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExRes"), () => {
        if (isFacilityBlocked(bObj, "hall")) return;
        if (save.res.medals < 2) { UI.toast("軍功章不足 2 枚"); return; }
        save.res.medals -= 2; save.res.meat += 35; save.res.iron += 25; AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast("📦 兌換成功！獲得 🍖35 🔩25"); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExCore"), () => {
        if (isFacilityBlocked(bObj, "hall")) return;
        if (save.res.medals < 8) { UI.toast("軍功章不足 8 枚"); return; }
        save.res.medals -= 8; save.res.mythicCores = (save.res.mythicCores || 0) + 1; AUD.playSfx("forge"); persist(); renderHudAndDocks(true);
        UI.toast("🔥 兌換成功！獲得 神話火種×1（可於鍛造坊昇華神話無雙或重鑄第 3 詞條）！"); openHallModal(bObj);
      });
    });
  }

  // 🍖 犬王烤肉坊：改為「動態剋屬和牛便當」（進戰鬥自動偵測當場最弱屬性，派 🛵柴犬外送員飆車送來！）
  function openBbqModal(bObj) {
    const sk = getLifeSkillInfo("cook");
    const bLv = bObj ? (bObj.lv || 1) : 1;
    const pct = 16 + (bLv - 1) * 5 + (sk.lv - 1) * 3;
    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🍖 炭火廚藝：【${sk.title} (Lv.${sk.lv})】</b><br><small>犬王烤肉坊 Lv.${bObj ? bObj.lv : 1}｜升至 Lv.3 進階和牛大酒樓！</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
        </div>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>🛵 預訂【動態剋屬和牛便當】(+${pct}% 剋傷)</b><br>
            <small class="txtMuted">不用提前猜！出征時會自動分析你<b>當場打得最吃力的屬性</b>，由鄙視柴犬外送員沿路飆車送進戰場直接生效！</small><br>
            <small class="txtGood">目前狀態：${save.bentoPendingPct > 0 ? `✅ 已預訂（+${Math.round(save.bentoPendingPct * 100)}% 待外送）` : "尚未預訂"}</small>
          </div>
          <button id="btnOrderBento" class="mBtn amber" type="button">🍱 預訂外送 (🍖25)</button>
        </div>
      </div>
    `;
    UI.openModal("🍖 犬王烤肉坊・動態剋屬便當", html, (body) => {
      bindGarrisonBar(body, bObj, () => openBbqModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openBbqModal(bObj));
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnOrderBento"), () => {
        if (isFacilityBlocked(bObj, "bbq")) return;
        if (save.res.meat < 25) { UI.toast("生肉不足 🍖25"); return; }
        save.res.meat -= 25; save.bentoPendingPct = pct / 100; addLifeXp("cook", 35); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true);
        UI.toast(`🛵 已預訂動態剋屬便當！下場出征自動外送剋制你最弱的屬性！`);
        openBbqModal(bObj);
      });
    });
  }

  function openBarracksModal(bObj) {
    const sk = getLifeSkillInfo("drill");
    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>⛺ 護國兵營 Lv.${bObj ? bObj.lv : 1}（${sk.title}）</b><br><small>升至 Lv.3 進階石砌要塞兵營！犬兵上班延時 +${(sk.lv - 1) * 2}s</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
        </div>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>🥁 出征誓師（下場戰場犬兵全面強化！）</b><br>
            <small class="txtMuted">下場出征：路面犬兵出兵加速 25% ＋ 衝撞傷害 2× ＋ 每兵多擋 1 隻敵軍！</small><br>
            <small class="txtGood">${save.barracksVow ? "✅ 已誓師：下場出征犬兵速出＋2×傷害＋額外擋怪！" : "尚未誓師"}</small>
          </div>
          <button id="btnBarracksVow" class="mBtn amber" type="button">${save.barracksVow ? "✅ 已誓師" : "🥁 出征誓師 (🍖15)"}</button>
        </div>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>⚔️ 魔鬼操練</b><br><small>提升帶兵生活技能熟練度（永久延長犬兵在場時間）</small></div>
          <button id="btnDrill" class="mBtn jade" type="button">特訓 (🍖20)</button>
        </div>
      </div>
    `;
    UI.openModal("⛺ 護國兵營・路面犬兵與出征誓師", html, (body) => {
      bindGarrisonBar(body, bObj, () => openBarracksModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openBarracksModal(bObj));
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      const vowBtn = body.querySelector("#btnBarracksVow");
      if (vowBtn) UI.onTap(vowBtn, () => {
        if (isFacilityBlocked(bObj, "barracks")) return;
        if (save.barracksVow) { UI.toast("✅ 已經誓師完畢，下場出征立即生效！"); return; }
        if (save.res.meat < 15) { UI.toast("生肉不足 🍖15"); return; }
        save.res.meat -= 15; save.barracksVow = true; addLifeXp("drill", 25); AUD.playSfx("demon");
        persist(); renderHudAndDocks(true);
        UI.toast("🥁 出征誓師完成！下場出征犬兵速出＋2×傷害＋額外擋怪！", 4600);
        openBarracksModal(bObj);
      });
      UI.onTap(body.querySelector("#btnDrill"), () => {
        if (isFacilityBlocked(bObj, "barracks")) return;
        if (save.res.meat < 20) { UI.toast("生肉不足 🍖20"); return; }
        save.res.meat -= 20; addLifeXp("drill", 40); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("⛺ 全營特訓完畢！"); openBarracksModal(bObj);
      });
    });
  }

  function openKennelModal(bObj) {
    const nowTs = Date.now();
    const kLv = bObj ? (bObj.lv || 1) : 1;
    const groomCdMs = kLv >= 3 ? 75000 : (kLv >= 2 ? 90000 : 120000);
    const furGain = kLv >= 3 ? 4 : (kLv >= 2 ? 3 : 2);
    const snkGain = kLv >= 3 ? 2 : 1;
    const groomCdLeft = Math.max(0, Math.ceil(((save.lastKennelGroomTs || 0) + groomCdMs - nowTs) / 1000));
    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>🐾 免費梳毛互動（犬舍 Lv.${kLv} 專屬福利！）</b><br>
            <small class="txtMuted">替值班犬將梳毛放鬆：免費獲得 <b>🐾+${furGain} 獸皮 ＋ 🦴+${snkGain} 骨頭</b>（冷卻 ${Math.round(groomCdMs / 1000)} 秒）</small>
          </div>
          <button id="btnKennelGroom" class="mBtn ${groomCdLeft > 0 ? "poor" : "jade"}" type="button">${groomCdLeft > 0 ? `⏳ 冷卻 ${groomCdLeft}s` : "🐾 免費梳毛領獸皮＆骨頭"}</button>
        </div>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🐾 獸皮兌換（現有 🐾${Math.floor(save.res.fur)}｜🦴骨頭 ${Math.floor(save.res.snacks || 0)}）</b><br><small>獸皮換肉鐵，或換【🦴叫工骨頭】觸發爆幹勁！</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button id="btnSwapFur" class="mBtn amber" type="button">換肉鐵 (🐾4)</button>
            <button id="btnSwapSnack" class="mBtn jade" type="button">🦴換3骨頭 (🐾2)</button>
            ${makeBuildingUpgradeBtnHtml(bObj)}
            ${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}
          </div>
        </div>
      </div>
    `;
    UI.openModal("🏠 木香豪華犬舍・梳毛互動＆獸皮兌換", html, (body) => {
      bindGarrisonBar(body, bObj, () => openKennelModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openKennelModal(bObj));
      const grBtn = body.querySelector("#btnKennelGroom");
      if (grBtn) UI.onTap(grBtn, () => {
        if (isFacilityBlocked(bObj, "kennel")) return;
        const left = Math.max(0, Math.ceil(((save.lastKennelGroomTs || 0) + groomCdMs - Date.now()) / 1000));
        if (left > 0) { UI.toast(`⏳ 犬將剛梳過毛，請等 ${left} 秒再來！`); return; }
        save.lastKennelGroomTs = Date.now();
        save.res.fur = (save.res.fur || 0) + furGain;
        save.res.snacks = (save.res.snacks || 0) + snkGain;
        AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast(`🐾 梳毛大滿足！免費獲得 🐾+${furGain} 獸皮 ＋ 🦴+${snkGain} 叫工骨頭！`);
        openKennelModal(bObj);
      });
      const snkBtn = body.querySelector("#btnSwapSnack");
      if (snkBtn) UI.onTap(snkBtn, () => {
        if (isFacilityBlocked(bObj, "kennel")) return;
        if (save.res.fur < 2) { UI.toast("獸皮不足 2 顆"); return; }
        save.res.fur -= 2; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 兌換成功！獲得 3 份叫工骨頭！"); openKennelModal(bObj);
      });
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnSwapFur"), () => {
        if (isFacilityBlocked(bObj, "kennel")) return;
        if (save.res.fur < 4) { UI.toast("獸皮不足 4 顆"); return; }
        save.res.fur -= 4; save.res.meat += 20; save.res.iron += 12; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🐾 兌換成功！"); openKennelModal(bObj);
      });
    });
  }


  // ==================== 🎁 指定主公賜寶禮包碼系統（開發者生成 → 指定主公名號專屬兌換） ====================
  const encodeLordGift = (lordName, tplId, star) => CALC.encodeLordGift(lordName, tplId, star);
  const decodeLordGift = (code) => CALC.decodeLordGift(code);
  function createSpecificEquip(tplId, star) {
    const tpl = D.EQUIP_TEMPLATES.find(t => t.id === tplId) || D.EQUIP_TEMPLATES[0];
    const afxCount = (tpl.rarity === "legend" || tpl.rarity === "epic") ? 2 : 1;
    const picked = new Set(), random = [];
    for (let i = 0; i < afxCount; i++) {
      const cands = D.AFFIX_POOL.filter(a => !picked.has(a.key));
      const a = cands[Math.floor(Math.random() * cands.length)];
      picked.add(a.key);
      random.push({ key: a.key, val: a.isInt ? a.max : Number(a.max.toFixed(2)) });
    }
    if (!save.blueprints.includes(tpl.id)) save.blueprints.push(tpl.id);
    return {
      uid: "eq_dev_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      tplId: tpl.id, name: tpl.name, slot: tpl.slot, ico: tpl.ico, rarity: tpl.rarity,
      star: Math.max(1, Math.min(5, Number(star) || 5)), fixed: { ...tpl.fixed }, random
    };
  }
  function redeemGiftCodePrompt() {
    UI.openModal("🎁 兌換主公專屬賜寶碼", `
      <div class="cardPanel">
        <b>目前登入主公：【${save.playerName || "未命名"}】</b><br>
        <small class="txtMuted">若禮包碼有指定主公名號，僅限對應主公可領取！</small>
        <div style="display:flex;gap:6px;margin-top:8px">
          <input id="inpGiftCode" class="devInput" type="text" placeholder="貼上 SHIN-... 賜寶碼">
          <button id="btnDoRedeem" class="mBtn jade" type="button">🎁 領取</button>
        </div>
      </div>
    `, (body) => {
      UI.onTap(body.querySelector("#btnDoRedeem"), () => {
        const raw = (body.querySelector("#inpGiftCode").value || "").trim();
        const data = decodeLordGift(raw);
        if (!data || !data.t) { UI.toast("❌ 賜寶碼格式無效！"); return; }
        if (data.n && data.n !== (save.playerName || "").trim()) {
          UI.toast(`🚫 此賜寶碼僅限主公【${data.n}】領取！`); return;
        }
        if (save.redeemedGifts.includes(raw)) { UI.toast("⚠️ 這組賜寶碼已經領取過囉！"); return; }
        const item = createSpecificEquip(data.t, data.s);
        save.bag.unshift(item);
        save.redeemedGifts.push(raw);
        persist(); renderHudAndDocks(true); AUD.playSfx("forge");
        UI.closeModal();
        UI.toast(`🎁 領取成功！獲得【${item.ico}${item.name} ★${item.star}】已入倉庫！`);
      });
    });
  }


  // ==================== ☁️ 跨裝置雲端指令與帳號同步（完全獨立於合作/PK，靠 Google 試算表跨手機生效！） ====================
  let cloudPollingBusy = false;
  function applyCloudAdminCommand(cmd) {
    if (!cmd || !cmd.id) return;
    if (cmd.id <= (save.lastAdminCmdId || 0)) return;
    save.lastAdminCmdId = cmd.id;
    const fromTxt = cmd.from || "開發者主公";
    if (cmd.type === "clear_wave") {
      if (screen === "march") {
        const st = activeStage();
        const kCnt = playerBoard.enemies.length + playerBoard.spawnLeft;
        playerBoard.enemies.forEach(e => {
          const [ec, er] = st.path[Math.min(st.path.length - 1, Math.floor(e.pathIdx))];
          playerBoard.vfx.push({ kind: "demonBurst", c2: ec, r2: er, color: "#ffe066", life: 0.48, maxLife: 0.48 });
        });
        playerBoard.enemies = [];
        playerBoard.spawnLeft = 0;
        playerBoard.gold += kCnt * 4;
        AUD.playSfx("crit");
        UI.toast(`⚡ 收到雲端神雷全清（由 ${fromTxt} 發動）！消滅 ${kCnt} 敵並收 💰+${kCnt * 4}！`, 5500);
      } else {
        UI.toast(`⚡ 收到 ${fromTxt} 的雲端全清指令（目前未在戰場中）`);
      }
      persist(); renderHudAndDocks(true);
    } else if (cmd.type === "win_stage") {
      if (screen === "march") {
        playerBoard.wave = 20;
        playerBoard.enemies = [];
        playerBoard.spawnLeft = 0;
        playerBoard.running = true;
        UI.toast(`🏆 收到雲端秒通指令（由 ${fromTxt} 發動）！`, 5000);
      }
      persist();
    } else if (cmd.type === "gift_item") {
      const p = cmd.payload || {};
      const item = createSpecificEquip(p.tplId, p.star || 5);
      save.bag.unshift(item);
      persist(); AUD.playSfx("forge"); renderHudAndDocks(true);
      UI.toast(`🎁 收到【${fromTxt}】跨裝置雲端賜寶：【${item.ico}${item.name} ★${item.star}】已直接入倉庫！`, 6000);
    } else if (cmd.type === "reset_save") {
      performFullFactoryReset({
        keepAdminCmdId: cmd.id,
        toastMsg: `🧨 收到【${fromTxt}】發出的跨裝置全清重置指令，所有資料已回到初次遊玩狀態！`
      });
    }
  }

  async function pollCloudAdminOnce() {
    if (!CLOUD || cloudPollingBusy || tabHidden) return;
    if (!save.playerName) return;
    cloudPollingBusy = true;
    try {
      const cmds = await CLOUD.pollCommands(save.playerName, save.lastAdminCmdId || 0);
      if (Array.isArray(cmds) && cmds.length) {
        cmds.sort((a, b) => a.id - b.id);
        for (const c of cmds) applyCloudAdminCommand(c);
      }
    } catch (e) {}
    cloudPollingBusy = false;
  }

  // ==================== ⚙️ 設定中心（音量／改名／省電／百科／開發者888+全製作圖+自動實測） ====================
  function openSettingsModal(tab) {
    tab = tab || "sys";
    const ap = AUD.getPrefs();
    let content = "";

    if (tab === "sys") {
      content = `
        ${screen !== "title" ? `
          <div class="cardPanel">
            <div style="display:flex;gap:7px;flex-wrap:wrap">
              <button id="btnSetHome" class="mBtn amber" type="button">🏠 返回主畫面</button>
              ${screen === "march" ? `<button id="btnSetVillage" class="mBtn jade" type="button">🏡 前往犬村建設</button>` : `<button id="btnSetChapter" class="mBtn jade" type="button">⚔️ 選擇章節出征</button>`}
            </div>
          </div>
        ` : ""}
        <div class="setRow">
          <span>📜 劇情回顧館（重看序章與各章劇情）</span>
          <button id="btnSetStoryArc" class="mBtn amber" type="button">📜 重看劇情</button>
        </div>
        <div class="setRow">
          <span>👤 主公名號：<b>${save.playerName || "未命名"}</b></span>
          <div style="display:flex;gap:5px">
            <button id="btnOpenGiftRedeem" class="mBtn amber" type="button">🎁 賜寶碼</button>
            <button id="btnRenameLord" class="mBtn" type="button">✏️ 改名</button>
          </div>
        </div>
        <div class="setRow">
          <span>🎵 背景音樂 (BGM)</span>
          <div style="display:flex;align-items:center;gap:8px">
            <input id="slBgm" type="range" min="0" max="100" value="${Math.round(ap.bgmVol * 100)}">
            <button id="btnTogBgm" class="mBtn ${ap.bgmOn ? "jade" : ""}" type="button">${ap.bgmOn ? "開" : "關"}</button>
          </div>
        </div>
        <div class="setRow">
          <span>🔊 戰鬥音效 (SFX)</span>
          <div style="display:flex;align-items:center;gap:8px">
            <input id="slSfx" type="range" min="0" max="100" value="${Math.round(ap.sfxVol * 100)}">
            <button id="btnTogSfx" class="mBtn ${ap.sfxOn ? "jade" : ""}" type="button">${ap.sfxOn ? "開" : "關"}</button>
          </div>
        </div>
        <div class="setRow">
          <span>🔋 手機省電模式（30fps / 降特效）</span>
          <button id="btnTogPower" class="mBtn ${save.powerSaver ? "jade" : ""}" type="button">${save.powerSaver ? "已開啟" : "標準 60fps"}</button>
        </div>
        <div class="setRow">
          <span>🔄 版本檢查 (${D.version}・全自動熱更新)</span>
          <button id="btnCheckUpd" class="mBtn jade" type="button">🔄 檢查更新</button>
        </div>
        <div class="setRow">
          <span>💾 清除資料（含存檔／音量／設定・回到初次遊玩）</span>
          <button id="btnResetAll" class="mBtn danger" type="button">清除全部資料</button>
        </div>
      `;
    } else if (tab === "wiki") {
      content = `
        <div class="devCard">
          <div class="devSecTitle"><span>🔥 五元素相剋循環表</span><small class="txtGood">打對 1.50× · 被剋 0.58×</small></div>
          <div class="elemCycleBox" style="font-size:13.5px;font-weight:900;text-align:center;padding:6px;background:rgba(0,0,0,0.35);border-radius:10px;color:#ffe699">
            🔥火 ▶ ❄️冰 ▶ 🌪️風 ▶ 🪨岩 ▶ ⚡雷 ▶ 🔥火
          </div>
          <table class="wikiTable">
            <tr><th>我方屬性</th><th>剋制 (1.50× 霓虹大字)</th><th>被剋 (0.58× 灰字▼)</th></tr>
            <tr><td>🔥 火</td><td>❄️ 冰</td><td>⚡ 雷</td></tr>
            <tr><td>❄️ 冰</td><td>🌪️ 風</td><td>🔥 火</td></tr>
            <tr><td>🌪️ 風</td><td>🪨 岩</td><td>❄️ 冰</td></tr>
            <tr><td>🪨 岩</td><td>⚡ 雷</td><td>🌪️ 風</td></tr>
            <tr><td>⚡ 雷</td><td>🔥 火</td><td>🪨 岩</td></tr>
          </table>
        </div>

        <div class="devCard">
          <div class="devSecTitle"><span>🌈 五大元素固有特效（普攻自動觸發）</span><small class="txtGood">法師強化 +50%</small></div>
          <table class="wikiTable">
            <tr><th>元素</th><th>固有特效</th><th>實戰機制</th></tr>
            ${D.ELEM_CYCLE.map(eid => {
              const el = D.ELEMENTS[eid], inn = D.ELEM_INNATAS[eid];
              return `<tr><td>${el.ico} ${el.name}</td><td><b>${inn.name}</b></td><td>${inn.desc}</td></tr>`;
            }).join("")}
          </table>
        </div>

        <div class="devCard">
          <div class="devSecTitle"><span>⚔️ 七大職業獨門絕學</span><small class="txtGold">極致分工</small></div>
          <table class="wikiTable">
            <tr><th>職業</th><th>獨門絕學</th><th>實戰機制</th></tr>
            ${Object.entries(D.CLASS_SIGNATURES).map(([role, cs]) => `<tr><td><b>${cs.ico} ${role}</b></td><td><b>${cs.name}</b></td><td>${cs.desc}</td></tr>`).join("")}
          </table>
        </div>

        <div class="glossGrid">
          ${D.ENCYCLOPEDIA.map(e => `<div class="glossCard"><small class="txtInfo">${e.cat}</small><h4>${e.name}</h4><div>${e.desc}</div></div>`).join("")}
        </div>
      `;
    } else {
      if (!devUnlocked) {
        content = `
          <div class="devCard">
            <div class="devSecTitle"><span>🛠️ 開發者主控台（輸入密碼解鎖）</span></div>
            <div style="display:flex;gap:8px;margin-top:6px">
              <input id="devPwdIn" class="devInput" type="password" inputmode="numeric" placeholder="輸入密碼">
              <button id="btnDevUnlock" class="mBtn amber" type="button">🔓 解鎖</button>
            </div>
          </div>
        `;
      } else {
        const cStat = CLOUD ? CLOUD.getStatus() : { tested: false, adminReady: false, url: "" };
        let subHtml = "";
        if (devSubTab === "battle") {
          subHtml = `
            <div class="devCard">
              <div class="devSecTitle"><span>⚡ 本機戰場指令</span><small style="color:#b8ae99">立即作用於目前畫面</small></div>
              <div class="devGrid2">
                <button id="devClearWave" class="devTileBtn danger" type="button"><b>💥 本機一鍵全清</b><small>秒清目前戰場全部妖獸</small></button>
                <button id="devWinStage" class="devTileBtn jade" type="button"><b>🏆 本機秒通本關</b><small>直接跳至第20波凱旋結算</small></button>
                <button id="devGold" class="devTileBtn amber" type="button"><b>💰 +2000 銅錢</b><small>補足本場點將與升等軍費</small></button>
                <button id="devTestDelivery" class="devTileBtn amber" type="button"><b>🛵 召喚外送便當</b><small>自動偵測最弱屬性+25%</small></button>
              </div>
            </div>

            <div class="devCard" style="border-color:#78e6ff">
              <div class="devSecTitle"><span>🌐 跨裝置遠端全清（不限合作/PK）</span><small style="color:#80f0bd">走雲端試算表直達其他手機</small></div>
              <label class="devFieldLabel">指定目標主公名號（填 <b>ALL</b> 代表影響全部裝置帳號）</label>
              <input id="devRemoteTarget" class="devSelectFull" type="text" placeholder="輸入對方主公名號，或輸入 ALL" value="ALL">
              <div class="devGrid2" style="margin-top:8px">
                <button id="btnCloudClearWave" class="devTileBtn danger" type="button"><b>⚡ 遠端戰場全清</b><small>其他手機7秒內自動神雷清怪</small></button>
                <button id="btnCloudWinStage" class="devTileBtn jade" type="button"><b>🏆 遠端秒通本關</b><small>讓目標帳號直接凱旋通關</small></button>
              </div>
              <button id="btnCloudResetAccount" class="mBtn danger" style="width:100%;margin-top:8px" type="button">🧨 遠端清檔重置目標帳號（封測刪檔用・需二次確認）</button>
            </div>
          `;
        } else if (devSubTab === "gift") {
          subHtml = `
            <div class="devCard" style="border-color:#ffd866">
              <div class="devSecTitle"><span>🌐 跨裝置雲端賜寶（不限合作/PK，自動空降對方倉庫！）</span></div>
              <label class="devFieldLabel">1. 選擇要賜予的神兵／搞笑裝備與星級</label>
              <select id="devGiftEquip" class="devSelectFull">
                ${D.EQUIP_TEMPLATES.map(t => `<option value="${t.id}">${t.ico} ${t.name}［${D.EQUIP_SLOTS[t.slot].name}］</option>`).join("")}
              </select>
              <div style="margin-top:7px">
                <select id="devGiftStar" class="devSelectFull">
                  <option value="5">★★★★★（★5 滿星神兵）</option>
                  <option value="3">★★★（★3 精煉裝備）</option>
                  <option value="1">★（★1 基礎裝備）</option>
                </select>
              </div>
              <label class="devFieldLabel">2. 目標主公名號（填對方主公名，或 <b>ALL</b> 全服發放）</label>
              <input id="devGiftLordName" class="devSelectFull" type="text" placeholder="例如：同事的主公名，或 ALL" value="${save.playerName || ""}">
              <button id="btnCloudGiftSend" class="mBtn jade" style="width:100%;margin-top:8px" type="button">☁️ 立即雲端發寶到對方帳號（對方免輸入碼自動收到！）</button>
              <div class="shareRow">
                <button id="btnDevGenGiftCode" class="mBtn amber" type="button">✉️ 備用碼</button>
                <button id="btnDevShareGiftLine" class="mBtn line" type="button">💬 LINE傳</button>
                <button id="btnDevShareGiftSys" class="mBtn" type="button">📲 藍牙分享</button>
              </div>
              <input id="devGiftCodeOut" class="devSelectFull" type="text" readonly placeholder="備用離線賜寶碼（免試算表也可領）" style="margin-top:6px;font-size:12px;color:#86ffbd">
            </div>

            <div class="devCard">
              <div class="devSecTitle"><span>⚔️ 本機直接穿給指定武將 ／ 犬村滿配</span></div>
              <select id="devGiftHero" class="devSelectFull">
                ${D.heroes.map(h => `<option value="${h.id}">${h.isSupport ? "👑" : ""}${h.fullName}（${D.FACTIONS[h.faction] ? D.FACTIONS[h.faction].name : "客卿"}・${h.role}）</option>`).join("")}
              </select>
              <div class="devGrid2" style="margin-top:8px">
                <button id="btnDevGiveHeroEq" class="devTileBtn amber" type="button"><b>⚔️ 賜予並穿上</b><small>配給上方武將</small></button>
                <button id="btnDevGiveFullSet" class="devTileBtn purple" type="button"><b>👑 全套★5神裝</b><small>四部位一次配齊</small></button>
                <button id="devRes" class="devTileBtn jade" type="button"><b>📦 全村資源＆軍功</b><small>🪵+400 🍖+400 🔩+250</small></button>
                <button id="devAllBp" class="devTileBtn purple" type="button"><b>📜 全套製作圖</b><small>解鎖全部神兵圖紙</small></button>
                <button id="devMaxLife" class="devTileBtn purple" type="button"><b>✨ 生活技能滿級</b><small>神匠／廚神／大宗師</small></button>
                <button id="devMaxLand" class="devTileBtn" type="button"><b>🌲 32×32 全拓荒</b><small>展開全部犬村封地</small></button>
              </div>
            </div>
          `;
        } else if (devSubTab === "event") {
          subHtml = `
            <div class="devCard">
              <div class="devSecTitle"><span>☁️ 雲端試算表連線管理（跨裝置核心）</span></div>
              <label class="devFieldLabel">Google Apps Script 部署網址（已預填你的《犬關羽排行榜》端點）</label>
              <input id="devCloudUrlIn" class="devSelectFull" type="text" style="font-size:11px" value="${cStat.url}">
              <div class="devGrid2" style="margin-top:8px">
                <button id="btnCloudPing" class="devTileBtn jade" type="button"><b>📡 測試雲端連線</b><small>檢查 AdminQueue 是否啟用</small></button>
                <button id="btnCopyGasCode" class="devTileBtn amber" type="button"><b>📋 複製後端腳本</b><small>貼到試算表 Apps Script 部署</small></button>
              </div>
              <div id="devCloudStatusMsg" style="font-size:11.5px;color:${cStat.adminReady ? "#7fffc4" : "#ffd685"};margin-top:7px;line-height:1.45">${cStat.adminReady ? "✅ 雲端指令中心已就緒，可隨時跨裝置全清與賜寶！" : (cStat.lastErr || "點「測試雲端連線」確認試算表後端版本；若為舊版請點右側複製腳本更新部署。")}</div>
            </div>
            <div class="devCard">
              <div class="devSecTitle"><span>🎭 搞笑事件與結算預覽</span></div>
              <div class="devGrid2">
                <button id="devEvKakashi" class="devTileBtn purple" type="button"><b>🍥 卡卡西通靈</b><small>預覽白髮忍者亂入</small></button>
                <button id="devEvGroom" class="devTileBtn" type="button"><b>🚐 行動美容車</b><small>預覽爆炸頭貴賓</small></button>
                <button id="devEvBell" class="devTileBtn" type="button"><b>🔔 神秘門鈴</b><small>預覽全村狂吠嚇賊</small></button>
                <button id="devTestSlack" class="devTileBtn amber" type="button"><b>🐟 測試武將摸魚</b><small>讓1位駐守武將偷溜去玩</small></button>
                <button id="devPrevVic" class="devTileBtn jade" type="button"><b>🏆 勝利大字報</b><small>預覽 MVP 結算</small></button>
                <button id="devPrevDef" class="devTileBtn danger" type="button"><b>😭 戰敗結算頁</b><small>預覽柴犬慰問診斷</small></button>
                <button id="devLock" class="devTileBtn danger" type="button"><b>🔒 鎖定開發者</b><small>立即登出 888 權限</small></button>
              </div>
            </div>
          `;
        } else {
          subHtml = `
            <div class="devCard" style="border-color:#80f0bd">
              <div class="devSecTitle">
                <span>🧪 200人＋多人Co-op/PK多方壓力實測</span>
                <div style="display:flex;gap:5px">
                  <button id="btnRunAutoTest" class="mBtn jade" type="button">▶ 跑測試</button>
                  <button id="btnCopyReport" class="mBtn amber" type="button">📋 複製</button>
                </div>
              </div>
              <textarea id="devReportBox" class="reportArea" style="height:240px" readonly placeholder="點擊「▶ 跑測試」，極速跑完 12 項系統檢核 ＋ 5 位 QA 評審 ＋ 200 位不同個性封測玩家 ＋ 原 7 組×6 章實測..."></textarea>
            </div>
          `;
        }

        content = `
          <div class="devConsoleHead">
            <div>
              <b style="font-size:14px;color:#ffe599">🛠️ 開發者主控台</b>
              <div style="margin-top:3px">
                <span class="devOnlineBadge ${cStat.adminReady ? "on" : "off"}">${cStat.adminReady ? "☁️ 雲端跨裝置指令已就緒" : "☁️ 試算表跨裝置通道（點「事件」測試）"}</span>
              </div>
            </div>
            <button id="devLockTop" class="mBtn danger" type="button">🔒</button>
          </div>
          <div class="devSubNav">
            <button class="devNavBtn ${devSubTab === "battle" ? "active" : ""}" data-dsub="battle" type="button">⚡ 全清</button>
            <button class="devNavBtn ${devSubTab === "gift" ? "active" : ""}" data-dsub="gift" type="button">🎁 賜寶</button>
            <button class="devNavBtn ${devSubTab === "event" ? "active" : ""}" data-dsub="event" type="button">☁️ 雲端</button>
            <button class="devNavBtn ${devSubTab === "qa" ? "active" : ""}" data-dsub="qa" type="button">🧪 實測</button>
          </div>
          ${subHtml}
        `;
      }
    }

    const html = `
      <div class="subTabs">
        <button class="subTabBtn ${tab === "sys" ? "active" : ""}" data-stab="sys" type="button">⚙️ 系統＆音量</button>
        <button class="subTabBtn ${tab === "wiki" ? "active" : ""}" data-stab="wiki" type="button">📖 遊戲百科</button>
        <button class="subTabBtn ${tab === "dev" ? "active" : ""}" data-stab="dev" type="button">🛠️ 開發者</button>
      </div>
      ${content}
    `;
    UI.openModal("⚙️ 設定・百科・系統功能", html, (body) => {
      body.querySelectorAll("[data-stab]").forEach(b => UI.onTap(b, () => openSettingsModal(b.dataset.stab)));
      const bind = (id, fn) => { const el = body.querySelector(id); if (el) UI.onTap(el, fn); };
      bind("#btnSetHome", () => { UI.closeModal(); enterView("title"); });
      bind("#btnSetVillage", () => { UI.closeModal(); enterView("village"); });
      bind("#btnSetChapter", () => { UI.closeModal(); openChapterSelectModal(); });
      bind("#btnSetStoryArc", () => { UI.closeModal(); openStoryArchiveModal(); });
      bind("#btnOpenGiftRedeem", () => { UI.closeModal(); redeemGiftCodePrompt(); });
      bind("#btnRenameLord", () => { save.playerName = ""; UI.closeModal(); checkFirstRunOnboarding(); });
      bind("#btnTogBgm", () => { AUD.setPrefs({ bgmOn: !ap.bgmOn }); openSettingsModal("sys"); });
      bind("#btnTogSfx", () => { AUD.setPrefs({ sfxOn: !ap.sfxOn }); openSettingsModal("sys"); });
      const s1 = body.querySelector("#slBgm"); if (s1) s1.oninput = () => AUD.setPrefs({ bgmVol: Number(s1.value) / 100 });
      const s2 = body.querySelector("#slSfx"); if (s2) s2.oninput = () => AUD.setPrefs({ sfxVol: Number(s2.value) / 100 });
      bind("#btnTogPower", () => { save.powerSaver = !save.powerSaver; persist(); UI.toast(save.powerSaver ? "🔋 已開啟省電模式" : "⚡ 切回標準 60fps"); openSettingsModal("sys"); });
      bind("#btnCheckUpd", () => UI.checkVersionOnline(false));
      bind("#btnResetAll", () => {
        if (!confirm("⚠️ 確定要【清除全部資料】嗎？\n所有存檔、主公名號、勢力、武將等級與天賦、神兵裝備、製作圖、犬村建築、音量與偏好設定都會永久清除，並完全回到第一次遊玩狀態！")) return;
        performFullFactoryReset({ toastMsg: "🧨 已清除全部資料，回到第一次遊玩狀態！" });
      });

      const tryDevUnlock = () => {
        const inp = body.querySelector("#devPwdIn");
        if (inp && (inp.value || "").trim() === "888") {
          devUnlocked = true; AUD.playSfx("coin"); UI.toast("🔓 開發者模式已解鎖（僅限本次開啟）！"); openSettingsModal("dev");
        } else UI.toast("❌ 密碼錯誤");
      };
      bind("#btnDevUnlock", tryDevUnlock);
      const pwdInp = body.querySelector("#devPwdIn");
      if (pwdInp) pwdInp.addEventListener("keydown", (e) => { if (e.key === "Enter") tryDevUnlock(); });
      if (devUnlocked) {
        body.querySelectorAll("[data-dsub]").forEach(b => UI.onTap(b, () => { devSubTab = b.dataset.dsub; openSettingsModal("dev"); }));
        bind("#devLockTop", () => { devUnlocked = false; openSettingsModal("dev"); });
        bind("#devLock", () => { devUnlocked = false; openSettingsModal("dev"); });

        bind("#devClearWave", () => {
          if (screen !== "march") { UI.toast("請先進入出征戰場再按一鍵全清！"); return; }
          const st = activeStage();
          let killed = playerBoard.enemies.length + playerBoard.spawnLeft;
          const bonusGold = killed * 4;
          playerBoard.enemies.forEach(e => {
            const [ec, er] = st.path[Math.min(st.path.length - 1, Math.floor(e.pathIdx))];
            playerBoard.vfx.push({ kind: "demonBurst", c2: ec, r2: er, color: "#ffe066", life: 0.4, maxLife: 0.4 });
          });
          playerBoard.enemies = [];
          playerBoard.spawnLeft = 0;
          playerBoard.gold += bonusGold;
          if (!playerBoard.running && playerBoard.wave < 20) {
            playerBoard.wave++;
            playerBoard.running = true;
          }
          AUD.playSfx("crit");
          UI.closeModal();
          UI.toast(`💥 本機一鍵全清！消滅 ${killed} 敵並收 💰+${bonusGold}`);
          renderHudAndDocks(true);
        });
        bind("#devWinStage", () => {
          if (screen !== "march") { UI.toast("請先進入出征戰場！"); return; }
          playerBoard.wave = 20;
          playerBoard.enemies = [];
          playerBoard.spawnLeft = 0;
          playerBoard.running = true;
          UI.closeModal();
          UI.toast("🏆 已觸發本關秒通凱旋結算！");
        });

        // 🌐 跨裝置雲端指令（與合作/PK完全無關，直接寫入 Google 試算表通知其他裝置！）
        const sendCloudCmd = async (type, targetVal, payload, okMsg) => {
          if (!CLOUD) { UI.toast("雲端模組未載入"); return; }
          const target = (targetVal || "ALL").trim() || "ALL";
          UI.toast(`☁️ 正在發送跨裝置指令給【${target === "ALL" ? "全體帳號" : target}】...`);
          try {
            await CLOUD.pushAdminCmd(type, target, payload, save.playerName || "開發者主公");
            AUD.playSfx("coin");
            UI.toast(okMsg.replace("{T}", target === "ALL" ? "全體帳號" : target), 5200);
          } catch (err) {
            UI.toast("⚠️ " + (err && err.message ? err.message : "發送失敗，請到「☁️雲端」分頁複製新版後端腳本部署"), 6000);
          }
        };
        bind("#btnCloudClearWave", () => {
          const t = (body.querySelector("#devRemoteTarget").value || "ALL").trim();
          sendCloudCmd("clear_wave", t, {}, "⚡ 已發出跨裝置戰場全清！目標【{T}】的手機 7 秒內自動天降神雷清場！");
        });
        bind("#btnCloudWinStage", () => {
          const t = (body.querySelector("#devRemoteTarget").value || "ALL").trim();
          sendCloudCmd("win_stage", t, {}, "🏆 已發出跨裝置秒通指令！目標【{T}】將直接通關！");
        });
        bind("#btnCloudResetAccount", () => {
          const t = (body.querySelector("#devRemoteTarget").value || "").trim();
          if (!t) { UI.toast("請先輸入目標主公名號（或填 ALL）！"); return; }
          if (!confirm(`⚠️ 警告：確定要遠端清空【${t === "ALL" ? "全部帳號" : t}】在其他設備上的所有存檔與裝備嗎？`)) return;
          sendCloudCmd("reset_save", t, {}, "🧨 已發出遠端清檔重置指令！目標【{T}】連線後存檔將歸零重開！");
        });
        bind("#btnCloudGiftSend", () => {
          const t = (body.querySelector("#devGiftLordName").value || "ALL").trim();
          const tid = body.querySelector("#devGiftEquip").value;
          const star = Number(body.querySelector("#devGiftStar").value) || 5;
          const tpl = D.EQUIP_TEMPLATES.find(x => x.id === tid) || D.EQUIP_TEMPLATES[0];
          sendCloudCmd("gift_item", t, { tplId: tpl.id, star }, `☁️ 已雲端發寶【${tpl.ico}${tpl.name} ★${star}】給【{T}】！對方手機免輸入碼自動入庫！`);
        });

        bind("#btnCloudPing", async () => {
          const urlIn = body.querySelector("#devCloudUrlIn");
          if (urlIn && CLOUD) CLOUD.setUrl(urlIn.value);
          const msgEl = body.querySelector("#devCloudStatusMsg");
          if (msgEl) msgEl.textContent = "📡 連線測試中...";
          const st = await CLOUD.pingAdmin();
          if (msgEl) {
            msgEl.style.color = st.adminReady ? "#7fffc4" : "#ff9b8a";
            msgEl.textContent = st.adminReady ? "✅ 雲端指令中心已啟用！跨裝置全清與賜寶完全就緒！" : ("⚠️ " + st.lastErr);
          }
          UI.toast(st.adminReady ? "✅ 雲端試算表連線成功！" : "⚠️ 試算表需更新部署新版 Apps Script");
        });
        bind("#btnCopyGasCode", async () => {
          if (!CLOUD) return;
          const code = CLOUD.getGasScriptCode();
          try {
            await navigator.clipboard.writeText(code);
            UI.toast("📋 已複製新版 Apps Script 程式碼！貼回試算表「擴充功能 → Apps Script」部署新版本即可！", 5500);
          } catch (e) {
            UI.toast("請從壓縮包裡的 cloud_admin_gas.gs 複製貼上至 Apps Script！");
          }
        });

        bind("#btnDevGiveHeroEq", () => {
          const hid = body.querySelector("#devGiftHero").value;
          const tid = body.querySelector("#devGiftEquip").value;
          const star = Number(body.querySelector("#devGiftStar").value) || 5;
          const h = D.heroes.find(x => x.id === hid);
          if (!h) return;
          const item = createSpecificEquip(tid, star);
          save.bag.unshift(item);
          if (!save.equipped[h.id]) save.equipped[h.id] = { weapon: null, armor: null, mount: null, trinket: null };
          save.equipped[h.id][item.slot] = item.uid;
          persist(); AUD.playSfx("forge"); renderHudAndDocks(true);
          UI.toast(`🎁 已將【${item.ico}${item.name} ★${item.star}】賜予並穿在 ${h.fullName} 身上！`);
        });
        bind("#btnDevGiveFullSet", () => {
          const hid = body.querySelector("#devGiftHero").value;
          const h = D.heroes.find(x => x.id === hid);
          if (!h) return;
          const bestBySlot = { weapon: h.dmgType === "magic" ? "wpn_bagua_fan" : "wpn_halberd", armor: "arm_dragonmail", mount: "mnt_chitu", trinket: "trk_jadeseal" };
          if (!save.equipped[h.id]) save.equipped[h.id] = { weapon: null, armor: null, mount: null, trinket: null };
          Object.entries(bestBySlot).forEach(([sl, tid]) => {
            const it = createSpecificEquip(tid, 5);
            save.bag.unshift(it);
            save.equipped[h.id][sl] = it.uid;
          });
          persist(); AUD.playSfx("forge"); renderHudAndDocks(true);
          UI.toast(`👑 已賜予 ${h.fullName} 全套 ★5 頂級神裝！`);
        });
        const genGift = () => {
          const lord = (body.querySelector("#devGiftLordName").value || "").trim();
          const tid = body.querySelector("#devGiftEquip").value;
          const star = Number(body.querySelector("#devGiftStar").value) || 5;
          const code = encodeLordGift(lord === "ALL" ? "" : lord, tid, star);
          const outEl = body.querySelector("#devGiftCodeOut");
          if (outEl) outEl.value = code;
          return { lord, code };
        };
        bind("#btnDevGenGiftCode", async () => {
          const { lord, code } = genGift();
          try { await navigator.clipboard.writeText(code); UI.toast(`✉️ 已生成並複製給【${lord || "任意主公"}】的備用賜寶碼！`); }
          catch (e) { UI.toast(`✉️ 已生成給【${lord || "任意主公"}】的備用賜寶碼！`); }
        });
        bind("#btnDevShareGiftLine", () => {
          const { lord, code } = genGift();
          UI.shareInvite("《真•犬國無雙》專屬賜寶碼", `🎁 送給主公【${lord || "好友"}】的專屬神兵賜寶碼（進 ⚙️設定 → 🎁賜寶碼 領取）：\n${code}`, "", true);
        });
        bind("#btnDevShareGiftSys", () => {
          const { lord, code } = genGift();
          UI.shareInvite("《真•犬國無雙》專屬賜寶碼", `🎁 送給主公【${lord || "好友"}】的專屬神兵賜寶碼（進 ⚙️設定 → 🎁賜寶碼 領取）：\n${code}`, "", false);
        });
        bind("#devGold", () => { playerBoard.gold += 2000; renderHudAndDocks(true); UI.toast("💰+2000 銅錢"); });
        bind("#devRes", () => { save.res.wood += 400; save.res.meat += 400; save.res.iron += 250; save.res.fur += 30; save.res.snacks = (save.res.snacks || 0) + 20; save.res.medals += 15; save.res.forgeTickets += 3; save.res.mythicCores = (save.res.mythicCores || 0) + 5; persist(); renderHudAndDocks(true); UI.toast("📦 全村資源＆軍功＆🔥神話火種已補滿！"); });
        bind("#devAllBp", () => { save.blueprints = D.EQUIP_TEMPLATES.map(t => t.id); persist(); UI.toast(`📜 已解鎖全部 ${save.blueprints.length} 張神兵製作圖！`); });
        bind("#devMaxLife", () => { Object.keys(D.LIFE_SKILLS).forEach(k => save.lifeXp[k] = 500); persist(); UI.toast("✨ 全生活技能升至神匠／宗師！"); });
        bind("#devMaxLand", () => { save.landTier = D.LAND_TIERS.length - 1; persist(); UI.toast("🌲 已解鎖 32×32 全地圖！"); });
        bind("#devTestDelivery", () => {
          const weakEl = detectWeakestElement(playerBoard);
          UI.closeModal();
          dispatchDeliveryShiba(playerBoard, activeStage(), `🍱剋${D.ELEMENTS[weakEl].ico}`, () => {
            playerBoard.activeBentoElem = weakEl; playerBoard.activeBentoPct = 0.25;
            UI.toast(`🛵 外送員飆車送達！【剋${D.ELEMENTS[weakEl].ico}${D.ELEMENTS[weakEl].name}便當】+25% 傷！`);
            renderHudAndDocks(true);
          });
        });
        bind("#devEvKakashi", () => { UI.closeModal(); openFunnyEventModal("kakashi"); });
        bind("#devEvGroom", () => { UI.closeModal(); openFunnyEventModal("grooming"); });
        bind("#devEvBell", () => { UI.closeModal(); openFunnyEventModal("doorbell"); });
        bind("#devTestSlack", () => { UI.closeModal(); enterView("village"); triggerRandomSlackTest(); });
        bind("#devPrevVic", () => { UI.closeModal(); openVictoryResultModal(activeStage(), 19, { wood: 144, meat: 118, iron: 67, blueprints: ["🐉青龍真焰偃月刀"] }); });
        bind("#devPrevDef", () => { UI.closeModal(); openDefeatResultModal(activeStage(), 12, 9, "ice", { wood: 48, meat: 40, iron: 23, blueprints: ["🔱龍膽亮銀槍"] }); });
        bind("#btnRunAutoTest", () => {
          const box = body.querySelector("#devReportBox");
          try { box.value = AT.runFullReport(); UI.toast("✅ 200人封測＋5位QA＋42組經典實測完成！"); }
          catch (err) { box.value = "測試發生例外：" + (err && err.message ? err.message : String(err)); }
        });
        bind("#btnCopyReport", async () => {
          const box = body.querySelector("#devReportBox");
          if (!box.value) box.value = AT.runFullReport();
          try { await navigator.clipboard.writeText(box.value); UI.toast("📋 已複製測試心得！"); }
          catch (e) { box.select(); document.execCommand("copy"); UI.toast("📋 已選取測試心得"); }
        });
      }
    });
  }


  // ==================== 🌐 好友 4 碼密碼連線大廳＆真・雙人合作同步 ====================
  let netSyncTimer = 0;
  let lastVsSendTs = 0;

  function triggerBoardRally(targetBoard, labelTxt) {
    targetBoard.units.forEach(u => {
      if (!u.isSupport) {
        u.buffTimer = Math.max(u.buffTimer || 0, 6.0);
        u.buffType = "rally";
        u.buffSource = labelTxt || "全隊鼓舞";
        u.rage = Math.min(100, (u.rage || 0) + 20);
        u.healFlash = 0.45;
      }
    });
    const stNow = activeStage();
    if (stNow && targetBoard.units.length) {
      const sample = targetBoard.units[0];
      targetBoard.fxTexts.push({ cx: sample.c, cy: sample.r, ox: 0, oy: -26, text: "🥁" + (labelTxt || "全隊鼓舞!"), color: "#88ffd0", big: true, isCrit: true, life: 1.5 });
    }
  }

  function updateVsStatusBadge(rttMs, transport) {
    const tag = document.getElementById("vsModeTag");
    if (!tag) return;
    if (!NET || !NET.isOnline()) {
      tag.textContent = battleMode === "pvp" ? "🔥 PK · AI練習" : "🤝 協力 · AI練習";
      return;
    }
    if (battleMode === "coop") {
      const msTxt = rttMs > 0 ? ` ${rttMs}ms` : "";
      tag.textContent = `🤝 合體犬村 ❤️${playerBoard.hp}/30${msTxt}`;
      return;
    }
    const dot = rttMs > 0 ? (rttMs <= 110 ? "🟢" : (rttMs <= 260 ? "🟡" : "🔴")) : "🟢";
    tag.textContent = `🔥 PK ${dot}${rttMs > 0 ? rttMs + "ms" : "已連線"}`;
  }

  function applyRemoteBoardSnapshot(snap) {
    if (!snap) return;
    // 在合作模式下，血條為合體犬村共享（由事件即時同步），不覆蓋較小值以免閃跳
    if (battleMode !== "coop" && snap.hp != null) partnerBoard.hp = snap.hp;
    if (snap.wave != null) partnerBoard.wave = snap.wave;
    partnerBoard.running = !!snap.running;
    if (Array.isArray(snap.d) && snap.d.length) partnerBoard.drumTiles = snap.d;
    if (Array.isArray(snap.u)) {
      partnerBoard.units = snap.u.map((x, idx) => ({
        uid: 9000 + idx, heroId: x[0], c: x[1], r: x[2], lv: x[3] || 1,
        isSupport: !!(D.heroes.find(h => h.id === x[0]) || {}).isSupport,
        demon: !!x[4], rage: x[5] || 0, demonTimer: x[4] ? 10 : 0,
        hp: 320, maxHp: 320, ghostHp: 320, healFlash: 0, buffTimer: 0,
        cdTimer: 1, solCd: 99, atkAnim: 0, atkDirX: 0, atkDirY: 0, facingLeft: false, spawnAnim: 0, soldier: null
      }));
      recomputeBoardSynergies(partnerBoard);
    }
    if (Array.isArray(snap.e)) {
      partnerBoard.enemies = snap.e.map((x, idx) => ({
        id: 8000 + idx, pathIdx: x[0], hp: x[1], maxHp: Math.max(1, x[2]), ghostHp: x[1],
        shield: x[3] || 0, maxShield: x[4] || 0, elem: x[5] || "earth",
        isBoss: !!x[6], isElite: !!x[7], flying: !!x[8], armor: 0, mdef: 0, speed: 0,
        hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0, slowT: 0, vulnT: 0, shredT: 0
      }));
    }
    renderHudAndDocks(false);
  }

  function sendBoardSnapshot() {
    if (!NET || !NET.isOnline()) return;
    NET.send({
      type: "snap",
      hp: playerBoard.hp,
      wave: playerBoard.wave,
      running: playerBoard.running,
      g: Math.floor(playerBoard.gold),
      d: playerBoard.drumTiles || [],
      u: playerBoard.units.map(u => [u.heroId, u.c, u.r, u.lv, u.demon ? 1 : 0, Math.round(u.rage || 0)]),
      e: playerBoard.enemies.slice(0, 24).map(e => [Number(e.pathIdx.toFixed(2)), Math.round(e.hp), Math.round(e.maxHp), Math.round(e.shield || 0), Math.round(e.maxShield || 0), e.elem, e.isBoss ? 1 : 0, e.isElite ? 1 : 0, e.flying ? 1 : 0])
    });
  }

  function setupMultiplayerHandlers() {
    if (!NET) return;
    NET.setHandlers({
      onPing: (rttMs, transport) => updateVsStatusBadge(rttMs, transport),
      onConnected: (info) => {
        customRandomStage = null;
        coopKillCounter = 0;
        speedMul = 1;
        const spdBtn = document.getElementById("btnSpeed");
        if (spdBtn) spdBtn.textContent = "1x";
        save.stageIdx = Math.max(0, Math.min(D.stages.length - 1, Number(info.stageIdx) || 0));
        save.diffId = info.diffId || "novice";
        const st = D.stages[save.stageIdx] || D.stages[0];
        playerBoard = makeBoard(st);
        partnerBoard = makeBoard(st);
        if (info.mode === "coop") {
          playerBoard.hp = 30;
          partnerBoard.hp = 30;
        }
        if (Array.isArray(info.drumTiles) && info.drumTiles.length) {
          playerBoard.drumTiles = [...info.drumTiles];
          partnerBoard.drumTiles = [...info.drumTiles];
        }
        UI.closeModal(true);
        enterView("march", info.mode, false);
        if (Array.isArray(info.drumTiles) && info.drumTiles.length) {
          partnerBoard.drumTiles = [...info.drumTiles];
        }
        if (info.mode === "coop") {
          playerBoard.hp = 30;
          partnerBoard.hp = 30;
        }
        const pBadge = document.getElementById("partnerBadgeName");
        if (pBadge) pBadge.textContent = (info.mode === "pvp" ? "🔥 對手：" : "🤝 隊友：") + info.peerName;
        updateVsStatusBadge(0, info.transport);
        UI.toast(info.mode === "coop"
          ? `🤝 已與【${info.peerName}】連線！合體犬村共享 ❤️30、波次與倍速全程同步！`
          : `🔥 已與【${info.peerName}】連線開戰！${st.shortName}・${activeDifficulty().name}`, 4800);
        renderHudAndDocks(true);
        sendBoardSnapshot();
      },
      onMessage: (msg) => {
        if (msg.type === "snap") {
          applyRemoteBoardSnapshot(msg);
        } else if (msg.type === "wave_start") {
          const targetW = Number(msg.wave) || 0;
          if (targetW > playerBoard.wave && targetW <= 20) {
            launchNextWave(true, targetW);
          }
        } else if (msg.type === "sync_cfg") {
          if (battleMode === "coop") {
            speedMul = msg.speedMul === 2 ? 2 : 1;
            const spdBtn = document.getElementById("btnSpeed");
            if (spdBtn) spdBtn.textContent = speedMul + "x";
            save.autoWave = !!msg.autoWave;
            UI.toast(`🔄 已同步隊友設定：${speedMul}x 倍速・連波${save.autoWave ? "開" : "關"}`, 2200);
            renderHudAndDocks(true);
          }
        } else if (msg.type === "coop_leak") {
          if (battleMode === "coop") {
            const dmg = Number(msg.dmg) || 1;
            playerBoard.hp = Math.max(0, playerBoard.hp - dmg);
            partnerBoard.hp = playerBoard.hp;
            updateVsStatusBadge(NET.getState().rttMs, NET.getState().transport);
            UI.toast(`🚨 隊友防線漏怪 -${dmg}！合體犬村剩 ❤️${playerBoard.hp}/30`, 3000);
            renderHudAndDocks(true);
            if (playerBoard.hp <= 0) {
              playerBoard.running = false;
              const medalsGot = playerBoard.wave >= 3 ? Math.min(10, Math.max(2, Math.floor(playerBoard.wave * 0.45))) : 0;
              if (medalsGot > 0) save.res.medals += medalsGot;
              persist();
              openDefeatResultModal(activeStage(), playerBoard.wave, medalsGot, msg.elem || "earth", playerBoard.runLoot);
            }
          }
        } else if (msg.type === "coop_heal") {
          if (battleMode === "coop") {
            const amt = Number(msg.amt) || 1;
            playerBoard.hp = Math.min(30, playerBoard.hp + amt);
            partnerBoard.hp = playerBoard.hp;
            updateVsStatusBadge(NET.getState().rttMs, NET.getState().transport);
            UI.toast(`❤️ 隊友後勤犬支援合體犬村 +${amt}（❤️${playerBoard.hp}/30）`, 2800);
            renderHudAndDocks(true);
          }
        } else if (msg.type === "coop_rally") {
          if (battleMode === "coop") {
            triggerBoardRally(playerBoard, "隊友鼓舞!");
            AUD.playSfx("demon");
            UI.toast(`🥁 隊友【${NET.getState().peerName}】吹響鼓舞號角！全隊 +25% 攻速 +15% 暴擊 +20 魔氣（6 秒）！`, 4200);
            renderHudAndDocks(true);
          }
        } else if (msg.type === "coop_share_gold") {
          const amt = Number(msg.amt) || 3;
          playerBoard.gold += amt;
          UI.toast(`🤝 隊友殺敵分紅 💰+${amt}`, 2000);
          renderHudAndDocks(false);
        } else if (msg.type === "coop_defeat") {
          if (battleMode === "coop" && playerBoard.hp > 0) {
            playerBoard.hp = 0; partnerBoard.hp = 0; playerBoard.running = false;
            const medalsGot = playerBoard.wave >= 3 ? Math.min(10, Math.max(2, Math.floor(playerBoard.wave * 0.45))) : 0;
            if (medalsGot > 0) save.res.medals += medalsGot;
            persist();
            openDefeatResultModal(activeStage(), playerBoard.wave, medalsGot, "earth", playerBoard.runLoot);
          }
        } else if (msg.type === "pvp_monster") {
          if (playerBoard.wave < 1) return;
          const st = activeStage();
          const wDef = st.waves[Math.max(0, playerBoard.wave - 1)];
          const dMul = activeDifficulty().mul;
          const hp = Math.round(wDef.hp * dMul * 1.35);
          const sh = Math.round(hp * 0.55);
          playerBoard.enemies.push({
            id: Math.random(), pathIdx: 0, hp, maxHp: hp, ghostHp: hp,
            shield: sh, maxShield: sh, armor: 0.25, mdef: 0.20, elem: msg.elem || wDef.elem,
            speed: 0.68, flying: false, isBoss: false, isElite: true, stealthed: false, stealthTimer: 0,
            goldVal: 10, isPvpSent: true, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0, slowT: 0, vulnT: 0, shredT: 0
          });
          AUD.playSfx("demon");
          UI.toast(`👹 好友【${NET.getState().peerName}】空投了一隻魔化干擾怪到你盤面！`);
        } else if (msg.type === "coop_gold") {
          const amt = Number(msg.amt) || 30;
          playerBoard.gold += amt;
          AUD.playSfx("coin");
          UI.toast(`💰 隊友【${NET.getState().peerName}】緊急支援你 💰+${amt} 銅錢！`);
          renderHudAndDocks(true);
        } else if (msg.type === "emote") {
          UI.toast(`📣 【${NET.getState().peerName}】：${msg.text || "衝啊！"}`, 3500);
        } else if (msg.type === "victory") {
          const myD = Math.max(1, Math.round(playerBoard.units.reduce((s, x) => s + (x.dmgDealt || 0), 0)));
          const peerD = Math.max(0, Number(msg.totalDmg) || 0);
          const myPct = Math.round(myD * 100 / Math.max(1, myD + peerD));
          if (battleMode === "pvp") {
            UI.toast(`🏁 對手【${NET.getState().peerName}】搶先打穿第 20 波！你獲得 PK 亞軍！`, 5500);
          } else {
            UI.toast(`🎉 隊友【${NET.getState().peerName}】已守住第 20 波！（輸出貢獻 你 ${myPct}% / 隊友 ${100 - myPct}%）`, 5500);
          }
        } else if (msg.type === "defeat") {
          if (battleMode === "pvp") {
            UI.toast(`🏆 對手【${NET.getState().peerName}】防線失守，你贏得連線 PK 勝利！`, 5500);
            openVictoryResultModal(activeStage(), playerBoard.hp, playerBoard.runLoot);
          } else {
            UI.toast(`⚠️ 隊友【${NET.getState().peerName}】犬村遭攻破！撐住守到最後！`, 5000);
          }
        }
      },
      onDisconnect: (reason) => {
        UI.toast(`⚠️ ${reason}`, 5000);
        const pBadge = document.getElementById("partnerBadgeName");
        if (pBadge) pBadge.textContent = battleMode === "pvp" ? "🔥 對手AI" : "🤝 隊友AI";
        updateVsStatusBadge(0, "none");
      }
    });
  }

  function openMultiplayerLobbyModal(mode, prefillRoom, preserveScroll) {
    setupMultiplayerHandlers();
    const isPvp = mode === "pvp";
    const curSt = D.stages[save.stageIdx] || D.stages[0];
    const html = `
      <div class="cardPanel" style="border-color:${isPvp ? "#ff7b6b" : "#78f0be"}">
        <b>${isPvp ? "🔥 雙人即時 PK（互丟魔怪・比誰撐到最後！）" : "🤝 雙人合作守村（合體30血・波次倍速同步・支援＆鼓舞全隊！）"}</b><br>
        <small style="color:#d6cbb5">${isPvp ? "兩人各守一盤、互丟魔化干擾怪。" : "兩邊共享合體犬村 ❤️30，每 10 殺自動分紅給隊友，還能花錢送軍費或吹號角雙盤爆氣！"}</small>
      </div>

      <div class="secStepHead"><span class="secStepTitle">🚩 選擇出戰國家</span></div>
      <div class="facPickGrid">
        ${Object.values(D.FACTIONS).map(f => `
          <button class="facPickBtn facWarFlag ${f.id} ${save.faction === f.id ? "active" : ""}" data-mp-fac="${f.id}" type="button">
            <span class="flagPoleTop" aria-hidden="true"></span>
            <span class="flagBody">
              <span class="flagSealCrest">${f.seal}</span>
              <b>${f.name}</b>
              <small>${f.desc}</small>
            </span>
          </button>
        `).join("")}
      </div>

      <div class="cardPanel">
        <b>🗺️ 關卡與難度（以房主設定為準，連線自動同步）</b>
        <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:6px;margin-top:7px">
          <select id="mpStageSel" class="devSelectFull" style="padding:7px 8px;font-size:12.5px">
            ${D.stages.map((s, idx) => `<option value="${idx}" ${idx === (save.stageIdx || 0) ? "selected" : ""}>${s.name}</option>`).join("")}
          </select>
          <select id="mpDiffSel" class="devSelectFull" style="padding:7px 8px;font-size:12.5px">
            ${D.DIFFICULTIES.map(d => `<option value="${d.id}" ${d.id === save.diffId ? "selected" : ""}>${d.ico}${d.name}(${d.mul}×)</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="cardPanel">
        <b>🔑 產生連線密碼（房主）</b>
        <button id="btnMpHost" class="mBtn jade" style="width:100%;margin-top:8px;padding:10px;font-size:14.5px" type="button">🔑 產生 4 碼密碼</button>
        <div id="mpRoomBox"></div>
      </div>

      <div class="cardPanel">
        <b>🔢 輸入對方密碼（房客）</b>
        <div style="display:flex;gap:8px;margin-top:8px;align-items:stretch">
          <input id="inpMpRoom" class="devInput mpPassInput" type="tel" inputmode="numeric" maxlength="4" placeholder="0000" value="${prefillRoom || ""}">
          <button id="btnMpJoin" class="mBtn amber" style="flex:none;padding:0 16px;font-size:14px" type="button">🚀 進入</button>
        </div>
      </div>

      <div id="mpStatusLine" style="font-size:12.5px;color:#9beeff;margin:6px 0;min-height:18px;font-weight:800;text-align:center"></div>
      <button id="btnMpOfflineAi" class="mBtn" style="width:100%" type="button">🤖 先跟 AI ${isPvp ? "對戰" : "合作"}練習（${curSt.shortName}）</button>
    `;
    UI.openModal(isPvp ? "🔥 雙人 PK 密碼連線" : "🤝 雙人合作密碼連線", html, (body) => {
      const statusEl = body.querySelector("#mpStatusLine");
      const roomBox = body.querySelector("#mpRoomBox");
      const buildMyInfo = () => {
        const stUse = D.stages[save.stageIdx || 0] || D.stages[0];
        return {
          name: save.playerName || "主公",
          faction: save.faction,
          stageIdx: save.stageIdx || 0,
          diffId: save.diffId || "novice",
          drumTiles: D.rollRandomDrums ? D.rollRandomDrums(stUse) : []
        };
      };
      NET.setHandlers({
        onStatus: (msg, isErr) => {
          if (statusEl) { statusEl.textContent = msg; statusEl.style.color = isErr ? "#ff9280" : "#86ffbd"; }
        }
      });
      body.querySelectorAll("[data-mp-fac]").forEach(btn => UI.onTap(btn, () => {
        save.faction = btn.dataset.mpFac;
        persist(); updateTitleLordBadge(); UI.renderTitleHeroStage(save.faction);
        openMultiplayerLobbyModal(mode, (body.querySelector("#inpMpRoom").value || "").trim(), true);
      }));
      const stSel = body.querySelector("#mpStageSel");
      if (stSel) stSel.onchange = () => { save.stageIdx = Number(stSel.value) || 0; persist(); };
      const dfSel = body.querySelector("#mpDiffSel");
      if (dfSel) dfSel.onchange = () => { save.diffId = dfSel.value || "novice"; persist(); };

      UI.onTap(body.querySelector("#btnMpHost"), async () => {
        try {
          const code = await NET.hostRoom(mode, buildMyInfo());
          roomBox.innerHTML = `<div class="mpPassBox"><small style="color:#d6cbb5">請朋友輸入這組密碼，系統將自動連線進場</small><div class="mpPassCode">${code}</div></div>`;
        } catch (err) {
          if (statusEl) { statusEl.textContent = "⚠️ " + err.message; statusEl.style.color = "#ff9280"; }
        }
      });
      UI.onTap(body.querySelector("#btnMpJoin"), async () => {
        const code = (body.querySelector("#inpMpRoom").value || "").trim();
        try {
          await NET.joinRoom(code, mode, buildMyInfo());
        } catch (err) {
          if (statusEl) { statusEl.textContent = "⚠️ " + err.message; statusEl.style.color = "#ff9280"; }
        }
      });
      UI.onTap(body.querySelector("#btnMpOfflineAi"), () => {
        NET.disconnect(true);
        playerBoard = makeBoard(activeStage()); partnerBoard = makeBoard(activeStage());
        UI.closeModal();
        enterView("march", mode, false);
      });
    }, false, !!preserveScroll);
  }

  // ==================== 全域事件綁定 ====================
  document.addEventListener("visibilitychange", () => {
    tabHidden = document.hidden;
    if (tabHidden) AUD.pauseAll();
    else { lastTs = performance.now(); AUD.resumeAll(); }
  });

  UI.onTap(document.getElementById("btnTitleSolo"), openChapterSelectModal);
  UI.onTap(document.getElementById("btnTitleCoop"), () => openMultiplayerLobbyModal("coop"));
  UI.onTap(document.getElementById("btnTitlePvp"), () => openMultiplayerLobbyModal("pvp"));
  UI.onTap(document.getElementById("btnTitleVillage"), () => enterView("village"));
  UI.onTap(document.getElementById("btnTitleSettings"), () => openSettingsModal("sys"));
  UI.onTap(document.getElementById("btnVilHome"), () => enterView("title"));
  UI.onTap(document.getElementById("btnVilBattle"), openChapterSelectModal);
  UI.onTap(document.getElementById("btnOpenSettings"), () => openSettingsModal("sys"));
  document.getElementById("topCompactBar").addEventListener("click", (ev) => {
    if (!ev.target || !ev.target.closest) return;
    if (ev.target.closest("#btnSnackHelpPill")) openSnackGuideModal();
    else if (ev.target.closest("#btnProsPlaque")) openVillageInfoModal();
  });
  UI.onTap(document.getElementById("btnCloseModal"), () => UI.closeModal(false));
  document.getElementById("modalOverlay").addEventListener("click", (e) => { if (e.target.id === "modalOverlay") UI.closeModal(false); });

  UI.onTap(document.getElementById("btnAutoWave"), () => {
    save.autoWave = !save.autoWave; persist();
    if (battleMode === "coop" && NET && NET.isOnline()) {
      NET.send({ type: "sync_cfg", speedMul, autoWave: !!save.autoWave });
    }
    UI.toast(save.autoWave ? "🔁 已開啟連續出怪" : "已關閉連續出怪");
    renderHudAndDocks(true);
  });
  UI.onTap(document.getElementById("btnSpeed"), () => {
    speedMul = speedMul === 1 ? 2 : 1;
    document.getElementById("btnSpeed").textContent = speedMul + "x";
    if (battleMode === "coop" && NET && NET.isOnline()) {
      NET.send({ type: "sync_cfg", speedMul, autoWave: !!save.autoWave });
    }
  });

  let lastCanvasTap = 0;
  function handleMarchTap(ev) {
    const now = Date.now();
    if (now - lastCanvasTap < 160) return;
    lastCanvasTap = now;
    if (!lastLayout) return;
    const rect = document.getElementById("marchCanvas").getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    const c = Math.floor((mx - lastLayout.ox) / lastLayout.cell);
    const r = Math.floor((my - lastLayout.oy) / lastLayout.cell);
    const st = activeStage();
    if (c < 0 || c >= st.cols || r < 0 || r >= st.rows) { clearSelection(); return; }
    if (st.path.some(([pc, pr]) => pc === c && pr === r)) { clearSelection(); UI.toast("路面給敵軍、犬兵與外送員走，請點隆起高台！"); return; }

    // v0.7.0 王牌戰鼓祭壇：若點擊「空戰鼓」且已蓄滿 100%（非移位中），直接親手敲響【擊鼓震陣】！否則正常放主將上戰鼓！
    if (isDrumTile(playerBoard, c, r) && !playerBoard.repositionUid) {
      const heroOnDrum = playerBoard.units.find(u => u.c === c && u.r === r);
      if (!heroOnDrum && (playerBoard.drumCharge || 0) >= 100) {
        triggerWarDrumBeat();
        return;
      }
    }

    // v0.5.0~v0.7.0：移位／互換高台模式（花費 💰15，亦可直接移上戰鼓祭壇！）
    if (playerBoard.repositionUid) {
      const mover = playerBoard.units.find(u => u.uid === playerBoard.repositionUid);
      if (!mover) { cancelReposition(); return; }
      if (mover.c === c && mover.r === r) { cancelReposition(); openUnitDockBar(mover); return; }
      const reposCost = 15;
      if (playerBoard.gold < reposCost) { UI.toast(`銅錢不足 💰${reposCost}`); cancelReposition(); return; }
      const target = playerBoard.units.find(u => u.c === c && u.r === r);
      const oldC = mover.c, oldR = mover.r;
      playerBoard.gold -= reposCost;
      mover.c = c; mover.r = r;
      if (target) { target.c = oldC; target.r = oldR; }
      recomputeBoardSynergies(playerBoard);
      AUD.playSfx(isDrumTile(playerBoard, c, r) ? "war_drum" : "coin");
      playerBoard.vfx.push({ kind: "levelup", c2: c, r2: r, color: "#88e2ff", life: 0.45, maxLife: 0.45 });
      if (target) playerBoard.vfx.push({ kind: "levelup", c2: oldC, r2: oldR, color: "#88e2ff", life: 0.45, maxLife: 0.45 });
      const mH = D.heroes.find(x => x.id === mover.heroId);
      const tH = target ? D.heroes.find(x => x.id === target.heroId) : null;
      const drumNote = isDrumTile(playerBoard, c, r) ? "（🥁登上戰鼓祭壇！）" : "";
      UI.toast(tH ? `🔄 【${mH.name}】與【${tH.name}】互換高台成功${drumNote}（-💰${reposCost}）！` : `🔄 【${mH.name}】已移位至 (${c},${r})${drumNote}（-💰${reposCost}）！`);
      cancelReposition();
      selCell = { c, r };
      openUnitDockBar(mover);
      renderHudAndDocks(true);
      return;
    }

    selCell = { c, r };
    openCellPopover(c, r, my);
  }
  document.getElementById("marchCanvas").addEventListener("click", handleMarchTap);

  UI.onTap(document.getElementById("btnWaveStart"), () => launchNextWave(false));
  const pauseBtnEl = document.getElementById("btnBattlePause");
  if (pauseBtnEl) UI.onTap(pauseBtnEl, () => toggleBattlePause());
  const resumeBannerEl = document.getElementById("btnResumePauseBanner");
  if (resumeBannerEl) UI.onTap(resumeBannerEl, () => toggleBattlePause(false));
  const liveDpsEl = document.getElementById("btnLiveDps");
  if (liveDpsEl) UI.onTap(liveDpsEl, openLiveDpsModal);
  for (const id of ["btnWarDrum", "btnDeskWarDrum"]) {
    const el = document.getElementById(id);
    if (el) UI.onTap(el, triggerWarDrumBeat);
  }
  for (const id of ["btnFactionSkill", "btnDeskFactionSkill"]) {
    const el = document.getElementById(id);
    if (el) UI.onTap(el, triggerFactionSkill);
  }
  for (const id of ["btnAllDemon", "btnDeskAllDemon"]) {
    const el = document.getElementById(id);
    if (el) UI.onTap(el, triggerAllDemonBurst);
  }
  const rcViewEl = document.getElementById("btnRunCardsView");
  if (rcViewEl) UI.onTap(rcViewEl, openRunCardsOverviewModal);
  const cancelRepEl = document.getElementById("btnCancelRepos");
  if (cancelRepEl) UI.onTap(cancelRepEl, () => { cancelReposition(); UI.toast("已取消移位"); });

  // v0.7.0 桌機鍵盤快捷鍵（Space 暫停/開波 · 1/2 倍速 · Q 勢力計策 · D 擊鼓震陣 · E 全軍魔化 · Esc 關閉）
  window.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const modalOpen = !document.getElementById("modalOverlay").classList.contains("hidden");
    const storyOpen = !document.getElementById("storyOverlay").classList.contains("hidden");
    if (e.key === "Escape") {
      if (modalOpen) { UI.closeModal(false); return; }
      if (screen === "march") { clearSelection(); return; }
      return;
    }
    if (modalOpen || storyOpen || screen !== "march") return;
    if (e.code === "Space") {
      e.preventDefault();
      if (!playerBoard.running && !playerBoard.paused && playerBoard.wave < 20) launchNextWave(false);
      else if (battleMode === "solo") toggleBattlePause();
    } else if (e.key === "1") {
      speedMul = 1;
      document.getElementById("btnSpeed").textContent = "1x";
      UI.toast("⏩ 戰鬥速度：1x", 1000);
    } else if (e.key === "2") {
      speedMul = 2;
      document.getElementById("btnSpeed").textContent = "2x";
      UI.toast("⏩ 戰鬥速度：2x", 1000);
    } else if (e.key === "q" || e.key === "Q") {
      triggerFactionSkill();
    } else if (e.key === "d" || e.key === "D") {
      triggerWarDrumBeat();
    } else if (e.key === "e" || e.key === "E") {
      triggerAllDemonBurst();
    }
  });
  UI.onTap(document.getElementById("btnPvpSend"), () => {
    const nowMs = Date.now();
    if (nowMs - lastVsSendTs < 2500) {
      UI.toast(`⏳ 冷卻中（${((2500 - (nowMs - lastVsSendTs)) / 1000).toFixed(1)}s）`);
      return;
    }
    const online = NET && NET.isOnline();
    if (battleMode === "coop" && online) {
      if (playerBoard.gold < 30) { UI.toast("銅錢不足 💰30"); return; }
      lastVsSendTs = nowMs;
      playerBoard.gold -= 30;
      NET.send({ type: "coop_gold", amt: 40 });
      AUD.playSfx("coin");
      UI.toast("💰 已緊急匯款支援隊友（含後勤加碼 💰+40）！"); renderHudAndDocks(true);
      return;
    }
    if (playerBoard.wave < 1) { UI.toast("⚔️ 請先開打第 1 波再空投干擾怪！"); return; }
    if (playerBoard.gold < 55) { UI.toast("銅錢不足 💰55"); return; }
    lastVsSendTs = nowMs;
    playerBoard.gold -= 55;
    const wDef = activeStage().waves[Math.max(0, playerBoard.wave - 1)];
    if (online) {
      NET.send({ type: "pvp_monster", elem: wDef.elem, wave: playerBoard.wave });
      UI.toast(`👹 已空投魔化干擾怪到【${NET.getState().peerName}】的棋盤！`);
    } else {
      partnerBoard.enemies.push({ id: Math.random(), pathIdx: 0, hp: wDef.hp * 1.4, maxHp: wDef.hp * 1.4, ghostHp: wDef.hp * 1.4, shield: Math.round(wDef.hp * 0.5), maxShield: Math.round(wDef.hp * 0.5), armor: 0.25, mdef: 0.2, elem: wDef.elem, speed: 0.65, flying: false, isBoss: false, isElite: true, stealthed: false, stealthTimer: 0, goldVal: 12, isPvpSent: true, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0, slowT: 0, vulnT: 0, shredT: 0 });
      UI.toast("👹 已傳送魔化干擾怪到對手盤！");
    }
    renderHudAndDocks(true);
  });
  const coopRallyEl = document.getElementById("btnCoopRally");
  if (coopRallyEl) UI.onTap(coopRallyEl, () => {
    const nowMs = Date.now();
    if (nowMs - lastCoopRallyTs < 3000) {
      UI.toast(`⏳ 鼓舞冷卻中（${((3000 - (nowMs - lastCoopRallyTs)) / 1000).toFixed(1)}s）`);
      return;
    }
    if (playerBoard.gold < 40) { UI.toast("銅錢不足 💰40"); return; }
    lastCoopRallyTs = nowMs;
    playerBoard.gold -= 40;
    triggerBoardRally(playerBoard, "全隊鼓舞!");
    if (NET && NET.isOnline()) {
      NET.send({ type: "coop_rally" });
      UI.toast("🥁 已吹響號角！你與隊友雙盤全隊 +25% 攻速 +15% 暴擊 +20 魔氣（6 秒）！", 4000);
    } else {
      triggerBoardRally(partnerBoard, "全隊鼓舞!");
      UI.toast("🥁 已鼓舞你與 AI 隊友全隊爆發 6 秒！", 3200);
    }
    AUD.playSfx("demon");
    renderHudAndDocks(true);
  });
  UI.onTap(document.getElementById("btnEmotePing"), () => {
    const coopLines = ["穩住一起收頭！", "🆘 漏怪救命！", "🔥 開大波爆發！", "👏 打得漂亮！"];
    const pvpLines = ["放馬過來！準備接怪！", "魔怪已空投！", "這波撐得住嗎？"];
    const pool = battleMode === "pvp" ? pvpLines : coopLines;
    const txt = pool[coopEmoteIdx % pool.length];
    coopEmoteIdx++;
    if (NET && NET.isOnline()) NET.send({ type: "emote", text: txt });
    UI.toast(battleMode === "pvp" ? `📣 嘲諷：「${txt}」` : `📣 喊話：「${txt}」`);
  });

  VIL.bindInteractions(document.getElementById("villageCanvas"), (nx, ny) => {
    // 1. 優先檢查是否點到了摸魚中的犬將（直接餵骨頭叫回爆幹勁！）
    for (const b of save.buildings) {
      if (!b.workerId || b.workerState !== "slacking") continue;
      const dog = save.dogsVillage.find(d => d.heroId === b.workerId);
      if (dog && Math.hypot(nx - dog.x, ny - (dog.y - 0.025)) <= 0.055) {
        recallWorkerWithSnack(b);
        return;
      }
    }

    // 2. 尋找點擊範圍內最近的 12 處山水地基槽位
    const plots = D.VILLAGE_PLOTS || [];
    let bestPlot = null, bestDist = 0.088;
    for (const p of plots) {
      const hasB = save.buildings.some(b => b.plotId === p.id);
      const cy = hasB ? (p.ny - 0.035) : p.ny;
      const dist = Math.hypot((nx - p.nx) * 1.0, (ny - cy) * 1.15);
      if (dist < bestDist) { bestDist = dist; bestPlot = p; }
    }
    if (!bestPlot) return;

    const locked = bestPlot.tierNeed > (save.landTier || 0);
    const existingB = save.buildings.find(b => b.plotId === bestPlot.id);

    // 放置／搬家模式：點發光空地基直接落成！
    if (placeMode) {
      if (locked) {
        UI.toast("🔒 此地基尚未拓荒，請先前往【🏯 主公府】拓荒解鎖！");
        return;
      }
      if (existingB && existingB.uid !== placeMode.moveUid) {
        UI.toast("🚫 這塊地基已經蓋有建築囉，請點選其他發光空地基！");
        return;
      }
      placeMode.plotId = bestPlot.id;
      confirmPlaceBuilding();
      return;
    }

    // 正常瀏覽模式
    if (existingB) {
      openBuildingModalByObj(existingB);
      return;
    }
    if (locked) {
      const needTier = (D.LAND_TIERS || [])[bestPlot.tierNeed];
      UI.toast(`🔒 【${bestPlot.label}】尚未拓荒！前往【🏯 主公府】花費 🪵${needTier ? needTier.costWood : 55} 木材拓荒即可解鎖！`, 4200);
      return;
    }

    // 點擊已解鎖空地基 → 直接展開寬敞全尺寸「犬村營建大圖鑑」並鎖定該地基！
    selectedPlotId = bestPlot.id;
    openBuildBlueprintModal(false);
  });
  UI.onTap(document.getElementById("btnConfirmPlace"), confirmPlaceBuilding);
  UI.onTap(document.getElementById("btnCancelPlace"), () => { placeMode = null; brushMode = null; selectedPlotId = null; document.getElementById("placeBanner").classList.add("hidden"); });
  UI.onTap(document.getElementById("btnVilZoomIn"), () => UI.toast(`🔍 犬村縮放 ${Math.round(VIL.zoomBy(0.22) * 100)}%`));
  UI.onTap(document.getElementById("btnVilZoomOut"), () => UI.toast(`🔍 犬村縮放 ${Math.round(VIL.zoomBy(-0.22) * 100)}%`));
  UI.onTap(document.getElementById("btnVilZoomReset"), () => UI.toast(`🎯 視角已置中 (${Math.round(VIL.resetCam() * 100)}%)`));
  UI.onTap(document.getElementById("btnToggleBuild"), () => {
    selectedPlotId = null;
    openBuildBlueprintModal(false);
  });
  const bDirEl = document.getElementById("btnBuildingDir");
  if (bDirEl) UI.onTap(bDirEl, openBuildingDirectoryModal);
  const vInfoEl = document.getElementById("btnVillageInfo");
  if (vInfoEl) UI.onTap(vInfoEl, openVillageInfoModal);
  const vPhaseEl = document.getElementById("vilPhasePill");
  if (vPhaseEl) UI.onTap(vPhaseEl, () => {
    save.daySec += 95;
    persist();
    renderHudAndDocks(true);
    const ph = VIL.getDayPhase(save.daySec);
    UI.toast(`已切換至犬村【${ph.label}】！`);
  });
  UI.onTap(document.getElementById("btnClaimAll"), () => {
    let tot = 0;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      const amt = Math.floor(b.pending);
      if (amt > 0) { save.res[def.resKey] = (save.res[def.resKey] || 0) + amt; if (b.id === "bbq" && amt >= 4) save.res.snacks = (save.res.snacks || 0) + 1; b.pending -= amt; tot += amt; }
    }
    persist(); renderHudAndDocks(true); UI.toast(tot ? `🧺 收成 ${tot} 份封地資源！` : "資源還在累積中");
  });

  function loop(ts) {
    requestAnimationFrame(loop);
    if (tabHidden) return;
    if (save.powerSaver && ts - lastFramePaint < 32) return;
    lastFramePaint = ts;

    const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const dt = rawDt * speedMul;
    timeSec += dt;

    const st = activeStage();
    stepBoard(playerBoard, st, dt, true);
    if (battleMode !== "solo") {
      if (NET && NET.isOnline()) {
        netSyncTimer += rawDt;
        if (netSyncTimer >= 0.25) { netSyncTimer = 0; sendBoardSnapshot(); }
      } else {
        stepBoard(partnerBoard, st, dt, false);
      }
    }
    stepVillage(rawDt);

    if (screen === "march") {
      const selU = selCell ? playerBoard.units.find(u => u.c === selCell.c && u.r === selCell.r) : null;
      lastLayout = GFX.renderBoard(document.getElementById("marchCanvas"), playerBoard, st, timeSec, { selCell, selUnit: selU, isPartner: false, powerSaver: save.powerSaver });
      if (battleMode !== "solo") GFX.renderBoard(document.getElementById("partnerCanvas"), partnerBoard, st, timeSec, { isPartner: true, isPvpEnemy: battleMode === "pvp", powerSaver: save.powerSaver });
      renderHudAndDocks(false);
    } else if (screen === "village") {
      VIL.render(document.getElementById("villageCanvas"), save, timeSec, { powerSaver: save.powerSaver, placeMode, brushMode });
      renderHudAndDocks(false);
    }
  }

  UI.renderTitleHeroStage();
  UI.initPwaAndAutoUpdate();
  UI.startTitleParticles(() => tabHidden);
  renderHudAndDocks(true);
  if (save.playerName && save.cbtAck) claimOfflineIncomeIfEligible();
  checkFirstRunOnboarding();
  setTimeout(pollCloudAdminOnce, 1800);
  setInterval(pollCloudAdminOnce, 7000);
  requestAnimationFrame(loop);
})();
