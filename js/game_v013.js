(function () {
  const D = window.SHIN_DATA;
  const AUD = window.SHIN_AUDIO;
  const GFX = window.SHIN_BOARD_GFX;
  const VIL = window.SHIN_VILLAGE;
  const UI = window.SHIN_UI;

  function makeBoard() {
    return { hp: 20, gold: 280, wave: 0, running: false, spawnLeft: 0, spawnTimer: 0, units: [], enemies: [], beams: [], fxTexts: [] };
  }

  function freshSave() {
    return {
      res: { wood: 90, meat: 90, iron: 40, fur: 4 },
      stageIdx: 0,
      landTier: 0,
      powerSaver: false,
      devUnlocked: false,
      seenStories: {},
      bentoBuff: 0, // 烤坊出征便當增傷比例
      heroLv: Object.fromEntries(D.heroes.map(h => [h.id, 1])),
      equippedWpn: {}, // { heroId: wpnUid }
      weapons: [
        { uid: "w_init_1", tplId: "wpn_iron_blade", name: "玄鐵斬刀", ico: "🗡️", rarity: "common", atk: 8, crit: 0.02, star: 1 }
      ],
      lifeXp: { smith: 0, scholar: 0, cook: 0, drill: 0, govern: 0 },
      buildings: [
        { id: "hall",    x: 14, y: 12, lv: 1, pending: 4 },
        { id: "forge",   x: 11, y: 13, lv: 1, pending: 4 },
        { id: "academy", x: 18, y: 13, lv: 1, pending: 3 },
        { id: "bbq",     x: 11, y: 17, lv: 1, pending: 6 }
      ],
      dogsVillage: D.heroes.slice(0, 7).map((h, i) => ({
        heroId: h.id, x: 11 + i * 1.3, y: 16, vx: (i % 2 ? 0.5 : -0.5),
        fightTimer: 0, demonAfterglow: 0
      })),
      villageLogs: ["歡迎來到《真•犬國無雙》v0.1.3！點擊村中建築可直接打鐵煉兵、點天賦或升等武將。"],
      daySec: 70,
      talents: {}
    };
  }

  let save = loadSave();
  let screen = "title";
  let battleMode = "solo";
  let speedMul = 1;
  let playerBoard = makeBoard();
  let partnerBoard = makeBoard();
  let selCell = null;
  let popFilter = "全部";
  let lastLayout = null;
  let lastHudSig = "";
  let lastCampSig = "";
  let talentHeroId = D.heroes[0].id;
  let tabHidden = false;
  let lastTs = performance.now();
  let lastFramePaint = 0;
  let timeSec = 0;

  function loadSave() {
    try {
      const raw = localStorage.getItem(D.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Object.assign(freshSave(), parsed);
      }
    } catch (e) {}
    return freshSave();
  }
  function persist() { try { localStorage.setItem(D.storageKey, JSON.stringify(save)); } catch (e) {} }
  function pushLog(msg) {
    save.villageLogs.unshift(msg);
    save.villageLogs = save.villageLogs.slice(0, 24);
    const el = document.getElementById("vfLogPill");
    if (el) el.textContent = msg;
  }

  // 生活技能等級換算（每 100 熟練升一階，最高 Lv.5 神匠/宗師）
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

  function getEquippedWeapon(heroId) {
    const uid = save.equippedWpn && save.equippedWpn[heroId];
    return uid ? save.weapons.find(w => w.uid === uid) : null;
  }

  function getTalentStats(heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    const picked = new Set(save.talents[heroId] || []);
    const out = { dmg: 0, spd: 0, crit: 0, targets: 0, solLife: 0, demonDmg: 0 };
    if (!h) return out;
    for (const n of h.tree) {
      if (!picked.has(n.id) || !n.fx) continue;
      for (const [k, v] of Object.entries(n.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  // ==================== 畫面切換 + 故事自動接軌戰鬥 ====================
  function enterView(targetScreen, targetBattleMode, triggerStory) {
    AUD.unlock();
    screen = targetScreen;
    if (targetBattleMode) setBattleMode(targetBattleMode, true);
    document.getElementById("titleScreen").classList.toggle("hidden", screen !== "title");
    document.getElementById("gameShell").classList.toggle("hidden", screen === "title");
    document.getElementById("stageMarch").classList.toggle("active", screen === "march");
    document.getElementById("stageVillage").classList.toggle("active", screen === "village");
    document.getElementById("btnGoMarch").classList.toggle("active", screen === "march");
    document.getElementById("btnGoVillage").classList.toggle("active", screen === "village");
    UI.hidePopover();
    lastHudSig = ""; lastCampSig = "";
    renderHudAndDocks(true);

    if (screen === "march") {
      AUD.playBgm("battle");
      const st = D.stages[save.stageIdx];
      if (triggerStory && st.introStory && !save.seenStories[st.id + "_intro"]) {
        UI.playStory(st.introStory, () => {
          save.seenStories[st.id + "_intro"] = true;
          persist();
          UI.toast("⚔️ 點擊任意高台即可部署武將開戰！");
        });
      }
    } else if (screen === "village") {
      AUD.playBgm("title");
    }
  }

  function setBattleMode(mode, silent) {
    battleMode = mode;
    document.getElementById("battleArenaWrap").className = "battleArenaWrap mode-" + mode;
    document.getElementById("partnerBoardPane").classList.toggle("hidden", mode === "solo");
    document.getElementById("versusStrip").classList.toggle("hidden", mode === "solo");
    document.getElementById("btnPvpSend").classList.toggle("hidden", mode !== "pvp");
    document.getElementById("partnerBadgeName").textContent = mode === "pvp" ? "🔥 對手AI" : "🤝 隊友AI";
    document.getElementById("vsModeTag").textContent = mode === "pvp" ? "🔥 雙人PK" : "🤝 協力防線";
    if (mode !== "solo" && partnerBoard.units.length === 0) seedPartnerBoard();
    if (!silent) UI.toast(mode === "solo" ? "單人滿版出征" : (mode === "coop" ? "雙人合作版面" : "雙人 PK 版面"));
    lastHudSig = ""; renderHudAndDocks(true);
  }

  function seedPartnerBoard() {
    partnerBoard = makeBoard();
    const st = D.stages[0]; // 合作/PK 統用 7×10
    const pathSet = new Set(st.path.map(([c, r]) => `${c},${r}`));
    const spots = [];
    for (let r = 1; r < st.rows - 1; r++) for (let c = 1; c < st.cols - 1; c++) if (!pathSet.has(`${c},${r}`)) spots.push([c, r]);
    ["guanyu", "zhaoyun", "zhuge"].forEach((hid, idx) => {
      const sp = spots[(idx * 5) % spots.length];
      if (sp) partnerBoard.units.push({ uid: Math.random(), heroId: hid, c: sp[0], r: sp[1], lv: 1, isSupport: false, demon: false, hp: 400, maxHp: 400, ghostHp: 400, healFlash: 0, cdTimer: 0.2, solCd: 2, atkAnim: 0, soldier: null });
    });
  }

  function activeStage() {
    return battleMode === "solo" ? D.stages[save.stageIdx] : D.stages[0];
  }

  // Dirty-Flag 省電 HUD 更新（資料有變動才碰 DOM，絕不每幀重建！）
  function renderHudAndDocks(force) {
    const st = activeStage();
    const ph = VIL.getDayPhase(save.daySec);
    const hudSig = screen === "march"
      ? `M|${battleMode}|${st.id}|${playerBoard.wave}|${playerBoard.hp}|${Math.floor(playerBoard.gold)}|${playerBoard.running}|${playerBoard.enemies.length + playerBoard.spawnLeft}|${save.bentoBuff}|${partnerBoard.hp}`
      : `V|${ph.label}|${Math.floor(save.res.wood)}|${Math.floor(save.res.meat)}|${Math.floor(save.res.iron)}|${Math.floor(save.res.fur)}`;

    if (force || hudSig !== lastHudSig) {
      lastHudSig = hudSig;
      const bar = document.getElementById("floatStatusBar");
      if (screen === "march") {
        const mLabel = battleMode === "solo" ? "單人" : (battleMode === "coop" ? "🤝合作" : "🔥PK");
        bar.innerHTML = `
          <span class="statPill mode" id="pillCycleMode">${mLabel} ▾</span>
          <span class="statPill">${st.shortName} W${playerBoard.wave}/${st.waves.length}</span>
          <span class="statPill hp">❤️${playerBoard.hp}</span>
          <span class="statPill gold">💰${Math.floor(playerBoard.gold)}</span>
          ${save.bentoBuff > 0 ? `<span class="statPill buff">🍱+${Math.round(save.bentoBuff * 100)}%攻</span>` : ""}
        `;
        const pm = document.getElementById("pillCycleMode");
        if (pm) pm.onclick = () => {
          const nxt = battleMode === "solo" ? "coop" : (battleMode === "coop" ? "pvp" : "solo");
          setBattleMode(nxt);
        };
      } else {
        bar.innerHTML = `
          <span class="statPill">${ph.label}</span>
          <span class="statPill">🪵${Math.floor(save.res.wood)}</span>
          <span class="statPill">🍖${Math.floor(save.res.meat)}</span>
          <span class="statPill">🔩${Math.floor(save.res.iron)}</span>
          <span class="statPill gold">🐾${Math.floor(save.res.fur)}</span>
        `;
      }
      document.getElementById("dockStageName").textContent = st.shortName;
      const wBtn = document.getElementById("btnWaveStart");
      wBtn.classList.toggle("busy", playerBoard.running);
      document.getElementById("dwTopTxt").textContent = playerBoard.running ? `⚔️ 激戰 W${playerBoard.wave}` : `⚔️ 第 ${Math.min(st.waves.length, playerBoard.wave + 1)} 波`;
      document.getElementById("dwSubTxt").textContent = playerBoard.running ? `剩 ${playerBoard.enemies.length + playerBoard.spawnLeft} 敵` : "點高台點將";
      document.getElementById("playerBadgeStat").textContent = `❤️${playerBoard.hp} · ${playerBoard.units.filter(u => !u.isSupport).length}將`;
      document.getElementById("partnerBadgeStat").textContent = `❤️${partnerBoard.hp} · ${partnerBoard.units.filter(u => !u.isSupport).length}將`;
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
        if (!u) return `<button class="campChip" data-camp="${idx}" type="button"><b>👑帥帳${idx + 1}</b><small>空</small></button>`;
        const h = D.heroes.find(x => x.id === u.heroId);
        const stTxt = u.soldier && u.soldier.active ? (u.soldier.returning ? "下班" : "巡邏") : "待命";
        return `<button class="campChip filled" data-camp="${idx}" type="button"><b>👑${h.name}</b><small>${stTxt}</small></button>`;
      }).join("");
      campEl.querySelectorAll("[data-camp]").forEach(btn => {
        btn.onclick = () => openCampPopover(Number(btn.dataset.camp));
      });
    }
  }

  // ==================== 零滑動原地彈出點將（含職責分頁，為未來 23+ 武將預留） ====================
  function openCellPopover(c, r, px, py) {
    const stageEl = document.getElementById("playerCanvasStage");
    const existing = playerBoard.units.find(u => !u.isSupport && u.c === c && u.r === r);
    if (existing) {
      const h = D.heroes.find(x => x.id === existing.heroId);
      const wpn = getEquippedWeapon(h.id);
      const upCost = 65 + existing.lv * 45;
      const html = `
        <div class="popHead">
          <span>${h.fullName} · 局內Lv.${existing.lv}</span>
          <button class="popClose" id="btnPopClose" type="button">✕</button>
        </div>
        <div style="font-size:11px;color:#b6aa92">培養Lv.${save.heroLv[h.id] || 1}｜神兵：${wpn ? `${wpn.ico}${wpn.name}★${wpn.star}` : "未裝備"}</div>
        <div class="popUnitActions">
          <button class="popActBtn up" id="popUp" type="button"><span>⬆️ 升等</span><small>💰${upCost}</small></button>
          <button class="popActBtn demon" id="popDemon" type="button"><span>🩸 ${existing.demon ? "解魔" : "魔化"}</span><small>爆發質變</small></button>
          <button class="popActBtn sell" id="popSell" type="button"><span>↩️ 撤退</span><small>+💰${Math.round(h.cost * 0.7)}</small></button>
        </div>
      `;
      UI.showPopoverAt(stageEl, px, py, html, (pop) => {
        pop.querySelector("#btnPopClose").onclick = () => { selCell = null; UI.hidePopover(); };
        pop.querySelector("#popUp").onclick = () => {
          if (playerBoard.gold < upCost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= upCost; existing.lv++; AUD.playSfx("coin");
          UI.toast(`${h.name} 升至 Lv.${existing.lv}`); UI.hidePopover(); selCell = null; renderHudAndDocks(true);
        };
        pop.querySelector("#popDemon").onclick = () => {
          existing.demon = !existing.demon; AUD.playSfx("demon");
          UI.toast(existing.demon ? `🩸 ${h.name} 魔化覺醒！` : `${h.name} 回歸常態`);
          UI.hidePopover(); selCell = null; renderHudAndDocks(true);
        };
        pop.querySelector("#popSell").onclick = () => {
          playerBoard.gold += Math.round(h.cost * 0.7);
          playerBoard.units = playerBoard.units.filter(u => u.uid !== existing.uid);
          UI.hidePopover(); selCell = null; renderHudAndDocks(true);
        };
      });
      return;
    }

    const roles = ["全部", "群攻", "碎盾", "破甲", "控場", "法師"];
    const fighters = D.heroes.filter(h => !h.isSupport && (popFilter === "全部" || h.role === popFilter));
    const html = `
      <div class="popHead">
        <span>⚔️ 高台點將（可重複）</span>
        <button class="popClose" id="btnPopClose" type="button">✕</button>
      </div>
      <div class="popFilterRow">
        ${roles.map(rl => `<button class="pfBtn ${popFilter === rl ? "active" : ""}" data-pf="${rl}" type="button">${rl}</button>`).join("")}
      </div>
      <div class="popHeroGrid">
        ${fighters.map(h => `
          <button class="popHeroBtn ${playerBoard.gold < h.cost ? "poor" : ""}" data-sum="${h.id}" type="button">
            <span class="popAvatar" style="background:${h.color}">${h.name[0]}</span>
            <b>${h.name}</b>
            <span class="popRoleTag">${h.role}·${h.elem}</span>
            <small>💰${h.cost}</small>
          </button>
        `).join("")}
      </div>
    `;
    UI.showPopoverAt(stageEl, px, py, html, (pop) => {
      pop.querySelector("#btnPopClose").onclick = () => { selCell = null; UI.hidePopover(); };
      pop.querySelectorAll("[data-pf]").forEach(b => {
        b.onclick = () => { popFilter = b.dataset.pf; openCellPopover(c, r, px, py); };
      });
      pop.querySelectorAll("[data-sum]").forEach(btn => {
        btn.onclick = () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sum);
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost; AUD.playSfx("coin");
          playerBoard.units.push({
            uid: Date.now() + Math.random(), heroId: h.id, c, r, lv: 1,
            isSupport: false, demon: false, hp: 420, maxHp: 420, ghostHp: 420,
            healFlash: 0, cdTimer: 0.15, solCd: 1.5, atkAnim: 0, soldier: null
          });
          UI.toast(`部署 ${h.fullName}！`); UI.hidePopover(); selCell = null; renderHudAndDocks(true);
        };
      });
    });
  }

  function openCampPopover(slotIdx) {
    const stageEl = document.getElementById("playerCanvasStage");
    const supports = D.heroes.filter(h => h.isSupport);
    const html = `
      <div class="popHead">
        <span>👑 帥帳輔助席 #${slotIdx + 1}</span>
        <button class="popClose" id="btnPopClose" type="button">✕</button>
      </div>
      <div class="popHeroGrid">
        ${supports.map(h => `
          <button class="popHeroBtn ${playerBoard.gold < h.cost ? "poor" : ""}" data-sup="${h.id}" type="button">
            <span class="popAvatar" style="background:${h.color}">👑</span>
            <b>${h.name}</b>
            <span class="popRoleTag">${h.soldier}</span>
            <small>💰${h.cost}</small>
          </button>
        `).join("")}
      </div>
    `;
    UI.showPopoverAt(stageEl, stageEl.clientWidth * 0.4, stageEl.clientHeight - 20, html, (pop) => {
      pop.querySelector("#btnPopClose").onclick = UI.hidePopover;
      pop.querySelectorAll("[data-sup]").forEach(btn => {
        btn.onclick = () => {
          const h = D.heroes.find(x => x.id === btn.dataset.sup);
          if (playerBoard.gold < h.cost) { UI.toast("銅錢不足"); return; }
          playerBoard.gold -= h.cost; AUD.playSfx("coin");
          playerBoard.units = playerBoard.units.filter(x => !(x.isSupport && x.slotIdx === slotIdx));
          playerBoard.units.push({ uid: Date.now() + Math.random(), heroId: h.id, isSupport: true, slotIdx, lv: 1, demon: false, hp: 500, maxHp: 500, ghostHp: 500, healFlash: 0, cdTimer: 0.5, solCd: 1.2, soldier: null });
          UI.toast(`👑 ${h.fullName} 坐鎮帥帳！`); UI.hidePopover(); renderHudAndDocks(true);
        };
      });
    });
  }

  function quickRandomSummon() {
    if (playerBoard.gold < 80) { UI.toast("銅錢不足 💰80"); return; }
    const st = activeStage();
    const pathSet = new Set(st.path.map(([c, r]) => `${c},${r}`));
    const empties = [];
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (pathSet.has(`${c},${r}`)) continue;
        if (playerBoard.units.some(u => !u.isSupport && u.c === c && u.r === r)) continue;
        const nearRoad = st.path.some(([pc, pr]) => Math.abs(pc - c) + Math.abs(pr - r) === 1);
        empties.push({ c, r, prio: nearRoad ? 0 : 1 });
      }
    }
    if (!empties.length) { UI.toast("高台已滿！"); return; }
    const pool = empties.filter(x => x.prio === 0);
    const pick = (pool.length ? pool : empties)[Math.floor(Math.random() * (pool.length ? pool.length : empties.length))];
    const fighters = D.heroes.filter(h => !h.isSupport);
    const h = fighters[Math.floor(Math.random() * fighters.length)];
    playerBoard.gold -= 80; AUD.playSfx("coin");
    playerBoard.units.push({ uid: Date.now() + Math.random(), heroId: h.id, c: pick.c, r: pick.r, lv: 1, isSupport: false, demon: false, hp: 420, maxHp: 420, ghostHp: 420, healFlash: 0, cdTimer: 0.15, solCd: 1.5, atkAnim: 0, soldier: null });
    UI.toast(`🎲 快捷點將：${h.fullName} 降臨高台！`);
    renderHudAndDocks(true);
  }

  // ==================== 戰鬥模擬（完整吃入：犬村武器神兵 + 武將培養Lv + 9節點天賦 + 兵營生活技能 + 烤坊便當） ====================
  function spawnSoldier(board, u, stage) {
    const h = D.heroes.find(x => x.id === u.heroId);
    const ts = getTalentStats(u.heroId);
    const drillBonus = (getLifeSkillInfo("drill").lv - 1) * 2;
    const startIdx = u.isSupport ? stage.path.length - 1 : Math.min(stage.path.length - 2, Math.max(1, Math.floor((u.r / stage.rows) * (stage.path.length - 2))));
    u.soldier = { active: true, kind: h.soldier, pathIdx: startIdx, life: 14 + (ts.solLife || 0) + drillBonus, returning: false, blockId: null };
  }

  function stepBoard(board, stage, dt, isPlayer) {
    if (board.running && board.spawnLeft > 0) {
      board.spawnTimer -= dt;
      if (board.spawnTimer <= 0) {
        board.spawnTimer = 0.78;
        const isBoss = board.spawnLeft === 1 && board.wave === stage.waves.length;
        const maxHp = isBoss ? 1900 : 135 + board.wave * 48;
        const maxShield = isBoss ? 440 : (board.wave >= 2 && board.spawnLeft % 3 === 0 ? 110 : 0);
        board.enemies.push({ id: Math.random(), pathIdx: 0, hp: maxHp, maxHp, ghostHp: maxHp, shield: maxShield, maxShield, speed: isBoss ? 0.55 : 0.95, isBoss, isPvpSent: false, hitFlash: 0, hitShake: 0, stun: 0 });
        board.spawnLeft--;
      }
    }

    const supportAura = 1 + board.units.filter(u => u.isSupport).length * 0.12 + (isPlayer ? (save.bentoBuff || 0) : 0);

    for (const u of board.units) {
      u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
      if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
      if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt * 3);

      if (!u.soldier || !u.soldier.active) {
        if (board.running) { u.solCd -= dt; if (u.solCd <= 0) { spawnSoldier(board, u, stage); u.solCd = 16; } }
      } else {
        const s = u.soldier; s.life -= dt;
        if (s.life <= 0) s.returning = true;
        if (!s.returning) {
          if (u.isSupport) {
            s.pathIdx = Math.max(0, s.pathIdx - dt * 1.4);
            if (Math.random() < dt * 0.6) { board.gold += 3; for (const a of board.units) if (!a.isSupport) a.healFlash = 0.25; }
          } else s.pathIdx = Math.min(stage.path.length - 2, s.pathIdx + dt * 0.55);
        } else {
          s.pathIdx = Math.min(stage.path.length - 1, s.pathIdx + dt * 2.6);
          if (s.pathIdx >= stage.path.length - 1) s.active = false;
        }
      }

      if (u.isSupport) continue;
      u.cdTimer -= dt;
      if (u.cdTimer <= 0 && board.enemies.length) {
        const h = D.heroes.find(x => x.id === u.heroId);
        const ts = isPlayer ? getTalentStats(u.heroId) : { dmg: 0, spd: 0, crit: 0, targets: 0, demonDmg: 0 };
        const wpn = isPlayer ? getEquippedWeapon(u.heroId) : null;
        const wpnAtk = wpn ? Math.round(wpn.atk * (1 + (wpn.star - 1) * 0.25)) : 0;
        const wpnCrit = wpn ? (wpn.crit || 0) : 0;
        const metaLvMul = isPlayer ? (1 + ((save.heroLv[u.heroId] || 1) - 1) * 0.08) : 1;

        const inRng = board.enemies.filter(e => {
          const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
          return Math.hypot(ec - u.c, er - u.r) <= h.range + 0.35;
        });
        if (inRng.length) {
          u.cdTimer = h.cd / (1 + ts.spd + (u.demon ? 0.35 : 0));
          u.atkAnim = 1;
          const cnt = Math.max(1, (h.targets || 1) + (ts.targets || 0) + (u.demon && h.role === "群攻" ? 2 : 0));
          const list = inRng.sort((a, b) => b.pathIdx - a.pathIdx).slice(0, cnt);
          for (const e of list) {
            const crit = Math.random() < (0.16 + ts.crit + wpnCrit + (u.demon ? 0.15 : 0));
            const dmgBase = (h.dmg + wpnAtk) * metaLvMul * (1 + (u.lv - 1) * 0.30 + ts.dmg) * supportAura * (u.demon ? 1.55 + ts.demonDmg : 1);
            const finalDmg = Math.round(dmgBase * (crit ? 1.65 : 1));
            const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
            if (e.shield > 0) {
              const sMul = h.role === "碎盾" ? 2.2 : 0.45;
              e.shield = Math.max(0, e.shield - finalDmg * sMul);
              board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 14, oy: -16, text: (sMul > 1 ? "💎" : "") + "-" + Math.round(finalDmg * sMul), color: sMul > 1 ? "#6ef0ff" : "#9aa4ad", big: sMul > 1, life: 0.55 });
            } else {
              e.hp -= finalDmg; e.hitFlash = 0.12;
              if (crit || finalDmg >= 75) e.hitShake = 0.16;
              if (h.stun && Math.random() < h.stun) e.stun = 0.65;
              board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 16, oy: -16, text: (crit ? "⚡" : "-") + finalDmg, color: crit ? "#ffe066" : (u.demon ? "#ff6b8b" : "#fff2d6"), big: crit || u.demon, life: 0.55 });
            }
            board.beams.push({ c1: u.c, r1: u.r, c2: ec, r2: er, color: u.demon ? "#ff4c6d" : h.color, width: crit ? 3.5 : 2.2, life: 0.13, maxLife: 0.13 });
          }
        }
      }
    }

    for (let i = board.enemies.length - 1; i >= 0; i--) {
      const e = board.enemies[i];
      e.ghostHp += (e.hp - e.ghostHp) * Math.min(1, dt * 3.5);
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.hitShake > 0) e.hitShake -= dt;
      if (e.stun > 0) { e.stun -= dt; continue; }
      let blocked = false;
      for (const u of board.units) {
        const s = u.soldier;
        if (!u.isSupport && s && s.active && !s.returning && s.kind === "重盾犬") {
          if ((!s.blockId || s.blockId === e.id) && Math.abs(s.pathIdx - e.pathIdx) < 0.55) { s.blockId = e.id; blocked = true; break; }
        }
      }
      if (!blocked) e.pathIdx += e.speed * dt;
      if (e.hp <= 0) {
        board.gold += e.isBoss ? 95 : 14;
        for (const u of board.units) if (u.soldier && u.soldier.blockId === e.id) u.soldier.blockId = null;
        board.enemies.splice(i, 1);
      } else if (e.pathIdx >= stage.path.length - 1) {
        board.hp = Math.max(0, board.hp - (e.isBoss ? 5 : 1));
        board.enemies.splice(i, 1);
      }
    }
    for (let i = board.beams.length - 1; i >= 0; i--) { board.beams[i].life -= dt; if (board.beams[i].life <= 0) board.beams.splice(i, 1); }
    for (let i = board.fxTexts.length - 1; i >= 0; i--) { board.fxTexts[i].oy -= 24 * dt; board.fxTexts[i].life -= dt; if (board.fxTexts[i].life <= 0) board.fxTexts.splice(i, 1); }

    if (board.running && board.spawnLeft === 0 && board.enemies.length === 0) {
      board.running = false;
      if (isPlayer) {
        if (board.wave >= stage.waves.length) {
          save.res.wood += stage.wood; save.res.meat += stage.meat; save.res.iron += stage.iron;
          save.bentoBuff = 0; // 消耗本次出征便當 Buff
          addLifeXp("drill", 35); addLifeXp("govern", 30);
          for (const u of board.units) if (u.demon) { const dog = save.dogsVillage.find(d => d.heroId === u.heroId); if (dog) dog.demonAfterglow = 40; }
          pushLog(`🏆 通關【${stage.name}】，帶回 🪵${stage.wood} 🍖${stage.meat} 🔩${stage.iron}！`);
          board.wave = 0; board.hp = 20; persist();
          if (stage.winStory) {
            UI.playStory(stage.winStory, () => enterView("village"));
          } else UI.toast(`🏆 凱旋！帶回 🪵${stage.wood} 🍖${stage.meat} 🔩${stage.iron}`);
        } else UI.toast(`✅ 第 ${board.wave} 波守住！`);
        renderHudAndDocks(true);
      }
    }
  }

  // ==================== 犬村邏輯 + 點擊建築直開「打鐵／書院養將天賦／烤坊／兵營／主公府」 ====================
  function stepVillage(dt) {
    save.daySec += dt;
    const cookMul = 1 + (getLifeSkillInfo("cook").lv - 1) * 0.22;
    const govMul = 1 + (getLifeSkillInfo("govern").lv - 1) * 0.12;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      const mult = (b.id === "bbq" ? cookMul : 1) * govMul;
      b.pending += (def.rate * b.lv * mult / 60) * dt;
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

  function openBuildingWorkshop(bId) {
    if (bId === "forge") openForgeModal();
    else if (bId === "academy") openAcademyModal("grow");
    else if (bId === "hall") openHallModal();
    else if (bId === "bbq") openBbqModal();
    else if (bId === "barracks") openBarracksModal();
    else if (bId === "kennel") openKennelModal();
  }

  // ⚒️ 百煉鍛造坊：生活技能「打鐵神匠」＋鍛造神兵＋裝備給武將＋升星
  function openForgeModal() {
    const sk = getLifeSkillInfo("smith");
    const legChance = Math.min(35, 3 + (sk.lv - 1) * 8);
    const epicChance = Math.min(45, 14 + (sk.lv - 1) * 7);
    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>⚒️ 駐守工匠：灰貴賓・關羽</b><br>
            <small style="color:#ffe084">生活技能：【${sk.title} (Lv.${sk.lv})】｜熟練 ${sk.xp}/${sk.nextXp}</small><br>
            <small style="color:#b6aa92">當前出產機率：傳說 ${legChance}% · 史詩 ${epicChance}%（越常打鐵越容易成神匠！）</small>
          </div>
          <button id="btnDoForge" class="mBtn amber" type="button">🔥 開爐打鐵<br><small>🔩15 🪵10</small></button>
        </div>
      </div>
      <div style="font-weight:800;color:#eab955;margin:6px 0">🗡️ 神兵庫（共 ${save.weapons.length} 把・裝備立即生效於出征）</div>
      ${save.weapons.map(w => {
        const holder = D.heroes.find(h => save.equippedWpn[h.id] === w.uid);
        const effAtk = Math.round(w.atk * (1 + (w.star - 1) * 0.25));
        return `<div class="cardPanel rar-${w.rarity}">
          <div class="cardRow">
            <div>
              <b>${w.ico} ${w.name} ★${w.star}</b> <small style="color:#9beeff">+${effAtk}攻 / +${Math.round(w.crit * 100)}%暴</small><br>
              <small style="color:#b6aa92">${holder ? `已裝備給：${holder.fullName}` : "尚未裝備"}</small>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button class="mBtn jade" data-eqw="${w.uid}" type="button">裝備</button>
              <button class="mBtn" data-upw="${w.uid}" type="button">升★ (🔩${10 * w.star})</button>
            </div>
          </div>
        </div>`;
      }).join("")}
    `;
    UI.openModal("⚒️ 百煉鍛造坊・打鐵煉神兵", html, (body) => {
      body.querySelector("#btnDoForge").onclick = () => {
        if (save.res.iron < 15 || save.res.wood < 10) { UI.toast("需要 🔩15 玄鐵 ＋ 🪵10 木材！"); return; }
        save.res.iron -= 15; save.res.wood -= 10; AUD.playSfx("forge");
        addLifeXp("smith", 35);
        const roll = Math.random() * 100;
        const rar = roll < legChance ? "legend" : (roll < legChance + epicChance ? "epic" : (roll < 78 ? "rare" : "common"));
        const pool = D.WEAPON_TEMPLATES.filter(t => t.rarity === rar);
        const tpl = pool[Math.floor(Math.random() * pool.length)] || D.WEAPON_TEMPLATES[0];
        const smithBonus = (getLifeSkillInfo("smith").lv - 1) * 2;
        save.weapons.unshift({ uid: "w_" + Date.now() + Math.floor(Math.random() * 99), tplId: tpl.id, name: tpl.name, ico: tpl.ico, rarity: tpl.rarity, atk: tpl.atk + smithBonus, crit: tpl.crit, star: 1 });
        persist(); renderHudAndDocks(true);
        UI.toast(`🔥 打造出【${tpl.name}】(+${tpl.atk + smithBonus}攻)！打鐵熟練 +35`);
        openForgeModal();
      };
      body.querySelectorAll("[data-upw]").forEach(btn => {
        btn.onclick = () => {
          const w = save.weapons.find(x => x.uid === btn.dataset.upw);
          if (!w || w.star >= 5) { UI.toast("已滿 ★5！"); return; }
          const cost = 10 * w.star;
          if (save.res.iron < cost) { UI.toast(`玄鐵不足 🔩${cost}`); return; }
          save.res.iron -= cost; w.star++; addLifeXp("smith", 20); AUD.playSfx("forge");
          persist(); renderHudAndDocks(true); UI.toast(`✨ 【${w.name}】升至 ★${w.star}！`); openForgeModal();
        };
      });
      body.querySelectorAll("[data-eqw]").forEach(btn => {
        btn.onclick = () => {
          const uid = btn.dataset.eqw;
          const w = save.weapons.find(x => x.uid === uid);
          const pickHtml = `<div style="margin-bottom:8px">把 <b>${w.ico} ${w.name} ★${w.star}</b> 裝備給哪位武將？</div>` +
            D.heroes.filter(h => !h.isSupport).map(h => `<button class="mBtn" style="margin:3px" data-give="${h.id}" type="button">${h.fullName}</button>`).join("");
          UI.openModal("🗡️ 選擇裝備武將", pickHtml, (b2) => {
            b2.querySelectorAll("[data-give]").forEach(gb => {
              gb.onclick = () => {
                // 解除先前穿戴者
                for (const k of Object.keys(save.equippedWpn)) if (save.equippedWpn[k] === uid) delete save.equippedWpn[k];
                save.equippedWpn[gb.dataset.give] = uid;
                persist(); UI.toast(`已將 ${w.name} 交給 ${D.heroes.find(x => x.id === gb.dataset.give).name}！`);
                openForgeModal();
              };
            });
          });
        };
      });
    });
  }

  // 🔭 觀星演武院：整合「武將升等培養」＋「9 節點真天賦樹」＋書院生活技能折扣
  function openAcademyModal(tab) {
    const sk = getLifeSkillInfo("scholar");
    const disc = 1 - Math.min(0.25, (sk.lv - 1) * 0.06);
    const h = D.heroes.find(x => x.id === talentHeroId) || D.heroes[0];
    const picked = new Set(save.talents[h.id] || []);
    const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
    const curLv = save.heroLv[h.id] || 1;
    const lvCost = Math.round((25 + curLv * 18) * disc);
    const wpn = getEquippedWeapon(h.id);

    let inner = "";
    if (tab === "grow") {
      inner = `
        <div class="cardPanel">
          <div class="cardRow">
            <div>
              <b>${h.fullName} · 培養 Lv.${curLv}</b> (${h.role}·${h.elem})<br>
              <small style="color:#b6aa92">基礎戰力倍率：${Math.round((1 + (curLv - 1) * 0.08) * 100)}%｜配戴神兵：${wpn ? `${wpn.ico}${wpn.name}★${wpn.star}` : "無"}</small>
            </div>
            <button id="btnTrainHero" class="mBtn jade" type="button">🍖 特訓升等 (${lvCost}鮮肉)</button>
          </div>
        </div>
        <div style="font-size:12px;color:#b6aa92">💡 駐守生活技能【${sk.title}】已自動為特訓與天賦打 <b>${Math.round(disc * 100)}%</b> 折！</div>
      `;
    } else {
      const lines = [];
      for (const n of h.tree) for (const r of n.req) {
        const p = byId[r]; if (!p) continue;
        const lit = picked.has(n.id) && picked.has(p.id);
        lines.push(`<line x1="${p.x}%" y1="${p.y}%" x2="${n.x}%" y2="${n.y}%" stroke="${lit ? "#eab955" : "rgba(255,235,190,0.22)"}" stroke-width="${lit ? 3 : 1.6}"/>`);
      }
      inner = `
        <div class="cardRow" style="margin-bottom:6px">
          <span><b>${h.fullName}</b> 天賦（鮮肉：<b>🍖${Math.floor(save.res.meat)}</b>｜書院折扣 ${Math.round(disc * 100)}%）</span>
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
      <div class="subTabs">
        <button class="subTabBtn ${tab === "grow" ? "active" : ""}" data-atab="grow" type="button">🥋 武將培養</button>
        <button class="subTabBtn ${tab === "tree" ? "active" : ""}" data-atab="tree" type="button">🌳 9節點天賦樹</button>
      </div>
      <div class="subTabs">
        ${D.heroes.map(x => `<button class="subTabBtn ${x.id === h.id ? "active" : ""}" data-ah="${x.id}" type="button">${x.name} Lv.${save.heroLv[x.id] || 1}</button>`).join("")}
      </div>
      ${inner}
    `;
    UI.openModal(`🔭 觀星演武院（${sk.title} Lv.${sk.lv}）`, html, (body) => {
      body.querySelectorAll("[data-atab]").forEach(b => { b.onclick = () => openAcademyModal(b.dataset.atab); });
      body.querySelectorAll("[data-ah]").forEach(b => { b.onclick = () => { talentHeroId = b.dataset.ah; openAcademyModal(tab); }; });
      const tr = body.querySelector("#btnTrainHero");
      if (tr) tr.onclick = () => {
        if (save.res.meat < lvCost) { UI.toast(`鮮肉不足 🍖${lvCost}`); return; }
        save.res.meat -= lvCost; save.heroLv[h.id] = curLv + 1; addLifeXp("scholar", 28); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🥋 ${h.name} 特訓升至 Lv.${curLv + 1}！`); openAcademyModal("grow");
      };
      body.querySelectorAll("[data-nid]").forEach(b => {
        b.onclick = () => {
          const node = byId[b.dataset.nid];
          if (picked.has(node.id)) { UI.toast(`✅ 已生效：${node.desc}`); return; }
          const ok = !node.req.length || (node.reqAny ? node.req.some(r => picked.has(r)) : node.req.every(r => picked.has(r)));
          if (!ok) { UI.toast("請先點亮上層前置節點"); return; }
          const c = Math.round(node.cost * disc);
          if (save.res.meat < c) { UI.toast(`鮮肉不足 🍖${c}`); return; }
          save.res.meat -= c; save.talents[h.id] = save.talents[h.id] || []; save.talents[h.id].push(node.id);
          addLifeXp("scholar", 25); AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
          UI.toast(`🌳 點亮【${node.name}】${node.desc}`); openAcademyModal("tree");
        };
      });
      const rs = body.querySelector("#btnResetTal");
      if (rs) rs.onclick = () => {
        let ref = 0; (save.talents[h.id] || []).forEach(id => { if (byId[id]) ref += Math.round(byId[id].cost * disc); });
        save.res.meat += ref; save.talents[h.id] = []; persist(); renderHudAndDocks(true);
        UI.toast(`🔄 已全額退還 🍖${ref}`); openAcademyModal("tree");
      };
    });
  }

  function openHallModal() {
    const sk = getLifeSkillInfo("govern");
    const curT = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    const nxtT = D.LAND_TIERS[(save.landTier || 0) + 1];
    const html = `
      <div class="cardPanel">
        <b>🏯 內政統御：【${sk.title} (Lv.${sk.lv})】</b><br>
        <small style="color:#b6aa92">目前封地規模：<b>${curT.label}</b>（全村建築產量 +${(sk.lv - 1) * 12}%）</small>
      </div>
      <div class="cardPanel">
        ${nxtT ? `<div class="cardRow"><div><b>🌲 拓荒擴建：${nxtT.label}</b><br><small>開放更多建村拼磚格</small></div><button id="btnExpandLand" class="mBtn jade" type="button">拓荒 (🪵${nxtT.costWood})</button></div>`
          : `<b>🎉 已拓荒至終極 32×32（1,024 格）無雙巨城！</b>`}
      </div>
    `;
    UI.openModal("🏯 主公府・封地拓荒", html, (body) => {
      const btn = body.querySelector("#btnExpandLand");
      if (btn && nxtT) btn.onclick = () => {
        if (save.res.wood < nxtT.costWood) { UI.toast(`木材不足 🪵${nxtT.costWood}`); return; }
        save.res.wood -= nxtT.costWood; save.landTier++; addLifeXp("govern", 45); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🌲 封地擴建完成：${nxtT.label}！`); openHallModal();
      };
    });
  }

  function openBbqModal() {
    const sk = getLifeSkillInfo("cook");
    const buffPct = 10 + (sk.lv - 1) * 5;
    const html = `
      <div class="cardPanel">
        <b>🍖 炭火廚藝：【${sk.title} (Lv.${sk.lv})】</b><br>
        <small style="color:#b6aa92">鮮肉產出倍率：${100 + (sk.lv - 1) * 22}%</small>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🍱 烹調出征和牛便當</b><br><small>下次出征全軍攻擊 +${buffPct}%（目前：+${Math.round((save.bentoBuff || 0) * 100)}%）</small></div>
          <button id="btnCookBento" class="mBtn amber" type="button">烹調 (🍖30)</button>
        </div>
      </div>
    `;
    UI.openModal("🍖 鮮肉烤坊・廚藝便當", html, (body) => {
      body.querySelector("#btnCookBento").onclick = () => {
        if (save.res.meat < 30) { UI.toast("鮮肉不足 🍖30"); return; }
        save.res.meat -= 30; save.bentoBuff = buffPct / 100; addLifeXp("cook", 35); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🍱 做好和牛便當！下次出征全軍 +${buffPct}% 攻！`); openBbqModal();
      };
    });
  }

  function openBarracksModal() {
    const sk = getLifeSkillInfo("drill");
    const html = `
      <div class="cardPanel">
        <b>⛺ 軍營教官：【${sk.title} (Lv.${sk.lv})】</b><br>
        <small style="color:#b6aa92">出征犬兵上班時間額外 +${(sk.lv - 1) * 2} 秒（重盾只擋 1 隻，時間到自動沿路下班）</small>
      </div>
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🥁 軍營魔鬼特訓</b><br><small>消耗 🍖20 鮮肉提升帶兵生活技能熟練度</small></div>
          <button id="btnDrillNow" class="mBtn jade" type="button">特訓 (🍖20)</button>
        </div>
      </div>
    `;
    UI.openModal("⛺ 護國兵營・犬兵操練", html, (body) => {
      body.querySelector("#btnDrillNow").onclick = () => {
        if (save.res.meat < 20) { UI.toast("鮮肉不足 🍖20"); return; }
        save.res.meat -= 20; addLifeXp("drill", 40); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("⛺ 全營犬兵操練完畢！熟練 +40"); openBarracksModal();
      };
    });
  }

  function openKennelModal() {
    const html = `
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🐾 戰利品毛球兌換（現有 🐾${Math.floor(save.res.fur)}）</b><br><small>每 4 顆打架掉落的毛球可換 🍖20 鮮肉 ＋ 🔩10 玄鐵</small></div>
          <button id="btnSwapFur" class="mBtn amber" type="button">兌換 (🐾4)</button>
        </div>
      </div>
    `;
    UI.openModal("🏠 豪華狗窩・休養兌換", html, (body) => {
      body.querySelector("#btnSwapFur").onclick = () => {
        if (save.res.fur < 4) { UI.toast("毛球不足 4 顆"); return; }
        save.res.fur -= 4; save.res.meat += 20; save.res.iron += 10; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🐾 兌換成功！獲得 🍖20 🔩10"); openKennelModal();
      };
    });
  }

  // ==================== 設定中心（音量／省電／百科／開發者模式 888） ====================
  function openSettingsModal(tab) {
    tab = tab || "sys";
    const ap = AUD.getPrefs();
    let content = "";

    if (tab === "sys") {
      content = `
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
          <span>🔋 手機省電模式（鎖 30fps / 降解析度）</span>
          <button id="btnTogPower" class="mBtn ${save.powerSaver ? "jade" : ""}" type="button">${save.powerSaver ? "已開啟" : "標準 60fps"}</button>
        </div>
        <div class="setRow">
          <span>💾 獨立存檔 (${D.storageKey})</span>
          <button id="btnResetAll" class="mBtn danger" type="button">重開全新存檔</button>
        </div>
      `;
    } else if (tab === "wiki") {
      content = `
        <div class="glossGrid">
          ${D.ENCYCLOPEDIA.map(e => `<div class="glossCard"><small style="color:#9beeff">${e.cat}</small><h4>${e.name}</h4><div>${e.desc}</div></div>`).join("")}
        </div>
      `;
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
            <b>🔓 開發者模式已啟用（測試專用，正式版隱藏）</b>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
              <button id="devGold" class="mBtn amber" type="button">+💰5000 銅錢</button>
              <button id="devRes" class="mBtn jade" type="button">+全村資源 (🪵500 🍖500 🔩300 🐾40)</button>
              <button id="devMaxLife" class="mBtn purple" type="button">✨ 全生活技能升神匠/宗師</button>
              <button id="devMaxLand" class="mBtn" type="button">🌲 解鎖 32×32 全地圖</button>
              <button id="devEvKakashi" class="mBtn purple" type="button">🍥 測試：卡卡西通靈</button>
              <button id="devEvGroom" class="mBtn" type="button">🚐 測試：寵物美容車</button>
              <button id="devEvBell" class="mBtn" type="button">🔔 測試：神秘門鈴</button>
              <button id="devReplayStory" class="mBtn" type="button">📖 重播本章劇情</button>
              <button id="devLock" class="mBtn danger" type="button">🔒 關閉開發者模式</button>
            </div>
          </div>
        `;
      }
    }

    const html = `
      <div class="subTabs">
        <button class="subTabBtn ${tab === "sys" ? "active" : ""}" data-stab="sys" type="button">🔊 系統音量</button>
        <button class="subTabBtn ${tab === "wiki" ? "active" : ""}" data-stab="wiki" type="button">📖 遊戲百科</button>
        <button class="subTabBtn ${tab === "dev" ? "active" : ""}" data-stab="dev" type="button">🛠️ 開發者</button>
      </div>
      ${content}
    `;
    UI.openModal("⚙️ 系統設定與遊戲百科", html, (body) => {
      body.querySelectorAll("[data-stab]").forEach(b => { b.onclick = () => openSettingsModal(b.dataset.stab); });
      const b1 = body.querySelector("#btnTogBgm");
      if (b1) b1.onclick = () => { AUD.setPrefs({ bgmOn: !ap.bgmOn }); openSettingsModal("sys"); };
      const b2 = body.querySelector("#btnTogSfx");
      if (b2) b2.onclick = () => { AUD.setPrefs({ sfxOn: !ap.sfxOn }); openSettingsModal("sys"); };
      const s1 = body.querySelector("#slBgm");
      if (s1) s1.oninput = () => AUD.setPrefs({ bgmVol: Number(s1.value) / 100 });
      const s2 = body.querySelector("#slSfx");
      if (s2) s2.oninput = () => AUD.setPrefs({ sfxVol: Number(s2.value) / 100 });
      const pw = body.querySelector("#btnTogPower");
      if (pw) pw.onclick = () => { save.powerSaver = !save.powerSaver; persist(); UI.toast(save.powerSaver ? "🔋 已開啟 30fps 省電模式" : "⚡ 切換回標準 60fps"); openSettingsModal("sys"); };
      const rs = body.querySelector("#btnResetAll");
      if (rs) rs.onclick = () => { localStorage.removeItem(D.storageKey); save = freshSave(); playerBoard = makeBoard(); partnerBoard = makeBoard(); persist(); UI.closeModal(); UI.toast("已重置全新存檔"); renderHudAndDocks(true); };

      const uBtn = body.querySelector("#btnDevUnlock");
      if (uBtn) uBtn.onclick = () => {
        if ((body.querySelector("#devPwdIn").value || "").trim() === "888") {
          save.devUnlocked = true; persist(); AUD.playSfx("coin"); UI.toast("🔓 開發者模式已解鎖！"); openSettingsModal("dev");
        } else UI.toast("❌ 密碼錯誤");
      };
      if (save.devUnlocked) {
        const bind = (id, fn) => { const el = body.querySelector(id); if (el) el.onclick = fn; };
        bind("#devGold", () => { playerBoard.gold += 5000; renderHudAndDocks(true); UI.toast("💰+5000 銅錢"); });
        bind("#devRes", () => { save.res.wood += 500; save.res.meat += 500; save.res.iron += 300; save.res.fur += 40; persist(); renderHudAndDocks(true); UI.toast("📦 全村資源已補滿！"); });
        bind("#devMaxLife", () => { Object.keys(D.LIFE_SKILLS).forEach(k => save.lifeXp[k] = 500); persist(); UI.toast("✨ 全生活技能升至最高階神匠／宗師！"); });
        bind("#devMaxLand", () => { save.landTier = D.LAND_TIERS.length - 1; persist(); UI.toast("🌲 已解鎖完整 32×32 封地！"); });
        bind("#devEvKakashi", () => { save.res.wood += 25; pushLog("🍥 [測試] 白髮忍者通靈之術帶走犬將 12 秒，留替身木頭人並送 🪵+25！"); persist(); UI.closeModal(); UI.toast("🍥 卡卡西通靈事件觸發！🪵+25"); });
        bind("#devEvGroom", () => { save.res.meat += 25; pushLog("🚐 [測試] 寵物美容車突襲！柴犬張飛逃竄，灰貴賓關羽洗完香噴噴產量 UP！"); persist(); UI.closeModal(); UI.toast("🚐 寵物美容車事件觸發！🍖+25"); });
        bind("#devEvBell", () => { save.res.iron += 15; pushLog("🔔 [測試] 神秘門鈴響起！全村狂吠嚇跑偷窺黃巾鼠，撿到 🔩+15 玄鐵！"); persist(); UI.closeModal(); UI.toast("🔔 神秘門鈴事件觸發！🔩+15"); });
        bind("#devReplayStory", () => { UI.closeModal(); UI.playStory(activeStage().introStory); });
        bind("#devLock", () => { save.devUnlocked = false; persist(); openSettingsModal("dev"); });
      }
    });
  }

  function renderBuildDrawer() {
    const el = document.getElementById("buildDrawer");
    el.innerHTML = D.buildings.map(def => {
      const ex = save.buildings.find(b => b.id === def.id);
      const cw = ex ? def.wood * ex.lv : def.wood, cm = ex ? def.meat * ex.lv : def.meat;
      return `<button class="bShopCard" data-bid="${def.id}" type="button">
        <b>${def.ico} ${def.name} ${ex ? `Lv.${ex.lv}→${ex.lv + 1}` : `(${def.w}×${def.h})`}</b>
        <small>${def.desc}</small>
        <small style="color:#ffe084">🪵${cw} 🍖${cm}</small>
      </button>`;
    }).join("");
    el.querySelectorAll("[data-bid]").forEach(btn => {
      btn.onclick = () => {
        const def = D.buildings.find(x => x.id === btn.dataset.bid);
        const ex = save.buildings.find(b => b.id === def.id);
        const cw = ex ? def.wood * ex.lv : def.wood, cm = ex ? def.meat * ex.lv : def.meat;
        if (save.res.wood < cw || save.res.meat < cm) { UI.toast("木材或鮮肉不足，出征打一場就能蓋！"); return; }
        save.res.wood -= cw; save.res.meat -= cm; AUD.playSfx("coin");
        if (ex) { ex.lv++; UI.toast(`${def.name} 升至 Lv.${ex.lv}`); }
        else {
          const spots = [[14,17],[18,17],[11,10],[18,10],[14,19]];
          const sp = spots.find(([x,y]) => !save.buildings.some(b => Math.abs(b.x - x) < 2 && Math.abs(b.y - y) < 2)) || [16, 17];
          save.buildings.push({ id: def.id, x: sp[0], y: sp[1], lv: 1, pending: 0 });
          UI.toast(`蓋好 ${def.name}！點擊它即可開始【${def.actionLabel}】`);
        }
        persist(); renderBuildDrawer(); renderHudAndDocks(true);
      };
    });
  }

  // ==================== 事件綁定 + 背景自動省電 ====================
  document.addEventListener("visibilitychange", () => {
    tabHidden = document.hidden;
    if (tabHidden) AUD.pauseAll();
    else { lastTs = performance.now(); AUD.resumeAll(); }
  });

  document.getElementById("btnTitleSolo").onclick = () => enterView("march", "solo", true);
  document.getElementById("btnTitleCoop").onclick = () => enterView("march", "coop", false);
  document.getElementById("btnTitlePvp").onclick = () => enterView("march", "pvp", false);
  document.getElementById("btnTitleVillage").onclick = () => enterView("village");
  document.getElementById("btnTitleSettings").onclick = () => openSettingsModal("sys");
  document.getElementById("btnOpenSettings").onclick = () => openSettingsModal("sys");
  document.getElementById("btnBackTitle").onclick = () => enterView("title");
  document.getElementById("btnGoMarch").onclick = () => enterView("march", null, true);
  document.getElementById("btnGoVillage").onclick = () => enterView("village");
  document.getElementById("btnCloseModal").onclick = UI.closeModal;
  document.getElementById("modalOverlay").onclick = (e) => { if (e.target.id === "modalOverlay") UI.closeModal(); };

  document.getElementById("btnSpeed").onclick = () => {
    speedMul = speedMul === 1 ? 2 : 1;
    document.getElementById("btnSpeed").textContent = speedMul + "x";
  };

  document.getElementById("marchCanvas").addEventListener("click", (ev) => {
    if (!lastLayout) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    const c = Math.floor((mx - lastLayout.ox) / lastLayout.cell);
    const r = Math.floor((my - lastLayout.oy) / lastLayout.cell);
    const st = activeStage();
    if (c < 0 || c >= st.cols || r < 0 || r >= st.rows) { selCell = null; UI.hidePopover(); return; }
    if (st.path.some(([pc, pr]) => pc === c && pr === r)) { selCell = null; UI.hidePopover(); UI.toast("路面格給下班犬兵與敵軍走，請點隆起高台！"); return; }
    selCell = { c, r };
    openCellPopover(c, r, mx, my);
  });

  document.getElementById("btnQuickSummon").onclick = quickRandomSummon;
  document.getElementById("btnStageNext").onclick = () => {
    save.stageIdx = (save.stageIdx + 1) % D.stages.length;
    playerBoard = makeBoard(); UI.hidePopover(); selCell = null;
    const st = activeStage();
    renderHudAndDocks(true);
    if (st.introStory) UI.playStory(st.introStory, () => UI.toast(`進入【${st.name}】！`));
  };
  document.getElementById("btnWaveStart").onclick = () => {
    const st = activeStage();
    if (playerBoard.running) return;
    playerBoard.wave++; playerBoard.spawnLeft = st.waves[(playerBoard.wave - 1) % st.waves.length];
    playerBoard.spawnTimer = 0.2; playerBoard.running = true;
    if (battleMode !== "solo") { partnerBoard.wave = playerBoard.wave; partnerBoard.spawnLeft = playerBoard.spawnLeft; partnerBoard.spawnTimer = 0.3; partnerBoard.running = true; }
    UI.hidePopover(); selCell = null; renderHudAndDocks(true);
  };
  document.getElementById("btnPvpSend").onclick = () => {
    if (playerBoard.gold < 60) { UI.toast("銅錢不足 💰60"); return; }
    playerBoard.gold -= 60;
    partnerBoard.enemies.push({ id: Math.random(), pathIdx: 0, hp: 280, maxHp: 280, ghostHp: 280, shield: 120, maxShield: 120, speed: 1.05, isBoss: false, isPvpSent: true, hitFlash: 0, hitShake: 0, stun: 0 });
    UI.toast("👹 送出 1 隻魔化干擾怪到對手盤！"); renderHudAndDocks(true);
  };
  document.getElementById("btnEmotePing").onclick = () => UI.toast(battleMode === "pvp" ? "📣 嘲諷：「放馬過來！」" : "📣 訊號：「穩住一起收頭！」");

  // 犬村互動（直接點擊地圖建築開啟對應養成／打鐵／天賦視窗！）
  VIL.bindInteractions(document.getElementById("villageCanvas"), (gx, gy) => {
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def && gx >= b.x && gx < b.x + def.w && gy >= b.y && gy < b.y + def.h) {
        openBuildingWorkshop(b.id);
        return;
      }
    }
  });
  document.getElementById("btnToggleBuild").onclick = () => {
    const dr = document.getElementById("buildDrawer");
    dr.classList.toggle("hidden");
    if (!dr.classList.contains("hidden")) renderBuildDrawer();
  };
  document.getElementById("btnClaimAll").onclick = () => {
    let tot = 0;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      const amt = Math.floor(b.pending);
      if (amt > 0) { save.res[def.resKey] = (save.res[def.resKey] || 0) + amt; b.pending -= amt; tot += amt; }
    }
    persist(); renderHudAndDocks(true); UI.toast(tot ? `🧺 收成 ${tot} 份封地資源！` : "資源還在累積中");
  };
  document.getElementById("btnSkipDay").onclick = () => { save.daySec += 95; renderHudAndDocks(true); };
  document.getElementById("btnZoomVillage").onclick = () => UI.toast(`🔍 犬村縮放 ${Math.round(VIL.cycleZoom() * 100)}%`);
  document.getElementById("vfLogPill").onclick = () => {
    UI.openModal("📜 犬村動態與建築捷徑", `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
        <button class="mBtn amber" id="qForge" type="button">⚒️ 鍛造坊打鐵</button>
        <button class="mBtn jade" id="qAcad" type="button">🔭 演武院養將／天賦</button>
        <button class="mBtn" id="qHall" type="button">🏯 主公府拓荒</button>
        <button class="mBtn" id="qBbq" type="button">🍖 烤坊便當</button>
      </div>
      ${save.villageLogs.map(x => `<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08)">• ${x}</div>`).join("")}
    `, (body) => {
      body.querySelector("#qForge").onclick = () => openForgeModal();
      body.querySelector("#qAcad").onclick = () => openAcademyModal("grow");
      body.querySelector("#qHall").onclick = () => openHallModal();
      body.querySelector("#qBbq").onclick = () => openBbqModal();
    });
  };

  // ==================== 省電主迴圈（背景自動暫停 + 30fps省電限頻） ====================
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
      VIL.render(document.getElementById("villageCanvas"), save, timeSec, save.powerSaver);
      renderHudAndDocks(false);
    }
  }

  UI.startTitleParticles(() => tabHidden);
  renderHudAndDocks(true);
  requestAnimationFrame(loop);
})();
