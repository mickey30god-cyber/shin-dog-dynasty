window.SHIN_SAVE = (function () {
  const D = window.SHIN_DATA;

  function makeBoard(stageForDrums) {
    const stUse = stageForDrums || (D.stages && D.stages[0]);
    const drums = (D.rollRandomDrums && stUse) ? D.rollRandomDrums(stUse) : [];
    return {
      hp: 20, maxHp: 20, gold: 210, wave: 0, running: false, spawnLeft: 0, spawnTimer: 0,
      autoNextTimer: 0, curWaveDef: null, lastLeakElem: null, lastLeakWave: 0,
      drumTiles: drums,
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
      squads: { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] },
      res: { wood: 95, meat: 90, iron: 45, fur: 4, snacks: 8, medals: 0, forgeTickets: 1, mythicCores: 0 },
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
        { uid: "eq_init_1", tplId: "wpn_wood_stick", name: "啃一半木棍", slot: "weapon", ico: "🪵", rarity: "common", star: 1, fixed: { atk: 1 }, random: [{ key: "crit", val: 0.05 }] },
        { uid: "eq_init_2", tplId: "trk_chicken", name: "尖叫橡膠雞", slot: "trinket", ico: "🐔", rarity: "common", star: 1, fixed: { crit: 0.06 }, random: [{ key: "atk", val: 1 }] }
      ],
      lifeXp: { smith: 0, scholar: 0, cook: 0, drill: 0, govern: 0 },
      buildings: [
        { uid: "b_hall", id: "hall", x: 14, y: 12, lv: 1, pending: 4, workerId: "liubei",   workerState: "working", slackGrace: 90, slackReason: "", boostTimer: 0, handoverCd: 0 },
        { uid: "b_bbq",  id: "bbq",  x: 11, y: 16, lv: 1, pending: 6, workerId: "zhangfei", workerState: "working", slackGrace: 90, slackReason: "", boostTimer: 0, handoverCd: 0 }
      ],
      villageTiles: { "15,15": "path", "15,16": "path", "15,17": "path", "14,16": "path", "16,16": "path" },
      villageProps: { "12,12": "peach", "18,12": "pine", "14,15": "lantern", "16,15": "lantern" },
      dogsVillage: ["guanyu","zhangfei","zhaoyun","machao","huangzhong","zhuge","liubei","caocao","simayi","zhouyu","sunquan","lubu"].map((hid, i) => ({
        heroId: hid, x: 10.8 + (i % 6) * 1.75, y: 15.2 + Math.floor(i / 6) * 1.8, vx: (i % 2 ? 0.55 : -0.55),
        fightTimer: 0, demonAfterglow: 0
      })),
      villageLogs: [`歡迎來到《真•犬國無雙》${D.version}！犬村介面翻新、技能預覽天賦樹、10 棟建築專屬功能與無盡裂隙正式上線！`],
      daySec: 70,
      talents: {}
    };
  }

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
        if (!merged.lastSeenTs) merged.lastSeenTs = Date.now();
        if (!merged.riftTier || merged.riftTier < 1) merged.riftTier = 1;
        if (!merged.heroStartRage || typeof merged.heroStartRage !== "object") merged.heroStartRage = {};
        if (merged.pendingEventBuff === undefined) merged.pendingEventBuff = null;
        if (!merged.villageOnsenBoost) merged.villageOnsenBoost = 0;
        if (merged.barracksVow == null) merged.barracksVow = false;
        if (merged.teahouseReroll == null) merged.teahouseReroll = false;
        if (!merged.lastKennelGroomTs) merged.lastKennelGroomTs = 0;
        if (!merged.villageTiles || typeof merged.villageTiles !== "object") merged.villageTiles = { "15,15": "path", "15,16": "path", "15,17": "path", "14,16": "path", "16,16": "path" };
        if (!merged.villageProps || typeof merged.villageProps !== "object") merged.villageProps = { "12,12": "peach", "18,12": "pine", "14,15": "lantern", "16,15": "lantern" };
        const defWorkers = { hall: "liubei", bbq: "zhangfei", forge: "guanyu", academy: "zhuge", barracks: "zhaoyun", kennel: "huatuo", dorm: "lubu", onsen: "zhouyu", market: "sunquan" };
        merged.buildings.forEach((b, idx) => {
          if (!b.uid) b.uid = "b_" + b.id + "_" + idx;
          if (b.workerId === undefined && defWorkers[b.id]) b.workerId = defWorkers[b.id];
          if (!b.workerState) b.workerState = "working";
          if (b.slackGrace == null) b.slackGrace = 60;
          if (b.boostTimer == null) b.boostTimer = 0;
          if (b.handoverCd == null) b.handoverCd = 0;
        });
        if (!merged.squads) merged.squads = { shu: [...D.DEFAULT_SQUADS.shu], wei: [...D.DEFAULT_SQUADS.wei], wu: [...D.DEFAULT_SQUADS.wu] };
        ["shu", "wei", "wu"].forEach(f => {
          if (!Array.isArray(merged.squads[f]) || !merged.squads[f].length) merged.squads[f] = [...D.DEFAULT_SQUADS[f]];
          else if (merged.squads[f].length > 8) merged.squads[f] = merged.squads[f].slice(0, 8);
        });
        const hadStaleDev = Object.prototype.hasOwnProperty.call(parsed, "devUnlocked");
        delete merged.devUnlocked;
        merged.buildings.forEach((b, idx) => { if (!b.uid) b.uid = "b_" + b.id + "_" + idx; });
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
