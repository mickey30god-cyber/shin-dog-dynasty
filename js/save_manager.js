window.SHIN_SAVE = (function () {
  const D = window.SHIN_DATA;

  function makeBoard(stageForDrums) {
    const stUse = stageForDrums || (D.stages && D.stages[0]);
    const drums = (D.rollRandomDrums && stUse) ? D.rollRandomDrums(stUse) : [];
    return {
      hp: 20, maxHp: 20, gold: 210, wave: 0, running: false, paused: false, spawnLeft: 0, spawnTimer: 0, spawnQueue: [],
      autoNextTimer: 0, curWaveDef: null, lastLeakElem: null, lastLeakWave: 0,
      drumTiles: drums, drumCharge: 45, drumFlashT: 0,
      hitStopT: 0, shakeT: 0, shakeMag: 0, battleElapsed: 0, heroDmg: {},
      units: [], enemies: [], vfx: [], fxTexts: [],
      oilPuddles: [], burnZones: [], deliveries: [],
      comboLinks: [], activeCombos: [], activeBonds: [], bondedUids: new Set(),
      unitComboMap: new Map(), unitBondMap: new Map(),
      runCards: [], factionSkillCd: 0, repositionUid: null, pendingCardPick: false,
      leakShield: 0, cardRerollLeft: 0, barracksVow: false, groomSpdWaves: 0,
      elemDmgStats: { fire: { weak: 0, leaks: 0 }, ice: { weak: 0, leaks: 0 }, wind: { weak: 0, leaks: 0 }, earth: { weak: 0, leaks: 0 }, thunder: { weak: 0, leaks: 0 } },
      activeBentoElem: null, activeBentoPct: 0, bentoDelivered: false,
      claimedMilestones: {},
      runLoot: { wood: 0, meat: 0, iron: 0, medals: 0, mythicCores: 0, blueprints: [] }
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
      lastSeenTs: Date.now(),
      riftTier: 1,
      heroStartRage: {},
      pendingEventBuff: null,
      villageOnsenBoost: 0,
      barracksVow: false,
      teahouseReroll: false,
      lastKennelGroomTs: 0,
      scaleVer: 2,
      squads: { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] },
      res: { wood: 35, meat: 30, iron: 15, fur: 2, snacks: 4, medals: 0, forgeTickets: 1, mythicCores: 0 },
      stageIdx: 0,
      clearedStages: {},
      landTier: 0,
      powerSaver: false,
      autoWave: false,
      seenStories: {},
      bentoPendingPct: 0,
      blueprints: starterBlueprints(),
      heroLv: Object.fromEntries(D.heroes.map(h => [h.id, 1])),
      equipped: Object.fromEntries(D.heroes.map(h => [h.id, { weapon: null, armor: null, mount: null, trinket: null }])),
      bag: [
        { uid: "eq_init_1", tplId: "wpn_wood_stick", name: "啃一半木棍", slot: "weapon", ico: "🪵", rarity: "common", star: 1, fixed: { atk: 10 }, random: [{ key: "crit", val: 0.05 }] },
        { uid: "eq_init_2", tplId: "trk_chicken", name: "尖叫橡膠雞", slot: "trinket", ico: "🐔", rarity: "common", star: 1, fixed: { crit: 0.06 }, random: [{ key: "atk", val: 8 }] }
      ],
      lifeXp: { smith: 0, scholar: 0, cook: 0, drill: 0, govern: 0 },
      buildings: [
        { uid: "b_hall", id: "hall", plotId: "p0", x: 14, y: 12, lv: 1, pending: 0, workerId: "liubei",   workerState: "working", slackGrace: 90, slackReason: "", boostTimer: 0, handoverCd: 0 },
        { uid: "b_bbq",  id: "bbq",  plotId: "p1", x: 11, y: 16, lv: 1, pending: 0, workerId: "zhangfei", workerState: "working", slackGrace: 90, slackReason: "", boostTimer: 0, handoverCd: 0 }
      ],
      villageDecors: [],
      villageTiles: {},
      villageProps: {},
      dogsVillage: ["guanyu","zhangfei","zhaoyun","machao","huangzhong","zhuge","liubei","caocao","simayi","zhouyu","sunquan","lubu"].map((hid, i) => {
        const nodes = D.VILLAGE_PATH_NODES || [{ id: "n4", nx: 0.45, ny: 0.64 }];
        const nd = nodes[i % nodes.length];
        return {
          heroId: hid, x: nd.nx, y: nd.ny, nodeId: nd.id, vx: (i % 2 ? 0.55 : -0.55),
          fightTimer: 0, demonAfterglow: 0, actState: "idle", actTimer: 1 + (i % 4), actLabel: nd.label || "🚶散步"
        };
      }),
      villageLogs: [`歡迎來到《真•犬國無雙》${D.version}！攻擊基數×10精準重鑄、大軍壓境波次與 Lv.3/Lv.5/★3 有感減法上限正式上線！`],
      daySec: 70,
      talents: {}
    };
  }

  function migrateBuildingsToPlots(merged) {
    const plots = D.VILLAGE_PLOTS || [];
    if (!plots.length) return;
    const validIds = new Set(plots.map(p => p.id));
    const used = new Set();
    // 1) 保留已具備合法且不重複 plotId 的建築
    for (const b of merged.buildings) {
      if (b.plotId && validIds.has(b.plotId) && !used.has(b.plotId)) {
        used.add(b.plotId);
      } else {
        b.plotId = null;
      }
    }
    // 2) 將尚未分配地基的舊存檔建築，優先配到其專屬推薦地基，再補齊空地基
    for (const b of merged.buildings) {
      if (b.plotId) continue;
      const pref = plots.find(p => p.defaultBldg === b.id && !used.has(p.id));
      const free = pref || plots.find(p => !used.has(p.id));
      if (free) {
        b.plotId = free.id;
        used.add(free.id);
      }
    }
    // 3) 若舊存檔已有較高階地基上的建築，自動同步 landTier 確保絕不鎖死舊心血！
    let maxNeed = 0;
    for (const b of merged.buildings) {
      const p = plots.find(x => x.id === b.plotId);
      if (p && p.tierNeed > maxNeed) maxNeed = p.tierNeed;
    }
    const maxTierLv = (D.LAND_TIERS ? D.LAND_TIERS.length - 1 : 2);
    merged.landTier = Math.min(maxTierLv, Math.max(merged.landTier || 0, maxNeed));
  }

  // v0.8.0：安全遷移舊版 v0.7.0 天賦節點 ID（b/c/b1/b2/c1/c2/u1/u2），全額退還🍖生肉供玩家體驗新互斥雙流派！
  function migrateLegacyTalents(merged) {
    if (!merged.talents || typeof merged.talents !== "object") { merged.talents = {}; return; }
    const legacyCosts = { b: 28, c: 28, b1: 40, b2: 40, c1: 40, c2: 40, u1: 65, u2: 65 };
    let totalRefund = 0;
    for (const h of D.heroes) {
      const arr = merged.talents[h.id];
      if (!Array.isArray(arr) || !arr.length) continue;
      const validIds = new Set(h.tree.map(n => n.id));
      const kept = [];
      let pickedBranch = null;
      for (const id of arr) {
        if (!validIds.has(id)) {
          totalRefund += legacyCosts[id] || 30;
          continue;
        }
        const nd = h.tree.find(n => n.id === id);
        if (nd && (nd.branch === "L" || nd.branch === "R")) {
          if (pickedBranch && pickedBranch !== nd.branch) { totalRefund += nd.cost || 30; continue; }
          pickedBranch = nd.branch;
        }
        if (!kept.includes(id)) kept.push(id);
      }
      merged.talents[h.id] = kept;
    }
    if (totalRefund > 0) {
      merged.res.meat = (merged.res.meat || 0) + totalRefund;
      if (Array.isArray(merged.villageLogs)) {
        merged.villageLogs.unshift(`🔄 技能樹全面升級為【34將專屬互斥雙流派】！已全額退還舊天賦 🍖+${totalRefund} 生肉供重新配點！`);
      }
    }
  }

  // v0.9.0：安全無痛遷移舊存檔（既有裝備攻值 ×10、建築壓至 Lv.3、武將壓至 Lv.5、裝備壓至 ★3 並溫和補貼資源）
  function migrateToV090(merged) {
    const maxB = D.MAX_BUILDING_LV || 3;
    const maxH = D.MAX_HERO_LV || 5;
    const maxS = D.MAX_EQUIP_STAR || 3;
    let migratedGear = false;
    if ((merged.scaleVer || 1) < 2) {
      for (const it of (merged.bag || [])) {
        if (it.fixed && typeof it.fixed.atk === "number" && it.fixed.atk > 0 && it.fixed.atk < 10) {
          it.fixed.atk = Math.round(it.fixed.atk * 10);
          migratedGear = true;
        }
        for (const r of (it.random || [])) {
          if (r && r.key === "atk" && typeof r.val === "number" && r.val > 0 && r.val < 6) {
            r.val = Math.round(r.val * 10);
            migratedGear = true;
          }
        }
      }
      merged.scaleVer = 2;
    }
    let refW = 0, refM = 0, refI = 0;
    for (const b of (merged.buildings || [])) {
      if ((b.lv || 1) > maxB) {
        const extra = b.lv - maxB;
        refW += extra * 45; refM += extra * 20;
        b.lv = maxB;
      }
    }
    for (const h of D.heroes) {
      const lv = (merged.heroLv && merged.heroLv[h.id]) || 1;
      if (lv > maxH) {
        refM += (lv - maxH) * 25;
        merged.heroLv[h.id] = maxH;
      }
    }
    for (const it of (merged.bag || [])) {
      if ((it.star || 1) > maxS) {
        refI += (it.star - maxS) * 18;
        it.star = maxS;
      }
    }
    if (refW || refM || refI || migratedGear) {
      const addW = Math.min(240, refW), addM = Math.min(300, refM), addI = Math.min(120, refI);
      merged.res.wood = (merged.res.wood || 0) + addW;
      merged.res.meat = (merged.res.meat || 0) + addM;
      merged.res.iron = (merged.res.iron || 0) + addI;
      if (Array.isArray(merged.villageLogs)) {
        merged.villageLogs.unshift(`⚖️ v0.9.0 數值重鑄與減法上限遷移完成：裝備攻值已自動 ×10，超額等級已調整至滿階${addW + addM + addI > 0 ? `（補貼 🪵+${addW} 🍖+${addM} 🔩+${addI}）` : ""}！`);
      }
    }
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(D.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = freshSave();
        const merged = Object.assign(base, parsed);
        if (parsed.scaleVer == null) merged.scaleVer = 1;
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
        if (merged.res.snacks == null) merged.res.snacks = 4;
        if (!merged.lastSeenTs) merged.lastSeenTs = Date.now();
        if (!merged.riftTier || merged.riftTier < 1) merged.riftTier = 1;
        if (!merged.heroStartRage || typeof merged.heroStartRage !== "object") merged.heroStartRage = {};
        if (merged.pendingEventBuff === undefined) merged.pendingEventBuff = null;
        if (!merged.villageOnsenBoost) merged.villageOnsenBoost = 0;
        if (merged.barracksVow == null) merged.barracksVow = false;
        if (merged.teahouseReroll == null) merged.teahouseReroll = false;
        if (!merged.lastKennelGroomTs) merged.lastKennelGroomTs = 0;
        if (!Array.isArray(merged.villageDecors)) merged.villageDecors = [];
        if (!merged.villageTiles || typeof merged.villageTiles !== "object") merged.villageTiles = {};
        if (!merged.villageProps || typeof merged.villageProps !== "object") merged.villageProps = {};
        const defWorkers = { hall: "liubei", bbq: "zhangfei", forge: "guanyu", academy: "zhuge", barracks: "zhaoyun", kennel: "huatuo", dorm: "lubu", onsen: "zhouyu", market: "sunquan" };
        merged.buildings.forEach((b, idx) => {
          if (!b.uid) b.uid = "b_" + b.id + "_" + idx;
          if (b.workerId === undefined && defWorkers[b.id]) b.workerId = defWorkers[b.id];
          if (!b.workerState) b.workerState = "working";
          if (b.slackGrace == null) b.slackGrace = 60;
          if (b.boostTimer == null) b.boostTimer = 0;
          if (b.handoverCd == null) b.handoverCd = 0;
        });
        migrateBuildingsToPlots(merged);
        migrateLegacyTalents(merged);
        migrateToV090(merged);
        // 遷移舊版 32×32 格子座標的犬隻到新版全景路徑節點 (0..1)
        const pathNodes = D.VILLAGE_PATH_NODES || [{ id: "n4", nx: 0.45, ny: 0.64 }];
        if (!Array.isArray(merged.dogsVillage) || !merged.dogsVillage.length) merged.dogsVillage = base.dogsVillage;
        merged.dogsVillage.forEach((d, idx) => {
          if (d.x > 1.05 || d.y > 1.05 || d.x < 0 || d.y < 0 || !d.nodeId) {
            const nd = pathNodes[idx % pathNodes.length];
            d.x = nd.nx; d.y = nd.ny; d.nodeId = nd.id; d.tx = null; d.ty = null; d.actState = "idle"; d.actTimer = 1.5;
          }
        });
        if (!merged.squads) merged.squads = { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] };
        ["shu", "wei", "wu"].forEach(f => {
          if (!Array.isArray(merged.squads[f]) || !merged.squads[f].length) merged.squads[f] = [...D.DEFAULT_SQUADS[f]];
          else if (merged.squads[f].length > 8) merged.squads[f] = merged.squads[f].slice(0, 8);
        });
        const hadStaleDev = Object.prototype.hasOwnProperty.call(parsed, "devUnlocked");
        delete merged.devUnlocked;
        if (hadStaleDev) { try { localStorage.setItem(D.storageKey, JSON.stringify(merged)); } catch (e) {} }
        return merged;
      }
    } catch (e) {}
    return freshSave();
  }

  function persist(save) {
    try {
      delete save.devUnlocked;
      save.lastSeenTs = Date.now();
      localStorage.setItem(D.storageKey, JSON.stringify(save));
    } catch (e) {}
  }

  return { makeBoard, starterBlueprints, freshSave, loadSave, persist };
})();
