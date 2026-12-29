(function () {
  const D = window.SHIN_DATA;
  const AUD = window.SHIN_AUDIO;
  const GFX = window.SHIN_BOARD_GFX;
  const VIL = window.SHIN_VILLAGE;
  const UI = window.SHIN_UI;
  const AT = window.SHIN_AUTOTEST;
  const NET = window.SHIN_NET;
  const CLOUD = window.SHIN_CLOUD;

  function makeBoard(stageForDrums) {
    const stUse = stageForDrums || (D.stages && D.stages[0]);
    const drums = (D.rollRandomDrums && stUse) ? D.rollRandomDrums(stUse) : [];
    return {
      hp: 20, gold: 210, wave: 0, running: false, spawnLeft: 0, spawnTimer: 0,
      autoNextTimer: 0, curWaveDef: null, lastLeakElem: null, lastLeakWave: 0,
      drumTiles: drums,
      units: [], enemies: [], vfx: [], fxTexts: [],
      oilPuddles: [], deliveries: [],
      comboLinks: [], activeCombos: [], activeBonds: [], bondedUids: new Set(),
      unitComboMap: new Map(), unitBondMap: new Map(),
      elemDmgStats: { fire: { weak: 0, leaks: 0 }, ice: { weak: 0, leaks: 0 }, wind: { weak: 0, leaks: 0 }, earth: { weak: 0, leaks: 0 }, thunder: { weak: 0, leaks: 0 } },
      activeBentoElem: null, activeBentoPct: 0, bentoDelivered: false,
      claimedMilestones: {},
      runLoot: { wood: 0, meat: 0, iron: 0, mythicCores: 0, blueprints: [] }
    };
  }

  function starterBlueprints() {
    return D.EQUIP_TEMPLATES.filter(t => t.starter).map(t => t.id);
  }

  function freshSave() {
    return {
      playerName: "",
      cbtAck: false,
      faction: "shu",
      diffId: "novice",
      bpPity: 0,
      redeemedGifts: [],
      lastAdminCmdId: 0,
      cloudPin: "",
      squads: { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] },
      res: { wood: 95, meat: 90, iron: 45, fur: 4, snacks: 8, medals: 0, forgeTickets: 1, mythicCores: 0 },
      stageIdx: 0,
      clearedStages: {},
      landTier: 0,
      powerSaver: false,
      autoWave: false,
      seenStories: {},
      bentoPendingPct: 0, // 在鮮肉烤坊預訂「動態剋屬便當」的強度（戰鬥中自動偵測最弱屬性並派柴犬外送員飆車送來！）
      blueprints: starterBlueprints(),
      heroLv: Object.fromEntries(D.heroes.map(h => [h.id, 1])),
      equipped: Object.fromEntries(D.heroes.map(h => [h.id, { weapon: null, armor: null, mount: null, trinket: null }])),
      bag: [
        { uid: "eq_init_1", tplId: "wpn_wood_stick", name: "啃一半木棍", slot: "weapon", ico: "🪵", rarity: "common", star: 1, fixed: { atk: 1 }, random: [{ key: "crit", val: 0.05 }] },
        { uid: "eq_init_2", tplId: "trk_chicken", name: "尖叫橡膠雞", slot: "trinket", ico: "🐔", rarity: "common", star: 1, fixed: { crit: 0.06 }, random: [{ key: "atk", val: 1 }] }
      ],
      lifeXp: { smith: 0, scholar: 0, cook: 0, drill: 0, govern: 0 },
      // 初始犬村精簡起步：僅帶「主公府」與「鮮肉烤坊」，其餘工坊、宿舍、溫泉、市集、馬路與樹林都由主公親手蓋成模擬城市！
      buildings: [
        { uid: "b_hall", id: "hall", x: 14, y: 12, lv: 1, pending: 4, workerId: "liubei",   workerState: "working", slackGrace: 90, slackReason: "" },
        { uid: "b_bbq",  id: "bbq",  x: 11, y: 16, lv: 1, pending: 6, workerId: "zhangfei", workerState: "working", slackGrace: 90, slackReason: "" }
      ],
      villageTiles: { "15,15": "path", "15,16": "path", "15,17": "path", "14,16": "path", "16,16": "path" },
      villageProps: { "12,12": "peach", "18,12": "pine", "14,15": "lantern", "16,15": "lantern" },
      dogsVillage: ["guanyu","zhangfei","zhaoyun","machao","huangzhong","zhuge","liubei","caocao","simayi","zhouyu","sunquan","lubu"].map((hid, i) => ({
        heroId: hid, x: 10.8 + (i % 6) * 1.75, y: 15.2 + Math.floor(i / 6) * 1.8, vx: (i % 2 ? 0.55 : -0.55),
        fightTimer: 0, demonAfterglow: 0
      })),
      villageLogs: ["歡迎來到《真•犬國無雙》v0.4.8！神話無雙昇華、煉獄魔王狂暴與三國平衡重調上線！"],
      daySec: 70,
      talents: {}
    };
  }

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
        if (!Array.isArray(merged.blueprints) || !merged.blueprints.length) merged.blueprints = starterBlueprints();
        else starterBlueprints().forEach(id => { if (!merged.blueprints.includes(id)) merged.blueprints.push(id); });
        if (!merged.res.medals) merged.res.medals = 0;
        if (merged.res.forgeTickets == null) merged.res.forgeTickets = 1;
        if (merged.res.mythicCores == null) merged.res.mythicCores = 0;
        if (merged.bentoPendingPct == null) merged.bentoPendingPct = 0;
        if (!merged.faction || !D.FACTIONS[merged.faction]) merged.faction = "shu";
        if (!merged.diffId) merged.diffId = "novice";
        if (merged.bpPity == null) merged.bpPity = 0;
        if (!Array.isArray(merged.redeemedGifts)) merged.redeemedGifts = [];
        if (!merged.lastAdminCmdId) merged.lastAdminCmdId = 0;
        if (merged.cloudPin == null) merged.cloudPin = "";
        if (merged.res.snacks == null) merged.res.snacks = 8;
        if (!merged.villageTiles || typeof merged.villageTiles !== "object") merged.villageTiles = { "15,15": "path", "15,16": "path", "15,17": "path", "14,16": "path", "16,16": "path" };
        if (!merged.villageProps || typeof merged.villageProps !== "object") merged.villageProps = { "12,12": "peach", "18,12": "pine", "14,15": "lantern", "16,15": "lantern" };
        const defWorkers = { hall: "liubei", bbq: "zhangfei", forge: "guanyu", academy: "zhuge", barracks: "zhaoyun", kennel: "huatuo", dorm: "lubu", onsen: "zhouyu", market: "sunquan" };
        merged.buildings.forEach((b, idx) => {
          if (!b.uid) b.uid = "b_" + b.id + "_" + idx;
          if (b.workerId === undefined && defWorkers[b.id]) b.workerId = defWorkers[b.id];
          if (!b.workerState) b.workerState = "working";
          if (b.slackGrace == null) b.slackGrace = 60;
        });
        if (!merged.squads) merged.squads = { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] };
        ['shu','wei','wu'].forEach(f => { if (!Array.isArray(merged.squads[f]) || !merged.squads[f].length) merged.squads[f] = [...D.DEFAULT_SQUADS[f]]; else if (merged.squads[f].length > 8) merged.squads[f] = merged.squads[f].slice(0, 8); });
        const hadStaleDev = Object.prototype.hasOwnProperty.call(parsed, "devUnlocked");
        delete merged.devUnlocked;
        merged.buildings.forEach((b, idx) => { if (!b.uid) b.uid = "b_" + b.id + "_" + idx; });
        if (hadStaleDev) { try { localStorage.setItem(D.storageKey, JSON.stringify(merged)); } catch (e) {} }
        return merged;
      }
    } catch (e) {}
    return freshSave();
  }
  function persist() { try { delete save.devUnlocked; localStorage.setItem(D.storageKey, JSON.stringify(save)); } catch (e) {} }
  function pushLog(msg) {
    save.villageLogs.unshift(msg);
    save.villageLogs = save.villageLogs.slice(0, 28);
    const el = document.getElementById("vfLogPill");
    if (el) el.textContent = msg;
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

  function hasBarracks() { return save.buildings.some(b => b.id === "barracks"); }
  function isDrumTile(board, c, r) {
    return !!(board && board.drumTiles && board.drumTiles.includes(`${c},${r}`));
  }
  function isNearDrum(board, c, r) {
    if (!board || !board.drumTiles || !board.drumTiles.length || isDrumTile(board, c, r)) return false;
    return board.drumTiles.some(k => {
      const [dc, dr] = k.split(",").map(Number);
      return Math.abs(c - dc) <= 1 && Math.abs(r - dr) <= 1;
    });
  }
  const ROLE_SORT_ORDER = { "群攻": 1, "破甲": 2, "碎盾": 3, "對空": 4, "控場": 5, "法師": 6, "輔助": 7 };
  function sortHeroesByRole(arr) {
    return [...arr].sort((a, b) => {
      const ra = ROLE_SORT_ORDER[a.role] || 99;
      const rb = ROLE_SORT_ORDER[b.role] || 99;
      if (ra !== rb) return ra - rb;
      return (a.cost || 0) - (b.cost || 0);
    });
  }
  function maxSquadPick() { return 8; }
  function maxDeployCap() {
    const hall = save.buildings.find(b => b.id === "hall");
    return (hall && (hall.lv || 1) >= 3) ? 15 : 12;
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

  // ==================== 裝備與武將數值計算 ====================
  function getEquipStats(item) {
    const out = { atk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    if (!item) return out;
    const starMul = (1 + ((item.star || 1) - 1) * 0.16) * (item.rarity === "mythic" ? 1.30 : 1.0);
    for (const [k, v] of Object.entries(item.fixed || {})) {
      out[k] = (out[k] || 0) + (k === "atk" || k === "solLife" ? Math.round(v * starMul) : v * starMul);
    }
    for (const r of (item.random || [])) out[r.key] = (out[r.key] || 0) + r.val;
    return out;
  }
  function formatEquipStatsLine(item) {
    const st = getEquipStats(item), parts = [];
    if (st.atk) parts.push(`攻+${st.atk}`);
    if (st.atkPct) parts.push(`攻幅+${Math.round(st.atkPct * 100)}%`);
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
  function scoreEquipForHero(item, hero) {
    if (!item || !hero) return 0;
    const st = getEquipStats(item), tpl = D.EQUIP_TEMPLATES.find(t => t.id === item.tplId);
    let score = st.atk * 10 + st.atkPct * 95 + st.spd * 65 + st.crit * 75 + st.critDmg * 35 + st.elemBonus * 45 + st.shieldBonus * 25 + st.bossBonus * 25 + st.solLife * 3;
    if (item.rarity === "mythic") score += 35;
    if (hero.role === "碎盾") score += st.shieldBonus * 80 + st.spd * 30;
    if (hero.role === "破甲") score += st.bossBonus * 80 + st.atk * 5 + st.crit * 30;
    if (hero.role === "群攻") score += st.atk * 6 + st.elemBonus * 35;
    if (hero.role === "法師") score += st.elemBonus * 75 + st.crit * 25;
    if (hero.role === "輔助") score += st.solLife * 14 + st.spd * 25 + st.crit * 20;
    if (tpl && tpl.prefRoles && tpl.prefRoles.includes(hero.role)) score += 18;
    if (tpl && tpl.prefElem && tpl.prefElem === hero.elem) score += 22;
    return Math.round(score);
  }
  function getTalentStats(heroId) {
    const h = D.heroes.find(x => x.id === heroId);
    const picked = new Set(save.talents[heroId] || []);
    const out = { flatAtk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, targets: 0, solLife: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, demonDmg: 0, auraPct: 0, auraCrit: 0, solCdPct: 0, solSpd: 0, buffDur: 0 };
    if (!h) return out;
    for (const n of h.tree) {
      if (!picked.has(n.id) || !n.fx) continue;
      for (const [k, v] of Object.entries(n.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }
  function getHeroFullStats(heroId, inBattleLv) {
    const h = D.heroes.find(x => x.id === heroId);
    const metaLv = save.heroLv[heroId] || 1;
    const ts = getTalentStats(heroId);
    const eqRec = save.equipped[heroId] || {};
    const eqSum = { atk: 0, atkPct: 0, spd: 0, crit: 0, critDmg: 0, elemBonus: 0, shieldBonus: 0, bossBonus: 0, solLife: 0 };
    for (const slot of Object.keys(D.EQUIP_SLOTS)) {
      const uid = eqRec[slot];
      const it = uid ? save.bag.find(x => x.uid === uid) : null;
      if (!it) continue;
      const st = getEquipStats(it);
      for (const k of Object.keys(eqSum)) eqSum[k] += st[k];
    }
    // 平衡化乘法成長：局內升等每級提供顯著倍率(普通+17%/鬼神+20%)，同步放大局外與裝備攻擊且避免二次膨脹
    const bLv = inBattleLv || 1;
    const baseFlat = h.atk + Math.floor((metaLv - 1) * 0.4) + ts.flatAtk + eqSum.atk;
    const metaMul = 1 + Math.min(0.45, (metaLv - 1) * 0.045);
    const battleLvMul = 1 + (bLv - 1) * (h.isBossHero ? 0.20 : 0.17);
    const atkPctMul = 1 + eqSum.atkPct + (ts.atkPct || 0);
    const totalAtk = h.isSupport ? 0 : Math.max(1, Math.round(baseFlat * metaMul * battleLvMul * atkPctMul));
    const totalSpdPct = ts.spd + eqSum.spd + (bLv - 1) * 0.04;
    const realCd = Math.max(0.30, h.cd / (1 + totalSpdPct));

    // 輔助武將專屬加成：局外培養、4槽神裝與專屬天賦全部轉化為全隊光環與後勤效能！
    const supBaseAura = 0.12 + (bLv - 1) * 0.04;
    const supMetaAura = Math.min(0.12, (metaLv - 1) * 0.01);
    const supEqAura = Math.min(0.16, eqSum.atk * 0.008 + eqSum.atkPct * 0.25 + eqSum.elemBonus * 0.12);
    const supAura = h.isSupport ? Math.min(0.55, supBaseAura + supMetaAura + supEqAura + (ts.auraPct || 0)) : 0;
    const supAuraCrit = h.isSupport ? Math.min(0.20, (ts.auraCrit || 0) + eqSum.crit * 0.25) : 0;
    const supSolCd = h.isSupport ? Math.max(14, Math.round(36 / (1 + (ts.solCdPct || 0) + eqSum.spd * 0.55 + eqSum.solLife * 0.03))) : 36;
    const supSolSpd = h.isSupport ? Number((2.15 * (1 + (ts.solSpd || 0))).toFixed(2)) : 2.15;
    const supBuffDur = h.isSupport ? Number((6.0 + (ts.buffDur || 0) + eqSum.solLife * 0.25).toFixed(1)) : 6.0;

    return {
      metaLv, baseAtk: h.atk + Math.floor((metaLv - 1) * 0.4), eqAtk: eqSum.atk, talAtk: ts.flatAtk,
      totalAtk, realCd, spdPct: totalSpdPct,
      crit: Math.min(0.88, (h.crit || 0) + ts.crit + eqSum.crit),
      critDmg: (h.critDmg || 1.6) + (ts.critDmg || 0) + eqSum.critDmg,
      elemBonus: ts.elemBonus + eqSum.elemBonus,
      shieldBonus: (ts.shieldBonus || 0) + eqSum.shieldBonus,
      bossBonus: (ts.bossBonus || 0) + eqSum.bossBonus,
      solLife: ts.solLife + eqSum.solLife,
      demonDmg: ts.demonDmg,
      targets: (h.targets || 1) + ts.targets,
      supAura, supAuraCrit, supSolCd, supSolSpd, supBuffDur
    };
  }
  function rangeBadgeText(h) {
    if (h.isSupport) return "👑全";
    return (h.dmgType === "magic" ? "🔮" : "⚔️") + (h.rangeTier || 1);
  }

  // ==================== 即時計算「相鄰元素合成」＋「不限形狀群體羈絆」＋「五行共鳴」 ====================
  function recomputeBoardSynergies(board) {
    const links = [];
    const comboMap = new Map();
    const bondMap = new Map();
    const bondedUids = new Set();
    const activeCombos = [];
    const activeBonds = [];

    board.units.forEach(u => {
      comboMap.set(u.uid, []);
      bondMap.set(u.uid, { dmg: 0, spd: 0, crit: 0, mpen: 0, goldBonus: 0, rageAdd: 0, names: [] });
    });

    // 1. 相鄰不同元素合成（上下左右相鄰距離 == 1）
    const seenComboIds = new Set();
    for (let i = 0; i < board.units.length; i++) {
      for (let j = i + 1; j < board.units.length; j++) {
        const a = board.units[i], b = board.units[j];
        if (Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1) {
          const ha = D.heroes.find(x => x.id === a.heroId), hb = D.heroes.find(x => x.id === b.heroId);
          if (!ha || !hb) continue;
          const cb = D.getElemCombo(ha.elem, hb.elem);
          if (cb) {
            links.push({ c1: a.c, r1: a.r, c2: b.c, r2: b.r, cA: D.ELEMENTS[ha.elem].color, cB: D.ELEMENTS[hb.elem].color, combo: cb });
            comboMap.get(a.uid).push(cb);
            comboMap.get(b.uid).push(cb);
            if (!seenComboIds.has(cb.id)) { seenComboIds.add(cb.id); activeCombos.push(cb); }
          }
        }
      }
    }

    // 2. 附近群體羈絆（不限形狀，只要成員在 2 格內相連成群即觸發！）
    for (const bond of D.GROUP_BONDS) {
      const mems = board.units.filter(u => bond.members.includes(u.heroId));
      if (mems.length < 2) continue;
      const visited = new Set();
      let bestClusterTier = null;
      for (const m of mems) {
        if (visited.has(m.uid)) continue;
        const cluster = [], q = [m];
        visited.add(m.uid);
        while (q.length) {
          const cur = q.shift(); cluster.push(cur);
          for (const other of mems) {
            if (!visited.has(other.uid) && Math.hypot(cur.c - other.c, cur.r - other.r) <= 2.3) {
              visited.add(other.uid); q.push(other);
            }
          }
        }
        const uniq = new Set(cluster.map(x => x.heroId)).size;
        let tier = null;
        for (const t of bond.tiers) if (uniq >= t.need) tier = t;
        if (tier) {
          if (!bestClusterTier || tier.need > bestClusterTier.need) bestClusterTier = tier;
          for (const u of cluster) {
            bondedUids.add(u.uid);
            const bm = bondMap.get(u.uid);
            bm.dmg += tier.dmg || 0; bm.spd += tier.spd || 0; bm.crit += tier.crit || 0;
            bm.mpen += tier.mpen || 0; bm.goldBonus += tier.goldBonus || 0; bm.rageAdd += tier.rageAdd || 0;
            if (!bm.names.includes(`${bond.ico}${tier.label}`)) bm.names.push(`${bond.ico}${tier.label}`);
          }
        }
      }
      if (bestClusterTier) activeBonds.push({ ico: bond.ico, label: bestClusterTier.label, css: bond.css, goldBonus: bestClusterTier.goldBonus || 0 });
    }

    board.comboLinks = links;
    board.activeCombos = activeCombos;
    board.activeBonds = activeBonds;
    board.bondedUids = bondedUids;
    board.unitComboMap = comboMap;
    board.unitBondMap = bondMap;
  }

  // ==================== 動態判斷「本場對哪個屬性最差」並派柴犬外送員飆車送剋屬便當！ ====================
  function detectWeakestElement(board) {
    // 1. 優先看本場漏怪最多或受阻（被剋）最多的敵軍屬性
    let worstElem = null, worstScore = -1;
    for (const el of D.ELEM_CYCLE) {
      const rec = board.elemDmgStats[el] || { weak: 0, leaks: 0 };
      const sc = rec.leaks * 100 + rec.weak;
      if (sc > worstScore && sc > 0) { worstScore = sc; worstElem = el; }
    }
    if (worstElem) return worstElem;
    // 2. 若都沒漏怪，分析我方場上最缺乏「能剋制它的武將」的敵軍屬性
    const myElems = new Set(board.units.filter(u => !u.isSupport).map(u => {
      const h = D.heroes.find(x => x.id === u.heroId); return h ? h.elem : null;
    }).filter(Boolean));
    for (const el of D.ELEM_CYCLE) {
      const counter = Object.values(D.ELEMENTS).find(x => x.beats === el);
      if (counter && !myElems.has(counter.id)) return el;
    }
    return (board.curWaveDef && board.curWaveDef.elem) || "ice";
  }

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
    document.getElementById("btnVilHome").classList.toggle("hidden", screen !== "village");
    document.getElementById("btnVilBattle").classList.toggle("hidden", screen !== "village");
    document.getElementById("btnAutoWave").classList.toggle("hidden", screen !== "march");
    document.getElementById("btnSpeed").classList.toggle("hidden", screen !== "march");

    clearSelection();
    lastHudSig = ""; lastElemSig = ""; lastBondSig = "";
    renderHudAndDocks(true);

    if (screen === "march") {
      AUD.playBgm("battle");
      const st = activeStage();
      if (triggerStory && st.introStory && !save.seenStories[st.id + "_intro"]) {
        UI.playStory(st.introStory, () => {
          save.seenStories[st.id + "_intro"] = true; persist();
          UI.toast("⚔️ 點任意高台招將！相鄰異屬可合成新元素");
        });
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

      <div class="secStepHead">
        <span class="secStepTitle">🚩 第一步：選擇本場出戰國家（鎖定本國10將＋4客卿，絕不全開！）</span>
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

      <div class="secStepHead" style="margin-top:10px">
        <span class="secStepTitle">🔥 第二步：選擇戰役難度</span>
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
        <span class="secStepTitle">🗺️ 第三步：選擇戰役關卡（逐章通關解鎖）</span>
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
              <span>${bossName} (Boss)</span>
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
          <div class="stageTitleLine"><b>🎲 隨機演武秘境（多地貌×隨機地形格）</b></div>
          <div class="stageMetaLine" style="color:#e5d8f7">隨機抽 6 種水墨地板＋前線草叢／泥濘／隨機戰鼓，玩膩固定章節隨時開局！</div>
          <div class="stageGoWrap">
            <button id="btnGoRandomStage" class="btnDragonGo purple" type="button"><span class="dgDiamond">◆</span><span>🎲 開啟隨機秘境 ▶</span><span class="dgDiamond">◆</span></button>
          </div>
        </div>
      </div>
    `;
    UI.openModal("⚔️ 選國・選難度・選擇出征關卡", html, (body) => {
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
          playerBoard = makeBoard(activeStage());
          persist(); UI.closeModal();
          enterView("march", "solo", true);
        });
      });

      const rndBtn = body.querySelector("#btnGoRandomStage");
      if (rndBtn) UI.onTap(rndBtn, () => {
        customRandomStage = D.generateRandomStage(Math.floor(1000 + Math.random() * 8999));
        playerBoard = makeBoard(activeStage());
        UI.closeModal();
        UI.toast(`🎲 已生成【${customRandomStage.name}】！`);
        enterView("march", "solo", false);
      });
    }, false, !!preserveScroll);
  }

  // ==================== 頂部狀態、元素相剋環、即時點亮、底部不擋怪控制列 ====================
  function renderElemStrip(st) {
    const curW = Math.max(1, playerBoard.wave || 1);
    const curDef = st.waves[Math.min(st.waves.length - 1, curW - 1)];
    const nxtDef = st.waves[Math.min(st.waves.length - 1, curW)];
    const sig = `${curDef.elem}|${curDef.defTag}|${nxtDef ? nxtDef.elem : ""}|${playerBoard.wave}|${playerBoard.running}|${playerBoard.activeBentoElem}|${save.bentoPendingPct}`;
    if (sig === lastElemSig) return;
    lastElemSig = sig;

    const cycEl = document.getElementById("elemCycleWrap");
    cycEl.innerHTML = D.ELEM_CYCLE.map((eid, idx) => {
      const e = D.ELEMENTS[eid];
      const isCounter = e.beats === curDef.elem;
      return `<span class="ecNode el-${eid} ${isCounter ? "hl" : ""}">${e.ico}</span>${idx < D.ELEM_CYCLE.length - 1 ? `<span class="ecArr">▶</span>` : ""}`;
    }).join("");

    const defHint = curDef.defTag ? `<span style="color:#ffd078;font-size:9.5px">${curDef.defTag}</span>` : "";
    const bentoPill2 = (playerBoard.activeBentoElem && playerBoard.activeBentoPct > 0)
      ? `<span style="color:#86ffbd;font-size:10px;font-weight:900">🍱剋${D.ELEMENTS[playerBoard.activeBentoElem].ico}+${Math.round(playerBoard.activeBentoPct * 100)}%</span>`
      : (save.bentoPendingPct > 0 ? `<span style="color:#ffe078;font-size:10px;font-weight:900">🛵便當</span>` : "");
    const wb = document.getElementById("waveElemBadge");
    wb.innerHTML = `${bentoPill2}` + `<span>本</span>${D.elemBadgeHtml(curDef.elem)}${defHint}${nxtDef && curW < 20 ? `<span style="opacity:0.65">下</span>${D.elemBadgeHtml(nxtDef.elem)}` : ""}`;
  }

  function refreshLiveAffordance() {
    const pop = document.getElementById("gridPopover");
    if (pop && !pop.classList.contains("hidden")) {
      pop.querySelectorAll("[data-cost]").forEach(btn => {
        const ok = playerBoard.gold >= Number(btn.dataset.cost);
        btn.classList.toggle("poor", !ok);
        btn.classList.toggle("canAfford", ok);
      });
    }
    const uBar = document.getElementById("unitDockBar");
    if (uBar && !uBar.classList.contains("hidden")) {
      uBar.querySelectorAll("[data-cost]").forEach(btn => {
        const ok = playerBoard.gold >= Number(btn.dataset.cost);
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
    const distinctElems = new Set(playerBoard.units.filter(u => !u.isSupport && D.heroes.find(x => x.id === u.heroId).elem !== "light").map(u => D.heroes.find(x => x.id === u.heroId).elem)).size;
    const hudSig = screen === "march"
      ? `M|${st.id}|${playerBoard.wave}|${partnerBoard.wave}|${playerBoard.units.length}|${playerBoard.hp}|${partnerBoard.hp}|${Math.floor(playerBoard.gold)}|${playerBoard.running}|${playerBoard.enemies.length + playerBoard.spawnLeft}|${save.autoWave}|${playerBoard.activeBentoElem}|${save.bentoPendingPct}|${partnerBoard.hp}|${distinctElems}`
      : `V|${ph.label}|${Math.floor(save.res.wood)}|${Math.floor(save.res.meat)}|${Math.floor(save.res.iron)}|${Math.floor(save.res.snacks || 0)}|${save.buildings.length}|${Object.keys(save.villageProps || {}).length}`;

    if (force || hudSig !== lastHudSig) {
      lastHudSig = hudSig;
      const topInfo = document.getElementById("topLeftInfo");
      if (screen === "march") {
        topInfo.innerHTML = `
          <span class="statPill">W${playerBoard.wave}/20</span>
          <span class="statPill">👥${playerBoard.units.length}/${maxDeployCap()}</span>
          <span class="statPill hp">❤️${playerBoard.hp}</span>
          <span class="statPill gold">💰${Math.floor(playerBoard.gold)}</span>
        `;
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
        renderElemStrip(st);
      } else {
        const pros = computeVillageProsperity();
        topInfo.innerHTML = `
          <span class="statPill buff">🏙️${pros.tier.name}(${pros.score})</span>
          <span class="statPill">🪵${Math.floor(save.res.wood)}</span>
          <span class="statPill">🍖${Math.floor(save.res.meat)}</span>
          <span class="statPill">🔩${Math.floor(save.res.iron)}</span>
          <button id="btnSnackHelpPill" class="statPill gold snackPillBtn" type="button" title="點擊查看零食取得方式">🦴${Math.floor(save.res.snacks || 0)} ❔</button>
        `;
      }
      refreshLiveAffordance();
    }

    // 底部羈絆與合成即時條
    const bSig = `${distinctElems}|${playerBoard.activeCombos.map(c => c.id).join(",")}|${playerBoard.activeBonds.map(b => b.label).join(",")}`;
    if (force || bSig !== lastBondSig) {
      lastBondSig = bSig;
      const strip = document.getElementById("bondLiveStrip");
      const chips = [];
      if (distinctElems >= 5) chips.push(`<span class="bondChip tiger">🌈五行齊聚+20%</span>`);
      else if (distinctElems >= 3) chips.push(`<span class="bondChip">🌈三行共鳴+10%</span>`);
      playerBoard.activeBonds.forEach(b => chips.push(`<span class="bondChip ${b.css}">${b.ico}${b.label}</span>`));
      playerBoard.activeCombos.forEach(c => chips.push(`<span class="bondChip combo">${c.ico}${c.name}</span>`));
      strip.innerHTML = chips.length ? chips.join("") : `<span class="bondHint">點空高台招將（主公也在高台・相鄰異屬合成新元素！）</span>`;
    }

    // 若底部正在顯示某隻已上陣武將的操作卡，即時刷新魔氣百分比與倒數
    if (selUnitUid && screen === "march") {
      const u = playerBoard.units.find(x => x.uid === selUnitUid);
      if (u) updateSelectedUnitRageBtn(u);
    }
  }

  function clearSelection() {
    selCell = null; selUnitUid = null;
    UI.hidePopover();
    document.getElementById("unitDockBar").classList.add("hidden");
    document.getElementById("marchNormalDock").classList.remove("hidden");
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

  // 點已上陣武將：停靠在底部外框（100% 不遮擋棋盤、攻擊範圍與怪物！）
  function openUnitDockBar(existing) {
    UI.hidePopover();
    selUnitUid = existing.uid;
    const h = D.heroes.find(x => x.id === existing.heroId);
    const st = getHeroFullStats(h.id, existing.lv);
    const upCost = Math.round((45 + existing.lv * 35) * (h.upCostMul || 1));
    const ok = playerBoard.gold >= upCost;
    const cbs = (playerBoard.unitComboMap && playerBoard.unitComboMap.get(existing.uid)) || [];
    const bm = (playerBoard.unitBondMap && playerBoard.unitBondMap.get(existing.uid)) || { names: [] };
    const supUnits = playerBoard.units.filter(x => x.isSupport);
    const supPct = Math.round((playerBoard.supAuraPct != null ? playerBoard.supAuraPct : supUnits.reduce((acc, s) => acc + getHeroFullStats(s.heroId, s.lv).supAura, 0)) * 100);
    const supNames = [...new Set(supUnits.map(s => (D.heroes.find(x => x.id === s.heroId) || {}).name || "輔助"))].join("/");
    const supTagHtml = (!h.isSupport && !existing.demon && supPct > 0)
      ? [`<span class="bondChip tiger">👑${supNames}光環 +${supPct}%攻</span>`]
      : [];
    const buffDesc = existing.buffType === "huatuo"
      ? "+25%速/+25%暴傷"
      : (existing.buffType === "rally" ? "+25%速/+15%暴" : (existing.buffType === "caocao" ? "+20%速/+12%暴" : "+20%速/+10%暴"));
    const bentoTagHtml = (!h.isSupport && (existing.buffTimer || 0) > 0)
      ? [`<span class="bondChip combo">🍱${existing.buffSource || "輔助激勵"} ${buffDesc} (${existing.buffTimer.toFixed(1)}s)</span>`]
      : [];
    const extraTags = [
      ...supTagHtml,
      ...bentoTagHtml,
      ...(isNearDrum(playerBoard, existing.c, existing.r) ? [`<span class="bondChip tiger">🥁戰鼓+30%速/+15%攻</span>`] : []),
      ...bm.names.map(n => `<span class="bondChip">${n}</span>`),
      ...cbs.map(c => `<span class="bondChip combo">${c.ico}${c.name}</span>`)
    ].join("");
    const statBrief = h.isSupport
      ? `光環+${Math.round(st.supAura * 100)}%攻${st.supAuraCrit > 0 ? `/+${Math.round(st.supAuraCrit * 100)}%暴` : ""}｜派兵${st.supSolCd}s`
      : `攻${st.totalAtk}｜速${st.realCd.toFixed(2)}s｜${rangeBadgeText(h)}｜暴${Math.round(st.crit * 100)}%`;
    const dmgTag = h.isSupport ? "純輔助" : (h.dmgType === "magic" ? "法術" : (h.isRangedPhys ? "遠距物理" : "近戰物理"));
    const specTxt = D.getHeroSpecialty(h);
    const callLogiCost = 25;
    const canCallLogi = playerBoard.gold >= callLogiCost && !(existing.soldier && existing.soldier.active) && ((existing.manualLogiCd || 0) <= 0);

    document.getElementById("marchNormalDock").classList.add("hidden");
    const bar = document.getElementById("unitDockBar");
    bar.innerHTML = `
      <div class="udTopRow">
        <div class="udMeta">
          <b style="font-size:14px">${h.name} Lv.${existing.lv}</b>
          ${D.elemBadgeHtml(h.elem)}
          <span class="udRolePill">${h.role}・${dmgTag}</span>
          <span class="udSubStat">${statBrief}</span>
        </div>
        <button class="popClose" id="btnCloseUnitBar" type="button">✕</button>
      </div>
      <div class="udSpecLine">🎯 ${specTxt}${extraTags ? `<div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap">${extraTags}</div>` : ""}</div>
      <div class="udBtnRow">
        <button class="popActBtn up ${ok ? "canAfford" : "poor"}" data-cost="${upCost}" id="popUp" type="button">⬆️ 升等 💰${upCost}</button>
        ${h.isSupport
          ? `<button class="popActBtn demon ${canCallLogi ? "canAfford" : "poor"}" data-cost="${callLogiCost}" id="popCallLogi" type="button">🚩 急派 💰${callLogiCost}${(existing.manualLogiCd || 0) > 0 ? ` (${Math.ceil(existing.manualLogiCd)}s)` : ""}</button>`
          : `<button class="popActBtn demon ${!existing.demon && (existing.rage || 0) < 100 ? "poor" : "canAfford"}" id="popDemon" type="button">🩸 蓄魔 ${Math.floor(existing.rage || 0)}%</button>`}
        <button class="popActBtn sell" id="popSell" type="button">↩️ 撤退 +💰${Math.round(h.cost * 0.7)}</button>
      </div>
    `;
    bar.classList.remove("hidden");

    UI.onTap(bar.querySelector("#btnCloseUnitBar"), clearSelection);
    UI.onTap(bar.querySelector("#popUp"), () => {
      if (playerBoard.gold < upCost) { UI.toast("銅錢不足"); return; }
      playerBoard.gold -= upCost; existing.lv++; AUD.playSfx("coin");
      playerBoard.vfx.push({ kind: "levelup", c2: existing.c, r2: existing.r, color: "#ffe078", life: 0.48, maxLife: 0.48 });
      UI.toast(`${h.name} 升至 Lv.${existing.lv}！`);
      openUnitDockBar(existing); renderHudAndDocks(true);
    });
    const dBtn = bar.querySelector("#popDemon");
    if (dBtn) UI.onTap(dBtn, () => {
      if (existing.demon) { UI.toast(`🩸 ${h.name} 魔化中（剩 ${Math.ceil(existing.demonTimer || 0)}s）`); return; }
      if ((existing.rage || 0) < 100) { UI.toast(`魔氣尚未滿 100%（目前 ${Math.floor(existing.rage || 0)}%）`); return; }
      existing.demon = true; existing.rage = 0; existing.demonTimer = 14; AUD.playSfx("demon");
      playerBoard.vfx.push({ kind: "demonBurst", c2: existing.c, r2: existing.r, color: "#ff2e63", life: 0.45, maxLife: 0.45 });
      UI.toast(`🩸 ${h.name} 魔化覺醒 14 秒！`);
      openUnitDockBar(existing); renderHudAndDocks(true);
    });
    const lBtn = bar.querySelector("#popCallLogi");
    if (lBtn) UI.onTap(lBtn, () => {
      if (existing.soldier && existing.soldier.active) { UI.toast(`${h.soldier} 正在全線奔跑支援中！`); return; }
      if ((existing.manualLogiCd || 0) > 0) { UI.toast(`⏳ 急派冷卻中（剩 ${Math.ceil(existing.manualLogiCd)} 秒）`); return; }
      if (playerBoard.gold < callLogiCost) { UI.toast(`銅錢不足 💰${callLogiCost}`); return; }
      playerBoard.gold -= callLogiCost;
      existing.manualLogiCd = 16;
      existing.solCd = st.supSolCd;
      spawnSoldier(playerBoard, existing, activeStage());
      AUD.playSfx("coin"); UI.toast(`🚩 花費 💰${callLogiCost} 急派【${h.soldier}】全線出動！`);
      openUnitDockBar(existing); renderHudAndDocks(true);
    });
    UI.onTap(bar.querySelector("#popSell"), () => {
      playerBoard.gold += Math.round(h.cost * 0.7);
      playerBoard.units = playerBoard.units.filter(u => u.uid !== existing.uid);
      recomputeBoardSynergies(playerBoard);
      clearSelection(); renderHudAndDocks(true);
    });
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

    // 關閉底部武將卡，顯示智慧閃避招將面板（含全部武將＋主公輔助！）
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
        <span>🚩 ${curFac.name}精銳點將（席位 ${playerBoard.units.length}/${cap}）</span>
        <div style="display:flex;gap:5px;align-items:center">
          <button class="peBtn ${popShowAll ? "active" : ""}" id="btnTogglePopAll" type="button">${popShowAll ? "🎴 只看精銳" : "📖 全部本國"}</button>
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
    UI.showPopoverSmart(stageEl, tapY, html, (pop) => {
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
          playerBoard.units.push({
            uid: Date.now() + Math.random(), heroId: h.id, c, r, lv: 1,
            isSupport: !!h.isSupport, demon: false, rage: 0, demonTimer: 0,
            hp: 320, maxHp: 320, ghostHp: 320, healFlash: 0, buffTimer: 0,
            cdTimer: 0.15, solCd: h.isSupport ? 10 : 14, atkAnim: 0, atkDirX: 0, atkDirY: 0,
            facingLeft: false, spawnAnim: 1.0, dmgDealt: 0, soldier: null
          });
          recomputeBoardSynergies(playerBoard);
          const linksNow = playerBoard.comboLinks.filter(l => (l.c1 === c && l.r1 === r) || (l.c2 === c && l.r2 === r));
          if (linksNow.length) {
            const cb = linksNow[0].combo;
            UI.toast(`✨ 合成新元素【${cb.ico}${cb.name}】！${cb.desc}`);
          } else {
            UI.toast(`部署 ${h.fullName}！`);
          }
          clearSelection(); renderHudAndDocks(true);
        });
      });
    });
  }

  // ==================== 20 波戰鬥引擎（不關閉點將視窗、物魔雙防、遠距距離縮放、元素合成、群體羈絆、全程後勤與外送員） ====================
  function launchNextWave(fromRemote, forcedWave) {
    const st = activeStage();
    const isRemote = fromRemote === true;
    if (isRemote && Number.isInteger(forcedWave) && forcedWave > playerBoard.wave && forcedWave <= 20) {
      // 同步強制對齊波次：就算手上還剩幾隻殘怪也立刻併入新波，確保兩人永遠停在同一波！
      const wDefSync = st.waves[forcedWave - 1];
      playerBoard.wave = forcedWave;
      playerBoard.curWaveDef = wDefSync;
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
    playerBoard.spawnLeft = wDef.count;
    playerBoard.spawnTimer = 0.35;
    playerBoard.running = true;
    playerBoard.autoNextTimer = 0;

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
    const drillBonus = (getLifeSkillInfo("drill").lv - 1) * 2;
    const startIdx = u.isSupport
      ? stage.path.length - 1
      : Math.min(stage.path.length - 2, Math.max(1, Math.floor((u.r / stage.rows) * (stage.path.length - 2))));
    u.soldier = {
      active: true, kind: h.soldier, pathIdx: startIdx,
      life: u.isSupport ? 999 : (13 + st.solLife + drillBonus),
      returning: false, blockId: null, actCd: 0.4, actAnim: 0
    };
  }

  function stepBoard(board, stage, dt, isPlayer) {
    const isCoopGuest = battleMode === "coop" && NET && NET.isOnline() && !NET.getState().isHost;
    if (isPlayer && !isCoopGuest && !board.running && save.autoWave && board.wave > 0 && board.wave < 20 && board.hp > 0) {
      board.autoNextTimer += dt;
      if (board.autoNextTimer >= 1.8) { launchNextWave(false); return; }
    }

    if (board.running && board.spawnLeft > 0 && board.curWaveDef) {
      const wd = board.curWaveDef;
      board.spawnTimer -= dt;
      if (board.spawnTimer <= 0) {
        board.spawnTimer = wd.spawnGap;
        const dMul = isPlayer ? activeDifficulty().mul : 1.0;
        const isTrueBossUnit = wd.isBoss && board.spawnLeft === wd.count;
        const baseUnitHp = wd.isBoss ? (isTrueBossUnit ? wd.hp : (wd.escortHp || Math.round(wd.hp * 0.28))) : wd.hp;
        const eHp = Math.round(baseUnitHp * dMul);
        const eSh = Math.round((isTrueBossUnit ? (wd.shield || 0) : (wd.isBoss ? Math.round((wd.shield || 0) * 0.35) : (wd.shield || 0))) * dMul);
        board.enemies.push({
          id: Math.random(), pathIdx: 0, hp: eHp, maxHp: eHp, ghostHp: eHp,
          shield: eSh, maxShield: eSh, armor: wd.armor, mdef: wd.mdef || 0, elem: wd.elem,
          speed: isTrueBossUnit ? wd.speed : (wd.isBoss ? 0.66 : wd.speed),
          flying: wd.flying, isBoss: isTrueBossUnit, isElite: wd.isElite || (wd.isBoss && !isTrueBossUnit),
          stealthed: false, stealthTimer: 0,
          goldVal: isTrueBossUnit ? wd.goldPerKill : (wd.isBoss ? 6 : wd.goldPerKill),
          isPvpSent: false, hitFlash: 0, hitShake: 0, shieldHit: 0, stun: 0, slowT: 0, vulnT: 0, shredT: 0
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
        supAuraSum += sst.supAura;
        supCritSum += sst.supAuraCrit;
      } else {
        supAuraSum += 0.12 + ((s.lv || 1) - 1) * 0.04;
      }
    }
    const supportAura = 1 + Math.min(1.25, supAuraSum);
    const supportCritAura = Math.min(0.28, supCritSum);
    board.supAuraPct = supportAura - 1;

    for (const u of board.units) {
      u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
      if (u.healFlash > 0) u.healFlash = Math.max(0, u.healFlash - dt);
      if (u.buffTimer > 0) u.buffTimer = Math.max(0, u.buffTimer - dt);
      if (u.manualLogiCd > 0) u.manualLogiCd = Math.max(0, u.manualLogiCd - dt);
      if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt * 3.4);
      if (u.spawnAnim > 0) u.spawnAnim = Math.max(0, u.spawnAnim - dt * 3.8);
      if (u.demon) {
        u.demonTimer = Math.max(0, (u.demonTimer || 0) - dt);
        if (u.demonTimer <= 0) { u.demon = false; u.rage = 0; }
      }

      // 小兵與全程後勤犬（加快移速＋真實動作動畫！）
      if (!u.soldier || !u.soldier.active) {
        if (board.running && (u.isSupport || (isPlayer && hasBarracks()))) {
          u.solCd -= dt;
          if (u.solCd <= 0) {
            const activeLogi = board.units.filter(x => x.isSupport && x.soldier && x.soldier.active).length;
            const activeCombat = board.units.filter(x => !x.isSupport && x.soldier && x.soldier.active).length;
            const canSpawnNow = u.isSupport ? (activeLogi < 1) : (activeCombat < 2);
            if (canSpawnNow) {
              spawnSoldier(board, u, stage);
              u.solCd = u.isSupport ? (isPlayer ? getHeroFullStats(u.heroId, u.lv).supSolCd : 36) : 42;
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
          // 後勤兵從犬村大門一路快跑到尾（敵門），沿途積極觸發動作與 Buff！
          const supSt = isPlayer ? getHeroFullStats(u.heroId, u.lv) : { supSolSpd: 2.15, supBuffDur: 6.0 };
          s.pathIdx -= dt * (supSt.supSolSpd || 2.15);
          if (s.actCd <= 0) {
            s.actCd = 1.65; s.actAnim = 1;
            const lvScale = 1 + (u.lv - 1) * 0.22;
            const bDur = supSt.supBuffDur || 6.0;
            if (u.heroId === "liubei") {
              // 劉備便當犬：朝附近高台武將拋便當（補魔氣＋攻速+20%/暴擊+10%）
              const nearAllies = board.units.filter(a => !a.isSupport && Math.hypot(a.c - sc, a.r - sr) <= 3.2);
              const tgt = nearAllies[0] || board.units.find(a => !a.isSupport);
              if (tgt) {
                tgt.rage = Math.min(100, (tgt.rage || 0) + Math.round(18 * lvScale));
                tgt.buffTimer = Math.max(tgt.buffTimer || 0, bDur); tgt.buffType = "liubei"; tgt.buffSource = "劉備便當"; tgt.healFlash = 0.35;
                board.vfx.push({ kind: "toss", c1: sc, r1: sr, c2: tgt.c, r2: tgt.r, ico: "🍱", life: 0.42, maxLife: 0.42 });
                board.fxTexts.push({ cx: tgt.c, cy: tgt.r, ox: 0, oy: -18, text: "🍱+魔速", color: "#68ffb4", big: false, isCrit: false, life: 0.65 });
              }
            } else if (u.heroId === "huatuo") {
              // 華佗神醫犬：施放青囊麻沸散（範圍破隱＋高台 +25% 攻速 / +25% 暴傷）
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
              // 曹操督戰犬：揮旗鼓舞附近武將（+20%攻速/+12%暴擊）＋給路過敵人掛 20% 易傷！
              board.units.forEach(a => { if (!a.isSupport && Math.hypot(a.c - sc, a.r - sr) <= 3.2) { a.buffTimer = Math.max(a.buffTimer || 0, bDur); a.buffType = "caocao"; a.buffSource = "曹操督戰"; } });
              board.enemies.forEach(e => { if (Math.abs(e.pathIdx - s.pathIdx) <= 2.4) e.vulnT = 4.0; });
              board.vfx.push({ kind: "earth", c2: sc, r2: sr, color: "#7ba7ff", life: 0.28, maxLife: 0.28 });
            } else if (u.heroId === "sunquan") {
              // 孫權押鏢犬：進帳銅錢＋在腳下潑香油緩速帶！
              const gain = Math.round(3 * (1 + (u.lv - 1) * 0.14));
              board.gold += gain;
              board.oilPuddles.push({ pathIdx: s.pathIdx, life: 6.5 });
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -16, text: `+💰${gain}`, color: "#ffe078", big: false, isCrit: false, life: 0.65 });
            }
          }
          if (s.pathIdx <= 0) {
            const maxHpNow = (battleMode === "coop" && NET && NET.isOnline()) ? 30 : 20;
            if ((u.heroId === "liubei" || u.heroId === "huatuo") && board.hp < maxHpNow) {
              board.hp = Math.min(maxHpNow, board.hp + 1);
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -18, text: "❤️+1犬村", color: "#5effad", big: true, isCrit: false, life: 0.95 });
              if (isPlayer && battleMode === "coop" && NET && NET.isOnline()) {
                partnerBoard.hp = board.hp;
                NET.send({ type: "coop_heal", amt: 1 });
              }
            } else if (u.heroId === "huatuo") {
              // 華佗滿血走到底：轉贈全隊武將 +22 魔氣！
              board.units.forEach(a => { if (!a.isSupport && !a.demon) a.rage = Math.min(100, (a.rage || 0) + 22); });
              board.fxTexts.push({ cx: sc, cy: sr, ox: 0, oy: -18, text: "💊全軍+22魔!", color: "#78ffd6", big: true, isCrit: false, life: 0.95 });
            }
            s.active = false;
          }
        } else {
          // 戰鬥犬兵：走路加速、遇敵揮刀／突刺／拉弓發光攻擊、時間到快跑回營下班！
          s.life -= dt;
          if (s.life <= 0) s.returning = true;
          if (!s.returning) {
            const nearE = board.enemies.find(e => Math.abs(e.pathIdx - s.pathIdx) <= (s.kind === "弓箭犬" ? 2.6 : 0.85));
            if (nearE && s.actCd <= 0) {
              s.actCd = 1.1; s.actAnim = 1;
              const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(nearE.pathIdx))];
              if (s.kind === "弓箭犬") {
                nearE.hp -= 2;
                board.vfx.push({ kind: "arrow", c1: sc, r1: sr, c2: ec, r2: er, color: "#80ffbd", life: 0.2, maxLife: 0.2 });
              } else if (s.kind === "長槍犬") {
                nearE.vulnT = 3.5; nearE.hp -= 2;
                board.vfx.push({ kind: "slash", c1: sc, r1: sr, c2: ec, r2: er, color: "#7cc8ff", life: 0.2, maxLife: 0.2 });
              } else {
                nearE.hp -= 1;
                board.vfx.push({ kind: "earth", c2: sc, r2: sr, color: "#6ec8ff", life: 0.22, maxLife: 0.22 });
              }
            }
            if (!s.blockId) s.pathIdx = Math.min(stage.path.length - 2, s.pathIdx + dt * 0.98);
          } else {
            s.pathIdx = Math.min(stage.path.length - 1, s.pathIdx + dt * 2.9);
            if (s.pathIdx >= stage.path.length - 1) s.active = false;
          }
        }
      }

      if (u.isSupport) continue;
      u.cdTimer -= dt;
      if (u.cdTimer <= 0 && board.enemies.length) {
        const h = D.heroes.find(x => x.id === u.heroId);
        const st = isPlayer ? getHeroFullStats(u.heroId, u.lv) : { totalAtk: h.atk + (u.lv - 1) * (h.lvAtkStep || 2), realCd: h.cd, crit: h.crit, critDmg: h.critDmg, elemBonus: 0, shieldBonus: 0, bossBonus: 0, demonDmg: 0, targets: h.targets };
        const bm = (board.unitBondMap && board.unitBondMap.get(u.uid)) || { dmg: 0, spd: 0, crit: 0, mpen: 0, goldBonus: 0, rageAdd: 0 };
        const cbs = (board.unitComboMap && board.unitComboMap.get(u.uid)) || [];
        const cbSpd = cbs.reduce((acc, c) => acc + (c.spdBonus || 0), 0);
        const cbDmg = Math.min(0.45, cbs.reduce((acc, c) => acc + (c.dmgMul || 0), 0));
        const cbShield = cbs.reduce((acc, c) => acc + (c.shieldMul || 0), 0);
        const cbArmPen = cbs.reduce((acc, c) => acc + (c.armorPen || 0), 0);
        const cbCritDmg = cbs.reduce((acc, c) => acc + (c.critDmg || 0), 0);
        const cbRage = cbs.reduce((acc, c) => acc + (c.rageAdd || 0), 0);
        const hasSplashCombo = cbs.some(c => c.splash);
        const onDrum = isNearDrum(board, u.c, u.r);
        const activeBuffSpd = u.buffTimer > 0 ? ((u.buffType === "huatuo" || u.buffType === "rally") ? 0.25 : 0.20) : 0;
        const activeBuffCrit = u.buffTimer > 0 ? (u.buffType === "rally" ? 0.15 : (u.buffType === "caocao" ? 0.12 : (u.buffType === "huatuo" ? 0.05 : 0.10))) : 0;
        const activeBuffCritDmg = (u.buffTimer > 0 && u.buffType === "huatuo") ? 0.25 : 0;
        const buffSpd = activeBuffSpd + (onDrum ? 0.30 : 0);
        const drumAtkMul = onDrum ? 1.15 : 1.0;

        const inRng = board.enemies.filter(e => {
          const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
          const d = Math.hypot(ec - u.c, er - u.r);
          if (d > h.range + 0.35) return false;
          if (e.stealthed && h.isRangedPhys && !onDrum) return false;
          return true;
        });
        if (inRng.length) {
          u.cdTimer = Math.max(0.28, st.realCd / (1 + bm.spd + cbSpd + buffSpd)) / (u.demon ? 1.28 : 1);
          u.atkAnim = 1;
          if (!u.demon) u.rage = Math.min(100, (u.rage || 0) + 10 + bm.rageAdd + cbRage);
          const cnt = Math.max(1, st.targets + (u.demon && h.role === "群攻" ? 2 : (u.demon && h.isBossHero ? 1 : 0)));
          // 物理遠距優先瞄準最遠射程目標（越遠越痛！）
          const list = h.isRangedPhys
            ? inRng.sort((a, b) => {
                const [ac, ar] = stage.path[Math.min(stage.path.length - 1, Math.floor(a.pathIdx))];
                const [bc, br] = stage.path[Math.min(stage.path.length - 1, Math.floor(b.pathIdx))];
                return Math.hypot(bc - u.c, br - u.r) - Math.hypot(ac - u.c, ar - u.r);
              }).slice(0, cnt)
            : inRng.sort((a, b) => b.pathIdx - a.pathIdx).slice(0, cnt);

          const elDef = D.ELEMENTS[h.elem] || D.ELEMENTS.wind;
          if (list.length) {
            const [fc0, fr0] = stage.path[Math.min(stage.path.length - 1, Math.floor(list[0].pathIdx))];
            const dx0 = fc0 - u.c, dy0 = fr0 - u.r, len0 = Math.hypot(dx0, dy0) || 1;
            u.atkDirX = dx0 / len0; u.atkDirY = dy0 / len0;
            if (Math.abs(dx0) > 0.15) u.facingLeft = dx0 < 0;
          }

          for (const e of list) {
            const [ec, er] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
            const dist = Math.hypot(ec - u.c, er - u.r);
            // 遠距物理距離縮放（法師免除衰減）：越遠越痛 (1.55x)、越近越不痛 (0.72x)！
            const distMul = h.isRangedPhys
              ? (dist <= 1.35 ? 0.72 : (dist >= h.range * 0.68 ? 1.55 : 1.08))
              : 1.0;

            const em = D.getElemMult(h.elem, e.elem);
            if (isPlayer && em.state === "weak" && board.elemDmgStats[e.elem]) board.elemDmgStats[e.elem].weak++;

            const bentoMul = (isPlayer && board.activeBentoPct > 0 && board.activeBentoElem === e.elem) ? (1 + board.activeBentoPct) : 1;
            const elemExtra = em.state === "strong" ? (1 + st.elemBonus + synElemExtra) : 1;
            const flyMul = e.flying ? (h.role === "對空" ? 1.75 : (h.dmgType === "magic" ? 1.05 : 0.72)) : 1.0;
            const bossMul = (e.isBoss || e.isElite) ? (1 + st.bossBonus) : 1.0;
            const critChance = Math.min(0.88, st.crit + bm.crit + (u.demon ? 0 : supportCritAura) + activeBuffCrit + (u.demon ? 0.12 : 0));
            const crit = Math.random() < critChance;
            const demonMul = u.demon ? (1.45 + st.demonDmg) : 1.0;
            const effAura = u.demon ? synMul : (supportAura * synMul);
            const inMudTgt = !e.flying && !!(stage.special && stage.special.mud && stage.special.mud.includes(`${ec},${er}`));
            const vulnMul = (e.vulnT > 0 ? 1.20 : 1.0) * (inMudTgt ? 1.18 : 1.0);

            const raw = st.totalAtk * drumAtkMul * effAura * (1 + bm.dmg + cbDmg) * bentoMul * distMul * em.mult * elemExtra * flyMul * bossMul * demonMul * vulnMul * (crit ? (st.critDmg + cbCritDmg + activeBuffCritDmg) : 1);

            // 合成元素附帶控制與雙破效果（遍歷全部已觸發合成，不再漏掉第2種以上合成！）
            if (cbs.length) {
              for (const cb of cbs) {
                if (cb.slow) {
                  e.slowT = Math.max(e.slowT, 2.5);
                  e.slowVal = Math.max(e.slowVal || 0, cb.slow);
                }
                if (cb.defShred) e.shredT = Math.max(e.shredT || 0, 3.5);
                if (cb.stunAdd && Math.random() < cb.stunAdd) e.stun = Math.max(e.stun, 0.55);
              }
              const showCb = cbs[Math.floor(Math.random() * cbs.length)];
              if (Math.random() < 0.35) {
                board.vfx.push({ kind: "combo", c2: ec, r2: er, color: showCb.color, ico: showCb.ico, life: 0.32, maxLife: 0.32, seed: Math.random() * 10 });
              }
            }

            // 嚴格區分：物理近戰(刀斬/長槍突刺/重錘砸地) vs 物理遠距(飛箭) vs 純法師(元素法術)！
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
              const sMul = (h.role === "碎盾" ? 2.35 : (h.isBossHero ? 0.68 : 0.28)) * (1 + st.shieldBonus + cbShield);
              const sDmg = Math.max(1, Math.round(raw * sMul));
              e.shield = Math.max(0, e.shield - sDmg);
              e.shieldHit = 1.0;
              if (e.shield <= 0) {
                if (isPlayer) AUD.playSfx("shatter");
                board.vfx.push({ kind: "shatter", c2: ec, r2: er, color: "#7ef6ff", life: 0.38, maxLife: 0.38, seed: Math.random() * 6 });
                board.fxTexts.push({ cx: ec, cy: er, ox: 0, oy: -24, text: "💎破盾!", color: "#80f6ff", big: true, isCrit: false, life: 0.7 });
              } else {
                board.fxTexts.push({ cx: ec, cy: er, ox: (Math.random() - 0.5) * 14, oy: -16, text: `-${sDmg}`, color: sMul > 1 ? "#74f2ff" : "#9aa4ad", big: sMul > 1, isCrit: false, isWeak: sMul < 1, life: 0.55 });
              }
            } else {
              // 物理防禦 vs 魔法防禦
              const shred = e.shredT > 0 ? 0.28 : 0;
              const defVal = h.dmgType === "magic"
                ? Math.max(0, (e.mdef || 0) - bm.mpen - shred)
                : (h.role === "破甲" ? 0 : Math.max(0, (e.armor || 0) - cbArmPen - shred));
              const finalDmg = Math.max(1, Math.round(raw * (1 - defVal)));
              e.hp -= finalDmg;
              u.dmgDealt = (u.dmgDealt || 0) + finalDmg; e.hitFlash = 0.14;
              // 烈風合成（火＋風）：範圍灼燒擴散，對周圍最多 2 隻敵軍造成 35% 濺射傷害！
              if (hasSplashCombo) {
                const splashDmg = Math.max(1, Math.round(finalDmg * 0.35));
                let spCnt = 0;
                for (const oe of board.enemies) {
                  if (oe === e || oe.hp <= 0) continue;
                  if (Math.abs(oe.pathIdx - e.pathIdx) <= 1.4) {
                    if (oe.shield > 0) oe.shield = Math.max(0, oe.shield - Math.max(1, Math.round(splashDmg * 0.35)));
                    else { oe.hp -= splashDmg; u.dmgDealt = (u.dmgDealt || 0) + splashDmg; oe.hitFlash = 0.10; }
                    spCnt++;
                    if (spCnt >= 2) break;
                  }
                }
                if (spCnt > 0 && !save.powerSaver) {
                  board.vfx.push({ kind: "fire", c2: ec, r2: er, color: "#ff9933", life: 0.22, maxLife: 0.22, seed: 0 });
                }
              }
              if (crit || em.state === "strong" || distMul >= 1.4) { e.hitShake = 0.18; if (isPlayer && crit) AUD.playSfx("crit"); }
              if (h.stun && Math.random() < h.stun) e.stun = 0.7;
              const snipeTag = (h.isRangedPhys && distMul >= 1.4) ? "🎯" : "";
              const defResist = defVal >= 0.32;
              // 打對屬性(1.5×剋制)專用高飽和霓虹色，與普攻白字、被剋灰字一眼拉開差距！
              const STRONG_COLORS = { fire: "#ff5c28", ice: "#38f2ff", wind: "#36ff98", earth: "#ffd238", thunder: "#df82ff" };
              const isStrongHit = em.state === "strong";
              const isWeakHit = em.state === "weak" || defResist;
              const strongTag = isStrongHit ? `${elDef.ico}剋` : "";
              const txtStr = crit
                ? `${strongTag}${snipeTag}${finalDmg}!`
                : (isWeakHit ? `▼${finalDmg}` : (isStrongHit ? `${strongTag}${finalDmg}` : `${snipeTag}-${finalDmg}`));
              const txtCol = isStrongHit
                ? (STRONG_COLORS[h.elem] || "#ffe666")
                : (isWeakHit ? "#858f99" : (snipeTag ? "#ffd966" : "#f5f2eb"));
              board.fxTexts.push({
                cx: ec, cy: er, ox: (Math.random() - 0.5) * 20, oy: -16,
                text: txtStr, color: txtCol,
                big: isStrongHit || u.demon || !!snipeTag,
                isStrong: isStrongHit, isCrit: crit, isWeak: isWeakHit,
                life: (crit || isStrongHit) ? 1.95 : 1.55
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
      if (e.vulnT > 0) e.vulnT -= dt;
      if (e.shredT > 0) e.shredT -= dt;
      if (e.stun > 0) { e.stun -= dt; continue; }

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
          const uDrum = isNearDrum(board, u.c, u.r);
          const solReveal = u.soldier && u.soldier.active && Math.abs(u.soldier.pathIdx - e.pathIdx) < 0.85;
          return solReveal || (distU <= 1.25 && !uh.isRangedPhys) || (uDrum && distU <= 2.35);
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
      for (const u of board.units) {
        const s = u.soldier;
        if (!u.isSupport && s && s.active && !s.returning && s.kind === "重盾犬" && !e.flying) {
          if ((!s.blockId || s.blockId === e.id) && Math.abs(s.pathIdx - e.pathIdx) < 0.55) { s.blockId = e.id; blocked = true; break; }
        }
      }
      // 煉獄魔潮專屬：魔王半血二階段狂暴（回30%魔盾＋移速+22%＋雙防+12%）！
      if (isPlayer && e.isBoss && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.5 && activeDifficulty().bossPhase2) {
        e.enraged = true;
        const addSh = Math.round((e.maxShield || Math.round(e.maxHp * 0.25)) * 0.40);
        e.shield = Math.max(e.shield || 0, addSh);
        e.maxShield = Math.max(e.maxShield || 0, e.shield);
        e.speed = Number((e.speed * 1.22).toFixed(3));
        e.armor = Math.min(0.58, (e.armor || 0) + 0.12);
        e.mdef = Math.min(0.55, (e.mdef || 0) + 0.12);
        AUD.playSfx("demon");
        board.vfx.push({ kind: "demonBurst", c2: curC, r2: curR, color: "#ff2e63", life: 0.65, maxLife: 0.65 });
        board.fxTexts.push({ cx: curC, cy: curR, ox: 0, oy: -28, text: "💀魔王二階狂暴!", color: "#ff5c7a", big: true, isCrit: true, life: 1.8 });
        UI.toast(`💀 【${stage.bossName || "大王"}】血量低於 50%，進入二階段狂暴！再生護盾並加速衝鋒！`, 4200);
      }

      const slowPct = Math.max(inMud ? 0.40 : 0, inOil ? 0.32 : 0, e.slowT > 0 ? (e.slowVal || 0.30) : 0);
      const spdMul = Math.max(0.50, 1 - slowPct);
      if (!blocked) e.pathIdx += e.speed * spdMul * dt;
      if (e.hp <= 0) {
        const bondGoldBonus = (board.activeBonds || []).reduce((acc, b) => Math.max(acc, b.goldBonus || 0), 0);
        const diffGoldMul = isPlayer ? (activeDifficulty().goldMul || 1.0) : 1.0;
        const jgBonus = (1 + bondGoldBonus) * diffGoldMul;
        board.gold += Math.round((e.goldVal || 8) * jgBonus);
        if (isPlayer && battleMode === "coop" && NET && NET.isOnline()) {
          coopKillCounter++;
          if (coopKillCounter >= 10) {
            coopKillCounter = 0;
            NET.send({ type: "coop_share_gold", amt: 3 });
            const [kc, kr] = stage.path[Math.min(stage.path.length - 1, Math.floor(e.pathIdx))];
            board.fxTexts.push({ cx: kc, cy: kr, ox: 0, oy: -24, text: "🤝分隊友$3", color: "#88ffd0", big: false, isCrit: false, life: 1.0 });
          }
        }
        for (const u of board.units) if (u.soldier && u.soldier.blockId === e.id) u.soldier.blockId = null;
        board.enemies.splice(i, 1);
      } else if (e.pathIdx >= stage.path.length - 1) {
        const leakDmg = e.isBoss ? 5 : 1;
        board.hp = Math.max(0, board.hp - leakDmg);
        board.lastLeakElem = e.elem; board.lastLeakWave = board.wave;
        if (isPlayer && board.elemDmgStats[e.elem]) board.elemDmgStats[e.elem].leaks++;
        if (isPlayer && battleMode === "coop" && NET && NET.isOnline()) {
          partnerBoard.hp = board.hp;
          NET.send({ type: "coop_leak", dmg: leakDmg, elem: e.elem });
        }
        board.enemies.splice(i, 1);
      }
    }

    for (let i = board.vfx.length - 1; i >= 0; i--) { board.vfx[i].life -= dt; if (board.vfx[i].life <= 0) board.vfx.splice(i, 1); }
    for (let i = board.fxTexts.length - 1; i >= 0; i--) { board.fxTexts[i].oy -= 14 * dt; board.fxTexts[i].life -= dt; if (board.fxTexts[i].life <= 0) board.fxTexts.splice(i, 1); }

    // 戰敗結算（16:9 柴犬外送員結算插畫＋戰術診斷，直接結算無多餘劇情）
    if (isPlayer && board.running && board.hp <= 0) {
      board.running = false;
      const diffResMul = activeDifficulty().resMul || 1.0;
      const medalsGot = board.wave >= 3 ? Math.max(2, Math.round(board.wave * 0.8 * diffResMul)) : 0;
      if (medalsGot > 0) save.res.medals += medalsGot;
      persist();
      const leakElemId = board.lastLeakElem || (board.curWaveDef && board.curWaveDef.elem) || "earth";
      if (NET && NET.isOnline()) NET.send({ type: (battleMode === "coop" ? "coop_defeat" : "defeat") });
      openDefeatResultModal(stage, board.wave, medalsGot, leakElemId, board.runLoot);
      renderHudAndDocks(true);
      return;
    }

    // 波次守住 ＋ 里程碑掉落「神兵製作圖」＋ 第 20 波直接彈出「16:9 凱旋結算畫面（免戰後劇情）」！
    if (board.running && board.spawnLeft === 0 && board.enemies.length === 0) {
      board.running = false;
      if (isPlayer) {
        const diffNow = activeDifficulty();
        const diffResMul = diffNow.resMul || 1.0;
        const diffGoldMul = diffNow.goldMul || 1.0;
        if (board.wave < 20) board.gold += Math.round((18 + board.wave * 1.5) * diffGoldMul);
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
            const chance = Math.min(0.75, baseChance * (1 / Math.max(0.40, diffNow.dropMul || 1)));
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
        if (board.wave >= 20) {
          save.clearedStages[stage.id] = true;
          const gotCores = diffNow.mythicCore || 0;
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
          const snapHp = board.hp;
          const mvpU = [...board.units].sort((a, b) => (b.dmgDealt || 0) - (a.dmgDealt || 0))[0];
          const mvpHero = mvpU ? D.heroes.find(x => x.id === mvpU.heroId) : D.heroes[0];
          const totDmg = Math.max(1, board.units.reduce((s, x) => s + (x.dmgDealt || 0), 0));
          const mvpInfo = mvpHero ? { name: mvpHero.fullName, img: mvpHero.imgBattle, pct: Math.round(((mvpU && mvpU.dmgDealt) || 0) * 100 / totDmg) } : null;
          const snapLoot = { wood: board.runLoot.wood, meat: board.runLoot.meat, iron: board.runLoot.iron, mythicCores: board.runLoot.mythicCores || 0, blueprints: [...board.runLoot.blueprints], mvp: mvpInfo };
          playerBoard = makeBoard(activeStage()); clearSelection(); persist();
          openVictoryResultModal(stage, snapHp, snapLoot);
        }
        renderHudAndDocks(true);
      }
    }
  }


  // ==================== 🏆 勝利／戰敗 16:9 圖片結算畫面（免戰後劇情） ====================
  function openVictoryResultModal(stage, hpLeft, loot) {
    const maxHp = (battleMode === "coop" && NET && NET.isOnline()) ? 30 : 20;
    const hpRatio = hpLeft / maxHp;
    const stars = hpRatio >= 0.85 ? "⭐⭐⭐" : (hpRatio >= 0.50 ? "⭐⭐" : "⭐");
    const grade = hpRatio >= 0.90 ? "甲" : (hpRatio >= 0.60 ? "乙" : "丙");
    const mvp = (loot && loot.mvp) || { name: "灰貴賓・關羽", img: "assets/heroes/battle/shu/guanyu.png", pct: 42 };
    const curDiff = activeDifficulty();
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
            <div class="resultStars">${stars} · ${curDiff.ico}${curDiff.name}</div>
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
          <div class="lootBigLine">🍖 鮮肉 +${(loot && loot.meat) || 0}</div>
          <div class="lootBigLine">🔩 玄鐵 +${(loot && loot.iron) || 0}</div>
          <div class="resultLootRow" style="margin-top:2px">${coreChip}${bpChips}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${save.stageIdx + 1 < D.stages.length ? `<button id="btnVicNext" class="mBtn jade" style="flex:1.2" type="button">➡️ 進軍下一關</button>` : ""}
        <button id="btnVicVillage" class="mBtn amber" style="flex:1" type="button">🏡 回犬村</button>
        <button id="btnVicReplay" class="mBtn" style="flex:0.9" type="button">🔄 再戰</button>
      </div>
    `, (b) => {
      const nb = b.querySelector("#btnVicNext");
      if (nb) UI.onTap(nb, () => {
        save.stageIdx = Math.min(D.stages.length - 1, save.stageIdx + 1);
        playerBoard = makeBoard(activeStage()); clearSelection(); persist(); UI.closeModal(); enterView("march", "solo", true);
      });
      UI.onTap(b.querySelector("#btnVicVillage"), () => { UI.closeModal(); enterView("village"); });
      UI.onTap(b.querySelector("#btnVicReplay"), () => { playerBoard = makeBoard(activeStage()); clearSelection(); UI.closeModal(); renderHudAndDocks(true); });
    });
  }

  function openDefeatResultModal(stage, waveReached, medalsGot, leakElemId, loot) {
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
        本場主要被 <b>${leakEl.ico}${leakEl.name}屬性</b> 敵軍突破！建議多派 <b>${counterEl.ico}${counterEl.name}屬性</b> 或把異屬放相鄰合成新元素，也可去鮮肉烤坊預訂「🛵動態剋屬便當」！
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btnDefRetry" class="mBtn jade" style="flex:1" type="button">🔄 調整站位重打</button>
        <button id="btnDefVillage" class="mBtn amber" style="flex:1" type="button">🏡 回犬村補強</button>
      </div>
    `, (b) => {
      UI.onTap(b.querySelector("#btnDefRetry"), () => { playerBoard = makeBoard(activeStage()); clearSelection(); UI.closeModal(); renderHudAndDocks(true); });
      UI.onTap(b.querySelector("#btnDefVillage"), () => { playerBoard = makeBoard(activeStage()); clearSelection(); UI.closeModal(); enterView("village"); });
    });
  }


  // ==================== 🍥 搞笑隨機事件插畫視窗（卡卡西通靈／寵物美容車／神秘門鈴） ====================
  function openFunnyEventModal(kind) {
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
    const ev = cfgs[kind] || cfgs.kakashi;
    ev.apply(); persist(); renderHudAndDocks(true); AUD.playSfx("coin");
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

  // ==================== 犬村模擬城市：繁榮度・武將進駐・偷懶摸魚・零食叫工・鋪路種樹 ====================
  const SLACK_REASONS = ["偷溜出去追蝴蝶", "躲在樹下打瞌睡", "跑去偷聞烤肉串", "溜出來閒晃曬太陽", "偷偷跑去散步放風"];

  function computeVillageProsperity() {
    let score = 0;
    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def) score += (def.prosperity || 20) * (1 + ((b.lv || 1) - 1) * 0.45);
    }
    for (const val of Object.values(save.villageTiles || {})) {
      const br = D.VILLAGE_BRUSHES.find(x => x.kind === "tile" && x.val === val);
      if (br) score += br.pros || 0;
    }
    for (const val of Object.values(save.villageProps || {})) {
      const br = D.VILLAGE_BRUSHES.find(x => x.kind === "prop" && x.val === val);
      if (br) score += br.pros || 0;
    }
    score = Math.round(score);
    let tier = D.PROSPERITY_TIERS[0];
    for (const t of D.PROSPERITY_TIERS) if (score >= t.min) tier = t;
    return { score, tier };
  }


  function openSnackGuideModal() {
    const hasMarket = save.buildings.some(b => b.id === "market");
    const hasKennel = save.buildings.some(b => b.id === "kennel");
    const hasOnsen = save.buildings.some(b => b.id === "onsen");
    const html = `
      <div class="cardPanel" style="border-color:#f0c260">
        <b>🦴 目前持有叫工零食：${Math.floor(save.res.snacks || 0)} 份</b><br>
        <small style="color:#d6cbb5">當工坊駐守武將偷溜出去摸魚（頭頂飄 🐟摸魚中!）時，點他或點建築餵 1 份零食即可秒速叫回開工，並附贈 150 秒不摸魚幹勁期！</small>
      </div>
      <div class="cardPanel">
        <b>📌 叫工零食 5 大取得管道：</b>
        <div style="font-size:12.5px;line-height:1.75;margin-top:5px;color:#ede2cc">
          1. ⚔️ <b>出征關卡里程碑</b>：每打通 W5／W10（🦴+1）、W15／W20（🦴+2）自動送達。<br>
          2. 🍖 <b>鮮肉烤坊收菜</b>：每次「🧺 收菜」時烤坊產出滿 4 份鮮肉，額外附贈 🦴+1 零食。<br>
          3. 🏮 <b>犬村市集購買</b>：蓋好「犬村市集」可用 🍖15 鮮肉 或 🪵18 木材 換 🦴3 份。<br>
          4. 🏠 <b>豪華狗窩毛球兌換</b>：蓋好「豪華狗窩」可用 🐾2 毛球 換 🦴3 份。<br>
          5. ♨️ <b>犬湯溫泉泡湯</b>：蓋好「犬湯溫泉」泡湯領點心（🐾2 換 🦴2 份）。
        </div>
      </div>
      <div class="cardPanel">
        <b>⚡ 快速現場補給（免跑建築）</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          <button id="btnQuickSnackMeat" class="mBtn amber ${hasMarket ? "" : "poor"}" type="button">🍖15 買 3 零食 ${hasMarket ? "" : "(需市集)"}</button>
          <button id="btnQuickSnackFur" class="mBtn jade ${(hasKennel || hasOnsen) ? "" : "poor"}" type="button">🐾2 換 3 零食 ${(hasKennel || hasOnsen) ? "" : "(需狗窩/溫泉)"}</button>
        </div>
      </div>
    `;
    UI.openModal("🦴 叫工零食指南與補給", html, (body) => {
      UI.onTap(body.querySelector("#btnQuickSnackMeat"), () => {
        if (!hasMarket) { UI.toast("請先在犬村「🏗️ 建設 → 🛏️ 民生社區」蓋好【🏮 犬村市集】！"); return; }
        if (save.res.meat < 15) { UI.toast("鮮肉不足 🍖15"); return; }
        save.res.meat -= 15; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 已買入 3 份零食！"); openSnackGuideModal();
      });
      UI.onTap(body.querySelector("#btnQuickSnackFur"), () => {
        if (!hasKennel && !hasOnsen) { UI.toast("請先在犬村蓋好【🏠 豪華狗窩】或【♨️ 犬湯溫泉】！"); return; }
        if (save.res.fur < 2) { UI.toast("毛球不足 🐾2"); return; }
        save.res.fur -= 2; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 已用毛球換到 3 份零食！"); openSnackGuideModal();
      });
    });
  }

  function ensureDogInVillage(heroId, bx, by) {
    let d = save.dogsVillage.find(x => x.heroId === heroId);
    let sx = Math.round(bx), sy = Math.round(by + 2);
    if (!VIL.isWalkable(save, sx, sy)) { sx = 15; sy = 16; }
    if (!d) {
      d = { heroId, x: sx, y: sy, vx: Math.random() < 0.5 ? 0.55 : -0.55, fightTimer: 0, demonAfterglow: 0, actState: "walk", actLabel: "" };
      save.dogsVillage.push(d);
    } else {
      d.x = sx; d.y = sy; d.actState = "walk"; d.tx = null; d.ty = null;
    }
    return d;
  }

  function recallWorkerWithSnack(bObj, onReopen) {
    if (!bObj || !bObj.workerId) return;
    const h = D.heroes.find(x => x.id === bObj.workerId);
    const def = D.buildings.find(x => x.id === bObj.id);
    if ((save.res.snacks || 0) < 1) {
      UI.toast("🦴 零食不足！可去【🏮犬村市集】或【🏠豪華狗窩】兌換，或打關卡里程碑獲得！");
      return;
    }
    save.res.snacks--;
    bObj.workerState = "working";
    bObj.slackGrace = 150;
    bObj.slackReason = "";
    AUD.playSfx("coin");
    if (VIL.triggerUpgradeFx && def) VIL.triggerUpgradeFx(bObj.x, bObj.y, def.w, def.h, false);
    persist(); renderHudAndDocks(true);
    const msg = `🦴 聞到肉乾香！【${h ? h.name : "武將"}】秒速衝回【${def ? def.name : "工坊"}】乖乖開工！`;
    pushLog(msg);
    UI.toast(msg, 4600);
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
    b.slackReason = SLACK_REASONS[Math.floor(Math.random() * SLACK_REASONS.length)];
    ensureDogInVillage(b.workerId, b.x, b.y);
    persist(); renderHudAndDocks(true);
    const msg = `🐟 抓包！【${h ? h.name : "武將"}】從【${def ? def.name : "工坊"}】${b.slackReason}去了！快餵🦴零食叫回來！`;
    pushLog(msg);
    UI.toast(msg, 5200);
  }

  function makeGarrisonBarHtml(bObj) {
    if (!bObj) return "";
    const def = D.buildings.find(x => x.id === bObj.id);
    if (!def || !def.canGarrison) return "";
    const h = bObj.workerId ? D.heroes.find(x => x.id === bObj.workerId) : null;
    const isSlacking = !!(h && bObj.workerState === "slacking");
    const isFav = !!(h && h.favBuilding === bObj.id);
    const busySet = new Set(save.buildings.filter(x => x.uid !== bObj.uid && x.workerId).map(x => x.workerId));
    const options = D.heroes.map(x => {
      const busy = busySet.has(x.id);
      const favMark = x.favBuilding === bObj.id ? "★擅長 " : "";
      return `<option value="${x.id}" ${x.id === bObj.workerId ? "selected" : ""} ${busy ? "disabled" : ""}>${favMark}${x.fullName}${busy ? " (值班中)" : ""}</option>`;
    }).join("");

    return `
      <div class="garrisonBar ${isSlacking ? "slacking" : ""}">
        <div class="cardRow">
          <div>
            <b>👷 駐守武將：${h ? `${h.fullName}` : "（未指派）"}</b>
            ${isFav ? `<span class="equippedTag">★擅長+30%</span>` : ""}
            <div style="font-size:11.5px;margin-top:2px;color:${isSlacking ? "#ffbab0" : "#8effc7"}">
              ${!h ? "⚠️ 尚未指派駐守武將，請從下方挑選一位進駐開工！" : (isSlacking ? `🐟 偷懶中（${bObj.slackReason || "溜出去閒晃"}）！設施暫停營業！` : "🟢 乖乖開工中，設施可正常使用")}
            </div>
          </div>
          ${isSlacking ? `<button id="btnSnackRecall" class="mBtn amber" type="button">🦴 餵零食叫回 (🦴${Math.floor(save.res.snacks || 0)})</button>` : ""}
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
      bObj.workerId = nextId || null;
      bObj.workerState = "working";
      bObj.slackGrace = 90;
      bObj.slackReason = "";
      AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
      const nh = nextId ? D.heroes.find(x => x.id === nextId) : null;
      UI.toast(nh ? `👷 已指派【${nh.fullName}】進駐開工！` : "已取消此建築駐守");
      if (typeof onReopen === "function") onReopen();
    });
  }

  function isFacilityBlocked(bObj, requiredId) {
    if (!bObj) {
      if (requiredId) {
        const reqDef = D.buildings.find(x => x.id === requiredId);
        UI.toast(`🏗️ 請先在犬村點「🏗️ 建設」蓋好【${reqDef ? reqDef.ico + reqDef.name : "對應工坊"}】才能使用此功能！`, 4400);
        return true;
      }
      return false;
    }
    const def = D.buildings.find(x => x.id === bObj.id);
    if (!def || !def.canGarrison) return false;
    if (!bObj.workerId) {
      UI.toast(`⚠️ 【${def.name}】沒有駐守武將！請先在上方指派一位武將進駐開工！`);
      return true;
    }
    if (bObj.workerState === "slacking") {
      const h = D.heroes.find(x => x.id === bObj.workerId);
      UI.toast(`🐟 【${h ? h.name : "駐守武將"}】偷跑出去摸魚了！設施暫停，快按上方「🦴 餵零食叫回」開工！`, 4800);
      return true;
    }
    return false;
  }

  function stepVillage(dt) {
    save.daySec += dt;
    const cookMul = 1 + (getLifeSkillInfo("cook").lv - 1) * 0.22;
    const govMul = 1 + (getLifeSkillInfo("govern").lv - 1) * 0.12;
    const prosMul = 1 + computeVillageProsperity().tier.bonus;
    const dormCnt = save.buildings.filter(b => b.id === "dorm").length;
    const slackRate = Math.max(0.0018, 0.0055 - dormCnt * 0.0012);

    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      if (b.slackGrace > 0) b.slackGrace = Math.max(0, b.slackGrace - dt);
      const working = !def.canGarrison || (b.workerId && b.workerState === "working");
      if (working) {
        const wh = b.workerId ? D.heroes.find(x => x.id === b.workerId) : null;
        const favMul = (wh && wh.favBuilding === b.id) ? 1.30 : 1.0;
        b.pending += (def.rate * b.lv * (b.id === "bbq" ? cookMul : 1) * govMul * prosMul * favMul / 60) * dt;
      }
      // 在犬村畫面時，駐守武將偶爾會偷溜出去摸魚（保留主公府不摸魚避免無法拓荒，其餘工坊會偷懶！）
      if (screen === "village" && def.canGarrison && b.id !== "hall" && b.id !== "market" && b.workerId && b.workerState === "working" && (b.slackGrace || 0) <= 0) {
        const curSlacking = save.buildings.filter(x => x.workerState === "slacking").length;
        if (curSlacking < 2 && Math.random() < dt * slackRate) {
          b.workerState = "slacking";
          b.slackReason = SLACK_REASONS[Math.floor(Math.random() * SLACK_REASONS.length)];
          ensureDogInVillage(b.workerId, b.x, b.y);
          const wh = D.heroes.find(x => x.id === b.workerId);
          const msg = `🐟 摸魚警報！【${wh ? wh.name : "武將"}】從【${def.name}】${b.slackReason}去了！餵🦴零食叫回開工！`;
          pushLog(msg);
          UI.toast(msg, 4800);
        }
      }
    }

    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    const phaseNow = VIL.getDayPhase(save.daySec);

    function findNearestWalkable(sx, sy) {
      const ix = Math.round(sx), iy = Math.round(sy);
      if (VIL.isWalkable(save, ix, iy)) return { x: ix, y: iy };
      for (let rad = 1; rad <= 6; rad++) {
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (VIL.isWalkable(save, ix + dx, iy + dy)) return { x: ix + dx, y: iy + dy };
          }
        }
      }
      return { x: 15, y: 16 };
    }

    function pickDogGoal(dog) {
      const goals = [];
      // 1) 造訪已蓋好的特色建築周邊（站在門口可走空地上做對應活動！）
      for (const b of save.buildings) {
        const def = D.buildings.find(x => x.id === b.id);
        if (!def) continue;
        const spots = [
          [b.x + Math.floor(def.w / 2), b.y + def.h],
          [b.x - 1, b.y + Math.floor(def.h / 2)],
          [b.x + def.w, b.y + Math.floor(def.h / 2)]
        ].filter(([cx, cy]) => VIL.isWalkable(save, cx, cy));
        if (!spots.length) continue;
        const [gx, gy] = spots[Math.floor(Math.random() * spots.length)];
        if (b.id === "bbq") goals.push({ x: gx, y: gy, label: "🍖聞烤肉", w: 3 });
        else if (b.id === "teahouse") goals.push({ x: gx, y: gy, label: "🍵品茶", w: 3 });
        else if (b.id === "onsen") goals.push({ x: gx, y: gy, label: "♨️想泡湯", w: 3 });
        else if (b.id === "market") goals.push({ x: gx, y: gy, label: "🛍️逛市集", w: 3 });
        else if ((b.id === "dorm" || b.id === "kennel") && phaseNow.isNight) goals.push({ x: gx, y: gy, label: "💤打盹", w: 5 });
        else if (b.id === "academy") goals.push({ x: gx, y: gy, label: "📜看兵書", w: 2 });
        else if (b.id === "forge") goals.push({ x: gx, y: gy, label: "⚒️看打鐵", w: 2 });
      }
      // 2) 抽樣探索湖畔沙灘、青玉廣場練武、花樹下賞花、馬路巡村（全部嚴格過濾 isWalkable 絕不踩進池塘！）
      for (let t = 0; t < 18; t++) {
        const rx = tier.min + Math.floor(Math.random() * tier.size);
        const ry = tier.min + Math.floor(Math.random() * tier.size);
        if (!VIL.isWalkable(save, rx, ry)) continue;
        const tt = VIL.getTileType(save, rx, ry);
        const adjPond = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => VIL.getTileType(save, rx + dx, ry + dy) === "pond");
        const propHere = (save.villageProps || {})[`${rx},${ry}`];
        if (adjPond) goals.push({ x: rx, y: ry, label: tt === "wood" ? "🎣看鯉魚" : "🏖️看湖吹風", w: 3 });
        else if (tt === "plaza") goals.push({ x: rx, y: ry, label: "⚔️練武", w: 3 });
        else if (propHere === "peach") goals.push({ x: rx, y: ry, label: "🌸賞桃花", w: 3 });
        else if (propHere === "bamboo" || propHere === "pine") goals.push({ x: rx, y: ry, label: "🎋樹下乘涼", w: 2 });
        else if (tt === "path") goals.push({ x: rx, y: ry, label: "🚶巡視犬村", w: 2 });
        else if (tt === "petal") goals.push({ x: rx, y: ry, label: "🌼聞花香", w: 2 });
      }
      if (!goals.length) {
        const fb = findNearestWalkable(15, 16);
        return { x: fb.x, y: fb.y, label: "🚶散步" };
      }
      const totW = goals.reduce((s, g) => s + (g.w || 1), 0);
      let pick = Math.random() * totW;
      for (const g of goals) { pick -= (g.w || 1); if (pick <= 0) return g; }
      return goals[0];
    }

    for (let i = 0; i < save.dogsVillage.length; i++) {
      const a = save.dogsVillage[i];
      if (a.demonAfterglow > 0) a.demonAfterglow = Math.max(0, a.demonAfterglow - dt);
      if (a.fightTimer > 0) { a.fightTimer -= dt; continue; }

      // 若舊存檔或剛蓋屋導致卡在池塘／屋內，立即平滑救回最近岸邊或道路！
      if (!VIL.isWalkable(save, Math.floor(a.x + 0.5), Math.floor(a.y + 0.5))) {
        const safe = findNearestWalkable(a.x, a.y);
        a.x = safe.x; a.y = safe.y; a.tx = null; a.ty = null;
      }

      if (a.actState === "idle") {
        a.actTimer = (a.actTimer || 0) - dt;
        if (a.actTimer <= 0) {
          const g = pickDogGoal(a);
          a.tx = g.x; a.ty = g.y; a.nextLabel = g.label;
          a.actState = "walk"; a.actLabel = ""; a.stuckT = 0;
        }
      } else {
        if (a.tx == null || a.ty == null) {
          const g = pickDogGoal(a);
          a.tx = g.x; a.ty = g.y; a.nextLabel = g.label; a.actState = "walk"; a.stuckT = 0;
        }
        const dx = a.tx - a.x, dy = a.ty - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.22) {
          a.actState = "idle";
          a.actLabel = a.nextLabel || "🍵歇息";
          a.actTimer = 4.2 + Math.random() * 4.5;
        } else {
          const curTile = VIL.getTileType(save, Math.floor(a.x + 0.5), Math.floor(a.y + 0.5));
          const spd = (curTile === "path" || curTile === "plaza" || curTile === "wood") ? 1.15 : 0.85;
          const stepX = (dx / dist) * spd * dt;
          const stepY = (dy / dist) * spd * dt;
          if (Math.abs(stepX) > 0.002) a.vx = stepX >= 0 ? 0.6 : -0.6;

          const nx = a.x + stepX, ny = a.y + stepY;
          if (VIL.isWalkable(save, Math.floor(nx + 0.5), Math.floor(ny + 0.5))) {
            a.x = nx; a.y = ny; a.stuckT = 0;
          } else if (VIL.isWalkable(save, Math.floor(nx + 0.5), Math.floor(a.y + 0.5))) {
            a.x = nx; a.stuckT = (a.stuckT || 0) + dt * 0.4;
          } else if (VIL.isWalkable(save, Math.floor(a.x + 0.5), Math.floor(ny + 0.5))) {
            a.y = ny; a.stuckT = (a.stuckT || 0) + dt * 0.4;
          } else {
            // 前方遇到池塘或建築阻擋，立刻優雅轉彎換下一個目的地！
            a.stuckT = (a.stuckT || 0) + dt;
          }
          if ((a.stuckT || 0) > 1.2) {
            const g = pickDogGoal(a);
            a.tx = g.x; a.ty = g.y; a.nextLabel = g.label; a.stuckT = 0;
          }
        }
      }

      for (let j = i + 1; j < save.dogsVillage.length; j++) {
        const b = save.dogsVillage[j];
        const ha = D.heroes.find(x => x.id === a.heroId), hb = D.heroes.find(x => x.id === b.heroId);
        if (ha && hb && (ha.rival === hb.id || hb.rival === ha.id || a.demonAfterglow > 0) && Math.hypot(a.x - b.x, a.y - b.y) < 0.7 && Math.random() < dt * 0.08) {
          a.fightTimer = b.fightTimer = 4.2; save.res.fur += 2;
          pushLog(`💥 ${ha.name} 與 ${hb.name} 狹路開打，掉出 🐾+2 毛球！`);
        }
      }
    }
  }

  function startPlaceBuilding(bId, moveUid, costW, costM) {
    brushMode = null;
    const def = D.buildings.find(x => x.id === bId);
    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    const ex = moveUid ? save.buildings.find(b => b.uid === moveUid) : null;
    placeMode = { bId, moveUid: moveUid || null, gx: ex ? ex.x : tier.min + 2, gy: ex ? ex.y : tier.min + 2, costW: costW || 0, costM: costM || 0 };
    document.getElementById("buildDrawer").classList.add("hidden");
    document.getElementById("placeBannerTxt").textContent = moveUid ? `📦 搬移【${def.name}】：點新空地預覽後確認` : `🏗️ 放置【${def.name} (${def.w}×${def.h})】：點綠地後確認`;
    document.getElementById("placeBanner").classList.remove("hidden");
    UI.closeModal();
  }

  function startBrushPaint(brushId) {
    placeMode = null;
    const br = D.VILLAGE_BRUSHES.find(x => x.id === brushId);
    if (!br) return;
    brushMode = br;
    document.getElementById("buildDrawer").classList.add("hidden");
    document.getElementById("placeBannerTxt").textContent = `🖌️ 連續點塗【${br.ico}${br.name}】(🪵${br.wood}/格)：直接點空地鋪設，按✕結束`;
    document.getElementById("placeBanner").classList.remove("hidden");
    UI.toast(`🖌️ 已切換筆刷：${br.ico}${br.name}，直接點選地圖格子即可連續鋪設！`);
  }

  function confirmPlaceBuilding() {
    if (brushMode) {
      brushMode = null;
      document.getElementById("placeBanner").classList.add("hidden");
      UI.toast("✅ 結束鋪路／種樹模式");
      return;
    }
    if (!placeMode) return;
    const def = D.buildings.find(x => x.id === placeMode.bId);
    if (!VIL.canPlaceBuilding(save, def, placeMode.gx, placeMode.gy, placeMode.moveUid)) { UI.toast("🚫 空間不足或重疊！"); return; }
    if (placeMode.moveUid) {
      const b = save.buildings.find(x => x.uid === placeMode.moveUid);
      if (b) { b.x = placeMode.gx; b.y = placeMode.gy; }
      UI.toast(`📦 【${def.name}】搬家完成！`);
    } else {
      if (save.res.wood < placeMode.costW || save.res.meat < placeMode.costM) { UI.toast("資源不足"); return; }
      save.res.wood -= placeMode.costW; save.res.meat -= placeMode.costM;
      // 自動指派一位尚未值班且最擅長該建築的武將進駐開工！
      const busySet = new Set(save.buildings.map(x => x.workerId).filter(Boolean));
      const freeHero = def.canGarrison
        ? (D.heroes.find(h => h.favBuilding === def.id && !busySet.has(h.id)) || D.heroes.find(h => !busySet.has(h.id)))
        : null;
      save.buildings.push({
        uid: "b_" + Date.now() + "_" + Math.floor(Math.random() * 99),
        id: def.id, x: placeMode.gx, y: placeMode.gy, lv: 1, pending: 0,
        workerId: freeHero ? freeHero.id : null, workerState: "working", slackGrace: 100, slackReason: ""
      });
      UI.toast(`🏗️ 蓋好【${def.name}】！${freeHero ? `👷 ${freeHero.name} 已自動進駐開工！` : ""}`);
    }
    AUD.playSfx("coin"); placeMode = null;
    document.getElementById("placeBanner").classList.add("hidden");
    persist(); renderHudAndDocks(true);
  }

  function renderBuildDrawer() {
    const el = document.getElementById("buildDrawer");
    const tabsHtml = `
      <div class="buildDrawerTabs">
        <button class="buildTabBtn ${buildDrawerTab === "core" ? "active" : ""}" data-btab="core" type="button">🏛️ 軍政核心</button>
        <button class="buildTabBtn ${buildDrawerTab === "civic" ? "active" : ""}" data-btab="civic" type="button">🛏️ 民生社區</button>
        <button class="buildTabBtn ${buildDrawerTab === "brush" ? "active" : ""}" data-btab="brush" type="button">🛣️ 鋪路種樹</button>
      </div>
    `;

    let bodyHtml = "";
    if (buildDrawerTab === "brush") {
      bodyHtml = `<div class="brushGrid">${D.VILLAGE_BRUSHES.map(br => `
        <button class="brushBtn ${brushMode && brushMode.id === br.id ? "active" : ""}" data-brush="${br.id}" type="button">
          <span style="font-size:18px">${br.ico}</span>
          <span>${br.name}</span>
          <small style="color:#ffe084">${br.wood ? `🪵${br.wood}` : "免費"}${br.pros ? ` · 🏙️+${br.pros}` : ""}</small>
        </button>
      `).join("")}</div>`;
    } else {
      const list = D.buildings.filter(d => d.cat === buildDrawerTab);
      bodyHtml = list.map(def => {
        const ex = !def.multi ? save.buildings.find(b => b.id === def.id) : null;
        const builtCnt = save.buildings.filter(b => b.id === def.id).length;
        const cw = ex ? def.wood * ex.lv : def.wood, cm = ex ? def.meat * ex.lv : def.meat;
        const ok = save.res.wood >= cw && save.res.meat >= cm;
        const badge = def.multi ? `(已蓋${builtCnt}棟 · ${def.w}×${def.h})` : (ex ? `Lv.${ex.lv}→${ex.lv + 1}` : `(${def.w}×${def.h} 自由選位)`);
        return `<button class="bShopCard ${ok ? "canAfford" : "poor"}" data-bid="${def.id}" type="button">
          <b>${def.ico} ${def.name} ${badge}</b>
          <small>${def.desc}</small>
          <small style="color:#ffe084">🪵${cw} 🍖${cm} · 🏙️繁榮+${def.prosperity}</small>
        </button>`;
      }).join("");
    }

    el.innerHTML = tabsHtml + bodyHtml;
    el.querySelectorAll("[data-btab]").forEach(btn => UI.onTap(btn, () => { buildDrawerTab = btn.dataset.btab; renderBuildDrawer(); }));
    el.querySelectorAll("[data-brush]").forEach(btn => UI.onTap(btn, () => startBrushPaint(btn.dataset.brush)));
    el.querySelectorAll("[data-bid]").forEach(btn => {
      UI.onTap(btn, () => {
        const def = D.buildings.find(x => x.id === btn.dataset.bid);
        const ex = !def.multi ? save.buildings.find(b => b.id === def.id) : null;
        const cw = ex ? def.wood * ex.lv : def.wood, cm = ex ? def.meat * ex.lv : def.meat;
        if (save.res.wood < cw || save.res.meat < cm) { UI.toast("木材或鮮肉不足！"); return; }
        if (ex) {
          save.res.wood -= cw; save.res.meat -= cm; ex.lv++; AUD.playSfx("coin");
          const evolved = ex.lv === 3;
          if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(ex.x, ex.y, def.w, def.h, evolved);
          persist(); renderBuildDrawer(); renderHudAndDocks(true);
          UI.toast(evolved ? `✨ 【${def.name}】升至 Lv.3！解鎖終極豪華外觀！` : `${def.name} 升至 Lv.${ex.lv}`);
        } else startPlaceBuilding(def.id, null, cw, cm);
      });
    });
  }

  function buildingUpgradeCost(bObj) {
    const def = D.buildings.find(x => x.id === bObj.id);
    return { def, w: def.wood * bObj.lv, m: def.meat * bObj.lv };
  }
  function makeBuildingUpgradeBtnHtml(bObj) {
    if (!bObj) return "";
    const { def, w, m } = buildingUpgradeCost(bObj);
    const ok = save.res.wood >= w && save.res.meat >= m;
    const evolveHint = (!def.multi && bObj.lv === 2) ? "✨進階外觀" : "";
    return `<button id="btnUpBldg" class="mBtn jade ${ok ? "" : "poor"}" type="button">⬆️ 升Lv.${bObj.lv + 1}${evolveHint} (🪵${w} 🍖${m})</button>`;
  }
  function bindBuildingUpgradeBtn(body, bObj, onReopen) {
    const btn = body.querySelector("#btnUpBldg");
    if (!btn || !bObj) return;
    UI.onTap(btn, () => {
      const { def, w, m } = buildingUpgradeCost(bObj);
      if (save.res.wood < w || save.res.meat < m) { UI.toast(`需要 🪵${w} 木材 ＋ 🍖${m} 鮮肉！`); return; }
      save.res.wood -= w; save.res.meat -= m; bObj.lv++; AUD.playSfx("coin");
      const evolved = !def.multi && bObj.lv === 3;
      if (VIL.triggerUpgradeFx) VIL.triggerUpgradeFx(bObj.x, bObj.y, def.w, def.h, evolved);
      persist(); renderHudAndDocks(true);
      UI.toast(evolved ? `✨ 【${def.name}】升至 Lv.3！解鎖終極豪華外觀！` : `⬆️ 【${def.name}】升至 Lv.${bObj.lv}！`);
      if (typeof onReopen === "function") onReopen();
    });
  }

  // 新民生建築專屬視窗（宿舍／溫泉／市集／茶亭：可駐守、可買零食、可拆除都更！）
  function openCivicBuildingModal(bObj) {
    const def = D.buildings.find(x => x.id === bObj.id);
    if (!def) return;
    const pros = computeVillageProsperity();
    const refundW = Math.round(def.wood * 0.6);
    let extraActionHtml = "";
    if (bObj.id === "market") {
      extraActionHtml = `
        <div class="cardPanel" style="border-color:#ffe084">
          <b>🏮 犬村市集・零食與商貿補給（現有 🦴${Math.floor(save.res.snacks || 0)} 份零食）</b>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
            <button id="btnBuySnackMeat" class="mBtn amber" type="button">🦴 買 3 份零食 (🍖15)</button>
            <button id="btnBuySnackWood" class="mBtn jade" type="button">🦴 買 3 份零食 (🪵18)</button>
          </div>
        </div>
      `;
    } else if (bObj.id === "onsen") {
      extraActionHtml = `
        <div class="cardPanel" style="border-color:#78f0d8">
          <div class="cardRow">
            <div><b>♨️ 溫泉點心台</b><br><small>泡湯附贈免費 🦴零食＋撫平全村暴躁情緒</small></div>
            <button id="btnOnsenSnack" class="mBtn jade" type="button">♨️ 泡湯領零食 (🐾2)</button>
          </div>
        </div>
      `;
    } else if (bObj.id === "dorm") {
      const dormCnt = save.buildings.filter(x => x.id === "dorm").length;
      extraActionHtml = `
        <div class="cardPanel" style="border-color:#ffd88c">
          <b>🛏️ 宿舍加成：目前共 ${dormCnt} 棟宿舍</b><br>
          <small style="color:#d6cab4">每蓋 1 棟武將宿舍大幅降低全村武將偷懶摸魚機率，並提升城市繁榮度！</small>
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
        if (save.res.meat < 15) { UI.toast("鮮肉不足 🍖15"); return; }
        save.res.meat -= 15; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 購得 3 份叫工零食！"); openCivicBuildingModal(bObj);
      });
      const bsw = body.querySelector("#btnBuySnackWood");
      if (bsw) UI.onTap(bsw, () => {
        if (save.res.wood < 18) { UI.toast("木材不足 🪵18"); return; }
        save.res.wood -= 18; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 購得 3 份叫工零食！"); openCivicBuildingModal(bObj);
      });
      const osn = body.querySelector("#btnOnsenSnack");
      if (osn) UI.onTap(osn, () => {
        if (isFacilityBlocked(bObj)) return;
        if (save.res.fur < 2) { UI.toast("毛球不足 🐾2"); return; }
        save.res.fur -= 2; save.res.snacks = (save.res.snacks || 0) + 2; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("♨️ 泡湯舒暢！領取 🦴+2 零食！"); openCivicBuildingModal(bObj);
      });
    });
  }

  // ==================== ⚒️ 百煉鍛造坊（必須先在關卡打到製作圖才會開放鍛造！） ====================
  function rollForgedEquipmentFromUnlocked() {
    const sk = getLifeSkillInfo("smith");
    const unlockedTpls = D.EQUIP_TEMPLATES.filter(t => save.blueprints.includes(t.id));
    const poolBase = unlockedTpls.length ? unlockedTpls : D.EQUIP_TEMPLATES.filter(t => t.starter);

    const legC = Math.min(36, 6 + (sk.lv - 1) * 7.5), epicC = Math.min(44, 18 + (sk.lv - 1) * 7);
    const r = Math.random() * 100;
    const prefRar = r < legC ? "legend" : (r < legC + epicC ? "epic" : (r < 76 ? "rare" : "common"));
    const byRar = poolBase.filter(t => t.rarity === prefRar);
    const tpl = (byRar.length ? byRar : poolBase)[Math.floor(Math.random() * (byRar.length ? byRar.length : poolBase.length))];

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
      const d = b - a, fmt = v => pct ? `${Math.round(v * 100)}%` : `${v}`;
      const cls = d > 0 ? "diffUp" : (d < 0 ? "diffDown" : "diffEq");
      return `<div>${lbl}：${fmt(a)} → <b>${fmt(b)}</b> <span class="${cls}">(${d > 0 ? "+" + fmt(d) : (d < 0 ? fmt(d) : "持平")})</span></div>`;
    };
    const salvageIron = newItem.rarity === "legend" ? 18 : (newItem.rarity === "epic" ? 12 : 7);

    UI.openModal(`⚖️ 鍛造出同名裝備・新舊對比！`, `
      <div class="cmpGrid">
        <div class="cmpBox"><b>📦 倉庫舊裝 (★${oldItem.star})</b><div style="font-size:11.5px;margin-top:4px">${renderAffixHtml(oldItem)}</div></div>
        <div class="cmpBox newOne"><b>✨ 剛出爐新裝 (★1)</b><div style="font-size:11.5px;margin-top:4px">${renderAffixHtml(newItem)}</div></div>
      </div>
      <div class="cardPanel" style="font-size:12px">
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
        UI.toast(`🔨 已拆新裝，獲得 🔩+${salvageIron} 玄鐵！`);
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

    let bodyHtml = "";
    if (fTab === "bag") {
      const sortedBag = [...save.bag].sort((a, b) => {
        const ha = getItemHolder(a.uid) ? 1 : 0, hb = getItemHolder(b.uid) ? 1 : 0;
        if (ha !== hb) return ha - hb;
        const ord = { mythic: 0, legend: 1, epic: 2, rare: 3, common: 4 };
        return (ord[a.rarity] ?? 9) - (ord[b.rarity] ?? 9);
      });
      bodyHtml = `
        <div style="font-weight:800;color:#eab955;margin:6px 0">🎒 神兵倉庫（${sortedBag.length} 件｜🔥神話火種：${Math.floor(save.res.mythicCores || 0)}｜★5 絕世裝可昇華神話無雙！）</div>
        ${sortedBag.map(it => {
          const holder = getItemHolder(it.uid);
          const slotCfg = D.EQUIP_SLOTS[it.slot] || { name: "裝備" };
          const canAscend = it.rarity === "legend" && it.star >= 5;
          const rarTag = it.rarity === "mythic" ? `<span class="equippedTag" style="background:rgba(255,140,36,0.32);color:#ffd875;border-color:#ff9e38">🔥神話無雙</span>` : "";
          return `<div class="cardPanel rar-${it.rarity}" style="${holder ? "opacity:0.76" : ""}">
            <div class="cardRow">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
                ${renderEquipThumbHtml(it, false)}
                <div style="min-width:0">
                  <b>${it.name} ★${it.star}</b> <small>[${slotCfg.name}]</small> ${rarTag} ${holder ? `<span class="equippedTag">已裝備：${holder.name}</span>` : ""}<br>
                  <div style="font-size:11px;margin-top:2px">${renderAffixHtml(it)}</div>
                </div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end">
                ${canAscend
                  ? `<button class="mBtn amber" data-asc-eq="${it.uid}" type="button">🔥昇華神話 (🔥1 🔩30)</button>`
                  : (it.star < 5 ? `<button class="mBtn" data-up-eq="${it.uid}" type="button">升★ (🔩${8 * it.star})</button>` : `<span class="equippedTag">★滿</span>`)}
                ${!holder ? `<button class="mBtn danger" data-del-eq="${it.uid}" type="button">🔨拆</button>` : ""}
              </div>
            </div>
          </div>`;
        }).join("")}
      `;
    } else {
      bodyHtml = `
        <div style="font-weight:800;color:#eab955;margin:6px 0">📜 神兵製作圖圖鑑（已解鎖 ${unlockedCnt}/${totalBp}｜出征 W5/10/15/20 掉落！）</div>
        ${D.EQUIP_TEMPLATES.map(tpl => {
          const has = save.blueprints.includes(tpl.id);
          return `<div class="cardPanel rar-${tpl.rarity} ${has ? "" : "bpLocked"}">
            <div class="cardRow">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
                ${renderEquipThumbHtml(tpl, false)}
                <div style="min-width:0">
                  <b>${tpl.name}</b> <small>[${D.EQUIP_SLOTS[tpl.slot].name}]</small>
                  ${has ? `<span class="equippedTag">✅已解鎖可打造</span>` : `<span class="recBadge">🔒 掉落：${tpl.dropHint}</span>`}<br>
                  <small style="color:#d2c6ae">${tpl.desc}</small>
                </div>
              </div>
            </div>
          </div>`;
        }).join("")}
      `;
    }

    const html = `
      ${bObj ? makeGarrisonBarHtml(bObj) : `<div class="garrisonBar slacking"><b>🏗️ 尚未興建【⚒️ 百煉鍛造坊】</b><div style="font-size:11.5px;margin-top:2px;color:#ffbab0">目前僅可瀏覽倉庫與製作圖；請先在犬村點「🏗️ 建設」蓋好鍛造坊即可開爐打鐵與升星！</div></div>`}
      <div class="cardPanel">
        <div class="cardRow">
          <div>
            <b>⚒️ 工匠：【${sk.title} (Lv.${sk.lv})】</b>｜製作圖 <b>${unlockedCnt}/${totalBp}</b>｜🔥火種 <b>${Math.floor(save.res.mythicCores || 0)}</b><br>
            <small style="color:#b6aa92">只會打造已取得製作圖的裝備；★5 絕世裝可用【🔥神話火種】昇華神話無雙（主屬1.3×＋第3詞條）</small>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button id="btnDoForge" class="mBtn amber ${bObj ? "" : "poor"}" type="button">🔥 隨機鍛造 (🔩12 🪵8)</button>
            ${save.res.forgeTickets > 0 ? `<button id="btnTicketForge" class="mBtn purple ${bObj ? "" : "poor"}" type="button">🎫 鍛造券 (${save.res.forgeTickets})</button>` : ""}
            ${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveBldg" class="mBtn" type="button">📦 搬家</button>` : ""}
          </div>
        </div>
      </div>
      <div class="subTabs">
        <button class="subTabBtn ${fTab === "bag" ? "active" : ""}" data-ftab="bag" type="button">🎒 裝備倉庫 (${save.bag.length})</button>
        <button class="subTabBtn ${fTab === "bp" ? "active" : ""}" data-ftab="bp" type="button">📜 製作圖冊 (${unlockedCnt}/${totalBp})</button>
      </div>
      ${bodyHtml}
    `;
    UI.openModal("⚒️ 百煉鍛造坊・製作圖煉神兵", html, (body) => {
      body.querySelectorAll("[data-ftab]").forEach(b => UI.onTap(b, () => openForgeModal(bObj, b.dataset.ftab)));
      bindGarrisonBar(body, bObj, () => openForgeModal(bObj, fTab));
      const doForge = (useTicket) => {
        if (isFacilityBlocked(bObj, "forge")) return;
        if (useTicket) { if (save.res.forgeTickets <= 0) return; save.res.forgeTickets--; }
        else {
          if (save.res.iron < 12 || save.res.wood < 8) { UI.toast("需要 🔩12 玄鐵 ＋ 🪵8 木材！"); return; }
          save.res.iron -= 12; save.res.wood -= 8;
        }
        AUD.playSfx("forge"); addLifeXp("smith", 34);
        const newItem = rollForgedEquipmentFromUnlocked();
        const dup = save.bag.find(x => x.tplId === newItem.tplId);
        if (dup) { persist(); renderHudAndDocks(true); openDupCompareModal(dup, newItem, () => openForgeModal(bObj, "bag")); }
        else { save.bag.unshift(newItem); persist(); renderHudAndDocks(true); UI.toast(`🔥 依製作圖打造出【${newItem.ico}${newItem.name}】！`); openForgeModal(bObj, "bag"); }
      };
      UI.onTap(body.querySelector("#btnDoForge"), () => doForge(false));
      const tf = body.querySelector("#btnTicketForge"); if (tf) UI.onTap(tf, () => doForge(true));
      bindBuildingUpgradeBtn(body, bObj, () => openForgeModal(bObj, fTab));
      const mv = body.querySelector("#btnMoveBldg"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));

      body.querySelectorAll("[data-up-eq]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const it = save.bag.find(x => x.uid === btn.dataset.upEq);
        if (!it || it.star >= 5) { UI.toast("已滿 ★5"); return; }
        const cost = 8 * it.star;
        if (save.res.iron < cost) { UI.toast(`玄鐵不足 🔩${cost}`); return; }
        save.res.iron -= cost; it.star++; addLifeXp("smith", 20); AUD.playSfx("forge");
        persist(); renderHudAndDocks(true); UI.toast(`✨ 【${it.name}】升至 ★${it.star}！`); openForgeModal(bObj, "bag");
      }));
      body.querySelectorAll("[data-asc-eq]").forEach(btn => UI.onTap(btn, () => {
        if (isFacilityBlocked(bObj, "forge")) return;
        const it = save.bag.find(x => x.uid === btn.dataset.ascEq);
        if (!it || it.rarity !== "legend" || it.star < 5) return;
        if ((save.res.mythicCores || 0) < 1) { UI.toast("🔥 神話火種不足！通關「無雙霸主／煉獄魔潮」或於主公府軍功兌換！"); return; }
        if (save.res.iron < 30) { UI.toast("🔩 玄鐵不足 30！"); return; }
        save.res.mythicCores--; save.res.iron -= 30;
        it.rarity = "mythic";
        const usedKeys = new Set((it.random || []).map(r => r.key));
        const pool = D.AFFIX_POOL.filter(a => !usedKeys.has(a.key));
        if (pool.length) {
          const pick = pool.find(a => a.key === "atkPct") || pool[Math.floor(Math.random() * pool.length)];
          it.random = [...(it.random || []), { key: pick.key, val: pick.isInt ? pick.max : Number(pick.max.toFixed(2)) }];
        }
        addLifeXp("smith", 55); AUD.playSfx("demon");
        persist(); renderHudAndDocks(true);
        UI.toast(`🔥 神話降臨！【${it.name}】昇華為神話無雙金紅神兵（主屬1.3×＋第3頂配詞條）！`, 5200);
        openForgeModal(bObj, "bag");
      }));
      body.querySelectorAll("[data-del-eq]").forEach(btn => UI.onTap(btn, () => {
        const it = save.bag.find(x => x.uid === btn.dataset.delEq);
        if (!it) return;
        const got = it.rarity === "mythic" ? 32 : (it.rarity === "legend" ? 18 : (it.rarity === "epic" ? 12 : 7));
        save.bag = save.bag.filter(x => x.uid !== it.uid); save.res.iron += got; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🔨 拆除【${it.name}】獲得 🔩+${got}`); openForgeModal(bObj, "bag");
      }));
    });
  }

  // ==================== 🥋 武將培養大廳（全屬性數值＋篩選＋4槽配裝建議＋一鍵穿裝＋天賦樹） ====================
  function openHeroCultivateModal(bObj) {
    const sk = getLifeSkillInfo("scholar");
    const disc = 1 - Math.min(0.25, (sk.lv - 1) * 0.06);
    const roles = ["全部", "群攻", "碎盾", "破甲", "對空", "控場", "法師", "輔助"];
    const elems = ["全部", "fire", "ice", "wind", "earth", "thunder", "light"];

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
    const lvCost = Math.round((22 + st.metaLv * 16) * disc);
    const eqRec = save.equipped[h.id] || {};
    const lifeSk = D.LIFE_SKILLS[h.lifeSkill];

    const recItems = {};
    for (const slot of Object.keys(D.EQUIP_SLOTS)) {
      const cands = save.bag.filter(x => x.slot === slot && (!getItemHolder(x.uid) || getItemHolder(x.uid).id === h.id));
      cands.sort((a, b) => scoreEquipForHero(b, h) - scoreEquipForHero(a, h));
      recItems[slot] = cands[0] || null;
    }

    let bodySection = "";
    if (heroMgrTab === "stats") {
      const hasCasualArt = true; // 全 34 位名將 100% 皆有獨立犬村休閒便服！
      if (heroMgrSkin === "casual" && !hasCasualArt) heroMgrSkin = "battle";
      const showSrc = heroMgrSkin === "demon" ? h.imgDemon : (heroMgrSkin === "casual" ? h.imgCasual : h.imgBattle);
      bodySection = `
        <div class="heroShowcaseWrap">
          <div class="heroShowcaseFrame ${heroMgrSkin === "demon" ? "isDemon" : ""}">
            <img src="${showSrc}" alt="${h.fullName}" onerror="this.src='${h.imgBattle}'">
          </div>
          <div>
            <div style="font-size:15px;font-weight:900;color:#ffe699">${h.fullName} ${D.elemBadgeHtml(h.elem)}</div>
            <div style="font-size:12px;color:#e4d6bb;margin-top:3px">${h.role}・${rangeBadgeText(h)}｜培養 Lv.${st.metaLv}｜${lifeSk.name}</div>
            <div class="skinPillRow">
              <button class="skinPillBtn ${heroMgrSkin === "battle" ? "active" : ""}" data-hskin="battle" type="button">⚔️ 戰甲</button>
              <button class="skinPillBtn demonBtn ${heroMgrSkin === "demon" ? "active" : ""}" data-hskin="demon" type="button">🩸 魔化形態</button>
              ${hasCasualArt ? `<button class="skinPillBtn ${heroMgrSkin === "casual" ? "active" : ""}" data-hskin="casual" type="button">🏡 犬村便服</button>` : ""}
            </div>
            <div style="margin-top:7px">
              <button id="btnTrainLv" class="mBtn jade ${save.res.meat < lvCost ? "poor" : ""}" type="button">🍖 特訓升等 (🍖${lvCost})</button>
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
          <span><b>${h.fullName}</b> 9節點天賦（鮮肉 🍖${Math.floor(save.res.meat)}｜折扣 ${Math.round(disc * 100)}%）</span>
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
      ${bObj ? makeGarrisonBarHtml(bObj) : `<div class="garrisonBar slacking"><b>🏗️ 尚未興建【🔭 觀星演武院】</b><div style="font-size:11.5px;margin-top:2px;color:#ffbab0">目前可瀏覽屬性與換裝；請先在犬村點「🏗️ 建設」蓋好觀星演武院即可特訓升等與點天賦！</div></div>`}
      <div class="cardRow" style="margin-bottom:6px">
        <div class="subTabs" style="margin:0">
          <button class="subTabBtn ${heroMgrTab === "stats" ? "active" : ""}" data-htab="stats" type="button">📊 屬性＆裝備</button>
          <button class="subTabBtn ${heroMgrTab === "tree" ? "active" : ""}" data-htab="tree" type="button">🌳 9節點天賦樹</button>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveAcad" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
      </div>
      <div class="subTabs">${facTabs.map(ft => `<button class="subTabBtn ${heroMgrFaction === ft ? "active" : ""}" data-hfac="${ft}" type="button">${ft}</button>`).join("")}</div>
      <div class="subTabs">${roles.map(r => `<button class="subTabBtn ${heroMgrFilter === r ? "active" : ""}" data-hrole="${r}" type="button">${r}</button>`).join("")}</div>
      <div class="subTabs">${elems.map(el => `<button class="subTabBtn ${heroMgrElem === el ? "active" : ""}" data-helem="${el}" type="button">${el === "全部" ? "全屬性" : D.ELEMENTS[el].ico + D.ELEMENTS[el].name}</button>`).join("")}</div>
      <div class="subTabs">${filtered.map(x => `<button class="subTabBtn ${x.id === h.id ? "active" : ""}" data-hid="${x.id}" type="button">${D.ELEMENTS[x.elem].ico}${x.name} Lv.${save.heroLv[x.id] || 1}</button>`).join("") || "<small>無符合武將</small>"}</div>
      ${bodySection}
    `;
    UI.openModal(`🥋 武將培養・觀星演武院 (${sk.title})`, html, (body) => {
      body.querySelectorAll("[data-htab]").forEach(b => UI.onTap(b, () => { heroMgrTab = b.dataset.htab; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-hskin]").forEach(b => UI.onTap(b, () => { heroMgrSkin = b.dataset.hskin; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-hfac]").forEach(b => UI.onTap(b, () => { heroMgrFaction = b.dataset.hfac; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-hrole]").forEach(b => UI.onTap(b, () => { heroMgrFilter = b.dataset.hrole; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-helem]").forEach(b => UI.onTap(b, () => { heroMgrElem = b.dataset.helem; openHeroCultivateModal(bObj); }));
      body.querySelectorAll("[data-hid]").forEach(b => UI.onTap(b, () => { heroMgrId = b.dataset.hid; openHeroCultivateModal(bObj); }));
      bindGarrisonBar(body, bObj, () => openHeroCultivateModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openHeroCultivateModal(bObj));
      const mv = body.querySelector("#btnMoveAcad"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));

      const tr = body.querySelector("#btnTrainLv");
      if (tr) UI.onTap(tr, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        if (save.res.meat < lvCost) { UI.toast(`鮮肉不足 🍖${lvCost}`); return; }
        save.res.meat -= lvCost; save.heroLv[h.id] = st.metaLv + 1; addLifeXp("scholar", 28); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🥋 ${h.name} 升至 Lv.${st.metaLv + 1}！`); openHeroCultivateModal(bObj);
      });
      const autoBtn = body.querySelector("#btnAutoEquip");
      if (autoBtn) UI.onTap(autoBtn, () => {
        let changed = 0;
        for (const slot of Object.keys(D.EQUIP_SLOTS)) {
          const best = recItems[slot];
          if (best && save.equipped[h.id][slot] !== best.uid) { save.equipped[h.id][slot] = best.uid; changed++; }
        }
        persist(); AUD.playSfx("coin");
        UI.toast(changed ? `✨ 已為 ${h.name} 穿妥 ${changed} 件最佳神裝！` : "目前已是最佳配裝！");
        openHeroCultivateModal(bObj);
      });
      body.querySelectorAll("[data-pick-slot]").forEach(btn => UI.onTap(btn, () => openSlotEquipPicker(h, btn.dataset.pickSlot, bObj)));

      const picked = new Set(save.talents[h.id] || []);
      const byId = Object.fromEntries(h.tree.map(n => [n.id, n]));
      body.querySelectorAll("[data-nid]").forEach(b => UI.onTap(b, () => {
        if (isFacilityBlocked(bObj, "academy")) return;
        const node = byId[b.dataset.nid];
        if (picked.has(node.id)) { UI.toast(`✅ 已生效：${node.desc}`); return; }
        const ok = !node.req.length || (node.reqAny ? node.req.some(r => picked.has(r)) : node.req.every(r => picked.has(r)));
        if (!ok) { UI.toast("請先點亮上層前置節點"); return; }
        const c = Math.round(node.cost * disc);
        if (save.res.meat < c) { UI.toast(`鮮肉不足 🍖${c}`); return; }
        save.res.meat -= c; save.talents[h.id] = save.talents[h.id] || []; save.talents[h.id].push(node.id);
        addLifeXp("scholar", 25); AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast(`🌳 點亮【${node.name}】${node.desc}`); openHeroCultivateModal(bObj);
      }));
      const rs = body.querySelector("#btnResetTal");
      if (rs) UI.onTap(rs, () => {
        let ref = 0; (save.talents[h.id] || []).forEach(id => { if (byId[id]) ref += Math.round(byId[id].cost * disc); });
        save.res.meat += ref; save.talents[h.id] = []; persist(); renderHudAndDocks(true);
        UI.toast(`🔄 已退還 🍖${ref}`); openHeroCultivateModal(bObj);
      });
    });
  }

  function openSlotEquipPicker(hero, slotId, bObj) {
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
      if (un) UI.onTap(un, () => { save.equipped[hero.id][slotId] = null; persist(); openHeroCultivateModal(bObj); });
      body.querySelectorAll("[data-wear]").forEach(btn => UI.onTap(btn, () => {
        const uid = btn.dataset.wear;
        for (const h2 of D.heroes) if (save.equipped[h2.id][slotId] === uid) save.equipped[h2.id][slotId] = null;
        save.equipped[hero.id][slotId] = uid; AUD.playSfx("coin"); persist();
        UI.toast(`✅ 已為 ${hero.name} 換裝！`); openHeroCultivateModal(bObj);
      }));
    });
  }

  // 其他建築視窗：主公府（含軍功章換新製作圖！）、烤坊（動態剋屬便當！）、兵營、狗窩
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
          : `<b>🎉 已解鎖 32×32（1,024 格）無雙巨城！</b>`}
      </div>
      <div class="cardPanel" style="border-color:#ffe084">
        <b>🎖️ 防卡關・敗戰軍功章兌換（現有 🎖️${Math.floor(save.res.medals)}）</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          ${lockedBps.length ? `<button id="btnExBp" class="mBtn purple" type="button">📜 換1張未解鎖製作圖 (🎖️4)</button>` : ""}
          <button id="btnExTicket" class="mBtn amber" type="button">🎫 換免費鍛造券 (🎖️3)</button>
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
        if (save.res.wood < nxtT.costWood) { UI.toast("木材不足"); return; }
        save.res.wood -= nxtT.costWood; save.landTier++; addLifeXp("govern", 45); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast(`🌲 拓荒完成：${nxtT.label}`); openHallModal(bObj);
      });
      const ebp = body.querySelector("#btnExBp");
      if (ebp) UI.onTap(ebp, () => {
        if (save.res.medals < 4) { UI.toast("軍功章不足 4 枚"); return; }
        const pick = lockedBps[Math.floor(Math.random() * lockedBps.length)];
        save.res.medals -= 4; save.blueprints.push(pick.id); AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast(`📜 解鎖新製作圖：【${pick.ico}${pick.name}】！`); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExTicket"), () => {
        if (save.res.medals < 3) { UI.toast("軍功章不足 3 枚"); return; }
        save.res.medals -= 3; save.res.forgeTickets++; AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast("🎫 兌換成功！"); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExRes"), () => {
        if (save.res.medals < 2) { UI.toast("軍功章不足 2 枚"); return; }
        save.res.medals -= 2; save.res.meat += 35; save.res.iron += 25; AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
        UI.toast("📦 兌換成功！獲得 🍖35 🔩25"); openHallModal(bObj);
      });
      UI.onTap(body.querySelector("#btnExCore"), () => {
        if (save.res.medals < 8) { UI.toast("軍功章不足 8 枚"); return; }
        save.res.medals -= 8; save.res.mythicCores = (save.res.mythicCores || 0) + 1; AUD.playSfx("forge"); persist(); renderHudAndDocks(true);
        UI.toast("🔥 兌換成功！獲得 神話火種×1（可於鍛造坊將★5絕世裝昇華神話無雙）！"); openHallModal(bObj);
      });
    });
  }

  // 🍖 鮮肉烤坊：改為「動態剋屬和牛便當」（進戰鬥自動偵測當場最弱屬性，派 🛵柴犬外送員飆車送來！）
  function openBbqModal(bObj) {
    const sk = getLifeSkillInfo("cook");
    const pct = 20 + (sk.lv - 1) * 6;
    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🍖 炭火廚藝：【${sk.title} (Lv.${sk.lv})】</b><br><small>鮮肉烤坊 Lv.${bObj ? bObj.lv : 1}｜升至 Lv.3 進階和牛大酒樓！</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
        </div>
      </div>
      <div class="cardPanel" style="border-color:#ffd588">
        <div class="cardRow">
          <div>
            <b>🛵 預訂【動態剋屬和牛便當】(+${pct}% 剋傷)</b><br>
            <small style="color:#b6aa92">不用提前猜！出征時會自動分析你<b>當場打得最吃力的屬性</b>，由鄙視柴犬外送員沿路飆車送進戰場直接生效！</small><br>
            <small style="color:#86ffbd">目前狀態：${save.bentoPendingPct > 0 ? `✅ 已預訂（+${Math.round(save.bentoPendingPct * 100)}% 待外送）` : "尚未預訂"}</small>
          </div>
          <button id="btnOrderBento" class="mBtn amber" type="button">🍱 預訂外送 (🍖25)</button>
        </div>
      </div>
    `;
    UI.openModal("🍖 鮮肉烤坊・動態剋屬便當", html, (body) => {
      bindGarrisonBar(body, bObj, () => openBbqModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openBbqModal(bObj));
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnOrderBento"), () => {
        if (isFacilityBlocked(bObj)) return;
        if (save.res.meat < 25) { UI.toast("鮮肉不足 🍖25"); return; }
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
          <div><b>⛺ 護國兵營 Lv.${bObj ? bObj.lv : 1}（${sk.title}）</b><br><small>升至 Lv.3 進階石砌要塞兵營！上班延時 +${(sk.lv - 1) * 2}s</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">${makeBuildingUpgradeBtnHtml(bObj)}${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}</div>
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
      bindGarrisonBar(body, bObj, () => openBarracksModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openBarracksModal(bObj));
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnDrill"), () => {
        if (isFacilityBlocked(bObj)) return;
        if (save.res.meat < 20) { UI.toast("鮮肉不足 🍖20"); return; }
        save.res.meat -= 20; addLifeXp("drill", 40); AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("⛺ 全營特訓完畢！"); openBarracksModal(bObj);
      });
    });
  }

  function openKennelModal(bObj) {
    const html = `
      ${makeGarrisonBarHtml(bObj)}
      <div class="cardPanel">
        <div class="cardRow">
          <div><b>🐾 毛球兌換（現有 🐾${Math.floor(save.res.fur)}｜🦴零食 ${Math.floor(save.res.snacks || 0)}）</b><br><small>毛球換資源，或換【🦴叫工零食】專治摸魚武將！</small></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button id="btnSwapFur" class="mBtn amber" type="button">換肉鐵 (🐾4)</button>
            <button id="btnSwapSnack" class="mBtn jade" type="button">🦴換3零食 (🐾2)</button>
            ${makeBuildingUpgradeBtnHtml(bObj)}
            ${bObj ? `<button id="btnMoveB" class="mBtn" type="button">📦 搬家</button>` : ""}
          </div>
        </div>
      </div>
    `;
    UI.openModal("🏠 豪華狗窩・毛球兌換", html, (body) => {
      bindGarrisonBar(body, bObj, () => openKennelModal(bObj));
      bindBuildingUpgradeBtn(body, bObj, () => openKennelModal(bObj));
      const snkBtn = body.querySelector("#btnSwapSnack");
      if (snkBtn) UI.onTap(snkBtn, () => {
        if (save.res.fur < 2) { UI.toast("毛球不足 2 顆"); return; }
        save.res.fur -= 2; save.res.snacks = (save.res.snacks || 0) + 3; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🦴 兌換成功！獲得 3 份叫工零食！"); openKennelModal(bObj);
      });
      const mv = body.querySelector("#btnMoveB"); if (mv && bObj) UI.onTap(mv, () => startPlaceBuilding(bObj.id, bObj.uid));
      UI.onTap(body.querySelector("#btnSwapFur"), () => {
        if (save.res.fur < 4) { UI.toast("毛球不足 4 顆"); return; }
        save.res.fur -= 4; save.res.meat += 20; save.res.iron += 12; AUD.playSfx("coin");
        persist(); renderHudAndDocks(true); UI.toast("🐾 兌換成功！"); openKennelModal(bObj);
      });
    });
  }


  // ==================== 🎁 指定主公賜寶禮包碼系統（開發者生成 → 指定主公名號專屬兌換） ====================
  function encodeLordGift(lordName, tplId, star) {
    const payload = JSON.stringify({ n: (lordName || "").trim(), t: tplId, s: Number(star) || 5, k: Date.now() % 99999 });
    const bytes = new TextEncoder().encode(payload);
    let bin = "";
    bytes.forEach(b => bin += String.fromCharCode(b));
    return "SHIN-" + btoa(bin).replace(/=+$/g, "").split("+").join("-").split("/").join("_");
  }
  function decodeLordGift(code) {
    try {
      let s = (code || "").trim();
      if (!s.startsWith("SHIN-")) return null;
      s = s.slice(5).replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }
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
        <small style="color:#bfb49c">若禮包碼有指定主公名號，僅限對應主公可領取！</small>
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
      const keepCmdId = cmd.id;
      localStorage.removeItem(D.storageKey);
      devUnlocked = false;
      save = freshSave();
      save.lastAdminCmdId = keepCmdId;
      playerBoard = makeBoard(D.stages[0]);
      partnerBoard = makeBoard(D.stages[0]);
      persist();
      UI.closeModal(true);
      UI.toast(`🧨 收到【${fromTxt}】發出的跨裝置全清重置指令，存檔已歸零重開！`, 6000);
      checkFirstRunOnboarding();
      renderHudAndDocks(true);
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
          <span>💾 刪檔封測存檔 (${D.storageKey})</span>
          <button id="btnResetAll" class="mBtn danger" type="button">重開全新存檔</button>
        </div>
      `;
    } else if (tab === "wiki") {
      content = `
        <div class="devCard">
          <div class="devSecTitle"><span>🔥 五元素相剋循環表</span><small style="color:#86ffbd">打對 1.50× · 被剋 0.58×</small></div>
          <div style="font-size:13.5px;font-weight:900;text-align:center;padding:6px;background:rgba(0,0,0,0.35);border-radius:10px;color:#ffe699">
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
          <div class="devSecTitle"><span>🌋 10 大相鄰元素合成表</span><small style="color:#b8ae99">上下左右相鄰自動生效</small></div>
          <table class="wikiTable">
            <tr><th>組合</th><th>合成元素</th><th>實戰效果</th></tr>
            ${Object.entries(D.ELEM_COMBOS).map(([k, cb]) => {
              const [e1, e2] = k.split("+");
              return `<tr><td>${D.ELEMENTS[e1].ico}+${D.ELEMENTS[e2].ico}</td><td><b>${cb.ico}${cb.name}</b></td><td style="color:#ded3bc">${cb.desc.split("：")[1] || cb.desc}</td></tr>`;
            }).join("")}
          </table>
        </div>

        <div class="glossGrid">
          ${D.ENCYCLOPEDIA.map(e => `<div class="glossCard"><small style="color:#9beeff">${e.cat}</small><h4>${e.name}</h4><div>${e.desc}</div></div>`).join("")}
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
      bind("#btnResetAll", () => { if (!confirm("⚠️ 確定要【全部重置】嗎？所有存檔、武將、神兵裝備、製作圖與犬村進度都會永久清除！")) return; localStorage.removeItem(D.storageKey); devUnlocked = false; save = freshSave(); playerBoard = makeBoard(activeStage()); partnerBoard = makeBoard(activeStage()); persist(); UI.closeModal(); UI.toast("🧨 已全部重置，重新開始！"); checkFirstRunOnboarding(); renderHudAndDocks(true); });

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
              const medalsGot = playerBoard.wave >= 3 ? Math.max(2, Math.floor(playerBoard.wave * 0.8)) : 0;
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
            const medalsGot = playerBoard.wave >= 3 ? Math.max(2, Math.floor(playerBoard.wave * 0.8)) : 0;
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
  document.getElementById("topLeftInfo").addEventListener("click", (ev) => { if (ev.target && ev.target.closest && ev.target.closest("#btnSnackHelpPill")) openSnackGuideModal(); });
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
    if (isDrumTile(playerBoard, c, r)) { clearSelection(); UI.toast("🥁 這是本場隨機生成的【戰鼓攻速台】（無法放武將）！把武將擺在它周圍 8 格即可享 +30% 攻速、+15% 攻擊＋擴大反隱！"); return; }
    selCell = { c, r };
    openCellPopover(c, r, my);
  }
  document.getElementById("marchCanvas").addEventListener("click", handleMarchTap);

  UI.onTap(document.getElementById("btnWaveStart"), () => launchNextWave(false));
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

  VIL.bindInteractions(document.getElementById("villageCanvas"), (gx, gy, fx, fy) => {
    const tier = D.LAND_TIERS[Math.min(D.LAND_TIERS.length - 1, save.landTier || 0)];
    if (brushMode) {
      if (gx < tier.min || gx >= tier.max || gy < tier.min || gy >= tier.max) {
        UI.toast("🌲 這裡還沒拓荒！請先去主公府拓荒再鋪設。"); return;
      }
      const key = `${gx},${gy}`;
      if (brushMode.kind === "tile") {
        if (brushMode.wood > 0 && save.res.wood < brushMode.wood) { UI.toast(`木材不足 🪵${brushMode.wood}`); return; }
        if (brushMode.wood > 0) save.res.wood -= brushMode.wood;
        if (brushMode.val === "grass") delete save.villageTiles[key];
        else save.villageTiles[key] = brushMode.val;
      } else {
        const hitB = save.buildings.some(b => { const d = D.buildings.find(x => x.id === b.id); return d && gx >= b.x && gx < b.x + d.w && gy >= b.y && gy < b.y + d.h; });
        if (hitB) { UI.toast("🚫 建築物底下不能種樹喔！"); return; }
        if (brushMode.val === "") {
          delete save.villageProps[key];
        } else {
          if (brushMode.wood > 0 && save.res.wood < brushMode.wood) { UI.toast(`木材不足 🪵${brushMode.wood}`); return; }
          if (brushMode.wood > 0) save.res.wood -= brushMode.wood;
          save.villageProps[key] = brushMode.val;
        }
      }
      AUD.playSfx("coin"); persist(); renderHudAndDocks(true);
      return;
    }

    if (placeMode) {
      placeMode.gx = gx; placeMode.gy = gy;
      const def = D.buildings.find(x => x.id === placeMode.bId);
      const ok = VIL.canPlaceBuilding(save, def, gx, gy, placeMode.moveUid);
      document.getElementById("placeBannerTxt").textContent = ok ? `✅ 可放於 (${gx},${gy})，按右側確認！` : `🚫 (${gx},${gy}) 空間不足或重疊`;
      return;
    }

    // 優先檢查是否點到了正在外面偷懶摸魚的武將（直接餵零食叫回開工！）
    for (const b of save.buildings) {
      if (!b.workerId || b.workerState !== "slacking") continue;
      const dog = save.dogsVillage.find(d => d.heroId === b.workerId);
      if (dog && Math.hypot((fx != null ? fx : gx) - (dog.x + 0.5), (fy != null ? fy : gy) - (dog.y + 0.5)) <= 0.95) {
        recallWorkerWithSnack(b);
        return;
      }
    }

    for (const b of save.buildings) {
      const def = D.buildings.find(x => x.id === b.id);
      if (def && gx >= b.x && gx < b.x + def.w && gy >= b.y && gy < b.y + def.h) {
        if (b.id === "forge") openForgeModal(b, "bag");
        else if (b.id === "academy") openHeroCultivateModal(b);
        else if (b.id === "hall") openHallModal(b);
        else if (b.id === "bbq") openBbqModal(b);
        else if (b.id === "barracks") openBarracksModal(b);
        else if (b.id === "kennel") openKennelModal(b);
        else openCivicBuildingModal(b);
        return;
      }
    }
  });
  UI.onTap(document.getElementById("btnConfirmPlace"), confirmPlaceBuilding);
  UI.onTap(document.getElementById("btnCancelPlace"), () => { placeMode = null; brushMode = null; document.getElementById("placeBanner").classList.add("hidden"); });
  UI.onTap(document.getElementById("btnVilZoomIn"), () => UI.toast(`🔍 犬村縮放 ${Math.round(VIL.zoomBy(0.2) * 100)}%`));
  UI.onTap(document.getElementById("btnVilZoomOut"), () => UI.toast(`🔍 犬村縮放 ${Math.round(VIL.zoomBy(-0.2) * 100)}%`));
  UI.onTap(document.getElementById("btnVilZoomReset"), () => UI.toast(`🎯 視角已置中 (${Math.round(VIL.resetCam() * 100)}%)`));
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
      if (amt > 0) { save.res[def.resKey] = (save.res[def.resKey] || 0) + amt; if (b.id === "bbq" && amt >= 4) save.res.snacks = (save.res.snacks || 0) + 1; b.pending -= amt; tot += amt; }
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
        <button class="mBtn" id="qBbq" type="button">🍖 烤坊動態便當</button>
      </div>
      ${save.villageLogs.map(x => `<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08)">• ${x}</div>`).join("")}
    `, (body) => {
      UI.onTap(body.querySelector("#qForge"), () => openForgeModal(save.buildings.find(b => b.id === "forge"), "bag"));
      UI.onTap(body.querySelector("#qAcad"), () => openHeroCultivateModal(save.buildings.find(b => b.id === "academy")));
      UI.onTap(body.querySelector("#qHall"), () => openHallModal(save.buildings.find(b => b.id === "hall")));
      UI.onTap(body.querySelector("#qBbq"), () => openBbqModal(save.buildings.find(b => b.id === "bbq")));
    });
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
  checkFirstRunOnboarding();
  setTimeout(pollCloudAdminOnce, 1800);
  setInterval(pollCloudAdminOnce, 7000);
  requestAnimationFrame(loop);
})();
