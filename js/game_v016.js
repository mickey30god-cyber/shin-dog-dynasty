(function () {
  const D = window.SHIN_DATA;
  const AUD = window.SHIN_AUDIO;
  const GFX = window.SHIN_BOARD_GFX;
  const VIL = window.SHIN_VILLAGE;
  const UI = window.SHIN_UI;
  const AT = window.SHIN_AUTOTEST;

  function makeBoard() {
    return {
      hp: 20, gold: 190, wave: 0, running: false, spawnLeft: 0, spawnTimer: 0,
      autoNextTimer: 0, curWaveDef: null, lastLeakElem: null, lastLeakWave: 0,
      units: [], enemies: [], vfx: [], fxTexts: [], claimedMilestones: {}
    };
  }

  function freshSave() {
    return {
      res: { wood: 85, meat: 85, iron: 45, fur: 4, medals: 0, forgeTickets: 1 },
      stageIdx: 0,
      unlockedStage: 0,
      clearedStages: {},
      landTier: 0,
      powerSaver: false,
      devUnlocked: false,
      autoWave: false,
      seenStories: {},
      bentoBuff: { elem: null, pct: 0 }, // 指定元素剋制便當或通用便當
      heroLv: Object.fromEntries(D.heroes.map(h => [h.id, 1])),
      equipped: Object.fromEntries(D.heroes.map(h => [h.id, { weapon: null, armor: null, mount: null, trinket: null }])),
      bag: [
        {
          uid: "eq_init_1", tplId: "wpn_wood_stick", name: "啃一半木棍", slot: "weapon",
          ico: "🪵", rarity: "common", star: 1,
          fixed: { atk: 1 }, random: [{ key: "crit", val: 0.05 }]
        },
        {
          uid: "eq_init_2", tplId: "trk_chicken", name: "尖叫橡膠雞", slot: "trinket",
          ico: "🐔", rarity: "common", star: 1,
          fixed: { crit: 0.06 }, random: [{ key: "atk", val: 1 }]
        }
      ],
      lifeXp: { smith: 0, scholar: 0, cook: 0, drill: 0, govern: 0 },
      // 初始沒有蓋「護國兵營」，確保進場不會一開始就有兵！
      buildings: [
        { uid: "b_hall",    id: "hall",    x: 14, y: 12, lv: 1, pending: 4 },
        { uid: "b_forge",   id: "forge",   x: 11, y: 13, lv: 1, pending: 4 },
        { uid: "b_academy", id: "academy", x: 18, y: 13, lv: 1, pending: 3 },
        { uid: "b_bbq",     id: "bbq",     x: 11, y: 17, lv: 1, pending: 6 }
      ],
      dogsVillage: D.heroes.slice(0, 8).map((h, i) => ({
        heroId: h.id, x: 11 + i * 1.15, y: 16, vx: (i % 2 ? 0.45 : -0.45),
        fightTimer: 0, demonAfterglow: 0
      })),
      villageLogs: ["歡迎來到《真•犬國無雙》v0.1.6！蓋好【⛺護國兵營】後，出征就會派犬兵幫忙！"],
      daySec: 70,
      talents: {}
    };
  }

  let save = loadSave();
  let screen = "title"; // title | march | village
  let battleMode = "solo";
  let speedMul = 1;
  let playerBoard = makeBoard();
  let partnerBoard = makeBoard();
  let selCell = null;
  let popFilter = "全部";
  let popMode = null; // null | 'cell' | 'camp' | 'unit'
  let popCtx = null;
  let lastLayout = null;
  let lastHudSig = "";
  let lastCampSig = "";
  let lastElemSig = "";
  let placeMode = null; // { bId, moveUid, gx, gy, costW, costM }
  let heroMgrFilter = "全部";
  let heroMgrElem = "全部";
  let heroMgrId = D.heroes[0].id;
  let heroMgrTab = "stats"; // stats | tree
  let tabHidden = false;
  let lastTs = performance.now();
  let lastFramePaint = 0;
  let timeSec = 0;

  function loadSave() {
    try {
      const raw = localStorage.getItem(D.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = freshSave();
        const merged = Object.assign(base, parsed);
        if (!merged.equipped) merged.equipped = base.equipped;
        for (const h of D.heroes) {
          if (!merged.equipped[h.id]) merged.equipped[h.id] = { weapon: null, armor: null, mount: null, trinket: null };
          if (!merged.heroLv[h.id]) merged.heroLv[h.id] = 1;
        }
        if (!Array.isArray(merged.bag)) merged.bag = base.bag;
        if (!merged.res.medals) merged.res.medals = 0;
        if (merged.res.forgeTickets == null) merged.res.forgeTickets = 1;
        if (!merged.bentoBuff || typeof merged.bentoBuff === "number") merged.bentoBuff = { elem: null, pct: 0 };
        merged.buildings.forEach((b, idx) => { if (!b.uid) b.uid = "b_" + b.id + "_" + idx; });
        return merged;
      }
    } catch (e) {}
    return freshSave();
  }
  function persist() { try { localStorage.setItem(D.storageKey, JSON.stringify(save)); } catch (e) {} }
  function pushLog(msg) {
    save.villageLogs.unshift(msg);
    save.villageLogs = save.villageLogs.slice(0, 26);
    const el = document.getElementById("vfLogPill");
    if (el) el.textContent = msg;
  }

  function hasBarracks() {
    return save.buildings.some(b => b.id === "barracks");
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

  // ==================== 裝備數值與推薦算法 ====================
  function getEquipStats(item) {
    const out = { atk: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    if (!item) return out;
    const starMul = 1 + ((item.star || 1) - 1) * 0.25;
    for (const [k, v] of Object.entries(item.fixed || {})) {
      out[k] = (out[k] || 0) + (k === "atk" || k === "solLife" ? Math.round(v * starMul) : v * starMul);
    }
    for (const r of (item.random || [])) {
      out[r.key] = (out[r.key] || 0) + r.val;
    }
    return out;
  }

  function formatEquipStatsLine(item) {
    const st = getEquipStats(item);
    const parts = [];
    if (st.atk) parts.push(`攻+${st.atk}`);
    if (st.spd) parts.push(`速+${Math.round(st.spd * 100)}%`);
    if (st.crit) parts.push(`暴+${Math.round(st.crit * 100)}%`);
    if (st.critDmg) parts.push(`暴傷+${Math.round(st.critDmg * 100)}%`);
    if (st.elemBonus) parts.push(`剋屬+${Math.round(st.elemBonus * 100)}%`);
    if (st.shieldBonus) parts.push(`碎盾+${Math.round(st.shieldBonus * 100)}%`);
    if (st.bossBonus) parts.push(`打王+${Math.round(st.bossBonus * 100)}%`);
    if (st.solLife) parts.push(`兵時+${st.solLife}s`);
    return parts.join(" · ") || "基礎屬性";
  }

  function getItemHolder(uid) {
    for (const h of D.heroes) {
      const eq = save.equipped[h.id];
      if (!eq) continue;
      for (const s of Object.keys(eq)) if (eq[s] === uid) return h;
    }
    return null;
  }

  // 依據武將職業＋屬性計算每件裝備的契合推薦分數
  function scoreEquipForHero(item, hero) {
    if (!item || !hero) return 0;
    const st = getEquipStats(item);
    const tpl = D.EQUIP_TEMPLATES.find(t => t.id === item.tplId);
    let score = st.atk * 10 + st.spd * 65 + st.crit * 75 + st.critDmg * 35 + st.elemBonus * 45 + st.shieldBonus * 25 + st.bossBonus * 25 + st.solLife * 3;
    if (hero.role === "碎盾") score += st.shieldBonus * 80 + st.spd * 30;
    if (hero.role === "破甲") score += st.bossBonus * 80 + st.atk * 5 + st.crit * 30;
    if (hero.role === "群攻") score += st.atk * 6 + st.elemBonus * 35;
    if (hero.role === "法師") score += st.elemBonus * 75 + st.crit * 25;
    if (hero.role === "輔助") score += st.solLife * 14 + st.spd * 25;
    if (tpl && tpl.prefRoles && tpl.prefRoles.includes(hero.role)) score += 18;
    if (tpl && tpl.prefElem && tpl.prefElem === hero.elem) score += 22;
    return Math.round(score);
  }

  function getTalentStats(heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    const picked = new Set(save.talents[heroId] || []);
    const out = { flatAtk: 0, spd: 0, crit: 0, targets: 0, solLife: 0, elemBonus: 0, demonDmg: 0 };
    if (!h) return out;
    for (const n of h.tree) {
      if (!picked.has(n.id) || !n.fx) continue;
      for (const [k, v] of Object.entries(n.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  // 彙總武將完整即時面板數值（攻擊從 1 開始精緻成長！）
  function getHeroFullStats(heroId, inBattleLv) {
    const h = D.heroes.find(x => x.id === heroId);
    const metaLv = save.heroLv[heroId] || 1;
    const ts = getTalentStats(heroId);
    const eqRec = save.equipped[heroId] || {};
    const eqSum = { atk: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    for (const slot of Object.keys(D.EQUIP_SLOTS)) {
      const uid = eqRec[slot];
      const it = uid ? save.bag.find(x => x.uid === uid) : null;
      if (!it) continue;
      const st = getEquipStats(it);
      for (const k of Object.keys(eqSum)) eqSum[k] += st[k];
    }
    const lvAdd = Math.floor((metaLv - 1) * 0.7) + ((inBattleLv || 1) - 1) * 2;
    const totalAtk = h.isSupport ? 0 : Math.max(1, h.atk + lvAdd + ts.flatAtk + eqSum.atk);
    const totalSpdPct = ts.spd + eqSum.spd;
    const realCd = Math.max(0.32, h.cd / (1 + totalSpdPct));
    return {
      metaLv, baseAtk: h.atk + Math.floor((metaLv - 1) * 0.7), eqAtk: eqSum.atk, talAtk: ts.flatAtk,
      totalAtk, realCd, spdPct: totalSpdPct,
      crit: Math.min(0.85, (h.crit || 0) + ts.crit + eqSum.crit),
      critDmg: (h.critDmg || 1.6) + eqSum.critDmg,
      elemBonus: ts.elemBonus + eqSum.elemBonus,
      shieldBonus: eqSum.shieldBonus,
      bossBonus: eqSum.bossBonus,
      solLife: ts.solLife + eqSum.solLife,
      demonDmg: ts.demonDmg,
      targets: (h.targets || 1) + ts.targets
    };
  }

  // ==================== 畫面切換、章節選擇與劇情連戰 ====================
  function activeStage() {
    return battleMode === "solo" ? D.stages[save.stageIdx] : D.stages[0];
  }

  function enterView(targetScreen, targetBattleMode, triggerStory) {
    AUD.unlock();
    screen = targetScreen;
    placeMode = null;
    document.getElementById("placeBanner").classList.add("hidden");
    document.getElementById("buildDrawer").classList.add("hidden");
    if (targetBattleMode) setBattleMode(targetBattleMode, true);

    document.getElementById("titleScreen").classList.toggle("hidden", screen !== "title");
    document.getElementById("gameShell").classList.toggle("hidden", screen === "title");
    document.getElementById("stageMarch").classList.toggle("active", screen === "march");
    document.getElementById("stageVillage").classList.toggle("active", screen === "village");
    document.getElementById("elemStripBar").classList.toggle("hidden", screen !== "march");
    document.getElementById("btnAutoWave").classList.toggle("hidden", screen !== "march");
    document.getElementById("btnSpeed").classList.toggle("hidden", screen !== "march");

    closePopover();
    lastHudSig = ""; lastCampSig = ""; lastElemSig = "";
    renderHudAndDocks(true);

    if (screen === "march") {
      AUD.playBgm("battle");
      const st = activeStage();
      if (triggerStory && st.introStory && !save.seenStories[st.id + "_intro"]) {
        UI.playStory(st.introStory, () => {
          save.seenStories[st.id + "_intro"] = true;
          persist();
          UI.toast("⚔️ 點擊任意隆起高台即可點將！");
        });
      }
    } else if (screen === "village") {
      AUD.playBgm("title");
    } else if (screen === "title") {
      UI.renderTitleHeroStage();
    }
  }

  function setBattleMode(mode, silent) {
    battleMode = mode;
    document.getElementById("battleArenaWrap").className = "battleArenaWrap mode-" + mode;
    document.getElementById("partnerBoardPane").classList.toggle("hidden", mode === "solo");
    document.getElementById("versusStrip").classList.toggle("hidden", mode === "solo");
    document.getElementById("btnPvpSend").classList.toggle("hidden", mode !== "pvp");
    document.getElementById("partnerBadgeName").textContent = mode === "pvp" ? "🔥 對手AI" : "🤝 隊友AI";
    document.getElementById("vsModeTag").textContent = mode === "pvp" ? "🔥 雙人PK對決" : "🤝 雙人協力防線";
    // 雙人對手盤也是乾淨開局，按下開波後 AI 才會隨波次陸續招將（不再偷預放兵）
    if (mode !== "solo") partnerBoard = makeBoard();
    if (!silent) UI.toast(mode === "solo" ? "單人出征" : (mode === "coop" ? "進入雙人合作" : "進入雙人 PK"));
  }

  // 主畫面點「單人出征」→ 彈出章節選擇 / 繼續征戰視窗（關卡內不再有切章節鈕）
  function openChapterSelectModal() {
    const hasOngoing = playerBoard.wave > 0 && playerBoard.hp > 0 && battleMode === "solo";
    const curSt = D.stages[save.stageIdx];
    const html = `
      ${hasOngoing ? `
        <div class="cardPanel" style="border-color:#80f0bd;background:rgba(38,110,76,0.22)">
          <div class="cardRow">
            <div><b>⚔️ 繼續目前戰局：${curSt.name}</b><br><small>目前進度：第 ${playerBoard.wave}/20 波｜剩血 ❤️${playerBoard.hp}</small></div>
            <button id="btnResumeMarch" class="mBtn jade" type="button">繼續出征 ▶</button>
          </div>
        </div>
      ` : ""}
      <div style="font-weight:800;color:#eab955;margin:6px 0">🗺️ 選擇出征章節（20 波制・五元素相剋）</div>
      ${D.stages.map((st, idx) => {
        const cleared = !!save.clearedStages[st.id];
        const elems = [...new Set(st.waves.slice(0, 5).map(w => w.elem))].map(e => D.elemBadgeHtml(e)).join(" ");
        return `<div class="cardPanel">
          <div class="cardRow">
            <div>
              <b>${st.name}</b> ${cleared ? `<span class="equippedTag">✅已通關</span>` : ""}<br>
              <small style="color:#b6aa92">${st.diffLabel}｜主要屬性：${elems}</small><br>
              <small style="color:#ffe084">里程碑獎勵：🪵${st.rewards.w20.wood}+ 🍖${st.rewards.w20.meat}+ 🔩${st.rewards.w20.iron}+</small>
            </div>
            <button class="mBtn jade" data-go-stage="${idx}" type="button">出征 ▶</button>
          </div>
        </div>`;
      }).join("")}
      <div class="cardPanel" style="opacity:0.8">
        <b>🌀 終局玩法預告（通關主線後解鎖）</b><br>
        <small style="color:#b6aa92">① 無盡魔潮（第 21 波起無限挑戰）　② 週替換鬼神詞綴試煉　③ 雙人合作＆PK 公平壓縮排位</small>
      </div>
    `;
    UI.openModal("⚔️ 選擇出征章節", html, (body) => {
      const resBtn = body.querySelector("#btnResumeMarch");
      if (resBtn) UI.onTap(resBtn, () => { UI.closeModal(); enterView("march", "solo", false); });
      body.querySelectorAll("[data-go-stage]").forEach(btn => {
        UI.onTap(btn, () => {
          save.stageIdx = Number(btn.dataset.goStage);
          playerBoard = makeBoard();
          persist();
          UI.closeModal();
          enterView("march", "solo", true);
        });
      });
    });
  }

  // ==================== 頂部狀態、五元素相剋環＋本波／下波、即時點亮按鈕 ====================
  function renderElemStrip(st) {
    const curW = Math.max(1, playerBoard.wave || 1);
    const curDef = st.waves[Math.min(st.waves.length - 1, curW - 1)];
    const nxtDef = st.waves[Math.min(st.waves.length - 1, curW)];
    const sig = `${curDef.elem}|${nxtDef ? nxtDef.elem : ""}|${playerBoard.wave}|${playerBoard.running}`;
    if (sig === lastElemSig) return;
    lastElemSig = sig;

    const cycEl = document.getElementById("elemCycleWrap");
    cycEl.innerHTML = D.ELEM_CYCLE.map((eid, idx) => {
      const e = D.ELEMENTS[eid];
      const isCounter = e.beats === curDef.elem; // 亮出「推薦剋制本波」的元素！
      return `<span class="ecNode el-${eid} ${isCounter ? "hl" : ""}">${e.ico}</span>${idx < D.ELEM_CYCLE.length - 1 ? `<span class="ecArr">▶</span>` : ""}`;
    }).join("");

    const wb = document.getElementById("waveElemBadge");
    wb.innerHTML = `<span>本波</span>${D.elemBadgeHtml(curDef.elem)}${nxtDef && curW < 20 ? `<span style="opacity:0.65">下</span>${D.elemBadgeHtml(nxtDef.elem)}` : ""}`;
  }

  function refreshLiveAffordance() {
    // 畫面開著時只要銅錢即時夠了，按鈕馬上從暗變亮（零延遲不關窗！）
    const pop = document.getElementById("gridPopover");
    if (pop && !pop.classList.contains("hidden")) {
      pop.querySelectorAll("[data-cost]").forEach(btn => {
        const c = Number(btn.dataset.cost);
        const ok = playerBoard.gold >= c;
        btn.classList.toggle("poor", !ok);
        btn.classList.toggle("canAfford", ok);
      });
    }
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
    const hudSig = screen === "march"
      ? `M|${st.id}|${playerBoard.wave}|${playerBoard.hp}|${Math.floor(playerBoard.gold)}|${playerBoard.running}|${playerBoard.enemies.length + playerBoard.spawnLeft}|${save.autoWave}|${save.bentoBuff.pct}|${partnerBoard.hp}`
      : `V|${ph.label}|${Math.floor(save.res.wood)}|${Math.floor(save.res.meat)}|${Math.floor(save.res.iron)}|${Math.floor(save.res.medals)}`;

    if (force || hudSig !== lastHudSig) {
      lastHudSig = hudSig;
      const topInfo = document.getElementById("topLeftInfo");
      if (screen === "march") {
        const bentoTxt = save.bentoBuff.pct > 0
          ? `<span class="statPill buff">🍱${save.bentoBuff.elem ? D.ELEMENTS[save.bentoBuff.elem].ico : ""}+${Math.round(save.bentoBuff.pct * 100)}%</span>`
          : "";
        topInfo.innerHTML = `
          <span class="statPill">W${playerBoard.wave}/20</span>
          <span class="statPill hp">❤️${playerBoard.hp}</span>
          <span class="statPill gold">💰${Math.floor(playerBoard.gold)}</span>
          ${bentoTxt}
        `;
        const aw = document.getElementById("btnAutoWave");
        aw.classList.toggle("on", !!save.autoWave);
        aw.textContent = save.autoWave ? "🔁連波:開" : "🔁連波:關";

        const wBtn = document.getElementById("btnWaveStart");
        wBtn.classList.toggle("busy", playerBoard.running);
        wBtn.classList.toggle("canPulse", !playerBoard.running && playerBoard.units.length > 0);
        document.getElementById("dwTopTxt").textContent = playerBoard.running ? `⚔️ 激戰 W${playerBoard.wave}` : `⚔️ 第 ${Math.min(20, playerBoard.wave + 1)} 波`;
        document.getElementById("dwSubTxt").textContent = playerBoard.running ? `剩 ${playerBoard.enemies.length + playerBoard.spawnLeft} 敵` : (playerBoard.units.length ? "開戰出怪" : "點高台招將");
        document.getElementById("playerBadgeStat").textContent = `❤️${playerBoard.hp} · ${playerBoard.units.filter(u => !u.isSupport).length}將`;
        document.getElementById("partnerBadgeStat").textContent = `❤️${partnerBoard.hp} · ${partnerBoard.units.filter(u => !u.isSupport).length}將`;
        renderElemStrip(st);
      } else {
        topInfo.innerHTML = `
          <span class="statPill">${ph.label}</span>
          <span class="statPill">🪵${Math.floor(save.res.wood)}</span>
          <span class="statPill">🍖${Math.floor(save.res.meat)}</span>
          <span class="statPill">🔩${Math.floor(save.res.iron)}</span>
          <span class="statPill gold">🎖️${Math.floor(save.res.medals)}</span>
        `;
      }
      refreshLiveAffordance();
    }

    const campSig = [0, 1, 2].map(idx => {
      const u = playerBoard.units.find(x => x.isSupport && x.slotIdx === idx);
      return u ? `${u.heroId}:${u.soldier && u.soldier.active ? (u.soldier.returning ? "R" : "A") : "W"}` : "E";
    }).join("|");
    if (force || campSig !== lastCampSig) {
      lastCampSig = campSig;
      const campEl = document.getElementById("dockCampGroup");
      campEl.innerHTML = [0, 1, 2].map(idx => {
        const u = playerBoard.units.find(x => x.isSupport && x.slotIdx === idx);
        if (!u) return `<button class="campChip" data-camp="${idx}" type="button"><b>⛺帥帳${idx + 1}</b><small>點放輔助</small></button>`;
        const h = D.heroes.find(x => x.id === u.heroId);
        const stTxt = u.soldier && u.soldier.active ? (u.soldier.returning ? "下班中" : "後勤巡邏") : "光環生效";
        return `<button class="campChip filled" data-camp="${idx}" type="button"><b>👑${h.name}</b><small>${stTxt}</small></button>`;
      }).join("");
      campEl.querySelectorAll("[data-camp]").forEach(btn => {
        UI.onTap(btn, () => openCampPopover(Number(btn.dataset.camp)));
      });
    }
  }

  function closePopover() {
    selCell = null; popMode = null; popCtx = null;
    UI.hidePopover();
  }

  // ==================== 零滑動原地彈出點將（無複製人限制、全武將自由選、錢夠即時亮） ====================
  function openCellPopover(c, r, px, py) {
    const stageEl = document.getElementById("playerCanvasStage");
    const existing = playerBoard.units.find(u => !u.isSupport && u.c === c && u.r === r);
    if (existing) {
      popMode = "unit"; popCtx = { c, r, px, py, uid: existing.uid };
      const h = D.heroes.find(x => x.id === existing.heroId);
      const st = getHeroFullStats(h.id, existing.lv);
      const upCost = 45 + existing.lv * 35;
      const ok = playerBoard.gold >= upCost;
      const html = `
        <div class="popHead">
          <span>${h.fullName} ${D.elemBadgeHtml(h.elem)} · Lv.${existing.lv}</span>
          <button class="popClose" id="btnPopClose" type="button">✕</button>
        </div>
        <div style="font-size:11px;color:#b6aa92">總攻 <b>${st.totalAtk}</b>｜攻速 ${st.realCd.toFixed(2)}s｜暴擊 ${Math.round(st.crit * 100)}%｜${hasBarracks() ? `帶兵:${h.soldier}` : "未蓋兵營(無小兵)"}</div>
        <div class="popUnitActions">
          <button class="popActBtn up ${ok ? "canAfford" : "poor"}" data-cost="${upCost}" id="popUp" type="button"><span>⬆️ 升等(+2攻)</span><small>💰${upCost}</small></button>
          <button class="popActBtn demon ${!existing.demon && (existing.rage || 0) < 100 ? "poor" : "canAfford"}" id="popDemon" type="button"><span>🩸 ${existing.demon ? `魔化中 ${Math.ceil(existing.demonTimer || 0)}s` : ((existing.rage || 0) >= 100 ? "啟動魔化!" : `蓄魔 ${Math.floor(existing.rage || 0)}%`)}</span><small>${existing.demon ? "不吃光環" : "滿100爆發14s"}</small></button>
          <button class="popActBtn sell" id="popSell" type="button"><span>↩️ 撤退</span><small>+💰${Math.round(h.cost * 0.7)}</small></button>
        </div>
      `;
      UI.showPopoverAt(stageEl, px, py, html, (pop) => {
        UI.onTap(pop.querySelector("#btnPopClose"), closePopover);
        UI.onTap(pop.querySelector("#popUp"), () => {
          if (playerBoard.gold < upCost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= upCost; existing.lv++; AUD.playSfx("coin");
          UI.toast(`${h.name} 升至 Lv.${existing.lv}！`); closePopover(); renderHudAndDocks(true);
        });
        UI.onTap(pop.querySelector("#popDemon"), () => {
          if (existing.demon) { UI.toast(`🩸 ${h.name} 魔化爆發中（剩 ${Math.ceil(existing.demonTimer || 0)} 秒）`); return; }
          if ((existing.rage || 0) < 100) { UI.toast(`魔氣尚未蓄滿（目前 ${Math.floor(existing.rage || 0)}%，攻擊敵人可快速蓄滿）`); return; }
          existing.demon = true; existing.rage = 0; existing.demonTimer = 14; AUD.playSfx("demon");
          UI.toast(`🩸 ${h.name} 魔化覺醒 14 秒！（攻傷+45%・不吃帥帳光環）`);
          closePopover(); renderHudAndDocks(true);
        });
        UI.onTap(pop.querySelector("#popSell"), () => {
          playerBoard.gold += Math.round(h.cost * 0.7);
          playerBoard.units = playerBoard.units.filter(u => u.uid !== existing.uid);
          closePopover(); renderHudAndDocks(true);
        });
      });
      return;
    }

    popMode = "cell"; popCtx = { c, r, px, py };
    const roles = ["全部", "群攻", "碎盾", "破甲", "對空", "控場", "法師"];
    const fighters = D.heroes.filter(h => !h.isSupport && (popFilter === "全部" || h.role === popFilter));
    const html = `
      <div class="popHead">
        <span>⚔️ 高台點將（全自由不限人數）</span>
        <button class="popClose" id="btnPopClose" type="button">✕</button>
      </div>
      <div class="popFilterRow">
        ${roles.map(rl => `<button class="pfBtn ${popFilter === rl ? "active" : ""}" data-pf="${rl}" type="button">${rl}</button>`).join("")}
      </div>
      <div class="popHeroGrid">
        ${fighters.map(h => {
          const ok = playerBoard.gold >= h.cost;
          const el = D.ELEMENTS[h.elem];
          const full = getHeroFullStats(h.id, 1);
          return `<button class="popHeroBtn ${ok ? "canAfford" : "poor"}" data-sum="${h.id}" data-cost="${h.cost}" type="button">
            <span class="popAvatar" style="background:${h.color}">${el.ico}</span>
            <b>${h.name}</b>
            <span class="popRoleTag">${h.role}·攻${full.totalAtk}</span>
            <small>💰${h.cost}</small>
          </button>`;
        }).join("")}
      </div>
    `;
    UI.showPopoverAt(stageEl, px, py, html, (pop) => {
      UI.onTap(pop.querySelector("#btnPopClose"), closePopover);
      pop.querySelectorAll("[data-pf]").forEach(b => {
        UI.onTap(b, () => { popFilter = b.dataset.pf; openCellPopover(c, r, px, py); });
      });
      pop.querySelectorAll("[data-sum]").forEach(btn => {
        UI.onTap(btn, () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sum);
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost; AUD.playSfx("coin");
          playerBoard.units.push({
            uid: Date.now() + Math.random(), heroId: h.id, c, r, lv: 1,
            isSupport: false, demon: false, rage: 0, demonTimer: 0, hp: 300, maxHp: 300, ghostHp: 300,
            healFlash: 0, cdTimer: 0.15, solCd: 6, atkAnim: 0, soldier: null
          });
          UI.toast(`部署 ${h.fullName}！`); closePopover(); renderHudAndDocks(true);
        });
      });
    });
  }

  function openCampPopover(slotIdx) {
    const stageEl = document.getElementById("playerCanvasStage");
    const supports = D.heroes.filter(h => h.isSupport);
    const html = `
      <div class="popHead">
        <span>👑 中軍帥帳 #${slotIdx + 1}（全圖光環＋後勤犬）</span>
        <button class="popClose" id="btnPopClose" type="button">✕</button>
      </div>
      <div class="popHeroGrid">
        ${supports.map(h => {
          const ok = playerBoard.gold >= h.cost;
          return `<button class="popHeroBtn ${ok ? "canAfford" : "poor"}" data-sup="${h.id}" data-cost="${h.cost}" type="button">
            <span class="popAvatar" style="background:${h.color}">👑</span>
            <b>${h.name}</b>
            <span class="popRoleTag">${h.soldier}</span>
            <small>💰${h.cost}</small>
          </button>`;
        }).join("")}
      </div>
    `;
    UI.showPopoverAt(stageEl, stageEl.clientWidth * 0.4, stageEl.clientHeight - 24, html, (pop) => {
      UI.onTap(pop.querySelector("#btnPopClose"), closePopover);
      pop.querySelectorAll("[data-sup]").forEach(btn => {
        UI.onTap(btn, () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sup);
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost; AUD.playSfx("coin");
          playerBoard.units = playerBoard.units.filter(x => !(x.isSupport && x.slotIdx === slotIdx));
          playerBoard.units.push({ uid: Date.now() + Math.random(), heroId: h.id, isSupport: true, slotIdx, lv: 1, demon: false, hp: 500, maxHp: 500, ghostHp: 500, healFlash: 0, cdTimer: 0.5, solCd: 7, soldier: null });
          UI.toast(`👑 ${h.fullName} 坐鎮帥帳！`); closePopover(); renderHudAndDocks(true);
        });
      });
    });
  }

  // ==================== 20 波戰鬥模擬（無兵營絕不派兵、五元素相剋、RO暴擊、華麗特效、防卡關軍功章） ====================
  function launchNextWave() {
    const st = activeStage();
    if (playerBoard.running || playerBoard.wave >= 20) return;
    playerBoard.wave++;
    const wDef = st.waves[playerBoard.wave - 1];
    playerBoard.curWaveDef = wDef;
    playerBoard.spawnLeft = wDef.count;
    playerBoard.spawnTimer = 0.35;
    playerBoard.running = true;
    playerBoard.autoNextTimer = 0;

    if (battleMode !== "solo") {
      // 雙人 AI 隨波次公平建軍（不偷預擺）
      partnerBoard.wave = playerBoard.wave;
      partnerBoard.curWaveDef = wDef;
      partnerBoard.spawnLeft = wDef.count;
      partnerBoard.spawnTimer = 0.4;
      partnerBoard.running = true;
      aiExpandPartnerBoard(st);
    }
    closePopover();
    renderHudAndDocks(true);
  }

  function aiExpandPartnerBoard(st) {
    const pathSet = new Set(st.path.map(([c, r]) => `${c},${r}`));
    const pool = ["guanyu", "zhaoyun", "zhouyu", "machao", "zhuge", "zhangfei"];
    while (partnerBoard.gold >= 60 && partnerBoard.units.length < 10) {
      const hid = pool[partnerBoard.units.length % pool.length];
      const h = D.heroes.find(x => x.id === hid);
      if (!h || partnerBoard.gold < h.cost) break;
      let chosen = null;
      for (let r = 1; r < st.rows - 1 && !chosen; r++) {
        for (let c = 1; c < st.cols - 1 && !chosen; c++) {
          if (!pathSet.has(`${c},${r}`) && !partnerBoard.units.some(u => u.c === c && u.r === r)) chosen = { c, r };
        }
      }
      if (!chosen) break;
      partnerBoard.gold -= h.cost;
      partnerBoard.units.push({ uid: Math.random(), heroId: h.id, c: chosen.c, r: chosen.r, lv: 1, isSupport: false, demon: false, rage: 0, demonTimer: 0, hp: 300, maxHp: 300, ghostHp: 300, healFlash: 0, cdTimer: 0.2, solCd: 8, atkAnim: 0, soldier: null });
    }
  }

  function spawnSoldier(board, u, stage) {
    // 嚴格規則：戰鬥犬兵必須在犬村蓋好「護國兵營」才會出現；帥帳輔助的後勤犬不受兵營限制
    if (!u.isSupport && !hasBarracks()) return;
    const h = D.heroes.find(x => x.id === u.heroId);
    const st = getHeroFullStats(u.heroId, u.lv);
    const drillBonus = (getLifeSkillInfo("drill").lv - 1) * 2;
    const startIdx = u.isSupport ? stage.path.length - 1 : Math.min(stage.path.length - 2, Math.max(1, Math.floor((u.r / stage.rows) * (stage.path.length - 2))));
    u.soldier = { active: true, kind: h.soldier, pathIdx: startIdx, life: 12 + st.solLife + drillBonus, returning: false, blockId: null };
  }

  function stepBoard(board, stage, dt, isPlayer) {
    // 連續出怪自動倒數
    if (isPlayer && !board.running && save.autoWave && board.wave > 0 && board.wave < 20 && board.hp > 0) {
      board.autoNextTimer += dt;
      if (board.autoNextTimer >= 1.8) { launchNextWave(); return; }
    }

    if (board.running && board.spawnLeft > 0 && board.curWaveDef) {
      const wd = board.curWaveDef;
      board.spawnTimer -= dt;
      if (board.spawnTimer <= 0) {
        board.spawnTimer = wd.spawnGap;
        board.enemies.push({
          id: Math.random(), pathIdx: 0, hp: wd.hp, maxHp: wd.hp, ghostHp: wd.hp,
          shield: wd.shield, maxShield: wd.shield, armor: wd.armor, elem: wd.elem,
          speed: wd.speed, flying: wd.flying, isBoss: wd.isBoss, isElite: wd.isElite,
          goldVal: wd.goldPerKill, isPvpSent: false, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0
        });
        board.spawnLeft--;
      }
    }

    const supportAura = 1 + board.units.filter(u => u.isSupport).length * 0.14;

    for (const u of board.units) {
      u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
      if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
      if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt * 3.2);
      if (u.demon) {
        u.demonTimer = Math.max(0, (u.demonTimer || 0) - dt);
        if (u.demonTimer <= 0) { u.demon = false; u.rage = 0; }
      }

      // 小兵（沒蓋護國兵營時，戰鬥將絕不生小兵！）
      if (!u.soldier || !u.soldier.active) {
        if (board.running && (u.isSupport || (isPlayer && hasBarracks()))) {
          u.solCd -= dt;
          if (u.solCd <= 0) { spawnSoldier(board, u, stage); u.solCd = 18; }
        }
      } else {
        const s = u.soldier; s.life -= dt;
        if (s.life <= 0) s.returning = true;
        if (!s.returning) {
          if (u.isSupport) {
            s.pathIdx = Math.max(0, s.pathIdx - dt * 1.15);
            if (Math.random() < dt * 0.5) { board.gold += 2; for (const a of board.units) if (!a.isSupport) a.healFlash = 0.25; }
          } else s.pathIdx = Math.min(stage.path.length - 2, s.pathIdx + dt * 0.45);
        } else {
          s.pathIdx = Math.min(stage.path.length - 1, s.pathIdx + dt * 2.2);
          if (s.pathIdx >= stage.path.length - 1) s.active = false;
        }
      }

      if (u.isSupport) continue;
      u.cdTimer -= dt;
      if (u.cdTimer <= 0 && board.enemies.length) {
        const h = D.heroes.find(x => x.id === u.heroId);
        const st = isPlayer ? getHeroFullStats(u.heroId, u.lv) : { totalAtk: h.atk + (u.lv - 1) * 2, realCd: h.cd, crit: h.crit, critDmg: h.critDmg, elemBonus: 0, shieldBonus: 0, bossBonus: 0, demonDmg: 0, targets: h.targets };
        const inRng = board.enemies.filter(e => {
          const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
          return Math.hypot(ec - u.c, er - u.r) <= h.range + 0.35;
        });
        if (inRng.length) {
          u.cdTimer = st.realCd / (u.demon ? 1.28 : 1);
          u.atkAnim = 1;
          if (!u.demon) u.rage = Math.min(100, (u.rage || 0) + 10);
          const cnt = Math.max(1, st.targets + (u.demon && h.role === "群攻" ? 2 : 0));
          const list = inRng.sort((a, b) => b.pathIdx - a.pathIdx).slice(0, cnt);
          const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;

          for (const e of list) {
            const em = D.getElemMult(h.elem, e.elem);
            const bentoMul = (isPlayer && save.bentoBuff.pct > 0 && (!save.bentoBuff.elem || save.bentoBuff.elem === e.elem)) ? (1 + save.bentoBuff.pct) : 1;
            const elemExtra = em.state === "strong" ? (1 + st.elemBonus) : 1;
            const flyMul = e.flying ? (h.role === "對空" ? 1.65 : (h.role === "法師" ? 1.0 : 0.72)) : 1.0;
            const bossMul = (e.isBoss || e.isElite) ? (1 + st.bossBonus) : 1.0;
            const crit = Math.random() < (st.crit + (u.demon ? 0.12 : 0));
            const demonMul = u.demon ? (1.45 + st.demonDmg) : 1.0;
            const effAura = u.demon ? 1.0 : supportAura; // 雙刃劍：魔化狂暴不吃帥帳光環

            const raw = st.totalAtk * effAura * bentoMul * em.mult * elemExtra * flyMul * bossMul * demonMul * (crit ? st.critDmg : 1);
            const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];

            // 華麗手遊級元素特效
            const vKind = h.elem === "thunder" ? "lightning" : (h.elem === "fire" ? "fire" : (h.elem === "ice" ? "ice" : (h.elem === "earth" ? "earth" : "slash")));
            board.vfx.push({ kind: vKind, c1: u.c, r1: u.r, c2: ec, r2: er, color: u.demon ? "#ff3b6b" : elDef.color, life: 0.24, maxLife: 0.24, seed: Math.random() * 10 });
            if (!save.powerSaver) {
              for (let sp = 0; sp < (crit ? 4 : 2); sp++) {
                board.vfx.push({ kind: "spark", c2: ec, r2: er, vx: (Math.random() - 0.5) * 1.4, vy: (Math.random() - 0.5) * 1.4, color: crit ? "#ffe66d" : elDef.color, life: 0.22, maxLife: 0.22, seed: 0 });
              }
            }

            if (e.shield > 0) {
              const sMul = (h.role === "碎盾" ? 2.3 : 0.36) * (1 + st.shieldBonus);
              const sDmg = Math.max(1, Math.round(raw * sMul));
              e.shield = Math.max(0, e.shield - sDmg);
              e.shieldHit = 1.0;
              if (e.shield <= 0) {
                if (isPlayer) AUD.playSfx("shatter");
                board.vfx.push({ kind: "shatter", c2: ec, r2: er, color: "#7ef6ff", life: 0.36, maxLife: 0.36, seed: Math.random() * 6 });
                board.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -24, text: "💎破盾!", color: "#80f6ff", big: true, isCrit: false, life: 0.7 });
              } else {
                board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 14, oy: -16, text: `-${sDmg}`, color: sMul > 1 ? "#74f2ff" : "#9aa4ad", big: sMul > 1, isCrit: false, isWeak: sMul < 1, life: 0.55 });
              }
            } else {
              const armRed = h.role === "破甲" ? 0 : e.armor;
              const finalDmg = Math.max(1, Math.round(raw * (1 - armRed)));
              e.hp -= finalDmg; e.hitFlash = 0.14;
              if (crit || em.state === "strong") { e.hitShake = 0.18; if (isPlayer && crit) AUD.playSfx("crit"); }
              if (h.stun && Math.random() < h.stun) e.stun = 0.7;
              board.fxTexts.push({
                cx: ec, cy: er, ox: (Math.random() - 0.5) * 18, oy: -16,
                text: crit ? `${finalDmg}!` : (em.state === "weak" ? `受阻-${finalDmg}` : `-${finalDmg}`),
                color: em.state === "strong" ? "#ffe666" : (em.state === "weak" ? "#9aa3ab" : "#fff5de"),
                big: em.state === "strong" || u.demon, isCrit: crit, isWeak: em.state === "weak", life: crit ? 0.72 : 0.55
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
      if (e.stun > 0) { e.stun -= dt; continue; }

      let blocked = false;
      for (const u of board.units) {
        const s = u.soldier;
        if (!u.isSupport && s && s.active && !s.returning && s.kind === "重盾犬" && !e.flying) {
          if ((!s.blockId || s.blockId === e.id) && Math.abs(s.pathIdx - e.pathIdx) < 0.55) { s.blockId = e.id; blocked = true; break; }
        }
      }
      if (!blocked) e.pathIdx += e.speed * dt;
      if (e.hp <= 0) {
        board.gold += e.goldVal || 8;
        for (const u of board.units) if (u.soldier && u.soldier.blockId === e.id) u.soldier.blockId = null;
        board.enemies.splice(i, 1);
      } else if (e.pathIdx >= stage.path.length - 1) {
        board.hp = Math.max(0, board.hp - (e.isBoss ? 5 : 1));
        board.lastLeakElem = e.elem;
        board.lastLeakWave = board.wave;
        board.enemies.splice(i, 1);
      }
    }

    for (let i = board.vfx.length - 1; i >= 0; i--) { board.vfx[i].life -= dt; if (board.vfx[i].life <= 0) board.vfx.splice(i, 1); }
    for (let i = board.fxTexts.length - 1; i >= 0; i--) { board.fxTexts[i].oy -= 22 * dt; board.fxTexts[i].life -= dt; if (board.fxTexts[i].life <= 0) board.fxTexts.splice(i, 1); }

    // 戰敗處理（發放敗戰軍功章＋戰術診斷，絕不讓人苦農卡死！）
    if (isPlayer && board.running && board.hp <= 0) {
      board.running = false;
      const medalsGot = board.wave >= 3 ? Math.max(2, Math.floor(board.wave * 0.8)) : 0;
      if (medalsGot > 0) save.res.medals += medalsGot;
      persist();
      const leakEl = D.ELEMENTS[board.lastLeakElem || (board.curWaveDef && board.curWaveDef.elem) || "earth"];
      const counterEl = Object.values(D.ELEMENTS).find(x => x.beats === leakEl.id) || D.ELEMENTS.fire;
      UI.openModal("😭 戰線失守・柴犬戰術診斷", `
        <div class="cardPanel">
          <b>止步於第 ${board.wave}/20 波</b>（先前達成的里程碑木材與玄鐵皆已安全入庫！）<br>
          <div style="margin-top:6px;color:#ffe084">🎖️ 獲得敗戰軍功章：<b>+${medalsGot}</b>（滿 3 波即送，可回犬村主公府直接換剋屬便當或鍛造券）</div>
        </div>
        <div class="cardPanel" style="border-color:#7be8ff">
          <b>🧠 戰術診斷：</b><br>
          本場主要被 <b>${leakEl.ico}${leakEl.name}屬性</b> 敵軍突破防線！<br>
          建議回犬村換上或強化 <b>${counterEl.ico}${counterEl.name}屬性</b> 武將（1.45× 剋傷），或在烤坊烹調「${leakEl.ico}剋制便當」就能輕鬆翻盤！
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button id="btnDefRetry" class="mBtn jade" type="button">🔄 調整站位重打</button>
          <button id="btnDefVillage" class="mBtn amber" type="button">🏡 回犬村換軍功補強</button>
        </div>
      `, (b) => {
        UI.onTap(b.querySelector("#btnDefRetry"), () => { playerBoard = makeBoard(); UI.closeModal(); renderHudAndDocks(true); });
        UI.onTap(b.querySelector("#btnDefVillage"), () => { playerBoard = makeBoard(); UI.closeModal(); enterView("village"); });
      });
      renderHudAndDocks(true);
      return;
    }

    // 波次守住 ＋ 第 5/10/15/20 波里程碑即時發放獎勵！
    if (board.running && board.spawnLeft === 0 && board.enemies.length === 0) {
      board.running = false;
      if (isPlayer) {
        const msKey = "w" + board.wave;
        if (stage.rewards && stage.rewards[msKey] && !board.claimedMilestones[msKey]) {
          board.claimedMilestones[msKey] = true;
          const rw = stage.rewards[msKey];
          save.res.wood += rw.wood; save.res.meat += rw.meat; save.res.iron += rw.iron;
          persist();
          UI.toast(`🎁 第 ${board.wave} 波里程碑！入庫 🪵+${rw.wood} 🍖+${rw.meat} 🔩+${rw.iron}`);
          pushLog(`🎁 出征【${stage.name}】W${board.wave} 里程碑入庫 🪵${rw.wood} 🍖${rw.meat} 🔩${rw.iron}`);
        }
        if (board.wave >= 20) {
          save.clearedStages[stage.id] = true;
          save.bentoBuff = { elem: null, pct: 0 };
          addLifeXp("drill", 40); addLifeXp("govern", 35);
          for (const u of board.units) if (u.demon) { const dog = save.dogsVillage.find(d => d.heroId === u.heroId); if (dog) dog.demonAfterglow = 45; }
          playerBoard = makeBoard();
          persist();
          if (stage.winStory) UI.playStory(stage.winStory, () => enterView("village"));
          else enterView("village");
        }
        renderHudAndDocks(true);
      }
    }
  }

  // ==================== 犬村：自由選位建設 ＋ 免費搬家 ＋ 打鐵新舊對比 ＋ 武將全培養頁 ====================
  function stepVillage(dt) {
    save.daySec += dt;
    const cookMul = 1 + (getLifeSkillInfo("cook").lv - 1) * 0.22;
    const govMul = 1 + (getLifeSkillInfo("govern").lv - 1) * 0.12;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      b.pending += (def.rate * b.lv * (b.id === "bbq" ? cookMul : 1) * govMul / 60) * dt;
    }
    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    for (let i = 0; i < save.dogsVillage.length; i++) {
      const a = save.dogsVillage[i];
      if (a.demonAfterglow > 0) a.demonAfterglow = Math.max(0, a.demonAfterglow - dt);
      if (a.fightTimer > 0) { a.fightTimer -= dt; continue; }
      a.x = Math.max(tier.min + 0.5, Math.min(tier.max - 0.7, a.x + a.vx * dt));
      if (a.x <= tier.min + 0.6 || a.x >= tier.max - 0.8) a.vx *= -1;
      for (let j = i + 1; j < save.dogsVillage.length; j++) {
        const b = save.dogsVillage[j];
        const ha = D.heroes.find(x => x.id === a.heroId), hb = D.heroes.find(x => x.id === b.heroId);
        if ((ha.rival === hb.id || hb.rival === ha.id || a.demonAfterglow > 0) && Math.hypot(a.x - b.x, a.y - b.y) < 0.7 && Math.random() < dt * 0.08) {
          a.fightTimer = b.fightTimer = 4.2; save.res.fur += 2;
          pushLog(`💥 ${ha.name} 與 ${hb.name} 狹路開打，掉出 🐾+2 毛球！`);
        }
      }
    }
  }

  function startPlaceBuilding(bId, moveUid, costW, costM) {
    const def = D.buildings.find(x => x.id === bId);
    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    const ex = moveUid ? save.buildings.find(b => b.uid === moveUid) : null;
    placeMode = { bId, moveUid: moveUid || null, gx: ex ? ex.x : tier.min + 2, gy: ex ? ex.y : tier.min + 2, costW: costW || 0, costM: costM || 0 };
    document.getElementById("buildDrawer").classList.add("hidden");
    document.getElementById("placeBannerTxt").textContent = moveUid
      ? `📦 搬移【${def.name}】：點擊新空地預覽後按確認`
      : `🏗️ 放置【${def.name} (${def.w}×${def.h})】：點擊綠地預覽後按確認`;
    document.getElementById("placeBanner").classList.remove("hidden");
    UI.closeModal();
  }

  function confirmPlaceBuilding() {
    if (!placeMode) return;
    const def = D.buildings.find(x => x.id === placeMode.bId);
    if (!VIL.canPlaceBuilding(save, def, placeMode.gx, placeMode.gy, placeMode.moveUid)) {
      UI.toast("🚫 該處空間不足或與其他建築重疊，請改點綠色空地！");
      return;
    }
    if (placeMode.moveUid) {
      const b = save.buildings.find(x => x.uid === placeMode.moveUid);
      if (b) { b.x = placeMode.gx; b.y = placeMode.gy; }
      UI.toast(`📦 【${def.name}】搬家完成！`);
    } else {
      if (save.res.wood < placeMode.costW || save.res.meat < placeMode.costM) { UI.toast("資源不足"); return; }
      save.res.wood -= placeMode.costW; save.res.meat -= placeMode.costM;
      save.buildings.push({ uid: "b_" + Date.now(), id: def.id, x: placeMode.gx, y: placeMode.gy, lv: 1, pending: 0 });
      UI.toast(`🏗️ 蓋好【${def.name}】！${def.id === "barracks" ? "出征路面犬兵已正式解鎖！" : "犬武將已自動入住！"}`);
    }
    AUD.playSfx("coin");
    placeMode = null;
    document.getElementById("placeBanner").classList.add("hidden");
    persist(); renderHudAndDocks(true);
  }

  function renderBuildDrawer() {
    const el = document.getElementById("buildDrawer");
    el.innerHTML = D.buildings.map(def => {
      const ex = save.buildings.find(b => b.id === def.id);
      const cw = ex ? def.wood * ex.lv : def.wood, cm = ex ? def.meat * ex.lv : def.meat;
      const ok = save.res.wood >= cw && save.res.meat >= cm;
      return `<button class="bShopCard ${ok ? "canAfford" : "poor"}" data-bid="${def.id}" data-bw="${cw}" data-bm="${cm}" type="button">
        <b>${def.ico} ${def.name} ${ex ? `Lv.${ex.lv}→${ex.lv + 1}` : `(${def.w}×${def.h} 自由選位)`}</b>
        <small>${def.desc}</small>
        <small style="color:#ffe084">🪵${cw} 🍖${cm}</small>
      </button>`;
    }).join("");
    el.querySelectorAll("[data-bid]").forEach(btn => {
      UI.onTap(btn, () => {
        const def = D.buildings.find(x => x.id === btn.dataset.bid);
        const ex = save.buildings.find(b => b.id === def.id);
        const cw = ex ? def.wood * ex.lv : def.wood, cm = ex ? def.meat * ex.lv : def.meat;
        if (save.res.wood < cw || save.res.meat < cm) { UI.toast("木材或鮮肉不足！"); return; }
        if (ex) {
          save.res.wood -= cw; save.res.meat -= cm; ex.lv++; AUD.playSfx("coin");
          persist(); renderBuildDrawer(); renderHudAndDocks(true);
          UI.toast(`${def.name} 升至 Lv.${ex.lv}（佔格不變）`);
        } else {
          startPlaceBuilding(def.id, null, cw, cm);
        }
      });
    });
  }

  // ==================== ⚒️ 百煉鍛造坊（4部位隨機＋固定＆隨機副詞條＋同名新舊比較留拆＋已裝備沉底） ====================
  function rollForgedEquipment() {
    const sk = getLifeSkillInfo("smith");
    const legC = Math.min(34, 4 + (sk.lv - 1) * 7.5);
    const epicC = Math.min(44, 15 + (sk.lv - 1) * 7);
    const r = Math.random() * 100;
    const rar = r < legC ? "legend" : (r < legC + epicC ? "epic" : (r < 76 ? "rare" : "common"));
    const pool = D.EQUIP_TEMPLATES.filter(t => t.rarity === rar);
    const tpl = pool[Math.floor(Math.random() * pool.length)] || D.EQUIP_TEMPLATES[0];

    // 依品質與鐵匠階級骰 1~2 條隨機副詞條
    const afxCount = (rar === "legend" || rar === "epic") ? 2 : 1;
    const pickedKeys = new Set();
    const random = [];
    const skillScale = 0.55 + (sk.lv - 1) * 0.11;
    for (let i = 0; i < afxCount; i++) {
      const cands = D.AFFIX_POOL.filter(a => !pickedKeys.has(a.key));
      const a = cands[Math.floor(Math.random() * cands.length)];
      pickedKeys.add(a.key);
      const raw = a.min + Math.random() * (a.max - a.min) * Math.min(1.1, skillScale + Math.random() * 0.35);
      const val = a.isInt ? Math.max(a.min, Math.round(raw)) : Number(raw.toFixed(2));
      random.push({ key: a.key, val });
    }
    return {
      uid: "eq_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      tplId: tpl.id, name: tpl.name, slot: tpl.slot, ico: tpl.ico, rarity: tpl.rarity,
      star: 1, fixed: { ...tpl.fixed }, random
    };
  }

  function renderAffixHtml(item) {
    const fixedStr = Object.entries(item.fixed || {}).map(([k, v]) => {
      const def = D.AFFIX_POOL.find(a => a.key === k);
      return `<span style="color:#ffe49b">固定 ${def ? def.label : k} ${def ? def.fmt(v) : v}</span>`;
    }).join(" · ");
    const randStr = (item.random || []).map(r => {
      const def = D.AFFIX_POOL.find(a => a.key === r.key);
      return `<span style="color:#86f5c2">隨機 ${def ? def.label : r.key} ${def ? def.fmt(r.val) : r.val}</span>`;
    }).join(" · ");
    return `${fixedStr}${randStr ? "<br>" + randStr : ""}`;
  }

  function openDupCompareModal(oldItem, newItem, onDone) {
    const sOld = getEquipStats(oldItem), sNew = getEquipStats(newItem);
    const diffLine = (k, lbl, pct) => {
      const a = sOld[k] || 0, b = sNew[k] || 0;
      if (!a && !b) return "";
      const d = b - a;
      const fmt = v => pct ? `${Math.round(v * 100)}%` : `${v}`;
      const cls = d > 0 ? "diffUp" : (d < 0 ? "diffDown" : "diffEq");
      const sign = d > 0 ? `+${fmt(d)}` : (d < 0 ? `${fmt(d)}` : "持平");
      return `<div>${lbl}：${fmt(a)} → <b>${fmt(b)}</b> <span class="${cls}">(${sign})</span></div>`;
    };
    const salvageIron = newItem.rarity === "legend" ? 18 : (newItem.rarity === "epic" ? 12 : 7);

    UI.openModal(`⚖️ 鍛造出同名裝備・新舊對比！`, `
      <div style="font-size:12px;color:#b6aa92;margin-bottom:6px">打造出倉庫裡已有的 <b>${newItem.ico} ${newItem.name}</b>，比較固定＋隨機副詞條後自己決定留哪一件（拆掉那件會退回 🔩+${salvageIron} 玄鐵）！</div>
      <div class="cmpGrid">
        <div class="cmpBox">
          <b>📦 倉庫舊裝 (★${oldItem.star})</b><br>
          <div style="font-size:11.5px;margin-top:4px">${renderAffixHtml(oldItem)}</div>
        </div>
        <div class="cmpBox newOne">
          <b>✨ 剛出爐新裝 (★1)</b><br>
          <div style="font-size:11.5px;margin-top:4px">${renderAffixHtml(newItem)}</div>
        </div>
      </div>
      <div class="cardPanel" style="font-size:12px">
        <b>📊 差異總覽（舊 → 新）：</b>
        ${diffLine("atk", "攻擊", false)}${diffLine("spd", "攻速", true)}${diffLine("crit", "暴擊", true)}${diffLine("critDmg", "暴傷", true)}
        ${diffLine("elemBonus", "剋屬傷", true)}${diffLine("shieldBonus", "碎盾傷", true)}${diffLine("bossBonus", "打王傷", true)}${diffLine("solLife", "犬兵秒數", false)}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btnKeepNew" class="mBtn jade" type="button">✨ 保留新裝（拆舊得 🔩+${salvageIron}）</button>
        <button id="btnKeepOld" class="mBtn amber" type="button">📦 保留舊裝（拆新得 🔩+${salvageIron}）</button>
      </div>
    `, (body) => {
      UI.onTap(body.querySelector("#btnKeepNew"), () => {
        // 繼承舊裝穿戴者與星級！
        newItem.star = oldItem.star;
        const holder = getItemHolder(oldItem.uid);
        save.bag = save.bag.filter(x => x.uid !== oldItem.uid);
        save.bag.unshift(newItem);
        if (holder) save.equipped[holder.id][newItem.slot] = newItem.uid;
        save.res.iron += salvageIron;
        persist(); UI.toast(`✨ 已換成新裝並拆舊獲得 🔩+${salvageIron}！`);
        if (onDone) onDone();
      });
      UI.onTap(body.querySelector("#btnKeepOld"), () => {
        save.res.iron += salvageIron;
        persist(); UI.toast(`🔨 已拆除重複新裝，獲得 🔩+${salvageIron} 玄鐵！`);
        if (onDone) onDone();
      });
    });
  }

  function openForgeModal(bObj) {
    const sk = getLifeSkillInfo("smith");
    const legC = Math.min(34, 4 + (sk.lv - 1) * 7.5);
    const epicC = Math.min(44, 15 + (sk.lv - 1) * 7);
    // 排序：未裝備的放上面，已經被裝備的自動沉到下面！
    const sortedBag = [...save.bag].sort((a, b) => {
      const ha = getItemHolder(a.uid) ? 1 : 0, hb = getItemHolder(b.uid) ? 1 : 0;
      if (ha !== hb) return ha - hb;
      const ord = { legend: 0, epic: 1, rare: 2, common: 3 };
      return (ord[a.rarity] ?? 9) - (ord[b.rarity] ?? 9);
    });

    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>⚒️ 工匠生活技能：【${sk.title} (Lv.${sk.lv})】</b> (${sk.xp}/${sk.nextXp})<br>
            <small style="color:#b6aa92">隨機鍛造 4 部位（武器/護甲/坐騎/搞笑飾品）｜傳說 ${Math.round(legC)}% · 史詩 ${Math.round(epicC)}%</small>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button id="btnDoForge" class="mBtn amber" type="button">🔥 打鐵 (🔩12 🪵8)</button>
            ${save.res.forgeTickets > 0 ? `<button id="btnTicketForge" class="mBtn purple" type="button">🎫 用鍛造券 (${save.res.forgeTickets})</button>` : ""}
            ${bObj ? `<button id="btnMoveBldg" class="mBtn" type="button">📦 搬家</button>` : ""}
          </div>
        </div>
      </div>
      <div style="font-weight:800;color:#eab955;margin:6px 0">🎒 神兵倉庫（${sortedBag.length} 件｜未裝備置頂，已裝備自動置底）</div>
      ${sortedBag.map(it => {
        const holder = getItemHolder(it.uid);
        const slotCfg = D.EQUIP_SLOTS[it.slot] || { name: "裝備", ico: "🗡️" };
        return `<div class="cardPanel rar-${it.rarity}" style="${holder ? "opacity:0.78" : ""}">
          <div class="cardRow">
            <div>
              <b>${it.ico} ${it.name} ★${it.star}</b> <small>[${slotCfg.name}]</small> ${holder ? `<span class="equippedTag">已裝備：${holder.name}</span>` : ""}<br>
              <div style="font-size:11px;margin-top:2px">${renderAffixHtml(it)}</div>
            </div>
            <div style="display:flex;gap:5px">
              <button class="mBtn" data-up-eq="${it.uid}" type="button">升★ (🔩${8 * it.star})</button>
              ${!holder ? `<button class="mBtn danger" data-del-eq="${it.uid}" type="button">🔨拆</button>` : ""}
            </div>
          </div>
        </div>`;
      }).join("")}
    `;
    UI.openModal("⚒️ 百煉鍛造坊・神兵＆搞笑裝備", html, (body) => {
      const doForge = (useTicket) => {
        if (useTicket) {
          if (save.res.forgeTickets <= 0) return;
          save.res.forgeTickets--;
        } else {
          if (save.res.iron < 12 || save.res.wood < 8) { UI.toast("需要 🔩12 玄鐵 ＋ 🪵8 木材！"); return; }
          save.res.iron -= 12; save.res.wood -= 8;
        }
        AUD.playSfx("forge"); addLifeXp("smith", 34);
        const newItem = rollForgedEquipment();
        const dup = save.bag.find(x => x.tplId === newItem.tplId);
        if (dup) {
          persist(); renderHudAndDocks(true);
          openDupCompareModal(dup, newItem, () => openForgeModal(bObj));
        } else {
          save.bag.unshift(newItem);
          persist(); renderHudAndDocks(true);
          UI.toast(`🔥 打造出全新【${newItem.ico}${newItem.name}】！`);
          openForgeModal(bObj);
        }
      };
      UI.onTap(body.querySelector("#btnDoForge"), () => doForge(false));
      const tf = body.querySelector("#btnTicketForge");
      if (tf) UI.onTap(tf, () => doForge(true));
      const mv = body.querySelector("#btnMoveBldg");
      if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));

      body.querySelectorAll("[data-up-eq]").forEach(btn => {
        UI.onTap(btn, () => {
          const it = save.bag.find(x => x.uid === btn.dataset.upEq);
          if (!it || it.star >= 5) { UI.toast("已滿 ★5"); return; }
          const cost = 8 * it.star;
          if (save.res.iron < cost) { UI.toast(`玄鐵不足 🔩${cost}`); return; }
          save.res.iron -= cost; it.star++; addLifeXp("smith", 20); AUD.playSfx("forge");
          persist(); renderHudAndDocks(true); UI.toast(`✨ 【${it.name}】升至 ★${it.star}！`); openForgeModal(bObj);
        });
      });
      body.querySelectorAll("[data-del-eq]").forEach(btn => {
        UI.onTap(btn, () => {
          const it = save.bag.find(x => x.uid === btn.dataset.delEq);
          if (!it) return;
          const got = it.rarity === "legend" ? 18 : (it.rarity === "epic" ? 12 : 7);
          save.bag = save.bag.filter(x => x.uid !== it.uid);
          save.res.iron += got; AUD.playSfx("coin");
          persist(); renderHudAndDocks(true); UI.toast(`🔨 拆除【${it.name}】獲得 🔩+${got} 玄鐵`); openForgeModal(bObj);
        });
      });
    });
  }

  // ==================== 🥋 武將培養大廳（篩選＋全屬性數值＋4槽裝備＋新舊比較＋系統建議＋一鍵穿裝＋天賦樹） ====================
  function openHeroCultivateModal(bObj) {
    const sk = getLifeSkillInfo("scholar");
    const disc = 1 - Math.min(0.25, (sk.lv - 1) * 0.06);
    const roles = ["全部", "群攻", "碎盾", "破甲", "對空", "控場", "法師", "輔助"];
    const elems = ["全部", "fire", "ice", "wind", "earth", "thunder", "light"];

    const filtered = D.heroes.filter(h => (heroMgrFilter === "全部" || h.role === heroMgrFilter) && (heroMgrElem === "全部" || h.elem === heroMgrElem));
    if (!filtered.some(x => x.id === heroMgrId) && filtered.length) heroMgrId = filtered[0].id;
    const h = D.heroes.find(x => x.id === heroMgrId) || D.heroes[0];
    const st = getHeroFullStats(h.id, 1);
    const lvCost = Math.round((22 + st.metaLv * 16) * disc);
    const eqRec = save.equipped[h.id] || {};
    const lifeSk = D.LIFE_SKILLS[h.lifeSkill];

    // 依武將職業與屬性挑出最佳建議裝備（未穿戴優先）
    const recItems = {};
    for (const slot of Object.keys(D.EQUIP_SLOTS)) {
      const cands = save.bag.filter(x => x.slot === slot && (!getItemHolder(x.uid) || getItemHolder(x.uid).id === h.id));
      cands.sort((a, b) => scoreEquipForHero(b, h) - scoreEquipForHero(a, h));
      recItems[slot] = cands[0] || null;
    }

    let bodySection = "";
    if (heroMgrTab === "stats") {
      bodySection = `
        <div class="cardPanel">
          <div class="cardRow">
            <div>
              <b>${h.fullName}</b> ${D.elemBadgeHtml(h.elem)} <span class="equippedTag">${h.role}</span><br>
              <small style="color:#b6aa92">生活技能：${lifeSk.name}｜帶兵：${h.soldier}｜培養 Lv.${st.metaLv}</small>
            </div>
            <button id="btnTrainLv" class="mBtn jade ${save.res.meat < lvCost ? "poor" : ""}" type="button">🍖 特訓升等 (🍖${lvCost})</button>
          </div>
          <div class="statGrid">
            <div class="statCell"><small>總攻擊力 (基礎+裝備+天賦)</small><b>${st.totalAtk} (${st.baseAtk}+${st.eqAtk}+${st.talAtk})</b></div>
            <div class="statCell"><small>攻擊間隔 / 攻速加成</small><b>${st.realCd.toFixed(2)}s (+${Math.round(st.spdPct * 100)}%)</b></div>
            <div class="statCell"><small>暴擊率 / 暴擊傷害</small><b>${Math.round(st.crit * 100)}% / ${Math.round(st.critDmg * 100)}%</b></div>
            <div class="statCell"><small>射程格數 / 目標數</small><b>${h.isSupport ? "全圖光環" : `${h.range}格 / ${st.targets}目標`}</b></div>
            <div class="statCell"><small>剋屬增傷 / 碎盾增傷</small><b>+${Math.round(st.elemBonus * 100)}% / +${Math.round(st.shieldBonus * 100)}%</b></div>
            <div class="statCell"><small>打王增傷 / 犬兵延時</small><b>+${Math.round(st.bossBonus * 100)}% / +${st.solLife}秒</b></div>
          </div>
        </div>

        <div class="cardRow" style="margin:6px 0">
          <b style="color:#eab955">🛡️ 4 部位裝備欄（點擊更換＋新舊對比）</b>
          <button id="btnAutoEquip" class="mBtn amber" type="button">✨ 依職業屬性一鍵穿裝</button>
        </div>
        <div class="equipSlotGrid">
          ${Object.values(D.EQUIP_SLOTS).map(sl => {
            const cur = eqRec[sl.id] ? save.bag.find(x => x.uid === eqRec[sl.id]) : null;
            const best = recItems[sl.id];
            const hasBetter = best && (!cur || scoreEquipForHero(best, h) > scoreEquipForHero(cur, h));
            return `<button class="equipSlotCard ${cur ? "rar-" + cur.rarity : ""}" data-pick-slot="${sl.id}" type="button">
              <b>${sl.ico} ${sl.name}：${cur ? `${cur.ico}${cur.name} ★${cur.star}` : "（空槽）"}</b>
              <small>${cur ? formatEquipStatsLine(cur) : "點擊挑選裝備"}</small>
              ${hasBetter ? `<span class="recBadge">💡建議換：${best.ico}${best.name}</span>` : ""}
            </button>`;
          }).join("")}
        </div>
      `;
    } else {
      const picked = new Set(save.talents[h.id] || []);
      const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
      const lines = [];
      for (const n of h.tree) for (const r of n.req) {
        const p = byId[r]; if (!p) continue;
        const lit = picked.has(n.id) && picked.has(p.id);
        lines.push(`<line x1="${p.x}%" y1="${p.y}%" x2="${n.x}%" y2="${n.y}%" stroke="${lit ? "#eab955" : "rgba(255,235,190,0.22)"}" stroke-width="${lit ? 3 : 1.6}"/>`);
      }
      bodySection = `
        <div class="cardRow" style="margin-bottom:6px">
          <span><b>${h.fullName}</b> 9節點天賦（鮮肉 🍖${Math.floor(save.res.meat)}｜書院折扣 ${Math.round(disc * 100)}%）</span>
          <button id="btnResetTal" class="mBtn" type="button">🔄 免費洗點</button>
        </div>
        <div class="treeBoard">
          <svg class="treeSvg" viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join("")}</svg>
          ${h.tree.map(n => {
            const on = picked.has(n.id);
            const ok = !on && (!n.req.length || (n.reqAny ? n.req.some(r => picked.has(r)) : n.req.every(r => picked.has(r))));
            const c = Math.round(n.cost * disc);
            return `<button class="tNode ${on ? "on" : (ok ? "avail" : "locked")}" data-nid="${n.id}" style="left:${n.x}%;top:${n.y}%" type="button"><b>${n.name}</b><small>${on ? "✅已點" : `🍖${c}`}</small></button>`;
          }).join("")}
        </div>
      `;
    }

    const html = `
      <div class="cardRow" style="margin-bottom:6px">
        <div class="subTabs" style="margin:0">
          <button class="subTabBtn ${heroMgrTab === "stats" ? "active" : ""}" data-htab="stats" type="button">📊 屬性＆裝備</button>
          <button class="subTabBtn ${heroMgrTab === "tree" ? "active" : ""}" data-htab="tree" type="button">🌳 9節點天賦樹</button>
        </div>
        ${bObj ? `<button id="btnMoveAcad" class="mBtn" type="button">📦 搬家</button>` : ""}
      </div>
      <div class="subTabs">
        ${roles.map(r => `<button class="subTabBtn ${heroMgrFilter === r ? "active" : ""}" data-hrole="${r}" type="button">${r}</button>`).join("")}
      </div>
      <div class="subTabs">
        ${elems.map(el => `<button class="subTabBtn ${heroMgrElem === el ? "active" : ""}" data-helem="${el}" type="button">${el === "全部" ? "全屬性" : D.ELEMENTS[el].ico + D.ELEMENTS[el].name}</button>`).join("")}
      </div>
      <div class="subTabs">
        ${filtered.map(x => `<button class="subTabBtn ${x.id === h.id ? "active" : ""}" data-hid="${x.id}" type="button">${D.ELEMENTS[x.elem].ico}${x.name} Lv.${save.heroLv[x.id] || 1}</button>`).join("") || "<small>無符合條件武將</small>"}
      </div>
      ${bodySection}
    `;

    UI.openModal(`🥋 武將培養・觀星演武院 (${sk.title})`, html, (body) => {
      body.querySelectorAll("[data-htab]").forEach(b => UI.onTap(b, () => { heroMgrTab = b.dataset.htab; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-hrole]").forEach(b => UI.onTap(b, () => { heroMgrFilter = b.dataset.hrole; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-helem]").forEach(b => UI.onTap(b, () => { heroMgrElem = b.dataset.helem; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-hid]").forEach(b => UI.onTap(b, () => { heroMgrId = b.dataset.hid; openHeroCultivateModal(bObj); }));
      const mv = body.querySelector("#btnMoveAcad");
      if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));

      const tr = body.querySelector("#btnTrainLv");
      if (tr) UI.onTap(tr, () => {
        if (save.res.meat < lvCost) { UI.toast(`鮮肉不足 🍖${lvCost}`); return; }
        save.res.meat -= lvCost; save.heroLv[h.id] = st.metaLv + 1; addLifeXp("scholar", 28); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🥋 ${h.name} 升至 Lv.${st.metaLv + 1}！`); openHeroCultivateModal(bObj);
      });

      const autoBtn = body.querySelector("#btnAutoEquip");
      if (autoBtn) UI.onTap(autoBtn, () => {
        let changed = 0;
        for (const slot of Object.keys(D.EQUIP_SLOTS)) {
          const best = recItems[slot];
          if (best && save.equipped[h.id][slot] !== best.uid) {
            save.equipped[h.id][slot] = best.uid;
            changed++;
          }
        }
        persist(); AUD.playSfx("coin");
        UI.toast(changed ? `✨ 已為 ${h.name} 依【${h.role}・${D.ELEMENTS[h.elem].name}】穿妥 ${changed} 件最佳神裝！` : "目前已是倉庫最佳配裝！");
        openHeroCultivateModal(bObj);
      });

      body.querySelectorAll("[data-pick-slot]").forEach(btn => {
        UI.onTap(btn, () => openSlotEquipPicker(h, btn.dataset.pickSlot, bObj));
      });

      // 天賦樹點擊
      const picked = new Set(save.talents[h.id] || []);
      const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
      body.querySelectorAll("[data-nid]").forEach(b => {
        UI.onTap(b, () => {
          const node = byId[b.dataset.nid];
          if (picked.has(node.id)) { UI.toast(`✅ 已生效：${node.desc}`); return; }
          const ok = !node.req.length || (node.reqAny ? node.req.some(r => picked.has(r)) : node.req.every(r => picked.has(r)));
          if (!ok) { UI.toast("請先點亮上層前置節點"); return; }
          const c = Math.round(node.cost * disc);
          if (save.res.meat < c) { UI.toast(`鮮肉不足 🍖${c}`); return; }
          save.res.meat -= c; save.talents[h.id] = save.talents[h.id] || []; save.talents[h.id].push(node.id);
          addLifeXp("scholar", 25); AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
          UI.toast(`🌳 點亮【${node.name}】${node.desc}`); openHeroCultivateModal(bObj);
        });
      });
      const rs = body.querySelector("#btnResetTal");
      if (rs) UI.onTap(rs, () => {
        let ref = 0; (save.talents[h.id] || []).forEach(id => { if (byId[id]) ref += Math.round(byId[id].cost * disc); });
        save.res.meat += ref; save.talents[h.id] = []; persist(); renderHudAndDocks(true);
        UI.toast(`🔄 已退還 🍖${ref}`); openHeroCultivateModal(bObj);
      });
    });
  }

  // 更換裝備選擇器（未裝備置頂、已裝備沉底、附推薦標章與新舊差異預覽！）
  function openSlotEquipPicker(hero, slotId, bObj) {
    const slotCfg = D.EQUIP_SLOTS[slotId];
    const curUid = save.equipped[hero.id][slotId];
    const curItem = curUid ? save.bag.find(x => x.uid === curUid) : null;
    const curScore = curItem ? scoreEquipForHero(curItem, hero) : 0;

    const list = save.bag.filter(x => x.slot === slotId).sort((a, b) => {
      const ha = getItemHolder(a.uid) ? 1 : 0, hb = getItemHolder(b.uid) ? 1 : 0;
      if (ha !== hb) return ha - hb; // 未裝備排上面，已裝備放下面！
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
        const holder = getItemHolder(it.uid);
        const sc = scoreEquipForHero(it, hero);
        const diff = sc - curScore;
        const diffTag = diff > 0 ? `<span class="diffUp">▲戰力提升 +${diff}</span>` : (diff < 0 ? `<span class="diffDown">▼略低 ${diff}</span>` : `<span class="diffEq">持平</span>`);
        const isBest = idx === 0 && !holder;
        return `<div class="cardPanel rar-${it.rarity}" style="${holder ? "opacity:0.75" : ""}">
          <div class="cardRow">
            <div>
              <b>${it.ico} ${it.name} ★${it.star}</b> ${isBest ? `<span class="recBadge">💡職業屬性推薦</span>` : ""} ${holder ? `<span class="equippedTag">已裝備：${holder.name}</span>` : ""}<br>
              <div style="font-size:11px;margin-top:2px">${renderAffixHtml(it)}</div>
              <div style="font-size:11px;margin-top:2px">${diffTag}</div>
            </div>
            <button class="mBtn jade" data-wear="${it.uid}" type="button">${it.uid === curUid ? "穿戴中" : "換上"}</button>
          </div>
        </div>`;
      }).join("") || `<div class="cardPanel">倉庫還沒有【${slotCfg.name}】，快去百煉鍛造坊打鐵！</div>`}
    `;
    UI.openModal(`🗡️ 更換裝備・新舊對比`, html, (body) => {
      UI.onTap(body.querySelector("#btnBackHero"), () => openHeroCultivateModal(bObj));
      const un = body.querySelector("#btnUnequip");
      if (un) UI.onTap(un, () => { save.equipped[hero.id][slotId] = null; persist(); openHeroCultivateModal(bObj); });
      body.querySelectorAll("[data-wear]").forEach(btn => {
        UI.onTap(btn, () => {
          const uid = btn.dataset.wear;
          for (const h2 of D.heroes) if (save.equipped[h2.id][slotId] === uid) save.equipped[h2.id][slotId] = null;
          save.equipped[hero.id][slotId] = uid;
          AUD.playSfx("coin"); persist();
          UI.toast(`✅ 已為 ${hero.name} 換裝！`);
          openHeroCultivateModal(bObj);
        });
      });
    });
  }

  // 其他犬村建築視窗（均附「📦 搬家」按鈕＋主公府軍功章兌換防卡關！）
  function openHallModal(bObj) {
    const sk = getLifeSkillInfo("govern");
    const curT = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    const nxtT = D.LAND_TIERS[(save.landTier || 0) + 1];
    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🏯 內政統御：【${sk.title} (Lv.${sk.lv})】</b><br><small>目前封地：${curT.label}</small></div>
          ${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}
        </div>
      </div>
      <div class="cardPanel">
        ${nxtT ? `<div class="cardRow"><div><b>🌲 拓荒擴建：${nxtT.label}</b></div><button id="btnExpand" class="mBtn jade" type="button">拓荒 (🪵${nxtT.costWood})</button></div>`
          : `<b>🎉 已解鎖 32×32（1,024 格）無雙巨城！</b>`}
      </div>
      <div class="cardPanel" style="border-color:#ffe084">
        <b>🎖️ 防卡關・敗戰軍功章兌換（現有 🎖️${Math.floor(save.res.medals)}）</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          <button id="btnExTicket" class="mBtn purple" type="button">🎫 換神兵鍛造券 (🎖️3)</button>
          <button id="btnExRes" class="mBtn amber" type="button">📦 換 🍖35＋🔩25 (🎖️2)</button>
        </div>
      </div>
    `;
    UI.openModal("🏯 主公府・拓荒＆軍功兌換", html, (body) => {
      const mv = body.querySelector("#btnMoveB");
      if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      const ex = body.querySelector("#btnExpand");
      if (ex && nxtT) UI.onTap(ex, () => {
        if (save.res.wood < nxtT.costWood) { UI.toast("木材不足"); return; }
        save.res.wood -= nxtT.costWood; save.landTier++; addLifeXp("govern", 45); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🌲 拓荒完成：${nxtT.label}`); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExTicket"), () => {
        if (save.res.medals < 3) { UI.toast("軍功章不足 3 枚"); return; }
        save.res.medals -= 3; save.res.forgeTickets++; AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast("🎫 兌換成功！快去鍛造坊免費打鐵！"); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExRes"), () => {
        if (save.res.medals < 2) { UI.toast("軍功章不足 2 枚"); return; }
        save.res.medals -= 2; save.res.meat += 35; save.res.iron += 25; AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast("📦 兌換成功！獲得 🍖35 🔩25"); openHallModal(bObj);
      });
    });
  }

  function openBbqModal(bObj) {
    const sk = getLifeSkillInfo("cook");
    const pct = 15 + (sk.lv - 1) * 5;
    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🍖 炭火廚藝：【${sk.title} (Lv.${sk.lv})】</b><br><small>烹調指定屬性剋制便當，對該屬性敵軍增傷 +${pct}%！</small></div>
          ${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}
        </div>
      </div>
      <div class="cardPanel">
        <b>🍱 選擇要針對的敵軍屬性（🍖25 鮮肉）：</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          ${D.ELEM_CYCLE.map(eid => `<button class="mBtn amber" data-bento="${eid}" type="button">剋 ${D.ELEMENTS[eid].ico}${D.ELEMENTS[eid].name} (+${pct}%)</button>`).join("")}
        </div>
      </div>
    `;
    UI.openModal("🍖 鮮肉烤坊・剋屬和牛便當", html, (body) => {
      const mv = body.querySelector("#btnMoveB");
      if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      body.querySelectorAll("[data-bento]").forEach(btn => {
        UI.onTap(btn, () => {
          if (save.res.meat < 25) { UI.toast("鮮肉不足 🍖25"); return; }
          save.res.meat -= 25; save.bentoBuff = { elem: btn.dataset.bento, pct: pct / 100 }; addLifeXp("cook", 34); AUD.playSfx("coin");
          persist(); renderHudAndDocks(true);
          UI.toast(`🍱 做好【剋${D.ELEMENTS[btn.dataset.bento].name}和牛便當】+${pct}% 傷！`);
          openBbqModal(bObj);
        });
      });
    });
  }

  function openBarracksModal(bObj) {
    const sk = getLifeSkillInfo("drill");
    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>⛺ 護國兵營：【${sk.title} (Lv.${sk.lv})】</b><br><small>出征已解鎖路面犬兵！上班延時 +${(sk.lv - 1) * 2} 秒（時間到沿路下班）</small></div>
          ${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}
        </div>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🥁 魔鬼操練</b><br><small>提升帶兵生活技能熟練度</small></div>
          <button id="btnDrill" class="mBtn jade" type="button">特訓 (🍖20)</button>
        </div>
      </div>
    `;
    UI.openModal("⛺ 護國兵營・路面犬兵", html, (body) => {
      const mv = body.querySelector("#btnMoveB");
      if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnDrill"), () => {
        if (save.res.meat < 20) { UI.toast("鮮肉不足 🍖20"); return; }
        save.res.meat -= 20; addLifeXp("drill", 40); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("⛺ 全營特訓完畢！"); openBarracksModal(bObj);
      });
    });
  }

  function openKennelModal(bObj) {
    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🐾 毛球兌換（現有 🐾${Math.floor(save.res.fur)}）</b><br><small>每 4 顆毛球換 🍖20 鮮肉 ＋ 🔩12 玄鐵</small></div>
          <div style="display:flex;gap:5px">
            <button id="btnSwapFur" class="mBtn amber" type="button">兌換 (🐾4)</button>
            ${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}
          </div>
        </div>
      </div>
    `;
    UI.openModal("🏠 豪華狗窩・毛球兌換", html, (body) => {
      const mv = body.querySelector("#btnMoveB");
      if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnSwapFur"), () => {
        if (save.res.fur < 4) { UI.toast("毛球不足 4 顆"); return; }
        save.res.fur -= 4; save.res.meat += 20; save.res.iron += 12; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🐾 兌換成功！"); openKennelModal(bObj);
      });
    });
  }

  // ==================== ⚙️ 設定中心（整合：回主畫面/進犬村、音量、省電、Chrome下載、檢查更新、百科、開發者888+自動實測心得） ====================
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
          <span>🔄 版本檢查 (${D.version}・支援瀏覽器原生安裝)</span>
          <button id="btnCheckUpd" class="mBtn jade" type="button">🔄 檢查更新</button>
        </div>
        <div class="setRow">
          <span>💾 獨立存檔 (${D.storageKey})</span>
          <button id="btnResetAll" class="mBtn danger" type="button">重開全新存檔</button>
        </div>
      `;
    } else if (tab === "wiki") {
      content = `<div class="glossGrid">${D.ENCYCLOPEDIA.map(e => `<div class="glossCard"><small style="color:#9beeff">${e.cat}</small><h4>${e.name}</h4><div>${e.desc}</div></div>`).join("")}</div>`;
    } else {
      if (!save.devUnlocked) {
        content = `
          <div class="cardPanel">
            <b>🛠️ 開發者測試模式（輸入密碼解鎖）</b>
            <div style="display:flex;gap:8px;margin-top:8px">
              <input id="devPwdIn" class="devInput" type="password" inputmode="numeric" placeholder="輸入密碼">
              <button id="btnDevUnlock" class="mBtn amber" type="button">解鎖</button>
            </div>
          </div>
        `;
      } else {
        content = `
          <div class="cardPanel">
            <b>🔓 開發者模式（密碼 888 已解鎖）</b>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
              <button id="devGold" class="mBtn amber" type="button">+💰2000 銅錢</button>
              <button id="devRes" class="mBtn jade" type="button">+全村資源＆軍功</button>
              <button id="devMaxLife" class="mBtn purple" type="button">✨ 全生活技能滿級</button>
              <button id="devMaxLand" class="mBtn" type="button">🌲 解鎖 32×32 全圖</button>
              <button id="devEvKakashi" class="mBtn purple" type="button">🍥 測試：卡卡西通靈</button>
              <button id="devEvGroom" class="mBtn" type="button">🚐 測試：寵物美容車</button>
              <button id="devEvBell" class="mBtn" type="button">🔔 測試：神秘門鈴</button>
              <button id="devLock" class="mBtn danger" type="button">🔒 鎖定</button>
            </div>
          </div>
          <div class="cardPanel" style="border-color:#80f0bd">
            <div class="cardRow">
              <b>🧪 全系統四玩家極速實測（新手/中級/專業/破壞規則）</b>
              <div style="display:flex;gap:5px">
                <button id="btnRunAutoTest" class="mBtn jade" type="button">▶ 跑自動測試</button>
                <button id="btnCopyReport" class="mBtn amber" type="button">📋 複製心得貼給AI</button>
              </div>
            </div>
            <textarea id="devReportBox" class="reportArea" readonly placeholder="點擊「▶ 跑自動測試」，極速跑完全系統 10 項檢核 ＋ 新手／中級／專業／破壞規則四大玩家完整 20 波實測..."></textarea>
          </div>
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
      bind("#btnTogBgm", () => { AUD.setPrefs({ bgmOn: !ap.bgmOn }); openSettingsModal("sys"); });
      bind("#btnTogSfx", () => { AUD.setPrefs({ sfxOn: !ap.sfxOn }); openSettingsModal("sys"); });
      const s1 = body.querySelector("#slBgm"); if (s1) s1.oninput = () => AUD.setPrefs({ bgmVol: Number(s1.value) / 100 });
      const s2 = body.querySelector("#slSfx"); if (s2) s2.oninput = () => AUD.setPrefs({ sfxVol: Number(s2.value) / 100 });
      bind("#btnTogPower", () => { save.powerSaver = !save.powerSaver; persist(); UI.toast(save.powerSaver ? "🔋 已開啟省電模式" : "⚡ 切回標準 60fps"); openSettingsModal("sys"); });
      bind("#btnCheckUpd", () => UI.checkVersionOnline(false));
      bind("#btnResetAll", () => { localStorage.removeItem(D.storageKey); save = freshSave(); playerBoard = makeBoard(); partnerBoard = makeBoard(); persist(); UI.closeModal(); UI.toast("已重開全新存檔"); renderHudAndDocks(true); });

      const tryDevUnlock = () => {
        const inp = body.querySelector("#devPwdIn");
        if (inp && (inp.value || "").trim() === "888") {
          save.devUnlocked = true; persist(); AUD.playSfx("coin"); UI.toast("🔓 開發者模式已解鎖！"); openSettingsModal("dev");
        } else UI.toast("❌ 密碼錯誤");
      };
      bind("#btnDevUnlock", tryDevUnlock);
      const pwdInp = body.querySelector("#devPwdIn");
      if (pwdInp) pwdInp.addEventListener("keydown", (e) => { if (e.key === "Enter") tryDevUnlock(); });
      if (save.devUnlocked) {
        bind("#devGold", () => { playerBoard.gold += 2000; renderHudAndDocks(true); UI.toast("💰+2000 銅錢"); });
        bind("#devRes", () => { save.res.wood += 400; save.res.meat += 400; save.res.iron += 250; save.res.fur += 30; save.res.medals += 15; save.res.forgeTickets += 3; persist(); renderHudAndDocks(true); UI.toast("📦 全村資源＆軍功已補滿！"); });
        bind("#devMaxLife", () => { Object.keys(D.LIFE_SKILLS).forEach(k => save.lifeXp[k] = 500); persist(); UI.toast("✨ 全生活技能升至神匠／宗師！"); });
        bind("#devMaxLand", () => { save.landTier = D.LAND_TIERS.length - 1; persist(); UI.toast("🌲 已解鎖 32×32 全地圖！"); });
        bind("#devEvKakashi", () => { save.res.wood += 25; pushLog("🍥 [測試] 白髮忍者通靈之術帶走犬將 12 秒，留替身木頭人並送 🪵+25！"); persist(); UI.closeModal(); UI.toast("🍥 卡卡西事件觸發！"); });
        bind("#devEvGroom", () => { save.res.meat += 25; pushLog("🚐 [測試] 寵物美容車突襲！柴犬張飛逃竄，灰貴賓關羽洗完香噴噴！"); persist(); UI.closeModal(); UI.toast("🚐 美容車事件觸發！"); });
        bind("#devEvBell", () => { save.res.iron += 15; pushLog("🔔 [測試] 神秘門鈴響起！全村狂吠嚇跑偷窺黃巾鼠，撿到 🔩+15！"); persist(); UI.closeModal(); UI.toast("🔔 門鈴事件觸發！"); });
        bind("#devLock", () => { save.devUnlocked = false; persist(); openSettingsModal("dev"); });
        bind("#btnRunAutoTest", () => {
          const box = body.querySelector("#devReportBox");
          try {
            box.value = AT.runFullReport();
            UI.toast("✅ 全系統＋四大玩家極速實測完成！按複製即可貼給 AI");
          } catch (err) {
            box.value = "測試發生例外：" + (err && err.message ? err.message : String(err));
            UI.toast("⚠️ 測試發生例外，請查看下方訊息");
          }
        });
        bind("#btnCopyReport", async () => {
          const box = body.querySelector("#devReportBox");
          if (!box.value) box.value = AT.runFullReport();
          try { await navigator.clipboard.writeText(box.value); UI.toast("📋 已複製測試心得！直接貼回聊天即可"); }
          catch (e) { box.select(); document.execCommand("copy"); UI.toast("📋 已選取測試心得，請按複製"); }
        });
      }
    });
  }

  // ==================== 全域綁定（統一使用防 iOS 吞點擊的 onTap） ====================
  document.addEventListener("visibilitychange", () => {
    tabHidden = document.hidden;
    if (tabHidden) AUD.pauseAll();
    else { lastTs = performance.now(); AUD.resumeAll(); }
  });

  UI.onTap(document.getElementById("btnTitleSolo"), openChapterSelectModal);
  UI.onTap(document.getElementById("btnTitleCoop"), () => { playerBoard = makeBoard(); enterView("march", "coop", false); });
  UI.onTap(document.getElementById("btnTitlePvp"), () => { playerBoard = makeBoard(); enterView("march", "pvp", false); });
  UI.onTap(document.getElementById("btnTitleVillage"), () => enterView("village"));
  UI.onTap(document.getElementById("btnTitleSettings"), () => openSettingsModal("sys"));
  UI.onTap(document.getElementById("btnOpenSettings"), () => openSettingsModal("sys"));
  UI.onTap(document.getElementById("btnCloseModal"), UI.closeModal);
  document.getElementById("modalOverlay").addEventListener("click", (e) => { if (e.target.id === "modalOverlay") UI.closeModal(); });

  UI.onTap(document.getElementById("btnAutoWave"), () => {
    save.autoWave = !save.autoWave; persist();
    UI.toast(save.autoWave ? "🔁 已開啟連續出怪（清完自動倒數開下波）" : "已關閉連續出怪");
    renderHudAndDocks(true);
  });
  UI.onTap(document.getElementById("btnSpeed"), () => {
    speedMul = speedMul === 1 ? 2 : 1;
    document.getElementById("btnSpeed").textContent = speedMul + "x";
  });

  // 棋盤點擊（統一 pointerup + click 防 iOS Safari 延遲或點不到）
  let lastCanvasTap = 0;
  function handleMarchTap(ev) {
    const now = Date.now();
    if (now - lastCanvasTap < 240) return;
    lastCanvasTap = now;
    if (!lastLayout) return;
    const rect = document.getElementById("marchCanvas").getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    const c = Math.floor((mx - lastLayout.ox) / lastLayout.cell);
    const r = Math.floor((my - lastLayout.oy) / lastLayout.cell);
    const st = activeStage();
    if (c < 0 || c >= st.cols || r < 0 || r >= st.rows) { closePopover(); return; }
    if (st.path.some(([pc, pr]) => pc === c && pr === r)) { closePopover(); UI.toast("路面給敵軍與下班犬兵走，請點隆起高台！"); return; }
    selCell = { c, r };
    openCellPopover(c, r, mx, my);
  }
  const mc = document.getElementById("marchCanvas");
  mc.addEventListener("pointerup", (ev) => { if (ev.pointerType === "touch") { ev.preventDefault(); handleMarchTap(ev); } }, { passive: false });
  mc.addEventListener("click", handleMarchTap);

  UI.onTap(document.getElementById("btnWaveStart"), launchNextWave);
  UI.onTap(document.getElementById("btnPvpSend"), () => {
    if (playerBoard.gold < 45) { UI.toast("銅錢不足 💰45"); return; }
    playerBoard.gold -= 45;
    const wDef = activeStage().waves[Math.max(0, playerBoard.wave - 1)];
    partnerBoard.enemies.push({ id: Math.random(), pathIdx: 0, hp: wDef.hp * 1.4, maxHp: wDef.hp * 1.4, ghostHp: wDef.hp * 1.4, shield: Math.round(wDef.hp * 0.5), maxShield: Math.round(wDef.hp * 0.5), armor: 0.2, elem: wDef.elem, speed: 0.62, flying: false, isBoss: false, isElite: true, goldVal: 12, isPvpSent: true, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0 });
    UI.toast("👹 已傳送魔化干擾怪到對手盤！"); renderHudAndDocks(true);
  });
  UI.onTap(document.getElementById("btnEmotePing"), () => UI.toast(battleMode === "pvp" ? "📣 嘲諷：「放馬過來！」" : "📣 訊號：「穩住一起收頭！」"));

  // 犬村互動（支援自由放置／搬家選位 或 直接點擊建築開工坊）
  VIL.bindInteractions(document.getElementById("villageCanvas"), (gx, gy) => {
    if (placeMode) {
      placeMode.gx = gx; placeMode.gy = gy;
      const def = D.buildings.find(x => x.id === placeMode.bId);
      const ok = VIL.canPlaceBuilding(save, def, gx, gy, placeMode.moveUid);
      document.getElementById("placeBannerTxt").textContent = ok ? `✅ 可放於 (${gx},${gy})，按右側確認！` : `🚫 (${gx},${gy}) 空間不足或重疊`;
      return;
    }
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def && gx >= b.x && gx < b.x + def.w && gy >= b.y && gy < b.y + def.h) {
        if (b.id === "forge") openForgeModal(b);
        else if (b.id === "academy") openHeroCultivateModal(b);
        else if (b.id === "hall") openHallModal(b);
        else if (b.id === "bbq") openBbqModal(b);
        else if (b.id === "barracks") openBarracksModal(b);
        else if (b.id === "kennel") openKennelModal(b);
        return;
      }
    }
  });
  UI.onTap(document.getElementById("btnConfirmPlace"), confirmPlaceBuilding);
  UI.onTap(document.getElementById("btnCancelPlace"), () => { placeMode = null; document.getElementById("placeBanner").classList.add("hidden"); });
  UI.onTap(document.getElementById("btnToggleBuild"), () => {
    const dr = document.getElementById("buildDrawer");
    dr.classList.toggle("hidden");
    if (!dr.classList.contains("hidden")) renderBuildDrawer();
  });
  UI.onTap(document.getElementById("btnOpenHeroes"), () => openHeroCultivateModal(save.buildings.find(b => b.id === "academy")));
  UI.onTap(document.getElementById("btnClaimAll"), () => {
    let tot = 0;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      const amt = Math.floor(b.pending);
      if (amt > 0) { save.res[def.resKey] = (save.res[def.resKey] || 0) + amt; b.pending -= amt; tot += amt; }
    }
    persist(); renderHudAndDocks(true); UI.toast(tot ? `🧺 收成 ${tot} 份封地資源！` : "資源還在累積中");
  });
  UI.onTap(document.getElementById("btnSkipDay"), () => { save.daySec += 95; renderHudAndDocks(true); });
  UI.onTap(document.getElementById("btnZoomVillage"), () => UI.toast(`🔍 犬村縮放 ${Math.round(VIL.cycleZoom() * 100)}%`));
  UI.onTap(document.getElementById("vfLogPill"), () => {
    UI.openModal("📜 犬村動態與工坊捷徑", `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
        <button class="mBtn amber" id="qForge" type="button">⚒️ 鍛造坊打鐵</button>
        <button class="mBtn jade" id="qAcad" type="button">🥋 培養武將／天賦</button>
        <button class="mBtn" id="qHall" type="button">🏯 主公府拓荒／軍功</button>
        <button class="mBtn" id="qBbq" type="button">🍖 烤坊剋屬便當</button>
      </div>
      ${save.villageLogs.map(x => `<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08)">• ${x}</div>`).join("")}
    `, (body) => {
      UI.onTap(body.querySelector("#qForge"), () => openForgeModal(save.buildings.find(b => b.id === "forge")));
      UI.onTap(body.querySelector("#qAcad"), () => openHeroCultivateModal(save.buildings.find(b => b.id === "academy")));
      UI.onTap(body.querySelector("#qHall"), () => openHallModal(save.buildings.find(b => b.id === "hall")));
      UI.onTap(body.querySelector("#qBbq"), () => openBbqModal(save.buildings.find(b => b.id === "bbq")));
    });
  });

  // ==================== 省電主迴圈 ====================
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
    if (battleMode !== "solo") stepBoard(partnerBoard, st, dt, false);
    stepVillage(rawDt);

    if (screen === "march") {
      const selU = selCell ? playerBoard.units.find(u => !u.isSupport && u.c === selCell.c && u.r === selCell.r) : null;
      lastLayout = GFX.renderBoard(document.getElementById("marchCanvas"), playerBoard, st, timeSec, { selCell, selUnit: selU, isPartner: false, powerSaver: save.powerSaver });
      if (battleMode !== "solo") GFX.renderBoard(document.getElementById("partnerCanvas"), partnerBoard, st, timeSec, { isPartner: true, isPvpEnemy: battleMode === "pvp", powerSaver: save.powerSaver });
      renderHudAndDocks(false);
    } else if (screen === "village") {
      VIL.render(document.getElementById("villageCanvas"), save, timeSec, { powerSaver: save.powerSaver, placeMode });
      renderHudAndDocks(false);
    }
  }

  UI.renderTitleHeroStage();
  UI.initPwaAndAutoUpdate();
  UI.startTitleParticles(() => tabHidden);
  renderHudAndDocks(true);
  requestAnimationFrame(loop);
})();
