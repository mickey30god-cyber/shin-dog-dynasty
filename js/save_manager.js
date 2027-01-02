window.SHIN_SAVE = (function () {
  const D = window.SHIN_DATA;

  function makeBoard(stageForDrums) {
    const stUse = stageForDrums || (D.stages && D.stages[0]);
    const drums = (D.rollRandomDrums && stUse) ? D.rollRandomDrums(stUse) : [];
    return {
      hp: 20, maxHp: 20, gold: 240, wave: 0, running: false, paused: false, spawnLeft: 0, spawnTimer: 0, spawnQueue: [],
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
      runLoot: { wood: 0, meat: 0, iron: 0 }
    };
  }

  function starterBlueprints() { return []; }

  function defaultCoreBuildings() {
    const plots = D.VILLAGE_PLOTS || [];
    return (D.buildings || []).map((def, idx) => {
      const p = plots[idx] || { id: "p" + idx };
      return {
        uid: "b_" + def.id,
        id: def.id,
        plotId: p.id,
        lv: 1,
        pending: 0
      };
    });
  }

  function freshSave() {
    const pathNodes = D.VILLAGE_PATH_NODES || [{ id: "n0", nx: 0.50, ny: 0.54, label: "⚔️廣場練武" }];
    return {
      scaleVer: 3, // v1.0.0 全新減法 3D 結構
      playerName: "",
      cbtAck: false,
      faction: "shu",
      diffId: "novice",
      redeemedGifts: [],
      lastAdminCmdId: 0,
      cloudPin: "",
      lastSeenTs: Date.now(),
      riftTier: 1,
      squads: { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] },
      // v1.0.0 精簡三大核心資源：🪵木材 / 🍖軍糧 / 🔩精鐵
      res: { wood: 40, meat: 35, iron: 25 },
      stageIdx: 0,
      clearedStages: {},
      landTier: 0,
      powerSaver: false,
      autoWave: false,
      seenStories: {},
      heroLv: Object.fromEntries(D.heroes.map(h => [h.id, 1])),
      heroWeaponLv: Object.fromEntries(D.heroes.map(h => [h.id, 1])),
      // 保留空欄位確保相容
      equipped: {},
      bag: [],
      blueprints: [],
      lifeXp: {},
      buildings: defaultCoreBuildings(),
      villageDecors: [],
      villageTiles: {},
      villageProps: {},
      dogsVillage: ["guanyu", "zhangfei", "zhaoyun", "machao", "huangzhong", "zhuge", "liubei", "caocao", "zhouyu", "lubu"].map((hid, i) => {
        const nd = pathNodes[i % pathNodes.length];
        return {
          heroId: hid, x: nd.nx, y: nd.ny, nodeId: nd.id, vx: (i % 2 ? 0.55 : -0.55),
          fightTimer: 0, demonAfterglow: 0, actState: "idle", actTimer: 1 + (i % 4), actLabel: nd.label || "🚶散步"
        };
      }),
      villageLogs: [`歡迎來到《真•犬國無雙》${D.version}！HD-2D 全 3D 水墨箱庭、5×7 12 波快節奏戰場與 3 資源 5 據點精簡重鑄正式上線！`],
      daySec: 70,
      talents: {}
    };
  }

  function ensureCoreBuildings(merged) {
    const validIds = new Set((D.buildings || []).map(b => b.id));
    const byId = new Map();
    for (const b of (merged.buildings || [])) {
      if (b && validIds.has(b.id) && !byId.has(b.id)) {
        b.lv = Math.min(D.MAX_BUILDING_LV || 3, Math.max(1, Number(b.lv) || 1));
        b.pending = Math.max(0, Number(b.pending) || 0);
        byId.set(b.id, b);
      }
    }
    const plots = D.VILLAGE_PLOTS || [];
    merged.buildings = (D.buildings || []).map((def, idx) => {
      const ex = byId.get(def.id);
      const p = plots[idx] || { id: "p" + idx };
      if (ex) { ex.plotId = p.id; return ex; }
      return { uid: "b_" + def.id, id: def.id, plotId: p.id, lv: 1, pending: 0 };
    });
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(D.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        // v1.0.0 系統大刀減法（8資源→3資源、4格雜裝→專屬神兵、10建築→5核心據點）：舊版 v0.x 封測存檔直接乾淨重置！
        if (!parsed || Number(parsed.scaleVer || 0) < 3) {
          try { localStorage.removeItem(D.storageKey); } catch (e) {}
          return freshSave();
        }
        const base = freshSave();
        const merged = Object.assign(base, parsed);
        merged.res = {
          wood: Math.max(0, Number((parsed.res && parsed.res.wood) ?? base.res.wood) || 0),
          meat: Math.max(0, Number((parsed.res && parsed.res.meat) ?? base.res.meat) || 0),
          iron: Math.max(0, Number((parsed.res && parsed.res.iron) ?? base.res.iron) || 0)
        };
        merged.heroLv = merged.heroLv || {};
        merged.heroWeaponLv = merged.heroWeaponLv || {};
        const maxHeroLv = D.MAX_HERO_LV || 5;
        const maxWpnLv = D.MAX_WEAPON_LV || 5;
        for (const h of D.heroes) {
          merged.heroLv[h.id] = Math.min(maxHeroLv, Math.max(1, Number(merged.heroLv[h.id]) || 1));
          merged.heroWeaponLv[h.id] = Math.min(maxWpnLv, Math.max(1, Number(merged.heroWeaponLv[h.id]) || 1));
        }
        if (!merged.faction || !D.FACTIONS[merged.faction]) merged.faction = "shu";
        if (!merged.diffId) merged.diffId = "novice";
        if (!Array.isArray(merged.redeemedGifts)) merged.redeemedGifts = [];
        if (!merged.lastAdminCmdId) merged.lastAdminCmdId = 0;
        if (!merged.lastSeenTs) merged.lastSeenTs = Date.now();
        if (!merged.riftTier || merged.riftTier < 1) merged.riftTier = 1;
        if (!merged.talents || typeof merged.talents !== "object") merged.talents = {};
        if (!merged.seenStories || typeof merged.seenStories !== "object") merged.seenStories = {};
        if (!merged.clearedStages || typeof merged.clearedStages !== "object") merged.clearedStages = {};
        ensureCoreBuildings(merged);
        if (!merged.squads) merged.squads = { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] };
        ["shu", "wei", "wu"].forEach(f => {
          if (!Array.isArray(merged.squads[f]) || !merged.squads[f].length) merged.squads[f] = [...D.DEFAULT_SQUADS[f]];
          else if (merged.squads[f].length > 8) merged.squads[f] = merged.squads[f].slice(0, 8);
        });
        const pathNodes = D.VILLAGE_PATH_NODES || [{ id: "n0", nx: 0.5, ny: 0.54 }];
        if (!Array.isArray(merged.dogsVillage) || !merged.dogsVillage.length) merged.dogsVillage = base.dogsVillage;
        merged.dogsVillage.forEach((d, idx) => {
          if (d.x > 1.05 || d.y > 1.05 || d.x < 0 || d.y < 0 || !d.nodeId) {
            const nd = pathNodes[idx % pathNodes.length];
            d.x = nd.nx; d.y = nd.ny; d.nodeId = nd.id; d.tx = null; d.ty = null; d.actState = "idle"; d.actTimer = 1.5;
          }
        });
        delete merged.devUnlocked;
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
